import { analyzeCyrillicWord, findStemMatch } from '../engine/morphology.js';

const lookupCache = new Map();

/**
 * Үгийн тайлбарыг эхлээд дотоод тольноос, дараа нь /api/lookup-оос,
 * амжилтгүй бол дотоод бүтэц задлалын дүрмийн хөдөлгүүрээс гаргаж авна.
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

  // 1. Дотоод irregulars болон dictionary толиос шалгах
  if (!preferRemote) {
    const direct = findStemMatch(clean);
    if (direct?.entry) {
      const res = {
        found: true,
        word: direct.entry.cyrillic,
        traditional: direct.entry.traditional,
        pos: direct.entry.pos,
        meaning: direct.entry.meaning,
        source: direct.isIrregular ? 'irregulars' : 'dictionary',
      };
      lookupCache.set(cacheKey, res);
      return res;
    }
  }

  // 2. Серверлесс прокси (/api/lookup) ашиглах оролдлого
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`/api/lookup?word=${encodeURIComponent(clean)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await resp.json();
        if (data?.found) {
          lookupCache.set(cacheKey, data);
          return data;
        }
      }
    }
  } catch {
    // Статик GitHub Pages эсвэл офлайн үед алдаа гаргалгүй дотоод дүрэм рүү шилжинэ
  }

  // 3. Дотоод үндэс + нөхцөл задлагчаар тайлбар үүсгэх (Graceful fallback)
  const localStem = findStemMatch(clean);
  if (localStem?.entry) {
    const res = {
      found: true,
      word: localStem.entry.cyrillic,
      traditional: localStem.entry.traditional,
      pos: localStem.entry.pos,
      meaning: localStem.entry.meaning,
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
    : `Дотоод тольд бүртгэлгүй тул дүрмийн хөдөлгүүрээр «${analysis.harmony}» эгшгийн зохицолтой үг гэж хөрвүүллээ.`;

  const fallbackRes = {
    found: false,
    fallback: true,
    word: clean,
    pos: 'Дүрмийн задлал',
    meaning: fallbackMeaning,
    source: 'rule',
  };
  lookupCache.set(cacheKey, fallbackRes);
  return fallbackRes;
}
