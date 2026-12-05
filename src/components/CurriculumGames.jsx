import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Gamepad2,
  Layers,
  Puzzle,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import medleData from '../data/medle_curriculum.json' with { type: 'json' };
import WaterFlowTabs from './WaterFlowTabs.jsx';
import ElasticWaterSurface from './ElasticWaterSurface.jsx';
import ErrorSpotter from './ErrorSpotter.jsx';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const GAME_TABS = [
  { id: 'tooth_counter', label: 'Шүд ба Гэдэс тоологч', icon: Gamepad2 },
  { id: 'suffix_builder', label: 'Нөхцөл угсрагч', icon: Puzzle },
  { id: 'devsger_sort', label: 'Дэвсгэр ялгагч', icon: Layers },
  { id: 'pair_match', label: 'Уламжлалт хослол', icon: Sparkles },
  { id: 'error_spotter', label: 'Алдаа олох сорил', icon: Award },
];

export default function CurriculumGames({ fontStyle, onSendToTranslator }) {
  const [selectedGrade, setSelectedGrade] = useState(7);
  const [activeGame, setActiveGame] = useState('tooth_counter');
  const [masteredGrades, setMasteredGrades] = useState(() => {
    try {
      const saved = localStorage.getItem('mongol-bichig-mastered-grades');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const gradeInfo =
    medleData.grades.find((g) => g.grade === selectedGrade) || medleData.grades[1];
  const fontClass = getMongolFontClass(fontStyle);

  function toggleMasteredGrade(gradeNum) {
    const next = masteredGrades.includes(gradeNum)
      ? masteredGrades.filter((g) => g !== gradeNum)
      : [...masteredGrades, gradeNum];
    setMasteredGrades(next);
    try {
      localStorage.setItem('mongol-bichig-mastered-grades', JSON.stringify(next));
    } catch {
      // Алгасна
    }
  }

  return (
    <div className="space-y-8">
      {/* Medle.mn 6-12 ангийн сурах бичгийн тавиур */}
      <ElasticWaterSurface className="mongol-corner-frame border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-gold)]">
              <BookOpen className="w-4 h-4" />
              ЕБС-ийн 6–12 дугаар ангийн албан ёсны сурах бичиг (Medle.mn)
            </div>
            <h2 className="font-serif-mn text-xl sm:text-2xl font-bold text-[var(--ink-primary)]">
              Сурах бичиг ба сэдэвчилсэн сургалтын тоглоомууд
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Ангиа сонгоод Medle цахим сурах бичгийг шууд үзэх болон тухайн ангийн дүрмийн тоглоомоор дадлага хийнэ үү.
            </p>
          </div>

          <div className="text-xs font-semibold text-[var(--accent-jade)]">
            Эзэмшсэн анги: {masteredGrades.length} / {medleData.grades.length}
          </div>
        </div>

        {/* Анги сонгох урсдаг зурвас */}
        <div className="flex flex-wrap gap-2 border-y border-[var(--line-hairline)] py-3">
          {medleData.grades.map((g) => {
            const active = g.grade === selectedGrade;
            const done = masteredGrades.includes(g.grade);
            return (
              <button
                key={g.grade}
                type="button"
                onClick={() => setSelectedGrade(g.grade)}
                className={`px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                    : 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] border-[var(--line-hairline)] hover:border-[var(--accent-lapis)]'
                }`}
              >
                <span>{g.grade}-р анги</span>
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-jade)]" />}
              </button>
            );
          })}
        </div>

        {/* Сонгосон ангийн дэлгэрэнгүй мэдээлэл ба шууд линк */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
                {gradeInfo.title}
              </h3>
              <span className="text-[11px] px-2.5 py-0.5 bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                {gradeInfo.author}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
              {gradeInfo.summary}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <a
                href={gradeInfo.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--accent-lapis)] text-white text-xs font-semibold hover:opacity-90"
              >
                Medle дээр сурах бичиг нээх ({gradeInfo.grade}-р анги)
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setActiveGame(gradeInfo.recommendedGame)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--accent-gold)]/55 bg-[var(--bg-canvas)] text-[var(--accent-gold)] text-xs font-semibold cursor-pointer hover:bg-[var(--accent-gold)]/10"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Энэ ангийн тоглоом тоглох
              </button>
              <button
                type="button"
                onClick={() => toggleMasteredGrade(gradeInfo.grade)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-semibold cursor-pointer ${
                  masteredGrades.includes(gradeInfo.grade)
                    ? 'border-[var(--accent-jade)] bg-[var(--accent-jade)]/10 text-[var(--accent-jade)]'
                    : 'border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {masteredGrades.includes(gradeInfo.grade) ? 'Судалсан' : 'Судалсан гэж тэмдэглэх'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] p-4 space-y-2">
            <div className="text-xs font-bold text-[var(--ink-primary)]">
              {gradeInfo.grade}-р ангийн гол сэдэв, дүрэм:
            </div>
            <ul className="space-y-1.5 text-xs text-[var(--ink-secondary)]">
              {gradeInfo.topics.map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <span className="text-[var(--accent-gold)] font-bold">•</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </ElasticWaterSurface>

      {/* Тоглоом сонгох ус шиг урсдаг табууд */}
      <div className="border-b border-[var(--line-hairline)] bg-[var(--bg-surface)] px-3">
        <WaterFlowTabs
          items={GAME_TABS}
          activeId={activeGame}
          onSelect={setActiveGame}
          ariaLabel="Сургалтын тоглоомууд"
        />
      </div>

      {/* Идэвхтэй тоглоом */}
      {activeGame === 'tooth_counter' && (
        <ToothCounterGame fontClass={fontClass} fontStyle={fontStyle} onSendToTranslator={onSendToTranslator} />
      )}
      {activeGame === 'suffix_builder' && <SuffixBuilderGame fontClass={fontClass} fontStyle={fontStyle} />}
      {activeGame === 'devsger_sort' && <DevsgerSortGame fontClass={fontClass} fontStyle={fontStyle} />}
      {activeGame === 'pair_match' && <PairMatchGame fontClass={fontClass} fontStyle={fontStyle} />}
      {activeGame === 'error_spotter' && <ErrorSpotter fontStyle={fontStyle} />}
    </div>
  );
}

/* 1. Шүд ба Гэдэс (O) тоологч тоглоом */
function ToothCounterGame({ fontClass, fontStyle, onSendToTranslator }) {
  const items = medleData.toothCountingItems;
  const [idx, setIdx] = useState(0);
  const [teethGuess, setTeethGuess] = useState(0);
  const [loopsGuess, setLoopsGuess] = useState(0);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const item = items[idx] || items[0];
  const isCorrect = teethGuess === item.teeth && loopsGuess === item.loops;

  function handleCheck() {
    if (checked) return;
    setChecked(true);
    if (isCorrect) setScore((s) => s + 1);
  }

  function handleNext() {
    if (idx + 1 >= items.length) {
      setFinished(true);
      return;
    }
    setIdx((i) => i + 1);
    setTeethGuess(0);
    setLoopsGuess(0);
    setChecked(false);
  }

  function handleRestart() {
    setIdx(0);
    setTeethGuess(0);
    setLoopsGuess(0);
    setChecked(false);
    setScore(0);
    setFinished(false);
  }

  if (finished) {
    return (
      <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
        <Award className="w-10 h-10 mx-auto text-[var(--accent-jade)]" />
        <h3 className="font-serif-mn text-xl font-bold text-[var(--ink-primary)]">
          Шүд ба Гэдэс тоологч амжилттай дууслаа!
        </h3>
        <p className="text-sm text-[var(--ink-secondary)]">
          Нийт {items.length} үгээс <strong>{score}</strong> зөв тооллоо ({Math.round((score / items.length) * 100)}%).
        </p>
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
        >
          <RotateCcw className="w-4 h-4" />
          Дахин тоглох
        </button>
      </div>
    );
  }

  return (
    <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-hairline)] pb-4">
        <div>
          <h3 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
            Шүд ба Гэдэс (O) тоологч (6–7 анги)
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            Босоо бичиглэл дэх үгийн шүд (богино шүд) болон битүү гэдэсний тоог зөв тоолно уу (титим нь шүд биш).
          </p>
        </div>
        <div className="text-xs font-bold text-[var(--accent-jade)]">
          Оноо: {score} · Асуулт {idx + 1}/{items.length}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-5 flex flex-col items-center justify-center p-6 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] gap-3 min-h-[210px]">
          <div className={`mongol-vertical text-5xl h-36 flex items-center ${fontClass}`}>
            {formatMongolForDisplay(item.traditional, fontStyle)}
          </div>
          <div className="text-sm font-bold text-[var(--ink-primary)]">«{item.cyrillic}»</div>
        </div>

        <div className="md:col-span-7 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--ink-primary)]">
              Шүдний тоо: <span className="text-[var(--accent-lapis)]">{teethGuess}</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={checked}
                  onClick={() => setTeethGuess(n)}
                  className={`w-9 h-9 text-xs font-bold border cursor-pointer ${
                    teethGuess === n
                      ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                      : 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] border-[var(--line-hairline)]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--ink-primary)]">
              Гэдэс (O хэлбэртэй гогцоо)-ний тоо: <span className="text-[var(--accent-gold)]">{loopsGuess}</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={checked}
                  onClick={() => setLoopsGuess(n)}
                  className={`w-9 h-9 text-xs font-bold border cursor-pointer ${
                    loopsGuess === n
                      ? 'bg-[var(--accent-gold)] text-white border-transparent'
                      : 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] border-[var(--line-hairline)]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {!checked ? (
            <button
              type="button"
              onClick={handleCheck}
              className="px-5 py-2.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
            >
              Шалгах
            </button>
          ) : (
            <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] space-y-2.5">
              <div className={`text-xs font-bold flex items-center gap-1.5 ${isCorrect ? 'text-[var(--accent-jade)]' : 'text-[var(--accent-seal)]'}`}>
                {isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {isCorrect
                  ? 'Яг зөв тооллоо!'
                  : `Зөв хариу: ${item.teeth} шүд, ${item.loops} гэдэс (цэг: ${item.dots})`}
              </div>
              {item.breakdown?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {item.breakdown.map((b, bi) => (
                    <span
                      key={bi}
                      className="px-2 py-0.5 text-[11px] bg-[var(--bg-surface)] border border-[var(--line-hairline)] text-[var(--ink-primary)]"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              )}
              <p className="text-xs text-[var(--ink-secondary)]">{item.hint}</p>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-4 py-1.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer"
                >
                  {idx + 1 >= items.length ? 'Дүн харах' : 'Дараагийн үг'}
                </button>
                {onSendToTranslator && (
                  <button
                    type="button"
                    onClick={() => onSendToTranslator(item.cyrillic, 'cyr-to-trad')}
                    className="text-xs font-semibold text-[var(--accent-lapis)] underline cursor-pointer"
                  >
                    Орчуулагч дээр задлах
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* 2. Нөхцөл угсрагч тоглоом */
function SuffixBuilderGame({ fontClass, fontStyle }) {
  const items = medleData.suffixBuilderItems;
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState(null);
  const [score, setScore] = useState(0);
  const [showGaligHint, setShowGaligHint] = useState(false);
  const [finished, setFinished] = useState(false);

  const q = items[idx] || items[0];

  function pick(opt) {
    if (chosen) return;
    setChosen(opt);
    if (opt === q.correct) setScore((s) => s + 1);
  }

  function handleNext() {
    if (idx + 1 >= items.length) {
      setFinished(true);
      return;
    }
    setIdx((i) => i + 1);
    setChosen(null);
  }

  function handleRestart() {
    setIdx(0);
    setChosen(null);
    setScore(0);
    setFinished(false);
  }

  if (finished) {
    return (
      <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
        <Award className="w-10 h-10 mx-auto text-[var(--accent-jade)]" />
        <h3 className="font-serif-mn text-xl font-bold text-[var(--ink-primary)]">
          Нөхцөл угсрагч амжилттай дууслаа!
        </h3>
        <p className="text-sm text-[var(--ink-secondary)]">
          Нийт {items.length} бодлогоос <strong>{score}</strong> зөв угсарлаа ({Math.round((score / items.length) * 100)}%).
        </p>
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
        >
          <RotateCcw className="w-4 h-4" />
          Дахин тоглох
        </button>
      </div>
    );
  }

  return (
    <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-hairline)] pb-4">
        <div>
          <h3 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
            Нөхцөл угсрагч (7–11 анги)
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            Язгуур үгийн төгсгөл болон дүрэмд тохирох салж бичигдэх нөхцөлийг угсарна уу.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowGaligHint((v) => !v)}
            className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
              showGaligHint
                ? 'bg-[var(--accent-gold)] text-white border-transparent'
                : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--line-hairline)]'
            }`}
          >
            Галиг тусламж
          </button>
          <div className="text-xs font-bold text-[var(--accent-jade)]">
            Оноо: {score} · {idx + 1}/{items.length}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-base font-bold text-[var(--ink-primary)]">{q.prompt}</div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--ink-muted)]">
          <span>Язгуур: <strong className="text-[var(--ink-primary)]">{q.stemCyr}</strong></span>
          <span>Эгшиг: <strong className="text-[var(--ink-primary)]">{q.harmony}</strong></span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6 p-5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
        <div className={`mongol-vertical whitespace-pre text-4xl h-28 flex items-center ${fontClass}`}>
          {formatMongolForDisplay(chosen ? `${q.stemTrad}${chosen}` : q.stemTrad, fontStyle)}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
          {q.options.map((opt) => {
            const isCorrect = opt === q.correct;
            const isPicked = chosen === opt;
            let cls = 'border-[var(--line-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent-lapis)]';
            if (chosen) {
              if (isCorrect) cls = 'border-[var(--accent-jade)] bg-[var(--accent-jade)]/12';
              else if (isPicked) cls = 'border-[var(--accent-seal)] bg-[var(--accent-seal)]/12';
            }
            const galigLabel = q.optionGaligs?.[opt] || '';
            return (
              <button
                key={opt}
                type="button"
                disabled={Boolean(chosen)}
                onClick={() => pick(opt)}
                className={`p-4 border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors min-h-[112px] ${cls}`}
              >
                {/* NNBSP (\u202F) хэвээр хадгалж + whitespace-pre ашигласнаар товч дээрх дүрс нь эцсийн үгийн нөхцөлийн дүрстэй яг ижил гарна */}
                <span className={`mongol-vertical whitespace-pre text-3xl ${fontClass}`}>
                  {formatMongolForDisplay(opt, fontStyle)}
                </span>
                {(showGaligHint || chosen) && galigLabel && (
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    {galigLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {chosen && (
        <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className={`text-xs font-bold ${chosen === q.correct ? 'text-[var(--accent-jade)]' : 'text-[var(--accent-seal)]'}`}>
              {chosen === q.correct ? 'Зөв угсарлаа!' : `Зөв нөхцөл: ${q.optionGaligs?.[q.correct] || ''}`}
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">{q.explanation}</p>
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="px-4 py-2 bg-[var(--accent-lapis)] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {idx + 1 >= items.length ? 'Дүн харах' : 'Дараагийн бодлого'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 3. Дэвсгэр үсэг ялгагч тоглоом */
function DevsgerSortGame({ fontClass, fontStyle }) {
  const items = medleData.devsgerSortItems;
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const item = items[idx] || items[0];

  function choose(group) {
    if (picked) return;
    setPicked(group);
    if (group === item.group) setScore((s) => s + 1);
  }

  function handleNext() {
    if (idx + 1 >= items.length) {
      setFinished(true);
      return;
    }
    setIdx((i) => i + 1);
    setPicked(null);
  }

  function handleRestart() {
    setIdx(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  }

  if (finished) {
    return (
      <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
        <Award className="w-10 h-10 mx-auto text-[var(--accent-jade)]" />
        <h3 className="font-serif-mn text-xl font-bold text-[var(--ink-primary)]">
          Дэвсгэр үсэг ангилагч амжилттай дууслаа!
        </h3>
        <p className="text-sm text-[var(--ink-secondary)]">
          Нийт {items.length} үгээс <strong>{score}</strong> зөв ангиллаа ({Math.round((score / items.length) * 100)}%).
        </p>
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
        >
          <RotateCcw className="w-4 h-4" />
          Дахин тоглох
        </button>
      </div>
    );
  }

  return (
    <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-hairline)] pb-4">
        <div>
          <h3 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
            Дэвсгэр үсэг ангилагч (7–8 анги)
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            Өгөгдсөн үгийн төгсгөлийн гийгүүлэгч аль бүлэгт хамаарахыг цээжээр ялгана уу.
          </p>
        </div>
        <div className="text-xs font-bold text-[var(--accent-jade)]">
          Оноо: {score} · {idx + 1}/{items.length}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 p-6 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
        <div className={`mongol-vertical text-5xl h-32 flex items-center ${fontClass}`}>
          {formatMongolForDisplay(item.trad, fontStyle)}
        </div>
        <div className="text-center sm:text-left">
          <div className="text-2xl font-bold text-[var(--ink-primary)]">{item.word}</div>
          {picked && (
            <div className="text-xs text-[var(--accent-lapis)] font-semibold mt-1">
              Төгсгөл: «{item.coda}» · {item.resultExample}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { id: 'soft', title: 'Зөөлөн дэвсгэр', sub: 'МАНЛАНГ бүлэг' },
          { id: 'hard', title: 'Хатуу дэвсгэр', sub: 'БАГАРСАД бүлэг' },
          { id: 'non_coda', title: 'Үл дэвсгэрлэх', sub: 'Ардаа эгшиг авна' },
        ].map((btn) => {
          const isCorrect = btn.id === item.group;
          let cls = 'border-[var(--line-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-lapis)]';
          if (picked) {
            if (isCorrect) cls = 'border-[var(--accent-jade)] bg-[var(--accent-jade)]/12';
            else if (picked === btn.id) cls = 'border-[var(--accent-seal)] bg-[var(--accent-seal)]/12';
          }
          return (
            <button
              key={btn.id}
              type="button"
              disabled={Boolean(picked)}
              onClick={() => choose(btn.id)}
              className={`p-4 border text-left cursor-pointer transition-colors ${cls}`}
            >
              <div className="font-bold text-sm text-[var(--ink-primary)]">{btn.title}</div>
              <div className="text-xs text-[var(--ink-muted)] mt-0.5">{btn.sub}</div>
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-secondary)]">{item.explanation}</p>
          <button
            type="button"
            onClick={handleNext}
            className="px-4 py-2 bg-[var(--accent-lapis)] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            {idx + 1 >= items.length ? 'Дүн харах' : 'Дараагийн үг'}
          </button>
        </div>
      )}
    </div>
  );
}

/* 4. Уламжлалт бичлэгийн хос олох тоглоом */
function PairMatchGame({ fontClass, fontStyle }) {
  const [setIdx, setSetIdx] = useState(0);
  const currentSet = medleData.pairMatchSets[setIdx % medleData.pairMatchSets.length];
  const [selectedCyr, setSelectedCyr] = useState(null);
  const [matched, setMatched] = useState([]);
  const [attempts, setAttempts] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(null);

  const shuffledTrad = useMemo(() => {
    const arr = [...currentSet.pairs];
    return arr.sort((a, b) => a.traditional.localeCompare(b.traditional));
  }, [currentSet]);

  const isSetComplete = matched.length === currentSet.pairs.length;

  function handleTradClick(pair) {
    if (!selectedCyr || matched.includes(pair.cyrillic)) return;
    setAttempts((a) => a + 1);
    if (selectedCyr === pair.cyrillic) {
      setMatched((prev) => [...prev, pair.cyrillic]);
      setSelectedCyr(null);
    } else {
      setWrongFlash(pair.cyrillic);
      setTimeout(() => setWrongFlash(null), 500);
    }
  }

  function resetSet(nextIdx = setIdx) {
    setSetIdx(nextIdx);
    setSelectedCyr(null);
    setMatched([]);
    setAttempts(0);
    setWrongFlash(null);
  }

  return (
    <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line-hairline)] pb-4">
        <div>
          <h3 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
            {currentSet.title}
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            Зүүн талын кирилл үгийг сонгоод баруун талын тохирох уламжлалт бичлэгтэй нь холбоно уу.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => resetSet((setIdx + 1) % medleData.pairMatchSets.length)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Өөр багц ({(setIdx % medleData.pairMatchSets.length) + 1}/{medleData.pairMatchSets.length})
          </button>
          <span className="text-xs font-bold text-[var(--accent-jade)]">
            {matched.length} / {currentSet.pairs.length}
          </span>
        </div>
      </div>

      {isSetComplete && (
        <div className="p-4 border border-[var(--accent-jade)]/50 bg-[var(--accent-jade)]/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--accent-jade)]">
            <CheckCircle2 className="w-5 h-5" />
            Багц амжилттай дууслаа! ({attempts} оролдлогоор {currentSet.pairs.length} хос олсон)
          </div>
          <button
            type="button"
            onClick={() => resetSet((setIdx + 1) % medleData.pairMatchSets.length)}
            className="px-4 py-1.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer"
          >
            Дараагийн багц
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--ink-muted)]">Кирилл үгс</div>
          <div className="grid grid-cols-2 gap-2">
            {currentSet.pairs.map((p) => {
              const isDone = matched.includes(p.cyrillic);
              const isSel = selectedCyr === p.cyrillic;
              return (
                <button
                  key={p.cyrillic}
                  type="button"
                  disabled={isDone}
                  onClick={() => setSelectedCyr(p.cyrillic)}
                  className={`p-3 border text-sm font-bold cursor-pointer transition-colors flex flex-col items-center gap-0.5 ${
                    isDone
                      ? 'border-[var(--accent-jade)] bg-[var(--accent-jade)]/12 text-[var(--accent-jade)]'
                      : isSel
                      ? 'border-[var(--accent-lapis)] bg-[var(--accent-lapis)] text-white'
                      : 'border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]'
                  }`}
                >
                  <span>{p.cyrillic}</span>
                  {isDone && (
                    <span className="text-[11px] font-medium opacity-85">({p.note})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--ink-muted)]">Үндэсний бичиг</div>
          <div className="grid grid-cols-3 gap-2">
            {shuffledTrad.map((p) => {
              const isDone = matched.includes(p.cyrillic);
              const isWrong = wrongFlash === p.cyrillic;
              return (
                <button
                  key={p.traditional}
                  type="button"
                  disabled={isDone}
                  onClick={() => handleTradClick(p)}
                  className={`p-3 border flex flex-col items-center justify-center gap-1 min-h-[108px] cursor-pointer transition-colors ${
                    isDone
                      ? 'border-[var(--accent-jade)] bg-[var(--accent-jade)]/12'
                      : isWrong
                      ? 'border-[var(--accent-seal)] bg-[var(--accent-seal)]/15'
                      : 'border-[var(--line-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-gold)]'
                  }`}
                >
                  <span className={`mongol-vertical text-2xl h-20 flex items-center ${fontClass}`}>
                    {formatMongolForDisplay(p.traditional, fontStyle)}
                  </span>
                  {isDone && (
                    <span className="text-[10px] font-semibold text-[var(--accent-jade)]">
                      {p.note}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
