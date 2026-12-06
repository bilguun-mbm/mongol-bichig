/**
 * Бүрэн автомат OCR + Орчуулгын шалгалт (18 HarfBuzz-аар үүсгэсэн цогцолбор + 5 бодит зураг).
 * - Хэвлэмэл (Mongolian White), Тод хэвлэмэл (Bold), Бичмэл (Bichimel / Mongolian Writing)
 * - Үр дүн бүрийн бодит Монгол үгийн хувь, нарийвчлал болон Монгол хэлэнд байхгүй/алдаатай бүх үгийг хэвлэнэ.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as ort from 'onnxruntime-web';
import { translateText } from '../src/engine/morphology.js';
import {
  toColorAwareGrayscale,
  adaptiveSauvolaThreshold,
  denoiseBinaryLight,
  autoDeskew,
} from '../src/ocr/preprocess.js';
import { analyzePageLayout } from '../src/ocr/layout.js';
import { normalizeColumnOrientations } from '../src/ocr/normalize.js';
import { runOnnxColumnsInference } from '../src/ocr/onnxEngine.js';
import { createOcrVocabContext, setSharedVocabContext } from '../src/ocr/ctcBeamDecoder.js';
import { cleanOcrWithLinguisticAi, postprocessMongolianText } from '../src/ocr/postprocess.js';
import { isValidMongolianCyrillicWord, scoreOcrColumnCandidate } from '../src/ocr/ocrVerifier.js';

ort.env.wasm.numThreads = 1;

const SCRATCH =
  'C:/Users/c8c.mn/.gemini/antigravity/brain/b84407b7-f2cc-40f9-b253-29524231846d/scratch';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const GENERATED_PARAGRAPHS = [
  {
    id: 'p1_geo',
    label: 'Газар зүй, байгаль',
    cyrillic:
      'Монгол орны байгаль маш үзэсгэлэнтэй бөгөөд өндөр уул, өргөн тал нутагтай. Өнөөдөр тэнгэр цэлмэг, агаар тунгалаг сайхан өдөр байна.',
  },
  {
    id: 'p2_hist',
    label: 'Түүх, өв соёл',
    cyrillic:
      'Монгол улсын түүх, соёл, уламжлалт бичиг нь ард түмний эрхэм өв юм. Өвөг дээдэс маань эрдэм мэдлэгээ хадгалж ирсэн билээ.',
  },
  {
    id: 'p3_daily',
    label: 'Өдөр тутмын яриа ба зүйр үг',
    cyrillic:
      'Сайн байна уу? Эрдэм ном сурах нь хүний амьдралын хамгийн чухал зорилго мөн. Найз нөхөд, багш нартаа үргэлж хүндэтгэлтэй хандах хэрэгтэй.',
  },
  {
    id: 'p4_suffix',
    label: 'Олон нөхцөл ба нууц «н»',
    cyrillic:
      'Бид сургуулиасаа гарч модны сүүдэрт суугаад ном уншлаа. Хүүхдүүд төрөлх хэл бичгээ хичээнгүйлэн судалж байна.',
  },
  {
    id: 'p5_lit',
    label: 'Уран зохиол, шүлэг',
    cyrillic:
      'Алтай, Хангай, Хөвсгөлийн цэнхэр уулс сүрлэг харагдана. Тунгалаг голын урсгал намуухан дуулж, ногоон тал дэлгэрнэ.',
  },
  {
    id: 'p6_irreg',
    label: 'Уламжлалт бичлэгтэй үгс',
    cyrillic:
      'Дээлтэй баатар эр уулын орой дээрээс холын бараа харж зогсов. Тэрээр ард түмэндээ сайн сайхны ерөөл өргөж, түүхээ дурслаа.',
  },
  {
    id: 'p7_unseen_sci',
    label: 'Шинэ цогцолбор — Шинжлэх ухаан ба боловсрол',
    cyrillic:
      'Шинэ эрин үед залуус эх хэл, үндэсний бичгээ сайн мэддэг байх нь чухал. Эрдэм мэдлэг бол улс орны хөгжлийн үндэс суурь мөн.',
  },
  {
    id: 'p8_unseen_nomad',
    label: 'Шинэ цогцолбор — Малчин ахуй ба тал нутаг',
    cyrillic:
      'Зуны дэлгэр цагт цэнхэр тэнгэрийн дор адуу мал бэлчиж, цагаан гэрээс аргалын утаа суунаглана. Энэ бол манай сайхан эх орон билээ.',
  },
];

const FONT_STYLES = [
  {
    id: 'print',
    label: 'Хэвлэмэл (Mongolian White)',
    fontPath: path.resolve('src/assets/fonts/mnglwhiteotf.ttf'),
    fontWeight: '400',
    fontSize: '34px',
  },
  {
    id: 'bold',
    label: 'Тод хэвлэмэл (Bold)',
    fontPath: path.resolve('src/assets/fonts/mnglwhiteotf.ttf'),
    fontWeight: '700',
    fontSize: '34px',
  },
  {
    id: 'bichmel',
    label: 'Бичмэл (Bichimel)',
    fontPath: path.join(SCRATCH, 'Bichimel.ttf'),
    fontWeight: '400',
    fontSize: '36px',
  },
];

function renderParagraphPng(para, style) {
  const outPng = path.join(SCRATCH, `syn_${para.id}_${style.id}.png`);
  const outBgra = path.join(SCRATCH, `syn_${para.id}_${style.id}.bgra`);
  if (fs.existsSync(outBgra)) return outBgra;

  const trad = translateText(para.cyrillic, 'cyr-to-trad').outputText;
  const fontUrl = 'file:///' + style.fontPath.replace(/\\/g, '/');
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @font-face { font-family: 'TestMn'; src: url('${fontUrl}'); }
  html, body { margin: 0; padding: 0; background: #ffffff; }
  .box {
    writing-mode: vertical-lr;
    text-orientation: sideways;
    font-family: 'TestMn', sans-serif;
    font-size: ${style.fontSize};
    font-weight: ${style.fontWeight};
    line-height: 1.55;
    color: #111111;
    padding: 22px 26px;
    height: 460px;
    box-sizing: border-box;
  }
</style>
</head>
<body><div class="box">${trad}</div></body>
</html>`;

  const htmlPath = path.join(SCRATCH, `syn_${para.id}_${style.id}.html`);
  fs.writeFileSync(htmlPath, html, 'utf8');

  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=680,480',
      `--screenshot=${outPng}`,
      'file:///' + htmlPath.replace(/\\/g, '/'),
    ],
    { stdio: 'ignore' }
  );

  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -AssemblyName System.Drawing; $b=[System.Drawing.Bitmap]::FromFile('${outPng}'); $w=$b.Width; $h=$b.Height; $r=New-Object System.Drawing.Rectangle(0,0,$w,$h); $bd=$b.LockBits($r,'ReadOnly','Format32bppArgb'); $bytes=New-Object byte[] ($w*$h*4); [System.Runtime.InteropServices.Marshal]::Copy($bd.Scan0,$bytes,0,$bytes.Length); $b.UnlockBits($bd); $b.Dispose(); $ms=New-Object System.IO.MemoryStream; $ms.Write([BitConverter]::GetBytes([int]$w),0,4); $ms.Write([BitConverter]::GetBytes([int]$h),0,4); $ms.Write($bytes,0,$bytes.Length); [System.IO.File]::WriteAllBytes('${outBgra}',$ms.ToArray())`,
    ],
    { stdio: 'ignore' }
  );
  return outBgra;
}

function loadBgra(p) {
  const b = fs.readFileSync(p);
  const width = b.readInt32LE(0);
  const height = b.readInt32LE(4);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = 8 + i * 4;
    data[i * 4] = b[o + 2];
    data[i * 4 + 1] = b[o + 1];
    data[i * 4 + 2] = b[o];
    data[i * 4 + 3] = b[o + 3];
  }
  return { width, height, data };
}

function normalizeWords(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^а-яөүё0-9\s\-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function computeWordAccuracy(refText, hypText) {
  const r = normalizeWords(refText);
  const h = normalizeWords(hypText);
  const n = r.length;
  const m = h.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = r[i - 1] === h[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const wer = n > 0 ? dp[n][m] / n : 0;
  return { acc: Math.max(0, Math.round((1 - wer) * 100)), edits: dp[n][m], refCount: n };
}

async function runFullPipelineOnBgra(bgraPath, modelCtx) {
  const imgData = loadBgra(bgraPath);
  const gInfo = toColorAwareGrayscale(imgData);
  const { binary, normGray, width, height } = adaptiveSauvolaThreshold(
    gInfo.gray,
    gInfo.width,
    gInfo.height
  );
  const cleanBin = denoiseBinaryLight(binary, width, height);
  const deskewed = autoDeskew(cleanBin, normGray, width, height);
  const layout = analyzePageLayout(deskewed.binary, width, height, deskewed.normGray);
  const normCols = normalizeColumnOrientations(
    layout.cleanedNormGray || deskewed.normGray,
    width,
    height,
    layout.columns,
    layout.verticalBinary
  );
  const rawRecog = await runOnnxColumnsInference(modelCtx, normCols, scoreOcrColumnCandidate);
  const post = postprocessMongolianText(rawRecog.traditionalText, {
    continuous: true,
    confidence: rawRecog.confidence,
    columnDetails: rawRecog.columnDetails,
  });
  const autoClean = cleanOcrWithLinguisticAi(post.traditionalText, [], {
    columnDetails: rawRecog.columnDetails,
  });
  const cyr = autoClean.cyrillicText || post.cyrillicText;
  const words = normalizeWords(cyr).filter((w) => w.length >= 2);
  const unknown = words.filter((w) => !isValidMongolianCyrillicWord(w));
  return {
    cols: layout.columns.length,
    conf: rawRecog.confidence,
    cyr,
    trad: autoClean.traditionalText,
    validRatio: words.length > 0 ? Math.round(((words.length - unknown.length) / words.length) * 100) : 100,
    unknown,
    fixes: autoClean.fixCount,
  };
}

async function main() {
  const onlyReal = process.argv.includes('--real');
  const onlySyn = process.argv.includes('--syn');

  const charset = JSON.parse(fs.readFileSync('public/models/charset.json', 'utf8'));
  const vocabJson = JSON.parse(fs.readFileSync('public/models/ocr_vocab.json', 'utf8'));
  const vocabCtx = createOcrVocabContext(vocabJson);
  setSharedVocabContext(vocabCtx);

  const sess = await ort.InferenceSession.create(
    new Uint8Array(fs.readFileSync('public/models/mongol_crnn.onnx')),
    { executionProviders: ['wasm'] }
  );
  const modelCtx = {
    session: sess,
    modelName: 'mongol_crnn.onnx',
    inputName: sess.inputNames[0],
    outputName: sess.outputNames[0],
    charset,
    vocabCtx,
  };

  if (!onlyReal) {
    console.log('\n================ GENERATED PARAGRAPHS (6 texts x 3 fonts = 18) ================');
    const byStyle = { print: [], bold: [], bichmel: [] };
    for (const para of GENERATED_PARAGRAPHS) {
      for (const style of FONT_STYLES) {
        const bgra = renderParagraphPng(para, style);
        const res = await runFullPipelineOnBgra(bgra, modelCtx);
        const { acc, edits, refCount } = computeWordAccuracy(para.cyrillic, res.cyr);
        byStyle[style.id].push({ acc, validRatio: res.validRatio, unknown: res.unknown });
        console.log(
          `[${para.id} | ${style.id}] cols=${res.cols} conf=${res.conf}% acc=${acc}% (${refCount - edits}/${refCount}) valid=${res.validRatio}% unk=${JSON.stringify(res.unknown)}`
        );
        if (acc < 100 || res.unknown.length > 0) {
          console.log(`   REF: ${para.cyrillic}`);
          console.log(`   HYP: ${res.cyr}`);
        }
      }
    }
    console.log('\n--- SUMMARY BY STYLE ---');
    for (const st of Object.keys(byStyle)) {
      const arr = byStyle[st];
      const avgAcc = Math.round(arr.reduce((s, x) => s + x.acc, 0) / arr.length);
      const avgVal = Math.round(arr.reduce((s, x) => s + x.validRatio, 0) / arr.length);
      const totalUnk = arr.reduce((s, x) => s + x.unknown.length, 0);
      console.log(`  ${st.padEnd(8)}: avgAcc=${avgAcc}%, avgValid=${avgVal}%, totalUnknownWords=${totalUnk}`);
    }
  }

  if (!onlySyn) {
    console.log('\n================ 5 REAL USER IMAGES ================');
    const REAL_IMAGES = [
      { id: 'khongor', label: 'Хонгорын элс (хэвлэмэл)' },
      { id: 'zagal', label: 'Загал буурал (бичмэл)' },
      { id: 'udgan', label: 'Удган гэдэг үгийн учир (тод+цэнхэр)' },
      { id: 'tusgaar', label: 'Тусгаар тогтнол (тод+цэнхэр)' },
      { id: 'anthem', label: 'Төрийн дуулал (бичмэл+хэвтээ гарчиг)' },
    ];
    for (const img of REAL_IMAGES) {
      const p = path.join(SCRATCH, `${img.id}.bgra`);
      if (!fs.existsSync(p)) continue;
      const res = await runFullPipelineOnBgra(p, modelCtx);
      console.log(
        `\n[${img.id}] ${img.label} | cols=${res.cols} conf=${res.conf}% valid=${res.validRatio}% fixes=${res.fixes} unk(${res.unknown.length})=${JSON.stringify(res.unknown)}`
      );
      console.log(`   OUT: ${res.cyr}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
