import type { PieceSymbol } from 'chess.js';

export type MaterialPiece = Exclude<PieceSymbol, 'k'>;

export interface CapturedGroup {
  piece: MaterialPiece;
  count: number;
}

export interface MaterialBalance {
  whiteScore: number;
  blackScore: number;
  /** Positive when White is ahead, negative when Black is ahead */
  diff: number;
  whiteAdvantage: number;
  blackAdvantage: number;
  /** Black pieces captured by White, ordered pawn -> knight -> bishop -> rook -> queen */
  capturedByWhite: CapturedGroup[];
  /** White pieces captured by Black, ordered pawn -> knight -> bishop -> rook -> queen */
  capturedByBlack: CapturedGroup[];
}

export const PIECE_VALUES: Record<MaterialPiece, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

const START_COUNTS: Record<MaterialPiece, number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
};

const DISPLAY_ORDER: MaterialPiece[] = ['p', 'n', 'b', 'r', 'q'];

/**
 * Computes Chess.com-style captured pieces and net material advantage directly from a FEN string.
 * Handles promotions safely (extra queens/pieces count toward material score without negative capture counts).
 */
export function computeMaterialBalance(fen: string): MaterialBalance {
  const whiteRemaining: Record<MaterialPiece, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const blackRemaining: Record<MaterialPiece, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  const placement = (fen || '').split(' ')[0] ?? '';
  for (let i = 0; i < placement.length; i++) {
    const ch = placement[i];
    if (ch === '/' || (ch >= '1' && ch <= '8')) continue;
    const lower = ch.toLowerCase();
    if (lower === 'p' || lower === 'n' || lower === 'b' || lower === 'r' || lower === 'q') {
      if (ch === lower) {
        blackRemaining[lower] += 1;
      } else {
        whiteRemaining[lower] += 1;
      }
    }
  }

  let whiteScore = 0;
  let blackScore = 0;
  const capturedByWhite: CapturedGroup[] = [];
  const capturedByBlack: CapturedGroup[] = [];

  for (const piece of DISPLAY_ORDER) {
    whiteScore += whiteRemaining[piece] * PIECE_VALUES[piece];
    blackScore += blackRemaining[piece] * PIECE_VALUES[piece];

    const missingBlack = Math.max(0, START_COUNTS[piece] - blackRemaining[piece]);
    if (missingBlack > 0) {
      capturedByWhite.push({ piece, count: missingBlack });
    }

    const missingWhite = Math.max(0, START_COUNTS[piece] - whiteRemaining[piece]);
    if (missingWhite > 0) {
      capturedByBlack.push({ piece, count: missingWhite });
    }
  }

  const diff = whiteScore - blackScore;

  return {
    whiteScore,
    blackScore,
    diff,
    whiteAdvantage: diff > 0 ? diff : 0,
    blackAdvantage: diff < 0 ? -diff : 0,
    capturedByWhite,
    capturedByBlack,
  };
}
