import { analyzeCyrillicWord, findStemMatch, translateText } from '../engine/morphology.js';

const lookupCache = new Map();
const suggestCache = new Map();

const MN_WIKT_API = 'https://mn.wiktionary.org/w/api.php';

export function getMongolToliSearchUrl(word) {
  return `https://mongoltoli.mn/search.php?opt=1&txt=${encodeURIComponent(String(word || '').trim())}`;
}

function parseWiktionaryExtract(extract, word) {
  if (!extract || typeof extract !== 'string') return null;

  const lines = extract.split(/\r?\n/);
  let currentSection = '';
  const meanings = [];
  const synonyms = [];
  const examples = [];
  let pronunciation = '';
  let pos = '';

  const posMap = {
    'нэр үг': 'Нэр үг',
    'тэмдэг нэр': 'Тэмдэг нэр',
    'үйл үг': 'Үйл үг',
    'төлөөний үг': 'Төлөөний үг',
    'тооны нэр': 'Тооны нэр',
    'дайвар үг': 'Дайвар үг',
    'холбоос үг': 'Холбоос үг',
    'сул үг': 'Сул үг',
    'аялга үг': 'Аялга үг',
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const hMatch = line.match(/^={2,4}\s*(.+?)\s*={2,4}$/);
    if (hMatch) {
      currentSection = hMatch[1].toLowerCase();
      for (const [k, label] of Object.entries(posMap)) {
        if (currentSection.includes(k)) {
          pos = label;
        }
      }
      continue;
    }

    if (currentSection.includes('дуудлага')) {
      if (!pronunciation && /^\[.+\]$/.test(line)) {
        pronunciation = line;
      }
      continue;
    }

    if (currentSection.includes('утга')) {
      // Товч үгийн аймаг таних (ж: "I нэр.", "тэм.", "үйл.")
      if (/^(?:[IVX]+\s*)?(?:нэр|тэм|үйл|дайв|тоо|төл|холб|сул|аял)(?:\.[а-яөү]+)?\.?$/i.test(line)) {
        if (line.includes('тэм')) pos = pos || 'Тэмдэг нэр';
        else if (line.includes('үйл')) pos = pos || 'Үйл үг';
        else if (line.includes('нэр')) pos = pos || 'Нэр үг';
        else if (line.includes('дайв')) pos = pos || 'Дайвар үг';
        continue;
      }
      if (/^(?:холбоо|бусад зүйл|жишээ)/i.test(line)) continue;
      if (line.length >= 3 && meanings.length < 8) {
        meanings.push(line.replace(/^\d+\.\s*/, ''));
      }
      continue;
    }

    if (currentSection.includes('ойролцоо')) {
      if (line.length >= 2 && synonyms.length < 6) {
        synonyms.push(line);
      }
      continue;
    }

    if (currentSection.includes('нийлмэл') || currentSection.includes('хэлц')) {
      if (line.length >= 3 && examples.length < 5) {
        examples.push(line);
      }
    }
  }

  // Хэрэв тусгай === Үгийн утга === хэсэггүй бол ерөнхий тайлбар мөрүүдийг авна
  if (meanings.length === 0) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('=') || line.startsWith('[') || line.startsWith('(')) continue;
      if (/галиглах зарчим/i.test(line)) continue;
      if (line.length >= 6 && meanings.length < 4) {
        meanings.push(line);
      }
    }
  }

  if (meanings.length === 0) return null;

  return {
    word,
    pos: pos || 'Онлайн тайлбар толь',
    pronunciation,
    meanings,
    synonyms,
    examples,
  };
}

async function fetchMnWiktionaryWord(targetWord) {
  const fetchPage = async (title) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `${MN_WIKT_API}?action=query&titles=${encodeURIComponent(
        title
      )}&prop=extracts&explaintext=1&redirects=1&format=json&origin=*`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const page = pages[0];
      if (!page || page.missing || !page.extract) return null;
      return parseWiktionaryExtract(page.extract, page.title || title);
    } catch {
      clearTimeout(timer);
      return null;
    }
  };

  let parsed = await fetchPage(targetWord);
  if (parsed) return parsed;

  // Хэрэв нөхцөлтэй үг бол үндсээр нь давхар хайна
  const analysis = analyzeCyrillicWord(targetWord);
  if (analysis?.stem && analysis.stem !== targetWord && analysis.stem.length >= 2) {
    parsed = await fetchPage(analysis.stem);
    if (parsed) return parsed;
  }

  // Хамгийн сүүлд хайлтын жагсаалтаас ойролцоо үг хайна
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const searchUrl = `${MN_WIKT_API}?action=query&list=search&srsearch=${encodeURIComponent(
      targetWord
    )}&srlimit=3&format=json&origin=*`;
    const sRes = await fetch(searchUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (sRes.ok) {
      const sData = await sRes.json();
      const hitTitle = sData?.query?.search?.[0]?.title;
      if (hitTitle && hitTitle.toLowerCase() === targetWord.toLowerCase()) {
        return await fetchPage(hitTitle);
      }
    }
  } catch {
    // Алгасна
  }

  return null;
}

