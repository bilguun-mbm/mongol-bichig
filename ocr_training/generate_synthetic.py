"""
Үндэсний бичгийн (U+1800–U+18AF) нийлмэл сургалтын өгөгдөл үүсгэгч.
Олон төрлийн .ttf/.otf фонт ашиглан хөтчийн 3-р шатны (normalize.js)
хэмжээ, цэвэр хүрээ, 20% зай ба 64px өндөртэй яг ижил хэвтээ CRNN оролт бэлдэнэ.
"""

import argparse
import json
import os
import random
from pathlib import Path
from typing import List

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


MINIMAL_PAIR_PHRASES = [
    "ᠮᠣᠩᠭᠤᠯ",
    "ᠮᠣᠩᠭᠤᠯ ᠪᠢᠴᠢᠭ",
    "ᠰᠠᠶᠢᠨ",
    "ᠰᠠᠶᠢᠬᠠᠨ",
    "ᠬᠥᠮᠦᠨ",
    "ᠬᠡᠯᠡ",
    "ᠰᠤᠷᠭᠠᠭᠤᠯᠢ",
    "ᠰᠤᠷᠤᠭᠴᠢ",
    "ᠰᠤᠷᠤᠭᠴᠢᠳ",
    "ᠬᠣᠲᠠ",
    "ᠰᠣᠶᠤᠯ",
    "ᠬᠠᠭᠠᠨ",
    "ᠰᠠᠨᠠᠭ᠎ᠠ",
    "ᠨᠣᠮ",
    "ᠨᠠᠷᠠ",
    "ᠨᠠᠰᠤ",
    "ᠨᠤᠲᠤᠭ",
    "ᠭᠠᠵᠠᠷ",
    "ᠭᠠᠯ",
    "ᠭᠣᠣᠯ",
    "ᠱᠠᠰᠢᠨ",
    "ᠱᠠᠭᠠᠵᠠᠩ",
    "ᠡᠯᠡᠰᠦ",
    "ᠬᠣᠩᠭᠤᠷ",
    "ᠬᠣᠩᠭᠤᠷ ᠤᠨ ᠡᠯᠡᠰᠦ",
    "ᠤᠩᠰᠢᠬᠤ",
    "ᠤᠩᠰᠢᠬᠤ ᠨᠢ",
    "ᠪᠢᠴᠢᠬᠦ",
    "ᠰᠡᠷᠭᠡᠭ",
    "ᠠᠷᠠᠳ",
    "ᠲᠦᠮᠡᠨ",
    "ᠡᠬᠡ ᠣᠷᠤᠨ",
    "ᠪᠠᠶᠢᠭᠠᠯᠢ",
    "ᠠᠶᠢᠮᠠᠭ",
    "ᠠᠶᠢᠮᠠᠭ ᠤᠨ",
    "ᠰᠤᠮᠤ",
    "ᠤᠯᠤᠰ",
    "ᠲᠡᠦᠬᠡ",
    "ᠡᠷᠳᠡᠮ",
    "ᠮᠡᠳᠡᠯᠭᠡ",
    "ᠪᠠᠭᠰᠢ",
    "ᠨᠥᠬᠥᠷ",
    "ᠰᠡᠳᠬᠢᠯ",
    "ᠬᠦᠴᠦᠨ",
    "ᠰᠠᠯᠬᠢ",
    "ᠬᠤᠷ᠎ᠠ",
]


def discover_fonts(fonts_dir: str, project_root: Path) -> List[Path]:
    fonts: List[Path] = []
    search_dirs = []
    if fonts_dir and os.path.isdir(fonts_dir):
        search_dirs.append(Path(fonts_dir))

    bundled_fonts = project_root / "src" / "assets" / "fonts"
    if bundled_fonts.is_dir():
        search_dirs.append(bundled_fonts)

    for sdir in search_dirs:
        for p in sdir.rglob("*"):
            if p.suffix.lower() in {".ttf", ".otf"} and p not in fonts:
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

    # Цэг ба с/х ялгаатай минимал хосуудыг 3 дахин жинлэнэ
    for _ in range(3):
        texts.extend(MINIMAL_PAIR_PHRASES)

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
            trad = item.get("traditional", "")
            if not trad:
                continue
            texts.append(trad)
            # Цэгтэй үсэг (н/г/ш) эсвэл с/х агуулсан үгсийг давхар жинлэнэ
            if any(ch in trad for ch in ("\u1828", "\u182D", "\u1830", "\u182C", "\u1831")):
                texts.append(trad)

    passages_path = project_root / "src" / "data" / "reading_passages.json"
    if passages_path.exists():
        for p in json.loads(passages_path.read_text(encoding="utf-8")):
            trad = p.get("traditional", "")
            words = [w for w in trad.replace("\n", " ").split(" ") if w]
            for i in range(0, len(words), 3):
                chunk = " ".join(words[i : i + 3]).strip()
                if chunk:
                    texts.append(chunk)
            for w in words:
                if any(ch in w for ch in ("\u1828", "\u182D", "\u1830", "\u182C", "\u1831")):
                    texts.append(w)

    # Хоосон бус дахин давтамжтай жагсаалт (жинлэлтийг хадгална)
    return [t for t in texts if t.strip()]


