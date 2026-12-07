import { Chess } from 'chess.js';
import { db, normalizeFenKey } from '../db/database';
import { classifyMove } from './moveClassifier';
import { stockfish } from './stockfishClient';
import { getRootOpeningData } from '../utils/openingRouter';
import { uciToSan } from '../utils/chessHelpers';
import { localizeOpeningName } from '../i18n/openingNames';
import type { ImportedGameRaw } from './gameImporter';
import type {
  AnalyzedGameRecord,
  CustomPuzzle,
  EngineEval,
  GameOpeningLeak,
  Lang,
  MoveRating,
  OpeningFamilySummary,
  Side,
} from '../types/chess';

const OPENING_MAX_PLY = 24; // Analyze first 12 full moves per side

const GENERIC_FAMILIES = new Set([
  'kings-pawn-opening',
  'kings-pawn-game',
  'kings-knight-opening',
  'queens-pawn-game',
  'indian-defense',
  'zukertort-opening',
  'london-system',
]);

function normFenPosition(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/**
 * Classifies a real game's opening family using deepest UCI prefix match + transposition FEN lookup.
 */
export function classifyGameOpening(
  uciMoves: string[],
  families: OpeningFamilySummary[],
): { familyId: string | null; familyName: string } {
  if (!uciMoves.length || !families.length) {
    return { familyId: null, familyName: 'Unclassified Opening' };
  }

  const { parsed } = getRootOpeningData(families);
  const sample = uciMoves.slice(0, 12);

  // Special check: London System (White plays d4 + Bf4 in first 4 moves without c4)
  const whiteEarly = [sample[0], sample[2], sample[4], sample[6]].filter(Boolean);
  if (
    whiteEarly.includes('d2d4') &&
    whiteEarly.includes('c1f4') &&
    !whiteEarly.includes('c2c4')
  ) {
    const london = families.find((f) => f.id === 'london-system');
    if (london) return { familyId: london.id, familyName: london.name };
  }

  // 1. Deepest exact UCI prefix match (prefer non-generic specific families)
  let bestSpecific: OpeningFamilySummary | null = null;
  let bestSpecificLen = 0;
  let bestGeneric: OpeningFamilySummary | null = null;
  let bestGenericLen = 0;

  for (const p of parsed) {
    if (p.uciMoves.length === 0 || p.uciMoves.length > sample.length) continue;
    let matches = true;
    for (let i = 0; i < p.uciMoves.length; i++) {
      if (sample[i] !== p.uciMoves[i]) {
        matches = false;
        break;
      }
    }
    if (!matches) continue;

    if (!GENERIC_FAMILIES.has(p.family.id)) {
      if (
        p.uciMoves.length > bestSpecificLen ||
        (p.uciMoves.length === bestSpecificLen && p.family.featured && !bestSpecific?.featured)
      ) {
        bestSpecific = p.family;
        bestSpecificLen = p.uciMoves.length;
      }
    } else if (p.uciMoves.length > bestGenericLen) {
      bestGeneric = p.family;
      bestGenericLen = p.uciMoves.length;
    }
  }

  if (bestSpecific) {
    return { familyId: bestSpecific.id, familyName: bestSpecific.name };
  }

  // 2. Transposition-aware FEN match across plies 2..10
  const chess = new Chess();
  const gameFenByPly: string[] = [];
  for (let i = 0; i < Math.min(10, sample.length); i++) {
    const uci = sample[i];
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length >= 5 ? uci[4] : undefined,
    });
    if (!m) break;
    gameFenByPly.push(normFenPosition(chess.fen()));
  }

  const rootFenMap = new Map<string, OpeningFamilySummary>();
  for (const p of parsed) {
    if (GENERIC_FAMILIES.has(p.family.id)) continue;
    const key = normFenPosition(p.family.rootFen);
    const prev = rootFenMap.get(key);
    if (!prev || (p.family.featured && !prev.featured)) {
      rootFenMap.set(key, p.family);
    }
  }

  for (let plyIdx = gameFenByPly.length - 1; plyIdx >= 1; plyIdx--) {
    const matched = rootFenMap.get(gameFenByPly[plyIdx]);
    if (matched) {
      return { familyId: matched.id, familyName: matched.name };
    }
  }

  if (bestGeneric) {
    return { familyId: bestGeneric.id, familyName: bestGeneric.name };
  }

  return { familyId: null, familyName: 'Other Opening' };
}

