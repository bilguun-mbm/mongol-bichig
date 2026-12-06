import { detectTraditionalHarmony, getEffectiveHarmony } from './harmony.js';

const TRAD_VOWELS = new Set(['\u1820', '\u1821', '\u1822', '\u1823', '\u1824', '\u1825', '\u1826', '\u1827']);

/**
 * Үндэсний бичгийн үг эгшгээр төгссөн эсэхийг шалгана
 */
export function endsWithTraditionalVowel(tradWord) {
  if (!tradWord) return false;
  const cleaned = tradWord.replace(/[\u180B-\u180F]/g, '');
  const last = cleaned[cleaned.length - 1];
  return TRAD_VOWELS.has(last);
}

/**
 * Үндэсний бичгийн үгийн сүүлчийн цэвэр үсгийг буцаана (FVS, MVS хасна)
 */
export function getLastTraditionalLetter(tradWord) {
  if (!tradWord) return '';
  const cleaned = tradWord.replace(/[\u180B-\u180F]/g, '');
  return cleaned[cleaned.length - 1] || '';
}

/**
 * Ижил дүрст үгсийг харьцуулахад ашиглах дүрсний түлхүүр (o/u, ö/ü, FVS, MVS жигдрүүлэлт)
 */
export function normalizeTraditionalVisual(tradWord) {
  if (!tradWord) return '';
  return tradWord
    .replace(/[\u180B-\u180F]/g, '')
    .replace(/\u1822\u1822/g, '\u1836\u1822') // ᠢᠢ -> ᠶᠢ (жишээ: ᠠᠢᠢᠮᠠᠭ == ᠠᠶᠢᠮᠠᠭ)
    .replace(/\u1888|\u188A/g, '\u182C') // ᢈ (Галиг х) -> ᠬ
    .replace(/\u1889/g, '\u182D') // ᢉ (Галиг г) -> ᠭ
    .replace(/\u1824/g, '\u1823') // ᠤ -> ᠣ
    .replace(/\u1826/g, '\u1825'); // ᠦ -> ᠥ
}

/**
 * Кирилл үндсийг дүрмийн дагуу үндэсний бичигт хөрвүүлэх (толь бичигт байхгүй үед)
 */
