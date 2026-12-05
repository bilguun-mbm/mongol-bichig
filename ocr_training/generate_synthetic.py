"""
Үндэсний бичгийн (U+1800–U+18AF) нийлмэл сургалтын өгөгдөл үүсгэгч.
Олон төрлийн .ttf/.otf фонт ашиглан 90° эргүүлсэн (хэвтээ CRNN оролт)
мөрийн зургууд ба labels.jsonl файл бэлдэнэ.
"""

import argparse
import json
import os
import random
from pathlib import Path
from typing import List

from PIL import Image, ImageDraw, ImageFilter, ImageFont


def discover_fonts(fonts_dir: str) -> List[Path]:
    fonts: List[Path] = []
    if fonts_dir and os.path.isdir(fonts_dir):
        for p in Path(fonts_dir).rglob("*"):
            if p.suffix.lower() in {".ttf", ".otf"}:
                fonts.append(p)

    # Windows / Linux систем дээрх Монгол фонтуудыг автоматаар хайх
    system_candidates = [
        Path("C:/Windows/Fonts/monbaiti.ttf"),
        Path("C:/Windows/Fonts/NotoSansMongolian-Regular.ttf"),
        Path("/usr/share/fonts/truetype/noto/NotoSansMongolian-Regular.ttf"),
    ]
    for sc in system_candidates:
        if sc.exists() and sc not in fonts:
            fonts.append(sc)
    return fonts


def load_corpus(project_root: Path) -> List[str]:
    texts: List[str] = []

    irr_path = project_root / "src" / "data" / "irregulars.json"
    if irr_path.exists():
        for item in json.loads(irr_path.read_text(encoding="utf-8")):
            if item.get("traditional"):
                texts.append(item["traditional"])
            if item.get("obliqueTraditional"):
                texts.append(item["obliqueTraditional"])

    dict_path = project_root / "src" / "data" / "dictionary.json"
    if dict_path.exists():
        data = json.loads(dict_path.read_text(encoding="utf-8"))
        for item in data.get("words", []):
            if item.get("traditional"):
                texts.append(item["traditional"])

    passages_path = project_root / "src" / "data" / "reading_passages.json"
    if passages_path.exists():
        for p in json.loads(passages_path.read_text(encoding="utf-8")):
            trad = p.get("traditional", "")
            # Урт эхийг 2-4 үгтэй мөр болгон хувааж CRNN сургалтад тохируулна
            words = [w for w in trad.replace("\n", " ").split(" ") if w]
            for i in range(0, len(words), 3):
                chunk = " ".join(words[i : i + 3]).strip()
                if chunk:
                    texts.append(chunk)

    return list(dict.fromkeys(texts))


def render_horizontal_line_sample(
    text: str, font_path: Path, target_height: int = 32, augment: bool = True
) -> Image.Image:
    font_size = random.randint(28, 42) if augment else 36
    try:
        font = ImageFont.truetype(str(font_path), font_size)
    except OSError:
        font = ImageFont.load_default()

    # Жишээ текст зурна (хэрэв libraqm байвал HarfBuzz shaping шууд ажиллана)
    dummy = Image.new("RGB", (1200, 120), (255, 255, 255))
    draw = ImageDraw.Draw(dummy)
    bbox = draw.textbbox((10, 10), text, font=font)
    w = max(24, (bbox[2] - bbox[0]) + 24)
    h = max(36, (bbox[3] - bbox[1]) + 20)

    bg_color = random.choice([(255, 255, 255), (250, 246, 236), (242, 245, 250)]) if augment else (255, 255, 255)
    ink_color = (
        random.choice([(18, 16, 14), (27, 73, 126), (40, 35, 32)])
        if augment
        else (18, 16, 14)
    )

    img = Image.new("RGB", (w, h), bg_color)
    draw = ImageDraw.Draw(img)
    draw.text((12 - bbox[0], 10 - bbox[1]), text, fill=ink_color, font=font)

    if augment:
        if random.random() < 0.35:
            angle = random.uniform(-2.2, 2.2)
            img = img.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=bg_color)
        if random.random() < 0.25:
            img = img.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.3, 0.7)))

    gray = img.convert("L")
    new_w = max(32, int(round(gray.width * (target_height / max(1, gray.height)))))
    new_w = ((new_w + 3) // 4) * 4
    resized = gray.resize((new_w, target_height), Image.BICUBIC)
    return resized


def main():
    parser = argparse.ArgumentParser(description="Монгол бичгийн OCR синтетик дата бэлдэгч")
    parser.add_argument("--fonts-dir", type=str, default="", help=".ttf/.otf фонтуудын хавтас")
    parser.add_argument("--out-dir", type=str, default="dataset", help="Гаралтын хавтас")
    parser.add_argument("--samples-per-text", type=int, default=2, help="Эх бүрийн хуулбарын тоо")
    args = parser.parse_args()

    project_root = Path(__file__).resolve().parent.parent
    out_dir = Path(args.out_dir)
    images_dir = out_dir / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    fonts = discover_fonts(args.fonts_dir)
    if not fonts:
        raise RuntimeError(
            "Монгол .ttf/.otf фонт олдсонгүй. --fonts-dir замаар NotoSansMongolian эсвэл Mongolian Baiti фонт заана уу."
        )

    corpus = load_corpus(project_root)
    labels_path = out_dir / "labels.jsonl"
    count = 0

    with labels_path.open("w", encoding="utf-8") as fp:
        for text in corpus:
            for rep in range(args.samples_per_text):
                font_path = random.choice(fonts)
                img = render_horizontal_line_sample(text, font_path, augment=(rep > 0))
                fname = f"sample_{count:06d}.png"
                img.save(images_dir / fname)
                fp.write(json.dumps({"image": f"images/{fname}", "text": text}, ensure_ascii=False) + "\n")
                count += 1

    print(f"Нийт {count} зураг {out_dir} хавтсанд амжилттай үүслээ ({len(fonts)} фонт ашиглав).")


if __name__ == "__main__":
    main()
