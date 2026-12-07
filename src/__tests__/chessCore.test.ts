import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { CURATED_OPENING_PUZZLES } from '../data/curatedPuzzles';
import { classifyMove, detectTruePieceSacrifice, evalToWhiteWinChance } from '../engine/moveClassifier';
import { buildRuleCoachFeedback } from '../engine/ruleCoach';
import { computeNextSrsState, extractLineMatchingBranch, extractTrainingLines } from '../engine/srsEngine';
import { getAllCuratedRepertoireKeys, getCuratedRepertoireLines } from '../data/repertoireLines';
import { buildMoveIdeaHint } from '../engine/moveHints';
import { describeMoveChip } from '../components/chess/MoveChipCard';
import { findBookAlternativeInFamily, findBookContinuationsInFamily } from '../engine/trainerJudge';
import { computePuzzleElo, pickAdaptivePuzzle, pickRushPuzzle } from '../engine/puzzleEngine';
import { computeLibraryMasteryMap, computeOpeningMastery } from '../engine/masteryEngine';
import {
  computeTrackMastery,
  getOpponentDeviationsForTrack,
  pickNextIncompleteDeviationId,
} from '../engine/trackMastery';
import { parsePgnGames } from '../engine/gameImporter';
import {
  aggregateOpeningLeaks,
  analyzeGameOpening,
  classifyGameOpening,
  leakToCustomPuzzle,
} from '../engine/gameOpeningAnalyzer';
import {
  buildOpeningBriefing,
  HANDCRAFTED_BRIEFINGS,
  HANDCRAFTED_VARIATION_LESSONS,
} from '../data/openingBriefings';
import {
  buildOpeningTrapLesson,
  getTrapLessonIds,
  HANDCRAFTED_TRAP_LESSONS,
} from '../data/openingTrapLessons';
import { getCoachTrainerSpeech } from '../data/coaches';
import { normalizeSanForLookup, parseSingleMoveSan, resolveMovesInText } from '../components/chess/RichChessText';
import {
  findOpeningFamilyByMoves,
  getMatchingFamiliesForPrefix,
  getRootOpeningData,
  getRootPrefixSummary,
  resolveCrossFamilyMove,
} from '../utils/openingRouter';
import { buildMergedFamilyGraph } from '../utils/graphTreeBuilder';
import {
  buildVisibleHierarchy,
  computeLtrLayout,
  computeTopDownLayout,
} from '../components/explorer/OpeningGraphTree';
import {
  appendTempNode,
  collectLinearChain,
  findNodeByUciPath,
  findNodePathById,
  removeNodeById,
  updateNodeRating,
} from '../utils/treeHelpers';
import {
  buildCatalogEntries,
  DIFFICULTY_BUCKETS,
  filterPackEntries,
  getPaginationRange,
  matchesDifficulty,
  pickGlobalNextUnsolved,
} from '../components/puzzles/puzzleCatalog';
import {
  getDifficultyTier,
  getOpeningDifficulty,
  getOpeningDifficultyMeta,
  OPENING_DIFFICULTY_MAP,
} from '../data/openingDifficulty';
import { formatEvalLabel, uciToSan } from '../utils/chessHelpers';
import { computeMaterialBalance } from '../utils/materialBalance';
import {
  clearLessonCheckpoint,
  clearTrainerCheckpoint,
  loadLessonCheckpoint,
  loadTrainerCheckpoint,
  makeLessonCheckpointKey,
  makeTrainerCheckpointKey,
  saveLessonCheckpoint,
  saveTrainerCheckpoint,
} from '../utils/lessonProgress';
import { formatCountWord } from '../i18n/translations';
import {
  CURATED_PUZZLE_TITLES,
  localizeOpeningName,
  localizeVariationName,
  OPENING_FAMILY_NAMES,
} from '../i18n/openingNames';
import type {
  EngineEval,
  MoveTreeNode,
  OpeningFamilyTree,
  OpeningsIndexPayload,
  PuzzlePackPayload,
  SrsCard,
} from '../types/chess';

describe('Curated Opening Puzzles integrity', () => {
  it('all curated puzzles have legal FENs, correct turn, and matching UCI/SAN solutions', () => {
    expect(CURATED_OPENING_PUZZLES.length).toBeGreaterThanOrEqual(10);

    for (const p of CURATED_OPENING_PUZZLES) {
      const chess = new Chess(p.fen);
      expect(chess.turn() === 'w' ? 'white' : 'black').toBe(p.side);

      const from = p.solutionUci.slice(0, 2);
      const to = p.solutionUci.slice(2, 4);
      const promo = p.solutionUci.length >= 5 ? p.solutionUci[4] : undefined;
      const move = chess.move({ from, to, promotion: promo });
      expect(move, `Illegal solution ${p.solutionUci} in puzzle ${p.id}`).not.toBeNull();
      expect(move?.san).toBe(p.solutionSan);
      expect(uciToSan(p.fen, p.solutionUci)).toBe(p.solutionSan);
    }
  });
});

describe('Move Classifier (Chess.com style)', () => {
  const mkEval = (cp: number, bestMoveUci: string, mate: number | null = null): EngineEval => ({
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    depth: 14,
    cp,
    mate,
    bestMoveUci,
    pvUci: [bestMoveUci],
  });

  it('classifies book moves immediately as book', () => {
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'e2e4',
        beforeEval: mkEval(20, 'e2e4'),
        afterEval: mkEval(20, 'e7e5'),
        isBookMove: true,
      }),
    ).toBe('book');
  });

  it('classifies best, inaccuracy, mistake, and blunder accurately for Black and White', () => {
    expect(evalToWhiteWinChance(0, null)).toBeCloseTo(50, 1);
    expect(
      classifyMove({
        mover: 'black',
        playedUci: 'f8c5',
        beforeEval: mkEval(0, 'g7g5'),
        afterEval: mkEval(180, 'd2d4'),
      }),
    ).toBe('mistake');

    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'f2f3',
        beforeEval: mkEval(30, 'e2e4'),
        afterEval: mkEval(-450, 'd8h4'),
      }),
    ).toBe('blunder');

    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'g5f7',
        beforeEval: mkEval(120, 'g5f7'),
        afterEval: mkEval(150, 'e8f7'),
        isSacrifice: true,
      }),
    ).toBe('brilliant');
  });

  it('never awards fake Brilliant on routine piece moves like 6...Bg7 and only detects genuine sacrifices', () => {
    // Exact screenshot position before 6...Bg7 (1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 g6 5. Nxc6 bxc6 6. Nc3)
    const chessBg7 = new Chess();
    for (const san of ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6', 'Nxc6', 'bxc6', 'Nc3']) {
      chessBg7.move(san);
    }
    const exactBeforeBg7 = chessBg7.fen();

    expect(detectTruePieceSacrifice(exactBeforeBg7, 'f8g7')).toBe(false);
    expect(
      classifyMove({
        mover: 'black',
        playedUci: 'f8g7',
        beforeEval: mkEval(-10, 'f8g7'),
        afterEval: mkEval(-10, 'f1c4'),
        fenBefore: exactBeforeBg7,
      }),
    ).toBe('best');

    // Routine equal trade 5. Nxc6 is NOT a sacrifice
    const chessBeforeTrade = new Chess();
    for (const san of ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'g6']) {
      chessBeforeTrade.move(san);
    }
    expect(detectTruePieceSacrifice(chessBeforeTrade.fen(), 'd4c6')).toBe(false);

    // Fried Liver Knight Sacrifice 6. Nxf7! IS a genuine piece sacrifice (N takes pawn, K takes N -> net -2)
    const friedLiver = new Chess();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5']) {
      friedLiver.move(san);
    }
    expect(detectTruePieceSacrifice(friedLiver.fen(), 'g5f7')).toBe(true);
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'g5f7',
        beforeEval: mkEval(90, 'g5f7'),
        afterEval: mkEval(110, 'e8f7'),
        fenBefore: friedLiver.fen(),
      }),
    ).toBe('brilliant');

    // Routine depth-jitter does NOT falsely trigger Great (!), while a real only-move gap DOES
    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'g1f3',
        beforeEval: mkEval(20, 'g1f3'),
        afterEval: mkEval(110, 'b8c6'),
      }),
    ).toBe('best');

    expect(
      classifyMove({
        mover: 'white',
        playedUci: 'g1f3',
        beforeEval: mkEval(180, 'g1f3'),
        afterEval: mkEval(180, 'b8c6'),
        secondBestEval: mkEval(10, 'd2d4'),
      }),
    ).toBe('great');
  });
});

describe('SRS Scheduler', () => {
  const baseCard: SrsCard = {
    id: 'test-card',
    familyId: 'kings-gambit',
    familyName: "King's Gambit",
    variationId: 'accepted',
    variationName: 'Accepted',
    side: 'white',
    fen: 'rnbqkbnr/pppp1ppp/8/8/4Pp2/8/PPPP2PP/RNBQKBNR w KQkq - 0 3',
    expectedUci: 'g1f3',
    expectedSan: 'Nf3',
    lineMoves: [],
    ease: 2.5,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: 0,
    lastReviewedAt: null,
  };

  it('progresses intervals on consecutive successes and resets on failure', () => {
    const now = 1_700_000_000_000;
    const r1 = computeNextSrsState(baseCard, true, now);
    expect(r1.reps).toBe(1);
    expect(r1.intervalDays).toBe(1);

    const r2 = computeNextSrsState(r1, true, now);
    expect(r2.reps).toBe(2);
    expect(r2.intervalDays).toBe(3);

    const r3 = computeNextSrsState(r2, true, now);
    expect(r3.reps).toBe(3);
    expect(r3.intervalDays).toBeGreaterThan(6);

    const failed = computeNextSrsState(r3, false, now);
    expect(failed.reps).toBe(0);
    expect(failed.lapses).toBe(1);
    expect(failed.ease).toBeLessThan(r3.ease);
  });
});

describe('Tree Helpers & Rule Coach', () => {
  it('appends temp branches, updates ratings, and collects linear chains immutably', () => {
    const n2: MoveTreeNode = { id: 'n2', san: 'Nf3', uci: 'g1f3', fen: 'f2', ply: 5, children: [] };
    const n1: MoveTreeNode = { id: 'n1', san: 'exf4', uci: 'e5f4', fen: 'f1', ply: 4, children: [n2] };
    const roots = [n1];

    const { chain, tailChildren } = collectLinearChain(n1);
    expect(chain.map((c) => c.id)).toEqual(['n1', 'n2']);
    expect(tailChildren).toHaveLength(0);

    const temp: MoveTreeNode = {
      id: 'tmp1',
      san: 'Bc5',
      uci: 'f8c5',
      fen: 'f3',
      ply: 6,
      isTemp: true,
      children: [],
    };
    const updated = appendTempNode(roots, 'n2', temp);
    const rated = updateNodeRating(updated, 'tmp1', 'mistake', 130);
    const path = findNodePathById(rated, 'tmp1');

    expect(path?.map((n) => n.id)).toEqual(['n1', 'n2', 'tmp1']);
    expect(path?.[2].rating).toBe('mistake');
    expect(n2.children).toHaveLength(0); // original immutable
  });

  it('builds localized coach feedback in EN, UK, and RU', () => {
    for (const lang of ['en', 'uk', 'ru'] as const) {
      const fb = buildRuleCoachFeedback({
        lang,
        rating: 'mistake',
        fenBefore: 'rnbqkbnr/pppp1ppp/8/8/4Pp2/5N2/PPPP2PP/RNBQKB1R b KQkq - 1 3',
        fenAfter: 'rnbqk1nr/pppp1ppp/8/2b5/4Pp2/5N2/PPPP2PP/RNBQKB1R w KQkq - 1 4',
        playedSan: 'Bc5',
        playedUci: 'f8c5',
        beforeEval: { fen: '', depth: 12, cp: 0, mate: null, bestMoveUci: 'g7g5', pvUci: ['g7g5'] },
        afterEval: { fen: '', depth: 12, cp: 140, mate: null, bestMoveUci: 'd2d4', pvUci: ['d2d4'] },
      });
      expect(fb.headline).toContain('Bc5');
      expect(fb.message.length).toBeGreaterThan(10);
      expect(fb.bestSan).toBe('g5');
    }
    expect(formatEvalLabel(135, null)).toBe('+1.4');
    expect(formatEvalLabel(0, 3)).toBe('+M3');
    expect(formatCountWord('ru', 1, 'variations')).toBe('1 вариация');
    expect(formatCountWord('ru', 3, 'variations')).toBe('3 вариации');
    expect(formatCountWord('ru', 24, 'variations')).toBe('24 вариации');
    expect(formatCountWord('ru', 18, 'variations')).toBe('18 вариаций');
    expect(formatCountWord('ru', 31, 'lines')).toBe('31 линия');
    expect(formatCountWord('ru', 22, 'lines')).toBe('22 линии');
    expect(formatCountWord('ru', 137, 'lines')).toBe('137 линий');
    expect(formatCountWord('uk', 2, 'variations')).toBe('2 варіації');
    expect(formatCountWord('en', 1, 'lines')).toBe('1 line');
  });
});

