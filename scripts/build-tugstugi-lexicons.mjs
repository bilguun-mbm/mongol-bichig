/**
 * tugstugi/mongolian-nlp-ийн параллель корпус (lyrics.txt.gz) ба толь (mn_dict.txt.gz)-оос
 * 1) src/data/reverse_lexicon.json (Уламжлалт бичиг -> Кирилл, ~15,000 давтамжтай үгс)
 * 2) src/data/ocr_lexicon.json (OCR толь бичгийн ~28,000 үндсэн үгс)
 * файлуудыг бүтээнэ.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const LYRICS_URL =
  'https://raw.githubusercontent.com/tugstugi/mongolian-nlp/master/bichig2cyrillic/lyrics.txt.gz';
const DICT_URL =
  'https://raw.githubusercontent.com/tugstugi/mongolian-nlp/master/image2bichig/mn_dict.txt.gz';

function normalizeTrad(s) {
  return s
    .trim()
    .replace(/=/g, '\u202F')
    .replace(/\u1888/g, '\u182C')
    .replace(/\u1889/g, '\u182D')
    .replace(/^[\u1800-\u180A.,!?;:"'«»()\-]+|[\u1800-\u180A.,!?;:"'«»()\-]+$/g, '');
}

function cleanCyr(s) {
  return s
    .trim()
    .toLowerCase()
    .replace(/^[.,!?;:"'«»()\-]+|[.,!?;:"'«»()\-]+$/g, '');
}

async function fetchGzLines(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return zlib.gunzipSync(buf).toString('utf8').split(/\r?\n/).filter(Boolean);
}

async function main() {
  console.log('Downloading tugstugi/mongolian-nlp corpora...');
  const [lyricsLines, dictLines] = await Promise.all([
    fetchGzLines(LYRICS_URL),
    fetchGzLines(DICT_URL),
  ]);

  console.log(`Loaded lyrics lines: ${lyricsLines.length}, mn_dict lines: ${dictLines.length}`);

  // 1. Reverse lexicon (Traditional -> { cyrillic -> count })
  const pairCounts = new Map();
  const totalFreq = new Map();

  for (const line of lyricsLines) {
    const sep = line.indexOf('|');
    if (sep < 0) continue;
    const cyrPart = line.slice(0, sep).trim();
    const tradPart = line.slice(sep + 1).trim();
    if (!cyrPart || !tradPart) continue;

    const cw = cyrPart.split(/\s+/).filter(Boolean);
    const mw = tradPart.replace(/=/g, '\u202F').split(' ').filter(Boolean);
    if (cw.length !== mw.length) continue;

    for (let i = 0; i < cw.length; i++) {
      const cyr = cleanCyr(cw[i]);
      const trad = normalizeTrad(mw[i]);
      if (!cyr || !trad || !/[\u1820-\u18AF]/.test(trad)) continue;
      if (!/^[а-яөүё\-]+$/i.test(cyr)) continue;

      totalFreq.set(trad, (totalFreq.get(trad) || 0) + 1);
      let cMap = pairCounts.get(trad);
      if (!cMap) {
        cMap = new Map();
        pairCounts.set(trad, cMap);
      }
      cMap.set(cyr, (cMap.get(cyr) || 0) + 1);
    }
  }

  // Хамгийн давтамжтай 15,000 уламжлалт үг/нөхцөлийг сонгоно (count >= 2 эсвэл NNBSP-гүй)
  const ranked = [...totalFreq.entries()]
    .filter(([trad, cnt]) => cnt >= 2 || (!trad.includes('\u202F') && trad.length >= 2))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15000);

  const reverseObj = {};
  for (const [trad] of ranked) {
    const cMap = pairCounts.get(trad);
    let bestCyr = '';
    let bestCnt = -1;
    for (const [c, cnt] of cMap.entries()) {
      if (cnt > bestCnt) {
        bestCnt = cnt;
        bestCyr = c;
      }
    }
    if (bestCyr) {
      reverseObj[trad] = bestCyr;
    }
  }

  const revOutPath = path.resolve('src/data/reverse_lexicon.json');
  fs.writeFileSync(revOutPath, JSON.stringify(reverseObj), 'utf8');
  console.log(
    `Saved reverse_lexicon.json: ${Object.keys(reverseObj).length} entries (${Math.round(
      fs.statSync(revOutPath).size / 1024
    )} KB)`
  );

  // 2. OCR lexicon: mn_dict.txt.gz + lyrics-ийн NNBSP-гүй дан үгс
  const ocrSet = new Set();
  for (const raw of dictLines) {
    for (const part of raw.trim().split(/\s+/)) {
      const w = normalizeTrad(part);
      if (w.length >= 2 && !w.includes('\u202F') && /^[\u180B-\u180F\u1820-\u1842]+$/.test(w)) {
        ocrSet.add(w);
      }
    }
  }
  for (const [trad, cnt] of totalFreq.entries()) {
    if (cnt >= 2 && !trad.includes('\u202F') && trad.length >= 2 && /^[\u180B-\u180F\u1820-\u1842]+$/.test(trad)) {
      ocrSet.add(trad);
    }
  }

  const ocrArr = [...ocrSet].sort();
  const ocrOutPath = path.resolve('src/data/ocr_lexicon.json');
  fs.writeFileSync(ocrOutPath, JSON.stringify(ocrArr), 'utf8');
  console.log(
    `Saved ocr_lexicon.json: ${ocrArr.length} words (${Math.round(
      fs.statSync(ocrOutPath).size / 1024
    )} KB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
