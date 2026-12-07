import { Chess } from 'chess.js';
import { db, normalizeFenKey } from '../db/database';
import { loadFamilyTree } from '../data/openingsLoader';
import { classifyGameOpening } from './gameOpeningAnalyzer';
import { classifyMove, computeMoveAccuracy, evalToWhiteWinChance } from './moveClassifier';
import { stockfish } from './stockfishClient';
import { getRootOpeningData } from '../utils/openingRouter';
import { INITIAL_FEN, uciToSan } from '../utils/chessHelpers';
import { localizeOpeningName } from '../i18n/openingNames';
import type { ImportedGameRaw } from './gameImporter';
import type {
  AnalyzedGameRecord,
  CustomPuzzle,
  EngineEval,
  FullGameReviewRecord,
  GameOpeningLeak,
  Lang,
  MoveRating,
  MoveTreeNode,
  OpeningFamilySummary,
  OpeningFamilyTree,
  ReviewedMove,
  ReviewRatingCounts,
  ReviewSideSummary,
  Side,
} from '../types/chess';

export const ALL_REVIEW_RATINGS: MoveRating[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function createEmptyCounts(): ReviewRatingCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function emptySideSummary(baseElo?: number): ReviewSideSummary {
  return {
    accuracy: 0,
    estimatedElo: baseElo ?? 1200,
    counts: createEmptyCounts(),
    openingAccuracy: null,
    middlegameAccuracy: null,
    endgameAccuracy: null,
  };
}

/**
 * UTF-8 safe base64url encoder for sharing PGNs via URL query/hash (used by Browser Extension).
 */
export function encodePgnForUrl(pgn: string): string {
  const bytes = new TextEncoder().encode(pgn);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decodes either base64url-encoded PGN or raw URI-encoded PGN safely.
 */
export function decodePgnFromUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // If it already looks like raw PGN moves or headers
  if (trimmed.includes('1.') || trimmed.includes('[Event')) {
    return trimmed;
  }

  try {
    const padded = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const full = padded + '='.repeat(padLen);

    const bin = atob(full);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const decoded = new TextDecoder().decode(bytes).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

function countNonPawnMaterial(fen: string): { total: number; queens: number } {
  const board = fen.split(' ')[0] || '';
  let total = 0;
  let queens = 0;
  for (const ch of board) {
    const low = ch.toLowerCase();
    if (low === 'q') queens += 1;
    if (low === 'n' || low === 'b' || low === 'r' || low === 'q') {
      total += PIECE_VALUES[low];
    }
  }
  return { total, queens };
}

function inferMovePhase(
  fenAfter: string,
  ply: number,
  maxBookPly: number,
): 'opening' | 'middlegame' | 'endgame' {
  const { total, queens } = countNonPawnMaterial(fenAfter);
  if (total <= 26 || (queens === 0 && total <= 32)) {
    return 'endgame';
  }
  if (ply <= Math.max(16, maxBookPly + 4) && total >= 46) {
    return 'opening';
  }
  return 'middlegame';
}

/**
 * Matches the game's UCI move sequence against BOTH our Root Opening Trie (96 families)
 * and the full matched ECO OpeningFamilyTree (up to 24 variations & deep move trees).
 */
export function detectGameBookPlies(
  uciMoves: string[],
  families: OpeningFamilySummary[],
  familyTree?: OpeningFamilyTree | null,
): { bookPlies: Set<number>; variationName?: string } {
  const bookPlies = new Set<number>();
  let variationName: string | undefined;

  if (!uciMoves.length) return { bookPlies };

  // 1. Walk the global Root Opening Trie from move 1
  if (families.length > 0) {
    const { trie } = getRootOpeningData(families);
    let children = trie;
    for (let i = 0; i < uciMoves.length; i++) {
      const hit = children.find((n) => n.uci === uciMoves[i]);
      if (!hit) break;
      bookPlies.add(i + 1);
      children = hit.children;
    }
  }

  // 2. Walk the loaded OpeningFamilyTree for deep ECO book coverage + exact variation name
  if (familyTree) {
    const rootUcis = familyTree.rootMoves.map((m) => m.uci);
    const matchesRoot =
      rootUcis.length > 0 &&
      rootUcis.length <= uciMoves.length &&
      rootUcis.every((u, idx) => uciMoves[idx] === u);

    if (matchesRoot) {
      for (let p = 1; p <= rootUcis.length; p++) bookPlies.add(p);

      let deepestVarDepth = 0;
      for (const v of familyTree.variations) {
        let curNodes: MoveTreeNode[] = v.tree;
        let matchedDepth = 0;
        for (let i = rootUcis.length; i < uciMoves.length; i++) {
          const hit = curNodes.find((n) => n.uci === uciMoves[i]);
          if (!hit) break;
          matchedDepth += 1;
          bookPlies.add(i + 1);
          curNodes = hit.children;
        }
        if (matchedDepth > deepestVarDepth) {
          deepestVarDepth = matchedDepth;
          variationName = v.name;
        }
      }
    }
  }

  return { bookPlies, variationName };
}

/**
 * Converts a UCI PV list into readable SAN tokens from `startFen`.
 */
export function pvUciToSan(startFen: string, pvUci: string[], maxPlies = 6): string[] {
  const out: string[] = [];
  try {
    const chess = new Chess(startFen);
    for (const uci of pvUci.slice(0, maxPlies)) {
      if (!uci || uci.length < 4) break;
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length >= 5 ? uci[4] : undefined,
      });
      if (!m) break;
      out.push(m.san);
    }
  } catch {
    /* ignore invalid pv tail */
  }
  return out;
}

/**
 * Computes Chess.com CAPS2-aligned volatility-weighted + harmonic side accuracy,
 * phase breakdown, classification counts, and estimated performance Game Rating.
 */
export function computeSideSummary(
  moves: ReviewedMove[],
  side: Side,
  nominalElo?: number,
): ReviewSideSummary {
  const sideMoves = moves.filter((m) => m.side === side && m.rating !== null);
  const counts = createEmptyCounts();
  for (const m of sideMoves) {
    if (m.rating) counts[m.rating] += 1;
  }

  if (sideMoves.length === 0) {
    return emptySideSummary(nominalElo);
  }

  // Volatility-weighted arithmetic mean + harmonic mean (standard Lichess/Chess.com CAPS2 curve)
  let weightedSum = 0;
  let weightTotal = 0;
  let harmonicDenom = 0;

  for (let i = 0; i < sideMoves.length; i++) {
    const m = sideMoves[i];
    const acc = Math.max(0, Math.min(100, m.moveAccuracy));

    // Local volatility window of win-chance around this move (critical positions carry more weight)
    const idxInAll = m.ply - 1;
    const winStart = Math.max(0, idxInAll - 2);
    const winEnd = Math.min(moves.length - 1, idxInAll + 2);
    const windowWins: number[] = [];
    for (let k = winStart; k <= winEnd; k++) {
      windowWins.push(moves[k].winAfterWhite);
    }
    const mean = windowWins.reduce((a, b) => a + b, 0) / Math.max(1, windowWins.length);
    const variance =
      windowWins.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, windowWins.length);
    const stdDev = Math.sqrt(variance);

    // Book moves receive lower weight so 8 book moves don't artificially inflate a blunder-heavy game
    const weight = m.isBook ? 0.45 : Math.max(0.5, Math.min(12, 0.5 + stdDev * 0.28));

    weightedSum += acc * weight;
    weightTotal += weight;
    harmonicDenom += 1 / Math.max(12, acc);
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const harmonicMean = sideMoves.length / Math.max(1e-6, harmonicDenom);
  const combined = Math.max(0, Math.min(100, 0.55 * weightedMean + 0.45 * harmonicMean));
  const accuracy = Math.round(combined * 10) / 10;

  const avgPhase = (phase: 'opening' | 'middlegame' | 'endgame'): number | null => {
    const list = sideMoves.filter((m) => m.phase === phase);
    if (!list.length) return null;
    const avg = list.reduce((acc, m) => acc + m.moveAccuracy, 0) / list.length;
    return Math.round(avg);
  };

  // Calibrated Chess.com-style performance Game Rating estimate (400..2800)
  const anchorElo = nominalElo && nominalElo >= 300 ? nominalElo : 1200;
  const rawPerf =
    accuracy >= 96
      ? 2350 + (accuracy - 96) * 110
      : accuracy >= 88
        ? 1750 + ((accuracy - 88) / 8) * 600
        : accuracy >= 75
          ? 1150 + ((accuracy - 75) / 13) * 600
          : accuracy >= 55
            ? 650 + ((accuracy - 55) / 20) * 500
            : 350 + (accuracy / 55) * 300;
  // Blend 72% accuracy performance + 28% opponent/nominal anchor (rounded to nearest 50 Elo like Chess.com)
  const blended = rawPerf * 0.72 + anchorElo * 0.28;
  const estimatedElo = Math.max(300, Math.min(2900, Math.round(blended / 50) * 50));

  return {
    accuracy,
    estimatedElo,
    counts,
    openingAccuracy: avgPhase('opening'),
    middlegameAccuracy: avgPhase('middlegame'),
    endgameAccuracy: avgPhase('endgame'),
  };
}

/**
 * Synchronously replays a parsed game into an initial unanalyzed FullGameReviewRecord
 * so the board, move list, and opening info appear in 0ms before Stockfish starts.
 */
export function buildInitialGameReview(params: {
  game: ImportedGameRaw;
  families: OpeningFamilySummary[];
  familyTree?: OpeningFamilyTree | null;
  depth?: number;
}): FullGameReviewRecord {
  const { game, families, familyTree = null, depth = 12 } = params;
  const { familyId, familyName } = classifyGameOpening(game.uciMoves, families);
  const { bookPlies, variationName } = detectGameBookPlies(game.uciMoves, families, familyTree);
  const maxBookPly = bookPlies.size > 0 ? Math.max(...bookPlies) : 0;

  const chess = new Chess();
  const moves: ReviewedMove[] = [];

  for (let i = 0; i < game.uciMoves.length; i++) {
    const uci = game.uciMoves[i];
    const fenBefore = chess.fen();
    const mv = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length >= 5 ? uci[4] : undefined,
    });
    if (!mv) break;
    const fenAfter = chess.fen();
    const ply = i + 1;
    const side: Side = ply % 2 === 1 ? 'white' : 'black';
    const isBook = bookPlies.has(ply);

    moves.push({
      ply,
      moveNumber: Math.ceil(ply / 2),
      side,
      san: mv.san,
      uci,
      from: mv.from,
      to: mv.to,
      fenBefore,
      fenAfter,
      evalBefore: null,
      evalAfter: null,
      secondBestBefore: null,
      rating: isBook ? 'book' : null,
      winBeforeWhite: 50,
      winAfterWhite: 50,
      winLoss: 0,
      moveAccuracy: isBook ? 100 : 100,
      isBook,
      bestUci: null,
      bestSan: null,
      pvSan: [],
      phase: inferMovePhase(fenAfter, ply, maxBookPly),
    });
  }

  const safeIdSuffix = game.externalId.replace(/[^a-zA-Z0-9_-]/g, '').slice(-36) || String(Date.now());
  return {
    id: `review-${game.source}-${safeIdSuffix}`,
    source: game.source,
    externalId: game.externalId,
    whiteName: game.whiteName,
    blackName: game.blackName,
    whiteElo: game.whiteElo,
    blackElo: game.blackElo,
    playerSide: game.playerSide,
    resultText: game.pgnResult,
    timeClass: game.timeClass,
    playedAt: game.playedAt,
    eco: game.eco,
    familyId,
    familyName,
    variationName,
    pgn: game.pgn,
    depth,
    completedPlies: 0,
    totalPlies: moves.length,
    isComplete: false,
    whiteSummary: emptySideSummary(game.whiteElo),
    blackSummary: emptySideSummary(game.blackElo),
    moves,
    analyzedAt: Date.now(),
  };
}

