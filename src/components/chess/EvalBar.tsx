import { cpToWhiteBarPercent, formatEvalLabel } from '../../utils/chessHelpers';
import type { EngineEval, Side } from '../../types/chess';

interface EvalBarProps {
  evaluation: EngineEval | null;
  orientation?: Side;
  thinking?: boolean;
  className?: string;
}

export function EvalBar({ evaluation, orientation = 'white', thinking = false, className = '' }: EvalBarProps) {
  const cp = evaluation?.cp ?? 0;
  const mate = evaluation?.mate ?? null;
  const whitePct = cpToWhiteBarPercent(cp, mate);
  const label = evaluation ? formatEvalLabel(cp, mate) : '0.0';
  const whiteAdvantage = mate !== null ? mate > 0 : cp >= 0;

  // When flipped (Black at bottom), White fill grows from the top; otherwise from the bottom
  const flipped = orientation === 'black';

  return (
    <div
      className={`relative flex w-8 shrink-0 flex-col overflow-hidden rounded-lg bg-[#3c3a38] shadow-[0_6px_18px_rgba(0,0,0,0.35)] select-none ${
        flipped ? 'justify-start' : 'justify-end'
      } ${className}`}
      aria-label={`Evaluation ${label}`}
    >
      <div
        className="w-full bg-[#f4f6f9] transition-[height] duration-300 ease-out"
        style={{ height: `${whitePct}%` }}
      />
      <span
        className={`pointer-events-none absolute inset-x-0 text-center font-mono text-[10.5px] font-black tracking-tighter ${
          thinking ? 'opacity-60' : 'opacity-100'
        } ${
          (whiteAdvantage && !flipped) || (!whiteAdvantage && flipped)
            ? 'bottom-2 text-[#1b1f27]'
            : 'top-2 text-white'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
