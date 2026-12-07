import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { SAMPLE_REVIEW_GAMES } from '../data/sampleGames';
import { parsePgnGames } from '../engine/gameImporter';
import {
  buildInitialGameReview,
  computeSideSummary,
  decodePgnFromUrl,
  detectGameBookPlies,
  encodePgnForUrl,
  extractReviewMistakes,
  reviewMoveToCustomPuzzle,
  runFullGameReview,
  scoreGameReviewFromEvals,
  toAnalyzedGameRecord,
} from '../engine/gameReviewEngine';
import { classifyMove, computeMoveAccuracy } from '../engine/moveClassifier';
import { buildAnnotatedPgn, buildReviewInsights } from '../engine/reviewInsights';
import type { EngineEval, FullGameReviewRecord, OpeningFamilyTree, OpeningsIndexPayload } from '../types/chess';

const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
const indexPayload = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;

function mkEval(
  cp: number,
  bestMoveUci: string,
  mate: number | null = null,
  secondBest?: { cp: number; mate: number | null; bestMoveUci: string; pvUci: string[] } | null,
): EngineEval {
  return {
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    depth: 14,
    cp,
    mate,
    bestMoveUci,
    pvUci: bestMoveUci ? [bestMoveUci] : [],
    secondBest: secondBest ?? null,
  };
}