/**
 * Optional free Lichess Cloud Eval fast-path (returns MultiPV top-2 lines in ~120ms for common positions).
 * Gracefully returns null on 404, timeout, or offline mode without ever throwing.
 */
async function tryLichessCloudEval(fen: string, minDepth: number): Promise<EngineEval | null> {
  if (typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 850);
  try {
    const res = await fetch(
      `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=2`,
      { signal: controller.signal },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      depth?: number;
      pvs?: Array<{ moves?: string; cp?: number; mate?: number }>;
    };
    if (!data.depth || data.depth < minDepth || !data.pvs?.length) return null;

    // Lichess cloud eval reports cp & mate directly from White's perspective!
    const top = data.pvs[0];
    const topPv = (top.moves || '').trim().split(/\s+/).filter(Boolean).slice(0, 8);
    if (!topPv.length) return null;

    const second = data.pvs[1];
    const secondPv = second ? (second.moves || '').trim().split(/\s+/).filter(Boolean).slice(0, 8) : [];

    const ev: EngineEval = {
      fen,
      depth: data.depth,
      cp: top.mate !== undefined ? (top.mate > 0 ? 10000 : -10000) : (top.cp ?? 0),
      mate: top.mate ?? null,
      bestMoveUci: topPv[0],
      pvUci: topPv,
      secondBest:
        second && secondPv.length > 0
          ? {
              cp: second.mate !== undefined ? (second.mate > 0 ? 10000 : -10000) : (second.cp ?? 0),
              mate: second.mate ?? null,
              bestMoveUci: secondPv[0],
              pvUci: secondPv,
            }
          : null,
    };
    return ev;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Evaluates a position with MultiPV=2 (IndexedDB cache -> terminal check -> optional Cloud Eval -> Stockfish 19 WASM).
 */
export async function evaluateReviewPosition(
  fen: string,
  depth: number,
  options: { useCloudEval?: boolean } = {},
): Promise<EngineEval> {
  // 1. Instant terminal check (checkmate / stalemate / draw = 0ms)
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      const winnerIsWhite = chess.turn() === 'b';
      return {
        fen,
        depth: 99,
        cp: winnerIsWhite ? 10000 : -10000,
        mate: winnerIsWhite ? 1 : -1,
        bestMoveUci: '',
        pvUci: [],
        secondBest: null,
      };
    }
    if (chess.isDraw() || chess.isStalemate()) {
      return {
        fen,
        depth: 99,
        cp: 0,
        mate: null,
        bestMoveUci: '',
        pvUci: [],
        secondBest: null,
      };
    }
  } catch {
    /* proceed to engine */
  }

  const fenKey = normalizeFenKey(fen);

  // 2. IndexedDB cache hit with MultiPV #2
  try {
    const cached = await db.evalCache.get(fenKey);
    if (cached && cached.depth >= depth && cached.bestMoveUci && cached.secondBest !== undefined) {
      return cached;
    }
  } catch {
    /* ignore cache read error */
  }

  // 3. Optional free Lichess Cloud Eval (only when enabled)
  if (options.useCloudEval !== false) {
    const cloud = await tryLichessCloudEval(fen, depth);
    if (cloud) {
      void db.evalCache
        .put({ ...cloud, fenKey, updatedAt: Date.now() })
        .catch(() => {
          /* ignore */
        });
      return cloud;
    }
  }

  // 4. Local Stockfish 19 WASM Web Worker (MultiPV = 2)
  const lines = await stockfish.evaluateMultiPv(fen, { depth, multiPv: 2 });
  const top = lines[0] ?? {
    fen,
    depth,
    cp: 0,
    mate: null,
    bestMoveUci: '',
    pvUci: [],
  };
  const second = lines[1];
  return {
    ...top,
    secondBest: second
      ? {
          cp: second.cp,
          mate: second.mate,
          bestMoveUci: second.bestMoveUci,
          pvUci: second.pvUci,
        }
      : null,
  };
}