function ratingToScore(r: MoveRating): number {
  switch (r) {
    case 'brilliant':
    case 'great':
    case 'best':
    case 'book':
      return 100;
    case 'excellent':
      return 96;
    case 'good':
      return 90;
    case 'inaccuracy':
      return 68;
    case 'mistake':
      return 35;
    case 'miss':
      return 28;
    case 'blunder':
      return 5;
  }
}

function evalCpFromPlayerPerspective(ev: EngineEval, playerSide: Side): number {
  const rawCp =
    ev.mate !== null ? (ev.mate > 0 ? 1200 : -1200) : Math.max(-1200, Math.min(1200, ev.cp));
  return playerSide === 'white' ? rawCp : -rawCp;
}

async function cachedStockfishEval(fen: string, depth = 11): Promise<EngineEval> {
  const fenKey = normalizeFenKey(fen);
  const cached = await db.evalCache.get(fenKey);
  if (cached && cached.depth >= depth && cached.bestMoveUci) {
    return {
      fen,
      depth: cached.depth,
      cp: cached.cp,
      mate: cached.mate,
      bestMoveUci: cached.bestMoveUci,
      pvUci: cached.pvUci,
    };
  }
  const ev = await stockfish.evaluate(fen, { depth });
  await db.evalCache.put({
    ...ev,
    fenKey,
    updatedAt: Date.now(),
  });
  return ev;
}

/**
 * Analyzes the opening phase (moves 1..12) of an imported real human game using
 * cached Stockfish 19 WASM (or an injected evaluator in unit tests).
 */
export async function analyzeGameOpening(params: {
  game: ImportedGameRaw;
  families: OpeningFamilySummary[];
  evaluateFn?: (fen: string) => Promise<EngineEval>;
  shouldAbort?: () => boolean;
}): Promise<AnalyzedGameRecord | null> {
  const { game, families, evaluateFn = (fen) => cachedStockfishEval(fen, 11), shouldAbort } = params;
  const { familyId, familyName } = classifyGameOpening(game.uciMoves, families);

  const chess = new Chess();
  const limit = Math.min(OPENING_MAX_PLY, game.uciMoves.length);
  const scores: number[] = [];
  const leaks: GameOpeningLeak[] = [];
  let mistakesCount = 0;
  let blundersCount = 0;
  let lastEvalForPlayer = 0;

  // Replay and analyze opening plies
  for (let i = 0; i < limit; i++) {
    if (shouldAbort?.()) return null;

    const ply = i + 1;
    const mover: Side = ply % 2 === 1 ? 'white' : 'black';
    const fenBefore = chess.fen();
    const uci = game.uciMoves[i];

    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length >= 5 ? uci[4] : undefined,
    });
    if (!move) break;
    const fenAfter = chess.fen();

    // Plies 1..2 are opening choice moves -> treat as book to save 2 engine evals per game
    if (ply <= 2) {
      if (mover === game.playerSide) scores.push(100);
      continue;
    }

    // Only evaluate player moves (plus the very last opening ply if opponent moved last)
    if (mover !== game.playerSide) {
      if (i === limit - 1) {
        const finalEv = await evaluateFn(fenAfter);
        lastEvalForPlayer = evalCpFromPlayerPerspective(finalEv, game.playerSide);
      }
      continue;
    }

    const beforeEv = await evaluateFn(fenBefore);
    if (shouldAbort?.()) return null;
    const afterEv = await evaluateFn(fenAfter);
    if (shouldAbort?.()) return null;

    const rating = classifyMove({
      mover: game.playerSide,
      playedUci: uci,
      beforeEval: beforeEv,
      afterEval: afterEv,
      fenBefore,
      isBookMove: false,
    });

    scores.push(ratingToScore(rating));
    const beforePlayerCp = evalCpFromPlayerPerspective(beforeEv, game.playerSide);
    const afterPlayerCp = evalCpFromPlayerPerspective(afterEv, game.playerSide);
    lastEvalForPlayer = afterPlayerCp;

    if (rating === 'mistake' || rating === 'miss' || rating === 'blunder') {
      if (rating === 'mistake' || rating === 'miss') mistakesCount += 1;
      if (rating === 'blunder') blundersCount += 1;
      const bestUci = beforeEv.bestMoveUci || '';
      const bestSan = bestUci ? uciToSan(fenBefore, bestUci) ?? bestUci : '';
      if (bestUci && bestUci !== uci) {
        leaks.push({
          ply,
          fenBefore,
          playedUci: uci,
          playedSan: move.san,
          bestUci,
          bestSan,
          rating,
          evalBeforeCp: beforePlayerCp,
          evalAfterCp: afterPlayerCp,
        });
      }
    }
  }

  const openingAccuracy =
    scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 85;

  return {
    id: `game-${game.source}-${game.externalId.replace(/[^a-zA-Z0-9_-]/g, '').slice(-32)}`,
    source: game.source,
    externalId: game.externalId,
    username: game.username,
    playedAt: game.playedAt,
    timeClass: game.timeClass,
    playerSide: game.playerSide,
    opponentName: game.opponentName,
    result: game.result,
    familyId,
    familyName,
    eco: game.eco,
    pgn: game.pgn,
    openingAccuracy,
    openingEvalCp: lastEvalForPlayer,
    mistakesCount,
    blundersCount,
    leaks,
    analyzedAt: Date.now(),
  };
}