describe('Generated ECO Opening Dataset', () => {
  it('contains verified families and King\'s Gambit / Sicilian / Italian trees', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;
    expect(index.totalLines).toBeGreaterThan(3000);
    expect(index.totalFamilies).toBeGreaterThan(80);

    for (const famId of ['kings-gambit', 'sicilian-defense', 'italian-game']) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${famId}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;
      expect(tree.variations.length).toBeGreaterThanOrEqual(3);
      expect(() => new Chess(tree.rootFen)).not.toThrow();
    }
  });

  it('has 100% RU and UK localization for all 108 opening families, curated puzzles, and key variations', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;

    for (const fam of index.families) {
      const dict = OPENING_FAMILY_NAMES[fam.id];
      expect(dict, `Missing RU/UK opening translation for family "${fam.id}" (${fam.name})`).toBeDefined();
      expect(dict.ru.length).toBeGreaterThan(2);
      expect(dict.uk.length).toBeGreaterThan(2);
      expect(localizeOpeningName(fam.id, fam.name, 'en')).toBe(fam.name);
      expect(localizeOpeningName(fam.id, fam.name, 'ru')).toBe(dict.ru);
      expect(localizeOpeningName(fam.id, fam.name, 'uk')).toBe(dict.uk);
    }

    for (const p of CURATED_OPENING_PUZZLES) {
      expect(CURATED_PUZZLE_TITLES[p.id], `Missing RU/UK puzzle title for ${p.id}`).toBeDefined();
    }

    expect(localizeVariationName('Accepted', 'ru')).toBe('Принятый');
    expect(localizeVariationName('Accepted', 'uk')).toBe('Прийнятий');
    expect(localizeVariationName('Dragon Variation', 'ru')).toBe('Вариант дракона');
    expect(localizeVariationName("Bishop's Gambit, Bledow Variation", 'ru')).toBe('Гамбит слона, Вариант Бледова');
    expect(localizeVariationName('Nimzowitsch System', 'ru')).toBe('Система Нимцовича');
    expect(localizeVariationName('Nimzowitsch System', 'uk')).toBe('Система Німцовича');
    expect(localizeVariationName('Knight Attack', 'ru')).toBe('Атака коня');
    expect(localizeVariationName('Traxler Counterattack', 'ru')).toBe('Контратака Тракслера');
    expect(localizeVariationName('Hungarian Defense', 'uk')).toBe('Угорський захист');
  });

  it('guarantees zero ECO transposition ply bugs or illegal root children across all 108 opening trees', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;
    let totalVariations = 0;

    for (const fam of index.families) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${fam.id}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;
      const expectedChildPly = tree.rootMoves.length + 1;

      for (const v of tree.variations) {
        totalVariations++;
        for (const rootChild of v.tree) {
          expect(
            rootChild.ply,
            `Ply mismatch in ${fam.id}/${v.id} (${rootChild.san}): expected ${expectedChildPly}, got ${rootChild.ply}`,
          ).toBe(expectedChildPly);

          const chess = new Chess(tree.rootFen);
          const m = chess.move({
            from: rootChild.uci.slice(0, 2),
            to: rootChild.uci.slice(2, 4),
            promotion: rootChild.uci.length >= 5 ? rootChild.uci[4] : undefined,
          });
          expect(
            m,
            `Illegal root child ${rootChild.san} (${rootChild.uci}) under rootFen of ${fam.id}/${v.id}`,
          ).not.toBeNull();
          expect(m?.san).toBe(rootChild.san);
        }
      }
    }

    expect(totalVariations).toBeGreaterThanOrEqual(900);
  });
});

