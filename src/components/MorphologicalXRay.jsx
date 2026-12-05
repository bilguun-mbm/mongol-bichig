import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  ExternalLink,
  GitBranch,
  History,
  Info,
  Pin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { lookupWordMeaning } from '../services/lookupService.js';
import { UlziiLoader } from './TraditionalPatternsSVG.jsx';
import { formatMongolForDisplay, getMongolFontClass } from '../utils/fontClass.js';

const SEGMENT_STYLES = {
  root: {
    pill: 'border-[var(--accent-lapis)]/50 bg-[var(--accent-lapis)]/8 text-[var(--accent-lapis)]',
    title: 'Язгуур (Үндэс)',
  },
  derivational: {
    pill: 'border-[var(--accent-gold)]/55 bg-[var(--accent-gold)]/10 text-[var(--accent-gold)]',
    title: 'Үг бүтээх дагавар',
  },
  inflectional: {
    pill: 'border-[var(--accent-seal)]/50 bg-[var(--accent-seal)]/10 text-[var(--accent-seal)]',
    title: 'Нөхцөл (Тийн ялгал, олон тоо, үйлийн нөхцөл)',
  },
};

export default function MorphologicalXRay({
  tokens = [],
  token = null,
  tokenIndex = 0,
  embedded = false,
  isPinned = false,
  onTogglePin,
  onClose,
  fontStyle,
  selectedHomographs = {},
  onSelectHomograph,
}) {
  const meaningfulTokens = token ? [token] : tokens.filter((t) => !t.isPunctuation && t.segments?.length > 0);
  const [selectedTokenIdx, setSelectedTokenIdx] = useState(0);
  const [activeSegIdx, setActiveSegIdx] = useState(0);
  const [showHistoricalModal, setShowHistoricalModal] = useState(!embedded);
  const [remoteLookup, setRemoteLookup] = useState({ loading: false, data: null });

  const safeIdx = token ? tokenIndex : (selectedTokenIdx < meaningfulTokens.length ? selectedTokenIdx : 0);
  const activeToken = token || meaningfulTokens[safeIdx] || null;

  useEffect(() => {
    setActiveSegIdx(0);
    setShowHistoricalModal(!embedded);
    setRemoteLookup({ loading: false, data: null });
  }, [safeIdx, activeToken?.input, embedded]);

  if (!activeToken || !activeToken.segments?.length) {
    if (embedded) return null;
    return (
      <div className="border border-[var(--line-hairline)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--ink-muted)]">
        Дээрх талбарт үг эсвэл өгүүлбэр бичвэл үгийн язгуур, дагавар, нөхцөлийн өнгөт задлал энд харагдана.
      </div>
    );
  }

  const activeSegment = activeToken.segments[activeSegIdx] || activeToken.segments[0];
  const fontClass = getMongolFontClass(fontStyle);

  async function handleRemoteSearch() {
    const targetWord = activeToken.stem || activeToken.coreWord || activeToken.input;
    setRemoteLookup({ loading: true, data: null });
    const res = await lookupWordMeaning(targetWord, { preferRemote: true });
    setRemoteLookup({ loading: false, data: res });
  }

  return (
    <section
      className={
        embedded
          ? 'border-t border-[var(--line-hairline)] bg-[var(--bg-surface)]'
          : 'border border-[var(--line-hairline)] bg-[var(--bg-surface)]'
      }
    >
      {/* Толгой ба өнгөний таних тэмдэг */}
      <div
        className={`${
          embedded ? 'px-4 py-2.5' : 'px-5 py-3.5'
        } border-b border-[var(--line-hairline)] bg-[var(--bg-subtle)]/40 flex flex-wrap items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--accent-lapis)]" />
          <h3 className={`font-serif-mn font-bold text-[var(--ink-primary)] ${embedded ? 'text-xs sm:text-sm' : 'text-base'}`}>
            Үгийн өнгөт задлал ба тайлбар
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1 text-[var(--accent-lapis)]">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-lapis)]" />
            Язгуур
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--accent-gold)]">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-gold)]" />
            Дагавар
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--accent-seal)]">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-seal)]" />
            Нөхцөл
          </span>

          {embedded && onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              title={isPinned ? 'Түгжээг тайлах' : 'Энэ үгийг бэхлэх'}
              className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[11px] cursor-pointer ${
                isPinned
                  ? 'bg-[var(--accent-lapis)] text-white border-transparent'
                  : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--line-hairline)]'
              }`}
            >
              <Pin className="w-3 h-3" />
              {isPinned ? 'Бэхэлсэн' : 'Бэхлэх'}
            </button>
          )}
          {embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Хаах"
              aria-label="Хаах"
              className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--accent-seal)] cursor-pointer"
            >
              <X className="w-3 h-3" />
              Хаах
            </button>
          )}
        </div>
      </div>

      {/* Олон үгтэй бол үг сонгох зурвас (зөвхөн тусдаа горимд) */}
      {!embedded && meaningfulTokens.length > 1 && (
        <div className="px-5 py-2.5 border-b border-[var(--line-hairline)] bg-[var(--bg-canvas)]/60 flex items-center gap-2 overflow-x-auto scroll-parchment">
          <span className="text-xs font-semibold text-[var(--ink-muted)] shrink-0">Шинжлэх үг:</span>
          {meaningfulTokens.map((tok, idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={`${tok.input}-${idx}`}
                type="button"
                onClick={() => setSelectedTokenIdx(idx)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer shrink-0 border-b-2 ${
                  isActive
                    ? 'border-[var(--accent-lapis)] text-[var(--accent-lapis)] font-bold'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span>{tok.direction === 'cyr-to-trad' ? tok.coreWord || tok.input : tok.output}</span>
                {tok.irregular ? (
                  <span className="ml-1 text-[10px] text-[var(--accent-gold)]">•</span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      <div className={embedded ? 'divide-y divide-[var(--line-hairline)]' : 'grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--line-hairline)]'}>
        {/* Үндсэн бүтцийн хэсэг */}
        <div className={embedded ? 'p-4 space-y-3' : 'lg:col-span-7 p-5 space-y-4'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--ink-muted)]">Сонгосон үг ба эгшгийн зохицол</div>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="text-xl font-bold text-[var(--ink-primary)]">
                  {activeToken.direction === 'cyr-to-trad' ? activeToken.coreWord || activeToken.input : activeToken.output}
                </span>
                <span className="px-2.5 py-0.5 text-xs font-medium border border-[var(--line-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]">
                  {activeToken.harmony === 'эр'
                    ? 'Эр эгшигтэй үг'
                    : activeToken.harmony === 'эм'
                    ? 'Эм эгшигтэй үг'
                    : 'Сул үг / Саармаг'}
                </span>
                {activeToken.galig && (
                  <span className="px-2.5 py-0.5 text-xs font-medium border border-[var(--accent-lapis)]/40 bg-[var(--accent-lapis)]/8 text-[var(--accent-lapis)]">
                    Галиг: {activeToken.galig}
                  </span>
                )}
                {activeToken.irregular && (
                  <button
                    type="button"
                    onClick={() => setShowHistoricalModal((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium border border-[var(--accent-gold)]/50 bg-[var(--accent-gold)]/10 text-[var(--accent-gold)] cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    Уламжлалт хувьсал: {activeToken.irregular.transliteration}
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 py-2 border border-[var(--line-hairline)] bg-[var(--bg-canvas)] min-h-[84px] flex items-center justify-center">
              <div className={`mongol-vertical text-2xl ${fontClass}`}>
                {formatMongolForDisplay(
                  activeToken.direction === 'cyr-to-trad' ? activeToken.output : activeToken.coreWord || activeToken.input,
                  fontStyle
                )}
              </div>
            </div>
          </div>

          {/* Өнгөт бүтээврүүд */}
          <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]/60 space-y-3">
            <div className="text-xs font-medium text-[var(--ink-muted)]">
              Бүтээвэр тус бүр дээр дарж дүрмийн тайлбарыг уншина уу:
            </div>
            <div className="flex flex-wrap items-stretch gap-2">
              {activeToken.segments.map((seg, sIdx) => {
                const style = SEGMENT_STYLES[seg.type] || SEGMENT_STYLES.root;
                const selected = sIdx === activeSegIdx;
                return (
                  <button
                    key={`${seg.cyrillic}-${sIdx}`}
                    type="button"
                    onClick={() => setActiveSegIdx(sIdx)}
                    onMouseEnter={() => setActiveSegIdx(sIdx)}
                    className={`flex items-center gap-3 px-3.5 py-2 border text-left transition-all cursor-pointer ${style.pill} ${
                      selected ? 'ring-1 ring-[var(--accent-lapis)]' : ''
                    }`}
                  >
                    <div>
                      <div className="text-[10px] uppercase tracking-wide opacity-80 font-bold">
                        {seg.type === 'root' ? 'Язгуур' : seg.type === 'derivational' ? 'Дагавар' : 'Нөхцөл'}
                      </div>
                      <div className="text-base font-bold leading-tight">
                        {seg.type === 'root' ? seg.cyrillic : `-${seg.cyrillic}`}
                      </div>
                      {seg.separated && (
                        <span className="inline-block mt-0.5 text-[10px] font-medium opacity-80">
                          Салж бичигдэнэ
                        </span>
                      )}
                    </div>
                    <div className={`mongol-vertical text-xl py-1 px-1.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] ${fontClass}`}>
                      {formatMongolForDisplay(seg.traditional.replace(/^\u202F/, ''), fontStyle)}
                    </div>
                  </button>
                );
              })}
            </div>

            {activeSegment && (
              <div className="p-3.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[var(--accent-lapis)] mt-0.5 shrink-0" />
                <div className="text-xs space-y-1">
                  <div className="font-bold text-[var(--ink-primary)]">
                    {activeSegment.label} ({activeSegment.type === 'root' ? activeSegment.cyrillic : `-${activeSegment.cyrillic}`})
                  </div>
                  <p className="text-[var(--ink-secondary)] leading-relaxed">{activeSegment.explanation}</p>
                </div>
              </div>
            )}
          </div>

          {/* Уламжлалт бичлэгийн авиа зүйн хувьсал */}
          {activeToken.irregular && (
            <div className="p-4 border border-[var(--accent-gold)]/45 bg-[var(--accent-gold)]/8 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-gold)]">
                  <History className="w-4 h-4" />
                  Уламжлалт бичлэгийн түүхэн хувьсал ({activeToken.irregular.shiftType})
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoricalModal((v) => !v)}
                  className="text-xs font-medium text-[var(--accent-gold)] underline cursor-pointer"
                >
                  {showHistoricalModal ? 'Хураах' : 'Дэлгэрэнгүй'}
                </button>
              </div>
              <div className="flex items-center gap-3 text-sm text-[var(--ink-primary)]">
                <span className="font-bold">{activeToken.irregular.cyrillic}</span>
                <span>→</span>
                <span className="font-semibold italic">«{activeToken.irregular.transliteration}»</span>
                <span className={`mongol-vertical text-xl bg-[var(--bg-canvas)] px-2 py-1 border border-[var(--line-hairline)] ${fontClass}`}>
                  {formatMongolForDisplay(activeToken.irregular.traditional, fontStyle)}
                </span>
              </div>
              {showHistoricalModal && (
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {activeToken.irregular.shiftExplanation}
                </p>
              )}
            </div>
          )}

          {/* Нууц «н»-ийн онцлог */}
          {activeToken.fleetingN && (
            <div className="p-4 border border-[var(--accent-jade)]/45 bg-[var(--accent-jade)]/8 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-jade)]">
                <GitBranch className="w-4 h-4" />
                Нууц «н» үндэстэй нэр үг
                <span className="px-2 py-0.5 bg-[var(--bg-surface)] border border-[var(--accent-jade)]/40">
                  {activeToken.fleetingN.triggered ? 'Нууц «н» тодорсон байна' : 'Нэрлэхэд «н» нуугдсан'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[var(--bg-surface)] p-2.5 border border-[var(--line-hairline)] flex items-center justify-between">
                  <div>
                    <div className="text-[var(--ink-muted)]">Нэрлэх хэлбэр:</div>
                    <div className="font-bold text-[var(--ink-primary)]">{activeToken.fleetingN.nominativeCyrillic}</div>
                  </div>
                  <div className={`mongol-vertical text-lg ${fontClass}`}>
                    {formatMongolForDisplay(activeToken.fleetingN.nominativeTraditional, fontStyle)}
                  </div>
                </div>
                <div className="bg-[var(--bg-surface)] p-2.5 border border-[var(--line-hairline)] flex items-center justify-between">
                  <div>
                    <div className="text-[var(--ink-muted)]">Тийн ялгалд («н» тодорно):</div>
                    <div className="font-bold text-[var(--ink-primary)]">{activeToken.fleetingN.nominativeCyrillic}н-</div>
                  </div>
                  <div className={`mongol-vertical text-lg ${fontClass}`}>
                    {formatMongolForDisplay(activeToken.fleetingN.obliqueTraditional, fontStyle)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Баруун / доод хэсэг: Ижил бичлэг ба Утгын тайлбар */}
        <div className={embedded ? 'p-4 space-y-3' : 'lg:col-span-5 p-5 space-y-4'}>
          {activeToken.homographs && activeToken.homographs.length > 1 && (
            <div className="p-4 border border-[var(--accent-lapis)]/45 bg-[var(--accent-lapis)]/6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-lapis)]">
                <AlertCircle className="w-4 h-4" />
                Ижил бичлэгтэй үгс (Ялган сонгох)
              </div>
              <div className="space-y-2">
                {activeToken.homographs.map((variant, vIdx) => {
                  const chosenKey = selectedHomographs[safeIdx];
                  const isChosen = chosenKey
                    ? chosenKey === `${variant.cyrillic}:${variant.traditional}`
                    : vIdx === 0;
                  return (
                    <button
                      key={`${variant.cyrillic}-${variant.traditional}-${vIdx}`}
                      type="button"
                      onClick={() => onSelectHomograph(safeIdx, variant)}
                      className={`w-full p-3 border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        isChosen
                          ? 'bg-[var(--bg-surface)] border-[var(--accent-lapis)]'
                          : 'bg-[var(--bg-canvas)]/70 border-[var(--line-hairline)] hover:bg-[var(--bg-surface)]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[var(--ink-primary)]">{variant.cyrillic}</span>
                          <span className="text-[11px] px-2 py-0.5 bg-[var(--bg-subtle)] text-[var(--accent-lapis)] font-medium">
                            {variant.pos}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-secondary)]">{variant.meaning}</p>
                        <p className="text-[11px] text-[var(--ink-muted)]">{variant.note}</p>
                      </div>
                      <div className={`mongol-vertical text-2xl px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--line-hairline)] shrink-0 ${fontClass}`}>
                        {formatMongolForDisplay(variant.traditional.replace(/^\u202F/, ''), fontStyle)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="p-4 border border-[var(--line-hairline)] bg-[var(--bg-canvas)]/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                <BookMarked className="w-4 h-4 text-[var(--accent-seal)]" />
                Утгын тайлбар
              </div>
              <button
                type="button"
                onClick={handleRemoteSearch}
                disabled={remoteLookup.loading}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[var(--bg-surface)] border border-[var(--line-hairline)] text-[var(--accent-lapis)] hover:border-[var(--accent-lapis)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Search className="w-3.5 h-3.5" />
                Монгол толиос хайх
              </button>
            </div>

            {activeToken.definition ? (
              <div className="p-3.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[var(--ink-primary)]">{activeToken.definition.word}</span>
                  <span className="text-[11px] px-2 py-0.5 bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                    {activeToken.definition.pos}
                  </span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{activeToken.definition.meaning}</p>
                <div className="text-[11px] text-[var(--ink-muted)]">Эх сурвалж: Дотоод үндэсний толь</div>
              </div>
            ) : (
              <div className="p-3.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] text-xs text-[var(--ink-muted)]">
                Энэ үг дотоод тольд шууд бүртгэлгүй тул хэл зүйн дүрмийн хөдөлгүүрээр хөрвүүллээ.
              </div>
            )}

            {remoteLookup.loading && (
              <div className="p-3 bg-[var(--bg-surface)] border border-[var(--line-hairline)]">
                <UlziiLoader label="Монгол хэлний их тайлбар толиос хайж байна..." />
              </div>
            )}

            {remoteLookup.data && !remoteLookup.loading && (
              <div className="p-3.5 bg-[var(--bg-surface)] border border-[var(--line-hairline)] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--accent-lapis)]">
                    {remoteLookup.data.source === 'mongoltoli'
                      ? 'Монгол толь (mongoltoli.mn)'
                      : 'Дүрмийн хөдөлгүүрийн тайлбар'}
                  </span>
                  {remoteLookup.data.url && (
                    <a
                      href={remoteLookup.data.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-lapis)] hover:underline"
                    >
                      Үзэх <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {remoteLookup.data.meaning || remoteLookup.data.message}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
