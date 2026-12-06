import type { EngineEval, MoveRating, Side } from '../types/chess';

/**
 * Converts White-perspective centipawns to White win probability (0..100).
 * Uses the standard logistic chess win-chance curve.
 */
export function evalToWhiteWinChance(cp: number, mate: number | null): number {
  if (mate !== null) {
    return mate > 0 ? 100 : 0;
  }
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Classifies a played move into Chess.com-style ratings based on
 * the mover's win-probability loss between beforeEval and afterEval.
 */
export function classifyMove(params: {
  mover: Side;
  playedUci: string;
  beforeEval: EngineEval | null;
  afterEval: EngineEval | null;
  isBookMove?: boolean;
  isSacrifice?: boolean;
}): MoveRating {
  const { mover, playedUci, beforeEval, afterEval, isBookMove = false, isSacrifice = false } = params;

  if (isBookMove) return 'book';
  if (!beforeEval || !afterEval) return 'good';

  const whiteBefore = evalToWhiteWinChance(beforeEval.cp, beforeEval.mate);
  const whiteAfter = evalToWhiteWinChance(afterEval.cp, afterEval.mate);

  const moverBefore = mover === 'white' ? whiteBefore : 100 - whiteBefore;
  const moverAfter = mover === 'white' ? whiteAfter : 100 - whiteAfter;
  const winLoss = Math.max(0, moverBefore - moverAfter);

  const isTopEngineMove = Boolean(beforeEval.bestMoveUci && playedUci === beforeEval.bestMoveUci);

  if (isTopEngineMove) {
    if (isSacrifice && moverAfter >= 45) return 'brilliant';
    if (moverAfter - moverBefore >= 8) return 'great';
    return 'best';
  }

  if (winLoss <= 2.2) return 'best';
  if (winLoss <= 5.5) return 'good';
  if (winLoss <= 11.5) return 'inaccuracy';
  if (winLoss <= 21) return 'mistake';
  return 'blunder';
}