export interface OpeningLeakSummary {
  familyId: string;
  familyName: string;
  gamesCount: number;
  wins: number;
  draws: number;
  losses: number;
  avgAccuracy: number;
  avgEvalCp: number;
  totalMistakes: number;
  totalBlunders: number;
  leaks: Array<{ game: AnalyzedGameRecord; leak: GameOpeningLeak }>;
}

/**
 * Aggregates analyzed real games by opening family to pinpoint recurring opening leaks.
 */
export function aggregateOpeningLeaks(games: AnalyzedGameRecord[]): OpeningLeakSummary[] {
  const byFamily = new Map<string, OpeningLeakSummary>();

  for (const g of games) {
    if (!g.familyId) continue;
    let entry = byFamily.get(g.familyId);
    if (!entry) {
      entry = {
        familyId: g.familyId,
        familyName: g.familyName,
        gamesCount: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        avgAccuracy: 0,
        avgEvalCp: 0,
        totalMistakes: 0,
        totalBlunders: 0,
        leaks: [],
      };
      byFamily.set(g.familyId, entry);
    }

    entry.gamesCount += 1;
    if (g.result === 'win') entry.wins += 1;
    else if (g.result === 'draw') entry.draws += 1;
    else entry.losses += 1;
    entry.avgAccuracy += g.openingAccuracy;
    entry.avgEvalCp += g.openingEvalCp;
    entry.totalMistakes += g.mistakesCount;
    entry.totalBlunders += g.blundersCount;

    for (const lk of g.leaks ?? []) {
      entry.leaks.push({ game: g, leak: lk });
    }
  }

  const list = Array.from(byFamily.values()).map((e) => ({
    ...e,
    avgAccuracy: Math.round(e.avgAccuracy / Math.max(1, e.gamesCount)),
    avgEvalCp: Math.round(e.avgEvalCp / Math.max(1, e.gamesCount)),
  }));

  // Rank worst leaks / most played openings first
  list.sort((a, b) => {
    const scoreA = a.totalBlunders * 3 + a.totalMistakes + (a.avgEvalCp < -50 ? 2 : 0);
    const scoreB = b.totalBlunders * 3 + b.totalMistakes + (b.avgEvalCp < -50 ? 2 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.gamesCount - a.gamesCount;
  });

  return list;
}

/**
 * Converts a real opening mistake/blunder into a personal puzzle in "Мои" (db.puzzles).
 */
export function leakToCustomPuzzle(
  game: AnalyzedGameRecord,
  leak: GameOpeningLeak,
  lang: Lang,
): CustomPuzzle {
  const famTitle = game.familyId
    ? localizeOpeningName(game.familyId, game.familyName, lang)
    : game.familyName;
  const moveNum = Math.ceil(leak.ply / 2);
  const moveLabel = leak.ply % 2 === 1 ? `${moveNum}. ${leak.playedSan}` : `${moveNum}...${leak.playedSan}`;

  return {
    id: `leak-${game.id}-p${leak.ply}`,
    title:
      lang === 'ru'
        ? `${famTitle}: исправь ${moveLabel}`
        : lang === 'uk'
          ? `${famTitle}: виправ ${moveLabel}`
          : `${famTitle}: fix ${moveLabel}`,
    familyId: game.familyId || 'other',
    familyName: game.familyName,
    side: game.playerSide,
    fen: leak.fenBefore,
    solutionMoves: [leak.bestUci],
    solutionUci: leak.bestUci,
    solutionSan: leak.bestSan,
    rating: 1350,
    themes: ['opening'],
    source: 'game-review',
    solvedCount: 0,
    attempts: 0,
    createdAt: Date.now(),
  };
}
