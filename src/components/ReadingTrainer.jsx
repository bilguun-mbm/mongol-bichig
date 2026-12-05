import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
} from 'lucide-react';
import passagesData from '../data/reading_passages.json' with { type: 'json' };
import WaterFlowTabs from './WaterFlowTabs.jsx';
import ElasticWaterSurface from './ElasticWaterSurface.jsx';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const DURATION_TABS = [
  { id: '30', label: '30 секунд' },
  { id: '60', label: '1 минут' },
];

const LEVEL_TABS = [
  { id: 'Бүгд', label: 'Бүгд' },
  { id: 'Анхан', label: 'Анхан' },
  { id: 'Дунд', label: 'Дунд' },
  { id: 'Ахисан', label: 'Ахисан' },
];

function shuffleIds(list) {
  const arr = list.map((p) => p.id);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function ReadingTrainer({ fontStyle }) {
  const [durationSec, setDurationSec] = useState(30);
  const [levelFilter, setLevelFilter] = useState('Бүгд');
  const [deck, setDeck] = useState(() => shuffleIds(passagesData));
  const [deckPos, setDeckPos] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused' | 'finished'
  const [showCyrillic, setShowCyrillic] = useState(false);
  const [elapsedUsed, setElapsedUsed] = useState(0);

  const [completedIds, setCompletedIds] = useState(() => {
    try {
      const saved = localStorage.getItem('mongol-bichig-read-passages');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [bestWpm, setBestWpm] = useState(() => {
    try {
      return Number(localStorage.getItem('mongol-bichig-best-wpm') || 0);
    } catch {
      return 0;
    }
  });

  const filteredPassages = useMemo(() => {
    if (levelFilter === 'Бүгд') return passagesData;
    return passagesData.filter((p) => p.level === levelFilter);
  }, [levelFilter]);

  useEffect(() => {
    setDeck(shuffleIds(filteredPassages));
    setDeckPos(0);
    setStatus('idle');
    setTimeLeft(durationSec);
    setShowCyrillic(false);
  }, [filteredPassages, durationSec]);

  const currentPassage = useMemo(() => {
    const id = deck[deckPos % Math.max(1, deck.length)];
    return filteredPassages.find((p) => p.id === id) || filteredPassages[0];
  }, [deck, deckPos, filteredPassages]);

  useEffect(() => {
    if (status !== 'running') return undefined;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setStatus('finished');
          setElapsedUsed(durationSec);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [status, durationSec]);

  const fontClass = getMongolFontClass(fontStyle);

  function handleDurationChange(id) {
    const sec = Number(id);
    setDurationSec(sec);
    setTimeLeft(sec);
    setStatus('idle');
  }

  function handleStartOrResume() {
    if (status === 'finished') {
      setTimeLeft(durationSec);
    }
    setStatus('running');
  }

  function handleCompleteEarly() {
    const used = Math.max(1, durationSec - timeLeft);
    setElapsedUsed(used);
    setStatus('finished');
    if (currentPassage) {
      const wpm = Math.round((currentPassage.wordCount / used) * 60);
      if (wpm > bestWpm) {
        setBestWpm(wpm);
        try {
          localStorage.setItem('mongol-bichig-best-wpm', String(wpm));
        } catch {
          // Алгасна
        }
      }
      if (!completedIds.includes(currentPassage.id)) {
        const next = [...completedIds, currentPassage.id];
        setCompletedIds(next);
        try {
          localStorage.setItem('mongol-bichig-read-passages', JSON.stringify(next));
        } catch {
          // Алгасна
        }
      }
    }
  }

  function handleNextPassage() {
    if (deckPos + 1 >= deck.length) {
      setDeck(shuffleIds(filteredPassages));
      setDeckPos(0);
    } else {
      setDeckPos((p) => p + 1);
    }
    setStatus('idle');
    setTimeLeft(durationSec);
    setShowCyrillic(false);
    setElapsedUsed(0);
  }

  const currentWpm =
    status === 'finished' && currentPassage && elapsedUsed > 0
      ? Math.round((currentPassage.wordCount / elapsedUsed) * 60)
      : 0;

  return (
    <div className="space-y-6">
      {/* Удирдлага ба Хугацааны сонголт */}
      <ElasticWaterSurface className="mongol-corner-frame border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-lapis)]">
              <Timer className="w-4 h-4" />
              Хурдан уншлагын дадлага ({passagesData.length} ялгаатай эх)
            </div>
            <h2 className="font-serif-mn text-xl font-bold text-[var(--ink-primary)]">
              30 секунд ба 1 минутын босоо бичгийн уншлага
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            <span className="px-3 py-1 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--accent-jade)]">
              Уншсан: {completedIds.length} / {passagesData.length}
            </span>
            <span className="px-3 py-1 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--accent-gold)] inline-flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              Шилдэг хурд: {bestWpm} үг/мин
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line-hairline)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold text-[var(--ink-muted)]">Хугацаа:</span>
            <div className="border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
              <WaterFlowTabs
                items={DURATION_TABS}
                activeId={String(durationSec)}
                onSelect={handleDurationChange}
                size="sm"
                ariaLabel="Унших хугацаа"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold text-[var(--ink-muted)]">Түвшин:</span>
            <div className="border border-[var(--line-hairline)] bg-[var(--bg-canvas)]">
              <WaterFlowTabs
                items={LEVEL_TABS}
                activeId={levelFilter}
                onSelect={setLevelFilter}
                size="sm"
                ariaLabel="Уншлагын түвшин"
              />
            </div>
          </div>
        </div>
      </ElasticWaterSurface>

      {/* Цаг хэмжигч ба Эхийн самбар */}
      {currentPassage && (
        <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)]">
          {/* Дээд мөр: Гарчиг + Тоолуур + Товчнууд */}
          <div className="px-5 py-3.5 border-b border-[var(--line-hairline)] bg-[var(--bg-subtle)]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-[var(--accent-gold)]" />
              <span className="font-serif-mn font-bold text-base text-[var(--ink-primary)]">
                {currentPassage.title}
              </span>
              <span className="text-[11px] px-2 py-0.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
                {currentPassage.level} · {currentPassage.topic} · {currentPassage.wordCount} үг
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className={`px-3.5 py-1.5 border font-mono text-sm font-bold ${
                  timeLeft <= 7 && status === 'running'
                    ? 'border-[var(--accent-seal)] text-[var(--accent-seal)] bg-[var(--accent-seal)]/10'
                    : 'border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]'
                }`}
              >
                00:{String(timeLeft).padStart(2, '0')}
              </div>

              {status === 'idle' || status === 'paused' ? (
                <button
                  type="button"
                  onClick={handleStartOrResume}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
                >
                  <Play className="w-3.5 h-3.5" />
                  {status === 'paused' ? 'Үргэлжлүүлэх' : 'Эхлэх'}
                </button>
              ) : status === 'running' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setStatus('paused')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs font-semibold cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Түр зогсоох
                  </button>
                  <button
                    type="button"
                    onClick={handleCompleteEarly}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--accent-jade)] text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Уншиж дууслаа
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTimeLeft(durationSec);
                    setStatus('idle');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Дахин унших
                </button>
              )}

              <button
                type="button"
                onClick={handleNextPassage}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[var(--accent-gold)]/55 bg-[var(--bg-canvas)] text-[var(--accent-gold)] text-xs font-semibold cursor-pointer hover:bg-[var(--accent-gold)]/10"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Өөр эх ({(deckPos % filteredPassages.length) + 1}/{filteredPassages.length})
              </button>
            </div>
          </div>

          {/* Явцын шугам */}
          <div className="w-full h-1 bg-[var(--line-hairline)]">
            <div
              className="h-full bg-[var(--accent-lapis)] transition-all duration-500"
              style={{ width: `${Math.round((timeLeft / durationSec) * 100)}%` }}
            />
          </div>

          {/* Босоо бичгийн унших талбар */}
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div
              className={`lg:col-span-8 p-6 border border-[var(--line-hairline)] min-h-[290px] max-h-[380px] overflow-x-auto overflow-y-hidden scroll-parchment ${
                fontStyle === 'brush' || fontStyle === 'dashtseden'
                  ? 'calligraphy-paper'
                  : 'bg-[var(--bg-canvas)]/60'
              }`}
            >
              <div className={`mongol-vertical text-3xl h-full min-h-[240px] max-h-[330px] ${fontClass}`}>
                {formatMongolForDisplay(currentPassage.traditional, fontStyle)}
              </div>
            </div>

            {/* Тулгалт ба үр дүн */}
            <div className="lg:col-span-4 flex flex-col justify-between gap-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] p-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--ink-primary)]">Уншлагын тулгалт</span>
                  <button
                    type="button"
                    onClick={() => setShowCyrillic((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-lapis)] cursor-pointer"
                  >
                    {showCyrillic ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showCyrillic ? 'Нуух' : 'Кирилл эх харах'}
                  </button>
                </div>

                {showCyrillic || status === 'finished' ? (
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed border-t border-[var(--line-hairline)] pt-3">
                    {currentPassage.cyrillic}
                  </p>
                ) : (
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed border-t border-[var(--line-hairline)] pt-3">
                    Эхлээд босоо бичгээр уншаад, шалгахдаа «Кирилл эх харах» товчийг дарна уу.
                  </p>
                )}
              </div>

              {status === 'finished' && (
                <div className="p-4 border border-[var(--accent-jade)]/45 bg-[var(--accent-jade)]/10 space-y-1">
                  <div className="text-xs font-bold text-[var(--accent-jade)]">
                    Дууслаа!
                  </div>
                  <div className="text-sm font-bold text-[var(--ink-primary)]">
                    Хурд: {currentWpm} үг/мин ({elapsedUsed} сек)
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
