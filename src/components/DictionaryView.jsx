import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  GitBranch,
  Globe,
  History,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import irregulars from '../data/irregulars.json' with { type: 'json' };
import dictionary from '../data/dictionary.json' with { type: 'json' };
import reverseLexicon from '../data/reverse_lexicon.json' with { type: 'json' };
import { translateText } from '../engine/morphology.js';
import {
  getMongolToliSearchUrl,
  lookupWordMeaning,
  searchOnlineSuggestions,
} from '../services/lookupService.js';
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
  const [onlineState, setOnlineState] = useState({
    loading: false,
    data: null,
    suggestions: [],
  });

  const { allWords, totalCorpusCount } = useMemo(() => {
    const map = new Map();
    for (const item of irregulars) {
      map.set(item.cyrillic.toLowerCase(), { ...item, isIrregular: true });
    }
    for (const item of dictionary.words) {
      const k = item.cyrillic.toLowerCase();
      if (!map.has(k)) {
        map.set(k, { ...item, isIrregular: false });
      }
    }
    const corpusEntries = Object.entries(reverseLexicon);
    return {
      allWords: Array.from(map.values()),
      totalCorpusCount: corpusEntries.length + map.size,
    };
  }, []);

  // Хайлтын талбар дахь үгийг кирилл болгож онлайн толиос автоматаар хайх
  const normalizedCyrQuery = useMemo(() => {
    const raw = query.trim();
    if (!raw) return '';
    if (/[\u1800-\u18AF]/.test(raw)) {
      return translateText(raw, 'trad-to-cyr').outputText.trim().toLowerCase();
    }
    return raw.toLowerCase();
  }, [query]);

  async function runOnlineSearch(targetWord) {
    const clean = String(targetWord || '').trim().toLowerCase();
    if (clean.length < 2) {
      setOnlineState({ loading: false, data: null, suggestions: [] });
      return;
    }
    setOnlineState((prev) => ({ ...prev, loading: true }));
    const [data, suggestions] = await Promise.all([
      lookupWordMeaning(clean, { preferRemote: true }),
      searchOnlineSuggestions(clean),
    ]);
    setOnlineState({ loading: false, data, suggestions });
  }

  useEffect(() => {
    if (normalizedCyrQuery.length < 2) {
      setOnlineState({ loading: false, data: null, suggestions: [] });
      return;
    }
    const timer = setTimeout(() => {
      runOnlineSearch(normalizedCyrQuery);
    }, 320);
    return () => clearTimeout(timer);
  }, [normalizedCyrQuery]);

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    const directMatches = allWords.filter((w) => {
      if (filter === 'irregular' && !w.isIrregular) return false;
      if (filter === 'fleetingN' && !w.hasFleetingN) return false;
      if (!q) return true;
      return (
        w.cyrillic.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        w.traditional.includes(q)
      );
    });

    if (!q || filter !== 'all') {
      return directMatches.slice(0, 60);
    }

    // Хайлтын үед 15,000+ корпусын үгийн сангаас давхар шүүж нэмнэ
    const seen = new Set(directMatches.map((w) => w.cyrillic.toLowerCase()));
    const corpusMatches = [];
    for (const [trad, cyr] of Object.entries(reverseLexicon)) {
      if (seen.has(cyr.toLowerCase())) continue;
      if (cyr.toLowerCase().includes(q) || trad.includes(q)) {
        seen.add(cyr.toLowerCase());
        corpusMatches.push({
          cyrillic: cyr,
          traditional: trad,
          pos: 'Үгийн сан',
          meaning: 'Монгол бичгийн өргөн корпусын үг (дэлгэрэнгүйг онлайн толиос харна уу).',
          isIrregular: false,
        });
        if (directMatches.length + corpusMatches.length >= 36) break;
      }
    }

    return [...directMatches, ...corpusMatches].slice(0, 36);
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
      {/* Толгой ба Онлайн хайлтын хэсэг */}
      <div className="border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)] flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[var(--accent-lapis)]" />
            Монгол хэлний бүрэн тайлбар толь (mongoltoli.mn + {totalCorpusCount.toLocaleString()}+ үгийн сан)
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Дурын үгээ бичиж онлайн тайлбар, үндэсний бичиг, галиг болон mongoltoli.mn эх сурвалжаас шууд шүүж үзнэ үү.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runOnlineSearch(normalizedCyrQuery);
          }}
          className="flex items-center gap-2 w-full sm:w-auto"
        >
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Жишээ нь: хөөрхөн, тэнэг, ᠮᠣᠩᠭᠤᠯ..."
              className="w-full pl-9 pr-3 py-2 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-lapis)]"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 bg-[var(--accent-lapis)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
          >
            Хайх
          </button>
        </form>
      </div>

      {/* Онлайн тайлбар толийн үр дүн */}
      {normalizedCyrQuery.length >= 2 && (
        <div className="border border-[var(--accent-lapis)]/45 bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-hairline)] pb-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--accent-lapis)]">
              <Globe className="w-4 h-4" />
              Онлайн тайлбар толь (mongoltoli.mn · Викитоль)
            </div>
            <a
              href={onlineState.data?.mongoltoliUrl || getMongolToliSearchUrl(normalizedCyrQuery)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-gold)] hover:underline"
            >
              mongoltoli.mn дээр нээх
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {onlineState.loading ? (
            <div className="py-5 flex items-center gap-2.5 text-xs text-[var(--ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-lapis)]" />
              Онлайн толь бичгээс «{normalizedCyrQuery}» үгийн тайлбарыг хайж байна...
            </div>
          ) : onlineState.data ? (
            <div className="flex flex-col md:flex-row items-start justify-between gap-5">
              <div className="space-y-2.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif-mn text-xl font-bold text-[var(--ink-primary)]">
                    {onlineState.data.word}
                  </h3>
                  {onlineState.data.pos && (
                    <span className="text-[11px] px-2 py-0.5 bg-[var(--accent-lapis)]/12 text-[var(--accent-lapis)] border border-[var(--accent-lapis)]/30 font-semibold">
                      {onlineState.data.pos}
                    </span>
                  )}
                  {onlineState.data.pronunciation && (
                    <span className="text-xs text-[var(--ink-muted)]">
                      {onlineState.data.pronunciation}
                    </span>
                  )}
                  {onlineState.data.galig && (
                    <span className="text-xs px-2 py-0.5 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] text-[var(--ink-secondary)]">
                      Галиг: {onlineState.data.galig}
                    </span>
                  )}
                </div>

                <ol className="list-decimal list-inside space-y-1 text-sm text-[var(--ink-secondary)] leading-relaxed">
                  {(onlineState.data.meanings || [onlineState.data.meaning]).map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ol>

                {onlineState.data.synonyms?.length > 0 && (
                  <div className="text-xs text-[var(--ink-muted)] pt-1">
                    <strong className="text-[var(--ink-primary)]">Ойролцоо үг:</strong>{' '}
                    {onlineState.data.synonyms.join(', ')}
                  </div>
                )}

                {onlineState.data.examples?.length > 0 && (
                  <div className="text-xs text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink-primary)]">Холбоо үг / Жишээ:</strong>{' '}
                    {onlineState.data.examples.slice(0, 3).join(' · ')}
                  </div>
                )}

                {onlineState.suggestions?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2">
                    <span className="text-[11px] font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-[var(--accent-gold)]" />
                      Төстэй үгс:
                    </span>
                    {onlineState.suggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setQuery(sug)}
                        className="px-2 py-0.5 text-[11px] bg-[var(--bg-canvas)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] text-[var(--ink-primary)] cursor-pointer"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center gap-2 shrink-0">
                <div className="px-4 py-3 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] min-h-[104px] flex items-center justify-center">
                  <span className={`mongol-vertical text-3xl ${fontClass}`}>
                    {formatMongolForDisplay(onlineState.data.traditional || '', fontStyle)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onSendToTranslator(onlineState.data.word, 'cyr-to-trad')}
                  className="px-3 py-1.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                >
                  Задлан шинжлэх
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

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

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSendToTranslator(word.cyrillic, 'cyr-to-trad')}
                  className="flex-1 py-1.5 bg-[var(--bg-canvas)] hover:bg-[var(--accent-lapis)] text-[var(--accent-lapis)] hover:text-white border border-[var(--line-hairline)] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Задлан шинжлэх
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <a
                  href={getMongolToliSearchUrl(word.cyrillic)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="mongoltoli.mn дээр үзэх"
                  className="px-2.5 py-1.5 bg-[var(--bg-canvas)] hover:border-[var(--accent-gold)] text-[var(--ink-muted)] hover:text-[var(--accent-gold)] border border-[var(--line-hairline)] text-xs flex items-center justify-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
