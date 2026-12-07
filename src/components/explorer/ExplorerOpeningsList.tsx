import { memo, useCallback, useEffect, useRef } from 'react';
import { ChevronRight, Cpu, Zap } from 'lucide-react';
import { MiniBoard } from '../chess/MiniBoard';
import { SideIcon } from '../chess/SideIcon';
import { getOpeningDifficulty, getOpeningDifficultyMeta } from '../../data/openingDifficulty';
import { prefetchFamilyTree } from '../../data/openingsLoader';
import { localizeOpeningName } from '../../i18n/openingNames';
import { formatCountWord } from '../../i18n/translations';
import { formatPlySan } from '../../utils/treeHelpers';
import type { Lang, OpeningFamilySummary, Side } from '../../types/chess';

export interface NextMoveChip {
  id: string;
  uci: string;
  san: string;
  ply: number;
  fen: string;
  meta: unknown;
}

export interface EngineContinuationBrief {
  uci: string;
  san: string;
  evalText?: string;
  thinking: boolean;
}

interface ExplorerOpeningsListProps {
  families: OpeningFamilySummary[];
  nextMoveChips: NextMoveChip[];
  hasPlayedMoves: boolean;
  isOffBook: boolean;
  engineContinuation: EngineContinuationBrief | null;
  lang: Lang;
  onPreviewFen: (fen: string | null) => void;
  onHoverArrow: (arrow: { from: string; to: string; color: string } | null) => void;
  onPlayNextMove: (chip: NextMoveChip) => void;
  onSelectOpening: (family: OpeningFamilySummary) => void;
  onPlayEngineMove: (uci: string) => void;
}

const BLUE_HOVER_ARROW = 'rgba(74, 163, 255, 0.90)';
const GREEN_ENGINE_ARROW = 'rgba(129, 182, 76, 0.92)';

