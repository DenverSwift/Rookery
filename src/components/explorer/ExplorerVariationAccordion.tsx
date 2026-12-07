import { memo, useCallback, useEffect, useRef } from 'react';
import { ChevronRight, Cpu } from 'lucide-react';
import { MiniBoard } from '../chess/MiniBoard';
import { MoveTreeRenderer } from './MoveTreeRenderer';
import { localizeVariationName } from '../../i18n/openingNames';
import { formatCountWord } from '../../i18n/translations';
import type { OpeningDifficultyMeta } from '../../data/openingDifficulty';
import type { EngineContinuationBrief } from './ExplorerOpeningsList';
import type { Lang, MoveTreeNode, OpeningVariation, Side } from '../../types/chess';

interface ExplorerVariationAccordionProps {
  variations: OpeningVariation[];
  workingTrees: Record<string, MoveTreeNode[]>;
  totalLineCount: number;
  expandedVarIds: Set<string>;
  activeVarId: string | null;
  activeNodeId: string | null;
  activePathIds: Set<string>;
  isLeafOrOffBook: boolean;
  engineContinuation: EngineContinuationBrief | null;
  accentMeta?: OpeningDifficultyMeta | null;
  orientation: Side;
  lang: Lang;
  pickVariationLabel: string;
  onPreviewFen: (fen: string | null) => void;
  onToggleVariation: (variation: OpeningVariation) => void;
  onSelectTreeNode: (variationId: string, node: MoveTreeNode) => void;
  onHoverTreeNode: (node: MoveTreeNode | null) => void;
  onDeleteTempNode: (variationId: string, nodeId: string) => void;
  onHoverArrow: (arrow: { from: string; to: string; color: string } | null) => void;
  onPlayEngineMove: (uci: string) => void;
}

const GREEN_ENGINE_ARROW = 'rgba(129, 182, 76, 0.92)';

