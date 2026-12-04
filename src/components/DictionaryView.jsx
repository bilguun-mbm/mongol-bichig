import React, { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, GitBranch, History, Search } from 'lucide-react';
import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };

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

  const fontClass = fontStyle === 'brush' ? 'mongol-font-brush' : 'mongol-font-print';

  return (
    <div className="space-y-6">
      {/* Хайлт ба шүүлт */}
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-mn text-lg font-bold text-[#1C1917] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#1D4E89]" />
            Дотоод толь бичиг ба уламжлалт үгийн сан
          </h2>
          <p className="text-xs text-[#57534E]">
            Нийт {allWords.length} үг болон {dictionary.homographs.length} ижил бичлэгтэй үгийн багц (сүлжээгүй үед ч шууд ажиллана).
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#786B59] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Үг эсвэл утгаар хайх..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5DEC9] bg-[#F8F5EE] text-xs focus:outline-none focus:border-[#1D4E89]"
          />
        </div>
      </div>

      {/* Ангиллын товчнууд */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              filter === f.id
                ? 'bg-[#1D4E89] text-white border-[#1D4E89]'
                : 'bg-white text-[#44403C] border-[#E5DEC9] hover:border-[#1D4E89]/40'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Ижил бичлэгтэй үгс харагдах үед */}
      {filter === 'homographs' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredHomographs.map((hg) => (
            <div
              key={hg.id}
              className="bg-white rounded-2xl border border-[#E5DEC9] p-5 shadow-sm space-y-3"
            >
              <div className="text-xs font-bold text-[#1D4E89]">
                Ижил бичлэгийн багц
              </div>
              <div className="space-y-2.5">
                {hg.variants.map((v, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-[#F8F5EE] border border-[#E5DEC9] flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#1C1917]">{v.cyrillic}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-white text-[#57534E] border border-[#E5DEC9]">
                          {v.pos}
                        </span>
                      </div>
                      <p className="text-xs text-[#44403C]">{v.meaning}</p>
                      <p className="text-[11px] text-[#786B59]">{v.note}</p>
                    </div>
                    <div className={`mongol-vertical text-2xl px-2 py-1 bg-white rounded-lg border border-[#E5DEC9] shrink-0 ${fontClass}`}>
                      {v.traditional.replace(/^\u202F/, '')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredWords.map((word) => (
            <div
              key={word.cyrillic}
              className="bg-white rounded-2xl border border-[#E5DEC9] p-4 shadow-sm flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-bold text-base text-[#1C1917]">{word.cyrillic}</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#EFE9DC] text-[#57534E]">
                      {word.pos}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {word.isIrregular && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                        <History className="w-3 h-3" />
                        {word.transliteration}
                      </span>
                    )}
                    {word.hasFleetingN && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
                        <GitBranch className="w-3 h-3" />
                        Нууц «н»
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#44403C] leading-relaxed pt-1">{word.meaning}</p>
                </div>

                <div className="px-2.5 py-2 rounded-xl bg-[#FBF8F1] border border-[#E5DEC9] min-h-[76px] flex items-center justify-center shrink-0">
                  <span className={`mongol-vertical text-2xl ${fontClass}`}>
                    {word.traditional}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSendToTranslator(word.cyrillic, 'cyr-to-trad')}
                className="w-full py-2 rounded-xl bg-[#F8F5EE] hover:bg-[#1D4E89] text-[#1D4E89] hover:text-white border border-[#E5DEC9] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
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