def render_horizontal_line_sample(
    text: str, font_path: Path, target_height: int = 64, augment: bool = True
) -> Image.Image:
    """
    Хөтчийн src/ocr/normalize.js-тэй яг ижил пропорцоор зураг бэлдэнэ:
      1) Өндөр нягтралтайгаар зурна (44-64px фонт)
      2) Бага зэрэг өргөтгөл/налуу/бүрсгэр нэмнэ
      3) < 228 тодтой яг бэхний хүрээг хайчилна (цэгүүдийг багтаана)
      4) inkH-ийн 20% цагаан зай нэмээд контрастыг 0..255 руу жигдэлнэ
      5) 64px өндөртэй, 4-т хуваагдах өргөнтэй саарал зураг буцаана
    """
    font_size = random.randint(44, 64) if augment else 54
    try:
        font = ImageFont.truetype(str(font_path), font_size)
    except OSError:
        font = ImageFont.load_default()

    dummy = Image.new("RGB", (2400, 240), (255, 255, 255))
    draw = ImageDraw.Draw(dummy)
    bbox = draw.textbbox((20, 20), text, font=font)
    w = max(48, (bbox[2] - bbox[0]) + 48)
    h = max(64, (bbox[3] - bbox[1]) + 48)

    bg_val = random.randint(236, 255) if augment else 255
    bg_color = (bg_val, bg_val, max(225, bg_val - random.randint(0, 8))) if augment else (255, 255, 255)
    ink_color = (
        random.choice([(10, 10, 10), (25, 25, 25), (27, 73, 126), (48, 42, 38)])
        if augment
        else (12, 12, 12)
    )

    img = Image.new("RGB", (w, h), bg_color)
    draw = ImageDraw.Draw(img)
    draw.text((24 - bbox[0], 24 - bbox[1]), text, fill=ink_color, font=font)

    gray = img.convert("L")

    if augment:
        # Зураас өргөсгөх / нарийсгах (өөр өөр бийр, хэвлэмэлийн өргөнийг дуурайх)
        if random.random() < 0.22:
            gray = gray.filter(ImageFilter.MinFilter(3))
        if random.random() < 0.35:
            angle = random.uniform(-1.8, 1.8)
            gray = gray.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=int(np.median(np.array(gray))))
        if random.random() < 0.28:
            gray = gray.filter(ImageFilter.GaussianBlur(radius=random.uniform(0.25, 0.65)))

    arr = np.array(gray, dtype=np.float32)
    # Цэвэр бэхний хүрээг олох (normalize.js: lum < 228)
    ink_mask = arr < 228.0
    ys, xs = np.where(ink_mask)
    if len(xs) == 0 or len(ys) == 0:
        x0, x1, y0, y1 = 0, arr.shape[1] - 1, 0, arr.shape[0] - 1
    else:
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())

    crop = arr[y0 : y1 + 1, x0 : x1 + 1]
    min_lum = float(crop.min()) if crop.size > 0 else 0.0
    max_lum = float(np.percentile(crop, 95)) if crop.size > 0 else 255.0
    span = max(32.0, max_lum - min_lum)
    stretched = np.clip(((crop - min_lum) / span) * 255.0, 0, 255).astype(np.uint8)

    ink_h, ink_w = stretched.shape
    pad_x = max(6, int(round(ink_h * 0.2)))
    pad_y = max(4, int(round(ink_h * 0.2)))

    padded_w = ink_w + pad_x * 2
    padded_h = ink_h + pad_y * 2

    canvas = Image.new("L", (padded_w, padded_h), 255)
    canvas.paste(Image.fromarray(stretched, mode="L"), (pad_x, pad_y))

    scaled_w = max(48, int(round((padded_w / max(1, padded_h)) * target_height)))
    new_w = min(1536, ((scaled_w + 3) // 4) * 4)
    resized = canvas.resize((new_w, target_height), Image.BICUBIC)
    return resized


def main():
    parser = argparse.ArgumentParser(description="Монгол бичгийн OCR синтетик дата бэлдэгч")
    parser.add_argument("--fonts-dir", type=str, default="", help=".ttf/.otf фонтуудын хавтас")
    parser.add_argument("--out-dir", type=str, default="dataset", help="Гаралтын хавтас")
    parser.add_argument("--samples-per-text", type=int, default=4, help="Эх бүрийн хуулбарын тоо")
    parser.add_argument("--target-height", type=int, default=64, help="Гаралтын зургийн өндөр (px)")
    args = parser.parse_args()

    project_root = Path(__file__).resolve().parent.parent
    out_dir = Path(args.out_dir)
    images_dir = out_dir / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    fonts = discover_fonts(args.fonts_dir, project_root)
    if not fonts:
        raise RuntimeError(
            "Монгол .ttf/.otf фонт олдсонгүй. --fonts-dir замаар MongolianScript эсвэл Mongolian Baiti фонт заана уу."
        )

    corpus = load_corpus(project_root)
    labels_path = out_dir / "labels.jsonl"
    count = 0

    with labels_path.open("w", encoding="utf-8") as fp:
        for text in corpus:
            for rep in range(args.samples_per_text):
                font_path = fonts[count % len(fonts)] if rep == 0 else random.choice(fonts)
                img = render_horizontal_line_sample(
                    text,
                    font_path,
                    target_height=args.target_height,
                    augment=(rep > 0),
                )
                fname = f"sample_{count:06d}.png"
                img.save(images_dir / fname)
                fp.write(json.dumps({"image": f"images/{fname}", "text": text}, ensure_ascii=False) + "\n")
                count += 1

    print(
        f"Нийт {count} зураг ({args.target_height}px) {out_dir} хавтсанд амжилттай үүслээ ({len(fonts)} фонт ашиглав)."
    )


if __name__ == "__main__":
    main()
