import grammarRules from '../data/grammar_rules.json' with { type: 'json' };
import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import {
  detectCyrillicHarmony,
  detectTraditionalHarmony,
  getCyrillicVowelRow,
  getEffectiveHarmony,
} from './harmony.js';
import {
  convertDigitsToArabic,
  convertDigitsToMongolian,
  cyrillicToTraditionalRuleBased,
  endsWithTraditionalVowel,
  getLastTraditionalLetter,
  normalizeTraditionalVisual,
  traditionalToCyrillicRuleBased,
  traditionalToGalig,
} from './transliterate.js';

export const NNBSP = '\u202F';
export const MVS = '\u180E';

// Индексүүд үүсгэх
const irregularsMap = new Map();
const dictMap = new Map();
const tradIrregularsMap = new Map();
const tradDictMap = new Map();
const obliqueTradMap = new Map();
const tradIrregularsVisualMap = new Map();
const tradDictVisualMap = new Map();
const obliqueTradVisualMap = new Map();
const visualHomographMap = new Map();

for (const entry of irregulars) {
  const key = entry.cyrillic.toLowerCase();
  irregularsMap.set(key, entry);
  tradIrregularsMap.set(entry.traditional, entry);
  const visTrad = normalizeTraditionalVisual(entry.traditional);
  if (!tradIrregularsVisualMap.has(visTrad)) {
    tradIrregularsVisualMap.set(visTrad, entry);
  }
  if (entry.obliqueTraditional && entry.obliqueTraditional !== entry.traditional) {
    obliqueTradMap.set(entry.obliqueTraditional, entry);
    const visObl = normalizeTraditionalVisual(entry.obliqueTraditional);
    if (!obliqueTradVisualMap.has(visObl)) {
      obliqueTradVisualMap.set(visObl, entry);
    }
  }
}

for (const entry of dictionary.words) {
  const key = entry.cyrillic.toLowerCase();
  if (!dictMap.has(key)) {
    dictMap.set(key, entry);
  }
  if (!tradDictMap.has(entry.traditional)) {
    tradDictMap.set(entry.traditional, entry);
  }
  const visTrad = normalizeTraditionalVisual(entry.traditional);
  if (!tradDictVisualMap.has(visTrad)) {
    tradDictVisualMap.set(visTrad, entry);
  }
  if (entry.obliqueTraditional && entry.obliqueTraditional !== entry.traditional) {
    if (!obliqueTradMap.has(entry.obliqueTraditional)) {
      obliqueTradMap.set(entry.obliqueTraditional, entry);
    }
    const visObl = normalizeTraditionalVisual(entry.obliqueTraditional);
    if (!obliqueTradVisualMap.has(visObl)) {
      obliqueTradVisualMap.set(visObl, entry);
    }
  }
}

const homographByCyrillic = new Map();
for (const hg of dictionary.homographs) {
  const visKey = normalizeTraditionalVisual(hg.visualKey);
  visualHomographMap.set(visKey, hg.variants);
  for (const v of hg.variants) {
    const cKey = v.cyrillic.toLowerCase();
    if (!homographByCyrillic.has(cKey)) {
      homographByCyrillic.set(cKey, hg.variants);
    }
  }
}

/**
 * Кирилл үндэс болон эгшиг гээгдсэн хувилбарыг тольноос хайх
 */
export function findStemMatch(candidate) {
  if (!candidate) return null;
  const lower = candidate.toLowerCase();

  // 1. Шууд хайлт
  if (irregularsMap.has(lower)) {
    return { entry: irregularsMap.get(lower), isIrregular: true, restoredFrom: lower };
  }
  if (dictMap.has(lower)) {
    return { entry: dictMap.get(lower), isIrregular: false, restoredFrom: lower };
  }

  // 2. Төгсгөлийн 'и' -> 'ь' сэргээлт (жишээ: сургуули -> сургууль, мори -> морь)
  if (lower.endsWith('и') && lower.length > 2) {
    const withSoft = lower.slice(0, -1) + 'ь';
    if (irregularsMap.has(withSoft)) {
      return { entry: irregularsMap.get(withSoft), isIrregular: true, restoredFrom: withSoft };
    }
    if (dictMap.has(withSoft)) {
      return { entry: dictMap.get(withSoft), isIrregular: false, restoredFrom: withSoft };
    }
  }

  // 3. Эгшиг гээгдэх ёс: сүүлчийн хоёр гийгүүлэгчийн дунд эгшиг орлуулан хайх (цэцг -> цэцэг, ажл -> ажил, нөхд -> нөхөр)
  if (lower.length >= 3) {
    const last = lower[lower.length - 1];
    const prev = lower[lower.length - 2];
    const vowels = ['а', 'э', 'о', 'ө', 'и', 'у', 'ү'];
    if (!vowels.includes(last) && !vowels.includes(prev)) {
      for (const v of ['а', 'э', 'и', 'о', 'ө', 'у', 'ү']) {
        const trial = lower.slice(0, -1) + v + last;
        if (irregularsMap.has(trial)) {
          return { entry: irregularsMap.get(trial), isIrregular: true, restoredFrom: trial };
        }
        if (dictMap.has(trial)) {
          return { entry: dictMap.get(trial), isIrregular: false, restoredFrom: trial };
        }
      }
    }
  }

  // 4. Нууц 'н' төгсгөлтэй ирсэн бол н-ийг авч шалгах (ямаан -> ямаа, модн -> мод, морин -> морь)
  if (lower.endsWith('н') && lower.length > 2) {
    const withoutN = lower.slice(0, -1);
    if (irregularsMap.has(withoutN) && irregularsMap.get(withoutN).hasFleetingN) {
      return { entry: irregularsMap.get(withoutN), isIrregular: true, restoredFrom: withoutN, hadFleetingN: true };
    }
    if (dictMap.has(withoutN) && dictMap.get(withoutN).hasFleetingN) {
      return { entry: dictMap.get(withoutN), isIrregular: false, restoredFrom: withoutN, hadFleetingN: true };
    }
    if (withoutN.endsWith('и')) {
      const withSoft = withoutN.slice(0, -1) + 'ь';
      if (dictMap.has(withSoft) && dictMap.get(withSoft).hasFleetingN) {
        return { entry: dictMap.get(withSoft), isIrregular: false, restoredFrom: withSoft, hadFleetingN: true };
      }
    }
  }

  return null;
}