export const ExplorerVariationAccordion = memo(function ExplorerVariationAccordion({
  variations,
  workingTrees,
  totalLineCount,
  expandedVarIds,
  activeVarId,
  activeNodeId,
  activePathIds,
  isLeafOrOffBook,
  engineContinuation,
  accentMeta,
  orientation,
  lang,
  pickVariationLabel,
  onPreviewFen,
  onToggleVariation,
  onSelectTreeNode,
  onHoverTreeNode,
  onDeleteTempNode,
  onHoverArrow,
  onPlayEngineMove,
}: ExplorerVariationAccordionProps) {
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

  return (
    <div
      className="flex h-full flex-col gap-2.5 overflow-y-auto overscroll-contain pr-0.5"
      onScroll={handleScroll}
    >
      <div className="flex items-center justify-between px-1">
        <span className="text-[13px] font-extrabold text-[#dce4f0]">{pickVariationLabel}</span>
        <span className="rounded-lg bg-[#1b1f27] px-2 py-0.5 text-[11px] font-extrabold text-[#98a4b8]">
          {formatCountWord(lang, variations.length, 'variations')}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {variations.map((v) => {
          const isOpen = expandedVarIds.has(v.id);
          const isCurrentVar = activeVarId === v.id;
          const roots = workingTrees[v.id] ?? v.tree;

          const accentHex = accentMeta?.hex ?? '#26c2a3';
          const accentText = accentMeta?.textColor ?? '#6ee7d0';
          const accentSoftBg = accentMeta?.softBg ?? 'rgba(38, 194, 163, 0.16)';
          const accentBtnBg = accentMeta?.btnBg ?? '#26c2a3';
          const accentBtnText = accentMeta?.btnTextColor ?? '#ffffff';

          return (
            <div
              key={v.id}
              style={
                isOpen && isCurrentVar
                  ? { borderColor: accentHex }
                  : undefined
              }
              className={`shrink-0 overflow-hidden rounded-2xl border-2 transition-colors ${
                isOpen && isCurrentVar
                  ? 'bg-[#2a313f]'
                  : isOpen
                    ? 'border-[#3d4658] bg-[#2a303d]'
                    : 'border-transparent bg-[#2a303d] hover:bg-[#313847]'
              }`}
            >
              {/* Variation Card Header (same crisp visual clarity as Branch Picker cards!) */}
              <button
                type="button"
                onMouseEnter={() => {
                  if (!isOpen && !isScrollingRef.current) onPreviewFen(v.fen);
                }}
                onMouseLeave={() => {
                  if (!isScrollingRef.current) onPreviewFen(null);
                }}
                onClick={() => {
                  onPreviewFen(null);
                  onToggleVariation(v);
                }}
                className="group flex w-full items-center gap-3 p-2.5 text-left"
              >
                <MiniBoard fen={v.fen} orientation={orientation} size={64} />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[15px] font-black text-white">
                      {localizeVariationName(v.name, lang)}
                    </span>
                    <span
                      style={{ backgroundColor: accentSoftBg, color: accentText }}
                      className="rounded-md px-1.5 py-0.5 font-mono text-[11.5px] font-extrabold"
                    >
                      {v.trigger}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#181c24]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(10, Math.round((v.lineCount / Math.max(1, totalLineCount)) * 100)))}%`,
                          backgroundColor: accentHex,
                          opacity: 0.85,
                        }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] font-extrabold text-[#98a4b8]">
                      {formatCountWord(lang, v.lineCount, 'lines')}
                    </span>
                  </div>
                </div>

                <span
                  style={
                    isOpen
                      ? { backgroundColor: accentBtnBg, color: accentBtnText }
                      : { backgroundColor: accentSoftBg, color: accentText }
                  }
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition group-hover:brightness-125"
                >
                  <ChevronRight
                    className={`h-4.5 w-4.5 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}
                    strokeWidth={2.8}
                  />
                </span>
              </button>

              {/* Inline Dropdown Move Tree right below the variation header */}
              {isOpen && (
                <div className="border-t border-white/8 bg-[#1c212b] p-3">
                  <MoveTreeRenderer
                    nodes={roots}
                    activeNodeId={isCurrentVar ? activeNodeId : null}
                    activePathIds={isCurrentVar ? activePathIds : new Set()}
                    accentMeta={accentMeta}
                    onSelectNode={(node) => onSelectTreeNode(v.id, node)}
                    onHoverNode={onHoverTreeNode}
                    onDeleteTempNode={(nodeId) => onDeleteTempNode(v.id, nodeId)}
                  />

                  {/* Compact Stockfish continuation when user reached end of this book line or went off-book */}
                  {isCurrentVar && isLeafOrOffBook && engineContinuation && (
                    <div className="mt-3 border-t border-white/8 pt-2.5">
                      {!engineContinuation.thinking && engineContinuation.uci.length >= 4 ? (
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
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#81b64c]/30 bg-[#222c26] px-3 py-2 text-left transition hover:border-[#81b64c]/65 hover:bg-[#28362d]"
                        >
                          <div className="flex items-center gap-2">
                            <Cpu className="h-3.5 w-3.5 text-[#81b64c]" />
                            <span className="font-mono text-[13px] font-black text-[#b8ec81]">
                              {engineContinuation.san}
                            </span>
                            <span className="text-xs font-bold text-[#c4d5c6]">
                              {lang === 'ru'
                                ? 'Продолжить по Stockfish'
                                : lang === 'uk'
                                  ? 'Продовжити за Stockfish'
                                  : 'Continue with Stockfish'}
                            </span>
                          </div>
                          {engineContinuation.evalText && (
                            <span className="rounded-md bg-[#181c24] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#dce4f0]">
                              {engineContinuation.evalText}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 rounded-xl bg-[#242934] px-3 py-2 text-xs font-bold text-[#8a96ab]">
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
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
