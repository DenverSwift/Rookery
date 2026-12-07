import { BookOpen, Cpu, Sparkles, X } from 'lucide-react';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { SideIcon } from '../chess/SideIcon';
import { formatPlySan } from '../../utils/treeHelpers';
import { formatEvalLabel } from '../../utils/chessHelpers';
import type { Lang, MoveRating, Side } from '../../types/chess';

export interface CandidateMoveItem {
  id: string;
  uci: string;
  san: string;
  ply: number;
  fen: string;
  label: string;
  count: number;
  unit: 'openings' | 'lines';
  isMainLine: boolean;
  meta: unknown;
}

export interface UserBranchItem {
  id: string;
  variationId: string | null;
  uci: string;
  san: string;
  ply: number;
  fen: string;
  rating?: MoveRating;
  evalCp?: number | null;
  meta: unknown;
}

export interface EngineContinuationInfo {
  uci: string;
  san: string;
  evalText?: string;
  thinking: boolean;
}

interface ExplorerMovesListProps {
  lang: Lang;
  sideToMove: Side;
  perspective: Side;
  isOffBook: boolean;
  bookCandidates: CandidateMoveItem[];
  userBranches: UserBranchItem[];
  highlightedIndex: number | null;
  engineContinuation: EngineContinuationInfo | null;
  onHoverArrow: (arrow: { from: string; to: string; color: string } | null) => void;
  onPlayBookCandidate: (item: CandidateMoveItem) => void;
  onPlayUserBranch: (item: UserBranchItem) => void;
  onDeleteUserBranch?: (item: UserBranchItem) => void;
  onPlayEngineMove: (uci: string) => void;
  onOpenCourse?: () => void;
}

const BLUE_CANDIDATE_ARROW = 'rgba(74, 163, 255, 0.90)';
const GREEN_ENGINE_ARROW = 'rgba(129, 182, 76, 0.92)';
const AMBER_USER_ARROW = 'rgba(255, 164, 89, 0.90)';

function formatUnitCount(lang: Lang, count: number, unit: 'openings' | 'lines'): string {
  if (unit === 'openings') {
    if (lang === 'ru') return `${count} деб.`;
    if (lang === 'uk') return `${count} деб.`;
    return `${count} open.`;
  }
  if (lang === 'ru') return `${count} лин.`;
  if (lang === 'uk') return `${count} лін.`;
  return count === 1 ? '1 line' : `${count} lines`;
}