describe('Trainer Hints & Book Alternative Detection', () => {
  it('generates non-spoiler conceptual move ideas, entry guidance, and concrete threat-defense clues', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    for (const lang of ['en', 'uk', 'ru'] as const) {
      const h = buildMoveIdeaHint(startFen, 'e2e4', lang);
      expect(h.idea.length).toBeGreaterThan(15);
      expect(h.idea).not.toContain('e4'); // never spoils exact square!
      expect(h.pieceNudge.length).toBeGreaterThan(10);
    }

    // Castling clue
    const castleFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const castleHint = buildMoveIdeaHint(castleFen, 'e1g1', 'ru');
    expect(castleHint.idea.toLowerCase()).toContain('корол');

    // Variation entry step explicitly teaches how to enter the variation cleanly (capture vs push)
    const beforeAdvanceFen = 'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3';
    const entryHint = buildMoveIdeaHint(beforeAdvanceFen, 'e4e5', 'ru', {
      isEntryStep: true,
      variationLabel: 'Закрытый вариант (e5)',
    });
    expect(entryHint.isEntryMove).toBe(true);
    expect(entryHint.idea).toContain('Закрытый вариант (e5)');
    expect(entryHint.entrySan).toBe('e5');
    expect(entryHint.entryUci).toBe('e4e5');

    // Smith-Morra capture (1. e4 c5 2. d4 -> 2...cxd4) says capture (not push!) & builds readable MoveChipInfo
    const beforeCxd4Fen = 'rnbqkbnr/pp1ppppp/8/2p5/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2';
    const morraEntry = buildMoveIdeaHint(beforeCxd4Fen, 'c5d4', 'ru', {
      isEntryStep: true,
      variationLabel: 'Гамбит Морра (принятый)',
    });
    expect(morraEntry.idea).toContain('забери');
    expect(morraEntry.idea).not.toContain('(cxd4)');

    const chipCxd4 = describeMoveChip(beforeCxd4Fen, 'c5d4', 'ru');
    expect(chipCxd4).toMatchObject({
      side: 'black',
      piece: 'p',
      from: 'c5',
      to: 'd4',
      san: 'cxd4',
      isCapture: true,
      actionLabel: 'Пешка берёт',
    });

    const chipCastle = describeMoveChip(castleFen, 'e1g1', 'ru');
    expect(chipCastle?.isCastleShort).toBe(true);
    expect(chipCastle?.actionLabel).toBe('Короткая рокировка');

    // French Advance (1. e4 e6 2. d4 d5 3. e5 c5): 4. c3 specifically detects attack on d4 after c5!
    const frenchAdvanceAfterC5 = 'rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4';
    const defenseHintRu = buildMoveIdeaHint(frenchAdvanceAfterC5, 'c2c3', 'ru', { prevOpponentSan: 'c5' });
    expect(defenseHintRu.idea).toContain('d4');
    expect(defenseHintRu.idea).toContain('c5');
    expect(defenseHintRu.idea).toContain('пешкой');
    expect(defenseHintRu.idea).not.toContain('c3'); // concrete clue without spoiling the exact move square!

    // Sub-branch extraction inside French Advance (4. Nf3 Nimzowitsch System) works directly!
    const frPath = path.resolve(process.cwd(), 'public/data/trees/french-defense.json');
    const fr = JSON.parse(fs.readFileSync(frPath, 'utf8')) as OpeningFamilyTree;
    const advVar = fr.variations.find((v) => v.id === 'advance-variation');
    expect(advVar).toBeDefined();
    if (advVar) {
      const nimzoLine = extractLineMatchingBranch(
        fr,
        advVar,
        ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5'],
        'g1f3',
      );
      expect(nimzoLine).not.toBeNull();
      expect(nimzoLine?.[6].san).toBe('Nf3');
      expect((nimzoLine?.length ?? 0)).toBeGreaterThanOrEqual(8);
    }
  });

  it('recognizes valid book alternatives across variations without mislabeling them as mistakes', () => {
    const kgPath = path.resolve(process.cwd(), 'public/data/trees/kings-gambit.json');
    const kg = JSON.parse(fs.readFileSync(kgPath, 'utf8')) as OpeningFamilyTree;

    // At King's Gambit root (1. e4 e5 2. f4), 2...Bc5 (Declined) & 2...d5 (Falkbeer) are book!
    const declined = findBookAlternativeInFamily(kg, kg.rootFen, 'f8c5');
    expect(declined?.variationId).toBe('declined');

    const falkbeer = findBookAlternativeInFamily(kg, kg.rootFen, 'd7d5');
    expect(falkbeer?.variationId).toBe('falkbeer-countergambit');

    // After 2...exf4, 3. Bc4 is a real book alternative (Bishop's Gambit), while 3. h3 is off-book
    const acceptedNode = kg.variations.find((v) => v.id === 'accepted')?.tree[0];
    expect(acceptedNode).toBeDefined();
    if (acceptedNode) {
      const bishopAlt = findBookAlternativeInFamily(kg, acceptedNode.fen, 'f1c4');
      expect(bishopAlt).not.toBeNull();
      const weirdMove = findBookAlternativeInFamily(kg, acceptedNode.fen, 'h2h3');
      expect(weirdMove).toBeNull();

      const continuations = findBookContinuationsInFamily(kg, acceptedNode.fen);
      expect(continuations.length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe('Verified Lichess CC0 Puzzle Pack & Adaptive Elo / Rush Engine', () => {
  it('validates all 500 puzzles in public/data/puzzles-pack.json for full move-chain legality', () => {
    const packPath = path.resolve(process.cwd(), 'public/data/puzzles-pack.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8')) as PuzzlePackPayload;

    expect(pack.puzzles.length).toBe(500);
    let multiMove = 0;
    let positional = 0;

    for (const p of pack.puzzles) {
      expect(p.rating).toBeGreaterThanOrEqual(800);
      expect(p.rating).toBeLessThanOrEqual(2400);
      expect(p.themes.length).toBeGreaterThanOrEqual(1);

      const chess = new Chess(p.setupFen);
      const blunder = chess.move({
        from: p.blunderUci.slice(0, 2),
        to: p.blunderUci.slice(2, 4),
        promotion: p.blunderUci.length >= 5 ? p.blunderUci[4] : undefined,
      });
      expect(blunder, `Illegal blunder ${p.blunderUci} in ${p.id}`).not.toBeNull();
      expect(chess.fen()).toBe(p.fen);
      expect(chess.turn() === 'w' ? 'white' : 'black').toBe(p.side);

      expect(p.solutionMoves.length).toBeGreaterThanOrEqual(1);
      if (p.solutionMoves.length >= 3) multiMove++;
      if (p.themes.includes('positional')) positional++;

      for (const uci of p.solutionMoves) {
        const m = chess.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length >= 5 ? uci[4] : undefined,
        });
        expect(m, `Illegal solution move ${uci} in ${p.id}`).not.toBeNull();
      }
    }

    expect(multiMove).toBeGreaterThanOrEqual(450);
    expect(positional).toBeGreaterThanOrEqual(180);
  });

  it('computes bounded Elo deltas and escalates Rush puzzle difficulty smoothly', () => {
    const win = computePuzzleElo(1200, 1400, true);
    expect(win.delta).toBeGreaterThan(10);
    expect(win.newRating).toBe(1200 + win.delta);

    const loss = computePuzzleElo(1200, 1000, false);
    expect(loss.delta).toBeLessThan(-10);
    expect(loss.newRating).toBeGreaterThanOrEqual(800);

    const packPath = path.resolve(process.cwd(), 'public/data/puzzles-pack.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8')) as PuzzlePackPayload;

    const adaptive = pickAdaptivePuzzle({
      pool: pack.puzzles,
      targetRating: 1500,
      solvedIds: new Set(),
      recentIds: new Set(),
      familyFilter: 'all',
      themeFilter: 'positional',
    });
    expect(adaptive).not.toBeNull();
    expect(adaptive?.themes).toContain('positional');

    const rushEasy = pickRushPuzzle(pack.puzzles, 0, new Set());
    const rushHard = pickRushPuzzle(pack.puzzles, 20, new Set());
    expect(rushEasy).not.toBeNull();
    expect(rushHard).not.toBeNull();
    expect((rushHard?.rating ?? 0)).toBeGreaterThan((rushEasy?.rating ?? 0) + 600);
  });

  it('routes first moves played directly on the board to the right opening family via Root Opening Trie', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;
    const { trie } = getRootOpeningData(index.families);

    expect(trie.length).toBeGreaterThanOrEqual(4);
    expect(trie[0].san).toBe('e4');
    // Root crossroads must carry canonical umbrella labels, never sub-defenses like Rat Defense or London System
    expect(trie[0].familyId).toBe('kings-pawn-game');
    const d4TrieNode = trie.find((n) => n.uci === 'd2d4');
    expect(d4TrieNode?.familyId).toBe('queens-pawn-game');

    // First moves & shared crossroads MUST stay in the trie (never hijack 1. e4 -> Rat Defense or 1. d4 -> London!)
    expect(findOpeningFamilyByMoves(index.families, ['e2e4'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['d2d4'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['e2e4', 'e7e5'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['e2e4', 'e7e5', 'g1f3'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'g8f6'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'g8f6', 'c2c4'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'g8f6', 'c2c4', 'e7e6'])).toBeNull();
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'g8f6', 'c2c4', 'g7g6'])).toBeNull();

    expect(findOpeningFamilyByMoves(index.families, ['c2c4'])?.id).toBe('english-opening');
    expect(findOpeningFamilyByMoves(index.families, ['e2e4', 'c7c5'])?.id).toBe('sicilian-defense');
    expect(findOpeningFamilyByMoves(index.families, ['e2e4', 'e7e5', 'f2f4'])?.id).toBe('kings-gambit');
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'd7d5', 'c2c4'])?.id).toBe('queens-gambit');
    expect(findOpeningFamilyByMoves(index.families, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'])?.id).toBe('ruy-lopez');
    expect(findOpeningFamilyByMoves(index.families, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'])?.id).toBe('italian-game');
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3'])?.id).toBe('kings-indian-defense');
    expect(findOpeningFamilyByMoves(index.families, ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4'])?.id).toBe('nimzo-indian-defense');

    // Cross-family transitions rescue users out of 1-ply families (e.g. Rat Defense -> 1...e5 -> 2. f4 King's Gambit!)
    expect(resolveCrossFamilyMove(index.families, ['e2e4', 'e7e5'], 'rat-defense')).toEqual({
      kind: 'trie',
      ucis: ['e2e4', 'e7e5'],
    });
    const kgTransition = resolveCrossFamilyMove(index.families, ['e2e4', 'e7e5', 'f2f4'], 'rat-defense');
    expect(kgTransition?.kind).toBe('family');
    if (kgTransition?.kind === 'family') {
      expect(kgTransition.family.id).toBe('kings-gambit');
    }
    const grunfeldTransition = resolveCrossFamilyMove(
      index.families,
      ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'd7d5'],
      'kings-indian-defense',
    );
    expect(grunfeldTransition?.kind).toBe('family');
    if (grunfeldTransition?.kind === 'family') {
      expect(grunfeldTransition.family.id).toBe('grunfeld-defense');
    }
    // Truly off-book moves still return null for live Stockfish evaluation
    expect(resolveCrossFamilyMove(index.families, ['e2e4', 'c7c5', 'a2a4'], 'sicilian-defense')).toBeNull();
  });

  it('merges Sicilian variations without duplicate moves, tracks deep off-book branches cleanly, and guarantees zero card overlaps', () => {
    const sicPath = path.resolve(process.cwd(), 'public/data/trees/sicilian-defense.json');
    const sic = JSON.parse(fs.readFileSync(sicPath, 'utf8')) as OpeningFamilyTree;

    const workingTrees: Record<string, MoveTreeNode[]> = {};
    for (const v of sic.variations) {
      workingTrees[v.id] = v.tree;
    }

    // Find a variation starting with 2. d4 and append an off-book 5-ply user chain:
    // 1. e4 c5 2. d4 d5 3. dxc5 e5 4. exd5 Bxc5
    const d4Var = sic.variations.find((v) => findNodeByUciPath(v.tree, ['d2d4']));
    expect(d4Var).toBeDefined();
    const d4Node = d4Var ? findNodeByUciPath(d4Var.tree, ['d2d4']) : null;
    expect(d4Node).not.toBeNull();

    const chess = new Chess(d4Node!.fen);
    const offBookSans = ['d5', 'dxc5', 'e5', 'exd5', 'Bxc5'];
    let parentId = d4Node!.id;
    const activePath: MoveTreeNode[] = [d4Node!];
    let updatedRoots = workingTrees[d4Var!.id];

    for (let i = 0; i < offBookSans.length; i++) {
      const m = chess.move(offBookSans[i]);
      expect(m).not.toBeNull();
      const tempNode: MoveTreeNode = {
        id: `temp_${i}`,
        san: m!.san,
        uci: `${m!.from}${m!.to}`,
        fen: chess.fen(),
        ply: d4Node!.ply + i + 1,
        isTemp: true,
        rating: i === offBookSans.length - 1 ? 'best' : 'good',
        children: [],
      };
      updatedRoots = appendTempNode(updatedRoots, parentId, tempNode);
      parentId = tempNode.id;
      activePath.push(tempNode);
    }
    workingTrees[d4Var!.id] = updatedRoots;

    const { graphRoot, graphActiveId, graphActivePathIds } = buildMergedFamilyGraph({
      family: sic,
      workingTrees,
      activeVarId: d4Var!.id,
      activeNodePath: activePath,
      lang: 'ru',
      startLabel: 'Старт',
    });

    // 1. Under 1...c5, every move UCI (2. Nf3, 2. Nc3, 2. d4, ...) must appear AT MOST ONCE!
    const c5Node = graphRoot.children[0]?.children[0];
    expect(c5Node?.san).toBe('c5');
    const secondMoveUcis = c5Node!.children.map((c) => c.uci);
    expect(new Set(secondMoveUcis).size).toBe(secondMoveUcis.length);
    expect(secondMoveUcis.filter((u) => u === 'g1f3')).toHaveLength(1);
    expect(secondMoveUcis.filter((u) => u === 'b1c3')).toHaveLength(1);
    expect(secondMoveUcis).toContain('d2d4');

    // 2. Active ID must point to the exact tip (4...Bxc5), and layout must stay readable (< 35 visible nodes)
    expect(graphActiveId).toBe('g:e2e4>c7c5>d2d4>d7d5>d4c5>e7e5>e4d5>f8c5');

    const hierarchy = buildVisibleHierarchy(
      graphRoot,
      graphActiveId,
      graphActivePathIds,
      new Set(),
      new Set(),
      false,
    );
    const { nodes } = computeTopDownLayout(hierarchy);

    // Every single move of the active off-book chain must be visible!
    const visibleIds = new Set(nodes.map((n) => n.id));
    expect(visibleIds.size).toBe(nodes.length); // 100% unique IDs!
    expect(visibleIds.has(graphActiveId)).toBe(true);
    expect(nodes.find((n) => n.id === graphActiveId)?.isActive).toBe(true);
    expect(nodes.length).toBeLessThan(35);

    // 3. Mathematical invariant: ZERO overlapping bounding boxes at ANY depth!
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
        const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlapX && overlapY, `Overlap between ${a.id} and ${b.id}`).toBe(false);
      }
    }
  });
});

