# Монгол бичгийн CRNN OCR загвар сургах заавар (100% Дотоод)

Энэхүү хавтсанд **Кирилл / Cloud AI API ашиглахгүйгээр** хөтөч дээр (`onnxruntime-web`) шууд ажиллах **CRNN (CNN + 2-давхар BiLSTM + CTC)** загварыг өөрийн фонтоор сургаж `.onnx` болгон гаргах Python скриптүүд байрлана.

## 1. Сангууд суулгах
```bash
cd ocr_training
pip install -r requirements.txt
```

## 2. Олон фонтоор нийлмэл зурган өгөгдөл үүсгэх
`Noto Sans Mongolian`, `Mongolian Baiti`, болон уран бичлэгийн `.ttf`/`.otf` фонтуудаа нэг хавтсанд хийгээд:
```bash
python generate_synthetic.py --fonts-dir ./fonts --out-dir ./dataset --samples-per-text 4
```

## 3. CRNN сургаж `.onnx` экспорт хийх
```bash
python train_crnn_onnx.py --dataset ./dataset --epochs 25 --onnx-out ../public/models/mongol_crnn.onnx
```

Гарсан `mongol_crnn.onnx` файлыг веб програмын **Зураг унших → Локал .onnx загвар оруулах** товчоор шууд ачаалан ашиглаж болно.
