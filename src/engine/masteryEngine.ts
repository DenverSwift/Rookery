import type {
  AnalyzedGameRecord,
  BriefingProgressRecord,
  CustomPuzzle,
  NextStepKind,
  OpeningFamilySummary,
  OpeningFamilyTree,
  OpeningMasteryBreakdown,
  PuzzlePackItem,
  SparringResultRecord,
  SrsCard,
  VariationMasteryItem,
} from '../types/chess';

export const REAL_GAMES_TARGET = 10;
const TRACKED_VARIATIONS_CAP = 8;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundPct(points: number, maxPoints: number): number {
  if (maxPoints <= 0) return 0;
  return Math.round(clamp(points / maxPoints, 0, 1) * 100);
}

/**
 * Full 4-pillar Opening Mastery calculation (0..100%) for the dedicated Opening Hub page.
 * Weights:
 *  - 25 pts: Principles briefing (5) + Weighted SRS mastery across top variations (20)
 *  - 20 pts: Off-book resilience via Sparring accuracy & punishing opponent slips
 *  - 20 pts: Opening Tactics (Lichess opening-tagged puzzles + cleared personal My Puzzles)
 *  - 35 pts: Real human battle experience (Chess.com / Lichess / PGN analyzed opening phase)
 */
export function computeOpeningMastery(params: {
  family: OpeningFamilyTree;
  briefing: BriefingProgressRecord | null;
  srsCards: SrsCard[];
  sparringResults: SparringResultRecord[];
  puzzlePack: PuzzlePackItem[];
  solvedPuzzleIds: Set<string>;
  savedPuzzles: CustomPuzzle[];
  analyzedGames: AnalyzedGameRecord[];
}): OpeningMasteryBreakdown {
  const {
    family,
    briefing,
    srsCards,
    sparringResults,
    puzzlePack,
    solvedPuzzleIds,
    savedPuzzles,
    analyzedGames,
  } = params;

  const familySrs = srsCards.filter((c) => c.familyId === family.id);
  const cardsByVar = new Map<string, SrsCard[]>();
  for (const card of familySrs) {
    const list = cardsByVar.get(card.variationId) ?? [];
    list.push(card);
    cardsByVar.set(card.variationId, list);
  }

  // Sort variations by lineCount desc so mainlines come first
  const sortedVars = [...family.variations].sort((a, b) => b.lineCount - a.lineCount);
  const variations: VariationMasteryItem[] = sortedVars.map((v) => {
    const cards = cardsByVar.get(v.id) ?? [];
    const estimatedTotal = Math.max(
      2,
      Math.min(6, Math.ceil(Math.max(2, v.maxPly - family.rootMoves.length) / 2)),
    );
    const totalCards = cards.length > 0 ? cards.length : estimatedTotal;
    const masteredCards = cards.filter((c) => c.reps >= 2).length;
    const partialCredit = cards.reduce((acc, c) => acc + (c.reps >= 2 ? 1 : c.reps === 1 ? 0.5 : 0), 0);
    const percent = Math.round(clamp(partialCredit / Math.max(1, totalCards), 0, 1) * 100);

    return {
      variationId: v.id,
      name: v.name,
      trigger: v.trigger,
      lineCount: v.lineCount,
      masteredCards,
      totalCards,
      percent,
    };
  });

  // === PILLAR 1: Principles & Variations (25 pts) ===
  const briefingDone = Boolean(briefing);
  const briefingPts = briefingDone ? 5 : 0;

  const trackedVars = variations.slice(0, TRACKED_VARIATIONS_CAP);
  let weightedSum = 0;
  let totalWeight = 0;
  let coveredVariations = 0;
  let totalTrackedMastered = 0;
  let totalTrackedCards = 0;

  for (const v of trackedVars) {
    const w = Math.sqrt(Math.max(1, v.lineCount));
    totalWeight += w;
    weightedSum += w * (v.percent / 100);
    totalTrackedMastered += v.masteredCards;
    totalTrackedCards += v.totalCards;
    if (v.percent >= 70) coveredVariations += 1;
  }

  const variationRatio = totalWeight > 0 ? weightedSum / totalWeight : 0;
  const linesPts = Math.round(clamp(variationRatio, 0, 1) * 20);
  const p1Points = briefingPts + linesPts;

  // === PILLAR 2: Off-Book Resilience / Sparring (20 pts) ===
  const familySparring = sparringResults.filter((s) => s.familyId === family.id);
  const sessionsCount = familySparring.length;
  const avgSparringAcc =
    sessionsCount > 0
      ? Math.round(familySparring.reduce((acc, s) => acc + s.accuracy, 0) / sessionsCount)
      : 0;
  const punishedBlunders = familySparring.reduce((acc, s) => acc + s.punishedBlunders, 0);
  const sparringConfidence = clamp(sessionsCount / 2, 0, 1);
  const blunderBonus = Math.min(0.1, punishedBlunders * 0.05);
  const p2Points =
    sessionsCount > 0
      ? Math.round(clamp(avgSparringAcc / 100 + blunderBonus, 0, 1) * sparringConfidence * 20)
      : 0;

  // === PILLAR 3: Opening Tactics (20 pts) ===
  const familyPack = puzzlePack.filter((p) => p.familyId === family.id);
  const packSolved = familyPack.filter((p) => solvedPuzzleIds.has(p.id)).length;
  const familySaved = savedPuzzles.filter((p) => p.familyId === family.id);
  const myCleared = familySaved.filter((p) => p.solvedCount > 0).length;
  const myPending = familySaved.filter((p) => p.solvedCount === 0).length;

  let tacticsRatio = 0;
  if (familyPack.length > 0) {
    const packTarget = Math.min(5, familyPack.length);
    const packRatio = clamp(packSolved / packTarget, 0, 1);
    if (familySaved.length > 0) {
      const myRatio = clamp(myCleared / familySaved.length, 0, 1);
      tacticsRatio = 0.75 * packRatio + 0.25 * myRatio;
    } else {
      tacticsRatio = packRatio;
    }
  } else if (familySaved.length > 0) {
    tacticsRatio = clamp(myCleared / Math.min(3, familySaved.length), 0, 1);
  }
  const p3Points = Math.round(tacticsRatio * 20);

  // === PILLAR 4: Real Human Battle Experience (35 pts) ===
  const familyGames = analyzedGames.filter((g) => g.familyId === family.id);
  const gamesCount = familyGames.length;
  const wins = familyGames.filter((g) => g.result === 'win').length;
  const draws = familyGames.filter((g) => g.result === 'draw').length;
  const losses = familyGames.filter((g) => g.result === 'loss').length;

  const avgOpeningAccuracy =
    gamesCount > 0
      ? Math.round(familyGames.reduce((acc, g) => acc + g.openingAccuracy, 0) / gamesCount)
      : 0;
  const avgOpeningEvalCp =
    gamesCount > 0
      ? Math.round(familyGames.reduce((acc, g) => acc + g.openingEvalCp, 0) / gamesCount)
      : 0;

  let p4Points = 0;
  if (gamesCount > 0) {
    const sampleConfidence = clamp(gamesCount / REAL_GAMES_TARGET, 0, 1);
    const survivalScore = clamp((avgOpeningEvalCp + 250) / 300, 0, 1);
    const accScore = clamp(avgOpeningAccuracy / 100, 0, 1);
    const bayesianWinrate = (wins + 0.5 * draws + 2.5) / (gamesCount + 5);
    const winScore = clamp(bayesianWinrate / 0.65, 0, 1);
    const quality = 0.45 * accScore + 0.35 * survivalScore + 0.2 * winScore;
    p4Points = Math.round(clamp(quality * sampleConfidence, 0, 1) * 35);
  }

  const localPercent = clamp(p1Points + p2Points + p3Points, 0, 65);
  const totalPercent = clamp(localPercent + p4Points, 0, 100);

  // Recommend single sharpest next step (Duolingo guided path)
  const firstUnfinishedVar = trackedVars.find((v) => v.percent < 70) ?? variations[0];
  let nextStep: { kind: NextStepKind; variationId?: string };
  if (!briefingDone) {
    nextStep = { kind: 'briefing' };
  } else if (linesPts < 14 && firstUnfinishedVar) {
    nextStep = { kind: 'learn', variationId: firstUnfinishedVar.variationId };
  } else if (p3Points < 12 && (familyPack.length > 0 || myPending > 0)) {
    nextStep = { kind: 'puzzles' };
  } else if (p2Points < 14) {
    nextStep = { kind: 'sparring' };
  } else if (p4Points < 25) {
    nextStep = { kind: 'review' };
  } else {
    nextStep = { kind: 'practice', variationId: firstUnfinishedVar?.variationId };
  }

  return {
    familyId: family.id,
    totalPercent,
    localPercent,
    pillars: {
      principlesAndLines: {
        points: p1Points,
        maxPoints: 25,
        percent: roundPct(p1Points, 25),
        briefingDone,
        masteredCards: totalTrackedMastered,
        totalCards: totalTrackedCards,
        coveredVariations,
        trackedVariations: trackedVars.length,
      },
      sparring: {
        points: p2Points,
        maxPoints: 20,
        percent: roundPct(p2Points, 20),
        sessionsCount,
        avgAccuracy: avgSparringAcc,
        punishedBlunders,
      },
      tactics: {
        points: p3Points,
        maxPoints: 20,
        percent: roundPct(p3Points, 20),
        packSolved,
        packTotal: familyPack.length,
        myCleared,
        myPending,
      },
      realGames: {
        locked: gamesCount === 0,
        points: p4Points,
        maxPoints: 35,
        percent: roundPct(p4Points, 35),
        gamesCount,
        targetGames: REAL_GAMES_TARGET,
        wins,
        draws,
        losses,
        avgOpeningAccuracy,
        avgOpeningEvalCp,
      },
    },
    variations,
    nextStep,
  };
}

