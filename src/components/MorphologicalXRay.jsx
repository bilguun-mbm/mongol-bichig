import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  ExternalLink,
  GitBranch,
  History,
  Info,
  Search,
  Sparkles,
} from 'lucide-react';
import { lookupWordMeaning } from '../services/lookupService.js';
import { UlziiLoader } from './TraditionalPatternsSVG.jsx';

const SEGMENT_STYLES = {
  root: {
    pill: 'bg-[#1D4E89]/10 text-[#1D4E89] border-[#1D4E89]/30 hover:bg-[#1D4E89]/15',
    dot: 'bg-[#1D4E89]',
    title: 'Язгуур (Үндэс)',
  },
  derivational: {
    pill: 'bg-[#C2831A]/12 text-[#8F5D0B] border-[#C2831A]/35 hover:bg-[#C2831A]/20',
    dot: 'bg-[#C2831A]',
    title: 'Үг бүтээх дагавар',
  },
  inflectional: {
    pill: 'bg-[#B91C1C]/10 text-[#991B1B] border-[#B91C1C]/30 hover:bg-[#B91C1C]/15',
    dot: 'bg-[#B91C1C]',
    title: 'Нөхцөл (Тийн ялгал, олон тоо, үйлийн нөхцөл)',
  },
};

export default function MorphologicalXRay({
  tokens,
  fontStyle,
  selectedHomographs,
  onSelectHomograph,
}) {
  const meaningfulTokens = tokens.filter((t) => !t.isPunctuation && t.segments?.length > 0);
  const [selectedTokenIdx, setSelectedTokenIdx] = useState(0);
  const [activeSegIdx, setActiveSegIdx] = useState(0);
  const [showHistoricalModal, setShowHistoricalModal] = useState(true);
  const [remoteLookup, setRemoteLookup] = useState({ loading: false, data: null });

  const safeIdx = selectedTokenIdx < meaningfulTokens.length ? selectedTokenIdx : 0;
  const activeToken = meaningfulTokens[safeIdx] || null;

  useEffect(() => {
    setActiveSegIdx(0);
    setShowHistoricalModal(true);
    setRemoteLookup({ loading: false, data: null });
  }, [safeIdx, activeToken?.input]);

  if (!activeToken) {
    return (
      <div className="bg-white rounded-2xl border border-[#E5DEC9] p-6 text-center text-sm text-[#57534E]">
        Дээрх талбарт үг эсвэл өгүүлбэр бичвэл үгийн язгуур, дагавар, нөхцөлийн өнгөт задлал энд харагдана.
      </div>
    );
  }

  const activeSegment = activeToken.segments[activeSegIdx] || activeToken.segments[0];
  const fontClass = fontStyle === 'brush' ? 'mongol-font-brush' : 'mongol-font-print';

  async function handleRemoteSearch() {
    const targetWord = activeToken.stem || activeToken.coreWord || activeToken.input;
    setRemoteLookup({ loading: true, data: null });
    const res = await lookupWordMeaning(targetWord, { preferRemote: true });
    setRemoteLookup({ loading: false, data: res });
  }

  return (
    <section className="bg-white rounded-2xl border border-[#E5DEC9] shadow-sm overflow-hidden">
      {/* Тайлбарын толгой хэсэг ба өнгөний таних тэмдэг */}
      <div className="px-5 py-4 bg-[#FBF8F1] border-b border-[#E5DEC9] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#1D4E89]" />
          <h3 className="font-serif-mn font-bold text-base text-[#1C1917]">
            Үгийн бүтцийн задлал ба хэл зүйн тайлбар
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#1D4E89] font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1D4E89]" />
            Язгуур
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#8F5D0B] font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C2831A]" />
            Үг бүтээх дагавар
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#991B1B] font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" />
            Нөхцөл
          </span>
        </div>
      </div>

      {/* Олон үгтэй бол үг сонгох зурвас */}
      {meaningfulTokens.length > 1 && (
        <div className="px-5 py-3 border-b border-[#E5DEC9] bg-[#F8F5EE]/50 flex items-center gap-2 overflow-x-auto scroll-parchment">
          <span className="text-xs font-medium text-[#57534E] shrink-0">Шинжлэх үг:</span>
          {meaningfulTokens.map((tok, idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={`${tok.input}-${idx}`}
                type="button"
                onClick={() => setSelectedTokenIdx(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer shrink-0 border ${
                  isActive
                    ? 'bg-[#1D4E89] text-white border-[#1D4E89]'
                    : 'bg-white text-[#1C1917] border-[#E5DEC9] hover:border-[#1D4E89]/50'
                }`}
              >
                <span>{tok.direction === 'cyr-to-trad' ? tok.coreWord || tok.input : tok.output}</span>
                {tok.irregular ? (
                  <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] ${isActive ? 'bg-white/20 text-white' : 'bg-[#C2831A]/15 text-[#8F5D0B]'}`}>
                    Уламжлалт
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Зүүн багана: Бүтцийн өнгөт задлал + Босоо бичгээр харагдац */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[#57534E]">Сонгосон үг ба эгшгийн зохицол</div>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="text-xl font-bold text-[#1C1917]">
                  {activeToken.direction === 'cyr-to-trad' ? activeToken.coreWord || activeToken.input : activeToken.output}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EFE9DC] text-[#44403C] border border-[#E5DEC9]">
                  {activeToken.harmony === 'эр' ? 'Эр эгшигтэй үг' : 'Эм эгшигтэй үг'}
                </span>
                {activeToken.irregular && (
                  <button
                    type="button"
                    onClick={() => setShowHistoricalModal((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#C2831A]/15 text-[#8F5D0B] border border-[#C2831A]/35 hover:bg-[#C2831A]/25 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    Уламжлалт бичлэг: {activeToken.irregular.transliteration}
                  </button>
                )}
              </div>
            </div>

            {/* Босоо бүтэн хэлбэр */}
            <div className="px-4 py-2 rounded-xl bg-[#FBF8F1] border border-[#E5DEC9] min-h-[84px] flex items-center justify-center">
              <div className={`mongol-vertical text-2xl ${fontClass}`}>
                {activeToken.direction === 'cyr-to-trad' ? activeToken.output : activeToken.coreWord || activeToken.input}
              </div>
            </div>
          </div>

          {/* Өнгөт бүтээврүүд (Interactive Segments) */}
          <div className="p-4 rounded-xl bg-[#F8F5EE] border border-[#E5DEC9]">
            <div className="text-xs font-medium text-[#57534E] mb-2.5">
              Бүтээвэр тус бүр дээр дарж эсвэл хулганаа аваачиж дүрмийн тайлбарыг уншина уу:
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
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${style.pill} ${
                      selected ? 'ring-2 ring-offset-1 ring-[#1D4E89]/40 shadow-sm' : ''
                    }`}
                  >
                    <div>
                      <div className="text-[10px] uppercase tracking-wide opacity-80 font-semibold">
                        {seg.type === 'root' ? 'Язгуур' : seg.type === 'derivational' ? 'Дагавар' : 'Нөхцөл'}
                      </div>
                      <div className="text-base font-bold leading-tight">
                        {seg.type === 'root' ? seg.cyrillic : `-${seg.cyrillic}`}
                      </div>
                      {seg.separated && (
                        <span className="inline-block mt-0.5 text-[10px] font-medium px-1.5 py-0.2 rounded bg-white/70">
                          Салж бичигдэнэ
                        </span>
                      )}
                    </div>
                    <div className={`mongol-vertical text-xl py-1 px-1.5 rounded bg-white/80 ${fontClass}`}>
                      {seg.traditional.replace(/^\u202F/, '')}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Сонгосон бүтээврийн дэлгэрэнгүй тайлбар */}
            {activeSegment && (
              <div className="mt-3 p-3.5 rounded-xl bg-white border border-[#E5DEC9] flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#1D4E89] mt-0.5 shrink-0" />
                <div className="text-xs space-y-1">
                  <div className="font-semibold text-[#1C1917]">
                    {activeSegment.label} ({activeSegment.type === 'root' ? activeSegment.cyrillic : `-${activeSegment.cyrillic}`})
                  </div>
                  <p className="text-[#44403C] leading-relaxed">{activeSegment.explanation}</p>
                </div>
              </div>
            )}
          </div>

          {/* Уламжлалт бичлэгийн авиа зүйн хувьсал (Тэмдэг дээр дарахад эсвэл анхнаас харагдах) */}
          {activeToken.irregular && (
            <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#92400E]">
                  <History className="w-4 h-4" />
                  Уламжлалт бичлэгийн түүхэн хувьсал ({activeToken.irregular.shiftType})
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoricalModal((v) => !v)}
                  className="text-xs font-medium text-[#92400E] underline cursor-pointer"
                >
                  {showHistoricalModal ? 'Хураах' : 'Дэлгэрэнгүй'}
                </button>
              </div>
              <div className="flex items-center gap-3 text-sm text-[#78350F]">
                <span className="font-semibold">{activeToken.irregular.cyrillic}</span>
                <span>→</span>
                <span className="font-semibold italic">«{activeToken.irregular.transliteration}»</span>
                <span className={`mongol-vertical text-xl bg-white px-2 py-1 rounded border border-[#FDE68A] ${fontClass}`}>
                  {activeToken.irregular.traditional}
                </span>
              </div>
              {showHistoricalModal && (
                <p className="text-xs text-[#78350F] leading-relaxed">
                  {activeToken.irregular.shiftExplanation}
                </p>
              )}
            </div>
          )}

          {/* Нууц «н»-ийн онцлог хайрцаг */}
          {activeToken.fleetingN && (
            <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#065F46]">
                <GitBranch className="w-4 h-4" />
                Нууц «н» үндэстэй нэр үг
                <span className="px-2 py-0.5 rounded-full bg-white text-[#047857] border border-[#A7F3D0]">
                  {activeToken.fleetingN.triggered ? 'Нууц «н» тодорсон байна' : 'Нэрлэхэд «н» нуугдсан'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-white/90 rounded-lg p-2.5 border border-[#A7F3D0] flex items-center justify-between">
                  <div>
                    <div className="text-[#065F46]/80">Нэрлэх хэлбэр:</div>
                    <div className="font-bold text-[#065F46]">{activeToken.fleetingN.nominativeCyrillic}</div>
                  </div>
                  <div className={`mongol-vertical text-lg ${fontClass}`}>
                    {activeToken.fleetingN.nominativeTraditional}
                  </div>
                </div>
                <div className="bg-white/90 rounded-lg p-2.5 border border-[#A7F3D0] flex items-center justify-between">
                  <div>
                    <div className="text-[#065F46]/80">Тийн ялгалд («н» тодорно):</div>
                    <div className="font-bold text-[#065F46]">{activeToken.fleetingN.nominativeCyrillic}н-</div>
                  </div>
                  <div className={`mongol-vertical text-lg ${fontClass}`}>
                    {activeToken.fleetingN.obliqueTraditional}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Баруун багана: Толь бичгийн утга + Ижил бичлэгтэй үгс ялгагч */}
        <div className="lg:col-span-5 space-y-4">
          {/* Ижил бичлэгтэй үгсийг ялгах хэсэг */}
          {activeToken.homographs && activeToken.homographs.length > 1 && (
            <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A]">
                <AlertCircle className="w-4 h-4" />
                Ижил бичлэгтэй үгс (Ялган сонгох)
              </div>
              <div className="grid grid-cols-1 gap-2">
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
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isChosen
                          ? 'bg-white border-[#1D4E89] ring-1 ring-[#1D4E89]'
                          : 'bg-white/60 border-[#BFDBFE] hover:bg-white'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[#1C1917]">{variant.cyrillic}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#1D4E89]/10 text-[#1D4E89] font-medium">
                            {variant.pos}
                          </span>
                        </div>
                        <p className="text-xs text-[#44403C]">{variant.meaning}</p>
                        <p className="text-[11px] text-[#57534E]">{variant.note}</p>
                      </div>
                      <div className={`mongol-vertical text-2xl px-2 py-1 bg-[#F8F5EE] rounded-lg border border-[#E5DEC9] shrink-0 ${fontClass}`}>
                        {variant.traditional.replace(/^\u202F/, '')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Утгын тайлбар (Дотоод толь + mongoltoli.mn хайлт) */}
          <div className="p-4 rounded-xl bg-[#FBF8F1] border border-[#E5DEC9] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
                <BookMarked className="w-4 h-4 text-[#B91C1C]" />
                Утгын тайлбар
              </div>
              <button
                type="button"
                onClick={handleRemoteSearch}
                disabled={remoteLookup.loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#E5DEC9] text-[#1D4E89] hover:border-[#1D4E89] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Search className="w-3.5 h-3.5" />
                Монгол толиос хайх
              </button>
            </div>

            {activeToken.definition ? (
              <div className="p-3.5 rounded-xl bg-white border border-[#E5DEC9] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#1C1917]">{activeToken.definition.word}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#EFE9DC] text-[#57534E]">
                    {activeToken.definition.pos}
                  </span>
                </div>
                <p className="text-xs text-[#44403C] leading-relaxed">{activeToken.definition.meaning}</p>
                <div className="text-[11px] text-[#786B59]">Эх сурвалж: Дотоод үндэсний толь</div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-white border border-[#E5DEC9] text-xs text-[#57534E]">
                Энэ үг дотоод тольд шууд бүртгэлгүй тул хэл зүйн дүрмийн хөдөлгүүрээр хөрвүүллээ. «Монгол толиос хайх» товчийг дарж шалгах боломжтой.
              </div>
            )}

            {remoteLookup.loading && (
              <div className="p-3 rounded-xl bg-white border border-[#E5DEC9]">
                <UlziiLoader label="Монгол хэлний их тайлбар толиос хайж байна..." />
              </div>
            )}

            {remoteLookup.data && !remoteLookup.loading && (
              <div className="p-3.5 rounded-xl bg-white border border-[#E5DEC9] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1D4E89]">
                    {remoteLookup.data.source === 'mongoltoli'
                      ? 'Монгол толь (mongoltoli.mn)'
                      : 'Дүрмийн хөдөлгүүрийн тайлбар'}
                  </span>
                  {remoteLookup.data.url && (
                    <a
                      href={remoteLookup.data.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#1D4E89] hover:underline"
                    >
                      Үзэх <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <p className="text-xs text-[#44403C] leading-relaxed">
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
