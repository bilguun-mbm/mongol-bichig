import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NNBSP,
  analyzeCyrillicWord,
  analyzeTraditionalWord,
  grammarRules,
  translateText,
} from '../src/engine/morphology.js';
import { traditionalToGalig } from '../src/engine/transliterate.js';
import {
  cleanOcrWithLinguisticAi,
  fixMisreadCaseSuffixes,
  normalizeMongolianUnicode,
  postprocessMongolianText,
} from '../src/ocr/postprocess.js';
import { decodeCtcLogits, extractWordStrokeStructure } from '../src/ocr/onnxEngine.js';
import { createOcrVocabContext, decodeCtcBeamSearch } from '../src/ocr/ctcBeamDecoder.js';
import { verifyAndDeGaligOcr } from '../src/ocr/ocrVerifier.js';
import { formatMongolForDisplay } from '../src/utils/fontClass.js';
import { numberToMongolianWords } from '../src/engine/numbers.js';
import { applyAllProofreadFixes, proofreadTranslation } from '../src/engine/aiProofreader.js';

let passed = 0;

function check(label, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${label}`);
  } catch (err) {
    console.error(`FAIL: ${label}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// 1. 5+ Энгийн үгс
const regularCases = [
  ['ном', 'ᠨᠣᠮ'],
  ['гэр', 'ᠭᠡᠷ'],
  ['багш', 'ᠪᠠᠭᠰᠢ'],
  ['монгол', 'ᠮᠣᠩᠭᠤᠯ'],
  ['бичиг', 'ᠪᠢᠴᠢᠭ'],
];

for (const [cyr, expectedTrad] of regularCases) {
  check(`Regular: ${cyr} -> ${expectedTrad}`, () => {
    const res = analyzeCyrillicWord(cyr);
    assert.equal(res.output, expectedTrad);
    assert.equal(res.segments.length, 1);
  });
}

// 2. 5+ Олон нөхцөлт үгс
const multiSuffixCases = [
  { word: 'сургуулиудаасаа', minSegments: 4, mustContain: NNBSP },
  { word: 'ямааныхаа', minSegments: 3, mustContain: 'ᠢᠮᠠᠭᠠᠨ' },
  { word: 'модноосоо', minSegments: 3, mustContain: 'ᠮᠣᠳᠤᠨ' },
  { word: 'дээлтэйгээ', minSegments: 3, mustContain: 'ᠳᠡᠪᠡᠯ' },
  { word: 'сурагчдадаа', minSegments: 5, mustContain: 'ᠰᠤᠷ' },
  { word: 'ажилчдын', minSegments: 4, mustContain: 'ᠠᠵᠢᠯ' },
  { word: 'түүхийнхээ', minSegments: 3, mustContain: 'ᠲᠡᠦᠬᠡ' },
  { word: 'модны', minSegments: 2, mustContain: `ᠮᠣᠳᠤᠨ${NNBSP}ᠤ` },
];

for (const tc of multiSuffixCases) {
  check(`Multi-suffix: ${tc.word}`, () => {
    const res = analyzeCyrillicWord(tc.word);
    assert.ok(
      res.segments.length >= tc.minSegments,
      `Expected >= ${tc.minSegments} segments for ${tc.word}, got ${res.segments.length}: ${JSON.stringify(res.segments.map((s) => s.cyrillic))}`
    );
    assert.ok(
      res.output.includes(tc.mustContain),
      `Expected "${tc.mustContain}" in "${res.output}"`
    );
    console.log(
      `   segments: ${res.segments.map((s) => `[${s.type}:${s.cyrillic}/${s.traditional}]`).join(' + ')}`
    );
  });
}

// 3. 5+ Уламжлалт бичлэгтэй үгс (Irregulars)
const irregularCases = [
  ['дээл', 'ᠳᠡᠪᠡᠯ'],
  ['түүх', 'ᠲᠡᠦᠬᠡ'],
  ['уул', 'ᠠᠭᠤᠯᠠ'],
  ['хаан', 'ᠬᠠᠭᠠᠨ'],
  ['нүүр', 'ᠨᠢᠭᠦᠷ'],
  ['сүү', 'ᠰᠦᠨ'],
  ['баатар', 'ᠪᠠᠭᠠᠲᠤᠷ'],
  ['ерөөл', 'ᠢᠷᠦᠭᠡᠯ'],
];

for (const [cyr, expectedTrad] of irregularCases) {
  check(`Irregular: ${cyr} -> ${expectedTrad}`, () => {
    const res = analyzeCyrillicWord(cyr);
    assert.equal(res.output, expectedTrad);
    assert.ok(res.irregular !== null, `Expected irregular metadata for ${cyr}`);
  });
}

// 4. Нууц "н" шалгалт
check('Fleeting-N: ямааны & модны', () => {
  const y = analyzeCyrillicWord('ямааны');
  assert.equal(y.fleetingN?.triggered, true);
  assert.equal(y.output, `ᠢᠮᠠᠭᠠᠨ${NNBSP}ᠤ`);

  const m = analyzeCyrillicWord('модны');
  assert.equal(m.fleetingN?.triggered, true);
  assert.equal(m.output, `ᠮᠣᠳᠤᠨ${NNBSP}ᠤ`);
});

// 5. Ижил бичлэгтэй үгс (Homographs)
for (const hgWord of ['хар', 'хана', 'эр']) {
  check(`Homograph: ${hgWord}`, () => {
    const res = analyzeCyrillicWord(hgWord);
    assert.ok(Array.isArray(res.homographs) && res.homographs.length >= 2);
  });
}

// 6. Буцаах орчуулга (Traditional -> Cyrillic) ба NNBSP хадгалалт
check('Reverse Traditional -> Cyrillic & NNBSP sentence preservation', () => {
  assert.equal(analyzeTraditionalWord('ᠳᠡᠪᠡᠯ').output, 'дээл');
  assert.equal(analyzeTraditionalWord('ᠠᠭᠤᠯᠠ').output, 'уул');
  assert.equal(analyzeTraditionalWord(`ᠮᠣᠳᠤᠨ${NNBSP}ᠤ`).output, 'модны');

  const sentence = `ᠮᠣᠩᠭᠤᠯ ᠤᠯᠤᠰ${NNBSP}ᠤᠨ ᠲᠡᠦᠬᠡ`;
  const tr = translateText(sentence, 'trad-to-cyr');
  assert.equal(tr.tokens.length, 3);
  assert.equal(tr.outputText, 'монгол улсын түүх');

  // Visually equivalent fallback: ᠮᠣᠩᠭᠣᠯ (Kimo) and ᠮᠣᠩᠭᠤᠯ (school/galig) both map to монгол
  assert.equal(analyzeTraditionalWord('ᠮᠣᠩᠭᠣᠯ').output, 'монгол');
  assert.equal(analyzeTraditionalWord('ᠮᠣᠩᠭᠤᠯ').output, 'монгол');
});

// 6a. Галиг, сонгодог «о/ө -> у/ү» дүрэм, Монгол тоо болон Kimo тест өгүүлбэр
check('Galig transliteration, digit conversion & Kimo test sentence', () => {
  const kimoCyr = 'Монголын ард түмэн сэргэг байг ээ.';
  const tradRes = translateText(kimoCyr, 'cyr-to-trad');
  assert.equal(tradRes.outputText, `ᠮᠣᠩᠭᠤᠯ${NNBSP}ᠤᠨ ᠠᠷᠠᠳ ᠲᠦᠮᠡᠨ ᠰᠡᠷᠭᠡᠭ ᠪᠠᠶᠢᠭ${NNBSP}ᠡᠡ᠃`);
  assert.equal(tradRes.galigText, 'монггул-ун арад түмэн сэргэг байиг-ээ.');
  assert.equal(traditionalToGalig('ᠮᠣᠩᠭᠤᠯ'), 'монггул');

  // Round-trip both school output and Kimo output back to Cyrillic
  assert.equal(translateText(tradRes.outputText, 'trad-to-cyr').outputText, 'монголын ард түмэн сэргэг байг ээ.');
  assert.equal(
    translateText(`ᠮᠣᠩᠭᠣᠯ${NNBSP}ᠤ᠋ᠨ ᠠᠷᠠᠳ ᠲᠦᠮᠡᠨ ᠰᠡᠷᢉᠡᢉ ᠪᠠᠶᠢᠭ${NNBSP}ᠡᠡ᠃`, 'trad-to-cyr').outputText,
    'монголын ард түмэн сэргэг байг ээ.'
  );

  // Number conversion toggle (0-9 -> ᠐-᠙)
  const numRes = translateText('2026 оны монгол бичиг', 'cyr-to-trad', { convertNumbers: true });
  assert.ok(numRes.outputText.includes('᠒᠐᠒᠖'));
  assert.ok(numRes.outputText.includes('ᠮᠣᠩᠭᠤᠯ'));

  // Өдөр тутмын яриа, асуух сул үгс, төлөөний үгийн тийн ялгал ба өнгөрсөн цаг
  const q1 = translateText('Сайн байна уу? Таны нэр хэн бэ?', 'cyr-to-trad');
  assert.ok(q1.outputText.includes(`ᠪᠠᠶᠢᠨ᠎ᠠ${NNBSP}ᠤᠤ`), `Expected байна уу in ${q1.outputText}`);
  assert.ok(q1.outputText.includes(`ᠲᠠᠨ${NNBSP}ᠤ`), `Expected таны in ${q1.outputText}`);
  assert.ok(q1.outputText.includes('ᠨᠡᠷ᠎ᠡ'), `Expected нэр in ${q1.outputText}`);
  assert.ok(q1.outputText.includes(`${NNBSP}ᠪᠡ`), `Expected бэ in ${q1.outputText}`);

  const q2 = translateText('Өнөөдөр цаг агаар маш сайхан байна.', 'cyr-to-trad');
  assert.ok(q2.outputText.includes('ᠥᠨᠦᠳᠦᠷ'));
  assert.ok(q2.outputText.includes('ᠠᠭᠠᠷ'), `Expected ᠠᠭᠠᠷ (no false -аар split) in ${q2.outputText}`);

  const q3 = translateText('Бидний төрөлх хэл бол монгол хэл юм.', 'cyr-to-trad');
  assert.ok(q3.outputText.includes(`ᠪᠢᠳᠡᠨ${NNBSP}ᠦ`));

  const q4 = translateText('Түүх соёлоо мэдэхгүй хүн ойд төөрсөн сармагчин лугаа адил.', 'cyr-to-trad');
  assert.ok(q4.outputText.includes('ᠯᠤᠭ᠎ᠠ'));
  assert.ok(q4.outputText.includes('ᠠᠳᠠᠯᠢ'));
  assert.ok(q4.outputText.includes('ᠲᠥᠭᠡᠷᠢᠭᠰᠡᠨ'));

  // Уламжлалт -> Кирилл (дифтонг, нөхцөл, залгах дүрэм)
  assert.equal(translateText('ᠢᠷᠡᠭᠰᠡᠨ', 'trad-to-cyr').outputText, 'ирсэн');
  assert.equal(translateText(`ᠤᠩᠰᠢᠬᠤ${NNBSP}ᠨᠢ`, 'trad-to-cyr').outputText, 'унших нь');
  assert.equal(translateText(`ᠠᠶᠢᠮᠠᠭ${NNBSP}ᠤᠨ`, 'trad-to-cyr').outputText, 'аймгийн');
  assert.equal(translateText('ᠰᠤᠷᠤᠭᠴᠢᠳ', 'trad-to-cyr').outputText, 'сурагчид');
  assert.equal(translateText('ᠪᠠᠶᠢᠭᠠᠯᠢ', 'trad-to-cyr').outputText, 'байгаль');
  assert.equal(translateText(`ᠨᠣᠮ${NNBSP}ᠳᠤ`, 'trad-to-cyr').outputText, 'номд');

  // Gege + Tugstugi өргөтгөсөн толины нарийвчлал ба стандарт Юникод дэлгэцийн хөрвүүлэлт
  assert.equal(translateText('хүн', 'cyr-to-trad').outputText, 'ᠬᠦᠮᠦᠨ');
  assert.equal(translateText('хүний', 'cyr-to-trad').outputText, `ᠬᠦᠮᠦᠨ${NNBSP}ᠦ`);
  assert.equal(translateText('хүнтэй', 'cyr-to-trad').outputText, `ᠬᠦᠮᠦᠨ${NNBSP}ᠲᠡᠢ`);
  assert.equal(translateText('хүлээх', 'cyr-to-trad').outputText, 'ᠬᠦᠯᠢᠶᠡᠬᠦ');
  assert.equal(translateText('хөх', 'cyr-to-trad').outputText, 'ᠬᠥᠬᠡ');
  assert.equal(translateText('хүрэх', 'cyr-to-trad').outputText, 'ᠬᠦᠷᠬᠦ');
  assert.equal(translateText('хүүхэд', 'cyr-to-trad').outputText, 'ᠬᠡᠦᠬᠡᠳ');
  assert.equal(translateText('хүч', 'cyr-to-trad').outputText, 'ᠬᠦᠴᠦ');
  assert.equal(translateText('монгол', 'cyr-to-trad').outputText, 'ᠮᠣᠩᠭᠤᠯ');
  assert.equal(translateText('ᢈᠦᠮᠦᠨ ᢈᠥᢈᠡ', 'trad-to-cyr').outputText, 'хүн хөх');
  assert.equal(formatMongolForDisplay('ᠬᠦᠮᠦᠨ ᠭᠡᠷ ᠮᠣᠩᠭᠤᠯ', 'print'), 'ᠬᠦᠮᠦᠨ ᠭᠡᠷ ᠮᠣᠩᠭᠤᠯ');

  // Утга эхэлж таних (хуурамч -г заах ялгал салгахгүй) & Бүрэн тооны орчуулга
  assert.equal(translateText('алаг', 'cyr-to-trad').outputText, 'ᠠᠯᠠᠭ');
  assert.equal(translateText('араг', 'cyr-to-trad').outputText, 'ᠠᠷᠤᠭ');
  assert.equal(translateText('тэрэг', 'cyr-to-trad').outputText, 'ᠲᠡᠷᠭᠡ');
  assert.equal(translateText('бэлэг', 'cyr-to-trad').outputText, 'ᠪᠡᠯᠡᠭ');
  assert.equal(translateText('булаг', 'cyr-to-trad').outputText, 'ᠪᠤᠯᠠᠭ');
  assert.equal(translateText('зураг', 'cyr-to-trad').outputText, 'ᠵᠢᠷᠤᠭ');
  assert.equal(translateText('бараг', 'cyr-to-trad').outputText, 'ᠪᠠᠷᠤᠭ');

  assert.equal(translateText('2026', 'cyr-to-trad').outputText, '᠒᠐᠒᠖');
  assert.equal(translateText('7-р', 'cyr-to-trad').outputText, `᠗${NNBSP}ᠳᠤᠭᠠᠷ`);
  assert.equal(translateText('4-р', 'cyr-to-trad').outputText, `᠔${NNBSP}ᠳᠦᠭᠡᠷ`);
  assert.equal(translateText('15-20', 'cyr-to-trad').outputText, '᠑᠕-᠒᠐');
  assert.equal(translateText('100%', 'cyr-to-trad').outputText, '᠑᠐᠐%');
  assert.equal(translateText(`᠗${NNBSP}ᠳᠤᠭᠠᠷ`, 'trad-to-cyr').outputText, '7-р');
  assert.equal(translateText('᠒᠐᠒᠖', 'trad-to-cyr').outputText, '2026');
  assert.equal(numberToMongolianWords('2026').cyrillic, 'хоёр мянга хорин зургаа');

  // AI Алдаа шалгагч (Зөв бичгийн алдаа, эгшиг зохицол, gege-linter)
  const errInput = 'мөнгол сурууль';
  const errRes = translateText(errInput, 'cyr-to-trad');
  const prCyr = proofreadTranslation({ inputText: errInput, direction: 'cyr-to-trad', tokens: errRes.tokens });
  assert.ok(prCyr.issues.some((i) => i.word === 'мөнгол' && i.suggestions.includes('монгол')));
  assert.ok(prCyr.issues.some((i) => i.word === 'сурууль' && i.suggestions.includes('сургууль')));
  assert.equal(applyAllProofreadFixes(errInput, prCyr.issues), 'монгол сургууль');

  const tradBad = 'ᢈᠦᠮᠦᠨ ᠮᠣᠩᠭᠤᠯ ᠤᠨ';
  const prTrad = proofreadTranslation({ inputText: tradBad, direction: 'trad-to-cyr', tokens: [] });
  assert.ok(prTrad.issues.length >= 2, 'Expected Tungaamal and space-before-suffix lint diagnostics');
});

// 6b. Олон өгүүлбэр ба цогцолбор (Paragraph + Mongolian punctuation)
check('Multi-sentence & paragraph translation', () => {
  const para = 'Монгол улсын түүх, соёл.\n\nӨвөг дээдэс маань эрдэм мэдлэгээ хадгалж ирсэн билээ.';
  const res = translateText(para, 'cyr-to-trad');
  assert.ok(res.outputText.includes('\u1802'), 'Expected Mongolian comma ᠂');
  assert.ok(res.outputText.includes('\u1803'), 'Expected Mongolian full stop ᠃');
  assert.ok(res.outputText.includes('\n\n'), 'Expected paragraph break preserved');
  const roundTrip = translateText(res.outputText, 'trad-to-cyr');
  assert.ok(roundTrip.outputText.includes(','));
  assert.ok(roundTrip.outputText.includes('.'));
});

// 6c. Дэвсгэр үсгийн дүрмийн сан
check('Devsger useg grammar data', () => {
  assert.ok(grammarRules.devsgerUseg);
  assert.equal(grammarRules.devsgerUseg.soft.length, 4);
  assert.equal(grammarRules.devsgerUseg.hard.length, 5);
  assert.ok(grammarRules.devsgerUseg.nonCodaRule.letters.length >= 6);
});

// 6d. Уншлагын 65 ялгаатай эх ба Medle 6-12 сурах бичиг
check('Reading passages (65 unique) & Medle curriculum (Grades 6-12)', () => {
  const passages = JSON.parse(fs.readFileSync(path.resolve('src/data/reading_passages.json'), 'utf8'));
  assert.ok(passages.length >= 60, `Expected >= 60 passages, got ${passages.length}`);
  const uniqueTexts = new Set(passages.map((p) => p.cyrillic));
  const uniqueTitles = new Set(passages.map((p) => p.title));
  assert.equal(uniqueTexts.size, passages.length, 'Passages must be distinct');
  assert.equal(uniqueTitles.size, passages.length, 'Passage titles must be distinct');
  for (const p of passages) {
    assert.ok(p.traditional && p.traditional.length > 0, `Missing traditional text for ${p.id}`);
  }

  const medle = JSON.parse(fs.readFileSync(path.resolve('src/data/medle_curriculum.json'), 'utf8'));
  assert.equal(medle.grades.length, 7);
  const expectedMedleUrls = [
    'https://medle.mn/textbook/6/356',
    'https://medle.mn/textbook/7/359',
    'https://medle.mn/textbook/8/315',
    'https://medle.mn/textbook/9/330',
    'https://medle.mn/textbook/10/265',
    'https://medle.mn/textbook/11/277',
    'https://medle.mn/textbook/12/337',
  ];
  for (const url of expectedMedleUrls) {
    assert.ok(medle.grades.some((g) => g.url === url), `Missing verified Medle URL ${url}`);
  }
  assert.ok(medle.toothCountingItems.length >= 10);
  assert.ok(medle.suffixBuilderItems.length >= 8);
  assert.ok(medle.devsgerSortItems.length >= 10);
  assert.ok(medle.pairMatchSets.length >= 3);

  // Тоглоомуудын харагдах дүрсийн давхцалгүй байдал (жишээ нь  ᠲᠦ vs  ᠲᠤ ижил харагдахгүй байх)
  const toVisualOptionKey = (s) =>
    String(s)
      .replace(/[\u180B-\u180D\u180F]/g, '')
      .replace(/[\u1821]/g, '\u1820') // э -> а (дүрсээр ижил)
      .replace(/[\u1824\u1825\u1826]/g, '\u1823'); // у/ө/ү -> о (нөхцөлд дүрсээр ижил)

  const suffixCorrectPositions = new Set();
  for (const sb of medle.suffixBuilderItems) {
    const keys = sb.options.map(toVisualOptionKey);
    assert.equal(
      new Set(keys).size,
      sb.options.length,
      `Duplicate visual suffix options in ${sb.id}: ${JSON.stringify(sb.options)}`
    );
    suffixCorrectPositions.add(sb.options.indexOf(sb.correct));
  }
  assert.ok(suffixCorrectPositions.size >= 3, 'Suffix builder correct answers should not always be index 0');

  const quiz = JSON.parse(fs.readFileSync(path.resolve('src/data/quiz.json'), 'utf8'));
  const quizCorrectPositions = new Set();
  for (const q of quiz) {
    const keys = q.options.map((o) => toVisualOptionKey(o.text));
    assert.equal(
      new Set(keys).size,
      q.options.length,
      `Duplicate visual quiz options in ${q.id}: ${JSON.stringify(q.options.map((o) => o.text))}`
    );
    for (const o of q.options) {
      assert.ok(!/[а-яА-ЯөӨүҮ]/.test(o.text), `Cyrillic giveaway inside quiz option text in ${q.id}: "${o.text}"`);
    }
    quizCorrectPositions.add(q.options.findIndex((o) => o.isCorrect));
  }
  assert.equal(quizCorrectPositions.size, 3, 'Quiz correct answers should be distributed across 0, 1, 2');
  assert.equal(fs.existsSync(path.resolve('src/assets/fonts/cmdashitseden.ttf')), false);
});

// 6e. LiquidGlassOrb устгагдсан эсэх
check('LiquidGlassOrb removed', () => {
  assert.equal(fs.existsSync(path.resolve('src/components/LiquidGlassOrb.jsx')), false);
});

// 6f. OCR Post-processing (Menksoft PUA, harmony disambiguation) & CTC decoder
check('OCR post-processing, charset.json & CTC greedy decoder', () => {
  const charset = JSON.parse(fs.readFileSync(path.resolve('public/models/charset.json'), 'utf8'));
  assert.equal(charset[0], '<blank>');
  assert.equal(charset[1], ' ');
  assert.equal(charset.length, 160);
  assert.ok(charset.includes('\u1820') && charset.includes('\u202F') && charset.includes('\u180E'));

  // Menksoft PUA -> Unicode U+1800..U+18AF
  const puaText = '\uE29C\uE27C\uE2D2'; // н + о + м
  assert.equal(normalizeMongolianUnicode(puaText), 'ᠨᠣᠮ');

  // Visually ambiguous o/u check (ᠮᠤᠩᠭᠤᠯ -> ᠮᠣᠩᠭᠤᠯ)
  const post = postprocessMongolianText('ᠮᠤᠩᠭᠤᠯ');
  assert.equal(post.traditionalText, 'ᠮᠣᠩᠭᠤᠯ');
  assert.equal(post.cyrillicText, 'монгол');

  // Цэг ба с/х ойролцоо тэмдэгтийн залруулга
  const confusablePost = postprocessMongolianText(`ᠬᠣᠭᠭᠤᠷ${NNBSP}ᠤᠨ ᠡᠬᠡᠰᠦ`);
  assert.equal(confusablePost.traditionalText, `ᠬᠣᠩᠭᠤᠷ${NNBSP}ᠤᠨ ᠡᠯᠡᠰᠦ`);

  // 4 хатуу OCR дүрэм: Бирга/Али-Гали цэвэрлэлт, мөр хоорондын нөхцөл нэгтгэлт, уншигдах чадварын шүүлт
  const splitLinePost = postprocessMongolianText(`᠀ ᠮᠣᠩᠭᠤᠯ\n${NNBSP}ᠤᠨ ᠤᠯᠤᠰ᠃`);
  assert.equal(splitLinePost.traditionalText, `ᠮᠣᠩᠭᠤᠯ${NNBSP}ᠤᠨ ᠤᠯᠤᠰ᠃`);
  assert.equal(splitLinePost.cyrillicText, 'Монголын улс.');
  assert.equal(splitLinePost.legibility.supported, true);

  const gibberishPost = postprocessMongolianText('᠀ᡃ᠅ ᠺᠺᠺᠺ');
  assert.equal(gibberishPost.legibility.supported, false);
  assert.equal(gibberishPost.legibility.unsupportedMessage, 'This text format or handwriting is not supported.');

  // зун ->  ᠤᠨ харьяалахын тийн ялгал залруулга ба хурдан AI цэвэрлэгч
  const fixedZun = fixMisreadCaseSuffixes('ᠬᠣᠩᠭᠤᠷ ᠵᠤᠨ ᠡᠯᠡᠰᠦ');
  assert.equal(fixedZun, `ᠬᠣᠩᠭᠤᠷ${NNBSP}ᠤᠨ ᠡᠯᠡᠰᠦ`);
  const zunPost = postprocessMongolianText('ᠬᠣᠩᠭᠤᠷ ᠵᠤᠨ ᠡᠯᠡᠰᠦ');
  assert.equal(zunPost.cyrillicText, 'Хонгорын элс');

  const aiClean = cleanOcrWithLinguisticAi('ᠬᠣᠩᠭᠤᠷ ᠵᠤᠨ ᠡᠯᠡᠰᠦ ᠂ ᠪᠠᠢᠢᠭᠠᠯᠢ');
  assert.equal(aiClean.ok, true);
  assert.ok(aiClean.durationMs < 500, `AI clean took too long: ${aiClean.durationMs}ms`);
  assert.ok(aiClean.cyrillicText.includes('Хонгорын элс'));

  // Галиг арилгалт ба бодит зөв үгийг (мандах, газар) хамгаалах шалгалт
  const mandakhCheck = cleanOcrWithLinguisticAi('ᠮᠠᠨᠳᠠᠬᠤ ᠭᠠᠴᠠᠷ ᠶᠠᠪᠤᠭᠠᠳ ᠪᠤᠳᠠᠷᠠᠭᠰᠠᠨ ᠨᠡᠷᠡᠯᠡᠬᠦ ᠠᠵᠠᠢ');
  assert.ok(mandakhCheck.cyrillicText.toLowerCase().includes('мандах'), `Expected мандах in "${mandakhCheck.cyrillicText}"`);
  assert.ok(mandakhCheck.cyrillicText.toLowerCase().includes('газар'), `Expected газар in "${mandakhCheck.cyrillicText}"`);
  assert.ok(mandakhCheck.cyrillicText.toLowerCase().includes('яваад'), `Expected яваад in "${mandakhCheck.cyrillicText}"`);
  assert.ok(mandakhCheck.cyrillicText.toLowerCase().includes('бутарсан'), `Expected бутарсан in "${mandakhCheck.cyrillicText}"`);
  assert.ok(mandakhCheck.cyrillicText.toLowerCase().includes('нэрлэх'), `Expected нэрлэх in "${mandakhCheck.cyrillicText}"`);
  assert.ok(mandakhCheck.cyrillicText.toLowerCase().includes('ажээ'), `Expected ажээ in "${mandakhCheck.cyrillicText}"`);

  // Давхар тийн ялгал (газараасаар), харьяалах/ерөнхийлөн хамаатуулах андуурал (Хонгороо/уул аа) болон хиймэл аоолэээээ цэвэрлэгээ
  assert.equal(fixMisreadCaseSuffixes(`ᠭᠠᠵᠠᠷ${NNBSP}ᠠᠴᠠ ᠪᠠᠷ`), `ᠭᠠᠵᠠᠷ${NNBSP}ᠠᠴᠠ`);
  const guardCheck = verifyAndDeGaligOcr({
    cyrillicText: 'Хонгороо элс уул аа газараасаар аоолэээээ аоонллэээээ байгаль',
  });
  assert.ok(guardCheck.verifiedCyrillic.includes('Хонгорын элс'), `Expected Хонгорын элс in "${guardCheck.verifiedCyrillic}"`);
  assert.ok(guardCheck.verifiedCyrillic.includes('уулын'), `Expected уулын in "${guardCheck.verifiedCyrillic}"`);
  assert.ok(guardCheck.verifiedCyrillic.includes('газраар'), `Expected газраар in "${guardCheck.verifiedCyrillic}"`);
  assert.ok(!guardCheck.verifiedCyrillic.includes('аоолэээээ'), `Synthetic word leaked: "${guardCheck.verifiedCyrillic}"`);
  assert.ok(!guardCheck.verifiedCyrillic.includes('аоонллэээээ'), `Synthetic word leaked: "${guardCheck.verifiedCyrillic}"`);

  // Шүд (богино) ба Шилбэ (урт) урт хэмжилтийн тест
  const w = 16;
  const h = 30;
  const bin = new Uint8Array(w * h);
  for (let y = 2; y < 28; y++) {
    bin[y * w + 12] = 1; // нуруу
    bin[y * w + 13] = 1;
  }
  // 2 богино шүд (урт 3px, зузаан 2px)
  for (let x = 9; x <= 12; x++) {
    bin[6 * w + x] = 1;
    bin[7 * w + x] = 1;
    bin[13 * w + x] = 1;
    bin[14 * w + x] = 1;
  }
  // 1 урт шилбэ (урт 9px, зузаан 2px)
  for (let x = 3; x <= 12; x++) {
    bin[21 * w + x] = 1;
    bin[22 * w + x] = 1;
  }
  const stroke = extractWordStrokeStructure(bin, w, { x: 0, y: 0, w, h });
  assert.ok(stroke.teethCount >= 2, `Expected teethCount >= 2, got ${stroke.teethCount}`);
  assert.ok(stroke.shilbeCount >= 1, `Expected shilbeCount >= 1, got ${stroke.shilbeCount}`);
  assert.ok(stroke.avgShilbeLen > stroke.avgShudLen, `Expected avgShilbeLen > avgShudLen`);
  assert.ok(stroke.shilbeToShudRatio > 1.5, `Expected ratio > 1.5, got ${stroke.shilbeToShudRatio}`);

  // CTC greedy decoder sanity test
  const numClasses = charset.length;
  const idxN = charset.indexOf('ᠨ');
  const idxO = charset.indexOf('ᠣ');
  const idxM = charset.indexOf('ᠮ');
  // T=5, B=1: [idxN, idxN, 0(blank), idxO, idxM] -> "ном" (ᠨᠣᠮ)
  const logits = new Float32Array(5 * numClasses).fill(-5);
  logits[0 * numClasses + idxN] = 5;
  logits[1 * numClasses + idxN] = 5;
  logits[2 * numClasses + 0] = 5;
  logits[3 * numClasses + idxO] = 5;
  logits[4 * numClasses + idxM] = 5;
  const decoded = decodeCtcLogits(logits, [5, 1, numClasses], charset);
  assert.equal(decoded.text, 'ᠨᠣᠮ');
  assert.ok(decoded.confidence >= 95);

  // CTC Prefix Beam Search + 92K vocab sanity test
  const vocabCtx = createOcrVocabContext({
    tradBuckets: { 10: 'ᠨᠣᠮ ᠮᠣᠩᠭᠤᠯ ᠬᠠᠭᠠᠨ' },
    cyrValid: 'ном монгол хаан',
    cyrBigrams: ['чингис хаан'],
  });
  const beamDecoded = decodeCtcBeamSearch(logits, [5, 1, numClasses], charset, vocabCtx);
  assert.equal(beamDecoded.text, 'ᠨᠣᠮ');
  assert.ok(beamDecoded.confidence >= 95);
});

// 6f-2. Залруулсан Cyr↔Trad орчуулга ба автомат AI цэвэрлэгчийн регресс тестүүд
check('Cyr↔Trad orthography fixes (fleeting vowels, labial harmony, б/в, -н genitive) & auto AI audit', () => {
  // Cyr -> Trad fixes
  assert.equal(translateText('бичгээ', 'cyr-to-trad').outputText, `ᠪᠢᠴᠢᠭ${NNBSP}ᠢᠶᠡᠨ`);
  assert.equal(translateText('мэдлэгээ', 'cyr-to-trad').outputText, `ᠮᠡᠳᠡᠯᠭᠡ${NNBSP}ᠪᠡᠨ`);
  assert.equal(translateText('орны', 'cyr-to-trad').outputText, `ᠣᠷᠤᠨ${NNBSP}ᠤ`);
  assert.equal(translateText('сургуулиасаа', 'cyr-to-trad').outputText, `ᠰᠤᠷᠭᠠᠭᠤᠯᠢ${NNBSP}ᠠᠴᠠ${NNBSP}ᠪᠠᠨ`);

  // Trad -> Cyr fixes
  assert.equal(translateText(`ᠬᠠᠭᠠᠨ${NNBSP}ᠤ`, 'trad-to-cyr').outputText, 'хааны');
  assert.equal(translateText(`ᠭᠠᠵᠠᠷ${NNBSP}ᠢ`, 'trad-to-cyr').outputText, 'газрыг');
  assert.equal(translateText(`ᠭᠠᠵᠠᠷ${NNBSP}ᠢᠶᠠᠷ`, 'trad-to-cyr').outputText, 'газраар');
  assert.equal(translateText(`ᠡᠴᠢᠭᠡ${NNBSP}ᠶᠢᠨ`, 'trad-to-cyr').outputText, 'эцгийн');
  assert.equal(translateText(`ᠨᠢᠭᠦᠳᠡᠯ${NNBSP}ᠦᠨ`, 'trad-to-cyr').outputText, 'нүүдлийн');
  assert.equal(translateText('ᠳᠠᠯᠪᠠᠭ᠎ᠠ', 'trad-to-cyr').outputText, 'далбаа');
  assert.equal(translateText('ᠬᠣᠯᠪᠣᠭᠠᠨ', 'trad-to-cyr').outputText, 'холбоон');
  assert.equal(translateText('ᠪᠠᠶᠠᠨᠪᠦᠷᠢᠳᠦ', 'trad-to-cyr').outputText, 'баянбүрд');
  assert.equal(translateText('ᠨᠣᠭᠣᠭᠠᠷᠠᠨ', 'trad-to-cyr').outputText, 'ногоорон');
  assert.equal(translateText('ᠰᠡᠪᠡᠷᠡᠢ', 'trad-to-cyr').outputText, 'сэврэй');
  assert.equal(translateText('ᠵᠠᠯᠭᠠᠭ᠎ᠠ', 'trad-to-cyr').outputText, 'залгаа');
  assert.equal(translateText('ᠣᠳᠣ', 'trad-to-cyr').outputText, 'одоо');
  assert.equal(translateText('ᠤᠳᠬᠠᠨ', 'trad-to-cyr').outputText, 'удган');
  assert.equal(translateText('ᠠᠪᠠᠴᠢᠭᠠᠳ', 'trad-to-cyr').outputText, 'аваачаад');
  assert.equal(translateText('ᠪᠠᠳᠠᠷᠠᠭᠰᠠᠨ', 'trad-to-cyr').outputText, 'бадарсан');
  assert.equal(translateText('ᠦᠯᠡᠳᠡᠭᠰᠡᠨ', 'trad-to-cyr').outputText, 'үлдсэн');
  assert.equal(translateText('ᠪᠢᠴᠢᠨ᠎ᠡ', 'trad-to-cyr').outputText, 'бичнэ');
  assert.equal(translateText('ᠨᠢᠭᠡᠳᠦᠭᠰᠡᠨ', 'trad-to-cyr').outputText, 'нэгдсэн');
  assert.equal(translateText('ᠴᠢᠮᠠᠶᠢ', 'trad-to-cyr').outputText, 'чамайг');
  assert.equal(translateText(`ᠠᠷᠤ${NNBSP}ᠳᠤ`, 'trad-to-cyr').outputText, 'ард');
  assert.equal(translateText(`ᠭᠣᠪᠢ${NNBSP}ᠶᠢ`, 'trad-to-cyr').outputText, 'говийг');
  assert.equal(translateText(`ᠲᠦᠮᠡᠨ${NNBSP}ᠳᠦ${NNBSP}ᠪᠡᠨ`, 'trad-to-cyr').outputText, 'түмэндээ');
  assert.equal(translateText(`ᠬᠥᠪᠰᠦᠭᠦᠯ${NNBSP}ᠦᠨ`, 'trad-to-cyr').outputText, 'хөвсгөлийн');

  // Auto AI audit metadata (validWordRatio & unknownWords)
  const cleanRes = cleanOcrWithLinguisticAi('ᠮᠣᠩᠭᠤᠯ ᠤᠯᠤᠰ ᠤᠨ ᠲᠡᠦᠬᠡ ᠪᠠ ᠰᠣᠶᠤᠯ');
  assert.equal(cleanRes.ok, true);
  assert.equal(cleanRes.verificationAudit?.validWordRatio, 100);
  assert.deepEqual(cleanRes.verificationAudit?.unknownWords, []);
});

// 6g. Галигтан брэнд, Дашцэдэн хасалт, гар цэвэрлэлт ба үндсэн компонентууд
check('Galigtan rebrand, Sidebar & TraditionalKeyboard files', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  const sidebarSrc = fs.readFileSync(path.resolve('src/components/Sidebar.jsx'), 'utf8');
  const logoSrc = fs.readFileSync(path.resolve('src/components/GaligtanLogo.jsx'), 'utf8');
  const kbdSrc = fs.readFileSync(path.resolve('src/components/TraditionalKeyboard.jsx'), 'utf8');
  assert.ok(html.includes('Галигтан'));
  assert.ok(!css.includes('mongol-font-dashtseden'));
  assert.ok(!sidebarSrc.includes('Дашцэдэн'));
  assert.ok(!logoSrc.includes('ᠭᠠᠯᠢᠭᠲᠠᠨ'));
  assert.ok(!kbdSrc.includes('бирга') && !kbdSrc.includes('Орхиц'));
});

