/**
 * Монгол тоо, дэс тоо (7-р, 4-р), хувь/бутархай, болон тоонд залгасан тийн ялгалын
 * Кирилл ↔ Үндэсний бичиг (᠐–᠙ + бичгийн хэлбэр) хөрвүүлэлтийн модуль.
 */
import { convertDigitsToArabic, convertDigitsToMongolian } from './transliterate.js';

const NNBSP = '\u202F';

const ONES = [
  null,
  { cyr: 'нэг', trad: 'ᠨᠢᠭᠡ' },
  { cyr: 'хоёр', trad: 'ᠬᠣᠶᠠᠷ' },
  { cyr: 'гурав', trad: 'ᠭᠤᠷᠪᠠ' },
  { cyr: 'дөрөв', trad: 'ᠳᠥᠷᠪᠡ' },
  { cyr: 'тав', trad: 'ᠲᠠᠪᠤ' },
  { cyr: 'зургаа', trad: 'ᠵᠢᠷᠭᠤᠭ᠎ᠠ' },
  { cyr: 'долоо', trad: 'ᠳᠣᠯᠤᠭ᠎ᠠ' },
  { cyr: 'найм', trad: 'ᠨᠠᠶᠢᠮᠠ' },
  { cyr: 'ес', trad: 'ᠶᠢᠰᠦ' },
];

const TENS = [
  null,
  { cyr: 'арван', finalCyr: 'арав', trad: 'ᠠᠷᠪᠠᠨ', finalTrad: 'ᠠᠷᠪᠠ' },
  { cyr: 'хорин', finalCyr: 'хорь', trad: 'ᠬᠣᠷᠢᠨ', finalTrad: 'ᠬᠣᠷᠢ' },
  { cyr: 'гучин', finalCyr: 'гуч', trad: 'ᠭᠤᠴᠢᠨ', finalTrad: 'ᠭᠤᠴᠢ' },
  { cyr: 'дөчин', finalCyr: 'дөч', trad: 'ᠳᠥᠴᠢᠨ', finalTrad: 'ᠳᠥᠴᠢ' },
  { cyr: 'тавин', finalCyr: 'тавь', trad: 'ᠲᠠᠪᠢᠨ', finalTrad: 'ᠲᠠᠪᠢ' },
  { cyr: 'жаран', finalCyr: 'жар', trad: 'ᠵᠢᠷᠠᠨ', finalTrad: 'ᠵᠢᠷᠠ' },
  { cyr: 'далан', finalCyr: 'дал', trad: 'ᠳᠠᠯᠠᠨ', finalTrad: 'ᠳᠠᠯᠠ' },
  { cyr: 'наян', finalCyr: 'ная', trad: 'ᠨᠠᠶᠠᠨ', finalTrad: 'ᠨᠠᠶᠠ' },
  { cyr: 'ерэн', finalCyr: 'ер', trad: 'ᠶᠢᠷᠡᠨ', finalTrad: 'ᠶᠢᠷᠡ' },
];

const FEMININE_DIGITS = new Set([4, 9]);

function detectNumberHarmony(numInt) {
  if (!Number.isFinite(numInt) || numInt === 0) return 'эр';
  const lastTwo = Math.abs(numInt) % 100;
  const lastOne = lastTwo % 10;
  if (lastOne !== 0) {
    return FEMININE_DIGITS.has(lastOne) ? 'эм' : 'эр';
  }
  const tenDigit = Math.floor(lastTwo / 10);
  if (tenDigit !== 0) {
    return FEMININE_DIGITS.has(tenDigit) ? 'эм' : 'эр';
  }
  // 100, 1000, 1000000 -> эр (зуу, мянга, сая)
  return 'эр';
}

function underThousandToWords(n) {
  const cyrParts = [];
  const tradParts = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  const tens = Math.floor(rem / 10);
  const ones = rem % 10;

  if (hundreds > 0) {
    if (hundreds > 1) {
      cyrParts.push(ONES[hundreds].cyr);
      tradParts.push(ONES[hundreds].trad);
    }
    cyrParts.push(rem === 0 ? 'зуу' : 'зуун');
    tradParts.push(rem === 0 ? 'ᠵᠠᠭᠤ' : 'ᠵᠠᠭᠤᠨ');
  }
  if (tens > 0) {
    cyrParts.push(ones === 0 ? TENS[tens].finalCyr : TENS[tens].cyr);
    tradParts.push(ones === 0 ? TENS[tens].finalTrad : TENS[tens].trad);
  }
  if (ones > 0) {
    cyrParts.push(ONES[ones].cyr);
    tradParts.push(ONES[ones].trad);
  }
  return { cyrParts, tradParts };
}

/**
 * Бүхэл тоог монгол үгээр (Кирилл + Үндэсний бичиг + Эгшиг зохицол) буцаана (0..999,999,999)
 */
