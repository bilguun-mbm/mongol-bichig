import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Info, Sparkles } from 'lucide-react';
import grammarRules from '../data/grammar_rules.json' with { type: 'json' };
import { analyzeCyrillicWord } from '../engine/morphology.js';
import ElasticWaterSurface from './ElasticWaterSurface.jsx';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const SOFT_SET = new Set(['н', 'м', 'л', 'нг']);
const HARD_SET = new Set(['б', 'в', 'г', 'р', 'с', 'д']);
const NON_CODA_SET = new Set(['х', 'т', 'ч', 'ж', 'ш', 'я', 'п', 'ц', 'з', 'к', 'ф']);

export default function DevsgerGrammar({ fontStyle, onSendToTranslator }) {
  const devsger = grammarRules.devsgerUseg;
  const [testWord, setTestWord] = useState('ном');
  const [selectedGroup, setSelectedGroup] = useState('all'); // 'all' | 'soft' | 'hard'

  const fontClass = getMongolFontClass(fontStyle);

  const wordInspection = useMemo(() => {
    const clean = testWord.trim().toLowerCase();
    if (!clean) return null;
    const analysis = analyzeCyrillicWord(clean);
    const trad = analysis.output || '';

    let endingType = 'Эгшиг төгсгөл';
    let endingBadge = 'Эгшиг эсвэл үл дэвсгэрлэх';
    let dative = analysis.harmony === 'эр' ? ' ᠳᠤ (-ду)' : ' ᠳᠦ (-дү)';
    let genitive = ' ᠶᠢᠨ (-йин)';
    let note = 'Эгшигээр төгссөн үндэс тул өгөх оршиход -ду/-дү, харьяалахад -йин авна.';

    if (clean.endsWith('нг')) {
      endingType = 'Зөөлөн дэвсгэр («нг» — ᠩ)';
      endingBadge = 'МАНЛАНГ';
      dative = analysis.harmony === 'эр' ? ' ᠳᠤ (-ду)' : ' ᠳᠦ (-дү)';
      genitive = analysis.harmony === 'эр' ? ' ᠤᠨ (-ун)' : ' ᠦᠨ (-үн)';
      note = '«нг» нь зөөлөн дэвсгэр үсэг тул ардаа -ду/-дү, -ун/-үн авна.';
    } else {
      const lastChar = clean[clean.length - 1];
      if (SOFT_SET.has(lastChar)) {
        endingType = `Зөөлөн дэвсгэр («${lastChar}»)`;
        endingBadge = 'МАНЛАНГ';
        dative = analysis.harmony === 'эр' ? ' ᠳᠤ (-ду)' : ' ᠳᠦ (-дү)';
        genitive =
          lastChar === 'н'
            ? analysis.harmony === 'эр'
              ? ' ᠤ (-у)'
              : ' ᠦ (-ү)'
            : analysis.harmony === 'эр'
            ? ' ᠤᠨ (-ун)'
            : ' ᠦᠨ (-үн)';
        note =
          lastChar === 'н'
            ? '«н» зөөлөн дэвсгэрийн дараа харьяалахад -у/-ү, өгөх оршиход -ду/-дү авна.'
            : `«${lastChar}» нь зөөлөн дэвсгэр тул өгөх оршихын -ду/-дү авна.`;
      } else if (HARD_SET.has(lastChar)) {
        endingType = `Хатуу дэвсгэр («${lastChar}»)`;
        endingBadge = 'БАГАРСАД';
        dative = analysis.harmony === 'эр' ? ' ᠲᠤ (-ту)' : ' ᠲᠦ (-тү)';
        genitive = analysis.harmony === 'эр' ? ' ᠤᠨ (-ун)' : ' ᠦᠨ (-үн)';
        note = `«${lastChar}» нь хатуу дэвсгэр үсэг тул өгөх оршиход -ту/-тү авч салж бичигдэнэ.`;
      } else if (NON_CODA_SET.has(lastChar)) {
        endingType = `Үл дэвсгэрлэх гийгүүлэгч («${lastChar}»)`;
        endingBadge = 'Ардаа эгшиг авна';
        dative = analysis.harmony === 'эр' ? ' ᠳᠤ (-ду)' : ' ᠳᠦ (-дү)';
        genitive = ' ᠶᠢᠨ (-йин)';
        note = `«${lastChar}» нь үндэсний бичигт үе төгсгөдөггүй (үл дэвсгэрлэх) тул ардаа заавал эгшиг дагуулж, эгшгийн дараах нөхцөл авна.`;
      }
    }

    return {
      clean,
      traditional: trad,
      harmony: analysis.harmony,
      endingType,
      endingBadge,
      dative,
      genitive,
      note,
    };
  }, [testWord]);

  return (
    <div className="space-y-8">
      {/* Сонгодог гарчиг ба тайлбар */}
      <ElasticWaterSurface className="mongol-corner-frame border-y border-[var(--line-hairline)] py-6 px-4 sm:px-6 bg-[var(--bg-surface)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-[var(--accent-gold)] uppercase">
              <Sparkles className="w-4 h-4" />
              Сонгодог монгол бичгийн зүй
            </div>
            <h2 className="font-serif-mn text-2xl font-bold text-[var(--ink-primary)]">
              {devsger.title}
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              {devsger.description}
            </p>
          </div>

          {/* Цээжлэх томьёо */}
          <div className="grid grid-cols-2 gap-4 shrink-0 border-l-0 lg:border-l border-[var(--line-hairline)] lg:pl-6">
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-[var(--accent-jade)]">Зөөлөн дэвсгэр (4)</div>
              <div className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">МАНЛАНГ</div>
              <div className="text-xs text-[var(--ink-muted)]">м · н · л · нг</div>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-[var(--accent-seal)]">Хатуу дэвсгэр (5+)</div>
              <div className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">БАГАРСАД</div>
              <div className="text-xs text-[var(--ink-muted)]">б · г · р · с · д</div>
            </div>
          </div>
        </div>
      </ElasticWaterSurface>

      {/* Шууд шалгагч */}
      <section className="border-b border-[var(--line-hairline)] pb-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
              Дэвсгэр үсэг шууд шалгагч
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Ямар ч үг бичиж төгсгөлийн дэвсгэр үсэг болон залгах тийн ялгалын хэлбэрийг шалгана уу.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['ном', 'гэр', 'улс', 'хот', 'багш', 'байшин', 'цаг', 'ард'].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setTestWord(w)}
                className={`px-2.5 py-1 text-xs border-b-2 transition-colors cursor-pointer ${
                  testWord === w
                    ? 'border-[var(--accent-lapis)] text-[var(--accent-lapis)] font-bold'
                    : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-4 flex flex-col justify-center gap-2">
            <label htmlFor="devsger-input" className="text-xs font-semibold text-[var(--ink-muted)]">
              Шалгах кирилл үг:
            </label>
            <input
              id="devsger-input"
              type="text"
              value={testWord}
              onChange={(e) => setTestWord(e.target.value)}
              placeholder="Жишээ нь: ном, гэр, хот..."
              className="w-full px-4 py-3 bg-[var(--bg-surface)] border border-[var(--line-hairline)] text-base font-semibold text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-lapis)]"
            />
          </div>

          {wordInspection && (
            <div className="lg:col-span-8 bg-[var(--bg-surface)] border border-[var(--line-hairline)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5 flex-1 min-w-[220px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[var(--ink-primary)]">
                    {wordInspection.endingType}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 bg-[var(--bg-subtle)] text-[var(--accent-gold)] border border-[var(--line-hairline)]">
                    {wordInspection.endingBadge}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {wordInspection.note}
                </p>
                <div className="flex flex-wrap gap-4 pt-1 text-xs">
                  <span>
                    <strong className="text-[var(--ink-muted)]">Өгөх орших:</strong>{' '}
                    <span className={`mongol-inline text-base text-[var(--accent-lapis)] ${fontClass}`}>
                      {formatMongolForDisplay(wordInspection.dative, fontStyle)}
                    </span>
                  </span>
                  <span>
                    <strong className="text-[var(--ink-muted)]">Харьяалах:</strong>{' '}
                    <span className={`mongol-inline text-base text-[var(--accent-seal)] ${fontClass}`}>
                      {formatMongolForDisplay(wordInspection.genitive, fontStyle)}
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="px-4 py-2 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] min-h-[82px] flex items-center justify-center">
                  <span className={`mongol-vertical text-2xl ${fontClass}`}>
                    {formatMongolForDisplay(wordInspection.traditional, fontStyle)}
                  </span>
                </div>
                {onSendToTranslator && (
                  <button
                    type="button"
                    onClick={() => onSendToTranslator(wordInspection.clean, 'cyr-to-trad')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-lapis)] hover:underline cursor-pointer"
                  >
                    Задлах <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Ангиллын шүүлтүүр */}
      <div className="flex items-center gap-6 border-b border-[var(--line-hairline)]">
        {[
          { id: 'all', label: 'Бүх дэвсгэр үсэг' },
          { id: 'soft', label: 'Зөөлөн дэвсгэр (Манланг)' },
          { id: 'hard', label: 'Хатуу дэвсгэр (Багарсад)' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSelectedGroup(tab.id)}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              selectedGroup === tab.id
                ? 'border-[var(--accent-lapis)] text-[var(--accent-lapis)]'
                : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Зөөлөн дэвсгэр */}
      {(selectedGroup === 'all' || selectedGroup === 'soft') && (
        <section className="space-y-4">
          <h3 className="font-serif-mn text-base font-bold text-[var(--accent-jade)]">
            1. Зөөлөн дэвсгэр үсэг — МАНЛАНГ (н, м, л, нг)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--line-hairline)] border border-[var(--line-hairline)] bg-[var(--bg-surface)]">
            {devsger.soft.map((item, idx) => (
              <div
                key={item.cyrillic}
                className={`p-5 space-y-3 ${idx >= 2 ? 'md:border-t border-[var(--line-hairline)]' : ''}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-bold text-[var(--ink-primary)]">{item.cyrillic}</span>
                      <span className="text-xs text-[var(--ink-muted)]">{item.codepoint}</span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                      {item.rule}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-center px-2.5 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
                      <div className="text-[10px] text-[var(--ink-muted)]">Дунд</div>
                      <div className={`mongol-vertical text-2xl h-10 flex items-center ${fontClass}`}>
                        {item.medialForm}
                      </div>
                    </div>
                    <div className="text-center px-2.5 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
                      <div className="text-[10px] text-[var(--ink-muted)]">Адаг</div>
                      <div className={`mongol-vertical text-2xl h-10 flex items-center ${fontClass}`}>
                        {item.finalForm}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {item.examples.map((ex) => (
                    <div
                      key={ex.cyrillic}
                      className="inline-flex items-center gap-2 px-2.5 py-1 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs"
                    >
                      <span className="font-semibold text-[var(--ink-primary)]">{ex.cyrillic}</span>
                      <span className={`mongol-inline text-base text-[var(--accent-lapis)] ${fontClass}`}>
                        {formatMongolForDisplay(ex.traditional, fontStyle)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Хатуу дэвсгэр */}
      {(selectedGroup === 'all' || selectedGroup === 'hard') && (
        <section className="space-y-4">
          <h3 className="font-serif-mn text-base font-bold text-[var(--accent-seal)]">
            2. Хатуу дэвсгэр үсэг — БАГАРСАД (б, г, р, с, д)
          </h3>
          <div className="divide-y divide-[var(--line-hairline)] border border-[var(--line-hairline)] bg-[var(--bg-surface)]">
            {devsger.hard.map((item) => (
              <div key={item.cyrillic} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl font-bold text-[var(--ink-primary)]">{item.cyrillic}</span>
                    <span className="text-xs text-[var(--ink-muted)]">{item.codepoint}</span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{item.rule}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.examples.map((ex) => (
                      <div
                        key={ex.cyrillic}
                        className="inline-flex items-center gap-2 px-2.5 py-1 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs"
                      >
                        <span className="font-semibold text-[var(--ink-primary)]">{ex.cyrillic}</span>
                        <span className={`mongol-inline text-base text-[var(--accent-seal)] ${fontClass}`}>
                          {formatMongolForDisplay(ex.traditional, fontStyle)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-center px-3 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">Дунд</div>
                    <div className={`mongol-vertical text-2xl h-10 flex items-center ${fontClass}`}>
                      {item.medialForm}
                    </div>
                  </div>
                  <div className="text-center px-3 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">Адаг</div>
                    <div className={`mongol-vertical text-2xl h-10 flex items-center ${fontClass}`}>
                      {item.finalForm}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Үл дэвсгэрлэх үсэг ба Нөхцөлийн хүснэгт */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
            <Info className="w-4 h-4 text-[var(--accent-gold)]" />
            {devsger.nonCodaRule.title}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {devsger.nonCodaRule.letters.map((l) => (
              <span
                key={l}
                className="px-2 py-0.5 text-xs font-semibold border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]"
              >
                {l}
              </span>
            ))}
          </div>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            {devsger.nonCodaRule.explanation}
          </p>
          <div className="space-y-2 pt-1">
            {devsger.nonCodaRule.examples.map((ex) => (
              <div
                key={ex.cyrillic}
                className="flex items-center justify-between gap-3 py-2 border-t border-[var(--line-hairline)] text-xs"
              >
                <div>
                  <strong className="text-[var(--ink-primary)]">{ex.cyrillic}</strong>{' '}
                  <span className="text-[var(--ink-muted)]">— {ex.note}</span>
                </div>
                <span className={`mongol-inline text-lg text-[var(--accent-lapis)] ${fontClass}`}>
                  {formatMongolForDisplay(ex.traditional, fontStyle)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 border border-[var(--line-hairline)] bg-[var(--bg-surface)] overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-[var(--line-hairline)] flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-jade)]" />
            Дэвсгэр үсгээс хамаарах тийн ялгалын нөхцөл
          </div>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--line-hairline)] bg-[var(--bg-subtle)]/50 text-[var(--ink-muted)]">
                <th className="py-2.5 px-4 font-semibold">Төгсгөл</th>
                <th className="py-2.5 px-4 font-semibold">Өгөх орших</th>
                <th className="py-2.5 px-4 font-semibold">Харьяалах</th>
                <th className="py-2.5 px-4 font-semibold">Жишээ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-hairline)]">
              {devsger.suffixPairing.map((row) => (
                <tr key={row.ending}>
                  <td className="py-3 px-4 font-semibold text-[var(--ink-primary)]">{row.ending}</td>
                  <td className="py-3 px-4 mongol-inline text-sm text-[var(--accent-lapis)]">{row.dative}</td>
                  <td className="py-3 px-4 mongol-inline text-sm text-[var(--accent-seal)]">{row.genitive}</td>
                  <td className="py-3 px-4 text-[var(--ink-secondary)] mongol-inline">{row.example}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