export const ExplorerOpeningsList = memo(function ExplorerOpeningsList({
  families,
  nextMoveChips,
  hasPlayedMoves,
  isOffBook,
  engineContinuation,
  lang,
  onPreviewFen,
  onHoverArrow,
  onPlayNextMove,
  onSelectOpening,
  onPlayEngineMove,
}: ExplorerOpeningsListProps) {
  const isScrollingRef = useRef(false);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    if (!isScrollingRef.current) {
      isScrollingRef.current = true;
      onPreviewFen(null);
    }
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      isScrollingRef.current = false;
    }, 220);
  }, [onPreviewFen]);

  const headerTitle = hasPlayedMoves
    ? lang === 'ru'
      ? 'Подходящие дебюты'
      : lang === 'uk'
        ? 'Відповідні дебюти'
        : 'Matching openings'
    : lang === 'ru'
      ? 'Выбери дебют или сделай ход'
      : lang === 'uk'
        ? 'Обери дебют або зроби хід'
        : 'Pick an opening or play a move';

  return (
    <div
      className="flex h-full flex-col gap-3 overflow-y-auto overscroll-contain pr-0.5"
      onScroll={handleScroll}
    >
      {/* Quick Next-Move Chips directly above the openings list */}
      {!isOffBook && nextMoveChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-0.5">
          {nextMoveChips.slice(0, 6).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onMouseEnter={() => {
                if (chip.uci.length >= 4) {
                  onHoverArrow({
                    from: chip.uci.slice(0, 2),
                    to: chip.uci.slice(2, 4),
                    color: BLUE_HOVER_ARROW,
                  });
                }
              }}
              onMouseLeave={() => onHoverArrow(null)}
              onClick={() => {
                onHoverArrow(null);
                onPreviewFen(null);
                onPlayNextMove(chip);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#2a303e] px-2.5 py-1.5 font-mono text-xs font-extrabold text-[#eef2f8] transition hover:border-[#26c2a3]/65 hover:bg-[#333c4e] hover:text-white"
            >
              {formatPlySan(chip.ply, chip.san)}
            </button>
          ))}
        </div>
      )}

      {/* Off-Book Engine Continuation when user deviated from move 1 */}
      {isOffBook && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 px-1 text-[11.5px] font-extrabold uppercase tracking-wide text-[#7c879b]">
            <Cpu className="h-3.5 w-3.5 text-[#81b64c]" />
            <span>
              {lang === 'ru'
                ? 'Продолжить с движком'
                : lang === 'uk'
                  ? 'Продовжити з рушієм'
                  : 'Continue with engine'}
            </span>
          </div>

          {engineContinuation && !engineContinuation.thinking && engineContinuation.uci.length >= 4 ? (
            <button
              type="button"
              onMouseEnter={() =>
                onHoverArrow({
                  from: engineContinuation.uci.slice(0, 2),
                  to: engineContinuation.uci.slice(2, 4),
                  color: GREEN_ENGINE_ARROW,
                })
              }
              onMouseLeave={() => onHoverArrow(null)}
              onClick={() => {
                onHoverArrow(null);
                onPlayEngineMove(engineContinuation.uci);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#81b64c]/30 bg-[#222c26] px-3 py-2.5 text-left transition hover:border-[#81b64c]/65 hover:bg-[#28362d]"
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[14px] font-black text-[#b8ec81]">
                  {engineContinuation.san}
                </span>
                <span className="text-[12.5px] font-bold text-[#c4d5c6]">
                  {lang === 'ru'
                    ? 'Лучший ход по Stockfish'
                    : lang === 'uk'
                      ? 'Найкращий хід за Stockfish'
                      : 'Top Stockfish move'}
                </span>
              </div>
              {engineContinuation.evalText && (
                <span className="rounded-md bg-[#181c24] px-2 py-0.5 font-mono text-[11.5px] font-black text-[#dce4f0]">
                  {engineContinuation.evalText}
                </span>
              )}
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-white/6 bg-[#1f242f] px-3 py-2.5 text-[12.5px] font-bold text-[#8a96ab]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#81b64c]" />
              <span>
                {lang === 'ru'
                  ? 'Движок считает лучший ответ…'
                  : lang === 'uk'
                    ? 'Рушій рахує найкращу відповідь…'
                    : 'Engine analyzing…'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Openings List Header */}
      {!isOffBook && (
        <>
          <div className="flex items-center justify-between px-1">
            <span className="text-[13px] font-extrabold text-[#dce4f0]">{headerTitle}</span>
            <span className="rounded-lg bg-[#1b1f27] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#98a4b8]">
              {families.length}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {families.map((fam) => {
              const level = getOpeningDifficulty(fam);
              const diffMeta = getOpeningDifficultyMeta(level, lang);
              const side: Side = fam.side;

              return (
                <button
                  key={fam.id}
                  type="button"
                  onMouseEnter={() => {
                    prefetchFamilyTree(fam.id);
                    if (!isScrollingRef.current) onPreviewFen(fam.rootFen);
                  }}
                  onMouseLeave={() => {
                    if (!isScrollingRef.current) onPreviewFen(null);
                  }}
                  onClick={() => {
                    onPreviewFen(null);
                    onSelectOpening(fam);
                  }}
                  style={{
                    borderColor: diffMeta.cardBorder,
                    backgroundImage: diffMeta.cardWash,
                  }}
                  className="card-tactile group flex w-full shrink-0 items-center gap-3 rounded-2xl border-2 bg-[#2a303d] p-2.5 text-left transition hover:bg-[#323948]"
                >
                  <MiniBoard fen={fam.rootFen} orientation={side} size={60} />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[14.5px] font-black text-white">
                        {localizeOpeningName(fam.id, fam.name, lang)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-0.5"
                        title={`${level}/5 · ${diffMeta.label}`}
                        aria-label={`${level} / 5`}
                      >
                        {([1, 2, 3, 4, 5] as const).map((b) => (
                          <Zap
                            key={b}
                            className="h-3 w-3"
                            strokeWidth={2.4}
                            style={{
                              color: b <= level ? diffMeta.hex : '#485368',
                              fill: b <= level ? diffMeta.hex : 'transparent',
                            }}
                          />
                        ))}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-md bg-[#1b1f27] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#c8d2e3]">
                        {fam.rootPgn}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#98a4b8]">
                        <SideIcon side={side} size="sm" className="!h-3.5 !w-3.5" />
                        <span>{formatCountWord(lang, fam.variationCount, 'variations')}</span>
                      </span>
                    </div>
                  </div>

                  <span
                    style={{
                      backgroundColor: diffMeta.softBg,
                      color: diffMeta.textColor,
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition group-hover:brightness-125"
                  >
                    <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.8} />
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
});
