import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, RotateCcw, XCircle } from 'lucide-react';
import quizData from '../data/quiz.json' with { type: 'json' };
import { traditionalToGalig } from '../engine/transliterate.js';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const CATEGORIES = [
  { id: 'all', label: 'Бүгд' },
  { id: 'devsger', label: 'Дэвсгэр үсэг' },
  { id: 'td', label: 'Т / Д ялгах' },
  { id: 'ng_dots', label: 'Н / Г цэг' },
  { id: 'separated', label: 'Салж бичих нөхцөл' },
];

export default function ErrorSpotter({ fontStyle }) {
  const [category, setCategory] = useState('all');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const questions = useMemo(() => {
    if (category === 'all') return quizData;
    return quizData.filter((q) => q.category === category);
  }, [category]);

  const currentQ = questions[currentIdx] || questions[0];
  const fontClass = getMongolFontClass(fontStyle);

  function resetQuiz(nextCategory = category) {
    setCategory(nextCategory);
    setCurrentIdx(0);
    setSelectedOptionIdx(null);
    setScore(0);
    setStreak(0);
    setAnsweredCount(0);
    setFinished(false);
  }

  function handleAnswer(optIdx) {
    if (selectedOptionIdx !== null) return;
    setSelectedOptionIdx(optIdx);
    setAnsweredCount((c) => c + 1);
    const chosen = currentQ.options[optIdx];
    if (chosen?.isCorrect) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
  }

  function handleNext() {
    if (currentIdx + 1 >= questions.length) {
      setFinished(true);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedOptionIdx(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => resetQuiz(cat.id)}
              className={`pb-1 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                category === cat.id
                  ? 'border-[var(--accent-lapis)] text-[var(--accent-lapis)]'
                  : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--accent-jade)]/10 text-[var(--accent-jade)] border border-[var(--accent-jade)]/40">
            <Award className="w-4 h-4" />
            Оноо: {score} / {questions.length}
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--accent-gold)]/10 text-[var(--accent-gold)] border border-[var(--accent-gold)]/40">
            <Flame className="w-4 h-4" />
            Дараалал: {streak}
          </div>
        </div>
      </div>

      <div className="w-full h-1.5 bg-[var(--line-hairline)] overflow-hidden">
        <div
          className="h-full bg-[var(--accent-lapis)] transition-all duration-300"
          style={{
            width: `${
              questions.length > 0
                ? Math.round(((finished ? questions.length : currentIdx + 1) / questions.length) * 100)
                : 0
            }%`,
          }}
        />
      </div>

      {finished ? (
        <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto bg-[var(--accent-jade)]/10 border border-[var(--accent-jade)]/40 flex items-center justify-center text-[var(--accent-jade)]">
            <Award className="w-8 h-8" />
          </div>
          <h3 className="font-serif-mn text-2xl font-bold text-[var(--ink-primary)]">
            Дасгал амжилттай дууслаа!
          </h3>
          <p className="text-sm text-[var(--ink-secondary)]">
            Нийт {answeredCount} асуултаас <strong>{score}</strong> зөв хариуллаа (
            {questions.length > 0 ? Math.round((score / questions.length) * 100) : 0}%).
          </p>
          <button
            type="button"
            onClick={() => resetQuiz(category)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--accent-lapis)] text-white text-sm font-semibold hover:opacity-90 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Дахин эхлэх
          </button>
        </div>
      ) : currentQ ? (
        <div className="mongol-corner-frame border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-6 space-y-6">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
            <span>
              Асуулт {currentIdx + 1} / {questions.length}
            </span>
            <span className="px-2.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] font-medium">
              {CATEGORIES.find((c) => c.id === currentQ.category)?.label}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="font-serif-mn text-lg sm:text-xl font-bold text-[var(--ink-primary)] leading-snug">
              {currentQ.prompt}
            </h3>
            <div className="inline-block px-3 py-1 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] text-xs text-[var(--ink-muted)]">
              Зорилтот үг: <strong className="text-[var(--ink-primary)]">{currentQ.cyrillicTarget}</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 border border-[var(--line-hairline)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line-hairline)]">
            {currentQ.options.map((opt, idx) => {
              const answered = selectedOptionIdx !== null;
              const isSelected = selectedOptionIdx === idx;
              let cardStyle = 'bg-[var(--bg-canvas)]/40 hover:bg-[var(--bg-canvas)]';
              if (answered) {
                if (opt.isCorrect) {
                  cardStyle = 'bg-[var(--accent-jade)]/12';
                } else if (isSelected) {
                  cardStyle = 'bg-[var(--accent-seal)]/12';
                } else {
                  cardStyle = 'opacity-60';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleAnswer(idx)}
                  className={`p-5 transition-colors cursor-pointer flex flex-col items-center justify-center gap-3 min-h-[160px] ${cardStyle}`}
                >
                  <div className={`mongol-vertical whitespace-pre text-3xl py-2 ${fontClass}`}>
                    {formatMongolForDisplay(opt.text, fontStyle)}
                  </div>
                  {answered && (
                    <div className="flex flex-col items-center gap-1 text-xs">
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        {traditionalToGalig(opt.text)}
                      </span>
                      <div className="flex items-center gap-1.5 font-bold">
                        {opt.isCorrect ? (
                          <span className="text-[var(--accent-jade)] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Зөв
                          </span>
                        ) : (
                          <span className="text-[var(--accent-seal)] inline-flex items-center gap-1">
                            <XCircle className="w-4 h-4" /> {opt.note}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {selectedOptionIdx !== null && (
            <div className="p-4 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-xs">
                <div className="font-bold text-[var(--ink-primary)]">Дүрмийн тайлбар:</div>
                <p className="text-[var(--ink-secondary)] leading-relaxed">{currentQ.explanation}</p>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold hover:opacity-90 shrink-0 cursor-pointer"
              >
                {currentIdx + 1 >= questions.length ? 'Дүн харах' : 'Дараагийн асуулт'}
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