export function cyrillicToTraditionalRuleBased(word, forcedHarmony = null) {
  if (!word) return '';
  const lower = word.toLowerCase();
  const harmony = forcedHarmony || getEffectiveHarmony(lower);
  const isMasc = harmony === 'эр';

  let out = '';
  let i = 0;
  let seenFirstVowel = false;

  while (i < lower.length) {
    const ch = lower[i];
    const next = lower[i + 1] || '';
    const next2 = lower[i + 2] || '';
    const pair = ch + next;

    // Нэгдүгээр үеэс хойших богино/уруулын о, ө -> у, ү (сонгодог зөв бичих зүй)
    const oVowel = seenFirstVowel ? '\u1824' : '\u1823';
    const oeVowel = seenFirstVowel ? '\u1826' : '\u1825';

    // нг нийлэмж
    if (pair === 'нг') {
      out += '\u1829'; // ᠩ
      i += 2;
      continue;
    }

    // Хоёр эгшиг буюу урт эгшиг
    if (pair === 'аа') { out += '\u1820'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'ээ') { out += '\u1821'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'ий') { out += '\u1822'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'оо') { out += oVowel; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'уу') { out += '\u1824'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'өө') { out += oeVowel; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'үү') { out += '\u1826'; seenFirstVowel = true; i += 2; continue; }

    // Хос эгшиг (ай, ой, уй, эй, өй, үй)
    if (pair === 'ай') { out += '\u1820\u1836\u1822'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'ой') { out += oVowel + '\u1836\u1822'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'уй') { out += '\u1824\u1836\u1822'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'эй') { out += '\u1821\u1836\u1822'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'өй') { out += oeVowel + '\u1836\u1822'; seenFirstVowel = true; i += 2; continue; }
    if (pair === 'үй') { out += '\u1826\u1836\u1822'; seenFirstVowel = true; i += 2; continue; }

    // Иотжуулсан эгшгүүд
    if (ch === 'я') {
      out += '\u1836\u1820'; // ᠶᠠ
      seenFirstVowel = true;
      i += next === 'а' ? 2 : 1;
      continue;
    }
    if (ch === 'ё') {
      out += '\u1836' + oVowel; // ᠶᠣ / ᠶᠤ
      seenFirstVowel = true;
      i += next === 'о' ? 2 : 1;
      continue;
    }
    if (ch === 'е') {
      out += '\u1836\u1821'; // ᠶᠡ
      seenFirstVowel = true;
      i += next === 'э' ? 2 : 1;
      continue;
    }
    if (ch === 'ю') {
      const vowel = isMasc ? '\u1824' : '\u1826';
      out += '\u1836' + vowel;
      seenFirstVowel = true;
      i += (next === 'у' || next === 'ү') ? 2 : 1;
      continue;
    }

    // Гийгүүлэгч ба эгшигүүд
    switch (ch) {
      case 'а': out += '\u1820'; seenFirstVowel = true; break;
      case 'э': out += '\u1821'; seenFirstVowel = true; break;
      case 'и':
      case 'й':
      case 'ы':
      case 'ь':
        out += '\u1822';
        seenFirstVowel = true;
        break;
      case 'ъ':
        break;
      case 'о': out += oVowel; seenFirstVowel = true; break;
      case 'у': out += '\u1824'; seenFirstVowel = true; break;
      case 'ө': out += oeVowel; seenFirstVowel = true; break;
      case 'ү': out += '\u1826'; seenFirstVowel = true; break;
      case 'н': out += '\u1828'; break;
      case 'б':
      case 'в':
        out += '\u182A'; // Уугуул монгол бичигт ихэвчлэн ᠪ
        break;
      case 'п': out += '\u182B'; break;
      case 'х': out += '\u182C'; break;
      case 'г': out += '\u182D'; break;
      case 'м': out += '\u182E'; break;
      case 'л': out += '\u182F'; break;
      case 'с': out += '\u1830'; break;
      case 'ш':
        // ши -> ᠰᠢ
        if (next === 'и' || next === 'ү' || (next === 'у' && next2 === '')) {
          out += '\u1830';
        } else {
          out += '\u1831';
        }
        break;
      case 'т': out += '\u1832'; break;
      case 'д': out += '\u1833'; break;
      case 'ч':
      case 'ц':
        out += '\u1834'; // ᠴ
        break;
      case 'ж':
      case 'з':
        out += '\u1835'; // ᠵ
        break;
      case 'р': out += '\u1837'; break;
      case 'ф': out += '\u1839'; break;
      case 'к': out += '\u183A'; break;
      default:
        out += ch;
        break;
    }
    i += 1;
  }

  return out;
}

const TRAD_TO_CYR_BASE = {
  '\u1820': 'а',
  '\u1821': 'э',
  '\u1822': 'и',
  '\u1823': 'о',
  '\u1824': 'у',
  '\u1825': 'ө',
  '\u1826': 'ү',
  '\u1827': 'э',
  '\u1828': 'н',
  '\u1829': 'нг',
  '\u182A': 'б',
  '\u182B': 'п',
  '\u182C': 'х',
  '\u182D': 'г',
  '\u182E': 'м',
  '\u182F': 'л',
  '\u1830': 'с',
  '\u1831': 'ш',
  '\u1832': 'т',
  '\u1833': 'д',
  '\u1834': 'ч',
  '\u1835': 'ж',
  '\u1836': 'й',
  '\u1837': 'р',
  '\u1838': 'в',
  '\u1839': 'ф',
  '\u183A': 'к',
  '\u183B': 'к',
  '\u183C': 'ц',
  '\u183D': 'з',
  '\u183E': 'х',
};

/**
 * Үндэсний бичгийн үндсийг дүрмийн дагуу кирилл бичигт буулгах (тольд байхгүй үед)
 */