/**
 * Ганц кирилл үгийг язгуур + дагавар + нөхцөл болгон задлах туслах функц
 */
function peelCyrillicSuffixes(wordLower) {
  let stem = wordLower;
  const suffixes = []; // Зүүнээс баруун дараалалд хадгалагдах (unshift)

  const matchWhole = findStemMatch(stem);
  // Зарим энгийн үйл үг/нэр үг дээр дагавар байвал язгуур руу нь буулгаж харуулах (жишээ: сурагч -> сур + агч)
  if (matchWhole && stem !== 'сурагч') {
    return { stem, suffixes, stemMatch: matchWhole };
  }

  // 1-р шат: Эзэнд хамаатуулах (-аа/-ээ/-оо/-өө/-гаа/-гээ/-хаа/-хээ)
  const possAll = [
    ...grammarRules.inflectionalSuffixes.possessives,
  ];
  for (const rule of possAll) {
    let matched = false;
    for (const cyr of rule.cyrillic) {
      if (stem.endsWith(cyr) && stem.length > cyr.length + 1) {
        const candidate = stem.slice(0, -cyr.length);
        // -хаа/-хээ нь -ын/-ийн/-ны/-ний-ийн дараа орно
        if (rule.id === 'poss_gen_x') {
          if (/(ын|ийн|гийн|ны|ний)$/.test(candidate)) {
            suffixes.unshift({
              type: 'inflectional',
              category: 'possessive_x',
              cyrillic: cyr,
              rule,
            });
            stem = candidate;
            matched = true;
            break;
          }
        } else {
          if (candidate.length < 3 && !findStemMatch(candidate)) {
            continue;
          }
          suffixes.unshift({
            type: 'inflectional',
            category: 'possessive',
            cyrillic: cyr,
            rule,
          });
          stem = candidate;
          matched = true;
          break;
        }
      }
    }
    if (matched) break;
  }

  // 2-р шат: Тийн ялгал (-аас, -аар, -тай, -руу, -ыг, -ын, -д/-т, -гүй)
  // 'гийг' гэх мэт онцлог буюу хамгийн уртаар эхэлж шалгана
  for (const rule of grammarRules.inflectionalSuffixes.cases) {
    let matched = false;
    const sortedCyr = [...rule.cyrillic].sort((a, b) => b.length - a.length);
    for (const cyr of sortedCyr) {
      if (stem.endsWith(cyr) && stem.length > cyr.length + 1) {
        const candidate = stem.slice(0, -cyr.length);

        // Нууц 'н' сэлгээтэй -ны/-ний/-наас/-наар шалгах
        const startsWithN = cyr.startsWith('н') && cyr !== 'нд';
        if (rule.id === 'case_dative' && cyr === 'нд') {
          const matchCand = findStemMatch(candidate);
          if (matchCand && matchCand.entry.hasFleetingN) {
            suffixes.unshift({
              type: 'inflectional',
              category: 'case',
              cyrillic: cyr,
              rule,
              triggersFleetingN: true,
            });
            stem = candidate;
            matched = true;
            break;
          }
        }

        // 'д' эсвэл 'т' ганц үсэгт өгөх орших дээр үг өөрөө 'мод', 'ард', 'хот', 'алт', 'хүүхэд' мөн эсэхийг шалгана
        if ((cyr === 'д' || cyr === 'т') && findStemMatch(stem)) {
          continue;
        }

        // 'г' ганц үсэгт заах дээр үг өөрөө 'үг', 'цаг', 'бичиг' мөн эсэхийг шалгана
        if (cyr === 'г' && findStemMatch(stem)) {
          continue;
        }

        // Богино үндсийг хуурамчаар үйлдэхийн -аар/-ээр болгон хуваахаас хамгаалах (ж: агаар -> аг + аар)
        if (rule.id === 'case_instrumental' && candidate.length < 3 && !findStemMatch(candidate)) {
          continue;
        }

        // Сургуулиудаас -> 'сургуулиуд' (candidate) нь олон тоо агуулж буйг зөвшөөрөх
        suffixes.unshift({
          type: 'inflectional',
          category: 'case',
          cyrillic: cyr,
          rule,
          triggersFleetingN: startsWithN || cyr === 'нд',
        });
        stem = candidate;
        matched = true;
        break;
      }
    }
    if (matched) break;
  }

  // 3-р шат: Олон тооны нөхцөл (-гууд/-гүүд/-ууд/-үүд/-чууд/-чүүд/-нар/-д/-с)
  if (!findStemMatch(stem) || stem === 'сурагчд') {
    if (stem.endsWith('иуд') || stem.endsWith('иүд')) {
      const cyr = stem.slice(-3);
      const candidate = stem.slice(0, -3) + 'ь';
      if (findStemMatch(candidate)) {
        const rule = grammarRules.inflectionalSuffixes.plurals.find((p) => p.id === 'plural_guud');
        suffixes.unshift({
          type: 'inflectional',
          category: 'plural',
          cyrillic: cyr,
          rule,
        });
        stem = candidate;
      }
    }

    if (!findStemMatch(stem)) {
      for (const rule of grammarRules.inflectionalSuffixes.plurals) {
        let matched = false;
        const sortedCyr = [...rule.cyrillic].sort((a, b) => b.length - a.length);
        for (const cyr of sortedCyr) {
          if (stem.endsWith(cyr) && stem.length > cyr.length + 1) {
            let candidate = stem.slice(0, -cyr.length);

            // сурагчид / сурагчд -> сурагч + д
            if (cyr === 'д' && candidate.endsWith('и') && findStemMatch(candidate.slice(0, -1))) {
              candidate = candidate.slice(0, -1);
            }

            // ажилчд -> ажилч + д (цааш ажил + чин)
            if (cyr === 'д' && candidate.endsWith('ч') && !findStemMatch(candidate)) {
              suffixes.unshift({
                type: 'inflectional',
                category: 'plural',
                cyrillic: cyr,
                rule,
              });
              stem = candidate + 'ин'; // ажилчин болгож сэргээнэ
              matched = true;
              break;
            }

            // хаад -> хаан + д
            if (cyr === 'д' && candidate === 'хаа') {
              candidate = 'хаан';
            }

            // 'д' ганц үсгийг 'мод', 'ард', 'хүүхэд' гэх мэт үндсэн үгээс салгахгүй
            if ((cyr === 'д' || cyr === 'с') && findStemMatch(stem)) {
              continue;
            }

            suffixes.unshift({
              type: 'inflectional',
              category: 'plural',
              cyrillic: cyr,
              rule,
            });
            stem = candidate;
            matched = true;
            break;
          }
        }
        if (matched) break;
      }

      if (suffixes.length > 0 && suffixes[0].category === 'plural' && stem.endsWith('и') && !findStemMatch(stem)) {
        const softTry = stem.slice(0, -1) + 'ь';
        if (findStemMatch(softTry)) {
          stem = softTry;
        }
      }
    }
  }

  // 4-р шат: Үйл үгийн нөхцөл (-на, -лаа, -жээ, -сан, -даг, -аад, -саар, -вал, -тал, -ж, -х)
  if (!findStemMatch(stem)) {
    for (const rule of grammarRules.inflectionalSuffixes.verbs) {
      let matched = false;
      const sortedCyr = [...rule.cyrillic].sort((a, b) => b.length - a.length);
      for (const cyr of sortedCyr) {
        if (stem.endsWith(cyr) && stem.length >= cyr.length + 2) {
          let candidate = stem.slice(0, -cyr.length);

          // унших -> унш + х (и жийрэглэгдсэн)
          if (cyr === 'х' && candidate.endsWith('и') && findStemMatch(candidate.slice(0, -1))) {
            candidate = candidate.slice(0, -1);
          }
          // авах / явах / үзэх -> ав + ах / яв + ах / үз + эх
          if (cyr === 'х' && /[аэоө]$/.test(candidate) && findStemMatch(candidate.slice(0, -1))) {
            candidate = candidate.slice(0, -1);
          }

          const candMatch = findStemMatch(candidate);
          // -н болон -я/-е/-ё зөвхөн тодорхой үйл үгийн үндэст залгасан үед л салгана
          if ((rule.id === 'verb_converb_n' || rule.id === 'verb_voluntative') && (!candMatch || candMatch.entry?.pos !== 'Үйл үг')) {
            continue;
          }

          if (candMatch || cyr.length >= 2) {
            // 'х' эсвэл 'ж' ганц үсгийг 'эх', 'ах', 'ээж' дээр таслахгүй
            if (cyr.length === 1 && findStemMatch(stem)) continue;
            suffixes.unshift({
              type: 'inflectional',
              category: 'verb',
              cyrillic: cyr,
              rule,
            });
            stem = candidate;
            matched = true;
            break;
          }
        }
      }
      if (matched) break;
    }
  }

  // 5-р шат: Үг бүтээх дагавар (-лагч, -агч, -чин, -лаг, -лт, -уул, -лга, -гда, -ла)
  const currentMatch = findStemMatch(stem);
  if (!currentMatch || stem === 'сурагч') {
    for (const rule of grammarRules.derivationalSuffixes) {
      let matched = false;
      const sortedCyr = [...rule.cyrillic].sort((a, b) => b.length - a.length);
      for (const cyr of sortedCyr) {
        if (stem.endsWith(cyr) && stem.length >= cyr.length + 2) {
          let candidate = stem.slice(0, -cyr.length);
          // сургалт -> сур + галт (эсвэл сурга + лт), бичигч -> бич + игч
          if ((cyr === 'агч' || cyr === 'эгч' || cyr === 'огч' || cyr === 'өгч' || cyr === 'игч') && candidate.length >= 2) {
            if (!findStemMatch(candidate) && findStemMatch(candidate + 'а')) {
              candidate = candidate + 'а';
            }
          }
          if (findStemMatch(candidate) || (!currentMatch && cyr.length >= 2 && candidate.length >= 2)) {
            suffixes.unshift({
              type: 'derivational',
              category: 'derivational',
              cyrillic: cyr,
              rule,
            });
            stem = candidate;
            matched = true;
            break;
          }
        }
      }
      if (matched) break;
    }
  }

  return {
    stem,
    suffixes,
    stemMatch: findStemMatch(stem),
  };
}

