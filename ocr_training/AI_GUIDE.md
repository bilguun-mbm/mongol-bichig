# Монгол бичгийн AI (OCR ба Текст тайлбарлагч) бүтээх гарын авлага

Тус төсөлд үүлэн (cloud) API ашиглахгүйгээр бүрэн орон нутагт (хөтөч дотор эсвэл дотоод GPU/CPU серверт) ажиллах **хоёр төрлийн хиймэл оюун (AI)** холбогдсон:

1. **Зураг таних AI (Vision OCR):** Монгол бичгийн босоо зургийг уншиж стандарт Юникод (`U+1800–U+18AF`) болгон хувиргана.
2. **Текст хөрвүүлэлт ба утга тайлбарлагч AI (Ollama):** Босоо бичгийг галиглах, уламжлалт бичлэг ба эгшгийн зохицлыг тайлбарлах, өгүүлбэрийн найруулгыг шинжилнэ.

---

## 1-р хэсэг: Дотоод Текст тайлбарлагч AI (`Ollama + gemma3:4b`)

Энэ компьютер дээр Ollama (`http://localhost:11434`) ба `vite` `/ollama-api` ижил гаралтын (same-origin) прокси холбогдсон:
1. Хэрэв загвар хараахан татагдаагүй бол:
   ```bash
   ollama pull gemma3:4b
   ```
2. Вэбсайтын **Орчуулагч → Тохиргоо → Дотоод AI тайлбар (Ollama)** сонголтыг идэвхжүүлж **«AI тайлбарлах»** товчийг дарна.

---

## 2-р хэсэг: Зураг таних AI (Google Colab GPU дээр CRNN `.onnx` сургах)

Олон төрлийн Монгол бичгийн фонт дээр мэдрэлийн сүлжээг хурдан сургахын тулд бэлэн **1 товчлууртай Google Colab дэвтэр** ашиглана уу:

- Шууд нээх холбоос:  
  `https://colab.research.google.com/github/bilguun-mbm/mongol-bichig/blob/main/ocr_training/train_mongolian_ocr_colab.ipynb`

Эсвэл Colab / GPU орчинд гараар дараах алхмаар ажиллуулна:

1. **Фонт ба Libraqm бэлтгэх:**
   Linux/Colab дээр босоо бичгийн үсгийн холболтыг зөв зурахын тулд `libraqm-dev`, `libharfbuzz-dev` ба `NotoSansMongolian-Regular.ttf` (мөн нэмэлт `.ttf/.otf` фонтууд `ocr_training/fonts/` дотор) суулгана.
2. **Синтетик өгөгдөл үүсгэх:**
   ```bash
   python ocr_training/generate_synthetic.py --fonts-dir ocr_training/fonts --out-dir ocr_training/dataset --samples-per-text 12
   ```
   *(Мөр бүрийг 32px өндөртэй хэвтээ зураг болгож `public/models/charset.json`-тэй яг нийцүүлэн үүсгэнэ.)*
3. **CRNN сургаж `.onnx` экспортлох:**
   ```bash
   python ocr_training/train_crnn_onnx.py --dataset ocr_training/dataset --epochs 30 --batch-size 32 --onnx-out public/models/mongol_crnn.onnx
   ```
4. **Вэбсайтад суулгах:**
   - Татаж авсан `mongol_crnn.onnx` файлаа төслийн **`public/models/mongol_crnn.onnx`** замд хуулах (автоматаар ачаалагдана), эсвэл **Зураг унших** таб дээр **«.onnx загвар сонгох»** товчоор шууд оруулна.

---

## 3-р хэсэг: TrOCR болон өргөтгөсөн LoRA сургалт (Сонголтоор)
- **TrOCR (`image2bichig`):** Хэрэв илүү нарийн гар бичмэл уншуулах бол `tugstugi/image2bichig` загварыг fine-tune хийж локал Python/ONNX API-аар холбож болно.
- **LoRA (Qwen2.5 / Gemma 3):** `src/data/dictionary.json`, `irregulars.json`, `reading_passages.json`, `grammar_rules.json`-оор JSONL бэлтгэн Colab дээр QLoRA-аар сургаж GGUF болгон `ollama create` ашиглан орон нутагт ажиллуулна.
