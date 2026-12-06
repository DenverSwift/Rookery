import { Chess } from 'chess.js';
import { stockfish } from './stockfishClient';
import { classifyMove, evalToWhiteWinChance } from './moveClassifier';
import { buildRuleCoachFeedback } from './ruleCoach';
import { assetUrl } from '../utils/assetUrl';
import { formatEvalLabel } from '../utils/chessHelpers';
import type {
  CustomPuzzle,
  Lang,
  MoveRating,
  PuzzlePackItem,
  PuzzlePackPayload,
  PuzzleTheme,
  Side,
} from '../types/chess';

let cachedPack: PuzzlePackItem[] | null = null;

/**
 * Lazy-loads the verified CC0 Lichess opening puzzle pack (~500 multi-move puzzles).
 */
export async function loadPuzzlePack(): Promise<PuzzlePackItem[]> {
  if (cachedPack) return cachedPack;
  const res = await fetch(assetUrl('data/puzzles-pack.json'));
  if (!res.ok) {
    throw new Error(`Failed to load puzzles pack (${res.status})`);
  }
  const payload = (await res.json()) as PuzzlePackPayload;
  cachedPack = payload.puzzles;
  return cachedPack;
}

/**
 * Standard Elo delta (bounded 800..2400) for adaptive puzzle rating.
 */
export function computePuzzleElo(
  userRating: number,
  puzzleRating: number,
  solved: boolean,
): { newRating: number; delta: number } {
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - userRating) / 400));
  const K = 28;
  const rawDelta = Math.round(K * ((solved ? 1 : 0) - expected));
  // Ensure noticeable positive reward on win and fair penalty on miss
  const delta = solved ? Math.max(4, rawDelta) : Math.min(-4, rawDelta);
  const newRating = Math.max(800, Math.min(2400, userRating + delta));
  return { newRating, delta: newRating - userRating };
}

/**
 * Picks the best matching unsolved puzzle near `targetRating` respecting opening & theme filters.
 */
export function pickAdaptivePuzzle(params: {
  pool: PuzzlePackItem[];
  targetRating: number;
  solvedIds: Set<string>;
  recentIds: Set<string>;
  familyFilter: string;
  themeFilter: PuzzleTheme | 'all';
  sideFilter?: Side | null;
  fallbackToOpeningPool?: boolean;
}): PuzzlePackItem | null {
  const {
    pool,
    targetRating,
    solvedIds,
    recentIds,
    familyFilter,
    themeFilter,
    sideFilter = null,
    fallbackToOpeningPool = false,
  } = params;

  let matching = pool.filter((p) => {
    if (familyFilter !== 'all' && p.familyId !== familyFilter) return false;
    if (themeFilter !== 'all' && !p.themes.includes(themeFilter)) return false;
    return true;
  });

  if (sideFilter && matching.some((p) => p.side === sideFilter)) {
    const sameSide = matching.filter((p) => p.side === sideFilter);
    if (sameSide.length >= 3 || sameSide.some((p) => !solvedIds.has(p.id))) {
      matching = sameSide;
    }
  }

  // Fallback for rare ECO openings that have 0 dedicated puzzles in the 500-puzzle pack:
  // serve verified opening-theme tactics for the player's side instead of an empty screen!
  if (!matching.length && fallbackToOpeningPool && pool.length > 0) {
    const openingPool = pool.filter((p) => {
      if (themeFilter !== 'all' && !p.themes.includes(themeFilter)) return false;
      if (sideFilter && p.side !== sideFilter) return false;
      return true;
    });
    matching = openingPool.length ? openingPool : pool;
  }

  if (!matching.length) return null;

  // Prefer puzzles not solved yet and not just shown
  let candidates = matching.filter((p) => !solvedIds.has(p.id) && !recentIds.has(p.id));
  if (!candidates.length) {
    candidates = matching.filter((p) => !recentIds.has(p.id));
  }
  if (!candidates.length) {
    candidates = matching;
  }

  // Pick from top-6 closest to user's rating for natural variety without feeling repetitive
  const sorted = [...candidates].sort(
    (a, b) => Math.abs(a.rating - targetRating) - Math.abs(b.rating - targetRating),
  );
  const topSlice = sorted.slice(0, Math.min(6, sorted.length));
  return topSlice[Math.floor(Math.random() * topSlice.length)];
}

