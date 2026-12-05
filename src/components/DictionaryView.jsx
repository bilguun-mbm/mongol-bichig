import React, { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, GitBranch, History, Search } from 'lucide-react';
import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const FILTERS = [
  { id: 'all', label: 'Бүх үгс' },
  { id: 'irregular', label: 'Уламжлалт бичлэг' },
  { id: 'fleetingN', label: 'Нууц «н» үндэст' },
  { id: 'homographs', label: 'Ижил бичлэгтэй үгс' },
];

export default function DictionaryView({ fontStyle, onSendToTranslator }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  const allWords = useMemo(() => {
    const map = new Map();
    for (const item of irregulars) {
      map.set(item.cyrillic, { ...item, isIrregular: true });
    }
    for (const item of dictionary.words) {
      if (!map.has(item.cyrillic)) {
        map.set(item.cyrillic, { ...item, isIrregular: false });
      }
    }
    return Array.from(map.values());
  }, []);

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allWords.filter((w) => {
      if (filter === 'irregular' && !w.isIrregular) return false;
      if (filter === 'fleetingN' && !w.hasFleetingN) return false;
      if (!q) return true;
      return (
        w.cyrillic.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        w.traditional.includes(q)
      );
    });
  }, [allWords, filter, query]);

  const filteredHomographs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return dictionary.homographs;
    return dictionary.homographs.filter((hg) =>
      hg.variants.some(
        (v) =>
          v.cyrillic.toLowerCase().includes(q) ||
          v.meaning.toLowerCase().includes(q) ||
          v.traditional.includes(q)
      )
    );
  }, [query]);

  const fontClass = getMongolFontClass(fontStyle);

  return (
    <div className="space-y-6">
      <div className="border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--accent-lapis)]" />
            Дотоод толь бичиг ба уламжлалт үгийн сан
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Нийт {allWords.length} үг болон {dictionary.homographs.length} ижил бичлэгтэй үгийн багц.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Үг эсвэл утгаар хайх..."
            className="w-full pl-9 pr-3 py-2 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-lapis)]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-5 border-b border-[var(--line-hairline)]">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              filter === f.id
                ? 'border-[var(--accent-lapis)] text-[var(--accent-lapis)]'
                : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filter === 'homographs' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 border border-[var(--line-hairline)] bg-[var(--bg-surface)] divide-y md:divide-y-0 md:divide-x divide-[var(--line-hairline)]">
          {filteredHomographs.map((hg, idx) => (
            <div
              key={hg.id}
              className={`p-5 space-y-3 ${idx >= 2 ? 'md:border-t border-[var(--line-hairline)]' : ''}`}
            >
              <div className="text-xs font-bold text-[var(--accent-lapis)]">Ижил бичлэгийн багц</div>
              <div className="space-y-2.5">
                {hg.variants.map((v, i) => (
                  <div
                    key={i}
                    className="p-3 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[var(--ink-primary)]">{v.cyrillic}</span>
                        <span className="text-[11px] px-2 py-0.5 bg-[var(--bg-surface)] text-[var(--ink-muted)] border border-[var(--line-hairline)]">
                          {v.pos}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)]">{v.meaning}</p>
                      <p className="text-[11px] text-[var(--ink-muted)]">{v.note}</p>
                    </div>
                    <div className={`mongol-vertical text-2xl px-2 py-1 bg-[var(--bg-surface)] border border-[var(--line-hairline)] shrink-0 ${fontClass}`}>
                      {formatMongolForDisplay(v.traditional.replace(/^\u202F/, ''), fontStyle)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[var(--line-hairline)] bg-[var(--bg-surface)]">
          {filteredWords.map((word) => (
            <div
              key={word.cyrillic}
              className="p-4 border-r border-b border-[var(--line-hairline)] flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-bold text-base text-[var(--ink-primary)]">{word.cyrillic}</h3>
                    <span className="text-[11px] px-2 py-0.5 bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                      {word.pos}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {word.isIrregular && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 bg-[var(--accent-gold)]/12 text-[var(--accent-gold)] border border-[var(--accent-gold)]/40">
                        <History className="w-3 h-3" />
                        {word.transliteration}
                      </span>
                    )}
                    {word.hasFleetingN && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 bg-[var(--accent-jade)]/12 text-[var(--accent-jade)] border border-[var(--accent-jade)]/40">
                        <GitBranch className="w-3 h-3" />
                        Нууц «н»
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed pt-1">{word.meaning}</p>
                </div>

                <div className="px-2.5 py-2 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] min-h-[76px] flex items-center justify-center shrink-0">
                  <span className={`mongol-vertical text-2xl ${fontClass}`}>
                    {formatMongolForDisplay(word.traditional, fontStyle)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSendToTranslator(word.cyrillic, 'cyr-to-trad')}
                className="w-full py-1.5 bg-[var(--bg-canvas)] hover:bg-[var(--accent-lapis)] text-[var(--accent-lapis)] hover:text-white border border-[var(--line-hairline)] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Задлан шинжлэх
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
