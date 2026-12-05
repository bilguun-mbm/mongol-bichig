"""
Монгол бичгийн (U+1800–U+18AF) 64px CRNN (CNN + Суралцдаг босоо Conv + 2-давхар BiLSTM + CTC)
сургалт болон onnxruntime-web-д зориулсан .onnx загвар экспортлогч.
"""

import argparse
import copy
import inspect
import json
import random
from pathlib import Path
from typing import List, Tuple

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset


TARGET_HEIGHT = 64


class MongolLineDataset(Dataset):
    def __init__(self, records: List[dict], dataset_dir: Path, charset: List[str]):
        self.records = records
        self.dataset_dir = dataset_dir
        self.char_to_idx = {ch: idx for idx, ch in enumerate(charset)}

    def __len__(self) -> int:
        return len(self.records)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        rec = self.records[idx]
        img = Image.open(self.dataset_dir / rec["image"]).convert("L")
        if img.height != TARGET_HEIGHT:
            new_w = max(48, int(round(img.width * (TARGET_HEIGHT / max(1, img.height)))))
            new_w = ((new_w + 3) // 4) * 4
            img = img.resize((new_w, TARGET_HEIGHT), Image.BICUBIC)
        arr = (np.array(img, dtype=np.float32) / 127.5) - 1.0  # [-1, 1]
        tensor = torch.from_numpy(arr).unsqueeze(0)  # [1, 64, W]
        target = [self.char_to_idx[c] for c in rec["text"] if c in self.char_to_idx]
        return tensor, torch.tensor(target, dtype=torch.long)


def collate_ctc_batch(batch):
    imgs, targets = zip(*batch)
    max_w = max(img.shape[2] for img in imgs)
    max_w = ((max_w + 3) // 4) * 4

    padded = torch.ones((len(imgs), 1, TARGET_HEIGHT, max_w), dtype=torch.float32)
    for i, img in enumerate(imgs):
        padded[i, :, :, : img.shape[2]] = img

    target_lengths = torch.tensor([len(t) for t in targets], dtype=torch.long)
    flat_targets = torch.cat(targets) if sum(target_lengths) > 0 else torch.zeros(0, dtype=torch.long)
    return padded, flat_targets, target_lengths


class MongolCRNN(nn.Module):
    """
    64px оролттой CRNN:
      - 4 үе шаттай CNN (64xW -> 4xW/4)
      - Суралцдаг 4x1 босоо Conv (цэг болон с/х гогцооны босоо байрлалыг ялгана)
      - 2 давхар BiLSTM (hidden=256) + Шугаман CTC ангилагч
    """

    def __init__(self, num_classes: int, hidden_size: int = 256):
        super().__init__()
        self.cnn = nn.Sequential(
            nn.Conv2d(1, 64, 3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 32 x W/2
            nn.Conv2d(64, 128, 3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 2)),  # 16 x W/4
            nn.Conv2d(128, 256, 3, padding=1),
            nn.BatchNorm2d(256),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 1)),  # 8 x W/4
            nn.Conv2d(256, 384, 3, padding=1),
            nn.BatchNorm2d(384),
            nn.ReLU(inplace=True),
            nn.MaxPool2d((2, 1)),  # 4 x W/4
            nn.Conv2d(384, 384, kernel_size=(4, 1), padding=0),  # 1 x W/4 (босоо байрлал хадгална)
            nn.BatchNorm2d(384),
            nn.ReLU(inplace=True),
        )
        self.rnn = nn.LSTM(
            input_size=384,
            hidden_size=hidden_size,
            num_layers=2,
            bidirectional=True,
            batch_first=False,
            dropout=0.2,
        )
        self.fc = nn.Linear(hidden_size * 2, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: [B, 1, 64, W]
        feat = self.cnn(x)  # [B, 384, 1, T]
        feat = feat.squeeze(2).permute(2, 0, 1)  # [T, B, 384]
        seq, _ = self.rnn(feat)  # [T, B, 512]
        logits = self.fc(seq)  # [T, B, num_classes]
        return logits


def export_onnx(model: nn.Module, out_path: Path):
    model.eval()
    dummy = torch.randn(1, 1, TARGET_HEIGHT, 320, dtype=torch.float32)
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
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"ONNX загвар хадгалагдлаа: {out_path} ({size_mb:.2f} MB)")


