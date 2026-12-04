import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, RotateCcw, XCircle } from 'lucide-react';
import quizData from '../data/quiz.json' with { type: 'json' };

const CATEGORIES = [
  { id: 'all', label: 'Бүгд' },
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
  const fontClass = fontStyle === 'brush' ? 'mongol-font-brush' : 'mongol-font-print';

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
      {/* Ангилал ба Онооны самбар */}
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => resetQuiz(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                category === cat.id
                  ? 'bg-[#1D4E89] text-white border-[#1D4E89]'
                  : 'bg-[#F8F5EE] text-[#44403C] border-[#E5DEC9] hover:bg-white'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs font-semibold">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
            <Award className="w-4 h-4" />
            Оноо: {score} / {questions.length}
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
            <Flame className="w-4 h-4" />
            Дараалал: {streak}
          </div>
        </div>
      </div>

      {/* Явцын зураас */}
      <div className="w-full h-2 bg-[#E5DEC9] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#1D4E89] transition-all duration-300"
          style={{
            width: `${questions.length > 0 ? Math.round(((finished ? questions.length : currentIdx + 1) / questions.length) * 100) : 0}%`,
          }}
        />
      </div>

      {finished ? (
        <div className="bg-white rounded-2xl border border-[#E5DEC9] p-8 text-center shadow-sm space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#047857]">
            <Award className="w-8 h-8" />
          </div>
          <h3 className="font-serif-mn text-2xl font-bold text-[#1C1917]">
            Дасгал амжилттай дууслаа!
          </h3>
          <p className="text-sm text-[#57534E]">
            Нийт {answeredCount} асуултаас <strong>{score}</strong> зөв хариуллаа (
            {questions.length > 0 ? Math.round((score / questions.length) * 100) : 0}%).
          </p>
          <button
            type="button"
            onClick={() => resetQuiz(category)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4E89] text-white text-sm font-semibold hover:bg-[#163C6B] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Дахин эхлэх
          </button>
        </div>
      ) : currentQ ? (
        <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between gap-2 text-xs text-[#786B59]">
            <span>
              Асуулт {currentIdx + 1} / {questions.length}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F8F5EE] border border-[#E5DEC9] font-medium">
              {CATEGORIES.find((c) => c.id === currentQ.category)?.label}
            </span>
          </div>

          <div className="space-y-2">
            <h3 className="font-serif-mn text-lg sm:text-xl font-bold text-[#1C1917] leading-snug">
              {currentQ.prompt}
            </h3>
            <div className="inline-block px-3 py-1 rounded-lg bg-[#FBF8F1] border border-[#E5DEC9] text-xs text-[#57534E]">
              Зорилтот үг: <strong className="text-[#1C1917]">{currentQ.cyrillicTarget}</strong>
            </div>
          </div>

          {/* Сонголтууд — босоо бичгээр */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {currentQ.options.map((opt, idx) => {
              const answered = selectedOptionIdx !== null;
              const isSelected = selectedOptionIdx === idx;
              let cardStyle = 'bg-[#F8F5EE] border-[#E5DEC9] hover:bg-white hover:border-[#1D4E89]/60';
              if (answered) {
                if (opt.isCorrect) {
                  cardStyle = 'bg-[#ECFDF5] border-[#047857] ring-2 ring-[#047857]/25';
                } else if (isSelected) {
                  cardStyle = 'bg-[#FEF2F2] border-[#B91C1C] ring-2 ring-[#B91C1C]/20';
                } else {
                  cardStyle = 'bg-[#F8F5EE]/50 border-[#E5DEC9] opacity-70';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleAnswer(idx)}
                  className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center gap-3 min-h-[160px] ${cardStyle}`}
                >
                  <div className={`mongol-vertical text-3xl py-2 ${fontClass}`}>{opt.text}</div>
                  {answered && (
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {opt.isCorrect ? (
                        <span className="text-[#047857] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" /> Зөв
                        </span>
                      ) : (
                        <span className="text-[#B91C1C] inline-flex items-center gap-1">
                          <XCircle className="w-4 h-4" /> {opt.note}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Хариуны тайлбар ба Дараагийн товч */}
          {selectedOptionIdx !== null && (
            <div className="p-4 rounded-xl bg-[#FBF8F1] border border-[#E5DEC9] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-xs">
                <div className="font-bold text-[#1C1917]">Дүрмийн тайлбар:</div>
                <p className="text-[#44403C] leading-relaxed">{currentQ.explanation}</p>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 rounded-xl bg-[#1D4E89] text-white text-xs font-semibold hover:bg-[#163C6B] shrink-0 cursor-pointer"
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
