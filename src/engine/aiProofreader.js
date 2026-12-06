/**
 * Бодит цагийн AI Алдаа шалгагч (Зөв бичгийн дүрэм, эгшиг зохицол, @gege-mn/gege-linter).
 * Хөтчийн санах ойд 100% дотоодод ажиллана — ямар ч үүлэн API эсвэл хязгаарлалтгүй.
 */
import { lint, localize } from '@gege-mn/gege-linter';
import { analyze as gegeAnalyze } from '@gege-mn/gege-converter';
import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import reverseLexicon from '../data/reverse_lexicon.json' with { type: 'json' };
import ocrLexicon from '../data/ocr_lexicon.json' with { type: 'json' };
import { isNumericCyrillicToken } from './numbers.js';

const BACK_VOWELS_RE = /[аоуяёы]/;
const FRONT_VOWELS_RE = /[эөүе]/;

// Хүчинтэй кирилл үгсийн сан (урт индексээр багцалсан хурдан хайлт)
const cyrillicValidSet = new Set();
const cyrPrioritySet = new Set();
const cyrByLength = new Map();

function addValidCyr(word, isPriority = false) {
  const w = String(word || '').trim().toLowerCase();
  if (!w || w.length < 2 || !/^[а-яөүё\-]+$/i.test(w)) return;
  if (isPriority) cyrPrioritySet.add(w);
  if (cyrillicValidSet.has(w)) return;
  cyrillicValidSet.add(w);
  let bucket = cyrByLength.get(w.length);
  if (!bucket) {
    bucket = [];
    cyrByLength.set(w.length, bucket);
  }
  bucket.push(w);
}

for (const item of irregulars) addValidCyr(item.cyrillic, true);
for (const item of dictionary.words) addValidCyr(item.cyrillic, true);
for (const cyr of Object.values(reverseLexicon)) addValidCyr(cyr, false);

// Уламжлалт бичгийн хүчинтэй үгсийн сан
const tradValidSet = new Set(ocrLexicon);
for (const item of irregulars) {
  if (item.traditional) tradValidSet.add(item.traditional);
  if (item.obliqueTraditional) tradValidSet.add(item.obliqueTraditional);
}
for (const item of dictionary.words) {
  if (item.traditional) tradValidSet.add(item.traditional);
  if (item.obliqueTraditional) tradValidSet.add(item.obliqueTraditional);
}
for (const trad of Object.keys(reverseLexicon)) {
  if (!trad.includes('\u202F')) tradValidSet.add(trad);
}

function editDistanceAtMost2(a, b) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 99;
  const dp = Array.from({ length: la + 1 }, () => new Uint8Array(lb + 1));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    let rowMin = 99;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > 2) return 99;
  }
  return dp[la][lb];
}

function findCyrillicSuggestions(wordLower, limit = 3) {
  const len = wordLower.length;
  const scored = [];
  for (let dLen = -1; dLen <= 1; dLen++) {
    const bucket = cyrByLength.get(len + dLen);
    if (!bucket) continue;
    for (let i = 0; i < bucket.length; i++) {
      const cand = bucket[i];
      if (cand === wordLower) continue;
      // Хурдан шүүлт: эхний 2 үсгийн ядаж нэг нь таарна
      if (cand[0] !== wordLower[0] && cand[1] !== wordLower[1]) continue;
      const dist = editDistanceAtMost2(wordLower, cand);
      if (dist <= 2) {
        const sameHeadBonus = cand[0] === wordLower[0] ? 0 : 0.4;
        const priorityBonus = cyrPrioritySet.has(cand) ? -0.25 : 0;
        scored.push({ cand, score: dist + sameHeadBonus + priorityBonus });
      }
    }
  }
  scored.sort((x, y) => x.score - y.score || x.cand.localeCompare(y.cand));
  return scored.slice(0, limit).map((s) => s.cand);
}