/**
 * Picks the next Puzzle Rush puzzle with progressively escalating Elo (850 -> 2300+).
 */
export function pickRushPuzzle(
  pool: PuzzlePackItem[],
  solvedCount: number,
  usedIds: Set<string>,
): PuzzlePackItem | null {
  if (!pool.length) return null;
  const targetRating = Math.min(2300, 860 + solvedCount * 60);
  const unused = pool.filter((p) => !usedIds.has(p.id));
  const source = unused.length ? unused : pool;
  const sorted = [...source].sort(
    (a, b) => Math.abs(a.rating - targetRating) - Math.abs(b.rating - targetRating),
  );
  const slice = sorted.slice(0, Math.min(5, sorted.length));
  return slice[Math.floor(Math.random() * slice.length)];
}

/**
 * Normalizes either a pack item or a legacy 1-move saved CustomPuzzle into a unified step list.
 */
export function getPuzzleSolutionMoves(puzzle: Pick<CustomPuzzle, 'solutionMoves' | 'solutionUci'>): string[] {
  if (puzzle.solutionMoves && puzzle.solutionMoves.length > 0) {
    return puzzle.solutionMoves;
  }
  return puzzle.solutionUci ? [puzzle.solutionUci] : [];
}

export type PuzzleAttemptVerdict =
  | {
      kind: 'alternative_winning';
      rating: 'brilliant' | 'best';
      playedSan: string;
      playedUci: string;
      fenAfter: string;
      evalText: string;
      isInstantMate: boolean;
      headline: string;
      message: string;
    }
  | {
      kind: 'wrong_refuted';
      rating: MoveRating;
      playedSan: string;
      playedUci: string;
      fenAfter: string;
      evalText: string;
      headline: string;
      message: string;
      refutationUci: string | null;
      refutationSan: string | null;
      fenAfterRefutation: string | null;
    };

/**
 * Chess.com-style Stockfish 19 puzzle judge:
 *  - Instant checkmate is ALWAYS accepted immediately!
 *  - An alternative move that keeps a forced mate or decisive winning edge (winLoss <= 4% & >= +2.6)
 *    is honestly ACCEPTED as an alternative winning solution!
 *  - A failing attempt explains WHY it fails AND provides the opponent's animated refutation move!
 */
