import grammarRules from '../data/grammar_rules.json' with { type: 'json' };
import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import reverseLexicon from '../data/reverse_lexicon.json' with { type: 'json' };
import { analyze as gegeAnalyze } from '@gege-mn/gege-converter';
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
import {
  isNumericCyrillicToken,
  translateNumericCyrToTrad,
  translateNumericTradToCyr,
} from './numbers.js';

export const NNBSP = '\u202F';
export const MVS = '\u180E';

const DETACHED_SUFFIX_RE =
  /\u180E(?=(?:ᠤᠨ|ᠦᠨ|ᠶᠢᠨ|ᠢᠨ|ᠤ|ᠦ|ᠢ|ᠶᠢ|ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠪᠠᠷ|ᠪᠡᠷ|ᠢᠶᠠᠷ|ᠢᠶᠡᠷ|ᠲᠠᠢ|ᠲᠡᠢ|ᠪᠠᠨ|ᠪᠡᠨ|ᠢᠶᠠᠨ|ᠢᠶᠡᠨ|ᠤᠳ|ᠦᠳ|ᠨᠤᠭᠤᠳ|ᠨᠦᠭᠦᠳ|ᠬᠢ|ᠨᠢ|ᠮᠢᠨᠢ|ᠴᠢᠨᠢ|ᠴᠤ|ᠴᠦ|ᠳᠠ|ᠳᠡ|ᠪᠡ)(?:[\u180E\u202F]|$))/g;

function gegeToNnbsp(script) {
  return script ? script.replace(DETACHED_SUFFIX_RE, NNBSP) : script;
}

const LONG_VOWEL_OR_DIPHTHONG_RE = /(аа|ээ|оо|өө|уу|үү|ий|ай|эй|ой|уй|үй|яа|еэ|ёо|юу|юү)$/i;