/**
 * Нөхцөлийн үндэсний бичгийн хэлбэр ба тайлбарыг язгуурын дагуу тооцоолох
 */
function resolveTraditionalSuffix(suffixItem, prevTrad, harmony, stemEntry) {
  const isMasc = harmony === 'эр';
  const hKey = isMasc ? 'эр' : 'эм';
  const { rule } = suffixItem;
  const endsVowel = endsWithTraditionalVowel(prevTrad);
  const lastLetter = getLastTraditionalLetter(prevTrad);

  if (suffixItem.type === 'derivational') {
    let trad = rule.traditional[hKey] || rule.traditional['эр'];
    if (rule.id === 'deriv_agch' && !endsVowel) {
      trad = (isMasc ? 'ᠤ' : 'ᠦ') + trad;
    }
    return {
      traditional: trad,
      explanation: `${rule.explanation} («${harmony}» үгийн дагавар)`,
    };
  }

  // Хамаатуулах -хаа/-хээ
  if (suffixItem.category === 'possessive_x') {
    const trad = `${NNBSP}ᠬᠢ${NNBSP}${isMasc ? 'ᠪᠠᠨ' : 'ᠪᠡᠨ'}`;
    return {
      traditional: trad,
      explanation: rule.explanation,
    };
  }

  // Өгөх оршихын тийн ялгал (-ду/-дү vs -ту/-тү)
  if (rule.id === 'case_dative') {
    const tSet = new Set(['\u182A', '\u182D', '\u1837', '\u1830', '\u1832', '\u1833']); // б г р с т д
    const useT = !endsVowel && tSet.has(lastLetter);
    const trad = useT ? rule.traditional[`${hKey}_t`] : rule.traditional[`${hKey}_d`];
    const reason = useT
      ? '«б, в, г, р, с, д, т»-ээр төгссөн тул «-ту/-тү» хэлбэрээр салж бичигдэнэ.'
      : 'Эгшиг буюу «л, м, н, нг»-ээр төгссөн тул «-ду/-дү» хэлбэрээр салж бичигдэнэ.';
    return {
      traditional: trad,
      explanation: `${rule.explanation} ${reason}`,
    };
  }

  // Харьяалахын тийн ялгал (-у/-ү, -ун/-үн, -йин)
  if (rule.id === 'case_genitive') {
    let trad;
    let extra = '';
    if (lastLetter === '\u1828') {
      trad = rule.traditional[`${hKey}_n`];
      extra = 'Үндэсний бичигт «н»-ээр төгссөн тул «-у/-ү» салж бичигдэнэ.';
    } else if (endsVowel) {
      trad = rule.traditional[`${hKey}_vowel`];
      extra = 'Үндэсний бичигт эгшгээр төгссөн тул «-йин» ( ᠶᠢᠨ) салж бичигдэнэ.';
    } else {
      trad = rule.traditional[`${hKey}_consonant`];
      extra = 'Гийгүүлэгчээр төгссөн тул «-ун/-үн» салж бичигдэнэ.';
    }
    if (stemEntry?.hasFleetingN) {
      extra += ' (Нууц «н» тодорсон)';
    }
    return {
      traditional: trad,
      explanation: `${rule.explanation} ${extra}`,
    };
  }

  // Заахын тийн ялгал (-и vs -йи)
  if (rule.id === 'case_accusative') {
    const trad = endsVowel ? rule.traditional[`${hKey}_vowel`] : rule.traditional[`${hKey}_consonant`];
    return {
      traditional: trad,
      explanation: `${rule.explanation} (${endsVowel ? 'Эгшгийн дараа  ᠶᠢ' : 'Гийгүүлэгчийн дараа  ᠢ'})`,
    };
  }

  // Үйлдэх (-ийар/-бар) ба Эзэнд хамаатуулах (-ийан/-бан)
  if (rule.id === 'case_instrumental' || rule.id === 'poss_reflexive') {
    const trad = endsVowel ? rule.traditional[`${hKey}_vowel`] : rule.traditional[`${hKey}_consonant`];
    return {
      traditional: trad,
      explanation: `${rule.explanation} (${endsVowel ? 'Эгшгийн дараа -б-' : 'Гийгүүлэгчийн дараа -ий-'})`,
    };
  }

  // Бусад нөхцөл
  const trad = rule.traditional[hKey] || rule.traditional['эр'];
  return {
    traditional: trad,
    explanation: `${rule.explanation} («${harmony}» эгшиг зохицол)`,
  };
}