describe('Opening Briefings & 4-Pillar Mastery Engine', () => {
  it('validates all handcrafted Top-20+ briefings and all 108 auto-briefings with chess.js legality', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;

    expect(Object.keys(HANDCRAFTED_BRIEFINGS).length).toBeGreaterThanOrEqual(20);

    for (const fam of index.families) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${fam.id}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;

      const resolved = buildOpeningBriefing(tree, 'ru');
      expect(resolved.steps.length).toBeGreaterThanOrEqual(3);

      for (const step of resolved.steps) {
        const chess = new Chess(step.fen);
        if (step.kind === 'move_challenge') {
          expect(step.acceptedUcis?.length ?? 0, `No accepted UCI in ${fam.id}`).toBeGreaterThan(0);
          for (const uci of step.acceptedUcis ?? []) {
            const c = new Chess(step.fen);
            const m = c.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci.length >= 5 ? uci[4] : undefined,
            });
            expect(m, `Illegal briefing move ${uci} in ${fam.id}`).not.toBeNull();
          }
          // Handcrafted briefings must challenge the opening's own side!
          if (resolved.handcrafted) {
            expect(chess.turn() === 'w' ? 'white' : 'black', `Wrong turn in ${fam.id}`).toBe(resolved.side);
          }
        }
      }
    }

    // Validate all variation- and side-specific animated interactive storyboards (e.g. Sicilian Dragon Black & White)
    expect(Object.keys(HANDCRAFTED_VARIATION_LESSONS).length).toBeGreaterThanOrEqual(2);
    for (const [key, spec] of Object.entries(HANDCRAFTED_VARIATION_LESSONS)) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${spec.familyId}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;
      for (const lang of ['en', 'uk', 'ru'] as const) {
        const resolved = buildOpeningBriefing(tree, lang, {
          variationId: spec.variationId,
          side: spec.side,
        });
        expect(resolved.steps.length, `Too few steps in ${key}`).toBeGreaterThanOrEqual(3);
        expect(['intro', 'move_challenge']).toContain(resolved.steps[0].kind);
        expect(
          (resolved.steps[0].narratorText ?? resolved.steps[0].prompt ?? '').length,
        ).toBeGreaterThan(20);
        for (let sIdx = 0; sIdx < resolved.steps.length; sIdx++) {
          const step = resolved.steps[sIdx];
          const chess = new Chess(step.fen);
          if (step.animMoves && step.animStartFen) {
            const animC = new Chess(step.animStartFen);
            for (const am of step.animMoves) {
              const m = animC.move({ from: am.from, to: am.to });
              expect(m, `Illegal animMove ${am.san} in ${key}`).not.toBeNull();
              expect(animC.fen()).toBe(am.fen);
            }
          }
          if (step.proofDemo) {
            const proofC = new Chess(step.proofDemo.startFen);
            for (const pm of step.proofDemo.moves) {
              const m = proofC.move({ from: pm.from, to: pm.to });
              expect(m, `Illegal proofDemo move ${pm.san} in ${key}`).not.toBeNull();
              expect(proofC.fen()).toBe(pm.fen);
            }
          }
          if (step.deepDives) {
            for (const dd of step.deepDives) {
              expect(dd.question.length).toBeGreaterThan(8);
              expect(dd.answer.length).toBeGreaterThan(20);
              if (dd.proofDemo) {
                const proofC = new Chess(dd.proofDemo.startFen);
                for (const pm of dd.proofDemo.moves) {
                  const m = proofC.move({ from: pm.from, to: pm.to });
                  expect(m, `Illegal deepDive proof move ${pm.san} in ${key}`).not.toBeNull();
                  expect(proofC.fen()).toBe(pm.fen);
                }
              }
            }
          }
          if (step.kind === 'move_challenge') {
            expect(chess.turn() === 'w' ? 'white' : 'black', `Wrong turn in ${key}`).toBe(spec.side);
            for (const uci of step.acceptedUcis ?? []) {
              const c = new Chess(step.fen);
              const m = c.move({
                from: uci.slice(0, 2),
                to: uci.slice(2, 4),
                promotion: uci.length >= 5 ? uci[4] : undefined,
              });
              expect(m, `Illegal move ${uci} in ${key}`).not.toBeNull();
            }
            if (step.afterSolveMoves?.length && step.acceptedUcis?.[0]) {
              const afterC = new Chess(step.fen);
              const first = step.acceptedUcis[0];
              afterC.move({
                from: first.slice(0, 2),
                to: first.slice(2, 4),
                promotion: first.length >= 5 ? first[4] : undefined,
              });
              for (const am of step.afterSolveMoves) {
                const m = afterC.move({ from: am.from, to: am.to });
                expect(m, `Illegal afterSolveMove ${am.san} in ${key}`).not.toBeNull();
                expect(afterC.fen()).toBe(am.fen);
              }
              // Every autoAdvance step must land seamlessly on the exact next step's FEN!
              if (step.autoAdvance && sIdx + 1 < resolved.steps.length) {
                expect(
                  afterC.fen(),
                  `autoAdvance step ${sIdx} FEN mismatch with next step in ${key}`,
                ).toBe(resolved.steps[sIdx + 1].fen);
              }
            }
          }
        }
      }
    }

    // Validate all dedicated Coach-guided Opening Trap Lessons (Stage 3: e.g. Sicilian Dragon 5 Multi-Move Traps)
    expect(Object.keys(HANDCRAFTED_TRAP_LESSONS).length).toBeGreaterThanOrEqual(1);
    for (const [key, spec] of Object.entries(HANDCRAFTED_TRAP_LESSONS)) {
      const ids = getTrapLessonIds(spec.familyId, spec.variationId, spec.side);
      expect(ids.length, `Expected 5 trap IDs in ${key}`).toBe(5);
      for (const lang of ['en', 'uk', 'ru'] as const) {
        const lesson = buildOpeningTrapLesson(spec.familyId, spec.variationId, spec.side, lang);
        expect(lesson, `Trap lesson missing for ${key}`).not.toBeNull();
        expect(lesson!.steps.length).toBeGreaterThanOrEqual(10);
        const chapters = new Set(lesson!.steps.map((s) => s.chapter).filter(Boolean));
        expect(chapters.size, `Expected 5 distinct trap chapters in ${key}`).toBe(5);

        for (let idx = 0; idx < lesson!.steps.length; idx++) {
          const step = lesson!.steps[idx];
          expect(step.kind).toBe('move_challenge');
          const c = new Chess(step.fen);
          expect(c.turn() === 'w' ? 'white' : 'black', `Wrong trap turn in ${key}`).toBe(spec.side);
          expect(step.acceptedUcis?.length ?? 0).toBeGreaterThan(0);
          let fenAfterChain = step.fen;
          for (const uci of step.acceptedUcis ?? []) {
            const testC = new Chess(step.fen);
            const mv = testC.move({
              from: uci.slice(0, 2),
              to: uci.slice(2, 4),
              promotion: uci.length >= 5 ? uci[4] : undefined,
            });
            expect(mv, `Illegal trap solution ${uci} in ${key}`).not.toBeNull();
            fenAfterChain = testC.fen();
          }
          if (step.afterSolveMoves && step.afterSolveMoves.length > 0) {
            // IRONCLAD RULE: Never auto-play the user's own moves in traps — only 1 opponent reply max!
            expect(
              step.afterSolveMoves.length,
              `Trap step "${step.title}" in ${key} must not auto-play user moves (max 1 opponent reply)`,
            ).toBe(1);
            const afterC = new Chess(fenAfterChain);
            for (const am of step.afterSolveMoves) {
              const amSide = am.ply % 2 === 1 ? 'white' : 'black';
              expect(amSide, `afterSolveMove ${am.san} must belong to opponent`).not.toBe(spec.side);
              expect(
                afterC.move({ from: am.from, to: am.to }),
                `Illegal trap afterSolve move ${am.san} in ${key}`,
              ).not.toBeNull();
              expect(afterC.fen()).toBe(am.fen);
            }
            fenAfterChain = afterC.fen();
          }
          // IRONCLAD RULE: No fake Brilliant (!!) on routine captures like Nxd4 or Rxc4
          if (step.solvedRating === 'brilliant') {
            expect(
              ['Bf5', 'Bxc3', 'Rxc3'].includes(step.canonicalSan ?? ''),
              `Only genuine sacrifices may be rated brilliant (got ${step.canonicalSan})`,
            ).toBe(true);
          }
          // Verify seamless FEN handoff within each multi-move trap chapter!
          const next = lesson!.steps[idx + 1];
          if (next && next.chapter && next.chapter === step.chapter) {
            expect(
              next.fen,
              `Seamless FEN mismatch inside "${step.chapter}" between step ${idx + 1} and ${idx + 2}`,
            ).toBe(fenAfterChain);
          }
          if (step.proofDemo) {
            const proofC = new Chess(step.proofDemo.startFen);
            for (const pm of step.proofDemo.moves) {
              expect(
                proofC.move({ from: pm.from, to: pm.to }),
                `Illegal trap proof move ${pm.san} in ${key}`,
              ).not.toBeNull();
            }
          }
        }

        // Verify Trap 4 fast-forwards from Dragon tabiya BEFORE the rook bait, doesn't spoil key sacrifices, and ends in checkmate
        const trap4Steps = lesson!.steps.filter((s) =>
          /(?:Trap|Пастка|Ловушка)\s+4\b/u.test(s.chapter ?? ''),
        );
        if (trap4Steps.length > 0) {
          expect(trap4Steps[0].canonicalSan).toBe('Qc7');
          expect(trap4Steps[0].animMoves?.length ?? 0).toBeGreaterThanOrEqual(10);
          expect(trap4Steps[1].canonicalSan).toBe('Bf5');
          expect(trap4Steps[1].solvedRating).toBe('brilliant');
          expect(trap4Steps[3].canonicalSan).toBe('Bxc3');
          expect(trap4Steps[3].solvedRating).toBe('brilliant');

          const checkSpoiler = (step: typeof trap4Steps[number], sq: string) => {
            const re = new RegExp(`\\b${sq}\\b`, 'i');
            expect(re.test(step.prompt ?? ''), `Trap 4 prompt spoiled ${sq}: ${step.prompt}`).toBe(false);
            for (const line of Object.values(step.voiceByCoach ?? {})) {
              expect(re.test(line ?? ''), `Trap 4 coach voice spoiled ${sq}: ${line}`).toBe(false);
            }
          };
          checkSpoiler(trap4Steps[0], 'c7');
          checkSpoiler(trap4Steps[1], 'f5');
          checkSpoiler(trap4Steps[3], 'c3');

          const mateStep = trap4Steps[trap4Steps.length - 1];
          const mateC = new Chess(mateStep.fen);
          const mateUci = mateStep.acceptedUcis![0];
          mateC.move({ from: mateUci.slice(0, 2), to: mateUci.slice(2, 4) });
          expect(mateC.isCheckmate()).toBe(true);
        }
      }
    }

    // Validate RichChessText Cyrillic/English SAN parsing and guarantee clean human titles in storyboards & traps
    expect(normalizeSanForLookup('14...Лxc3!!')).toBe('Rxc3');
    expect(normalizeSanForLookup('14...Тxc3!!')).toBe('Rxc3');
    expect(normalizeSanForLookup('6...Кg4??')).toBe('Ng4');
    expect(normalizeSanForLookup('7. Сb5+!')).toBe('Bb5');
    expect(normalizeSanForLookup('10. 0-0-0')).toBe('O-O-O');
    expect(normalizeSanForLookup('3...cxd4')).toBe('cxd4');
    expect(parseSingleMoveSan('3...cxd4')?.piece).toBe('p');
    expect(parseSingleMoveSan('14...Лxc3!!')?.annotation).toBe('!!');
    expect(parseSingleMoveSan('14...Лxc3!!')?.piece).toBe('r');

    const rawMoveInTitleRe = /(?:\d+\.{1,3}\s*[a-hNBRQKКСЛФТ0O]|cxd4|Ng4|Bg7|Rxc3|Qxa8|Qd2)/u;
    for (const [key, spec] of Object.entries(HANDCRAFTED_VARIATION_LESSONS)) {
      for (const step of spec.steps) {
        for (const lang of ['en', 'uk', 'ru'] as const) {
          expect(
            rawMoveInTitleRe.test(step.title[lang]),
            `Raw move notation found in storyboard title "${step.title[lang]}" (${key})`,
          ).toBe(false);
          if ('proof' in step && step.proof) {
            expect(
              rawMoveInTitleRe.test(step.proof.label[lang]),
              `Raw move notation found in proof label "${step.proof.label[lang]}" (${key})`,
            ).toBe(false);
          }
        }
      }
    }
    for (const [key, spec] of Object.entries(HANDCRAFTED_TRAP_LESSONS)) {
      for (const trap of spec.traps) {
        for (const lang of ['en', 'uk', 'ru'] as const) {
          expect(
            rawMoveInTitleRe.test(trap.title[lang]),
            `Raw move notation found in trap title "${trap.title[lang]}" (${key})`,
          ).toBe(false);
          if (trap.proof) {
            expect(
              rawMoveInTitleRe.test(trap.proof.label[lang]),
              `Raw move notation found in trap proof label "${trap.proof.label[lang]}" (${key})`,
            ).toBe(false);
          }
        }
      }
    }

    // Validate coach trainer speech helper across all 4 coaches and 3 languages
    for (const cid of ['mikhail', 'borg', 'lera', 'flencher'] as const) {
      for (const lang of ['en', 'uk', 'ru'] as const) {
        expect(
          getCoachTrainerSpeech(cid, 'correct', lang).length,
          `Missing correct speech for ${cid}/${lang}`,
        ).toBeGreaterThan(5);
        expect(
          getCoachTrainerSpeech(cid, 'sparring_slip', lang).length,
          `Missing sparring_slip speech for ${cid}/${lang}`,
        ).toBeGreaterThan(5);
      }
    }
  });

  it('computes honest 25/20/20/35 mastery scores, capping local prep at 65% and unlocking 100% with real games', () => {
    const sicPath = path.resolve(process.cwd(), 'public/data/trees/sicilian-defense.json');
    const sic = JSON.parse(fs.readFileSync(sicPath, 'utf8')) as OpeningFamilyTree;
    const packPath = path.resolve(process.cwd(), 'public/data/puzzles-pack.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8')) as PuzzlePackPayload;

    // 1. Fresh user: 0%, nextStep = briefing, realGames locked
    const empty = computeOpeningMastery({
      family: sic,
      briefing: null,
      srsCards: [],
      sparringResults: [],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: new Set(),
      savedPuzzles: [],
      analyzedGames: [],
    });
    expect(empty.totalPercent).toBe(0);
    expect(empty.pillars.realGames.locked).toBe(true);
    expect(empty.nextStep.kind).toBe('briefing');

    // 2. Maxed local prep (briefing + mastered SRS across top 8 vars + 2x100% sparring + 5 solved puzzles), 0 real games -> strictly 65%
    const top8 = [...sic.variations].sort((a, b) => b.lineCount - a.lineCount).slice(0, 8);
    const masteredSrs: SrsCard[] = top8.flatMap((v) =>
      [0, 1].map((idx) => ({
        id: `${sic.id}::${v.id}::${idx}`,
        familyId: sic.id,
        familyName: sic.name,
        variationId: v.id,
        variationName: v.name,
        side: 'black' as const,
        fen: sic.rootFen,
        expectedUci: 'c7c5',
        expectedSan: 'c5',
        lineMoves: [],
        ease: 2.5,
        intervalDays: 6,
        reps: 3,
        lapses: 0,
        dueAt: Date.now() + 86400_000,
        lastReviewedAt: Date.now(),
      })),
    );
    const sicPuzzleIds = new Set(pack.puzzles.filter((p) => p.familyId === sic.id).slice(0, 5).map((p) => p.id));

    const localMax = computeOpeningMastery({
      family: sic,
      briefing: { familyId: sic.id, completedAt: Date.now(), quizScore: 2, quizTotal: 2 },
      srsCards: masteredSrs,
      sparringResults: [
        { id: 's1', familyId: sic.id, side: 'black', style: 'club', accuracy: 96, movesPlayed: 8, punishedBlunders: 1, completedAt: Date.now() },
        { id: 's2', familyId: sic.id, side: 'black', style: 'traps', accuracy: 95, movesPlayed: 8, punishedBlunders: 1, completedAt: Date.now() },
      ],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: sicPuzzleIds,
      savedPuzzles: [],
      analyzedGames: [],
    });
    expect(localMax.localPercent).toBe(65);
    expect(localMax.totalPercent).toBe(65);
    expect(localMax.pillars.realGames.locked).toBe(true);
    expect(localMax.nextStep.kind).toBe('review');

    // 3. Adding 10 strong real games unlocks full 35% battle pillar -> 100%!
    const realGames = Array.from({ length: 10 }, (_, i) => ({
      id: `g-${i}`,
      source: 'lichess' as const,
      playedAt: Date.now() - i * 1000,
      playerSide: 'black' as const,
      opponentName: `opp${i}`,
      result: 'win' as const,
      familyId: sic.id,
      familyName: sic.name,
      pgn: '1. e4 c5',
      openingAccuracy: 98,
      openingEvalCp: 80,
      mistakesCount: 0,
      blundersCount: 0,
      analyzedAt: Date.now(),
    }));

    const fullMastery = computeOpeningMastery({
      family: sic,
      briefing: { familyId: sic.id, completedAt: Date.now(), quizScore: 2, quizTotal: 2 },
      srsCards: masteredSrs,
      sparringResults: [
        { id: 's1', familyId: sic.id, side: 'black', style: 'club', accuracy: 96, movesPlayed: 8, punishedBlunders: 1, completedAt: Date.now() },
        { id: 's2', familyId: sic.id, side: 'black', style: 'traps', accuracy: 95, movesPlayed: 8, punishedBlunders: 1, completedAt: Date.now() },
      ],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: sicPuzzleIds,
      savedPuzzles: [],
      analyzedGames: realGames,
    });
    expect(fullMastery.pillars.realGames.locked).toBe(false);
    expect(fullMastery.pillars.realGames.points).toBeGreaterThanOrEqual(34);
    expect(fullMastery.totalPercent).toBeGreaterThanOrEqual(99);

    // 4. Lightweight library mastery map agrees closely
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;
    const libMap = computeLibraryMasteryMap({
      families: index.families,
      briefings: [{ familyId: sic.id, completedAt: Date.now(), quizScore: 2, quizTotal: 2 }],
      srsCards: masteredSrs,
      sparringResults: [],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: sicPuzzleIds,
      savedPuzzles: [],
      analyzedGames: [],
    });
    expect(libMap[sic.id]).toBeGreaterThan(30);
    expect(libMap['kings-gambit']).toBe(0);
  });

  it('parses multi-game PGN, classifies openings (incl. London & transpositions), detects leaks, and builds legal puzzles', async () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;

    const multiPgn = `
[Event "Live Chess"]
[Site "https://lichess.org/abc12345"]
[Date "2026.05.01"]
[White "HeroUser"]
[Black "Rival1"]
[Result "0-1"]
[ECO "C50"]

1. e4 { [%clk 0:05:00] } 1... e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 Bc5 5. Nxf7 Bxf2+ 0-1

[Event "Live Chess"]
[Site "https://lichess.org/def67890"]
[Date "2026.05.02"]
[White "Rival2"]
[Black "HeroUser"]
[Result "0-1"]
[ECO "B20"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 0-1
`;

    const parsed = parsePgnGames({
      rawPgn: multiPgn,
      source: 'lichess',
      usernameHint: 'HeroUser',
    });
    expect(parsed).toHaveLength(2);
    expect(parsed[0].playerSide).toBe('white');
    expect(parsed[0].result).toBe('loss');
    expect(parsed[1].playerSide).toBe('black');
    expect(parsed[1].result).toBe('win');

    // Classification checks (direct + London System + Sicilian)
    expect(classifyGameOpening(parsed[0].uciMoves, index.families).familyId).toBe('italian-game');
    expect(classifyGameOpening(parsed[1].uciMoves, index.families).familyId).toBe('sicilian-defense');
    expect(
      classifyGameOpening(['d2d4', 'd7d5', 'g1f3', 'g8f6', 'c1f4'], index.families).familyId,
    ).toBe('london-system');

    // Analyze game 1 with deterministic mock evaluator showing blunder on 5. Nxf7
    let callIdx = 0;
    const analyzed = await analyzeGameOpening({
      game: parsed[0],
      families: index.families,
      evaluateFn: async (fen) => {
        callIdx += 1;
        // Make ply 9 (5. Nxf7) a simulated blunder from +50 to -380
        const isBeforeNxf7 = fen.includes('r1bqk2r/pppp1ppp/2n2n2/2b1p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w');
        const isAfterNxf7 = fen.includes('r1bqk2r/pppp1Npp/2n2n2/2b1p3/2B1P3/8/PPPP1PPP/RNBQK2R b');
        if (isBeforeNxf7) {
          return { fen, depth: 11, cp: 50, mate: null, bestMoveUci: 'c4f7', pvUci: ['c4f7'] };
        }
        if (isAfterNxf7) {
          return { fen, depth: 11, cp: -380, mate: null, bestMoveUci: 'c5f2', pvUci: ['c5f2'] };
        }
        return { fen, depth: 11, cp: 20, mate: null, bestMoveUci: callIdx % 2 ? 'e2e4' : 'e7e5', pvUci: [] };
      },
    });

    expect(analyzed).not.toBeNull();
    expect(analyzed?.familyId).toBe('italian-game');
    expect(analyzed?.blundersCount).toBe(1);
    expect(analyzed?.leaks?.length).toBe(1);

    const summary = aggregateOpeningLeaks([analyzed!]);
    expect(summary).toHaveLength(1);
    expect(summary[0].familyId).toBe('italian-game');
    expect(summary[0].totalBlunders).toBe(1);

    const customPuz = leakToCustomPuzzle(analyzed!, analyzed!.leaks![0], 'ru');
    const c = new Chess(customPuz.fen);
    const sol = c.move({
      from: customPuz.solutionUci.slice(0, 2),
      to: customPuz.solutionUci.slice(2, 4),
    });
    expect(sol).not.toBeNull();
    expect(customPuz.source).toBe('game-review');
  });

  it('guarantees 100% track mastery for a single chosen variation (Sicilian Dragon Black) AND independent Counter-Play track (White)', () => {
    const sicPath = path.resolve(process.cwd(), 'public/data/trees/sicilian-defense.json');
    const sic = JSON.parse(fs.readFileSync(sicPath, 'utf8')) as OpeningFamilyTree;
    const packPath = path.resolve(process.cwd(), 'public/data/puzzles-pack.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8')) as PuzzlePackPayload;

    const dragon = sic.variations.find((v) => v.id === 'dragon-variation') ?? sic.variations[0];
    expect(dragon).toBeDefined();

    // 1. Fresh Sicilian Dragon (Black) -> 0%, active stage = 0 (Idea & Plan), Stage 6 locked
    const freshDragon = computeTrackMastery({
      family: sic,
      variation: dragon,
      side: 'black',
      trackProgress: null,
      legacyBriefing: null,
      srsCards: [],
      sparringResults: [],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: new Set(),
      savedPuzzles: [],
      analyzedGames: [],
    });
    expect(freshDragon.totalPercent).toBe(0);
    expect(freshDragon.activeStageIndex).toBe(0);
    expect(freshDragon.stages).toHaveLength(6);
    expect(freshDragon.stages[4].id).toBe('sparring');
    expect(freshDragon.stages[4].locked).toBe(true);
    expect(freshDragon.stages[4].comingSoon).toBe(true);
    expect(freshDragon.stages[5].id).toBe('real_games');
    expect(freshDragon.stages[5].locked).toBe(true);
    expect(freshDragon.stages[5].comingSoon).toBe(true);

    // All 4 coach personas produce distinct feedback and have all 3 emotion sprites on disk
    for (const cid of ['mikhail', 'borg', 'lera', 'flencher'] as const) {
      for (const mood of ['neutral', 'happy', 'thinking'] as const) {
        expect(
          fs.existsSync(path.resolve(process.cwd(), `public/mascot/${cid}-${mood}.jpg`)),
          `Missing mascot sprite ${cid}-${mood}.jpg`,
        ).toBe(true);
      }
      const fb = buildRuleCoachFeedback({
        lang: 'ru',
        coachId: cid,
        rating: 'blunder',
        fenBefore: 'rnbqkbnr/pppp1ppp/8/8/4Pp2/5N2/PPPP2PP/RNBQKB1R b KQkq - 1 3',
        fenAfter: 'rnbqk1nr/pppp1ppp/8/2b5/4Pp2/5N2/PPPP2PP/RNBQKB1R w KQkq - 1 4',
        playedSan: 'Bc5',
        playedUci: 'f8c5',
        beforeEval: { fen: '', depth: 12, cp: 0, mate: null, bestMoveUci: 'g7g5', pvUci: ['g7g5'] },
        afterEval: { fen: '', depth: 12, cp: 380, mate: null, bestMoveUci: 'd2d4', pvUci: ['d2d4'] },
      });
      expect(fb.message.length).toBeGreaterThan(12);
    }

    // Opponent deviations for Black Dragon must ONLY be genuine White Anti-Sicilians (NEVER Black deviations like Richter-Rauzer!)
    const devs = getOpponentDeviationsForTrack(sic, dragon, 'black');
    expect(devs.length).toBe(3);
    expect(devs.every((d) => d.id !== dragon.id)).toBe(true);
    const devIds = devs.map((d) => d.id);
    expect(devIds).not.toContain('richter-rauzer-variation');
    expect(devIds).not.toContain('sozin-attack');
    expect(devIds).not.toContain('nyezhmetdinov-rossolimo-attack');
    expect(devIds).toContain('closed');
    expect(devIds).toContain('alapin-variation');
    // Stage 4 progression must advance through incomplete deviations and return null once all 3 are done (NEVER loop!)
    expect(pickNextIncompleteDeviationId(devIds, devIds[0], new Set([devIds[0]]))).toBe(devIds[1]);
    expect(pickNextIncompleteDeviationId(devIds, devIds[1], new Set([devIds[0], devIds[1]]))).toBe(devIds[2]);
    expect(pickNextIncompleteDeviationId(devIds, devIds[2], new Set(devIds))).toBeNull();
    expect(pickNextIncompleteDeviationId(devIds, null, new Set([devIds[0]]))).toBe(devIds[1]);
    // Every selected Black Dragon Anti-Sicilian must have handcrafted curated move-by-move coaching from Move 1!
    for (const dev of devs) {
      const lines = getCuratedRepertoireLines('sicilian-defense', dev.id, 'black');
      expect(lines && lines.length >= 2, `Expected curated lines for ${dev.id}`).toBe(true);
      for (const ln of lines!) {
        expect(ln.moveNotes[1], `Missing Move 1 coach note in ${ln.id}`).toBeDefined();
        expect(ln.moveNotes[3], `Missing Move 2 coach note in ${ln.id}`).toBeDefined();
      }
    }

    // Symmetrically, opponent deviations for White Dragon must ONLY be genuine Black deviations (NEVER White Closed/Alapin!)
    const whiteDevs = getOpponentDeviationsForTrack(sic, dragon, 'white');
    expect(whiteDevs.length).toBeGreaterThanOrEqual(2);
    const whiteDevIds = whiteDevs.map((d) => d.id);
    expect(whiteDevIds).not.toContain('closed');
    expect(whiteDevIds).not.toContain('alapin-variation');
    expect(whiteDevIds).not.toContain('smith-morra-gambit-accepted');

    // 2. Completing ONLY Dragon's 6 stages (NOT the other 23 Sicilian variations!) reaches 100%!
    const dragonCards: SrsCard[] = [0, 1, 2].map((i) => ({
      id: `sic::${dragon.id}::${i}`,
      familyId: sic.id,
      familyName: sic.name,
      variationId: dragon.id,
      variationName: dragon.name,
      side: 'black',
      fen: dragon.fen,
      expectedUci: 'g7g6',
      expectedSan: 'g6',
      lineMoves: [],
      ease: 2.5,
      intervalDays: 6,
      reps: 3,
      lapses: 0,
      dueAt: Date.now() + 86400_000,
      lastReviewedAt: Date.now(),
    }));

    const sicPuzzles = new Set(pack.puzzles.filter((p) => p.familyId === sic.id).slice(0, 5).map((p) => p.id));

    const dragonMastered = computeTrackMastery({
      family: sic,
      variation: dragon,
      side: 'black',
      trackProgress: {
        key: `${sic.id}::black::${dragon.id}`,
        familyId: sic.id,
        side: 'black',
        variationId: dragon.id,
        ideaDone: true,
        completedDeviationIds: devs.map((d) => d.id),
        solvedTacticIds: Array.from(sicPuzzles),
        updatedAt: Date.now(),
      },
      legacyBriefing: null,
      srsCards: dragonCards,
      sparringResults: [
        { id: 'sp1', familyId: sic.id, variationId: dragon.id, side: 'black', style: 'club', accuracy: 96, movesPlayed: 8, punishedBlunders: 1, completedAt: Date.now() },
        { id: 'sp2', familyId: sic.id, variationId: dragon.id, side: 'black', style: 'traps', accuracy: 95, movesPlayed: 8, punishedBlunders: 1, completedAt: Date.now() },
      ],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: sicPuzzles,
      savedPuzzles: [],
      analyzedGames: Array.from({ length: 5 }, (_, i) => ({
        id: `real-${i}`,
        source: 'lichess' as const,
        playedAt: Date.now() - i * 1000,
        playerSide: 'black' as const,
        opponentName: `opp-${i}`,
        result: 'win' as const,
        familyId: sic.id,
        familyName: sic.name,
        pgn: '1. e4 c5',
        openingAccuracy: 96,
        openingEvalCp: 60,
        mistakesCount: 0,
        blundersCount: 0,
        analyzedAt: Date.now(),
      })),
    });

    expect(dragonMastered.localPercent).toBe(80);
    expect(dragonMastered.realGamesPercent).toBe(20);
    expect(dragonMastered.totalPercent).toBe(100);
    expect(dragonMastered.stages.every((s) => s.done)).toBe(true);

    // 3. Counter-play track (White against Sicilian) stays completely independent!
    const whiteCounter = computeTrackMastery({
      family: sic,
      variation: dragon,
      side: 'white',
      trackProgress: null,
      legacyBriefing: null,
      srsCards: dragonCards,
      sparringResults: [],
      puzzlePack: pack.puzzles,
      solvedPuzzleIds: new Set(),
      savedPuzzles: [],
      analyzedGames: [],
    });
    expect(whiteCounter.stages[1].points).toBe(0); // Black SRS cards don't leak into White counter-play!
    expect(whiteCounter.stages[5].points).toBe(0); // Black games don't leak into White counter-play!
  });
});