export function traditionalToCyrillicRuleBased(tradWord) {
  if (!tradWord) return '';
  const harmony = detectTraditionalHarmony(tradWord);
  // FVS (U+180B..U+180D, U+180F)-г цэвэрлэж, U+1889 (Галиг г)->ᠭ, MVS (U+180E)-г хадгалж шалгана
  const raw = tradWord
    .replace(/[\u180B-\u180D\u180F]/g, '')
    .replace(/\u1889/g, '\u182D');
  const cleaned = raw.replace(/\u180E/g, '');
  if (!cleaned) return '';

  const firstVowelMatch = [...cleaned].find((c) => TRAD_VOWELS.has(c));
  const initialLabialO = firstVowelMatch === '\u1823';
  const initialLabialOe = firstVowelMatch === '\u1825';
  let labialActiveO = initialLabialO;
  let labialActiveOe = initialLabialOe;
  let out = '';

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1] || '';
    const next2 = cleaned[i + 2] || '';
    const next3 = cleaned[i + 3] || '';
    const next4 = cleaned[i + 4] || '';

    // Сонгодог ᠢᠢ -> ᠶᠢ хос эгшиг (жишээ: ᠠᠢᠢᠮᠠᠭ -> аймаг)
    if (next === '\u1822' && next2 === '\u1822' && TRAD_VOWELS.has(ch) && ch !== '\u1822') {
      const diphMap = {
        '\u1820': 'ай',
        '\u1823': 'ой',
        '\u1824': labialActiveO ? 'ой' : 'уй',
        '\u1821': 'эй',
        '\u1825': 'өй',
        '\u1826': labialActiveOe ? 'өй' : 'үй',
      };
      if (diphMap[ch]) {
        out += diphMap[ch];
        i += 2;
        continue;
      }
    }

    // Хос эгшиг: V + ᠶ + ᠢ -> ай, ой, уй, эй, өй, үй
    if (next === '\u1836' && next2 === '\u1822') {
      const diphMap = {
        '\u1820': 'ай',
        '\u1823': 'ой',
        '\u1824': labialActiveO ? 'ой' : 'уй',
        '\u1821': 'эй',
        '\u1825': 'өй',
        '\u1826': labialActiveOe ? 'өй' : 'үй',
        '\u1822': 'ий',
      };
      if (diphMap[ch]) {
        out += diphMap[ch];
        i += 2;
        continue;
      }
    }

    // ᠶ + эгшиг -> я, ё, е, ю
    if (ch === '\u1836') {
      if (next === '\u1820') { out += 'я'; i++; continue; }
      if (next === '\u1823') { out += 'ё'; i++; continue; }
      if (next === '\u1821') { out += 'е'; i++; continue; }
      if (next === '\u1824') { out += 'юу'; i++; continue; }
      if (next === '\u1826') { out += 'юү'; i++; continue; }
      if (next === '\u1822' && i > 0) { out += 'й'; continue; }
    }

    // V-г-V-г-V үед (жишээ: ᠨᠣᠭᠣᠭᠠᠷᠠᠨ -> ногоорон) эхний «г»-г хадгалж хоёр дахь «г»-г урт эгшиг болгоно
    const hasFollowingVGV =
      next === '\u182D' &&
      TRAD_VOWELS.has(next2) &&
      next3 === '\u182D' &&
      TRAD_VOWELS.has(next4);

    // V-г-V урт эгшиг сэргээлт (эхний «г» нь үндсэн гийгүүлэгч биш үед)
    if (!hasFollowingVGV) {
      if (ch === '\u1820' && next === '\u182D' && next2 === '\u1820') { out += 'аа'; i += 2; continue; }
      if (ch === '\u1821' && next === '\u182D' && next2 === '\u1821') { out += 'ээ'; i += 2; continue; }
      if ((ch === '\u1820' || ch === '\u1824') && next === '\u182D' && next2 === '\u1824') {
        out += 'уу';
        labialActiveO = false;
        i += 2;
        continue;
      }
      if (ch === '\u1824' && next === '\u182D' && next2 === '\u1820') { out += 'аа'; i += 2; continue; }
      if ((ch === '\u1821' || ch === '\u1822' || ch === '\u1826') && next === '\u182D' && next2 === '\u1826') {
        out += 'үү';
        labialActiveOe = false;
        i += 2;
        continue;
      }
      if (ch === '\u1823' && next === '\u182D' && (next2 === '\u1823' || next2 === '\u1824')) { out += 'оо'; i += 2; continue; }
      if (ch === '\u1823' && next === '\u182D' && next2 === '\u1820') { out += 'оо'; i += 2; continue; }
      if (ch === '\u1825' && next === '\u182D' && (next2 === '\u1825' || next2 === '\u1826' || next2 === '\u1821')) { out += 'өө'; i += 2; continue; }
    }

    // Сонгодог ᠭᠰᠠᠨ / ᠭᠰᠡᠨ -> орчин цагийн сан / сэн / сон / сөн (галиг үлдээхгүй)
    if (ch === '\u182D' && next === '\u1830' && (next2 === '\u1820' || next2 === '\u1821' || next2 === '\u1823' || next2 === '\u1825')) {
      continue;
    }

    // ᠩ (нг): ᠭ/ᠬ-ийн өмнө эсвэл үгийн төгсгөлд богино «н» (жишээ: хонгор, тунгалаг)
    if (ch === '\u1829') {
      if (!next || next === '\u182D' || next === '\u182C') {
        out += 'н';
      } else {
        out += 'нг';
      }
      continue;
    }

    // Олон үет үгийн эцсийн ᠯᠢ -> ль (байгаль, сургууль, хууль)
    if (ch === '\u182F' && next === '\u1822' && i + 1 === cleaned.length - 1 && i >= 2) {
      out += 'ль';
      i++;
      continue;
    }

    // ᠰᠢ -> ши
    if (ch === '\u1830' && next === '\u1822') {
      out += 'ши';
      i++;
      continue;
    }

    // ᠪ дундын байрлалд:
    //  - эгшиг эсвэл р-ийн дараа эгшгийн өмнө -> в (харвахад, арван, яваад, сэврэй)
    //  - эгшгийн дараа гийгүүлэгчийн өмнө -> в (хөвсгөл, дэвтэр, өвс, авсан, явсан, зөвшөөрөх)
    //  - харин л, м, н-ийн дараа үргэлж «б» хэвээр үлдэнэ (холбоо, далбаа, хэлбэр, баянбүрд, алба)
    if (
      ch === '\u182A' &&
      i > 0 &&
      ((TRAD_VOWELS.has(cleaned[i - 1]) && (TRAD_VOWELS.has(next) || '\u1830\u1831\u1832\u1833\u1834\u1835\u182F\u1837\u1828\u182C\u182D'.includes(next))) ||
        (cleaned[i - 1] === '\u1837' && TRAD_VOWELS.has(next)))
    ) {
      out += 'в';
      continue;
    }

    // Уруулын эгшгийн зохицол сэргээх (хоёрдугаар үеэс хойших а/у -> о, э/ү -> ө)
    if (ch === '\u1820' && labialActiveO && out.length > 0) {
      out += 'о';
      continue;
    }
    if (ch === '\u1821' && labialActiveOe && out.length > 0) {
      out += 'ө';
      continue;
    }
    if (ch === '\u1824') {
      if (labialActiveO && out.length > 0) {
        out += 'о';
      } else {
        labialActiveO = false;
        out += 'у';
      }
      continue;
    }
    if (ch === '\u1826') {
      if (labialActiveOe && out.length > 0) {
        out += 'ө';
      } else {
        labialActiveOe = false;
        out += 'ү';
      }
      continue;
    }

    const mapped = TRAD_TO_CYR_BASE[ch];
    if (mapped) {
      out += mapped;
    } else if (harmony === 'эр' || harmony === 'эм') {
      out += ch;
    }
  }

  // Орхиц (MVS \u180E)-оор төгссөн бол эцсийн балархай эгшиг «а/э»-г хасна (нэр, сар, дээр),
  // ГЭХДЭЭ ᠭ᠎ᠠ / ᠭ᠎ᠡ нь урт эгшиг (залгаа, далбаа, хураа) тул хасахгүй!
  if (/\u180E[\u1820\u1821]$/.test(raw) && !/\u182D\u180E[\u1820\u1821]$/.test(raw) && out.length >= 2 && /[аэоө]$/.test(out)) {
    out = out.slice(0, -1);
  }

  // Галиг үлдэгдлийг орчин цагийн кирилл зөв бичиг рүү жигдрүүлэх
  out = out
    .replace(/^ниругу/i, 'нуруу')
    .replace(/^нигэд/i, 'нэгд')
    .replace(/([аэоөуү])и(н|г|д|с|т|р|л|м|в|х)?$/i, '$1й$2')
    .replace(/(тэндэ|эндэ|дээрэ|дооро|гадна|дотор)хи$/i, (_, stem) => stem.replace(/[аэоө]$/, '') + 'х')
    .replace(/ажаи$/i, 'ажээ')
    .replace(/эжэи$/i, 'эжээ')
    .replace(/азай$/i, 'ажээ')
    .replace(/нугуд/gi, 'нууд')
    .replace(/нүгүд/gi, 'нүүд')
    .replace(/явугад$/i, 'яваад')
    .replace(/яваад[аэ]$/i, 'яваад')
    .replace(/яридаг$/i, 'ярьдаг')
    .replace(/нэрэлэхү?$/i, 'нэрлэх')
    .replace(/эзэлэдэг$/i, 'эзэлдэг')
    .replace(/үлэдэсэн$/i, 'үлдсэн')
    .replace(/бадарасан$/i, 'бадарсан')
    .replace(/бударасан$/i, 'бутарсан')
    .replace(/будрасан$/i, 'бутарсан')
    .replace(/тария$/i, 'тариа')
    .replace(/([аэоөуү])ияр$/i, '$1аар')
    .replace(/иар$/i, 'аар')
    .replace(/иэр$/i, 'ээр');

  return out;
}