export function ExplorerMovesList({
  lang,
  sideToMove,
  perspective,
  isOffBook,
  bookCandidates,
  userBranches,
  highlightedIndex,
  engineContinuation,
  onHoverArrow,
  onPlayBookCandidate,
  onPlayUserBranch,
  onDeleteUserBranch,
  onPlayEngineMove,
  onOpenCourse,
}: ExplorerMovesListProps) {
  const totalBookCount = bookCandidates.reduce((acc, c) => acc + Math.max(1, c.count), 0);
  const hasMultipleBook = bookCandidates.length >= 2;
  const isMyTurn = sideToMove === perspective;

  const sideTurnLabel =
    sideToMove === 'white'
      ? lang === 'ru'
        ? 'Ход белых'
        : lang === 'uk'
          ? 'Хід білих'
          : 'White to move'
      : lang === 'ru'
        ? 'Ход чёрных'
        : lang === 'uk'
          ? 'Хід чорних'
          : 'Black to move';

  const yourTurnSuffix =
    lang === 'ru' ? 'ваш ход' : lang === 'uk' ? 'ваш хід' : 'your turn';

  const onlyBranchLabel =
    lang === 'ru' ? 'Единственная ветка' : lang === 'uk' ? 'Єдина гілка' : 'Only book move';

  const userBranchesTitle =
    lang === 'ru' ? 'Ваши варианты' : lang === 'uk' ? 'Ваші варіанти' : 'Your lines';

  const bookLeafTitle =
    lang === 'ru'
      ? 'Книжная ветка завершена'
      : lang === 'uk'
        ? 'Книжкова гілка завершена'
        : 'Book line complete';

  const bookLeafSub =
    lang === 'ru'
      ? 'Дальше начинается самостоятельная игра. Продолжи с движком или закрепи ветку в курсе.'
      : lang === 'uk'
        ? 'Далі починається самостійна гра. Продовж із рушієм або закріпи гілку в курсі.'
        : 'From here theory ends. Continue with the engine or practice this line in the course.';

  const engineSectionTitle = isOffBook
    ? lang === 'ru'
      ? 'Продолжить с движком'
      : lang === 'uk'
        ? 'Продовжити з рушієм'
        : 'Continue with engine'
    : lang === 'ru'
      ? 'Продолжения по движку'
      : lang === 'uk'
        ? 'Продовження за рушієм'
        : 'Engine continuation';

  const engineThinkingLabel =
    lang === 'ru' ? 'Движок считает лучший ответ…' : lang === 'uk' ? 'Рушій рахує найкращу відповідь…' : 'Engine analyzing…';

  const practiceCourseLabel =
    lang === 'ru'
      ? 'Отработать в курсе →'
      : lang === 'uk'
        ? 'Відпрацювати в курсі →'
        : 'Practice in course →';

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto overscroll-contain pr-0.5">
      {/* Neutral Turn Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <SideIcon side={sideToMove} size="sm" />
          <span className="text-[13px] font-extrabold text-[#dce4f0]">{sideTurnLabel}</span>
          {isMyTurn && (
            <span className="rounded-md bg-white/6 px-1.5 py-0.5 text-[11px] font-bold text-[#98a4b8]">
              · {yourTurnSuffix}
            </span>
          )}
        </div>
        {bookCandidates.length > 0 && (
          <span className="font-mono text-[11px] font-bold text-[#7c879b]">
            {bookCandidates.length}{' '}
            {lang === 'ru'
              ? bookCandidates.length === 1
                ? 'ход'
                : bookCandidates.length <= 4
                  ? 'хода'
                  : 'ходов'
              : lang === 'uk'
                ? bookCandidates.length === 1
                  ? 'хід'
                  : bookCandidates.length <= 4
                    ? 'ходи'
                    : 'ходів'
                : bookCandidates.length === 1
                  ? 'move'
                  : 'moves'}
          </span>
        )}
      </div>

      {/* Book Candidate Moves List */}
      {bookCandidates.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {bookCandidates.map((item, idx) => {
            const share = totalBookCount > 0 ? Math.max(1, item.count) / totalBookCount : 0;
            const barWidth = Math.min(100, Math.max(8, Math.round(share * 100)));
            const isHighlighted = highlightedIndex === idx;

            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => {
                  if (item.uci.length >= 4) {
                    onHoverArrow({
                      from: item.uci.slice(0, 2),
                      to: item.uci.slice(2, 4),
                      color: BLUE_CANDIDATE_ARROW,
                    });
                  }
                }}
                onMouseLeave={() => onHoverArrow(null)}
                onClick={() => {
                  onHoverArrow(null);
                  onPlayBookCandidate(item);
                }}
                className={`group flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                  isHighlighted
                    ? 'border-[#26c2a3]/80 bg-[#27383c] ring-1 ring-[#26c2a3]/60'
                    : 'border-white/6 bg-[#2a303d] hover:border-[#26c2a3]/55 hover:bg-[#323948]'
                }`}
              >
                {/* Crisp Monospace SAN */}
                <span className="w-[70px] shrink-0 font-mono text-[14px] font-black text-white">
                  {formatPlySan(item.ply, item.san)}
                </span>

                {/* Honest Middle Label */}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold text-[#d5deec] group-hover:text-white">
                    {item.label}
                  </div>
                </div>

                {/* Right: Honest Metric + Proportion Bar (ONLY when >= 2 book candidates) */}
                {hasMultipleBook ? (
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-[11px] font-extrabold text-[#98a4b8]">
                      {formatUnitCount(lang, item.count, item.unit)}
                    </span>
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[#181c24]">
                      <div
                        className="h-full rounded-full bg-[#26c2a3] transition-[width] duration-200"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <span className="shrink-0 rounded-lg bg-[#1c212b] px-2 py-0.5 text-[11px] font-bold text-[#98a4b8]">
                    {onlyBranchLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* On-Book Leaf Card (when on-book theory ends cleanly) */}
      {!isOffBook && bookCandidates.length === 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-[#1f242f] p-4">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#26c2a3]/15 text-[#5ce1c6]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-black text-white">{bookLeafTitle}</p>
              <p className="mt-0.5 text-[12.5px] font-medium leading-relaxed text-[#98a4b8]">
                {bookLeafSub}
              </p>
            </div>
          </div>

          {onOpenCourse && (
            <button
              type="button"
              onClick={onOpenCourse}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#81b64c]/35 bg-[#81b64c]/15 px-3.5 py-2 text-[13px] font-extrabold text-[#b0e677] transition hover:bg-[#81b64c]/25"
            >
              <BookOpen className="h-4 w-4" />
              <span>{practiceCourseLabel}</span>
            </button>
          )}
        </div>
      )}

      {/* Engine Continuation Row (shown on Book Leaf OR Off-Book, clearly separated from "Лучше было") */}
      {(isOffBook || bookCandidates.length === 0) && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 px-1 text-[11.5px] font-extrabold uppercase tracking-wide text-[#7c879b]">
            <Cpu className="h-3.5 w-3.5 text-[#81b64c]" />
            <span>{engineSectionTitle}</span>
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
              <span>{engineThinkingLabel}</span>
            </div>
          )}
        </div>
      )}

      {/* User Off-Book Branches ("Ваши варианты") */}
      {userBranches.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#ffa459]/90">
              {userBranchesTitle}
            </span>
          </div>

          {userBranches.map((branch) => (
            <div
              key={branch.id}
              onMouseEnter={() => {
                if (branch.uci.length >= 4) {
                  onHoverArrow({
                    from: branch.uci.slice(0, 2),
                    to: branch.uci.slice(2, 4),
                    color: AMBER_USER_ARROW,
                  });
                }
              }}
              onMouseLeave={() => onHoverArrow(null)}
              className="flex items-center gap-2 rounded-xl border border-dashed border-[#ffa459]/45 bg-[#29242e] px-3 py-2 transition hover:border-[#ffa459]/80 hover:bg-[#322b38]"
            >
              <button
                type="button"
                onClick={() => {
                  onHoverArrow(null);
                  onPlayUserBranch(branch);
                }}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span className="w-[70px] shrink-0 font-mono text-[13.5px] font-black text-[#ffd4ad]">
                  {formatPlySan(branch.ply, branch.san)}
                </span>
                {branch.rating && branch.rating !== 'book' && (
                  <MoveRatingBadge rating={branch.rating} size="xs" />
                )}
                {typeof branch.evalCp === 'number' && (
                  <span className="font-mono text-[11px] font-bold text-[#98a4b8]">
                    {formatEvalLabel(branch.evalCp, null)}
                  </span>
                )}
              </button>

              {onDeleteUserBranch && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onHoverArrow(null);
                    onDeleteUserBranch(branch);
                  }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#98a4b8] transition hover:bg-white/10 hover:text-white"
                  title={lang === 'ru' ? 'Удалить ветку' : lang === 'uk' ? 'Видалити гілку' : 'Remove line'}
                  aria-label="Remove branch"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