describe('ChessReps-Grade Canonical Training Lines & Branch Deduplication', () => {
  it('validates every curated repertoire line for chess.js legality, depth, and zero player-turn conflicts', () => {
    const keys = getAllCuratedRepertoireKeys();
    expect(keys.length).toBeGreaterThanOrEqual(6);

    for (const key of keys) {
      const [familyId, variationId, sideRaw] = key.split('::');
      const side = sideRaw as 'white' | 'black';
      const lines = getCuratedRepertoireLines(familyId, variationId, side);
      expect(lines, `Missing curated lines for ${key}`).not.toBeNull();
      expect(lines!.length).toBeGreaterThanOrEqual(variationId === 'dragon-variation' ? 4 : 2);

      const canonicalPlayerMove = new Map<string, { uci: string; lineId: string }>();

      for (const ln of lines!) {
        expect(ln.steps.length).toBeGreaterThanOrEqual(16);
        expect(ln.title.ru.length).toBeGreaterThan(4);
        expect(ln.title.uk.length).toBeGreaterThan(4);
        expect(ln.title.en.length).toBeGreaterThan(4);
        expect(ln.completionSummary.ru.length).toBeGreaterThan(15);

        if (ln.forkPly > 0) {
          expect(ln.forkPly).toBeLessThan(ln.steps.length - 2);
          expect(ln.forkReason?.ru.length).toBeGreaterThan(20);
        }

        const chess = new Chess();
        let playerMovesAfterFork = 0;

        for (let i = 0; i < ln.steps.length; i++) {
          const st = ln.steps[i];
          const fenBefore = chess.fen().split(' ').slice(0, 4).join(' ');
          const turnSide = chess.turn() === 'w' ? 'white' : 'black';

          const mv = chess.move(st.san);
          expect(mv, `Illegal curated move ${st.san} in ${ln.id} at ply ${i + 1}`).not.toBeNull();
          expect(`${mv!.from}${mv!.to}${mv!.promotion ?? ''}`).toBe(st.uci);
          expect(chess.fen()).toBe(st.fen);

          if (turnSide === side) {
            if (i >= ln.forkPly) playerMovesAfterFork += 1;
            const existing = canonicalPlayerMove.get(fenBefore);
            if (existing) {
              expect(
                st.uci,
                `Conflicting ${side} move at same FEN in ${ln.id} vs ${existing.lineId}`,
              ).toBe(existing.uci);
            } else {
              canonicalPlayerMove.set(fenBefore, { uci: st.uci, lineId: ln.id });
            }
          }
        }

        expect(
          playerMovesAfterFork,
          `Line ${ln.id} must have >= 3 player moves after fork`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('extracts side-canonical, deep, deduplicated branches with multi-move continuations for all ECO trees', () => {
    const cases: Array<[string, string, 'white' | 'black']> = [
      ['sicilian-defense', 'dragon-variation', 'black'],
      ['sicilian-defense', 'dragon-variation', 'white'],
      ['sicilian-defense', 'najdorf-variation', 'black'],
      ['sicilian-defense', 'alapin-variation', 'black'],
      ['sicilian-defense', 'closed', 'black'],
      ['italian-game', 'giuoco-piano', 'white'],
    ];

    for (const [famId, varId, side] of cases) {
      const fam = JSON.parse(
        fs.readFileSync(path.resolve(process.cwd(), `public/data/trees/${famId}.json`), 'utf8'),
      ) as OpeningFamilyTree;
      const variation = fam.variations.find((v) => v.id === varId);
      expect(variation, `Missing variation ${famId}::${varId}`).toBeTruthy();

      const lines = extractTrainingLines(fam, variation!, side);
      expect(lines.length).toBeGreaterThanOrEqual(1);

      const seenPlayerMove = new Map<string, string>();
      for (let idx = 0; idx < lines.length; idx++) {
        const ln = lines[idx];
        const chess = new Chess();
        let playerMovesAfterFork = 0;

        for (let i = 0; i < ln.steps.length; i++) {
          const st = ln.steps[i];
          const fenKey = chess.fen().split(' ').slice(0, 4).join(' ');
          const turnSide = chess.turn() === 'w' ? 'white' : 'black';
          const mv = chess.move(st.san);
          expect(mv).not.toBeNull();

          if (turnSide === side) {
            if (i >= ln.forkPly) playerMovesAfterFork += 1;
            const prev = seenPlayerMove.get(fenKey);
            if (prev) {
              expect(st.uci, `Contradictory ${side} move in ${famId}::${varId}`).toBe(prev);
            } else {
              seenPlayerMove.set(fenKey, st.uci);
            }
          }
        }

        if (idx > 0) {
          expect(ln.forkPly).toBeGreaterThan(0);
          expect(playerMovesAfterFork).toBeGreaterThanOrEqual(2);
          expect(ln.forkReason?.ru.length).toBeGreaterThan(10);
        }
      }
    }
  });

  it('resolves hover previews for chained blunders/refutations, historical fork alternatives, and off-turn threats in RichChessText', () => {
    // 1. Exact user screenshot case: Trap 1 at 6. Be3 ("6...Ng4??" followed by "7. Bb5+")
    const c1 = new Chess();
    for (const m of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3']) {
      c1.move(m);
    }
    const trapFen = c1.fen();
    const res1 = resolveMovesInText(
      'Любители здесь шлёпают 6...Ng4?? и проигрывают на 7-м ходе под 7. Bb5+. Не позорься — сыграй правильно.',
      { boardFen: trapFen, interactiveMoves: [] },
    );
    const vals1 = Array.from(res1.values());
    expect(vals1).toHaveLength(2);
    expect(vals1[0]).toMatchObject({ san: 'Ng4', from: 'f6', to: 'g4', side: 'black', tone: 'danger' });
    expect(vals1[0].fen).toBeTruthy();
    expect(vals1[1]).toMatchObject({ san: 'Bb5+', from: 'f1', to: 'b5', side: 'white' });
    expect(vals1[1].fen).toBeTruthy();

    // 2. Historical fork alternative ("вместо 9. O-O-O белые выводят слона 9. Bc4") when board is at 9. Bc4
    const c2 = new Chess();
    const lineMoves = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4'];
    const refs2 = lineMoves.map((san, idx) => {
      const mv = c2.move(san)!;
      return {
        san: mv.san,
        from: mv.from,
        to: mv.to,
        fen: c2.fen(),
        ply: idx + 1,
        side: (mv.color === 'w' ? 'white' : 'black') as 'white' | 'black',
      };
    });
    const res2 = resolveMovesInText('Развилка на 9-м ходе: вместо 9. O-O-O белые выводят слона 9. Bc4.', {
      boardFen: c2.fen(),
      interactiveMoves: refs2,
    });
    const vals2 = Array.from(res2.values());
    expect(vals2).toHaveLength(2);
    expect(vals2[0]).toMatchObject({ san: 'O-O-O', from: 'e1', to: 'c1', side: 'white' });
    expect(vals2[1]).toMatchObject({ san: 'Bc4', from: 'f1', to: 'c4', side: 'white' });

    // 3. Off-turn opponent threat ("грозят 7. e5!") on Black's turn after 6. f4
    const c3 = new Chess();
    for (const m of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4']) {
      c3.move(m);
    }
    const res3 = resolveMovesInText('Белые сыграли 6. f4 и прямо сейчас грозят 7. e5!', {
      boardFen: c3.fen(),
      interactiveMoves: [],
    });
    const vals3 = Array.from(res3.values());
    expect(vals3.some((v) => v.san === 'e5' && v.from === 'e4' && v.to === 'e5' && v.side === 'white')).toBe(true);
  });

  it('computes Chess.com-style captured pieces and material advantage accurately (incl. exchange sacs & promotions)', () => {
    // 1. Start position: 0 captured, 0 advantage
    const start = computeMaterialBalance('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(start.diff).toBe(0);
    expect(start.whiteAdvantage).toBe(0);
    expect(start.blackAdvantage).toBe(0);
    expect(start.capturedByWhite).toHaveLength(0);
    expect(start.capturedByBlack).toHaveLength(0);

    // 2. Open Sicilian pawn trade (1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4)
    const c1 = new Chess();
    for (const m of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4']) c1.move(m);
    const trade = computeMaterialBalance(c1.fen());
    expect(trade.diff).toBe(0);
    expect(trade.capturedByWhite).toEqual([{ piece: 'p', count: 1 }]);
    expect(trade.capturedByBlack).toEqual([{ piece: 'p', count: 1 }]);

    // 3. Exchange sacrifice 14...Rxc3 15. bxc3 -> White ahead +2 (captured rook vs knight)
    const c2 = new Chess();
    for (const m of [
      'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
      'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8',
      'Bb3', 'Ne5', 'h4', 'h5', 'Bh6', 'Bxh6', 'Qxh6', 'Rxc3', 'bxc3',
    ]) {
      c2.move(m);
    }
    const sac = computeMaterialBalance(c2.fen());
    expect(sac.diff).toBe(2);
    expect(sac.whiteAdvantage).toBe(2);
    expect(sac.blackAdvantage).toBe(0);
    expect(sac.capturedByWhite).toContainEqual({ piece: 'r', count: 1 });
    expect(sac.capturedByBlack).toContainEqual({ piece: 'n', count: 1 });

    // 4. Promotion to 2nd Queen: extra queen adds +8 net vs 1 pawn, never negative capture count
    const promo = computeMaterialBalance('4k3/8/8/8/8/8/8/3QQ2K b - - 0 1');
    expect(promo.whiteAdvantage).toBe(18);
    expect(promo.blackAdvantage).toBe(0);
    expect(promo.capturedByBlack.every((g) => g.count > 0)).toBe(true);
    expect(promo.capturedByBlack.some((g) => g.piece === 'q')).toBe(false);
  });

  it('persists, restores, isolates, and clears mid-lesson and mid-branch resume checkpoints safely', () => {
    const backing = new Map<string, string>();
    const mockStorage: Storage = {
      get length() {
        return backing.size;
      },
      clear: () => backing.clear(),
      getItem: (k: string) => backing.get(k) ?? null,
      key: (idx: number) => Array.from(backing.keys())[idx] ?? null,
      removeItem: (k: string) => {
        backing.delete(k);
      },
      setItem: (k: string, v: string) => {
        backing.set(k, String(v));
      },
    };
    const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      value: mockStorage,
      configurable: true,
      writable: true,
    });

    try {
      // 1. Briefing / Trap lesson checkpoints (Stage 1 & Stage 3)
      const ideaKey = makeLessonCheckpointKey('idea', 'sicilian-defense', 'dragon-variation', 'black');
      const trapsKey = makeLessonCheckpointKey('traps', 'sicilian-defense', 'dragon-variation', 'black');
      expect(ideaKey).not.toBe(trapsKey);
      expect(loadLessonCheckpoint(ideaKey)).toBeNull();

      saveLessonCheckpoint(ideaKey, {
        stepIdx: 4,
        maxStepIdx: 6,
        totalSteps: 12,
        cleanCount: 3,
        quizCount: 1,
      });
      const restored = loadLessonCheckpoint(ideaKey);
      expect(restored).toMatchObject({
        stepIdx: 4,
        maxStepIdx: 6,
        totalSteps: 12,
        cleanCount: 3,
        quizCount: 1,
      });
      // Isolated across lesson kinds / sides / variations
      expect(loadLessonCheckpoint(trapsKey)).toBeNull();

      // maxStepIdx is clamped to at least stepIdx even if caller passes smaller value
      saveLessonCheckpoint(trapsKey, {
        stepIdx: 7,
        maxStepIdx: 3,
        totalSteps: 15,
        cleanCount: 5,
        quizCount: 0,
      });
      expect(loadLessonCheckpoint(trapsKey)?.maxStepIdx).toBe(7);

      // Clearing removes only the completed lesson's checkpoint
      clearLessonCheckpoint(ideaKey);
      expect(loadLessonCheckpoint(ideaKey)).toBeNull();
      expect(loadLessonCheckpoint(trapsKey)?.stepIdx).toBe(7);

      // Corrupted JSON or invalid negative stepIdx degrades safely to null
      mockStorage.setItem(`rookery:lesson-progress:v1:${ideaKey}`, '{bad-json');
      expect(loadLessonCheckpoint(ideaKey)).toBeNull();
      mockStorage.setItem(`rookery:lesson-progress:v1:${ideaKey}`, JSON.stringify({ stepIdx: -2 }));
      expect(loadLessonCheckpoint(ideaKey)).toBeNull();

      // 2. Trainer branch checkpoints (Stage 2, Stage 4 & Standalone Learn)
      const linesKey = makeTrainerCheckpointKey('lines', 'sicilian-defense', 'dragon-variation', 'black');
      const devKey = makeTrainerCheckpointKey('deviations', 'sicilian-defense', 'alapin-variation', 'black');
      expect(loadTrainerCheckpoint(linesKey)).toBeNull();

      saveTrainerCheckpoint(linesKey, {
        lineId: 'dragon-variation::curated-2',
        stepIdx: 11,
        recallPass: true,
      });
      expect(loadTrainerCheckpoint(linesKey)).toMatchObject({
        lineId: 'dragon-variation::curated-2',
        stepIdx: 11,
        recallPass: true,
      });
      expect(loadTrainerCheckpoint(devKey)).toBeNull();

      clearTrainerCheckpoint(linesKey);
      expect(loadTrainerCheckpoint(linesKey)).toBeNull();
    } finally {
      if (prevStorage) {
        Object.defineProperty(globalThis, 'localStorage', prevStorage);
      } else {
        delete (globalThis as Record<string, unknown>).localStorage;
      }
    }
  });

  it('builds 100%-legal interactive variation courses across ALL 108 openings, ALL 993 variations, BOTH sides, and provides Stage 3 puzzle fallback', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;
    const packPath = path.resolve(process.cwd(), 'public/data/puzzles-pack.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8')) as PuzzlePackPayload;

    let checkedTracks = 0;
    for (const fam of index.families) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${fam.id}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;

      for (const v of tree.variations) {
        for (const side of ['white', 'black'] as const) {
          const course = buildOpeningBriefing(tree, 'ru', { variationId: v.id, side });
          expect(course.steps.length, `Too few steps in ${fam.id}::${v.id}::${side}`).toBeGreaterThanOrEqual(3);
          const challenges = course.steps.filter((s) => s.kind === 'move_challenge');
          expect(challenges.length, `No move challenges in ${fam.id}::${v.id}::${side}`).toBeGreaterThanOrEqual(1);

          for (const st of course.steps) {
            if (st.animMoves && st.animStartFen) {
              const ac = new Chess(st.animStartFen);
              for (const am of st.animMoves) {
                const mv = ac.move({ from: am.from, to: am.to });
                expect(mv, `Illegal animMove ${am.san} in ${fam.id}::${v.id}::${side}`).not.toBeNull();
                expect(ac.fen()).toBe(am.fen);
              }
            }
            if (st.kind === 'move_challenge') {
              expect(st.acceptedUcis?.length ?? 0).toBeGreaterThan(0);
              // Any challenge with precomputed afterSolveMoves MUST accept a single canonical UCI
              // so alternate book siblings can never trigger a mismatched FEN / piece teleport.
              if (st.afterSolveMoves?.length) {
                expect(
                  st.acceptedUcis?.length,
                  `Multi-UCI challenge with afterSolveMoves in ${fam.id}::${v.id}::${side}`,
                ).toBe(1);
              }
              for (const uci of st.acceptedUcis ?? []) {
                const c = new Chess(st.fen);
                const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
                expect(m, `Illegal course move ${uci} in ${fam.id}::${v.id}::${side}`).not.toBeNull();
              }
              for (const altUci of st.altBookUcis ?? []) {
                expect(st.acceptedUcis?.includes(altUci)).toBe(false);
                const c = new Chess(st.fen);
                const m = c.move({ from: altUci.slice(0, 2), to: altUci.slice(2, 4), promotion: altUci[4] });
                expect(m, `Illegal altBookUci ${altUci} in ${fam.id}::${v.id}::${side}`).not.toBeNull();
              }
              if (st.afterSolveMoves?.length && st.acceptedUcis?.[0]) {
                const ac = new Chess(st.fen);
                const first = st.acceptedUcis[0];
                ac.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
                for (const am of st.afterSolveMoves) {
                  expect(ac.move({ from: am.from, to: am.to })).not.toBeNull();
                  expect(ac.fen()).toBe(am.fen);
                }
              }
            }
          }
          checkedTracks += 1;
        }
      }
    }
    expect(checkedTracks).toBeGreaterThanOrEqual(1850);

    // Regression: QGD Declined (White) keeps 3. Nf3 as altBookUcis (not acceptedUcis) so 3. Nc3's afterSolveMoves never teleports the knight!
    const qgdPath = path.resolve(process.cwd(), 'public/data/trees/queens-gambit.json');
    if (fs.existsSync(qgdPath)) {
      const qgd = JSON.parse(fs.readFileSync(qgdPath, 'utf8')) as OpeningFamilyTree;
      const declinedVar = qgd.variations.find((v) => v.id === 'declined');
      if (declinedVar) {
        const qgdCourse = buildOpeningBriefing(qgd, 'ru', { variationId: declinedVar.id, side: 'white' });
        const nc3Step = qgdCourse.steps.find(
          (s) => s.kind === 'move_challenge' && s.acceptedUcis?.[0] === 'b1c3',
        );
        expect(nc3Step).toBeDefined();
        expect(nc3Step?.acceptedUcis).toEqual(['b1c3']);
        expect(nc3Step?.altBookUcis).toContain('g1f3');
      }
    }

    // Rare openings without dedicated pack entries still receive verified Stage 3 puzzles via fallback!
    const londonPuzzle = pickAdaptivePuzzle({
      pool: pack.puzzles,
      targetRating: 1200,
      solvedIds: new Set(),
      recentIds: new Set(),
      familyFilter: 'london-system',
      themeFilter: 'all',
      sideFilter: 'white',
      fallbackToOpeningPool: true,
    });
    expect(londonPuzzle).not.toBeNull();
    expect(londonPuzzle?.side).toBe('white');
  }, 60_000);

  it('builds coach-guided 5-chapter Stage 3 Traps & Tactics lessons for ALL 108 openings (both sides) with 100% legal moves', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;
    const coursesDir = path.resolve(process.cwd(), 'public/data/courses');

    let verifiedTrapLessons = 0;
    for (const fam of index.families) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${fam.id}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;
      const primaryVar = tree.variations[0];
      expect(primaryVar).toBeDefined();

      const coursePath = path.join(coursesDir, `${fam.id}.json`);
      const course = fs.existsSync(coursePath) ? JSON.parse(fs.readFileSync(coursePath, 'utf8')) : null;

      for (const side of ['white', 'black'] as const) {
        const ids = getTrapLessonIds(tree.id, primaryVar.id, side, {
          course,
          family: tree,
        });
        const lesson = buildOpeningTrapLesson(tree.id, primaryVar.id, side, 'ru', {
          course,
          family: tree,
        });

        // Openings without curated traps or verified JSON course must return empty (zero random Lichess fallback!)
        if (ids.length === 0) {
          expect(lesson, `Unexpected Stage 3 fallback for ${tree.id}::${side}`).toBeNull();
          continue;
        }

        expect(lesson, `Stage 3 lesson missing for ${tree.id}::${side}`).not.toBeNull();

        const chapters = new Set(lesson!.steps.map((s) => s.chapter).filter(Boolean));
        expect(chapters.size, `Chapter count mismatch for ${tree.id}::${side}`).toBe(ids.length);

        for (let idx = 0; idx < lesson!.steps.length; idx++) {
          const step = lesson!.steps[idx];
          expect(step.kind).toBe('move_challenge');
          expect(step.acceptedUcis?.length).toBeGreaterThanOrEqual(1);

          const board = new Chess(step.fen);
          expect(board.turn() === 'w' ? 'white' : 'black').toBe(side);
          const uci = step.acceptedUcis![0];
          const mv = board.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length >= 5 ? uci[4] : undefined,
          });
          expect(mv, `Illegal Stage 3 move ${uci} in ${tree.id}::${side}`).not.toBeNull();
          let fenAfterChain = board.fen();

          if (step.afterSolveMoves?.length) {
            expect(step.afterSolveMoves.length).toBe(1);
            const am = step.afterSolveMoves[0];
            const amSide = am.ply % 2 === 1 ? 'white' : 'black';
            expect(amSide, `afterSolveMove must belong to opponent in ${tree.id}::${side}`).not.toBe(side);
            const oppMv = board.move({ from: am.from, to: am.to });
            expect(oppMv, `Illegal Stage 3 opponent reply ${am.san} in ${tree.id}::${side}`).not.toBeNull();
            expect(board.fen()).toBe(am.fen);
            fenAfterChain = board.fen();
          }

          if (step.animMoves?.length && step.animStartFen) {
            const ac = new Chess(step.animStartFen);
            for (const am of step.animMoves) {
              const amv = ac.move({ from: am.from, to: am.to });
              expect(amv, `Illegal Stage 3 animMove ${am.san} in ${tree.id}::${side}`).not.toBeNull();
              expect(ac.fen()).toBe(am.fen);
            }
          }

          const next = lesson!.steps[idx + 1];
          if (next && next.chapter && next.chapter === step.chapter) {
            expect(
              next.fen,
              `Seamless FEN mismatch inside "${step.chapter}" (${tree.id}::${side})`,
            ).toBe(fenAfterChain);
          }

          if (step.proofDemo) {
            const pc = new Chess(step.proofDemo.startFen);
            for (const pm of step.proofDemo.moves) {
              expect(
                pc.move({ from: pm.from, to: pm.to }),
                `Illegal proof move ${pm.san} in ${tree.id}::${side}`,
              ).not.toBeNull();
            }
          }
        }
        verifiedTrapLessons += 1;
      }
    }

    expect(verifiedTrapLessons).toBeGreaterThanOrEqual(8);
  }, 60_000);
});

