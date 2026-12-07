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
 * Converts a mover's win-probability loss (0..100) into a 0..100 per-move accuracy score
 * using the CAPS2 / Lichess calibrated exponential decay curve.
 */
export function computeMoveAccuracy(winLoss: number, rating?: MoveRating | null): number {
  if (rating === 'book' || rating === 'best' || rating === 'great' || rating === 'brilliant') {
    return 100;
  }
  const safeLoss = Math.max(0, winLoss);
  const raw = 103.1668 * Math.exp(-0.04354 * safeLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Classifies a played move into 1:1 Chess.com ratings based on:
 *  - mover's win-probability drop (beforeEval -> afterEval)
 *  - MultiPV #2 candidate gap (for authentic Great '!' only-moves)
 *  - true non-pawn piece sacrifice detection (for authentic Brilliant '!!')
 *  - forced mate transitions (avoiding WintrChess's mate-step misclassifications)
 *  - missed tactical opportunities after opponent errors (for authentic Miss '×')
 */
export function classifyMove(params: {
  mover: Side;
  playedUci: string;
  beforeEval: EngineEval | null;
  afterEval: EngineEval | null;
  fenBefore?: string;
  secondBestEval?: Pick<EngineEval, 'cp' | 'mate' | 'bestMoveUci'> | null;
  isBookMove?: boolean;
  isSacrifice?: boolean;
  /** Opponent's win-chance loss on the immediately preceding ply (detects missed punishes -> Miss '×') */
  previousWinLoss?: number;
}): MoveRating {
  const {
    mover,
    playedUci,
    beforeEval,
    afterEval,
    fenBefore,
    secondBestEval,
    isBookMove = false,
    isSacrifice,
    previousWinLoss = 0,
  } = params;

  const effectiveSecondBest = secondBestEval !== undefined ? secondBestEval : (beforeEval?.secondBest ?? null);

  const whiteBefore = beforeEval ? evalToWhiteWinChance(beforeEval.cp, beforeEval.mate) : 50;
  const whiteAfter = afterEval ? evalToWhiteWinChance(afterEval.cp, afterEval.mate) : 50;
  const moverBefore = mover === 'white' ? whiteBefore : 100 - whiteBefore;
  const moverAfter = mover === 'white' ? whiteAfter : 100 - whiteAfter;
  const winLoss = Math.max(0, moverBefore - moverAfter);

  if (isBookMove && (!beforeEval || !afterEval || winLoss < 18)) return 'book';
  if (!beforeEval || !afterEval) return 'good';

  const isTopEngineMove = Boolean(beforeEval.bestMoveUci && playedUci === beforeEval.bestMoveUci);

  // Perspective-normalized forced mate values (>0 = mover mates, <0 = opponent mates)
  const moverMateBefore =
    beforeEval.mate === null ? null : mover === 'white' ? beforeEval.mate : -beforeEval.mate;
  const moverMateAfter =
    afterEval.mate === null ? null : mover === 'white' ? afterEval.mate : -afterEval.mate;

  const moverSecondChance = effectiveSecondBest
    ? (() => {
        const ws = evalToWhiteWinChance(effectiveSecondBest.cp, effectiveSecondBest.mate);
        return mover === 'white' ? ws : 100 - ws;
      })()
    : null;
  const secondBestGap = moverSecondChance !== null ? moverAfter - moverSecondChance : null;
  const secondBestIsShortMate =
    effectiveSecondBest?.mate !== null &&
    effectiveSecondBest?.mate !== undefined &&
    (mover === 'white' ? effectiveSecondBest.mate > 0 : effectiveSecondBest.mate < 0) &&
    Math.abs(effectiveSecondBest.mate) <= 5;

  const trueSacrifice =
    isSacrifice !== undefined
      ? isSacrifice
      : fenBefore
        ? detectTruePieceSacrifice(fenBefore, playedUci)
        : false;

  // 1. Brilliant (!!): genuine piece sacrifice that maintains/creates a strong advantage
  //    OR delivers a unique forced mating sacrifice (e.g. Morphy's 16. Qb8+!!, Smothered Mate Qg8+!!)
  const isClassicBrilliantRange = moverBefore >= 25 && moverBefore <= 88;
  const isUniqueMatingSacrifice =
    moverMateBefore !== null &&
    moverMateBefore > 0 &&
    moverMateAfter !== null &&
    moverMateAfter > 0 &&
    !secondBestIsShortMate &&
    (secondBestGap === null || secondBestGap >= 8);

  if (
    (isTopEngineMove || winLoss <= 1.8) &&
    trueSacrifice &&
    moverAfter >= 52 &&
    (isClassicBrilliantRange || isUniqueMatingSacrifice)
  ) {
    return 'brilliant';
  }

  // 2. Mate-aware precision rules (eliminates WintrChess mate-to-mate false blunders)
  if (moverMateBefore !== null && moverMateBefore > 0) {
    // Still has a forced mate after moving
    if (moverMateAfter !== null && moverMateAfter > 0) {
      if (isTopEngineMove || moverMateAfter <= moverMateBefore) {
        if (moverSecondChance !== null && 100 - moverSecondChance >= 18) {
          return 'great';
        }
        return 'best';
      }
      return moverMateAfter <= moverMateBefore + 2 ? 'excellent' : 'good';
    }
    // Lost forced mate completely!
    if (moverAfter >= 78) return 'miss';
    return 'blunder';
  }

  // Walked into opponent forced mate when position wasn't already forced mate for opponent
  if (
    moverMateAfter !== null &&
    moverMateAfter < 0 &&
    (moverMateBefore === null || moverMateBefore > 0)
  ) {
    return moverBefore <= 15 ? 'mistake' : 'blunder';
  }

  // 3. Great (!): genuine only-move (large MultiPV gap to #2) or critical defensive/tactical turnaround
  if (isTopEngineMove && winLoss <= 1.8) {
    if (secondBestGap !== null && secondBestGap >= 12 && moverAfter >= 45) {
      return 'great';
    }
    if (moverBefore <= 38 && moverAfter >= 54) {
      return 'great';
    }
    return 'best';
  }

  // 4. Dead-won / dead-lost dampening: staying +6/+7 winning is never a blunder
  if (moverBefore >= 95 && moverAfter >= 92) {
    return winLoss <= 1.2 ? 'excellent' : 'good';
  }

  // 5. Standard Chess.com win-chance drop bands
  if (winLoss <= 0.6) return 'best';
  if (winLoss <= 2.2) return 'excellent';
  if (winLoss <= 5.2) return 'good';
  if (winLoss <= 10.5) return 'inaccuracy';

  // 6. Miss (×): opponent just blundered OR player had a decisive winning shot (>=68% win chance),
  //    missed the punish (dropped >=11%), yet still didn't throw into a lost position (moverAfter >= 40%)
  if (
    winLoss >= 11.0 &&
    moverAfter >= 40 &&
    (previousWinLoss >= 14 || moverBefore >= 72)
  ) {
    return 'miss';
  }

  if (winLoss <= 20.5) return 'mistake';
  return 'blunder';
}
