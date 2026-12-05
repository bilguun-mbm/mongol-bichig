"""
Монгол бичгийн (U+1800–U+18AF) CRNN (CNN + 2-давхар BiLSTM + CTC) сургалт
болон onnxruntime-web-д зориулсан .onnx загвар экспортлогч.
"""

import argparse
import inspect
import json
from pathlib import Path
from typing import List, Tuple

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset


class MongolLineDataset(Dataset):
    def __init__(self, dataset_dir: Path, charset: List[str]):
        self.dataset_dir = dataset_dir
        self.char_to_idx = {ch: idx for idx, ch in enumerate(charset)}
        labels_file = dataset_dir / "labels.jsonl"
        self.records = [
            json.loads(line)
            for line in labels_file.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]

    def __len__(self) -> int:
        return len(self.records)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        rec = self.records[idx]
        img = Image.open(self.dataset_dir / rec["image"]).convert("L")
        arr = (np.array(img, dtype=np.float32) / 127.5) - 1.0  # [-1, 1]
        tensor = torch.from_numpy(arr).unsqueeze(0)  # [1, 32, W]
        target = [self.char_to_idx[c] for c in rec["text"] if c in self.char_to_idx]
        return tensor, torch.tensor(target, dtype=torch.long)


def collate_ctc_batch(batch):
    imgs, targets = zip(*batch)
    max_w = max(img.shape[2] for img in imgs)
    max_w = ((max_w + 3) // 4) * 4

    padded = torch.ones((len(imgs), 1, 32, max_w), dtype=torch.float32)
    for i, img in enumerate(imgs):
        padded[i, :, :, : img.shape[2]] = img

    target_lengths = torch.tensor([len(t) for t in targets], dtype=torch.long)
    flat_targets = torch.cat(targets) if sum(target_lengths) > 0 else torch.zeros(0, dtype=torch.long)
    return padded, flat_targets, target_lengths


class MongolCRNN(nn.Module):
    """CNN (32xW -> 1xW/4) + 2-давхар BiLSTM + Шугаман ангилагч."""

    def __init__(self, num_classes: int, hidden_size: int = 256):
        super().__init__()
        self.cnn = nn.Sequential(
            nn.Conv2d(1, 64, 3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 16 x W/2
            nn.Conv2d(64, 128, 3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 8 x W/4
            nn.Conv2d(128, 256, 3, padding=1),
            nn.BatchNorm2d(256),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 1)),  # 4 x W/4
            nn.Conv2d(256, 256, 3, padding=1),
            nn.BatchNorm2d(256),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((4, 1)),  # 1 x W/4
        )
        self.rnn = nn.LSTM(
            input_size=256,
            hidden_size=hidden_size,
            num_layers=2,
            bidirectional=True,
            batch_first=False,
            dropout=0.2,
        )
        self.fc = nn.Linear(hidden_size * 2, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: [B, 1, 32, W]
        feat = self.cnn(x)  # [B, 256, 1, T]
        feat = feat.squeeze(2).permute(2, 0, 1)  # [T, B, 256]
        seq, _ = self.rnn(feat)  # [T, B, 512]
        logits = self.fc(seq)  # [T, B, num_classes]
        return logits


def export_onnx(model: nn.Module, out_path: Path):
    model.eval()
    dummy = torch.randn(1, 1, 32, 256, dtype=torch.float32)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    export_kwargs = {
        "input_names": ["input"],
        "output_names": ["logits"],
        "dynamic_axes": {
            "input": {0: "batch", 3: "width"},
            "logits": {0: "time", 1: "batch"},
        },
        "opset_version": 17,
    }
    if "dynamo" in inspect.signature(torch.onnx.export).parameters:
        export_kwargs["dynamo"] = False
    torch.onnx.export(
        model,
        dummy,
        str(out_path),
        **export_kwargs,
    )
    print(f"ONNX загвар хадгалагдлаа: {out_path}")


def main():
    parser = argparse.ArgumentParser(description="Монгол бичгийн CRNN загвар сургах ба ONNX экспорт")
    parser.add_argument("--dataset", type=str, default="dataset", help="Өгөгдлийн хавтас")
    parser.add_argument("--epochs", type=int, default=15, help="Сургалтын үеийн тоо")
    parser.add_argument("--batch-size", type=int, default=16, help="Багцын хэмжээ")
    parser.add_argument("--lr", type=float, default=1e-3, help="Сургалтын хурд")
    parser.add_argument(
        "--onnx-out",
        type=str,
        default="../public/models/mongol_crnn.onnx",
        help="ONNX загвар хадгалах зам",
    )
    args = parser.parse_args()

    project_root = Path(__file__).resolve().parent.parent
    charset_path = project_root / "public" / "models" / "charset.json"
    charset = json.loads(charset_path.read_text(encoding="utf-8"))

    dataset = MongolLineDataset(Path(args.dataset), charset)
    loader = DataLoader(dataset, batch_size=args.batch_size, shuffle=True, collate_fn=collate_ctc_batch)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = MongolCRNN(num_classes=len(charset)).to(device)
    criterion = nn.CTCLoss(blank=0, zero_infinity=True)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for imgs, targets, target_lens in loader:
            imgs = imgs.to(device)
            targets = targets.to(device)
            target_lens = target_lens.to(device)

            logits = model(imgs)  # [T, B, C]
            log_probs = logits.log_softmax(2)
            input_lens = torch.full((imgs.size(0),), logits.size(0), dtype=torch.long, device=device)

            loss = criterion(log_probs, targets, input_lens, target_lens)
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            optimizer.step()
            total_loss += loss.item()

        avg_loss = total_loss / max(1, len(loader))
        print(f"Epoch {epoch}/{args.epochs} — CTC Loss: {avg_loss:.4f}")

    export_onnx(model.cpu(), Path(args.onnx_out))


if __name__ == "__main__":
    main()