/**
 * Lightweight O(N) mastery summary map for all 108 catalog cards on LibraryPage
 * without needing to fetch all 108 full family tree JSONs.
 */
export function computeLibraryMasteryMap(params: {
  families: OpeningFamilySummary[];
  briefings: BriefingProgressRecord[];
  srsCards: SrsCard[];
  sparringResults: SparringResultRecord[];
  puzzlePack: PuzzlePackItem[];
  solvedPuzzleIds: Set<string>;
  savedPuzzles: CustomPuzzle[];
  analyzedGames: AnalyzedGameRecord[];
}): Record<string, number> {
  const briefingSet = new Set(params.briefings.map((b) => b.familyId));
  const srsByFam = new Map<string, SrsCard[]>();
  for (const c of params.srsCards) {
    const arr = srsByFam.get(c.familyId) ?? [];
    arr.push(c);
    srsByFam.set(c.familyId, arr);
  }
  const sparByFam = new Map<string, SparringResultRecord[]>();
  for (const s of params.sparringResults) {
    const arr = sparByFam.get(s.familyId) ?? [];
    arr.push(s);
    sparByFam.set(s.familyId, arr);
  }
  const packTotalByFam = new Map<string, number>();
  const packSolvedByFam = new Map<string, number>();
  for (const p of params.puzzlePack) {
    packTotalByFam.set(p.familyId, (packTotalByFam.get(p.familyId) ?? 0) + 1);
    if (params.solvedPuzzleIds.has(p.id)) {
      packSolvedByFam.set(p.familyId, (packSolvedByFam.get(p.familyId) ?? 0) + 1);
    }
  }
  const savedByFam = new Map<string, CustomPuzzle[]>();
  for (const p of params.savedPuzzles) {
    const arr = savedByFam.get(p.familyId) ?? [];
    arr.push(p);
    savedByFam.set(p.familyId, arr);
  }
  const gamesByFam = new Map<string, AnalyzedGameRecord[]>();
  for (const g of params.analyzedGames) {
    if (!g.familyId) continue;
    const arr = gamesByFam.get(g.familyId) ?? [];
    arr.push(g);
    gamesByFam.set(g.familyId, arr);
  }

  const out: Record<string, number> = {};
  for (const fam of params.families) {
    let pts = 0;

    // Pillar 1 (25): briefing (5) + SRS cards mastered against expected top-variation target (20)
    if (briefingSet.has(fam.id)) pts += 5;
    const cards = srsByFam.get(fam.id) ?? [];
    if (cards.length > 0) {
      const credit = cards.reduce((acc, c) => acc + (c.reps >= 2 ? 1 : c.reps === 1 ? 0.5 : 0), 0);
      const expectedCards = Math.max(cards.length, Math.min(TRACKED_VARIATIONS_CAP, fam.variationCount) * 3);
      pts += Math.round(clamp(credit / Math.max(1, expectedCards), 0, 1) * 20);
    }

    // Pillar 2 (20): sparring
    const spars = sparByFam.get(fam.id) ?? [];
    if (spars.length > 0) {
      const avgAcc = spars.reduce((a, s) => a + s.accuracy, 0) / spars.length;
      const bonus = Math.min(0.1, spars.reduce((a, s) => a + s.punishedBlunders, 0) * 0.05);
      const conf = clamp(spars.length / 2, 0, 1);
      pts += Math.round(clamp(avgAcc / 100 + bonus, 0, 1) * conf * 20);
    }

    // Pillar 3 (20): tactics
    const packTot = packTotalByFam.get(fam.id) ?? 0;
    const packSol = packSolvedByFam.get(fam.id) ?? 0;
    const saved = savedByFam.get(fam.id) ?? [];
    const cleared = saved.filter((s) => s.solvedCount > 0).length;
    if (packTot > 0) {
      const packRatio = clamp(packSol / Math.min(5, packTot), 0, 1);
      const ratio = saved.length > 0 ? 0.75 * packRatio + 0.25 * clamp(cleared / saved.length, 0, 1) : packRatio;
      pts += Math.round(ratio * 20);
    } else if (saved.length > 0) {
      pts += Math.round(clamp(cleared / Math.min(3, saved.length), 0, 1) * 20);
    }

    // Pillar 4 (35): real games
    const games = gamesByFam.get(fam.id) ?? [];
    if (games.length > 0) {
      const conf = clamp(games.length / REAL_GAMES_TARGET, 0, 1);
      const avgAcc = games.reduce((a, g) => a + g.openingAccuracy, 0) / games.length;
      const avgCp = games.reduce((a, g) => a + g.openingEvalCp, 0) / games.length;
      const wins = games.filter((g) => g.result === 'win').length;
      const draws = games.filter((g) => g.result === 'draw').length;
      const survival = clamp((avgCp + 250) / 300, 0, 1);
      const bayes = (wins + 0.5 * draws + 2.5) / (games.length + 5);
      const quality = 0.45 * clamp(avgAcc / 100, 0, 1) + 0.35 * survival + 0.2 * clamp(bayes / 0.65, 0, 1);
      pts += Math.round(clamp(quality * conf, 0, 1) * 35);
    }

    out[fam.id] = clamp(pts, 0, 100);
  }
  return out;
}