/**
 * Scores a single ReviewedMove in O(1) once its before/after evals are available.
 */
function scoreSingleReviewedMove(
  mv: ReviewedMove,
  evalBefore: EngineEval | null,
  evalAfter: EngineEval | null,
  prevWinLoss: number,
): { scored: ReviewedMove; winLoss: number } {
  if (!evalBefore || !evalAfter) {
    return {
      scored: { ...mv, evalBefore, evalAfter },
      winLoss: 0,
    };
  }

  let deliveredMate = false;
  try {
    deliveredMate = new Chess(mv.fenAfter).isCheckmate();
  } catch {
    deliveredMate = false;
  }

  const effectiveAfter: EngineEval = deliveredMate
    ? {
        ...evalAfter,
        cp: mv.side === 'white' ? 10000 : -10000,
        mate: mv.side === 'white' ? 1 : -1,
      }
    : evalAfter;

  const whiteBefore = evalToWhiteWinChance(evalBefore.cp, evalBefore.mate);
  const whiteAfter = evalToWhiteWinChance(effectiveAfter.cp, effectiveAfter.mate);
  const moverBefore = mv.side === 'white' ? whiteBefore : 100 - whiteBefore;
  const moverAfter = mv.side === 'white' ? whiteAfter : 100 - whiteAfter;
  const winLoss = deliveredMate ? 0 : Math.max(0, moverBefore - moverAfter);

  const rating = deliveredMate
    ? 'best'
    : classifyMove({
        mover: mv.side,
        playedUci: mv.uci,
        beforeEval: evalBefore,
        afterEval: effectiveAfter,
        fenBefore: mv.fenBefore,
        secondBestEval: evalBefore.secondBest ?? null,
        isBookMove: mv.isBook,
        previousWinLoss: prevWinLoss,
      });

  const bestUci = evalBefore.bestMoveUci || null;
  const bestSan = bestUci ? (uciToSan(mv.fenBefore, bestUci) ?? bestUci) : null;
  const pvSan = evalBefore.pvUci?.length ? pvUciToSan(mv.fenBefore, evalBefore.pvUci, 6) : [];

  return {
    scored: {
      ...mv,
      evalBefore,
      evalAfter: effectiveAfter,
      secondBestBefore: evalBefore.secondBest ?? null,
      rating,
      winBeforeWhite: whiteBefore,
      winAfterWhite: whiteAfter,
      winLoss,
      moveAccuracy: computeMoveAccuracy(winLoss, rating),
      bestUci,
      bestSan,
      pvSan,
    },
    winLoss,
  };
}