export function numberToMongolianWords(numStr) {
  const clean = String(numStr || '').replace(/[^\d]/g, '');
  if (!clean) return { cyrillic: '', traditional: '', harmony: 'эр' };
  const n = Number.parseInt(clean, 10);
  if (!Number.isFinite(n) || n < 0 || n > 999999999) {
    return {
      cyrillic: clean,
      traditional: convertDigitsToMongolian(clean),
      harmony: 'эр',
    };
  }
  if (n === 0) {
    return { cyrillic: 'тэг', traditional: 'ᠲᠡᠭ', harmony: 'эм' };
  }

  const harmony = detectNumberHarmony(n);
  const cyr = [];
  const trad = [];

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const rest = n % 1000;

  if (millions > 0) {
    if (millions > 1) {
      const m = underThousandToWords(millions);
      cyr.push(...m.cyrParts);
      trad.push(...m.tradParts);
    }
    cyr.push('сая');
    trad.push('ᠰᠠᠶ᠎ᠠ');
  }
  if (thousands > 0) {
    if (thousands > 1) {
      const k = underThousandToWords(thousands);
      cyr.push(...k.cyrParts);
      trad.push(...k.tradParts);
    }
    cyr.push('мянга');
    trad.push('ᠮᠢᠩᠭ᠎ᠠ');
  }
  if (rest > 0) {
    const r = underThousandToWords(rest);
    cyr.push(...r.cyrParts);
    trad.push(...r.tradParts);
  }

  return {
    cyrillic: cyr.join(' '),
    traditional: trad.join(' '),
    harmony,
  };
}

const ORDINAL_CYR_RE = /^(\d+)-(р|дугаар|дүгээр)$/i;
const CASE_NUM_CYR_RE = /^(\d+)-(д|т|нд|аас|ээс|оос|өөс|ын|ийн|ны|ний|аар|ээр|оор|өөр)$/i;
const GENERAL_NUM_CYR_RE = /^\d+(?:[.,:/-]\d+)*%?$/;

export function isNumericCyrillicToken(coreWord) {
  if (!coreWord) return false;
  return (
    ORDINAL_CYR_RE.test(coreWord) ||
    CASE_NUM_CYR_RE.test(coreWord) ||
    GENERAL_NUM_CYR_RE.test(coreWord)
  );
}

function mapNumericCaseSuffix(suffixLower, harmony) {
  const isFem = harmony === 'эм';
  if (suffixLower === 'д' || suffixLower === 'т' || suffixLower === 'нд') {
    return {
      trad: `${NNBSP}${isFem ? 'ᠳᠦ' : 'ᠳᠤ'}`,
      label: 'Өгөх орших (-д/-т)',
    };
  }
  if (/^(аас|ээс|оос|өөс)$/.test(suffixLower)) {
    return {
      trad: `${NNBSP}${isFem ? 'ᠡᠴᠡ' : 'ᠠᠴᠠ'}`,
      label: 'Гарахын тийн ялгал (-аас/-ээс)',
    };
  }
  if (/^(ын|ийн|ны|ний)$/.test(suffixLower)) {
    return {
      trad: `${NNBSP}${isFem ? 'ᠦᠨ' : 'ᠤᠨ'}`,
      label: 'Харьяалахын тийн ялгал (-ын/-ийн)',
    };
  }
  return {
    trad: `${NNBSP}${isFem ? 'ᠪᠡᠷ' : 'ᠪᠠᠷ'}`,
    label: 'Үйлдэхийн тийн ялгал (-аар/-ээр)',
  };
}

/**
 * Кирилл тоон тэмдэглэгээг Үндэсний бичиг + X-Ray бүтээврүүд рүү буулгах
 */