function mapPunctCyrToTrad(p) {
  if (!p) return '';
  return p.replace(/,/g, '\u1802').replace(/\./g, '\u1803');
}

function mapPunctTradToCyr(p) {
  if (!p) return '';
  return p.replace(/\u1802/g, ',').replace(/\u1803/g, '.');
}

/**
 * Кирилл ганц үгийг бүрэн шинжилж X-Ray бүтэц болон Монгол бичгийг гаргах
 */
export function analyzeCyrillicWord(rawToken, options = {}) {
  const { convertNumbers = false } = options;
  const match = rawToken.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}-]+)([^\p{L}\p{N}]*)$/u);
  if (!match) {
    const out = mapPunctCyrToTrad(rawToken);
    return {
      input: rawToken,
      output: out,
      galig: traditionalToGalig(out),
      direction: 'cyr-to-trad',
      segments: [],
      isPunctuation: true,
    };
  }

  const [, leadPunct, coreWord, trailPunct] = match;
  const lower = coreWord.toLowerCase();

  // Хэрэв тоон утга бол тохиргооноос хамаарч Араб эсвэл Монгол тоогоор гаргана
  if (/^\d+$/.test(coreWord)) {
    const numTrad = convertNumbers ? convertDigitsToMongolian(coreWord) : coreWord;
    const fullOut = mapPunctCyrToTrad(leadPunct) + numTrad + mapPunctCyrToTrad(trailPunct);
    return {
      input: rawToken,
      output: fullOut,
      galig: traditionalToGalig(fullOut),
      direction: 'cyr-to-trad',
      segments: [{ type: 'root', cyrillic: coreWord, traditional: numTrad, label: 'Тоо', explanation: convertNumbers ? 'Монгол бичгийн тоо (᠐–᠙)' : 'Тоон тэмдэглэгээ' }],
      isPunctuation: false,
    };
  }

  const { stem, suffixes, stemMatch } = peelCyrillicSuffixes(lower);
  const entry = stemMatch?.entry || null;
  const harmony = entry?.harmony || getEffectiveHarmony(stem);

  // Ганц эсвэл нөхцөлтэй үед нууц 'н' тодрох эсэхийг шалгах
  const hasObliqueSuffix = suffixes.some(
    (s) =>
      s.triggersFleetingN ||
      (s.rule && ['case_genitive', 'case_dative', 'case_ablative', 'case_instrumental'].includes(s.rule.id))
  );
  const fleetingNTriggered = Boolean(
    entry?.hasFleetingN && (hasObliqueSuffix || stemMatch?.hadFleetingN)
  );

  let rootTraditional;
  if (entry) {
    rootTraditional = fleetingNTriggered && entry.obliqueTraditional
      ? entry.obliqueTraditional
      : entry.traditional;
  } else {
    rootTraditional = cyrillicToTraditionalRuleBased(stem, harmony);
  }

  const segments = [
    {
      type: 'root',
      cyrillic: stem,
      traditional: rootTraditional,
      label: 'Язгуур',
      explanation: entry
        ? `${entry.meaning}${entry.hasFleetingN ? (fleetingNTriggered ? ' (Нууц «н» тодорч бичигдэв)' : ' (Нууц «н» үндэстэй нэр үг)') : ''}`
        : `Дүрмийн хөрвүүлэлт (${harmony} эгшигтэй үндэс)`,
    },
  ];

  let runningTrad = rootTraditional;

  for (let i = 0; i < suffixes.length; i++) {
    const s = suffixes[i];
    // Хэрэв дээрх нь case_genitive, дараагийнх нь possessive_x (-хаа) байвал -н-гүйгээр ялгаж харуулна
    const resolved = resolveTraditionalSuffix(s, runningTrad, harmony, entry);
    runningTrad += resolved.traditional;

    segments.push({
      type: s.type,
      cyrillic: s.cyrillic,
      traditional: resolved.traditional,
      label: s.rule.name || s.rule.label,
      separated: Boolean(s.rule.separated || resolved.traditional.startsWith(NNBSP)),
      explanation: resolved.explanation,
    });
  }

  // Кирилл гаралтай ижил бичлэгтэй үгс байгаа эсэхийг шалгах
  let homographs = null;
  if (homographByCyrillic.has(stem) && suffixes.length === 0) {
    homographs = homographByCyrillic.get(stem);
  }

  const rawOutput = mapPunctCyrToTrad(leadPunct) + runningTrad + mapPunctCyrToTrad(trailPunct);
  const output = convertNumbers ? convertDigitsToMongolian(rawOutput) : rawOutput;

  return {
    input: rawToken,
    coreWord,
    stem,
    output,
    galig: traditionalToGalig(output),
    direction: 'cyr-to-trad',
    harmony,
    segments,
    irregular: stemMatch?.isIrregular ? entry : null,
    fleetingN: entry?.hasFleetingN
      ? {
          hasFleetingN: true,
          triggered: fleetingNTriggered,
          nominativeCyrillic: entry.cyrillic,
          nominativeTraditional: entry.traditional,
          obliqueTraditional: entry.obliqueTraditional,
        }
      : null,
    homographs,
    definition: entry
      ? {
          word: entry.cyrillic,
          pos: entry.pos,
          meaning: entry.meaning,
          source: 'local',
        }
      : null,
  };
}

