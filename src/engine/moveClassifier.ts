import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { EngineEval, MoveRating, Side } from '../types/chess';

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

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
 * Computes the worst immediate material loss (in pawn units) a side faces on square `sq`
 * if the opponent captures there next turn (accounting for whether the side can recapture).
 */
function immediateCaptureLossOnSquare(chessAfterMove: Chess, sq: Square): number {
  const piece = chessAfterMove.get(sq);
  if (!piece || PIECE_VALUE[piece.type] < 3) return 0;

  const targetVal = PIECE_VALUE[piece.type];
  const oppCaptures = chessAfterMove
    .moves({ verbose: true })
    .filter((m) => m.to === sq && Boolean(m.captured));

  if (!oppCaptures.length) return 0;

  let worstLoss = 0;
  for (const cap of oppCaptures) {
    const attackerVal = PIECE_VALUE[cap.piece];
    const sim = new Chess(chessAfterMove.fen());
    const played = sim.move({ from: cap.from, to: cap.to, promotion: cap.promotion });
    if (!played) continue;

    // Can we immediately recapture on `sq`?
    const canRecapture = sim.moves({ verbose: true }).some((r) => r.to === sq && Boolean(r.captured));
    const loss = canRecapture ? Math.max(0, targetVal - attackerVal) : targetVal;
    if (loss > worstLoss) worstLoss = loss;
  }

  return worstLoss;
}

/**
 * Detects whether `playedUci` from `fenBefore` is a genuine chess piece sacrifice
 * (e.g., Fried Liver `Nxf7`, Greek Gift `Bxh7+`, Legal's Mate `Bxf7+`, Queen sac):
 *  - Not a forced single legal move.
 *  - Leaves our moved non-pawn piece (value >= 3) OR another previously safe non-pawn piece
 *    en prise for a net material loss of at least 2 pawns after opponent's capture.
 *  - Routine quiet development (`Bg7`, `Nf3`, `Nc3`) and equal trades (`Nxc6`) ALWAYS return false.
 */
export function detectTruePieceSacrifice(fenBefore: string, playedUci: string): boolean {
  if (!fenBefore || !playedUci || playedUci.length < 4) return false;
  try {
    const before = new Chess(fenBefore);
    // Forced single legal move is never a sacrifice brilliance
    if (before.moves().length <= 1) return false;

    const from = playedUci.slice(0, 2) as Square;
    const to = playedUci.slice(2, 4) as Square;
    const promotion = playedUci.length >= 5 ? playedUci[4] : undefined;

    const moverColor = before.turn();
    // Remember which valuable friendly pieces were already hanging before our move
    const preHanging = new Set<Square>();
    const beforeOppTurn = new Chess(before.fen());
    for (const row of before.board()) {
      for (const cell of row) {
        if (cell && cell.color === moverColor && PIECE_VALUE[cell.type] >= 3) {
          if (beforeOppTurn.isAttacked(cell.square, moverColor === 'w' ? 'b' : 'w')) {
            preHanging.add(cell.square);
          }
        }
      }
    }

    const after = new Chess(fenBefore);
    const move = after.move({ from, to, promotion });
    if (!move) return false;

    // Checkmate on the spot isn't a hanging-piece sacrifice (opponent has no capture reply)
    if (after.isCheckmate()) return false;

    const immediateGain = move.captured ? PIECE_VALUE[move.captured] : 0;

    // 1. Did we move a piece (N/B/R/Q) onto a square where opponent wins >= 2 net material?
    if (PIECE_VALUE[move.piece] >= 3) {
      const lossOnMoved = immediateCaptureLossOnSquare(after, to) - immediateGain;
      if (lossOnMoved >= 2) return true;
    }

    // 2. Did we deliberately leave another previously safe valuable piece (N/B/R/Q) en prise?
    for (const row of after.board()) {
      for (const cell of row) {
        if (
          cell &&
          cell.color === moverColor &&
          cell.square !== to &&
          PIECE_VALUE[cell.type] >= 3 &&
          !preHanging.has(cell.square)
        ) {
          const loss = immediateCaptureLossOnSquare(after, cell.square) - immediateGain;
          if (loss >= 2) return true;
        }
      }
    }

    return false;
  } catch {
    return false;
  }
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
  fenBefore?: string;
  secondBestEval?: EngineEval | null;
  isBookMove?: boolean;
  isSacrifice?: boolean;
}): MoveRating {
  const {
    mover,
    playedUci,
    beforeEval,
    afterEval,
    fenBefore,
    secondBestEval = null,
    isBookMove = false,
    isSacrifice,
  } = params;

  if (isBookMove) return 'book';
  if (!beforeEval || !afterEval) return 'good';

  const whiteBefore = evalToWhiteWinChance(beforeEval.cp, beforeEval.mate);
  const whiteAfter = evalToWhiteWinChance(afterEval.cp, afterEval.mate);

  const moverBefore = mover === 'white' ? whiteBefore : 100 - whiteBefore;
  const moverAfter = mover === 'white' ? whiteAfter : 100 - whiteAfter;
  const winLoss = Math.max(0, moverBefore - moverAfter);

  const isTopEngineMove = Boolean(beforeEval.bestMoveUci && playedUci === beforeEval.bestMoveUci);

  const trueSacrifice =
    isSacrifice !== undefined
      ? isSacrifice
      : fenBefore
        ? detectTruePieceSacrifice(fenBefore, playedUci)
        : false;

  // Brilliant (!!): genuine piece sacrifice that maintains/creates a strong advantage (never in trivial +6 positions!)
  if ((isTopEngineMove || winLoss <= 1.8) && trueSacrifice && moverBefore >= 25 && moverBefore <= 88 && moverAfter >= 54) {
    return 'brilliant';
  }

  // Great (!): genuine only-move (huge gap to 2nd-best move) or decisive defensive/tactical turnaround
  if (isTopEngineMove && winLoss <= 1.8) {
    if (secondBestEval) {
      const whiteSecond = evalToWhiteWinChance(secondBestEval.cp, secondBestEval.mate);
      const moverSecond = mover === 'white' ? whiteSecond : 100 - whiteSecond;
      if (moverAfter - moverSecond >= 14 && moverAfter >= 48) {
        return 'great';
      }
    }
    if (moverBefore <= 38 && moverAfter >= 54) {
      return 'great';
    }
    return 'best';
  }

  if (winLoss <= 1.8) return 'best';
  if (winLoss <= 5.2) return 'good';
  if (winLoss <= 11.0) return 'inaccuracy';
  if (winLoss <= 21.0) return 'mistake';
  return 'blunder';
}