describe('Chess.com 1:1 Game Review Engine', () => {
  it('validates all built-in sample games and parses full PGNs beyond 36 plies with metadata', () => {
    expect(SAMPLE_REVIEW_GAMES.length).toBeGreaterThanOrEqual(3);

    for (const s of SAMPLE_REVIEW_GAMES) {
      const parsed = parsePgnGames({ rawPgn: s.pgn, source: 'pgn', maxGames: 1 });
      expect(parsed).toHaveLength(1);
      const g = parsed[0];
      expect(g.uciMoves.length).toBeGreaterThanOrEqual(20);
      expect(g.whiteName).toBeTruthy();
      expect(g.blackName).toBeTruthy();

      // Verify every single move replays legally
      const chess = new Chess();
      for (const uci of g.uciMoves) {
        const applied = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length >= 5 ? uci[4] : undefined,
        });
        expect(applied, `Illegal move ${uci} in ${s.id}`).not.toBeNull();
      }
    }

    // Sicilian sample has 45 plies (> old 36-ply cap!)
    const sic = parsePgnGames({ rawPgn: SAMPLE_REVIEW_GAMES[2].pgn, source: 'pgn', maxGames: 1 })[0];
    expect(sic.uciMoves.length).toBe(45);
    expect(sic.whiteElo).toBe(1520);
    expect(sic.blackElo).toBe(1490);
    expect(sic.pgnResult).toBe('1-0');
  });

  it('round-trips UTF-8 PGNs cleanly through base64url URL codec and accepts raw PGN fallback', () => {
    const cyrillicPgn = `[Event "Блиц"]\n[White "Алексей"]\n[Black "Михаил"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0`;
    const encoded = encodePgnForUrl(cyrillicPgn);
    expect(encoded).not.toContain('+');
    expect(encoded).not.toContain('/');
    expect(encoded).not.toContain('=');
    expect(decodePgnFromUrl(encoded)).toBe(cyrillicPgn);
    expect(decodePgnFromUrl('1. d4 d5 2. c4')).toBe('1. d4 d5 2. c4');
    expect(decodePgnFromUrl('')).toBeNull();
  });

  it('calibrates mate transitions, Miss (x), Excellent, Great (!), and dead-won dampening like Chess.com', () => {
    // 1. Slower forced mate (M4 instead of M2) is NEVER a mistake or blunder
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'd1h5',
        beforeEval: mkEval(10000, 'd1f3', 2),
        afterEval: mkEval(10000, 'e8e7', 4),
      }),
    ).toBe('excellent');

    // 2. Dropping forced mate to still clearly winning (+350 cp) -> Miss (x), not Blunder
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'a2a3',
        beforeEval: mkEval(10000, 'd1h5', 2),
        afterEval: mkEval(380, 'g8f6', null),
      }),
    ).toBe('miss');

    // 3. Walking into opponent forced mate from equal position -> Blunder (??)
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'g2g4',
        beforeEval: mkEval(10, 'e2e4', null),
        afterEval: mkEval(-10000, 'd8h4', -1),
      }),
    ).toBe('blunder');

    // 4. Dead-won dampening (+800 cp -> +650 cp) stays good/excellent, never mistake/blunder
    const deadWon = classifyMove({
      mover: 'white',
      playedUci: 'a2a3',
      beforeEval: mkEval(820, 'd1d7'),
      afterEval: mkEval(680, 'b8c6'),
    });
    expect(['excellent', 'good', 'best']).toContain(deadWon);

    // 5. Missing a punish right after opponent blundered (while staying ~equal) -> Miss (x)
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'a2a3',
        beforeEval: mkEval(320, 'c4f7'),
        afterEval: mkEval(20, 'e8g8'),
        previousWinLoss: 24,
      }),
    ).toBe('miss');

    // 6. Small ~1.5% win-loss non-top move -> Excellent
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'd2d3',
        beforeEval: mkEval(35, 'e2e4'),
        afterEval: mkEval(15, 'e7e5'),
      }),
    ).toBe('excellent');

    // 7. Accuracy decay curve bounds
    expect(computeMoveAccuracy(0, 'best')).toBe(100);
    expect(computeMoveAccuracy(0, 'book')).toBe(100);
    expect(computeMoveAccuracy(2, 'excellent')).toBeGreaterThan(90);
    expect(computeMoveAccuracy(25, 'blunder')).toBeLessThan(35);
  });

  it('detects deep ECO book plies & exact variation name from generated family trees', () => {
    const sicTreePath = path.resolve(process.cwd(), 'public/data/trees/sicilian-defense.json');
    const sicTree = JSON.parse(fs.readFileSync(sicTreePath, 'utf8')) as OpeningFamilyTree;

    const sicSample = parsePgnGames({
      rawPgn: SAMPLE_REVIEW_GAMES[2].pgn,
      source: 'pgn',
      maxGames: 1,
    })[0];

    const { bookPlies, variationName } = detectGameBookPlies(
      sicSample.uciMoves,
      indexPayload.families,
      sicTree,
    );

    expect(bookPlies.has(1)).toBe(true);
    expect(bookPlies.has(2)).toBe(true);
    expect(bookPlies.size).toBeGreaterThanOrEqual(8);
    expect(variationName).toBeTruthy();
  });

  it('runs end-to-end streaming review, computes realistic accuracy/Elo, and exports legal mistake puzzles', async () => {
    const clubGame = parsePgnGames({
      rawPgn: SAMPLE_REVIEW_GAMES[1].pgn,
      source: 'chesscom',
      usernameHint: 'Alexey_1150',
      maxGames: 1,
    })[0];

    const initial = buildInitialGameReview({ game: clubGame, families: indexPayload.families, depth: 12 });
    expect(initial.totalPlies).toBe(clubGame.uciMoves.length);
    expect(initial.familyId).toBe('italian-game');

    // Build a realistic deterministic eval sequence matching a White win with Black blunders
    const evals: EngineEval[] = [];
    for (let i = 0; i <= initial.moves.length; i++) {
      const fen = i === 0 ? initial.moves[0].fenBefore : initial.moves[i - 1].fenAfter;
      const c = new Chess(fen);
      const legal = c.moves({ verbose: true });
      const bestUci = legal[0] ? `${legal[0].from}${legal[0].to}${legal[0].promotion ?? ''}` : '';
      const secondUci = legal[1] ? `${legal[1].from}${legal[1].to}${legal[1].promotion ?? ''}` : '';
      // Simulate Black blundering around ply 20 (Bxa1) and ply 26
      const cp = i < 18 ? 20 : i < 20 ? 60 : i < 26 ? 420 : 850;
      evals.push({
        fen,
        depth: 12,
        cp,
        mate: null,
        bestMoveUci: bestUci,
        pvUci: bestUci ? [bestUci] : [],
        secondBest: secondUci
          ? { cp: cp - 140, mate: null, bestMoveUci: secondUci, pvUci: [secondUci] }
          : null,
      });
    }

    const scored = scoreGameReviewFromEvals(initial, evals, initial.moves.length);
    expect(scored.isComplete).toBe(true);
    expect(scored.whiteSummary.accuracy).toBeGreaterThan(scored.blackSummary.accuracy);
    expect(scored.whiteSummary.estimatedElo).toBeGreaterThanOrEqual(scored.blackSummary.estimatedElo);

    // Check streaming pipeline with mock evaluator
    let progressCalls = 0;
    let evalIdx = 0;
    const streamed = await runFullGameReview({
      game: clubGame,
      families: indexPayload.families,
      depth: 12,
      useCloudEval: false,
      persist: false,
      evaluateFn: async () => evals[Math.min(evalIdx++, evals.length - 1)],
      onProgress: () => {
        progressCalls += 1;
      },
    });

    expect(streamed).not.toBeNull();
    expect(progressCalls).toBe(initial.moves.length + 1);
    expect(streamed!.isComplete).toBe(true);

    // Verify mistake-to-puzzle conversion produces 100% chess.js-legal CustomPuzzles
    const mistakes = extractReviewMistakes(scored, 'both');
    expect(mistakes.length).toBeGreaterThanOrEqual(1);
    for (const m of mistakes) {
      const puzzle = reviewMoveToCustomPuzzle(scored, m, 'ru');
      expect(puzzle).not.toBeNull();
      const verify = new Chess(puzzle!.fen);
      expect(verify.turn() === 'w' ? 'white' : 'black').toBe(puzzle!.side);
      for (const solUci of puzzle!.solutionMoves ?? [puzzle!.solutionUci]) {
        const res = verify.move({
          from: solUci.slice(0, 2),
          to: solUci.slice(2, 4),
          promotion: solUci.length >= 5 ? solUci[4] : undefined,
        });
        expect(res, `Illegal extracted puzzle move ${solUci}`).not.toBeNull();
      }
    }

    // Verify AnalyzedGameRecord conversion for opening mastery integration
    const masteryRec = toAnalyzedGameRecord(scored);
    expect(masteryRec.familyId).toBe('italian-game');
    expect(masteryRec.result).toBe('win');
    expect(computeSideSummary(scored.moves, 'white', 1150).accuracy).toBe(scored.whiteSummary.accuracy);
  });

  it('detects Morphy Opera Game 16. Qb8+!! true Queen sacrifice as Brilliant (!!) and unique moves as Great (!)', () => {
    const opera = parsePgnGames({
      rawPgn: SAMPLE_REVIEW_GAMES[0].pgn,
      source: 'pgn',
      maxGames: 1,
    })[0];

    // Replay up to ply 31 (16. Qb8+!)
    const chess = new Chess();
    for (let i = 0; i < 30; i++) {
      const u = opera.uciMoves[i];
      chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    }
    const fenBeforeQb8 = chess.fen();
    const qb8Uci = opera.uciMoves[30]; // b3b8
    expect(qb8Uci).toBe('b3b8');
    chess.move({ from: qb8Uci.slice(0, 2), to: qb8Uci.slice(2, 4) });
    const fenAfterQb8 = chess.fen();

    // True Queen sacrifice delivering forced mate in 2 (16. Qb8+!! Nxb8 17. Rd8#)
    const rating = classifyMove({
      mover: 'white',
      playedUci: qb8Uci,
      fenBefore: fenBeforeQb8,
      fenAfter: fenAfterQb8,
      beforeEval: mkEval(10000, qb8Uci, 2, {
        cp: 350,
        mate: null,
        bestMoveUci: 'd1d2',
        pvUci: ['d1d2'],
      }),
      afterEval: mkEval(10000, 'c6b8', 1),
    });
    expect(rating).toBe('brilliant');

    // Non-sacrifice unique saving/winning move with >= 12% MultiPV #2 drop -> Great (!)
    const greatRating = classifyMove({
      mover: 'white',
      playedUci: 'e2e4',
      beforeEval: mkEval(220, 'e2e4', null, {
        cp: -60,
        mate: null,
        bestMoveUci: 'd2d4',
        pvUci: ['d2d4'],
      }),
      afterEval: mkEval(220, 'e7e5', null),
    });
    expect(greatRating).toBe('great');
  });

  it('builds valid NAG-annotated PGN and ranks personal Top-3 Opening Leaks accurately', () => {
    const clubGame = parsePgnGames({
      rawPgn: SAMPLE_REVIEW_GAMES[1].pgn,
      source: 'chesscom',
      usernameHint: 'Alexey_1150',
      maxGames: 1,
    })[0];
    const sicGame = parsePgnGames({
      rawPgn: SAMPLE_REVIEW_GAMES[2].pgn,
      source: 'lichess',
      usernameHint: 'Elena_1500',
      maxGames: 1,
    })[0];

    const italianInitial = buildInitialGameReview({ game: clubGame, families: indexPayload.families, depth: 12 });
    const sicInitial = buildInitialGameReview({ game: sicGame, families: indexPayload.families, depth: 12 });

    // Construct two completed review snapshots: Sicilian has severe blunders, Italian is clean
    const italianClean: FullGameReviewRecord = {
      ...italianInitial,
      completedPlies: italianInitial.totalPlies,
      isComplete: true,
      whiteSummary: {
        ...italianInitial.whiteSummary,
        accuracy: 91.4,
        estimatedElo: 1850,
        counts: { ...italianInitial.whiteSummary.counts, best: 10, brilliant: 1 },
      },
      blackSummary: {
        ...italianInitial.blackSummary,
        accuracy: 74.2,
        estimatedElo: 1200,
      },
      moves: italianInitial.moves.map((m, idx) => ({
        ...m,
        rating: idx === 10 ? 'brilliant' : idx === 15 ? 'blunder' : 'best',
      })),
    };

    const sicLeaky: FullGameReviewRecord = {
      ...sicInitial,
      playerSide: 'black',
      completedPlies: sicInitial.totalPlies,
      isComplete: true,
      whiteSummary: { ...sicInitial.whiteSummary, accuracy: 88.0, estimatedElo: 1700 },
      blackSummary: {
        ...sicInitial.blackSummary,
        accuracy: 58.5,
        estimatedElo: 950,
        counts: { ...sicInitial.blackSummary.counts, blunder: 3, miss: 1, mistake: 2 },
      },
      moves: sicInitial.moves.map((m, idx) => ({
        ...m,
        rating: m.side === 'black' && (idx === 9 || idx === 13 || idx === 19) ? 'blunder' : 'good',
      })),
    };

    // Annotated PGN contains headers + NAG symbols and round-trips through parsePgnGames
    const annotated = buildAnnotatedPgn(italianClean);
    expect(annotated).toContain('[WhiteAccuracy "91.4"]');
    expect(annotated).toContain('!!');
    expect(annotated).toContain('??');
    const reparsed = parsePgnGames({ rawPgn: annotated, source: 'pgn', maxGames: 1 });
    expect(reparsed).toHaveLength(1);
    expect(reparsed[0].uciMoves.length).toBe(clubGame.uciMoves.length);

    // Insights ranks Sicilian (Black, 3 blunders, 58.5%) #1 ahead of clean Italian (White, 91.4%)
    const insights = buildReviewInsights([italianClean, sicLeaky]);
    expect(insights).not.toBeNull();
    expect(insights!.totalGames).toBe(2);
    expect(insights!.fromRealGamesOnly).toBe(true);
    expect(insights!.totalBrilliancies).toBe(1);
    expect(insights!.totalBlunders).toBe(3);
    expect(insights!.topLeaks.length).toBeGreaterThanOrEqual(1);
    expect(insights!.topLeaks[0].familyId).toBe('sicilian-defense');
    expect(insights!.topLeaks[0].side).toBe('black');
  });
});