/**
 * Үндэсний бичгийн ганц үгийг (NNBSP \u202F-аар салсан нөхцөлтэй хамт) задлан шинжлэх
 */
export function analyzeTraditionalWord(rawToken) {
  // Монгол бичгийн үсэг (\u1820-\u18AF), MVS (\u180E), FVS (\u180B-\u180D, \u180F), NNBSP (\u202F)-г хадгалж ᠂᠃ цэг таслалыг салгана
  const match = rawToken.match(/^([^\u180B-\u180F\u1820-\u18AF\u202F\p{L}\p{N}]*)([\u180B-\u180F\u1820-\u18AF\u202F\p{L}\p{N}]+)([^\u180B-\u180F\u1820-\u18AF\u202F\p{L}\p{N}]*)$/u);
  if (!match) {
    return {
      input: rawToken,
      output: mapPunctTradToCyr(rawToken),
      galig: traditionalToGalig(rawToken),
      direction: 'trad-to-cyr',
      segments: [],
      isPunctuation: true,
    };
  }

  const [, leadPunct, coreWord, trailPunct] = match;
  if (/^[\u1810-\u1819]+$/.test(coreWord)) {
    const numCyr = convertDigitsToArabic(coreWord);
    return {
      input: rawToken,
      coreWord,
      stem: numCyr,
      output: mapPunctTradToCyr(leadPunct) + numCyr + mapPunctTradToCyr(trailPunct),
      galig: traditionalToGalig(rawToken),
      direction: 'trad-to-cyr',
      harmony: 'саармаг',
      segments: [{ type: 'root', cyrillic: numCyr, traditional: coreWord, label: 'Тоо', explanation: 'Монгол бичгийн тоо (᠐–᠙)' }],
      irregular: null,
      fleetingN: null,
      homographs: null,
      definition: null,
    };
  }

  // Салж бичигддэг нөхцөлүүд NNBSP (\u202F)-аар тусгаарлагдсан байна
  const parts = coreWord.split(NNBSP).filter(Boolean);
  const rootTradRaw = parts[0] || coreWord;
  const suffixParts = parts.slice(1);
  const visKey = normalizeTraditionalVisual(rootTradRaw);

  // Толь бичгээс хайх (1. яг таарсан -> 2. визуал жигдрүүлсэн ᠣ/ᠤ, ᠥ/ᠦ, ᢉ/ᠭ)
  // Дагаваргүй ганцаар орсон үед (ж: ᠲᠦᠮᠡᠨ -> түмэн) шууд толийг нууц «н»-тэй үндсээс урьтал болгоно
  const lookupTradMaps = (key, irrMap, dMap, oblMap) => {
    if (irrMap.has(key)) {
      return { entry: irrMap.get(key), isIrregular: true, hadObliqueN: false };
    }
    if (suffixParts.length === 0) {
      if (dMap.has(key)) {
        return { entry: dMap.get(key), isIrregular: false, hadObliqueN: false };
      }
      if (oblMap.has(key)) {
        const hit = oblMap.get(key);
        return { entry: hit, isIrregular: irregularsMap.has(hit.cyrillic.toLowerCase()), hadObliqueN: true };
      }
    } else {
      if (oblMap.has(key)) {
        const hit = oblMap.get(key);
        return { entry: hit, isIrregular: irregularsMap.has(hit.cyrillic.toLowerCase()), hadObliqueN: true };
      }
      if (dMap.has(key)) {
        return { entry: dMap.get(key), isIrregular: false, hadObliqueN: false };
      }
    }
    if (key.endsWith('\u1828')) {
      const withoutN = key.slice(0, -1);
      if (irrMap.has(withoutN) && irrMap.get(withoutN).hasFleetingN) {
        return { entry: irrMap.get(withoutN), isIrregular: true, hadObliqueN: true };
      }
      if (dMap.has(withoutN) && dMap.get(withoutN).hasFleetingN) {
        return { entry: dMap.get(withoutN), isIrregular: false, hadObliqueN: true };
      }
    }
    return null;
  };

  const found =
    lookupTradMaps(rootTradRaw, tradIrregularsMap, tradDictMap, obliqueTradMap) ||
    lookupTradMaps(visKey, tradIrregularsVisualMap, tradDictVisualMap, obliqueTradVisualMap);

  const entry = found?.entry || null;
  const isIrregular = found?.isIrregular || false;
  const hadObliqueN = found?.hadObliqueN || false;

  // Ижил бичлэгтэй үгс шалгах (орхицгүй байсан ч эсвэл визуал түлхүүрээр)
  const homographs = suffixParts.length === 0 && visualHomographMap.has(visKey)
    ? visualHomographMap.get(visKey)
    : null;

  const rootCyrillic = entry ? entry.cyrillic : traditionalToCyrillicRuleBased(rootTradRaw);
  const harmony = entry?.harmony || detectTraditionalHarmony(rootTradRaw);
  const vowelRow = getCyrillicVowelRow(rootCyrillic);

  const segments = [
    {
      type: 'root',
      cyrillic: rootCyrillic,
      traditional: rootTradRaw,
      label: 'Язгуур',
      explanation: entry
        ? `${entry.meaning}${hadObliqueN ? ' (Нууц «н» тодорсон язгуур)' : ''}`
        : `Дүрмээр сэргээсэн язгуур (${harmony} үг)`,
    },
  ];

  let cyrillicResult = rootCyrillic;

  for (let idx = 0; idx < suffixParts.length; idx++) {
    const sTrad = suffixParts[idx];
    const mapped = mapTraditionalSuffixToCyrillic(sTrad, cyrillicResult, harmony, vowelRow, entry, hadObliqueN && idx === 0);
    cyrillicResult = mapped.joinedCyrillic;
    segments.push({
      type: 'inflectional',
      cyrillic: mapped.suffixCyrillic,
      traditional: NNBSP + sTrad,
      label: mapped.label,
      separated: true,
      explanation: mapped.explanation,
    });
  }

  return {
    input: rawToken,
    coreWord,
    stem: rootCyrillic,
    output: mapPunctTradToCyr(leadPunct) + cyrillicResult + mapPunctTradToCyr(trailPunct),
    galig: traditionalToGalig(rawToken),
    direction: 'trad-to-cyr',
    harmony: harmony === 'эр' ? 'эр' : 'эм',
    segments,
    irregular: isIrregular ? entry : null,
    fleetingN: entry?.hasFleetingN
      ? {
          hasFleetingN: true,
          triggered: hadObliqueN,
          nominativeCyrillic: entry.cyrillic,
          nominativeTraditional: entry.traditional,
          obliqueTraditional: entry.obliqueTraditional,
        }
      : null,
    homographs,
    definition: entry
      ? {
          word: entry.cyrillic,
          pos: entry.pos,
          meaning: entry.meaning,
          source: 'local',
        }
      : null,
  };
}

