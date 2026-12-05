import React from 'react';
import { Delete, CornerDownLeft, Space, X } from 'lucide-react';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const VOWEL_KEYS = [
  { char: 'ᠠ', label: 'а' },
  { char: 'ᠡ', label: 'э' },
  { char: 'ᠢ', label: 'и' },
  { char: 'ᠣ', label: 'о' },
  { char: 'ᠤ', label: 'у' },
  { char: 'ᠥ', label: 'ө' },
  { char: 'ᠦ', label: 'ү' },
];

const CONSONANT_KEYS = [
  { char: 'ᠨ', label: 'н' },
  { char: 'ᠩ', label: 'нг' },
  { char: 'ᠪ', label: 'б' },
  { char: 'ᠫ', label: 'п' },
  { char: 'ᠬ', label: 'х' },
  { char: 'ᠭ', label: 'г' },
  { char: 'ᠮ', label: 'м' },
  { char: 'ᠯ', label: 'л' },
  { char: 'ᠰ', label: 'с' },
  { char: 'ᠱ', label: 'ш' },
  { char: 'ᠲ', label: 'т' },
  { char: 'ᠳ', label: 'д' },
  { char: 'ᠴ', label: 'ч' },
  { char: 'ᠵ', label: 'ж' },
  { char: 'ᠶ', label: 'я/й' },
  { char: 'ᠷ', label: 'р' },
  { char: 'ᠸ', label: 'в' },
  { char: 'ᠹ', label: 'ф' },
  { char: 'ᠺ', label: 'к' },
  { char: 'ᠼ', label: 'ц' },
  { char: 'ᠽ', label: 'з' },
];

const NUMBER_PUNCT_KEYS = [
  { char: '᠐', label: '0' },
  { char: '᠑', label: '1' },
  { char: '᠒', label: '2' },
  { char: '᠓', label: '3' },
  { char: '᠔', label: '4' },
  { char: '᠕', label: '5' },
  { char: '᠖', label: '6' },
  { char: '᠗', label: '7' },
  { char: '᠘', label: '8' },
  { char: '᠙', label: '9' },
  { char: '᠂', label: 'таслал' },
  { char: '᠃', label: 'цэг' },
  { char: '᠀', label: 'бирга' },
];

export default function TraditionalKeyboard({
  onInsert,
  onBackspace,
  onNewline,
  onClose,
  fontStyle,
}) {
  const fontClass = getMongolFontClass(fontStyle);

  const renderKeyGroup = (title, keys) => (
    <div className="space-y-1.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
        {title}
      </div>
      <div className="flex flex-wrap gap-1">
        {keys.map((item) => (
          <button
            key={item.char}
            type="button"
            onClick={() => onInsert(item.char)}
            title={`${item.label} (${item.char})`}
            className="min-w-[38px] h-11 px-1.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] hover:bg-[var(--accent-lapis)]/5 flex flex-col items-center justify-center cursor-pointer transition-colors"
          >
            <span className={`mongol-inline text-lg leading-none text-[var(--ink-primary)] ${fontClass}`}>
              {formatMongolForDisplay(item.char, fontStyle)}
            </span>
            <span className="text-[9px] text-[var(--ink-muted)] leading-none mt-1">
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="p-3.5 bg-[var(--bg-canvas)] border-b border-[var(--line-hairline)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--accent-lapis)]">
          Үндэсний бичгийн цахим гар (дарж бичнэ үү)
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Гар хаах"
          title="Гар хаах"
          className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-[var(--line-hairline)] bg-[var(--bg-surface)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {renderKeyGroup('Эгшиг', VOWEL_KEYS)}
      {renderKeyGroup('Гийгүүлэгч', CONSONANT_KEYS)}
      {renderKeyGroup('Тоо ба цэг таслал', NUMBER_PUNCT_KEYS)}

      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--line-hairline)]/70">
        <button
          type="button"
          onClick={() => onInsert('\u202F')}
          title="Нөхцөл салгах нарийн зай (U+202F)"
          className="px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] text-[var(--ink-primary)] cursor-pointer"
        >
          Нөхцөл зай (⎵)
        </button>
        <button
          type="button"
          onClick={() => onInsert('\u180E')}
          title="Орхиц (U+180E)"
          className="px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] text-[var(--ink-primary)] cursor-pointer"
        >
          Орхиц (◌)
        </button>
        <button
          type="button"
          onClick={() => onInsert(' ')}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] text-[var(--ink-primary)] cursor-pointer"
        >
          <Space className="w-3.5 h-3.5" />
          Зай
        </button>
        <button
          type="button"
          onClick={onNewline}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--line-hairline)] hover:border-[var(--accent-lapis)] text-[var(--ink-primary)] cursor-pointer"
        >
          <CornerDownLeft className="w-3.5 h-3.5" />
          Мөр
        </button>
        <button
          type="button"
          onClick={onBackspace}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--accent-seal)]/40 text-[var(--accent-seal)] hover:bg-[var(--accent-seal)]/10 cursor-pointer ml-auto"
        >
          <Delete className="w-3.5 h-3.5" />
          Устгах
        </button>
      </div>
    </div>
  );
}