describe('Puzzles Hub Catalog, Explorer LTR Layout & Opening Difficulty Scale', () => {
  it('partitions all 500 puzzles cleanly across difficulty buckets and routes Continue past failed items', () => {
    const packPath = path.resolve(process.cwd(), 'public/data/puzzles-pack.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf8')) as PuzzlePackPayload;
    const entries = buildCatalogEntries(pack.puzzles);

    expect(entries).toHaveLength(500);
    expect(entries[0].catalogNumber).toBe(1);
    expect(entries[499].catalogNumber).toBe(500);

    // Every puzzle falls into EXACTLY one non-overlapping difficulty bucket
    let bucketSum = 0;
    for (const bucket of DIFFICULTY_BUCKETS) {
      const count = entries.filter((e) => matchesDifficulty(e.puzzle.rating, bucket.id)).length;
      expect(count).toBeGreaterThan(0);
      bucketSum += count;
    }
    expect(bucketSum).toBe(500);

    // pickGlobalNextUnsolved skips solved AND failed while untouched puzzles remain
    const solved = new Set([entries[0].puzzle.id]);
    const failed = new Set([entries[1].puzzle.id]);
    const next1 = pickGlobalNextUnsolved(entries, solved, failed);
    expect(next1?.catalogNumber).toBe(3);

    // Falls back to failed-but-unsolved once all untouched puzzles are done
    const allButSecondSolved = new Set(entries.filter((_, i) => i !== 1).map((e) => e.puzzle.id));
    const fallback = pickGlobalNextUnsolved(entries, allButSecondSolved, failed);
    expect(fallback?.catalogNumber).toBe(2);

    // Returns null when all 500 are solved
    const allSolved = new Set(entries.map((e) => e.puzzle.id));
    expect(pickGlobalNextUnsolved(entries, allSolved, failed)).toBeNull();

    // Status filter 'failed' excludes solved items even if id lingers in failedIds
    const staleFailed = new Set([entries[0].puzzle.id, entries[1].puzzle.id]);
    const failedList = filterPackEntries(entries, {
      status: 'failed',
      diff: 'all',
      opening: 'all',
      theme: 'all',
      sort: 'asc',
      solvedIds: solved,
      failedIds: staleFailed,
    });
    expect(failedList.map((e) => e.catalogNumber)).toEqual([2]);

    // Numbered pagination range includes ellipses cleanly for 21 pages
    expect(getPaginationRange(1, 21)).toEqual([1, 2, 'ellipsis', 21]);
    expect(getPaginationRange(10, 21)).toEqual([1, 'ellipsis', 9, 10, 11, 'ellipsis', 21]);
  });

  it('computes non-overlapping Left-to-Right Explorer graph layout, root prefix summaries, and immutable branch deletion', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;

    // Umbrella root prefix summary never leaks generic wrappers when real openings exist
    const e4Summary = getRootPrefixSummary(index.families, ['e2e4']);
    expect(e4Summary.familyCount).toBeGreaterThanOrEqual(20);
    expect(e4Summary.topFamilies.length).toBeGreaterThanOrEqual(2);
    expect(e4Summary.topFamilies.some((f) => f.id === 'sicilian-defense')).toBe(true);
    expect(e4Summary.topFamilies.some((f) => f.id === 'kings-pawn-game')).toBe(false);

    const sicSummary = getRootPrefixSummary(index.families, ['e2e4', 'c7c5']);
    expect(sicSummary.exactFamily?.id).toBe('sicilian-defense');

    // Live-filtered openings list from Move 1 narrows cleanly with each move played
    const allStartOpenings = getMatchingFamiliesForPrefix(index.families, []);
    const afterE4 = getMatchingFamiliesForPrefix(index.families, ['e2e4']);
    const afterE4E5 = getMatchingFamiliesForPrefix(index.families, ['e2e4', 'e7e5']);
    expect(allStartOpenings.length).toBeGreaterThanOrEqual(85);
    expect(afterE4.length).toBeLessThan(allStartOpenings.length);
    expect(afterE4.some((f) => f.id === 'sicilian-defense')).toBe(true);
    expect(afterE4E5.length).toBeLessThan(afterE4.length);
    expect(afterE4E5.some((f) => f.id === 'kings-gambit')).toBe(true);
    expect(afterE4E5.some((f) => f.id === 'sicilian-defense')).toBe(false);

    // LTR sidebar layout guarantees zero bounding-box overlaps and strictly left-to-right depth X
    const sicPath = path.resolve(process.cwd(), 'public/data/trees/sicilian-defense.json');
    const sic = JSON.parse(fs.readFileSync(sicPath, 'utf8')) as OpeningFamilyTree;
    const workingTrees: Record<string, MoveTreeNode[]> = {};
    for (const v of sic.variations) workingTrees[v.id] = v.tree;

    const firstVar = sic.variations[0];
    const firstChild = firstVar.tree[0];
    const { graphRoot, graphActiveId, graphActivePathIds } = buildMergedFamilyGraph({
      family: sic,
      workingTrees,
      activeVarId: firstVar.id,
      activeNodePath: [firstChild],
      lang: 'ru',
      startLabel: 'Старт',
    });

    const hierarchy = buildVisibleHierarchy(
      graphRoot,
      graphActiveId,
      graphActivePathIds,
      new Set(),
      new Set(),
      false,
      false,
    );
    const { nodes, edges } = computeLtrLayout(hierarchy);
    expect(nodes.length).toBeGreaterThan(4);

    // Every edge must travel strictly left -> right
    for (const edge of edges) {
      expect(edge.to.x).toBeGreaterThan(edge.from.x + edge.from.w);
    }

    // Zero overlapping bounding boxes in LTR layout
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
        const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlapX && overlapY, `LTR overlap between ${a.id} and ${b.id}`).toBe(false);
      }
    }

    // Immutable branch removal removes only target branch
    const branchA: MoveTreeNode = { id: 'a', san: 'a3', uci: 'a2a3', fen: 'f1', ply: 3, isTemp: true, children: [] };
    const branchB: MoveTreeNode = { id: 'b', san: 'h3', uci: 'h2h3', fen: 'f2', ply: 3, isTemp: true, children: [] };
    const roots = [branchA, branchB];
    const pruned = removeNodeById(roots, 'a');
    expect(pruned.map((n) => n.id)).toEqual(['b']);
    expect(roots).toHaveLength(2);
  });

  it('assigns valid 1..5 difficulty levels and exact color tiers to all 108 opening families', () => {
    const idxPath = path.resolve(process.cwd(), 'public/data/openings-index.json');
    const index = JSON.parse(fs.readFileSync(idxPath, 'utf8')) as OpeningsIndexPayload;

    const allLevels = new Set<number>();
    const featuredTiers = new Set<string>();

    for (const fam of index.families) {
      expect(OPENING_DIFFICULTY_MAP[fam.id], `Missing curated difficulty for ${fam.id}`).toBeDefined();
      const level = getOpeningDifficulty(fam);
      expect([1, 2, 3, 4, 5]).toContain(level);
      allLevels.add(level);

      const meta = getOpeningDifficultyMeta(level, 'ru');
      if (level <= 2) {
        expect(getDifficultyTier(level)).toBe('easy');
        expect(meta.hex).toBe('#81b64c');
        expect(meta.btnClass).toBe('btn-green');
        expect(meta.selectAccent).toBe('green');
      } else if (level === 3) {
        expect(getDifficultyTier(level)).toBe('medium');
        expect(meta.hex).toBe('#f7c631');
        expect(meta.btnClass).toBe('btn-amber');
        expect(meta.selectAccent).toBe('amber');
        expect(meta.btnTextColor).toBe('#1b1f27');
      } else if (level === 4) {
        expect(getDifficultyTier(level)).toBe('hard');
        expect(meta.hex).toBe('#fa412d');
        expect(meta.btnClass).toBe('btn-red');
        expect(meta.selectAccent).toBe('red');
      } else {
        expect(getDifficultyTier(level)).toBe('master');
        expect(meta.hex).toBe('#a855f7');
        expect(meta.btnClass).toBe('btn-purple');
        expect(meta.selectAccent).toBe('purple');
      }
      expect(meta.btnBg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.btnLip).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.activeRowBg).toMatch(/^#[0-9a-f]{6}$/i);

      if (fam.featured) featuredTiers.add(meta.tier);
    }

    // All 5 levels represented globally & all 4 color tiers visible in Featured!
    expect([...allLevels].sort()).toEqual([1, 2, 3, 4, 5]);
    expect([...featuredTiers].sort()).toEqual(['easy', 'hard', 'master', 'medium']);

    // Regression: merged gambit/split families never appear as duplicates, and Black gambits use side='black'
    const byId = new Map(index.families.map((f) => [f.id, f]));
    expect(byId.has('latvian-gambit-accepted')).toBe(false);
    expect(byId.has('benko-gambit-accepted')).toBe(false);
    expect(byId.has('blackmar-diemer-gambit-accepted')).toBe(false);
    expect(byId.has('englund-gambit-declined')).toBe(false);
    expect(byId.has('london-system-with-be2')).toBe(false);
    expect(byId.get('latvian-gambit')?.side).toBe('black');
    expect(byId.get('benko-gambit')?.side).toBe('black');
    expect(byId.get('englund-gambit')?.side).toBe('black');
    expect(byId.get('elephant-gambit')?.side).toBe('black');
    expect(byId.get('danish-gambit')?.side).toBe('white');
  });
});