/**
 * Салж бичигдсэн монгол бичгийн нөхцөлийг кирилл болгох
 */
function mapTraditionalSuffixToCyrillic(sTradRaw, currentCyr, harmony, vowelRow, entry, useFleetingN) {
  const sTrad = sTradRaw.replace(/[\u180B-\u180D\u180F]/g, '');
  const isMasc = harmony === 'эр';
  const v = vowelRow; // 'а' | 'э' | 'о' | 'ө'
  const longV = v + v;
  const endsVowel = /[аэиоөуүяёею]$/i.test(currentCyr);
  const endsSoft = /ь$/i.test(currentCyr);

  const attachRoot = (stem) => {
    if (endsSoft) return stem.slice(0, -1) + 'и';
    return stem;
  };

  // Харьяалах (-у/-ү, -ун/-үн, -йин)
  if (sTrad === '\u1824' || sTrad === '\u1826') {
    const suf = isMasc ? (useFleetingN ? 'ны' : 'ын') : (useFleetingN ? 'ний' : 'ийн');
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Харьяалахын тийн ялгал',
      explanation: '«н»-ийн дараа салж бичигддэг «-у/-ү» нөхцөл.',
    };
  }
  if (sTrad === '\u1824\u1828' || sTrad === '\u1826\u1828') {
    const suf = isMasc ? 'ын' : 'ийн';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Харьяалахын тийн ялгал',
      explanation: 'Гийгүүлэгчийн дараа салж бичигддэг «-ун/-үн» нөхцөл.',
    };
  }
  if (sTrad === '\u1836\u1822\u1828') {
    const suf = endsVowel ? 'гийн' : (isMasc ? 'ын' : 'ийн');
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Харьяалахын тийн ялгал',
      explanation: 'Эгшгийн дараа салж бичигддэг «-йин» ( ᠶᠢᠨ) нөхцөл.',
    };
  }

  // Заах (-и, -йи)
  if (sTrad === '\u1822') {
    const suf = isMasc ? 'ыг' : 'ийг';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Заахын тийн ялгал',
      explanation: 'Гийгүүлэгчийн дараах заахын тийн ялгал «-и».',
    };
  }
  if (sTrad === '\u1836\u1822') {
    const suf = endsVowel ? 'г' : (isMasc ? 'ыг' : 'ийг');
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Заахын тийн ялгал',
      explanation: 'Эгшгийн дараах заахын тийн ялгал «-йи».',
    };
  }

  // Өгөх орших (-ду/-дү, -ту/-тү)
  if (sTrad === '\u1833\u1824' || sTrad === '\u1833\u1826') {
    const suf = useFleetingN ? 'нд' : (endsVowel ? 'д' : v + 'д');
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Өгөх оршихын тийн ялгал',
      explanation: 'Өгөх оршихын «-ду/-дү» нөхцөл.',
    };
  }
  if (sTrad === '\u1832\u1824' || sTrad === '\u1832\u1826') {
    const suf = /р$/i.test(currentCyr) ? 'т' : v + 'д';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Өгөх оршихын тийн ялгал',
      explanation: 'Өгөх оршихын «-ту/-тү» нөхцөл.',
    };
  }

  // Гарах (-ача/-эчэ)
  if (sTrad === '\u1820\u1834\u1820' || sTrad === '\u1821\u1834\u1821') {
    const suf = (useFleetingN ? 'н' : '') + longV + 'с';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Гарахын тийн ялгал',
      explanation: 'Гарахын тийн ялгал «-ача/-эчэ» ( ᠠᠴᠠ /  ᠡᠴᠡ).',
    };
  }

  // Үйлдэх (-ийар/-бар)
  if (sTrad === '\u1822\u1836\u1820\u1837' || sTrad === '\u1822\u1836\u1821\u1837' || sTrad === '\u182A\u1820\u1837' || sTrad === '\u182A\u1821\u1837') {
    const suf = (useFleetingN ? 'н' : '') + longV + 'р';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Үйлдэхийн тийн ялгал',
      explanation: 'Үйлдэхийн тийн ялгал «-ийар/-бар».',
    };
  }

  // Хамтрах (-тай/-тэй)
  if (sTrad === '\u1832\u1820\u1822' || sTrad === '\u1832\u1821\u1822') {
    const suf = v === 'о' ? 'той' : (isMasc ? 'тай' : 'тэй');
    return {
      joinedCyrillic: currentCyr + suf,
      suffixCyrillic: suf,
      label: 'Хамтрахын тийн ялгал',
      explanation: 'Хамтрахын тийн ялгал «-тай/-тэй».',
    };
  }

  // Чиглэх (-уруу/-үрүү)
  if (sTrad === '\u1824\u1837\u1824\u182D\u1824' || sTrad === '\u1826\u1837\u1826\u1837\u1826' || sTrad === '\u1826\u1837\u1826\u182D\u1821') {
    const suf = isMasc ? 'руу' : 'рүү';
    return {
      joinedCyrillic: currentCyr + suf,
      suffixCyrillic: suf,
      label: 'Чиглэхийн тийн ялгал',
      explanation: 'Чиглэхийн тийн ялгал «-уруу/-үрүү».',
    };
  }

  // Эзэнд хамаатуулах (-бан/-бэн, -ийан/-ийэн)
  if (sTrad === '\u182A\u1820\u1828' || sTrad === '\u182A\u1821\u1828' || sTrad === '\u1822\u1836\u1820\u1828' || sTrad === '\u1822\u1836\u1821\u1828') {
    const suf = endsVowel && !currentCyr.endsWith('н') ? 'г' + longV : longV;
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Эзэнд хамаатуулах нөхцөл',
      explanation: 'Эзэнд хамаатуулах «-бан/-бэн» буюу «-ийан/-ийэн».',
    };
  }

  // Олон тоо (-уд/-үд, -чуд/-чүд, -нар)
  if (sTrad === '\u1824\u1833' || sTrad === '\u1826\u1833') {
    const suf = isMasc ? 'ууд' : 'үүд';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Олон тооны нөхцөл',
      explanation: 'Олон тооны «-уд/-үд» нөхцөл.',
    };
  }
  if (sTrad === '\u1828\u1820\u1837') {
    return {
      joinedCyrillic: currentCyr + ' нар',
      suffixCyrillic: 'нар',
      label: 'Олон тооны нөхцөл',
      explanation: 'Хүн болон хүндэтгэх нэрийн олон тооны «нар» нөхцөл.',
    };
  }

  // Үгүйсгэх (-үгэй)
  if (sTrad === '\u1826\u182D\u1821\u1822') {
    return {
      joinedCyrillic: currentCyr + 'гүй',
      suffixCyrillic: 'гүй',
      label: 'Үгүйсгэх нөхцөл',
      explanation: 'Үгүйсгэлийн «-үгэй» ( ᠦᠭᠡᠢ) нөхцөл.',
    };
  }

  // Өгүүлбэрийн эцсийн хүч нэмэгдүүлэх сул үг ( ᠡᠡ /  ᠠᠠ)
  if (sTrad === '\u1821\u1821' || sTrad === '\u1820\u1820') {
    const particle = sTrad === '\u1821\u1821' ? 'ээ' : 'аа';
    return {
      joinedCyrillic: currentCyr + ' ' + particle,
      suffixCyrillic: particle,
      label: 'Сул үг',
      explanation: `Уриалах, хүч нэмэгдүүлэх «${particle}» сул үг.`,
    };
  }

  // Асуух ба батлах сул үгс ( ᠤᠤ /  ᠦᠦ /  ᠶᠤᠤ /  ᠶᠦᠦ /  ᠪᠡ)
  if (sTrad === '\u1824\u1824' || sTrad === '\u1826\u1826' || sTrad === '\u1836\u1824\u1824' || sTrad === '\u1836\u1826\u1826' || sTrad === '\u182A\u1821') {
    const pMap = {
      '\u1824\u1824': 'уу',
      '\u1826\u1826': 'үү',
      '\u1836\u1824\u1824': 'юу',
      '\u1836\u1826\u1826': 'юү',
      '\u182A\u1821': 'бэ',
    };
    const particle = pMap[sTrad];
    return {
      joinedCyrillic: currentCyr + ' ' + particle,
      suffixCyrillic: particle,
      label: 'Асуух сул үг',
      explanation: `Асуух утгатай «${particle}» сул үг нарийн зайгаар холбогдоно.`,
    };
  }

  // Үл таних салсан нөхцөл
  const fallbackCyr = traditionalToCyrillicRuleBased(sTrad);
  return {
    joinedCyrillic: currentCyr + fallbackCyr,
    suffixCyrillic: fallbackCyr,
    label: 'Салж бичигдэх нөхцөл',
    explanation: 'Нарийн зайгаар (U+202F) салж бичигдсэн нөхцөл.',
  };
}