export async function searchOnlineSuggestions(prefix) {
  const clean = String(prefix || '').trim().toLowerCase();
  if (clean.length < 2) return [];
  if (suggestCache.has(clean)) return suggestCache.get(clean);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `${MN_WIKT_API}?action=opensearch&search=${encodeURIComponent(
      clean
    )}&limit=8&format=json&origin=*`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.[1]) ? data[1].filter(Boolean) : [];
    suggestCache.set(clean, items);
    return items;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

/**
 * 3 шатлалт үгийн тайлбар хайлт:
 *  1. Дотоод толь (preferRemote === false үед түрүүлнэ)
 *  2. Онлайн толь (/api/lookup -> mongoltoli.mn, болон CORS-нээлттэй mn.wiktionary.org)
 *  3. Дотоод үндэс + нөхцөл задлагч + reverse_lexicon fallback
 */
export async function lookupWordMeaning(rawWord, { preferRemote = false } = {}) {
  const clean = String(rawWord || '').trim().toLowerCase();
  if (!clean) {
    return { found: false, word: '', meaning: 'Хайх үгээ оруулна уу.', source: 'rule' };
  }

  const cacheKey = `${clean}:${preferRemote ? 'remote' : 'local'}`;
  if (lookupCache.has(cacheKey)) {
    return lookupCache.get(cacheKey);
  }

  const tradInfo = translateText(clean, 'cyr-to-trad');
  const computedTraditional = tradInfo.outputText || '';
  const computedGalig = tradInfo.galigText || '';
  const mongoltoliUrl = getMongolToliSearchUrl(clean);
  const direct = findStemMatch(clean);

  // 1. Дотоод irregulars болон dictionary толиос шууд авах (хурдан горим)
  if (!preferRemote && direct?.entry) {
    const res = {
      found: true,
      word: direct.entry.cyrillic,
      traditional: direct.entry.traditional,
      galig: computedGalig,
      harmony: direct.entry.harmony,
      pos: direct.entry.pos,
      meaning: direct.entry.meaning,
      meanings: [direct.entry.meaning],
      mongoltoliUrl,
      source: direct.isIrregular ? 'irregulars' : 'dictionary',
    };
    lookupCache.set(cacheKey, res);
    return res;
  }

  // 2a. Серверлесс прокси (/api/lookup -> mongoltoli.mn)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const resp = await fetch(`/api/lookup?word=${encodeURIComponent(clean)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await resp.json();
        if (data?.found) {
          const enriched = {
            ...data,
            traditional: direct?.entry?.traditional || computedTraditional,
            galig: computedGalig,
            meanings: data.meanings || [data.meaning],
            mongoltoliUrl: data.url || mongoltoliUrl,
          };
          lookupCache.set(cacheKey, enriched);
          return enriched;
        }
      }
    }
  } catch {
    // Статик GitHub Pages дээр CORS-нээлттэй онлайн толь руу шууд шилжинэ
  }

  // 2b. CORS-нээлттэй Монгол Викитоль (mn.wiktionary.org) онлайн тайлбар толь
  const wikt = await fetchMnWiktionaryWord(clean);
  if (wikt) {
    const res = {
      found: true,
      word: wikt.word || clean,
      traditional: direct?.entry?.traditional || computedTraditional,
      galig: computedGalig,
      pos: direct?.entry?.pos || wikt.pos,
      pronunciation: wikt.pronunciation,
      meaning: wikt.meanings[0],
      meanings: wikt.meanings,
      synonyms: wikt.synonyms,
      examples: wikt.examples,
      mongoltoliUrl,
      source: 'online_wiktionary',
    };
    lookupCache.set(cacheKey, res);
    return res;
  }

  // 3. Дотоод үндэс + нөхцөл задлагчаар тайлбар үүсгэх (Офлайн үед)
  if (direct?.entry) {
    const res = {
      found: true,
      word: direct.entry.cyrillic,
      traditional: direct.entry.traditional,
      galig: computedGalig,
      harmony: direct.entry.harmony,
      pos: direct.entry.pos,
      meaning: direct.entry.meaning,
      meanings: [direct.entry.meaning],
      mongoltoliUrl,
      source: 'local',
    };
    lookupCache.set(cacheKey, res);
    return res;
  }

  const analysis = analyzeCyrillicWord(clean);
  const segLabels = analysis.segments
    .slice(1)
    .map((s) => `${s.label} (-${s.cyrillic})`)
    .join(', ');

  const fallbackMeaning = segLabels
    ? `«${analysis.stem}» үндсэн дээр ${segLabels} бүтээврүүд залгаж үүссэн үг (${analysis.harmony} эгшгийн зохицол).`
    : `Дотоод болон онлайн санд бэлэн тайлбар олдсонгүй. Дүрмийн хөдөлгүүрээр «${analysis.harmony}» эгшгийн зохицолтой үг гэж хөрвүүллээ.`;

  const fallbackRes = {
    found: false,
    fallback: true,
    word: clean,
    traditional: computedTraditional,
    galig: computedGalig,
    harmony: analysis.harmony,
    pos: 'Дүрмийн задлал',
    meaning: fallbackMeaning,
    meanings: [fallbackMeaning],
    mongoltoliUrl,
    source: 'rule',
  };
  lookupCache.set(cacheKey, fallbackRes);
  return fallbackRes;
}