/**
 * Pure O(N) classification pass over a review record once position evals `evalsByPly[0..N]` are known.
 */
export function scoreGameReviewFromEvals(
  initial: FullGameReviewRecord,
  evalsByPly: Array<EngineEval | null>,
  completedPlies: number,
): FullGameReviewRecord {
  const updatedMoves: ReviewedMove[] = new Array(initial.moves.length);
  let prevWinLoss = 0;

  for (let i = 0; i < initial.moves.length; i++) {
    const res = scoreSingleReviewedMove(
      initial.moves[i],
      evalsByPly[i] ?? null,
      evalsByPly[i + 1] ?? null,
      prevWinLoss,
    );
    updatedMoves[i] = res.scored;
    prevWinLoss = res.winLoss;
  }

  const whiteSummary = computeSideSummary(updatedMoves, 'white', initial.whiteElo);
  const blackSummary = computeSideSummary(updatedMoves, 'black', initial.blackElo);

  return {
    ...initial,
    completedPlies,
    isComplete: completedPlies >= initial.totalPlies && initial.totalPlies > 0,
    whiteSummary,
    blackSummary,
    moves: updatedMoves,
    analyzedAt: Date.now(),
  };
}

/**
 * Converts a completed FullGameReviewRecord into an AnalyzedGameRecord for opening mastery tracking.
 */