def evaluate_loss(model: nn.Module, loader: DataLoader, criterion: nn.Module, device: torch.device) -> float:
    model.eval()
    total = 0.0
    steps = 0
    with torch.no_grad():
        for imgs, targets, target_lens in loader:
            imgs = imgs.to(device)
            targets = targets.to(device)
            target_lens = target_lens.to(device)
            logits = model(imgs)
            log_probs = logits.log_softmax(2)
            input_lens = torch.full((imgs.size(0),), logits.size(0), dtype=torch.long, device=device)
            loss = criterion(log_probs, targets, input_lens, target_lens)
            total += loss.item()
            steps += 1
    return total / max(1, steps)


def main():
    parser = argparse.ArgumentParser(description="Монгол бичгийн 64px CRNN загвар сургах ба ONNX экспорт")
    parser.add_argument("--dataset", type=str, default="dataset", help="Өгөгдлийн хавтас")
    parser.add_argument("--epochs", type=int, default=40, help="Сургалтын үеийн тоо")
    parser.add_argument("--batch-size", type=int, default=32, help="Багцын хэмжээ")
    parser.add_argument("--lr", type=float, default=1.2e-3, help="Дээд сургалтын хурд")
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

    dataset_dir = Path(args.dataset)
    labels_file = dataset_dir / "labels.jsonl"
    all_records = [
        json.loads(line)
        for line in labels_file.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    rng = random.Random(42)
    rng.shuffle(all_records)
    val_count = max(1, int(len(all_records) * 0.05)) if len(all_records) >= 20 else 0
    val_records = all_records[:val_count]
    train_records = all_records[val_count:] if val_count > 0 else all_records

    train_dataset = MongolLineDataset(train_records, dataset_dir, charset)
    val_dataset = MongolLineDataset(val_records, dataset_dir, charset) if val_records else None

    use_cuda = torch.cuda.is_available()
    num_workers = 2 if use_cuda else 0
    train_loader = DataLoader(
        train_dataset,
        batch_size=args.batch_size,
        shuffle=True,
        collate_fn=collate_ctc_batch,
        num_workers=num_workers,
        pin_memory=use_cuda,
    )
    val_loader = (
        DataLoader(
            val_dataset,
            batch_size=args.batch_size,
            shuffle=False,
            collate_fn=collate_ctc_batch,
            num_workers=num_workers,
            pin_memory=use_cuda,
        )
        if val_dataset
        else None
    )

    device = torch.device("cuda" if use_cuda else "cpu")
    model = MongolCRNN(num_classes=len(charset)).to(device)
    criterion = nn.CTCLoss(blank=0, zero_infinity=True)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer,
        max_lr=args.lr,
        epochs=args.epochs,
        steps_per_epoch=max(1, len(train_loader)),
        pct_start=0.15,
    )

    best_loss = float("inf")
    best_state = copy.deepcopy(model.state_dict())

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for imgs, targets, target_lens in train_loader:
            imgs = imgs.to(device, non_blocking=use_cuda)
            targets = targets.to(device, non_blocking=use_cuda)
            target_lens = target_lens.to(device, non_blocking=use_cuda)

            logits = model(imgs)  # [T, B, C]
            log_probs = logits.log_softmax(2)
            input_lens = torch.full((imgs.size(0),), logits.size(0), dtype=torch.long, device=device)

            loss = criterion(log_probs, targets, input_lens, target_lens)
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            optimizer.step()
            scheduler.step()
            total_loss += loss.item()

        avg_train = total_loss / max(1, len(train_loader))
        if val_loader is not None:
            val_loss = evaluate_loss(model, val_loader, criterion, device)
            score_loss = val_loss
            print(f"Epoch {epoch}/{args.epochs} — Train CTC: {avg_train:.4f} | Val CTC: {val_loss:.4f}")
        else:
            score_loss = avg_train
            print(f"Epoch {epoch}/{args.epochs} — Train CTC: {avg_train:.4f}")

        if score_loss < best_loss:
            best_loss = score_loss
            best_state = copy.deepcopy(model.state_dict())

    model.load_state_dict(best_state)
    export_onnx(model.cpu(), Path(args.onnx_out))


if __name__ == "__main__":
    main()
