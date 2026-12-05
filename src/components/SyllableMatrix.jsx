import React, { useMemo, useState } from 'react';
import { Search, Volume2 } from 'lucide-react';
import lettersData from '../data/letters.json' with { type: 'json' };
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const VOWEL_COLS = [
  { key: 'а', trad: 'ᠠ', label: 'А (эр)' },
  { key: 'э', trad: 'ᠡ', label: 'Э (эм)' },
  { key: 'и', trad: 'ᠢ', label: 'И (саармаг)' },
  { key: 'о', trad: 'ᠣ', label: 'О (эр)' },
  { key: 'у', trad: 'ᠤ', label: 'У (эр)' },
  { key: 'ө', trad: 'ᠥ', label: 'Ө (эм)' },
  { key: 'ү', trad: 'ᠦ', label: 'Ү (эм)' },
];

export default function SyllableMatrix({ fontStyle }) {
  const consonants = useMemo(
    () => lettersData.letters.filter((l) => l.category === 'consonant' && l.syllables),
    []
  );
  const [query, setQuery] = useState('');
  const [connectedMode, setConnectedMode] = useState(false);
  const [selectedCell, setSelectedCell] = useState({
    consonant: consonants[0],
    vowel: VOWEL_COLS[0],
    trad: consonants[0]?.syllables?.['а'] || 'ᠨᠠ',
  });
  const [speechNotice, setSpeechNotice] = useState('');

  const filteredConsonants = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return consonants;
    return consonants.filter(
      (c) =>
        c.cyrillic.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.traditional.includes(q)
    );
  }, [consonants, query]);

  const fontClass = getMongolFontClass(fontStyle);

  function getSyllableCyrillic(consCyr, vowelKey) {
    const base = consCyr.split('/')[0].split('(')[0].trim().toLowerCase();
    if (base === 'нг') return `анг${vowelKey}`;
    return `${base}${vowelKey}`;
  }

  function playSyllableAudio(consCyr, vowelKey) {
    const textToSpeak = getSyllableCyrillic(consCyr, vowelKey);
    setSpeechNotice('');

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const voices = window.speechSynthesis.getVoices();
        const mnVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('mn'));
        const utter = new SpeechSynthesisUtterance(textToSpeak);
        utter.lang = mnVoice ? mnVoice.lang : 'mn-MN';
        if (mnVoice) utter.voice = mnVoice;
        utter.rate = 0.85;
        window.speechSynthesis.speak(utter);
        if (!mnVoice) {
          setSpeechNotice('Таны хөтөчид монгол хэлний дуу хоолой суугаагүй тул үндсэн дуудлагаар уншиж байна.');
        }
        return;
      } catch {
        // Fallback доорх мэдэгдэл
      }
    }
    setSpeechNotice('Энэ хөтөч дуугаар унших үйлдлийг дэмжихгүй байна.');
  }

  return (
    <div className="space-y-6">
      <div className="border-y border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-mn text-lg font-bold text-[var(--ink-primary)]">
            Үеийн хүснэгт (Гийгүүлэгч × 7 эгшиг)
          </h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Аль ч нүдэн дээр дарж босоо бичгийн дэлгэрэнгүй хэлбэр болон дуудлагыг сонсоно уу.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Гийгүүлэгч хайх..."
              className="pl-9 pr-3 py-2 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent-lapis)]"
            />
          </div>

          <div className="flex items-center border border-[var(--line-hairline)] bg-[var(--bg-canvas)] divide-x divide-[var(--line-hairline)] text-xs">
            <button
              type="button"
              onClick={() => setConnectedMode(false)}
              className={`px-3 py-1.5 font-medium cursor-pointer ${
                !connectedMode ? 'bg-[var(--accent-lapis)] text-white' : 'text-[var(--ink-muted)]'
              }`}
            >
              Дан үе
            </button>
            <button
              type="button"
              onClick={() => setConnectedMode(true)}
              className={`px-3 py-1.5 font-medium cursor-pointer ${
                connectedMode ? 'bg-[var(--accent-lapis)] text-white' : 'text-[var(--ink-muted)]'
              }`}
            >
              Холбосон хэлбэр
            </button>
          </div>
        </div>
      </div>

      {selectedCell && (
        <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <div className="w-20 h-24 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] flex items-center justify-center">
              <div className={`mongol-vertical text-4xl ${fontClass}`}>
                {formatMongolForDisplay(
                  connectedMode ? `\u200D${selectedCell.trad}\u200D` : selectedCell.trad,
                  fontStyle
                )}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-[var(--ink-muted)]">Сонгосон үе</div>
              <div className="text-2xl font-bold text-[var(--ink-primary)]">
                {getSyllableCyrillic(selectedCell.consonant.cyrillic, selectedCell.vowel.key)}
              </div>
              <div className="text-xs text-[var(--ink-secondary)]">
                {selectedCell.consonant.name} + {selectedCell.vowel.label}
              </div>
              {speechNotice && <p className="text-[11px] text-[var(--accent-gold)]">{speechNotice}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={() => playSyllableAudio(selectedCell.consonant.cyrillic, selectedCell.vowel.key)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--accent-lapis)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            Дуудлага сонсох
          </button>
        </div>
      )}

      <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)] overflow-x-auto scroll-parchment">
        <table className="w-full text-center border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-[var(--bg-subtle)]/50 border-b border-[var(--line-hairline)]">
              <th className="py-3 px-4 text-left text-xs font-bold text-[var(--ink-primary)] sticky left-0 bg-[var(--bg-surface)] border-r border-[var(--line-hairline)]">
                Гийгүүлэгч
              </th>
              {VOWEL_COLS.map((v) => (
                <th key={v.key} className="py-3 px-3 text-xs font-bold text-[var(--ink-primary)]">
                  <div className="flex flex-col items-center gap-1">
                    <span className="mongol-inline text-lg text-[var(--accent-lapis)]">{v.trad}</span>
                    <span>{v.label}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--line-hairline)]">
            {filteredConsonants.map((cons) => (
              <tr key={cons.id} className="hover:bg-[var(--bg-canvas)]/40">
                <th className="py-3 px-4 text-left sticky left-0 bg-[var(--bg-surface)] border-r border-[var(--line-hairline)]">
                  <div className="flex items-center gap-2.5">
                    <span className="mongol-inline text-xl text-[var(--accent-seal)]">{cons.traditional}</span>
                    <div>
                      <div className="text-xs font-bold text-[var(--ink-primary)]">{cons.cyrillic}</div>
                      <div className="text-[11px] text-[var(--ink-muted)] font-normal">{cons.name}</div>
                    </div>
                  </div>
                </th>
                {VOWEL_COLS.map((v) => {
                  const sylTrad = cons.syllables[v.key] || `${cons.traditional}${v.trad}`;
                  const isActive =
                    selectedCell?.consonant.id === cons.id && selectedCell?.vowel.key === v.key;
                  const cyrText = getSyllableCyrillic(cons.cyrillic, v.key);
                  return (
                    <td key={v.key} className="p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCell({ consonant: cons, vowel: v, trad: sylTrad });
                          setSpeechNotice('');
                        }}
                        className={`w-full py-2.5 px-2 border transition-colors cursor-pointer flex flex-col items-center justify-center gap-1 ${
                          isActive
                            ? 'bg-[var(--accent-lapis)]/10 border-[var(--accent-lapis)]'
                            : 'bg-[var(--bg-canvas)]/40 border-transparent hover:bg-[var(--bg-canvas)] hover:border-[var(--line-hairline)]'
                        }`}
                      >
                        <span className={`mongol-vertical text-2xl h-12 flex items-center ${fontClass}`}>
                          {formatMongolForDisplay(connectedMode ? `\u200D${sylTrad}\u200D` : sylTrad, fontStyle)}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--ink-muted)]">{cyrText}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