// 7. Zero-English UI шалгалт (хэрэглэгчийн хүссэн Perspo. логоноос бусад)
check('Zero-English UI check in components and index.html', () => {
  const uiFiles = [
    path.resolve('index.html'),
    path.resolve('src/App.jsx'),
    ...fs.readdirSync(path.resolve('src/components')).map((f) => path.resolve('src/components', f)),
  ];
  const forbiddenEnglishUiWords = /\b(Translate|Copy|Clear|Dictionary|Quiz|Settings|Submit|Next|Score|Streak|Error|Loading|Search|Select|Root|Suffix|Vowel|Consonant|Home|About)\b/;
  for (const filePath of uiFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    // Зөвхөн JSX-ийн харагдах текст эсвэл placeholder/title утгаас шалгах
    const visibleMatches = [...content.matchAll(/(?:placeholder|title|aria-label)=["']([^"']+)["']|>([^<>{}\n]+)</g)];
    for (const m of visibleMatches) {
      const txt = (m[1] || m[2] || '').trim();
      if (!txt || txt === 'Perspo') continue;
      assert.ok(
        !forbiddenEnglishUiWords.test(txt),
        `Found English UI text "${txt}" in ${path.basename(filePath)}`
      );
    }
  }
});

console.log(`\nНийт амжилттай шалгасан тест: ${passed}`);