const GALIK_CHAR_MAP = {
  '\u1820': 'а',
  '\u1821': 'э',
  '\u1822': 'и',
  '\u1823': 'о',
  '\u1824': 'у',
  '\u1825': 'ө',
  '\u1826': 'ү',
  '\u1827': 'э',
  '\u1828': 'н',
  '\u1829': 'нг',
  '\u182A': 'б',
  '\u182B': 'п',
  '\u182C': 'х',
  '\u182D': 'г',
  '\u182E': 'м',
  '\u182F': 'л',
  '\u1830': 'с',
  '\u1831': 'ш',
  '\u1832': 'т',
  '\u1833': 'д',
  '\u1834': 'ч',
  '\u1835': 'ж',
  '\u1836': 'й',
  '\u1837': 'р',
  '\u1838': 'в',
  '\u1839': 'ф',
  '\u183A': 'к',
  '\u183B': 'к',
  '\u183C': 'ц',
  '\u183D': 'з',
  '\u183E': 'х',
  '\u183F': 'з',
  '\u1840': 'лх',
  '\u1841': 'ж',
  '\u1842': 'ч',
  '\u1889': 'г',
  '\u1802': ',',
  '\u1803': '.',
  '\u1804': ':',
  '\u1805': ';',
};

/**
 * Үндэсний бичгийг үсэгчлэн галиглах (жишээ: ᠮᠣᠩᠭᠤᠯ -> монггул, ᠮᠣᠩᠭᠤᠯ ᠤᠨ -> монггул-ун)
 */