const reverseLexiconMap = new Map(Object.entries(reverseLexicon));
const reverseVisualMap = new Map();
const forwardCorpusMap = new Map();
for (const [trad, cyr] of reverseLexiconMap.entries()) {
  if (!trad.includes(NNBSP)) {
    const vk = normalizeTraditionalVisual(trad);
    if (!reverseVisualMap.has(vk)) {
      reverseVisualMap.set(vk, cyr);
    }
    const cKey = cyr.toLowerCase();
    if (!forwardCorpusMap.has(cKey)) {
      forwardCorpusMap.set(cKey, trad);
    }
  }
}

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
          // -гаа/-гээ/-гоо/-гөө нь ЗӨВХӨН урт эгшиг эсвэл хос эгшгийн дараа орно (жишээ: дээлтэйгээ, уулаа);
          // гийгүүлэгчийн дараа (мэдлэгээ, бичгээ, нутгаа) -гаа/-гээ биш харин -аа/-ээ залгасан байна!
          if (/^г(?:аа|ээ|оо|өө)$/.test(cyr) && !LONG_VOWEL_OR_DIPHTHONG_RE.test(candidate)) {
            continue;
          }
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
    // Сургуулиас / сургуулиасаа / мориар (ь -> и + ганц а: -иас / -иар)
    if (rule.id === 'case_ablative' && stem.endsWith('иас') && stem.length > 5) {
      const softCand = stem.slice(0, -3) + 'ь';
      if (findStemMatch(softCand)) {
        suffixes.unshift({
          type: 'inflectional',
          category: 'case',
          cyrillic: 'аас',
          rule,
          triggersFleetingN: false,
        });
        stem = softCand;
        matched = true;
      }
    } else if (rule.id === 'case_instrumental' && stem.endsWith('иар') && stem.length > 5) {
      const softCand = stem.slice(0, -3) + 'ь';
      if (findStemMatch(softCand)) {
        suffixes.unshift({
          type: 'inflectional',
          category: 'case',
          cyrillic: 'аар',
          rule,
          triggersFleetingN: false,
        });
        stem = softCand;
        matched = true;
      }
    }
    if (matched) break;

    const sortedCyr = [...rule.cyrillic].sort((a, b) => b.length - a.length);
    for (const cyr of sortedCyr) {
      if (stem.endsWith(cyr) && stem.length > cyr.length + 1) {
        const candidate = stem.slice(0, -cyr.length);

        // Нууц 'н' сэлгээтэй -ны/-ний/-наас/-наар шалгах (хэрэв 'н' үлдээсэн үндэс нь толинд байвал жишээ нь хүн+ий -> хүнийг буруу таслахгүй)
        const startsWithN = cyr.startsWith('н') && cyr !== 'нд';
        if (startsWithN && !findStemMatch(candidate) && findStemMatch(stem.slice(0, -cyr.length + 1))) {
          continue;
        }
        // 'орны' -> орон + ы (ор + ны биш): хэрэв candidate+'он'/'эн' нь толинд байвал -ны биш -ы салгана
        if (startsWithN && (cyr === 'ны' || cyr === 'ний') && candidate.length <= 3) {
          const restoredN = candidate + (cyr === 'ны' ? 'он' : 'эн');
          if (findStemMatch(restoredN)) {
            suffixes.unshift({
              type: 'inflectional',
              category: 'case',
              cyrillic: cyr.slice(1),
              rule,
              triggersFleetingN: false,
            });
            stem = restoredN;
            matched = true;
            break;
          }
        }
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

        // 'г' ганц үсэгт заах нь зөвхөн урт эгшиг/хос эгшгийн дараа орно (ж: нохойг, адууг); богино эгшгийн дараа (алаг, араг, тэрэг) хэзээ ч -г залгахгүй
        if (cyr === 'г' && (findStemMatch(stem) || !LONG_VOWEL_OR_DIPHTHONG_RE.test(candidate))) {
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
  const { convertNumbers = true } = options;
  const match = rawToken.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]+(?:[.,:/-][\p{L}\p{N}]+)*%?)([^\p{L}\p{N}%]*)$/u);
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

  // Тоо, дэс тоо (7-р, 4-р), муж (15-20), хувь (100%), тийн ялгалтай тоо (2026-д) хөрвүүлэлт
  if (isNumericCyrillicToken(coreWord)) {
    const numRes = translateNumericCyrToTrad(coreWord, convertNumbers);
    const fullOut = mapPunctCyrToTrad(leadPunct) + numRes.output + mapPunctCyrToTrad(trailPunct);
    return {
      input: rawToken,
      coreWord,
      stem: coreWord,
      output: fullOut,
      galig: traditionalToGalig(fullOut),
      direction: 'cyr-to-trad',
      harmony: numRes.harmony,
      segments: numRes.segments,
      irregular: null,
      fleetingN: null,
      homographs: null,
      definition: {
        word: coreWord,
        pos: 'Тооны нэр',
        meaning: `Бичгийн уншлага: ${numRes.spokenCyrillic}`,
        source: 'local',
      },
      isPunctuation: false,
    };
  }

  let { stem, suffixes, stemMatch } = peelCyrillicSuffixes(lower);
  // Хэрэв peelCyrillicSuffixes нь богино үйл үг/үндэс дээр буруу дагавар салгасан бол (жишээ: бичгээ -> бич + гээ)
  // @gege-mn/gege-converter-ийн баттай толины шинжилгээг (lexicon) шалгаж засна (жишээ: бичгээ -> ᠪᠢᠴᠢᠭ ᠢᠶᠡᠨ)
  if (stemMatch && suffixes.length === 1 && suffixes[0].category === 'possessive' && /^[гх]/.test(suffixes[0].cyrillic)) {
    const gegeProbe = gegeAnalyze(coreWord)?.[0]?.candidates?.find((c) => c.provenance === 'lexicon' && c.script);
    if (gegeProbe && gegeProbe.segmentation?.stem && gegeProbe.segmentation.stem.toLowerCase() !== stem) {
      stemMatch = null;
    }
  }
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
  let gegeSegments = null;
  let gegeHomographs = null;
  let gegeGloss = null;
  let gegeFullScript = null;

  if (entry) {
    rootTraditional = fleetingNTriggered && entry.obliqueTraditional
      ? entry.obliqueTraditional
      : entry.traditional;
  } else {
    const rawGegeCands = gegeAnalyze(coreWord)?.[0]?.candidates || [];
    // Хэрэв урт эгшиггүй үг дээр хуурамч -г залгасан (ж: алаг->ала-йи, араг->ару-йи) байвал шүүнэ
    const gegeCandidates = rawGegeCands.filter((c) => {
      const sufs = c.segmentation?.suffixes;
      if (sufs?.length === 1 && sufs[0].cyrillic === 'г' && !LONG_VOWEL_OR_DIPHTHONG_RE.test(lower.slice(0, -1))) {
        return false;
      }
      return true;
    });
    const wholeGegeCand = gegeCandidates.find(
      (c) => c.provenance !== 'guess' && (!c.segmentation?.suffixes?.length)
    );
    const corpusWhole = forwardCorpusMap.get(lower);
    const topCand = wholeGegeCand || gegeCandidates[0];

    if (wholeGegeCand && wholeGegeCand.script) {
      gegeFullScript = gegeToNnbsp(wholeGegeCand.script);
      gegeGloss = wholeGegeCand.gloss || null;
      rootTraditional = gegeFullScript;
      gegeSegments = [
        {
          type: 'root',
          cyrillic: coreWord,
          traditional: rootTraditional,
          label: 'Язгуур',
          explanation: wholeGegeCand.gloss
            ? `Бүтэн үгийн утга: ${wholeGegeCand.gloss}`
            : `Бүтэн үгийн толины бичлэг (${harmony} үг)`,
        },
      ];
    } else if (corpusWhole && suffixes.length === 0) {
      rootTraditional = corpusWhole;
      gegeFullScript = corpusWhole;
      gegeSegments = [
        {
          type: 'root',
          cyrillic: coreWord,
          traditional: corpusWhole,
          label: 'Язгуур',
          explanation: `Корпус толиор баталгаажсан бүтэн үг (${harmony} үг)`,
        },
      ];
    } else if (topCand && topCand.provenance !== 'guess' && topCand.script) {
      gegeFullScript = gegeToNnbsp(topCand.script);
      gegeGloss = topCand.gloss || null;
      const gParts = gegeFullScript.split(NNBSP).filter(Boolean);
      rootTraditional = gParts[0] || gegeFullScript;
      gegeSegments = [
        {
          type: 'root',
          cyrillic: topCand.segmentation?.stem || stem,
          traditional: rootTraditional,
          label: 'Язгуур',
          explanation: topCand.gloss
            ? `Толины үндэс: ${topCand.gloss}`
            : `Толины хөрвүүлэлт (${harmony} эгшигтэй үндэс)`,
        },
        ...gParts.slice(1).map((gp, idx) => ({
          type: 'inflectional',
          cyrillic: topCand.segmentation?.suffixes?.[idx]?.cyrillic || '',
          traditional: NNBSP + gp,
          label: 'Салж бичигдэх нөхцөл',
          separated: true,
          explanation: 'Нарийн зайгаар (NNBSP) тусгаарлагдах нөхцөл.',
        })),
      ];
    } else if (corpusWhole) {
      rootTraditional = corpusWhole;
      gegeFullScript = corpusWhole;
      gegeSegments = [
        {
          type: 'root',
          cyrillic: coreWord,
          traditional: corpusWhole,
          label: 'Язгуур',
          explanation: `Корпус толиор баталгаажсан бүтэн үг (${harmony} үг)`,
        },
      ];
    } else {
      rootTraditional = cyrillicToTraditionalRuleBased(stem, harmony);
    }

    if (gegeCandidates.length > 1) {
      const uniq = new Map();
      for (const c of gegeCandidates) {
        const sc = gegeToNnbsp(c.script);
        if (sc && !uniq.has(sc)) {
          uniq.set(sc, {
            cyrillic: coreWord,
            traditional: sc,
            pos: c.provenance || 'Хувилбар',
            meaning: c.gloss || c.classical || coreWord,
            note: `Галиг: ${c.classical || ''}`,
          });
        }
      }
      if (uniq.size > 1) {
        gegeHomographs = [...uniq.values()];
      }
    }
  }

  let segments;
  let runningTrad;

  if (gegeSegments && gegeFullScript) {
    segments = gegeSegments;
    runningTrad = gegeFullScript;
  } else {
    segments = [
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

    runningTrad = rootTraditional;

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
  }

  // Кирилл гаралтай ижил бичлэгтэй үгс байгаа эсэхийг шалгах
  let homographs = gegeHomographs;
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
    const fallbackOut = convertDigitsToArabic(mapPunctTradToCyr(rawToken));
    return {
      input: rawToken,
      output: fallbackOut,
      galig: traditionalToGalig(rawToken),
      direction: 'trad-to-cyr',
      segments: [],
      isPunctuation: true,
    };
  }

  const [, leadPunct, rawCoreWord, trailPunct] = match;
  // Тунгаамал (U+1888/U+1889) ба Unicode 16 MVS нөхцөлийг жигдрүүлнэ
  const coreWord = rawCoreWord
    .replace(/\u1888/g, '\u182C')
    .replace(/\u1889/g, '\u182D')
    .replace(DETACHED_SUFFIX_RE, NNBSP);
  const tradNum = translateNumericTradToCyr(coreWord);
  if (tradNum) {
    return {
      input: rawToken,
      coreWord,
      stem: tradNum.stem,
      output: mapPunctTradToCyr(leadPunct) + tradNum.output + mapPunctTradToCyr(trailPunct),
      galig: traditionalToGalig(rawToken),
      direction: 'trad-to-cyr',
      harmony: 'саармаг',
      segments: tradNum.segments,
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
      if (dMap.has(key) && dMap.get(key).cyrillic.endsWith('н')) {
        return { entry: dMap.get(key), isIrregular: false, hadObliqueN: false };
      }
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

  // 1. Бүтэн үг + нөхцөл нь үндсэн толиор задлагдаагүй үед 38,000+ корпусын/толины сангаас шууд авна
  const exactFullReverse = !found ? reverseLexiconMap.get(coreWord) || null : null;

  // Толь дахь үг биш бол 38K+ reverseLexicon-ийг эхэлж шалгана (ж: бадарсан, нэгдсэн, баянбүрд, ногоорон, аваачаад, чамайг)
  const rootReverse =
    !exactFullReverse && !found
      ? reverseLexiconMap.get(rootTradRaw) || reverseVisualMap.get(visKey) || null
      : null;

  let entry = found?.entry || null;
  let isIrregular = found?.isIrregular || false;
  let hadObliqueN = found?.hadObliqueN || false;
  let joinedVerbMatch = null;

  if (!exactFullReverse && !found && !rootReverse) {
    joinedVerbMatch = peelTraditionalJoinedSuffix(rootTradRaw, lookupTradMaps);
    if (joinedVerbMatch?.stemMatch) {
      entry = joinedVerbMatch.stemMatch.entry;
      isIrregular = joinedVerbMatch.stemMatch.isIrregular;
      hadObliqueN = joinedVerbMatch.stemMatch.hadObliqueN;
    }
  }

  // Ижил бичлэгтэй үгс шалгах (орхицгүй байсан ч эсвэл визуал түлхүүрээр)
  const homographs = suffixParts.length === 0 && visualHomographMap.has(visKey)
    ? visualHomographMap.get(visKey)
    : null;

  const rootTradForStem = joinedVerbMatch ? joinedVerbMatch.stemTrad : rootTradRaw;
  const rootCyrillic = entry
    ? entry.cyrillic
    : exactFullReverse || rootReverse || traditionalToCyrillicRuleBased(rootTradForStem);
  const harmony = entry?.harmony || detectTraditionalHarmony(rootTradRaw);
  const vowelRow = getCyrillicVowelRow(rootCyrillic);

  const segments = [
    {
      type: 'root',
      cyrillic: rootCyrillic,
      traditional: rootTradForStem,
      label: 'Язгуур',
      explanation: entry
        ? `${entry.meaning}${hadObliqueN ? ' (Нууц «н» тодорсон язгуур)' : ''}`
        : exactFullReverse || rootReverse
          ? `Корпус толиор сэргээсэн язгуур (${harmony} үг)`
          : `Дүрмээр сэргээсэн язгуур (${harmony} үг)`,
    },
  ];

  let cyrillicResult = rootCyrillic;

  if (exactFullReverse) {
    // Бүтэн үг + нөхцөл шууд корпусын толиор таарсан тул давхар нөхцөл залгахгүй
  } else if (joinedVerbMatch) {
    const jInfo = joinCyrillicVerbSuffix(cyrillicResult, joinedVerbMatch.kind, vowelRow);
    cyrillicResult = jInfo.joinedCyrillic;
    segments.push({
      type: 'inflectional',
      cyrillic: jInfo.suffixCyrillic,
      traditional: joinedVerbMatch.suffixTrad,
      label: joinedVerbMatch.label,
      separated: false,
      explanation: joinedVerbMatch.explanation,
    });
  }

  if (!exactFullReverse) {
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

const TRAD_JOINED_SUFFIXES = [
  { trad: '\u182D\u1830\u1820\u182D\u1820\u1837', kind: 'saar', label: 'Үргэлжлэх холбох нөхцөл (-саар)', explanation: 'Үйлийн үргэлжлэх байдлыг заах «-гсагар» нөхцөл.' },
  { trad: '\u182D\u1830\u1821\u182D\u1821\u1837', kind: 'saar', label: 'Үргэлжлэх холбох нөхцөл (-сээр)', explanation: 'Үйлийн үргэлжлэх байдлыг заах «-гсэгэр» нөхцөл.' },
  { trad: '\u1824\u182D\u1830\u1820\u1828', kind: 'san', label: 'Өнгөрсөн цагийн нөхцөл (-сан)', explanation: 'Өнгөрсөнд үйлдсэн «-угсан» нөхцөл.' },
  { trad: '\u1826\u182D\u1830\u1821\u1828', kind: 'san', label: 'Өнгөрсөн цагийн нөхцөл (-сэн)', explanation: 'Өнгөрсөнд үйлдсэн «-үгсэн» нөхцөл.' },
  { trad: '\u182D\u1830\u1820\u1828', kind: 'san', label: 'Өнгөрсөн цагийн нөхцөл (-сан)', explanation: 'Өнгөрсөнд үйлдсэн «-гсан» нөхцөл.' },
  { trad: '\u182D\u1830\u1821\u1828', kind: 'san', label: 'Өнгөрсөн цагийн нөхцөл (-сэн)', explanation: 'Өнгөрсөнд үйлдсэн «-гсэн» нөхцөл.' },
  { trad: '\u1835\u1820\u1822', kind: 'jee', label: 'Мэдэгдсэн өнгөрсөн цаг (-жээ)', explanation: 'Үйл үгийн «-жай» нөхцөл.' },
  { trad: '\u1835\u1821\u1822', kind: 'jee', label: 'Мэдэгдсэн өнгөрсөн цаг (-жээ)', explanation: 'Үйл үгийн «-жэй» нөхцөл.' },
  { trad: '\u1824\u182D\u1820\u1833', kind: 'aad', label: 'Урьдчилан үйлдэх холбох (-аад)', explanation: 'Холбох үйлийн «-угад» нөхцөл.' },
  { trad: '\u1826\u182D\u1821\u1833', kind: 'aad', label: 'Урьдчилан үйлдэх холбох (-ээд)', explanation: 'Холбох үйлийн «-үгэд» нөхцөл.' },
  { trad: '\u182D\u1820\u1833', kind: 'aad', label: 'Урьдчилан үйлдэх холбох (-аад)', explanation: 'Холбох үйлийн «-гад» нөхцөл.' },
  { trad: '\u182D\u1821\u1833', kind: 'aad', label: 'Урьдчилан үйлдэх холбох (-ээд)', explanation: 'Холбох үйлийн «-гэд» нөхцөл.' },
  { trad: '\u1832\u1820\u182F\u180E\u1820', kind: 'tal', label: 'Хязгаарлах холбох (-тал)', explanation: 'Хязгаар заах «-тала» нөхцөл.' },
  { trad: '\u1832\u1821\u182F\u180E\u1821', kind: 'tal', label: 'Хязгаарлах холбох (-тэл)', explanation: 'Хязгаар заах «-тэлэ» нөхцөл.' },
  { trad: '\u182A\u1820\u182F', kind: 'val', label: 'Болзох нөхцөл (-вал)', explanation: 'Болзох «-бал» нөхцөл.' },
  { trad: '\u182A\u1821\u182F', kind: 'val', label: 'Болзох нөхцөл (-вэл)', explanation: 'Болзох «-бэл» нөхцөл.' },
  { trad: '\u1824\u1833\u1820\u182D', kind: 'dag', label: 'Давтагдах үйл (-даг)', explanation: 'Байнгын үйлийн «-удаг» нөхцөл.' },
  { trad: '\u1826\u1833\u1821\u182D', kind: 'dag', label: 'Давтагдах үйл (-дэг)', explanation: 'Байнгын үйлийн «-үдэг» нөхцөл.' },
  { trad: '\u1833\u1820\u182D', kind: 'dag', label: 'Давтагдах үйл (-даг)', explanation: 'Байнгын үйлийн «-даг» нөхцөл.' },
  { trad: '\u1833\u1821\u182D', kind: 'dag', label: 'Давтагдах үйл (-дэг)', explanation: 'Байнгын үйлийн «-дэг» нөхцөл.' },
  { trad: '\u1824\u1828\u180E\u1820', kind: 'n', label: 'Одоо ирээдүй цаг (-на)', explanation: 'Одоо ирээдүй цагийн «-уна» нөхцөл.' },
  { trad: '\u1826\u1828\u180E\u1821', kind: 'n', label: 'Одоо ирээдүй цаг (-нэ)', explanation: 'Одоо ирээдүй цагийн «-үнэ» нөхцөл.' },
  { trad: '\u1828\u180E\u1820', kind: 'n', label: 'Одоо ирээдүй цаг (-на)', explanation: 'Одоо ирээдүй цагийн «-на» нөхцөл.' },
  { trad: '\u1828\u180E\u1821', kind: 'n', label: 'Одоо ирээдүй цаг (-нэ)', explanation: 'Одоо ирээдүй цагийн «-нэ» нөхцөл.' },
  { trad: '\u1824\u182F\u180E\u1820', kind: 'laa', label: 'Өнгөрсөн цаг (-лаа)', explanation: 'Өнгөрсөн цагийн «-ула» нөхцөл.' },
  { trad: '\u1826\u182F\u180E\u1821', kind: 'laa', label: 'Өнгөрсөн цаг (-лээ)', explanation: 'Өнгөрсөн цагийн «-үлэ» нөхцөл.' },
  { trad: '\u182F\u180E\u1820', kind: 'laa', label: 'Өнгөрсөн цаг (-лаа)', explanation: 'Өнгөрсөн цагийн «-ла» нөхцөл.' },
  { trad: '\u182F\u180E\u1821', kind: 'laa', label: 'Өнгөрсөн цаг (-лээ)', explanation: 'Өнгөрсөн цагийн «-лэ» нөхцөл.' },
  { trad: '\u1836\u180E\u1820', kind: 'ya', label: 'Хүсэн эрмэлзэх (-я)', explanation: 'Хүсэн эрмэлзэх «-й-а» нөхцөл.' },
  { trad: '\u1836\u180E\u1821', kind: 'ya', label: 'Хүсэн эрмэлзэх (-е)', explanation: 'Хүсэн эрмэлзэх «-й-э» нөхцөл.' },
  { trad: '\u1824\u182C\u1824', kind: 'kh', label: 'Ирээдүй цаг (-х)', explanation: 'Тодотгон холбох «-уху» нөхцөл.' },
  { trad: '\u1826\u182C\u1826', kind: 'kh', label: 'Ирээдүй цаг (-х)', explanation: 'Тодотгон холбох «-үхү» нөхцөл.' },
  { trad: '\u182C\u1824', kind: 'kh', label: 'Ирээдүй цаг (-х)', explanation: 'Тодотгон холбох «-ху» нөхцөл.' },
  { trad: '\u182C\u1826', kind: 'kh', label: 'Ирээдүй цаг (-х)', explanation: 'Тодотгон холбох «-хү» нөхцөл.' },
  { trad: '\u1835\u1824', kind: 'j', label: 'Зэрэгцэн холбох (-ж)', explanation: 'Нөхцөлдүүлэн холбох «-жу» нөхцөл.' },
  { trad: '\u1835\u1826', kind: 'j', label: 'Зэрэгцэн холбох (-ж)', explanation: 'Нөхцөлдүүлэн холбох «-жү» нөхцөл.' },
  { trad: '\u1834\u1824', kind: 'j', label: 'Зэрэгцэн холбох (-ч)', explanation: 'Нөхцөлдүүлэн холбох «-чу» нөхцөл.' },
  { trad: '\u1834\u1826', kind: 'j', label: 'Зэрэгцэн холбох (-ч)', explanation: 'Нөхцөлдүүлэн холбох «-чү» нөхцөл.' },
  { trad: '\u1834\u1824\u1833', kind: 'chuud', label: 'Олон тооны нөхцөл (-чууд)', explanation: 'Хүмүүс, нийтлэгийг заах «-чуд» олон тоо.' },
  { trad: '\u1834\u1826\u1833', kind: 'chuud', label: 'Олон тооны нөхцөл (-чүүд)', explanation: 'Хүмүүс, нийтлэгийг заах «-чүд» олон тоо.' },
  { trad: '\u182A\u1820', kind: 'v', label: 'Төгсөх өнгөрсөн цаг (-в)', explanation: 'Өнгөрсөн цагийн «-ба» нөхцөл.' },
  { trad: '\u182A\u1821', kind: 'v', label: 'Төгсөх өнгөрсөн цаг (-в)', explanation: 'Өнгөрсөн цагийн «-бэ» нөхцөл.' },
];

function peelTraditionalJoinedSuffix(rootTradRaw, lookupFn) {
  const cleaned = rootTradRaw.replace(/[\u180B-\u180D\u180F]/g, '').replace(/\u1889/g, '\u182D');
  const tryMatchStem = (cand) => {
    if (!cand || cand.length < 2) return null;
    const exact = lookupFn(cand, tradIrregularsMap, tradDictMap, obliqueTradMap);
    if (exact) return exact;
    const vis = normalizeTraditionalVisual(cand);
    return lookupFn(vis, tradIrregularsVisualMap, tradDictVisualMap, obliqueTradVisualMap);
  };

  for (const rule of TRAD_JOINED_SUFFIXES) {
    if (!cleaned.endsWith(rule.trad) || cleaned.length <= rule.trad.length + 1) continue;
    const cand = cleaned.slice(0, -rule.trad.length);
    const stemMatch = tryMatchStem(cand);
    if (stemMatch || cand.length >= 2) {
      return {
        stemTrad: cand,
        suffixTrad: rule.trad,
        kind: rule.kind,
        label: rule.label,
        explanation: rule.explanation,
        stemMatch,
      };
    }
  }

  // -чи + ᠳ (ж: ᠰᠤᠷᠤᠭᠴᠢᠳ -> сурагч + ид -> сурагчид)
  if (cleaned.endsWith('\u1834\u1822\u1833') && cleaned.length >= 5) {
    const cand = cleaned.slice(0, -1);
    const stemMatch = tryMatchStem(cand);
    if (stemMatch) {
      return {
        stemTrad: cand,
        suffixTrad: '\u1833',
        kind: 'plural_d',
        label: 'Олон тооны нөхцөл (-д)',
        explanation: 'Язгуурт залгасан «-д» олон тооны нөхцөл.',
        stemMatch,
      };
    }
  }

  // -н хамж холбох (зөвхөн толь дахь үйл үгийн үндэс таарсан үед)
  if (cleaned.endsWith('\u1828') && cleaned.length >= 3) {
    const cand = cleaned.slice(0, -1);
    const stemMatch = tryMatchStem(cand);
    if (stemMatch?.entry?.pos === 'Үйл үг') {
      return {
        stemTrad: cand,
        suffixTrad: '\u1828',
        kind: 'converb_n',
        label: 'Хамж холбох нөхцөл (-н)',
        explanation: 'Үйл үгийн хамж холбох «-н» нөхцөл.',
        stemMatch,
      };
    }
  }

  return null;
}

function joinCyrillicVerbSuffix(stemCyr, kind, vowelRow) {
  const v = vowelRow || 'а';
  const longV = v + v;
  const endsVowel = /[аэиоөуүяёею]$/i.test(stemCyr);
  const endsLongOrDiph = /(?:аа|ээ|оо|өө|уу|үү|ай|эй|ой|өй|уй|үй|ий)$/i.test(stemCyr);
  let stemBase = stemCyr.replace(/ь$/i, 'и');

  // Үйл үгийн балархай эгшиг гээх (жишээ: бадара+сан->бадарсан, үлэдэ+сэн->үлдсэн, нэрэлэ+х->нэрлэх)
  if (['san', 'saar', 'aad', 'n', 'laa', 'dag', 'val', 'tal', 'j'].includes(kind)) {
    if (stemBase.length >= 4 && /[бвгджзклмнпрстхцчш][аэоөи]$/.test(stemBase) && !endsLongOrDiph) {
      const trimmed = stemBase.slice(0, -1);
      if (/[аэоөуүияеёю]/.test(trimmed)) {
        stemBase = trimmed;
      }
    }
  }

  let suf = '';
  switch (kind) {
    case 'san':
      suf = `с${v}н`;
      break;
    case 'saar':
      suf = `с${longV}р`;
      break;
    case 'jee':
      suf = /[вгдлмнр]$/i.test(stemBase) ? 'жээ' : 'чээ';
      break;
    case 'aad':
      suf = (endsLongOrDiph ? 'г' : '') + `${longV}д`;
      break;
    case 'tal':
      suf = `т${v}л`;
      break;
    case 'val':
      suf = `в${v}л`;
      break;
    case 'dag':
      suf = `д${v}г`;
      break;
    case 'n':
      suf = (/[аэиоөуүяёею]$/i.test(stemBase) || /[чшжрлмнвбгдтсзц]$/.test(stemBase) ? '' : v) + `н${v}`;
      break;
    case 'laa':
      suf = `л${longV}`;
      break;
    case 'ya':
      suf = v === 'а' ? 'я' : v === 'о' ? 'ё' : 'е';
      break;
    case 'kh':
      if (stemCyr === 'ав' || stemCyr === 'яв') {
        suf = 'ах';
      } else if (stemCyr === 'үз') {
        suf = 'эх';
      } else if (endsVowel) {
        suf = 'х';
      } else if (/[жчшщ]$/.test(stemCyr)) {
        suf = 'их';
      } else {
        suf = `${v}х`;
      }
      break;
    case 'j':
      suf = /[рвг]$/i.test(stemBase) && stemBase !== 'ир' ? 'ч' : 'ж';
      break;
    case 'v':
      suf = 'в';
      break;
    case 'chuud':
      suf = v === 'а' || v === 'о' ? 'чууд' : 'чүүд';
      break;
    case 'plural_d':
      suf = (stemBase.endsWith('ч') ? 'и' : '') + 'д';
      break;
    case 'converb_n':
      suf = (/[аэиоөуүяёею]$/i.test(stemBase) ? '' : v) + 'н';
      break;
    default:
      suf = '';
  }

  const joined = (stemBase + suf).replace(/([аэоөуү])\1{2,}/g, '$1$1');
  return {
    joinedCyrillic: joined,
    suffixCyrillic: suf,
  };
}

// Эгшиг гээгдэх ёс (Монгол кирилл зөв бичгийн дүрэм: аймаг->аймг, газар->газр, эцэг->эцг, нүүдэл->нүүдл, учир->учр, байсан->байсн)
const NO_ELISION_STEMS = new Set([
  'уул', 'монгол', 'санал', 'хаан', 'сум', 'хэлбэр', 'ном', 'гэр', 'гар', 'мод', 'гол',
  'зам', 'цаг', 'жил', 'сар', 'нар', 'өдөр', 'гавьяа', 'хонгор', 'загал', 'буурал',
  'баян', 'богд', 'олонх', 'сэтгэл', 'итгэл', 'мэдлэг', 'сургууль', 'байгаль',
  'улаан', 'цагаан', 'ногоон', 'сайхан', 'дулаан', 'халуун', 'хүйтэн', 'амьтан',
  'улс', 'тал', 'ард', 'өвгөн', 'байшин', 'хүмүүс', 'оронгуут',
]);
const EXPLICIT_ELISION_MAP = new Map([
  ['аймаг', 'аймг'],
  ['газар', 'газр'],
  ['эцэг', 'эцг'],
  ['нүүдэл', 'нүүдл'],
  ['учир', 'учр'],
  ['манхан', 'манхн'],
  ['байсан', 'байсн'],
  ['ажил', 'ажл'],
  ['цэцэг', 'цэцг'],
  ['нөхөр', 'нөхр'],
  ['орон', 'орн'],
  ['хүүхэд', 'хүүхд'],
  ['олон', 'олн'],
  ['эртэн', 'эртн'],
  ['баатар', 'баатр'],
  ['нутаг', 'нутг'],
  ['бичиг', 'бичг'],
  ['түмэн', 'түмн'],
  ['эрдэм', 'эрдм'],
  ['өдөр', 'өдр'],
  ['өвөл', 'өвл'],
  ['хавар', 'хавр'],
  ['намар', 'намр'],
  ['мөрөн', 'мөрн'],
  ['усан', 'усн'],
  ['наран', 'нарн'],
  ['модон', 'модн'],
  ['зөөлөн', 'зөөлн'],
  ['бүрэн', 'бүрн'],
  ['сайхан', 'сайхн'],
  ['алтан', 'алтн'],
  ['хотод', 'хотд'],
]);
const SEVEN_CONSONANTS = 'мннглбвр';

function elideFleetingVowel(stem, suffixStartsWithVowel = true) {
  if (!stem || !suffixStartsWithVowel) return stem;
  if (/ь$/i.test(stem)) return stem.slice(0, -1) + 'и';
  const lower = stem.toLowerCase();
  if (EXPLICIT_ELISION_MAP.has(lower)) return EXPLICIT_ELISION_MAP.get(lower);
  if (NO_ELISION_STEMS.has(lower) || lower.length < 4) return stem;

  // Ерөнхий 7+2 эгшиг гээгдэх ёс: ...V + C1 + shortV + C2 (жишээ: авдар -> авдр, бэлэг -> бэлг, тугал -> тугл)
  const m = lower.match(/^(.+[аэиоөуүяеёю])([бвгджзклмнпрстхцчш])([аэиоөуү])([бвгджзклмнпрстхцчш])$/);
  if (m) {
    const [, prefix, c1, , c2] = m;
    // 2 дараалсан урт эгшигтэй эсвэл ижил гийгүүлэгч давхцахгүй, C1 эсвэл C2 нь 7 гийгүүлэгчийн нэг байвал гээнэ
    if (c1 !== c2 && (SEVEN_CONSONANTS.includes(c1) || SEVEN_CONSONANTS.includes(c2))) {
      return prefix + c1 + c2;
    }
  }
  return stem;
}

/**
 * Салж бичигдсэн монгол бичгийн нөхцөлийг кирилл болгох
 */
function mapTraditionalSuffixToCyrillic(sTradRaw, currentCyr, harmony, vowelRow, entry, useFleetingN) {
  const sTrad = sTradRaw.replace(/[\u180B-\u180D\u180F]/g, '').replace(/\u1889/g, '\u182D');
  const isMasc = harmony === 'эр';
  const v = vowelRow; // 'а' | 'э' | 'о' | 'ө'
  const longV = v + v;
  const endsVowel = /[аэиоөуүяёею]$/i.test(currentCyr);
  const endsDiphthong = /(?:[аэоөуү]й|ий)$/i.test(currentCyr);
  const endsLongVowel = /(?:аа|ээ|оо|өө|уу|үү)$/i.test(currentCyr);
  const endsSoft = /ь$/i.test(currentCyr);

  const attachRoot = (stem, suffixStartsWithVowel = true) =>
    elideFleetingVowel(stem, suffixStartsWithVowel);

  // Харьяалах (-у/-ү, -ун/-үн, -йин, -ин)
  if (sTrad === '\u1824' || sTrad === '\u1826') {
    const endsN = currentCyr.toLowerCase().endsWith('н');
    const suf = endsN
      ? (isMasc ? 'ы' : 'ий')
      : isMasc
        ? (useFleetingN ? 'ны' : 'ын')
        : (useFleetingN ? 'ний' : 'ийн');
    return {
      joinedCyrillic: attachRoot(currentCyr, !suf.startsWith('н')) + suf,
      suffixCyrillic: suf,
      label: 'Харьяалахын тийн ялгал',
      explanation: '«н»-ийн дараа салж бичигддэг «-у/-ү» нөхцөл.',
    };
  }
  if (sTrad === '\u1824\u1828' || sTrad === '\u1826\u1828') {
    const suf = endsSoft || /[жчшгк]$/i.test(currentCyr) ? 'ийн' : isMasc ? 'ын' : 'ийн';
    return {
      joinedCyrillic: attachRoot(currentCyr, true) + suf,
      suffixCyrillic: suf,
      label: 'Харьяалахын тийн ялгал',
      explanation: 'Гийгүүлэгчийн дараа салж бичигддэг «-ун/-үн» нөхцөл.',
    };
  }
  if (sTrad === '\u1836\u1822\u1828' || sTrad === '\u1822\u1828') {
    let suf;
    if (endsDiphthong) {
      suf = 'н';
    } else if (endsLongVowel || /(?:э|а|и|у|ү)$/i.test(currentCyr)) {
      suf = endsSoft || !endsVowel ? (isMasc ? 'ын' : 'ийн') : 'гийн';
    } else if (endsSoft || /[жчшгк]$/i.test(currentCyr)) {
      suf = 'ийн';
    } else {
      suf = isMasc ? 'ын' : 'ийн';
    }
    return {
      joinedCyrillic: attachRoot(currentCyr, !suf.startsWith('г') && suf !== 'н') + suf,
      suffixCyrillic: suf,
      label: 'Харьяалахын тийн ялгал',
      explanation: 'Салж бичигддэг харьяалахын «-йин/-ин» нөхцөл.',
    };
  }

  // Заах (-и, -йи)
  if (sTrad === '\u1822') {
    const suf = endsSoft || /[жчшгк]$/i.test(currentCyr) ? 'ийг' : isMasc ? 'ыг' : 'ийг';
    return {
      joinedCyrillic: attachRoot(currentCyr, true) + suf,
      suffixCyrillic: suf,
      label: 'Заахын тийн ялгал',
      explanation: 'Гийгүүлэгчийн дараах заахын тийн ялгал «-и».',
    };
  }
  if (sTrad === '\u1836\u1822') {
    if (endsSoft) {
      return {
        joinedCyrillic: attachRoot(currentCyr, true) + 'йг',
        suffixCyrillic: 'ийг',
        label: 'Заахын тийн ялгал',
        explanation: 'Зөөлөрсөн гийгүүлэгчийн дараах заахын тийн ялгал «-йи» (-ийг).',
      };
    }
    const suf = endsVowel ? 'г' : /[жчшгк]$/i.test(currentCyr) ? 'ийг' : isMasc ? 'ыг' : 'ийг';
    return {
      joinedCyrillic: attachRoot(currentCyr, suf !== 'г') + suf,
      suffixCyrillic: suf,
      label: 'Заахын тийн ялгал',
      explanation: 'Эгшгийн дараах заахын тийн ялгал «-йи».',
    };
  }

  // Өгөх орших (-ду/-дү, -ту/-тү)
  if (sTrad === '\u1833\u1824' || sTrad === '\u1833\u1826') {
    let suf;
    if (useFleetingN && !currentCyr.endsWith('н')) {
      suf = 'нд';
    } else if (endsVowel || /[мнлйнгр]$/i.test(currentCyr)) {
      suf = 'д';
    } else {
      suf = v + 'д';
    }
    return {
      joinedCyrillic: attachRoot(currentCyr, /^[аэоө]/.test(suf)) + suf,
      suffixCyrillic: suf,
      label: 'Өгөх оршихын тийн ялгал',
      explanation: 'Өгөх оршихын «-ду/-дү» нөхцөл.',
    };
  }
  if (sTrad === '\u1832\u1824' || sTrad === '\u1832\u1826') {
    const suf = /[вгкпрс]$/i.test(currentCyr) && !/(ард|од|мод)$/i.test(currentCyr) ? 'т' : v + 'д';
    return {
      joinedCyrillic: attachRoot(currentCyr, /^[аэоө]/.test(suf)) + suf,
      suffixCyrillic: suf,
      label: 'Өгөх оршихын тийн ялгал',
      explanation: 'Өгөх оршихын «-ту/-тү» нөхцөл.',
    };
  }

  // Гарах (-ача/-эчэ)
  if (sTrad === '\u1820\u1834\u1820' || sTrad === '\u1821\u1834\u1821') {
    const pre = useFleetingN && !currentCyr.endsWith('н') ? 'н' : endsLongVowel || endsDiphthong ? 'г' : '';
    const suf = pre + longV + 'с';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Гарахын тийн ялгал',
      explanation: 'Гарахын тийн ялгал «-ача/-эчэ» ( ᠠᠴᠠ /  ᠡᠴᠡ).',
    };
  }

  // Үйлдэх (-ийар/-бар)
  if (sTrad === '\u1822\u1836\u1820\u1837' || sTrad === '\u1822\u1836\u1821\u1837' || sTrad === '\u182A\u1820\u1837' || sTrad === '\u182A\u1821\u1837') {
    const pre = useFleetingN && !currentCyr.endsWith('н') ? 'н' : endsLongVowel || endsDiphthong ? 'г' : '';
    const suf = pre + longV + 'р';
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
    const pre = (endsVowel && !currentCyr.endsWith('н')) ? 'г' : '';
    const suf = pre + longV;
    // Өмнө нь тийн ялгал (-д/-т/-нд/-аас/-тай) залгасан үгэн дээр үндсийн эгшиг дахин гээхгүй (ж: түмэнд + ээ = түмэндээ)
    const alreadyInflected = /(?:нд|д|т|аас|ээс|оос|өөс|тай|тэй|той)$/i.test(currentCyr);
    return {
      joinedCyrillic: (alreadyInflected ? currentCyr : attachRoot(currentCyr, pre === '')) + suf,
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
  if (sTrad === '\u1834\u1824\u1833' || sTrad === '\u1834\u1826\u1833') {
    const suf = isMasc ? 'чууд' : 'чүүд';
    return {
      joinedCyrillic: attachRoot(currentCyr) + suf,
      suffixCyrillic: suf,
      label: 'Олон тооны нөхцөл',
      explanation: 'Олон тооны «-чуд/-чүд» нөхцөл.',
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

  // Хамаатуулах -хи (ж: манайх, минийх) ба салсан сул үгс (нь, минь, чинь, ч)
  if (sTrad === '\u182C\u1822') {
    return {
      joinedCyrillic: currentCyr + 'х',
      suffixCyrillic: 'х',
      label: 'Хамаатуулах -х',
      explanation: 'Хамаатуулах «-хи» ( ᠬᠢ) бүтээвэр.',
    };
  }
  if (sTrad === '\u1828\u1822') {
    return {
      joinedCyrillic: currentCyr + ' нь',
      suffixCyrillic: 'нь',
      label: 'Хамаатуулах сул үг',
      explanation: 'Гуравдугаар биеийн «нь» ( ᠨᠢ) сул үг.',
    };
  }
  if (sTrad === '\u182E\u1822\u1828\u1822' || sTrad === '\u1834\u1822\u1828\u1822') {
    const p = sTrad === '\u182E\u1822\u1828\u1822' ? 'минь' : 'чинь';
    return {
      joinedCyrillic: currentCyr + ' ' + p,
      suffixCyrillic: p,
      label: 'Хамаатуулах сул үг',
      explanation: `Хамаатуулах «${p}» сул үг.`,
    };
  }
  if (sTrad === '\u1834\u1824' || sTrad === '\u1834\u1826') {
    return {
      joinedCyrillic: currentCyr + ' ч',
      suffixCyrillic: 'ч',
      label: 'Сул үг',
      explanation: 'Хүч нэмэгдүүлэх «ч» ( ᠴᠤ /  ᠴᠦ) сул үг.',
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
  const { convertNumbers = true } = options;
  if (!text) {
    return { outputText: '', galigText: '', tokens: [] };
  }

  // Монгол бичиг -> Кирилл үед салсан нөхцөлийн өмнөх жирийн зайг NNBSP (\u202F) болгон жигдрүүлнэ,
  // мөн наалдаж бичигдсэн  ᠲᠦᠨᠢ /  ᠳᠦᠨᠢ ->  ᠲᠦ ᠨᠢ болгож салгана
  const normalizedInput =
    direction === 'trad-to-cyr'
      ? text
          .replace(/\u202F(ᠲᠦ|ᠳᠦ|ᠲᠤ|ᠳᠤ)ᠨᠢ(?=[\u1802\u1803 \t\r\n.,?!]|$)/g, `${NNBSP}$1${NNBSP}ᠨᠢ`)
          .replace(
            /[ \t]+((?:[\u180B-\u180F]*)(?:ᠤᠨ|ᠦᠨ|ᠶᠢᠨ|ᠢᠨ|ᠤ|ᠦ|ᠳᠤ|ᠳᠦ|ᠲᠤ|ᠲᠦ|ᠠᠴᠠ|ᠡᠴᠡ|ᠪᠠᠷ|ᠪᠡᠷ|ᠢᠶᠠᠷ|ᠢᠶᠡᠷ|ᠲᠠᠢ|ᠲᠡᠢ|ᠢᠶᠠᠨ|ᠢᠶᠡᠨ|ᠪᠠᠨ|ᠪᠡᠨ|ᠤᠳ|ᠦᠳ|ᠨᠢ|ᠮᠢᠨᠢ|ᠴᠢᠨᠢ|ᠤᠤ|ᠦᠦ|ᠪᠡ|ᠬᠢ|ᠴᠤ|ᠴᠦ)(?=[\u1802\u1803\u1804\u1805 \t\r\n.,?!]|$))/g,
            `${NNBSP}$1`
          )
      : text;

  const rawParts = normalizedInput.split(/([ \t\r\n]+)/);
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