export function toAnalyzedGameRecord(review: FullGameReviewRecord): AnalyzedGameRecord {
  const playerSide = review.playerSide;
  const sideSummary = playerSide === 'white' ? review.whiteSummary : review.blackSummary;
  const openingMoves = review.moves.filter((m) => m.ply <= 24 && m.side === playerSide && m.rating !== null);

  const leaks: GameOpeningLeak[] = [];
  for (const m of openingMoves) {
    if (
      (m.rating === 'mistake' || m.rating === 'miss' || m.rating === 'blunder') &&
      m.bestUci &&
      m.bestUci !== m.uci
    ) {
      const beforeCp = m.evalBefore ? (playerSide === 'white' ? m.evalBefore.cp : -m.evalBefore.cp) : 0;
      const afterCp = m.evalAfter ? (playerSide === 'white' ? m.evalAfter.cp : -m.evalAfter.cp) : 0;
      leaks.push({
        ply: m.ply,
        fenBefore: m.fenBefore,
        playedUci: m.uci,
        playedSan: m.san,
        bestUci: m.bestUci,
        bestSan: m.bestSan ?? m.bestUci,
        rating: m.rating,
        evalBeforeCp: beforeCp,
        evalAfterCp: afterCp,
      });
    }
  }

  const lastOpeningMove = openingMoves[openingMoves.length - 1];
  const openingEvalCp = lastOpeningMove?.evalAfter
    ? playerSide === 'white'
      ? lastOpeningMove.evalAfter.cp
      : -lastOpeningMove.evalAfter.cp
    : 0;

  const result: 'win' | 'draw' | 'loss' =
    review.resultText === '1-0'
      ? playerSide === 'white'
        ? 'win'
        : 'loss'
      : review.resultText === '0-1'
        ? playerSide === 'black'
          ? 'win'
          : 'loss'
        : 'draw';

  return {
    id: review.id,
    source: review.source === 'sample' ? 'pgn' : review.source,
    externalId: review.externalId,
    playedAt: review.playedAt,
    timeClass: review.timeClass,
    playerSide,
    opponentName: playerSide === 'white' ? review.blackName : review.whiteName,
    result,
    familyId: review.familyId,
    familyName: review.familyName,
    eco: review.eco,
    pgn: review.pgn,
    openingAccuracy: sideSummary.openingAccuracy ?? Math.round(sideSummary.accuracy),
    openingEvalCp,
    mistakesCount: sideSummary.counts.mistake + sideSummary.counts.miss,
    blundersCount: sideSummary.counts.blunder,
    leaks,
    analyzedAt: review.analyzedAt,
  };
}