export function traditionalToGalig(tradText) {
  if (!tradText) return '';
  let out = '';
  const cleaned = convertDigitsToArabic(String(tradText)).replace(/[\u180B-\u180F]/g, '');

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const prev = i > 0 ? cleaned[i - 1] : '';
    const next = i + 1 < cleaned.length ? cleaned[i + 1] : '';

    if (ch === '\u202F') {
      out += '-';
      continue;
    }

    // Үгийн буюу хэсгийн эхний ᠶ + эгшиг -> я, ё, е, ю
    const atWordStart = i === 0 || /[\s\u202F.,;:!?()«»"'\-]/.test(prev);
    if (ch === '\u1836' && atWordStart) {
      if (next === '\u1820') { out += 'я'; i++; continue; }
      if (next === '\u1823' || next === '\u1824') { out += next === '\u1823' ? 'ё' : 'ю'; i++; continue; }
      if (next === '\u1821') { out += 'е'; i++; continue; }
      if (next === '\u1825' || next === '\u1826') { out += 'юү'; i++; continue; }
    }

    if (GALIK_CHAR_MAP[ch]) {
      out += GALIK_CHAR_MAP[ch];
    } else {
      out += ch;
    }
  }

  return out;
}

/**
 * Араб тоог (0-9) Монгол бичгийн тоонд (᠐-᠙) хөрвүүлнэ
 */
export function convertDigitsToMongolian(text) {
  if (!text) return '';
  return String(text).replace(/[0-9]/g, (d) => String.fromCharCode(0x1810 + Number(d)));
}

/**
 * Монгол бичгийн тоог (᠐-᠙) араб тоонд (0-9) хөрвүүлнэ
 */
export function convertDigitsToArabic(text) {
  if (!text) return '';
  return String(text).replace(/[\u1810-\u1819]/g, (d) => String(d.charCodeAt(0) - 0x1810));
}