export function translateNumericCyrToTrad(coreWord, convertNumbers = true) {
  const ordMatch = coreWord.match(ORDINAL_CYR_RE);
  if (ordMatch) {
    const [, digits, rawSuf] = ordMatch;
    const words = numberToMongolianWords(digits);
    const isFem = words.harmony === 'эм';
    const ordTrad = `${NNBSP}${isFem ? 'ᠳᠦᠭᠡᠷ' : 'ᠳᠤᠭᠠᠷ'}`;
    const numPart = convertNumbers ? convertDigitsToMongolian(digits) : digits;
    return {
      output: numPart + ordTrad,
      harmony: words.harmony,
      spokenCyrillic: `${words.cyrillic} ${isFem ? 'дүгээр' : 'дугаар'}`,
      spokenTraditional: `${words.traditional}${ordTrad}`,
      segments: [
        {
          type: 'root',
          cyrillic: digits,
          traditional: numPart,
          label: 'Тоон язгуур',
          explanation: `Монгол тоо: «${words.cyrillic}» (${words.traditional})`,
        },
        {
          type: 'inflectional',
          cyrillic: rawSuf.toLowerCase(),
          traditional: ordTrad,
          label: 'Дэс тооны нөхцөл',
          separated: true,
          explanation: `Дэс тооны «${isFem ? '-дүгээр ( ᠳᠦᠭᠡᠷ)' : '-дугаар ( ᠳᠤᠭᠠᠷ)'}» нөхцөл (${words.harmony} эгшигтэй).`,
        },
      ],
    };
  }

  const caseMatch = coreWord.match(CASE_NUM_CYR_RE);
  if (caseMatch) {
    const [, digits, rawSuf] = caseMatch;
    const sufLower = rawSuf.toLowerCase();
    const words = numberToMongolianWords(digits);
    const mapped = mapNumericCaseSuffix(sufLower, words.harmony);
    const numPart = convertNumbers ? convertDigitsToMongolian(digits) : digits;
    return {
      output: numPart + mapped.trad,
      harmony: words.harmony,
      spokenCyrillic: `${words.cyrillic}-${sufLower}`,
      spokenTraditional: `${words.traditional}${mapped.trad}`,
      segments: [
        {
          type: 'root',
          cyrillic: digits,
          traditional: numPart,
          label: 'Тоон язгуур',
          explanation: `Монгол тоо: «${words.cyrillic}» (${words.traditional})`,
        },
        {
          type: 'inflectional',
          cyrillic: sufLower,
          traditional: mapped.trad,
          label: mapped.label,
          separated: true,
          explanation: `Тоонд залгасан нөхцөл (${words.harmony} эгшиг зохицол).`,
        },
      ],
    };
  }

  // Энгийн тоо, он сар өдөр, бутархай, муж (15-20, 3.5, 100%, 2026)
  const numOut = convertNumbers ? convertDigitsToMongolian(coreWord) : coreWord;
  const isPureInt = /^\d+$/.test(coreWord);
  const words = isPureInt ? numberToMongolianWords(coreWord) : null;

  return {
    output: numOut,
    harmony: words?.harmony || 'саармаг',
    spokenCyrillic: words?.cyrillic || coreWord,
    spokenTraditional: words?.traditional || numOut,
    segments: [
      {
        type: 'root',
        cyrillic: coreWord,
        traditional: numOut,
        label: 'Тоо',
        explanation: words?.cyrillic
          ? `Тооны бичлэг: «${words.cyrillic}» (${words.traditional})`
          : convertNumbers
            ? 'Монгол бичгийн тоон тэмдэглэгээ (᠐–᠙)'
            : 'Тоон тэмдэглэгээ',
      },
    ],
  };
}

const TRAD_ORD_RE = /^([\u1810-\u1819]+)\u202F?(?:ᠳᠤᠭᠠᠷ|ᠳᠦᠭᠡᠷ)$/;
const TRAD_CASE_RE =
  /^([\u1810-\u1819]+)\u202F(ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠤᠨ|ᠦᠨ|ᠪᠠᠷ|ᠪᠡᠷ)$/;

/**
 * Үндэсний бичгийн тоо (᠗ ᠳᠤᠭᠠᠷ, ᠒᠐᠒᠖-ᠳ, ᠑᠕-᠒᠐, ᠒᠐᠒᠖) -> Кирилл тоо
 */
export function translateNumericTradToCyr(coreWord) {
  if (!/[\u1810-\u1819]/.test(coreWord)) return null;

  const ordM = coreWord.match(TRAD_ORD_RE);
  if (ordM) {
    const arabic = convertDigitsToArabic(ordM[1]);
    return {
      output: `${arabic}-р`,
      stem: arabic,
      segments: [
        { type: 'root', cyrillic: arabic, traditional: ordM[1], label: 'Тоо', explanation: `Монгол тоо: ${arabic}` },
        { type: 'inflectional', cyrillic: '-р', traditional: coreWord.slice(ordM[1].length), label: 'Дэс тооны нөхцөл', separated: true, explanation: 'Дэс тоо (-р).' },
      ],
    };
  }

  const caseM = coreWord.match(TRAD_CASE_RE);
  if (caseM) {
    const arabic = convertDigitsToArabic(caseM[1]);
    const sufTrad = caseM[2];
    const words = numberToMongolianWords(arabic);
    const isFem = words.harmony === 'эм';
    let cyrSuf = 'д';
    if (sufTrad === 'ᠠᠴᠠ' || sufTrad === 'ᠡᠴᠡ') cyrSuf = isFem ? 'өөс' : 'аас';
    else if (sufTrad === 'ᠤᠨ' || sufTrad === 'ᠦᠨ') cyrSuf = isFem ? 'ийн' : 'ын';
    else if (sufTrad === 'ᠪᠠᠷ' || sufTrad === 'ᠪᠡᠷ') cyrSuf = isFem ? 'ээр' : 'аар';
    return {
      output: `${arabic}-${cyrSuf}`,
      stem: arabic,
      segments: [
        { type: 'root', cyrillic: arabic, traditional: caseM[1], label: 'Тоо', explanation: `Монгол тоо: ${arabic}` },
        { type: 'inflectional', cyrillic: `-${cyrSuf}`, traditional: `${NNBSP}${sufTrad}`, label: 'Тийн ялгал', separated: true, explanation: 'Тооны тийн ялгал.' },
      ],
    };
  }

  const arabic = convertDigitsToArabic(coreWord);
  return {
    output: arabic,
    stem: arabic,
    segments: [
      {
        type: 'root',
        cyrillic: arabic,
        traditional: coreWord,
        label: 'Тоо',
        explanation: 'Монгол бичгийн тоо (᠐–᠙)',
      },
    ],
  };
}
