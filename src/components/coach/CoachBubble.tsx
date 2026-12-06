import { BookmarkPlus, Check, Play } from 'lucide-react';
import { MoveRatingBadge, RATING_META } from '../chess/MoveRatingBadge';
import {
  MoveTokenBadge,
  normalizeSanForLookup,
  RichChessText,
  type InteractiveMoveRef,
} from '../chess/RichChessText';
import { CoachAvatar, type CoachMood } from './CoachAvatar';
import { useT } from '../../i18n/useT';
import type { CoachFeedback, Side } from '../../types/chess';

interface CoachBubbleProps {
  feedback: CoachFeedback | null;
  evalLabel?: string;
  thinking?: boolean;
  emptyPrompt?: string;
  boardFen?: string;
  interactiveMoves?: InteractiveMoveRef[];
  onHoverMove?: (move: InteractiveMoveRef | null) => void;
  onShowBest?: () => void;
  onSavePuzzle?: () => void;
  puzzleSaved?: boolean;
}

export function CoachBubble({
  feedback,
  evalLabel,
  thinking = false,
  emptyPrompt,
  boardFen,
  interactiveMoves,
  onHoverMove,
  onShowBest,
  onSavePuzzle,
  puzzleSaved = false,
}: CoachBubbleProps) {
  const t = useT();

  const canShowBest = Boolean(
    feedback &&
      feedback.bestSan &&
      feedback.bestUci &&
      (feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder') &&
      onShowBest,
  );

  // Extract move SAN prefix if headline is "<SAN> — <Rating>" so we can render a high-contrast colored rating pill
  const ratingLabel = feedback ? t.ratings[feedback.rating] : '';
  const ratingBg = feedback ? RATING_META[feedback.rating].bg : '#69a832';
  const moveSanOnly = feedback?.headline.includes(' — ')
    ? feedback.headline.split(' — ')[0]
    : feedback?.headline ?? '';

  // Infer exact mover side from post-move boardFen (after a move is played, boardFen's turn is the opponent)
  const inferredMoverSide: Side | undefined = boardFen
    ? boardFen.split(' ')[1] === 'w'
      ? 'black'
      : 'white'
    : undefined;
  const playedMoveRef = interactiveMoves?.find(
    (m) => normalizeSanForLookup(m.san) === normalizeSanForLookup(moveSanOnly),
  );
  const bestMoveRef = feedback?.bestSan
    ? interactiveMoves?.find(
        (m) => normalizeSanForLookup(m.san) === normalizeSanForLookup(feedback.bestSan ?? ''),
      )
    : undefined;

  const coachMood: CoachMood =
    thinking && !feedback
      ? 'thinking'
      : !feedback
        ? 'neutral'
        : feedback.rating === 'brilliant' ||
            feedback.rating === 'great' ||
            feedback.rating === 'best' ||
            feedback.rating === 'book'
          ? 'happy'
          : feedback.rating === 'inaccuracy' ||
              feedback.rating === 'mistake' ||
              feedback.rating === 'blunder'
            ? 'thinking'
            : 'neutral';

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-3.5">
        {/* Active Coach Mascot Avatar with dynamic mood — click to switch coach */}
        <CoachAvatar mood={coachMood} size="lg" interactive />

        {/* High-Contrast Chess.com White Speech Bubble */}
        <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
          {/* Speech tail */}
          <span
            className="pointer-events-none absolute top-6 -left-1.5 h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white"
            aria-hidden="true"
          />

          {thinking && !feedback ? (
            <div className="flex items-center justify-between gap-2 py-1">
              <div className="flex items-center gap-2 text-[15px] font-extrabold text-[#475569]">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#64748b]" />
                <span>{t.explorer.thinking}</span>
              </div>
              {evalLabel && (
                <span className="rounded-md bg-[#262b36] px-2 py-0.5 font-mono text-xs font-black text-white">
                  {evalLabel}
                </span>
              )}
            </div>
          ) : feedback ? (
            <>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <MoveRatingBadge rating={feedback.rating} size="sm" />
                  <MoveTokenBadge
                    san={moveSanOnly}
                    side={playedMoveRef?.side ?? inferredMoverSide}
                    interactiveRef={playedMoveRef}
                    onHoverMove={onHoverMove}
                    theme="light"
                  />
                  <span
                    className="rounded-md px-2 py-0.5 text-[11.5px] font-black text-white"
                    style={{ backgroundColor: ratingBg }}
                  >
                    {ratingLabel}
                  </span>
                </div>
                {evalLabel && (
                  <span className="shrink-0 rounded-md bg-[#262b36] px-2 py-0.5 font-mono text-xs font-black text-white">
                    {evalLabel}
                  </span>
                )}
              </div>
              <p className="text-[14.5px] font-medium leading-[1.58] text-[#2e3748]">
                <RichChessText
                  text={feedback.message}
                  theme="light"
                  boardFen={boardFen}
                  interactiveMoves={interactiveMoves}
                  onHoverMove={onHoverMove}
                />
              </p>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 py-1">
              <p className="text-[14.5px] font-bold text-[#475569]">
                {emptyPrompt || t.explorer.playOnBoard}
              </p>
              {evalLabel && (
                <span className="shrink-0 rounded-md bg-[#262b36] px-2 py-0.5 font-mono text-xs font-black text-white">
                  {evalLabel}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {canShowBest && feedback && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onShowBest}
            className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black"
          >
            <Play className="h-4 w-4 fill-current" />
            <span className="inline-flex items-center gap-1.5">
              <span>{t.explorer.showBest}</span>
              {feedback.bestSan && (
                <MoveTokenBadge
                  san={feedback.bestSan}
                  side={bestMoveRef?.side ?? inferredMoverSide}
                  interactiveRef={bestMoveRef}
                  onHoverMove={onHoverMove}
                  theme="dark"
                />
              )}
            </span>
          </button>
          {onSavePuzzle && (
            <button
              type="button"
              onClick={onSavePuzzle}
              className="btn-tactile btn-slate flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
            >
              {puzzleSaved ? <Check className="h-4 w-4 text-[#81b64c]" /> : <BookmarkPlus className="h-4 w-4 text-[#ffa459]" />}
              <span>{puzzleSaved ? t.explorer.savedPuzzle : t.explorer.savePuzzle}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