const TRAD_CONFUSABLE_PAIRS = [
  ['\u182D', '\u182C'],
  ['\u182C', '\u182D'],
  ['\u1828', '\u1820'],
  ['\u1820', '\u1828'],
  ['\u1828', '\u1821'],
  ['\u1821', '\u1828'],
  ['\u1831', '\u1830'],
  ['\u1830', '\u1831'],
  ['\u1830', '\u182C'],
  ['\u182C', '\u1830'],
  ['\u1823', '\u1824'],
  ['\u1824', '\u1823'],
  ['\u1825', '\u1826'],
  ['\u1826', '\u1825'],
];

function findTradConfusableSuggestions(tradWord, limit = 2) {
  if (!tradWord || tradWord.length < 3 || tradValidSet.has(tradWord)) return [];
  const chars = [...tradWord];
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    for (const [a, b] of TRAD_CONFUSABLE_PAIRS) {
      if (chars[i] !== a) continue;
      const trial = chars.slice(0, i).join('') + b + chars.slice(i + 1).join('');
      if (tradValidSet.has(trial) && !out.includes(trial)) {
        out.push(trial);
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}

/**
 * Орчуулгын оролтын үгсийг бодит цагаар шалгаж алдаа ба засвар санал болгоно.
 */
export function proofreadTranslation({ inputText, direction, tokens = [] }) {
  if (!inputText || !inputText.trim()) {
    return { issues: [], errorCount: 0, warningCount: 0 };
  }

  const issues = [];

  if (direction === 'cyr-to-trad') {
    const rawParts = inputText.split(/([ \t\r\n]+)/);
    let cursor = 0;
    let tokIdx = 0;

    for (const part of rawParts) {
      if (!part) continue;
      if (/^[ \t\r\n]+$/.test(part)) {
        cursor += part.length;
        continue;
      }
      const tok = tokens[tokIdx++];
      const coreMatch = part.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}-]+)([^\p{L}\p{N}]*)$/u);
      if (coreMatch) {
        const [, lead, coreWord] = coreMatch;
        const lower = coreWord.toLowerCase();
        const start = cursor + lead.length;
        const end = start + coreWord.length;

        const isCyrWord = /^[а-яөүё\-]+$/i.test(lower);
        if (isCyrWord && lower.length >= 2 && !isNumericCyrillicToken(coreWord)) {
          const inValidDict = cyrillicValidSet.has(lower);
          const hasLocalDef = Boolean(tok?.irregular || tok?.definition);
          const gegeCands = gegeAnalyze(lower)?.[0]?.candidates || [];
          const hasGegeKnown = gegeCands.some((c) => c.provenance !== 'guess');
          const mixedHarmony =
            !inValidDict && BACK_VOWELS_RE.test(lower) && FRONT_VOWELS_RE.test(lower);

          if (mixedHarmony) {
            const suggestions = findCyrillicSuggestions(lower);
            issues.push({
              id: `cyr-${start}`,
              word: coreWord,
              start,
              end,
              severity: 'error',
              category: 'Эгшиг зохицлын алдаа',
              reason: 'Эр болон эм эгшиг нэг үгэнд холилдсон тул үгийн бичлэг буруу байж болзошгүй.',
              suggestions,
            });
          } else if (!inValidDict && !hasLocalDef && !hasGegeKnown && lower.length >= 3) {
            const suggestions = findCyrillicSuggestions(lower);
            const isProperNoun = /^\p{Lu}\p{Ll}+$/u.test(coreWord);
            const hasCloseDist1 = suggestions.some((s) => editDistanceAtMost2(lower, s) === 1);
            if (suggestions.length > 0 && (!isProperNoun || hasCloseDist1)) {
              issues.push({
                id: `cyr-${start}`,
                word: coreWord,
                start,
                end,
                severity: 'error',
                category: 'Зөв бичгийн алдаа',
                reason: 'Толь бичигт олдоогүй эсвэл үсэг гээгдсэн/солигдсон байж болзошгүй.',
                suggestions,
              });
            }
          }
        }
      }
      cursor += part.length;
    }
  } else {
    // Үндэсний бичиг -> Кирилл: @gege-mn/gege-linter дүрмүүд + толь бичгийн цэг/с-х шалгалт
    const cps = [...inputText];
    const cpToUtf16 = [0];
    let u16 = 0;
    for (const ch of cps) {
      u16 += ch.length;
      cpToUtf16.push(u16);
    }

    const lintDiagnostics = lint(inputText);
    for (let i = 0; i < lintDiagnostics.length; i++) {
      const d = lintDiagnostics[i];
      // Монголын сургуулийн хөтөлбөрт NNBSP (U+202F) хэвийн тул зөвхөн жинхэнэ дүрмийн алдааг харуулна
      if (d.rule === 'nnbsp-legacy') continue;
      const start = cpToUtf16[d.start] ?? 0;
      const end = cpToUtf16[d.end] ?? start;
      const slice = inputText.slice(start, end);
      const loc = localize(d, 'mn');
      const reason = typeof loc === 'string' ? loc : loc?.message || d.message || d.rule;
      issues.push({
        id: `lint-${i}-${start}`,
        word: slice || '␣',
        start,
        end,
        severity: d.severity === 'error' ? 'error' : 'warning',
        category: 'Үндэсний бичгийн дүрэм',
        reason,
        suggestions: d.fix !== undefined ? [d.fix] : [],
      });
    }

    // Дан үг бүрийг уламжлалт бичгийн толиор шалгах (цэг, с/х андуурал)
    const rawParts = inputText.split(/([ \t\r\n]+)/);
    let cursor = 0;
    for (const part of rawParts) {
      if (!part) continue;
      if (!/^[ \t\r\n]+$/.test(part)) {
        const cleanTrad = part.replace(/^[\u1800-\u180A.,!?;:]+|[\u1800-\u180A.,!?;:]+$/g, '');
        if (
          cleanTrad.length >= 3 &&
          /^[\u1820-\u1842]+$/.test(cleanTrad) &&
          !tradValidSet.has(cleanTrad)
        ) {
          const leadLen = part.indexOf(cleanTrad);
          const start = cursor + Math.max(0, leadLen);
          const end = start + cleanTrad.length;
          const alreadyLinted = issues.some((it) => it.start <= start && it.end >= end);
          if (!alreadyLinted) {
            const suggestions = findTradConfusableSuggestions(cleanTrad);
            if (suggestions.length > 0) {
              issues.push({
                id: `trad-${start}`,
                word: cleanTrad,
                start,
                end,
                severity: 'warning',
                category: 'Үсгийн цэг / с-х андуурал',
                reason: 'Толь бичигт ойролцоо үг олдлоо (цэг эсвэл с/х ялгааг шалгана уу).',
                suggestions,
              });
            }
          }
        }
      }
      cursor += part.length;
    }
  }

  issues.sort((a, b) => a.start - b.start);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  return { issues, errorCount, warningCount };
}

/**
 * Нэг алдааг хэрэглэгчийн сонгосон үгээр солих
 */
export function applyProofreadFix(inputText, issue, replacement) {
  if (!issue || replacement === undefined || replacement === null) return inputText;
  return inputText.slice(0, issue.start) + replacement + inputText.slice(issue.end);
}

/**
 * Автоматаар засагдах боломжтой бүх алдааг баруунаас зүүн рүү нэг дор засах
 */
export function applyAllProofreadFixes(inputText, issues) {
  const fixable = (issues || [])
    .filter((it) => it.suggestions && it.suggestions.length > 0 && it.start < it.end)
    .sort((a, b) => b.start - a.start);

  let out = inputText;
  let lastAppliedStart = Infinity;
  for (const it of fixable) {
    if (it.end > lastAppliedStart) continue;
    out = out.slice(0, it.start) + it.suggestions[0] + out.slice(it.end);
    lastAppliedStart = it.start;
  }
  return out;
}