/**
 * Runs a full background MultiPV Game Review streaming partial results after every ply.
 */
export async function runFullGameReview(params: {
  game: ImportedGameRaw;
  families: OpeningFamilySummary[];
  familyTree?: OpeningFamilyTree | null;
  depth?: number;
  useCloudEval?: boolean;
  evaluateFn?: (fen: string) => Promise<EngineEval>;
  onProgress?: (partial: FullGameReviewRecord) => void;
  shouldAbort?: () => boolean;
  persist?: boolean;
}): Promise<FullGameReviewRecord | null> {
  const {
    game,
    families,
    familyTree: providedTree,
    depth = 12,
    useCloudEval = true,
    evaluateFn,
    onProgress,
    shouldAbort,
    persist = true,
  } = params;

  const { familyId } = classifyGameOpening(game.uciMoves, families);
  const familyTree =
    providedTree !== undefined
      ? providedTree
      : familyId && typeof window !== 'undefined'
        ? await loadFamilyTree(familyId).catch(() => null)
        : null;

  const initial = buildInitialGameReview({ game, families, familyTree, depth });
  onProgress?.(initial);

  if (initial.moves.length === 0) return initial;

  const evalsByPly: Array<EngineEval | null> = new Array(initial.moves.length + 1).fill(null);

  const evalPosition = async (fen: string, plyIdx: number): Promise<EngineEval> => {
    if (evaluateFn) return evaluateFn(fen);
    // Only hit Lichess cloud eval for first 18 plies (where cache hits are high); deeper positions go straight to local Stockfish WASM!
    return evaluateReviewPosition(fen, depth, {
      useCloudEval: useCloudEval && plyIdx <= 18,
    });
  };

  // Ply 0 = starting position (well-known ~+25cp, avoid wasting time if initial FEN)
  evalsByPly[0] =
    initial.moves[0].fenBefore === INITIAL_FEN && !evaluateFn
      ? {
          fen: INITIAL_FEN,
          depth,
          cp: 25,
          mate: null,
          bestMoveUci: 'e2e4',
          pvUci: ['e2e4', 'e7e5'],
          secondBest: { cp: 20, mate: null, bestMoveUci: 'd2d4', pvUci: ['d2d4', 'd7d5'] },
        }
      : await evalPosition(initial.moves[0].fenBefore, 0);

  const runningMoves = initial.moves.map((m) => ({ ...m }));
  let prevWinLoss = 0;
  let latest = initial;

  for (let i = 0; i < runningMoves.length; i++) {
    if (shouldAbort?.()) return null;

    const mv = runningMoves[i];
    const evAfter = await evalPosition(mv.fenAfter, i + 1);
    if (shouldAbort?.()) return null;

    evalsByPly[i + 1] = evAfter;
    const { scored, winLoss } = scoreSingleReviewedMove(mv, evalsByPly[i], evAfter, prevWinLoss);
    runningMoves[i] = scored;
    prevWinLoss = winLoss;

    const snapshotMoves = runningMoves.slice();
    const completedPlies = i + 1;
    latest = {
      ...initial,
      completedPlies,
      isComplete: completedPlies >= initial.totalPlies && initial.totalPlies > 0,
      whiteSummary: computeSideSummary(snapshotMoves, 'white', initial.whiteElo),
      blackSummary: computeSideSummary(snapshotMoves, 'black', initial.blackElo),
      moves: snapshotMoves,
      analyzedAt: Date.now(),
    };
    onProgress?.(latest);
  }

  if (persist) {
    try {
      await db.fullReviews.put(latest);
      if (latest.source !== 'sample') {
        await db.analyzedGames.put(toAnalyzedGameRecord(latest));
      }
    } catch {
      /* ignore IndexedDB write failure in test environments */
    }
  }

  return latest;
}

