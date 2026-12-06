import { BookmarkPlus, Check, Play } from 'lucide-react';
import { MoveRatingBadge, RATING_META } from '../chess/MoveRatingBadge';
import { useT } from '../../i18n/useT';
import type { CoachFeedback } from '../../types/chess';

interface CoachBubbleProps {
  feedback: CoachFeedback | null;
  thinking?: boolean;
  emptyPrompt?: string;
  onShowBest?: () => void;
  onSavePuzzle?: () => void;
  puzzleSaved?: boolean;
}

export function CoachBubble({
  feedback,
  thinking = false,
  emptyPrompt,
  onShowBest,
  onSavePuzzle,
  puzzleSaved = false,
}: CoachBubbleProps) {
  const t = useT();
  const avatarBg = feedback ? RATING_META[feedback.rating].bg : '#81b64c';
  const avatarRing = feedback ? RATING_META[feedback.rating].ring : '#5c8a31';

  const canShowBest = Boolean(
    feedback &&
      feedback.bestSan &&
      feedback.bestUci &&
      (feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder') &&
      onShowBest,
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        {/* Tactile Chess Coach Avatar */}
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors duration-200"
          style={{
            backgroundColor: avatarBg,
            boxShadow: `0 4px 0 ${avatarRing}`,
          }}
          aria-hidden="true"
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="#fff">
            <path d="M19 22H5v-2h14v2zM17.16 8.26A4.98 4.98 0 0 0 13 4.08V3h1V1h-4v2h1v1.08A5 5 0 0 0 7 9c0 1.84.99 3.45 2.47 4.32L7.5 18h9l-1.97-4.68A4.98 4.98 0 0 0 17.16 8.26z" />
          </svg>
        </div>

        {/* Clean High-Contrast White Speech Bubble */}
        <div className="min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
          {thinking && !feedback ? (
            <div className="flex items-center gap-2 py-1 text-sm font-extrabold text-[#475569]">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#81b64c]" />
              <span>{t.explorer.thinking}</span>
            </div>
          ) : feedback ? (
            <>
              <div className="mb-1 flex items-center gap-2">
                <MoveRatingBadge rating={feedback.rating} size="sm" />
                <span className="truncate text-sm font-black text-[#1b1f27]">{feedback.headline}</span>
              </div>
              <p className="text-[13.5px] font-bold leading-snug text-[#394253]">{feedback.message}</p>
            </>
          ) : (
            <p className="py-1 text-sm font-bold text-[#475569]">
              {emptyPrompt || t.explorer.playOnBoard}
            </p>
          )}
        </div>
      </div>

      {(canShowBest || onSavePuzzle) && feedback && (
        <div className="flex gap-2">
          {canShowBest && (
            <button
              type="button"
              onClick={onShowBest}
              className="btn-tactile btn-green flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-black sm:text-sm"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {t.explorer.showBest} ({feedback.bestSan})
              </span>
            </button>
          )}
          {onSavePuzzle && (
            <button
              type="button"
              onClick={onSavePuzzle}
              className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-black sm:text-sm"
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