export async function judgePuzzleAttempt(params: {
  fenBefore: string;
  playedUci: string;
  playedSan: string;
  fenAfter: string;
  mover: Side;
  lang: Lang;
}): Promise<PuzzleAttemptVerdict> {
  const { fenBefore, playedUci, playedSan, fenAfter, mover, lang } = params;

  // 1. Immediate checkmate ALWAYS wins the puzzle!
  const afterChess = new Chess(fenAfter);
  if (afterChess.isCheckmate()) {
    return {
      kind: 'alternative_winning',
      rating: 'best',
      playedSan,
      playedUci,
      fenAfter,
      evalText: mover === 'white' ? '+M1' : '-M1',
      isInstantMate: true,
      headline:
        lang === 'ru'
          ? `${playedSan} — Мат!`
          : lang === 'uk'
            ? `${playedSan} — Мат!`
            : `${playedSan} — Checkmate!`,
      message:
        lang === 'ru'
          ? 'Красивый альтернативный мат — засчитано!'
          : lang === 'uk'
            ? 'Гарний альтернативний мат — зараховано!'
            : 'Clean alternative checkmate — solved!',
    };
  }

  // 2. Live Stockfish 19 comparison (before -> after at matched depth to avoid horizon jitter)
  const beforeEval = await stockfish.evaluate(fenBefore, { depth: 12 });
  const afterEval = await stockfish.evaluate(fenAfter, { depth: 12 });
  const evalText = formatEvalLabel(afterEval.cp, afterEval.mate);

  const whiteBefore = evalToWhiteWinChance(beforeEval.cp, beforeEval.mate);
  const whiteAfter = evalToWhiteWinChance(afterEval.cp, afterEval.mate);
  const moverBefore = mover === 'white' ? whiteBefore : 100 - whiteBefore;
  const moverAfter = mover === 'white' ? whiteAfter : 100 - whiteAfter;
  const winLoss = Math.max(0, moverBefore - moverAfter);
  const moverCpAfter = mover === 'white' ? afterEval.cp : -afterEval.cp;
  const moverMateAfter = afterEval.mate !== null ? (mover === 'white' ? afterEval.mate : -afterEval.mate) : null;

  // Accept genuine alternative winning moves (forced mate for mover OR tiny winLoss keeping decisive edge)
  const isAlternativeWin =
    (moverMateAfter !== null && moverMateAfter > 0) ||
    (winLoss <= 4.2 && moverCpAfter >= 240) ||
    (winLoss <= 2.5 && moverCpAfter >= 150);

  if (isAlternativeWin) {
    return {
      kind: 'alternative_winning',
      rating: 'best',
      playedSan,
      playedUci,
      fenAfter,
      evalText,
      isInstantMate: false,
      headline:
        lang === 'ru'
          ? `${playedSan} — тоже выигрывает (${evalText})!`
          : lang === 'uk'
            ? `${playedSan} — теж виграє (${evalText})!`
            : `${playedSan} — Also winning (${evalText})!`,
      message:
        lang === 'ru'
          ? 'Ты нашёл сильный альтернативный выигрыш — задача засчитана!'
          : lang === 'uk'
            ? 'Ти знайшов сильний альтернативний виграш — задачу зараховано!'
            : 'You found a strong alternative winning move — puzzle solved!',
    };
  }

  // 3. Move misses the tactic -> compute opponent's refutation & explain WHY!
  const rating = classifyMove({
    mover,
    playedUci,
    beforeEval,
    afterEval,
    fenBefore,
    isBookMove: false,
  });
  const effectiveRating: MoveRating =
    rating === 'blunder' || rating === 'mistake' || rating === 'inaccuracy' ? rating : 'inaccuracy';

  const refutationUci = afterEval.bestMoveUci || null;
  let refutationSan: string | null = null;
  let fenAfterRefutation: string | null = null;

  if (refutationUci && refutationUci.length >= 4) {
    try {
      const rc = new Chess(fenAfter);
      const rm = rc.move({
        from: refutationUci.slice(0, 2),
        to: refutationUci.slice(2, 4),
        promotion: refutationUci.length >= 5 ? refutationUci[4] : undefined,
      });
      if (rm) {
        refutationSan = rm.san;
        fenAfterRefutation = rc.fen();
      }
    } catch {
      /* ignore invalid refutation */
    }
  }

  const fb = buildRuleCoachFeedback({
    lang,
    rating: effectiveRating,
    fenBefore,
    fenAfter,
    playedSan,
    playedUci,
    // Omit bestMoveUci so we don't spoil the puzzle solution!
    beforeEval: { ...beforeEval, bestMoveUci: '' },
    afterEval,
  });

  const whyText =
    refutationSan && !fb.message.includes(refutationSan)
      ? lang === 'ru'
        ? `${fb.message} Соперник защищается ходом ${refutationSan}.`
        : lang === 'uk'
          ? `${fb.message} Суперник захищається ходом ${refutationSan}.`
          : `${fb.message} Opponent holds with ${refutationSan}.`
      : fb.message;

  return {
    kind: 'wrong_refuted',
    rating: effectiveRating,
    playedSan,
    playedUci,
    fenAfter,
    evalText,
    headline: fb.headline,
    message: whyText.trim(),
    refutationUci,
    refutationSan,
    fenAfterRefutation,
  };
}