const POSTPOSED_PARTICLES = {
  нар: { trad: `${NNBSP}ᠨᠠᠷ`, label: 'Олон тооны нөхцөл', explanation: 'Хүн болон хүндэтгэх нэрийн олон тооны «нар» нөхцөл салж бичигдэнэ.' },
  минь: { trad: `${NNBSP}ᠮᠢᠨᠢ`, label: 'Хамаатуулах нөхцөл (1-р бие)', explanation: 'Нэгдүгээр биеийн «минь» ( ᠮᠢᠨᠢ) хамаатуулах үг салж бичигдэнэ.' },
  чинь: { trad: `${NNBSP}ᠴᠢᠨᠢ`, label: 'Хамаатуулах нөхцөл (2-р бие)', explanation: 'Хоёрдугаар биеийн «чинь» ( ᠴᠢᠨᠢ) хамаатуулах үг салж бичигдэнэ.' },
  нь: { trad: `${NNBSP}ᠨᠢ`, label: 'Хамаатуулах нөхцөл (3-р бие)', explanation: 'Гуравдугаар биеийн «нь» ( ᠨᠢ) хамаатуулах үг салж бичигдэнэ.' },
  маань: { trad: `${NNBSP}ᠮᠠᠨ ᠤ`, label: 'Хамаатуулах нөхцөл (бидний)', explanation: 'Олон тооны «маань» хамаатуулах үг салж бичигдэнэ.' },
  тань: { trad: `${NNBSP}ᠲᠠᠨ ᠤ`, label: 'Хамаатуулах нөхцөл (таны)', explanation: 'Хүндэтгэх «тань» хамаатуулах үг салж бичигдэнэ.' },
  ээ: { trad: `${NNBSP}ᠡᠡ`, label: 'Сул үг', explanation: 'Уриалах, хүч нэмэгдүүлэх «ээ» ( ᠡᠡ) сул үг нарийн зайгаар холбогдоно.' },
  аа: { trad: `${NNBSP}ᠠᠠ`, label: 'Сул үг', explanation: 'Уриалах, хүч нэмэгдүүлэх «аа» ( ᠠᠠ) сул үг нарийн зайгаар холбогдоно.' },
  уу: { trad: `${NNBSP}ᠤᠤ`, label: 'Асуух сул үг', explanation: 'Асуух «уу» ( ᠤᠤ) сул үг нарийн зайгаар холбогдоно.' },
  үү: { trad: `${NNBSP}ᠦᠦ`, label: 'Асуух сул үг', explanation: 'Асуух «үү» ( ᠦᠦ) сул үг нарийн зайгаар холбогдоно.' },
  юу: { trad: `${NNBSP}ᠶᠤᠤ`, label: 'Асуух сул үг', explanation: 'Асуух «юу» ( ᠶᠤᠤ) сул үг нарийн зайгаар холбогдоно.' },
  юү: { trad: `${NNBSP}ᠶᠦᠦ`, label: 'Асуух сул үг', explanation: 'Асуух «юү» ( ᠶᠦᠦ) сул үг нарийн зайгаар холбогдоно.' },
  бэ: { trad: `${NNBSP}ᠪᠡ`, label: 'Асуух сул үг', explanation: 'Асуух «бэ» ( ᠪᠡ) сул үг нарийн зайгаар холбогдоно.' },
  вэ: { trad: `${NNBSP}ᠪᠡ`, label: 'Асуух сул үг', explanation: 'Асуух «вэ» ( ᠪᠡ) сул үг нарийн зайгаар холбогдоно.' },
  шүү: { trad: `${NNBSP}ᠰᠢᠦ`, label: 'Баймж сул үг', explanation: 'Анхааруулах батлах «шүү» ( ᠰᠢᠦ) сул үг нарийн зайгаар холбогдоно.' },
  даа: { trad: `${NNBSP}ᠳᠠ`, label: 'Сул үг', explanation: 'Батлах, зөөлрүүлэх «даа» сул үг нарийн зайгаар холбогдоно.' },
  дээ: { trad: `${NNBSP}ᠳᠡ`, label: 'Сул үг', explanation: 'Батлах, зөөлрүүлэх «дээ» сул үг нарийн зайгаар холбогдоно.' },
  доо: { trad: `${NNBSP}ᠳᠠ`, label: 'Сул үг', explanation: 'Батлах, зөөлрүүлэх «доо» сул үг нарийн зайгаар холбогдоно.' },
  дөө: { trad: `${NNBSP}ᠳᠡ`, label: 'Сул үг', explanation: 'Батлах, зөөлрүүлэх «дөө» сул үг нарийн зайгаар холбогдоно.' },
};