/**
 * Extracts actionable key moments (blunders, misses, mistakes) from a reviewed game.
 */
export function extractReviewMistakes(
  review: FullGameReviewRecord,
  sideFilter: Side | 'both' = 'both',
): ReviewedMove[] {
  return review.moves.filter((m) => {
    if (sideFilter !== 'both' && m.side !== sideFilter) return false;
    if (m.rating !== 'blunder' && m.rating !== 'miss' && m.rating !== 'mistake') return false;
    if (!m.bestUci || m.bestUci === m.uci) return false;
    return true;
  });
}

/**
 * Converts a Game Review mistake/miss/blunder into a verified, multi-move playable CustomPuzzle
 * ready to save directly into Dexie `db.puzzles` ("Мои задачки").
 */
export function reviewMoveToCustomPuzzle(
  review: FullGameReviewRecord,
  move: ReviewedMove,
  lang: Lang,
): CustomPuzzle | null {
  if (!move.bestUci || move.bestUci.length < 4) return null;

  // Verify legality of Stockfish PV moves (up to 3 plies = player -> opp reply -> player follow-up)
  const verifiedMoves: string[] = [];
  let firstSan = '';
  try {
    const chess = new Chess(move.fenBefore);
    const pvSource = move.evalBefore?.pvUci?.length ? move.evalBefore.pvUci : [move.bestUci];
    const maxLen = pvSource.length >= 3 ? 3 : 1;
    for (let i = 0; i < Math.min(maxLen, pvSource.length); i++) {
      const uci = pvSource[i];
      if (!uci || uci.length < 4) break;
      const applied = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length >= 5 ? uci[4] : undefined,
      });
      if (!applied) break;
      if (i === 0) firstSan = applied.san;
      verifiedMoves.push(`${applied.from}${applied.to}${applied.promotion ?? ''}`);
    }
  } catch {
    return null;
  }

  if (!verifiedMoves.length || !firstSan) return null;
  // Ensure odd number of plies so puzzle ends on a player move!
  if (verifiedMoves.length % 2 === 0) verifiedMoves.pop();

  const famLabel = review.familyId
    ? localizeOpeningName(review.familyId, review.familyName, lang)
    : review.familyName;
  const moveLabel =
    move.side === 'white' ? `${move.moveNumber}. ${move.san}` : `${move.moveNumber}...${move.san}`;

  const theme: 'opening' | 'mate' | 'tactics' =
    move.evalBefore?.mate !== null && move.evalBefore?.mate !== undefined
      ? 'mate'
      : move.phase === 'opening'
        ? 'opening'
        : 'tactics';

  const prevMove = move.ply >= 2 ? review.moves[move.ply - 2] : null;

  return {
    id: `rev-${review.id}-p${move.ply}`,
    title:
      lang === 'ru'
        ? `${famLabel}: исправь ${moveLabel}`
        : lang === 'uk'
          ? `${famLabel}: виправ ${moveLabel}`
          : `${famLabel}: fix ${moveLabel}`,
    familyId: review.familyId || 'other',
    familyName: review.familyName,
    side: move.side,
    setupFen: prevMove?.fenBefore,
    blunderUci: prevMove?.uci,
    fen: move.fenBefore,
    solutionMoves: verifiedMoves,
    solutionUci: verifiedMoves[0],
    solutionSan: firstSan,
    rating: move.side === 'white' ? (review.whiteElo ?? 1350) : (review.blackElo ?? 1350),
    themes: [theme],
    source: 'game-review',
    solvedCount: 0,
    attempts: 0,
    createdAt: Date.now(),
  };
}