/**
 * Текстийг бүтнээр нь орчуулах.
 * ЧУХАЛ: JS-ийн /\s+/ нь \u202F (NNBSP)-г тасалдаг тул зөвхөн /[ \t\r\n]+/ ашиглана!
 */
export function translateText(text, direction = 'cyr-to-trad', options = {}) {
  const { convertNumbers = false } = options;
  if (!text) {
    return { outputText: '', galigText: '', tokens: [] };
  }

  const rawParts = text.split(/([ \t\r\n]+)/);
  const tokens = [];
  const outputParts = [];

  for (let i = 0; i < rawParts.length; i++) {
    const part = rawParts[i];
    if (!part) continue;

    if (/^[ \t\r\n]+$/.test(part)) {
      outputParts.push(part);
      continue;
    }

    if (direction === 'cyr-to-trad' && tokens.length > 0) {
      const pMatch = part.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}-]+)([^\p{L}\p{N}]*)$/u);
      const coreP = pMatch ? pMatch[2].toLowerCase() : part.toLowerCase();
      if (POSTPOSED_PARTICLES[coreP]) {
        const pInfo = POSTPOSED_PARTICLES[coreP];
        const leadP = pMatch ? mapPunctCyrToTrad(pMatch[1]) : '';
        const trailP = pMatch ? mapPunctCyrToTrad(pMatch[3]) : '';
        const coreTrad = pInfo.trad.replace(NNBSP, '');
        const tokenOutput = leadP + coreTrad + trailP;
        const analysis = {
          input: part,
          coreWord: pMatch ? pMatch[2] : part,
          stem: coreP,
          output: tokenOutput,
          galig: traditionalToGalig(pInfo.trad + trailP),
          direction: 'cyr-to-trad',
          harmony: 'саармаг',
          segments: [
            {
              type: 'inflectional',
              cyrillic: pMatch ? pMatch[2] : part,
              traditional: pInfo.trad,
              label: pInfo.label,
              separated: true,
              explanation: pInfo.explanation,
            },
          ],
          irregular: null,
          fleetingN: null,
          homographs: null,
          definition: {
            word: coreP,
            pos: 'Нөхцөл / Бүтээвэр',
            meaning: pInfo.explanation,
            source: 'local',
          },
        };
        // Өмнөх хоосон зайг NNBSP-ээр сольж үндэсний бичигт жинхэнэ салж бичигддэг нөхцөл болгоно
        if (outputParts.length > 0 && /^[ \t]+$/.test(outputParts[outputParts.length - 1])) {
          outputParts[outputParts.length - 1] = NNBSP;
        }
        tokens.push(analysis);
        outputParts.push(tokenOutput);
        continue;
      }
    }

    const analysis =
      direction === 'cyr-to-trad'
        ? analyzeCyrillicWord(part, { convertNumbers })
        : analyzeTraditionalWord(part);

    tokens.push(analysis);
    outputParts.push(analysis.output);
  }

  const outputText = outputParts.join('');
  const galigText = direction === 'cyr-to-trad'
    ? traditionalToGalig(outputText)
    : traditionalToGalig(text);

  return {
    outputText,
    galigText,
    tokens,
  };
}

export { irregulars, dictionary, grammarRules };
