import { makeTrackKey } from '../db/database';
import type {
  AnalyzedGameRecord,
  BriefingProgressRecord,
  CourseStageItem,
  CustomPuzzle,
  OpeningFamilyTree,
  OpeningVariation,
  PuzzlePackItem,
  Side,
  SparringResultRecord,
  SrsCard,
  TrackMasteryResult,
  TrackProgressRecord,
} from '../types/chess';

const REAL_GAMES_TRACK_TARGET = 5;
const TACTICS_TRACK_TARGET = 5;
const SPARRING_TRACK_TARGET = 2;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pct(points: number, maxPoints: number): number {
  if (maxPoints <= 0) return 0;
  return Math.round(clamp(points / maxPoints, 0, 1) * 100);
}

/**
 * Picks up to 3 top opponent-deviation variations within the opening family
 * that the opponent can genuinely FORCE against a player aiming for `variation` as `side`.
 *
 * Mathematical compatibility rule:
 * Compare sibling `v.baseMoves` against `variation.baseMoves` from ply 1 and find the FIRST
 * divergence ply `k`:
 *  - If `v.baseMoves` has no divergence (it is just a shorter prefix of `variation`), skip it.
 *  - If the move at `v.baseMoves[k]` belongs to `oppSide` (the opponent deviated FIRST while
 *    every prior move by our side stayed true to our repertoire!), keep `v`.
 *  - If the move at `v.baseMoves[k]` belongs to `side` (our side would have had to abandon its
 *    own move order — e.g. 5...Nc6 Richter-Rauzer when studying 5...g6 Dragon!), reject `v`.
 *  - Deduplicate by the opponent's divergence move `(ply, uci)` so two siblings for the exact
 *    same opponent move (e.g. Smith-Morra Accepted & Declined both after 2. d4) don't crowd out
 *    distinct deviations like Alapin (2. c3) or Closed (2. Nc3).
 */
export function getOpponentDeviationsForTrack(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  side: Side,
): OpeningVariation[] {
  const oppSide: Side = side === 'white' ? 'black' : 'white';
  const siblings = family.variations.filter((v) => v.id !== variation.id);
  if (!siblings.length) return [];

  const targetBase = variation.baseMoves;
  const compatible: Array<{ v: OpeningVariation; divKey: string }> = [];

  for (const v of siblings) {
    if (!v.baseMoves.length) continue;
    let firstDiffIdx = -1;
    for (let i = 0; i < v.baseMoves.length; i++) {
      const targetStep = targetBase[i];
      if (!targetStep || targetStep.uci !== v.baseMoves[i].uci) {
        firstDiffIdx = i;
        break;
      }
    }
    // Skip shorter strict prefixes of our own variation (e.g. generic "Modern Variations" 2. Nf3 d6)
    if (firstDiffIdx < 0) continue;

    const divStep = v.baseMoves[firstDiffIdx];
    const divMover: Side = divStep.ply % 2 === 1 ? 'white' : 'black';
    if (divMover !== oppSide) continue;

    compatible.push({ v, divKey: `${divStep.ply}:${divStep.uci}` });
  }

  if (compatible.length > 0) {
    const sorted = compatible.sort((a, b) => b.v.lineCount - a.v.lineCount);
    const deduped: OpeningVariation[] = [];
    const seenKeys = new Set<string>();
    for (const item of sorted) {
      if (seenKeys.has(item.divKey)) continue;
      seenKeys.add(item.divKey);
      deduped.push(item.v);
      if (deduped.length >= 3) break;
    }
    return deduped;
  }

  // Fallback for tiny families where every sibling branches on the player's own side
  const opponentTriggered = siblings.filter((v) => {
    const lastBase = v.baseMoves[v.baseMoves.length - 1];
    if (!lastBase) return false;
    const mover: Side = lastBase.ply % 2 === 1 ? 'white' : 'black';
    return mover === oppSide;
  });

  const pool = opponentTriggered.length > 0 ? opponentTriggered : siblings;
  return [...pool].sort((a, b) => b.lineCount - a.lineCount).slice(0, 3);
}

/**
 * Picks the next UNCOMPLETED opponent deviation after `currentId` (or null once ALL deviations are done!).
 * Never loops back endlessly to already-completed deviations when Stage 4 is finished.
 */
export function pickNextIncompleteDeviationId(
  deviationIds: string[],
  currentId: string | null | undefined,
  completedIds: ReadonlySet<string>,
): string | null {
  if (deviationIds.length === 0) return null;
  const curIdx = currentId ? deviationIds.indexOf(currentId) : -1;
  for (let offset = 1; offset <= deviationIds.length; offset++) {
    const idx = curIdx >= 0 ? (curIdx + offset) % deviationIds.length : offset - 1;
    const cand = deviationIds[idx];
    if (cand && !completedIds.has(cand)) {
      return cand;
    }
  }
  return null;
}

/**
 * Computes honest 0..100% 6-stage mastery for ONE specific user track (Opening + Side + Variation).
 *
 * Exact weights (sum = 100%):
 *  1. Idea & Plan (10%)           — Core opening principles lesson on board
 *  2. Main Lines (25%)            — SRS mastery of THIS chosen variation for THIS side
 *  3. Traps & Tactics (15%)       — 5 tactical puzzles for this opening/side
 *  4. Opponent Deviations (15%)   — Up to 3 top opponent deviations before/around this branch
 *  5. Bot Sparring (15%)          — 2 sparring sessions at high accuracy from this branch/side
 *  6. Real Human Games (20%)      — 5 analyzed Chess.com / Lichess / PGN games for this side
 *
 * Acceptance Guarantee: Completing all 6 stages for e.g. "Sicilian · Black · Dragon" reaches 100%
 * without forcing the player to study 23 unrelated Sicilian variations.
 */
export function computeTrackMastery(params: {
  family: OpeningFamilyTree;
  variation: OpeningVariation;
  side: Side;
  trackProgress: TrackProgressRecord | null;
  legacyBriefing: BriefingProgressRecord | null;
  srsCards: SrsCard[];
  sparringResults: SparringResultRecord[];
  puzzlePack: PuzzlePackItem[];
  solvedPuzzleIds: Set<string>;
  savedPuzzles: CustomPuzzle[];
  analyzedGames: AnalyzedGameRecord[];
  /** Exact verified Stage 3 chapter count for this opening+variation+side (0 = Coming Soon, no fake 5-puzzle fallback) */
  trapTargetCount?: number;
}): TrackMasteryResult {
  const {
    family,
    variation,
    side,
    trackProgress,
    legacyBriefing,
    srsCards,
    sparringResults,
    puzzlePack,
    solvedPuzzleIds,
    savedPuzzles,
    analyzedGames,
    trapTargetCount,
  } = params;

  const trackKey = makeTrackKey(family.id, side, variation.id);

  // === STAGE 1: Idea & Plan (10 pts) ===
  const ideaDone = Boolean(trackProgress?.ideaDone || legacyBriefing);
  const s1Points = ideaDone ? 10 : 0;
  const stage1: CourseStageItem = {
    id: 'idea',
    order: 1,
    points: s1Points,
    maxPoints: 10,
    percent: ideaDone ? 100 : 0,
    done: ideaDone,
    currentCount: ideaDone ? 1 : 0,
    targetCount: 1,
  };

  // === STAGE 2: Main Lines of THIS chosen variation (25 pts) ===
  const varSrs = srsCards.filter(
    (c) => c.familyId === family.id && c.variationId === variation.id && c.side === side,
  );
  const estimatedCards = Math.max(
    2,
    Math.min(6, Math.ceil(Math.max(2, variation.maxPly - family.rootMoves.length) / 2)),
  );
  const totalVarCards = varSrs.length > 0 ? varSrs.length : estimatedCards;
  const masteredVarCards = varSrs.filter((c) => c.reps >= 2).length;
  const practicedVarCards = varSrs.filter((c) => c.reps >= 1).length;
  const partialVarCredit = varSrs.reduce(
    (acc, c) => acc + (c.reps >= 2 ? 1 : c.reps === 1 ? 0.5 : 0),
    0,
  );
  const s2Ratio = clamp(partialVarCredit / Math.max(1, totalVarCards), 0, 1);
  const s2Points = Math.round(s2Ratio * 25);
  const stage2: CourseStageItem = {
    id: 'lines',
    order: 2,
    points: s2Points,
    maxPoints: 25,
    percent: pct(s2Points, 25),
    done: s2Points >= 23 || (varSrs.length > 0 && masteredVarCards === varSrs.length),
    currentCount: practicedVarCards,
    targetCount: totalVarCards,
  };

  // === STAGE 3: Traps & Tactics (15 pts — dynamic natural chapter count, zero random puzzle fallback) ===
  const hasExplicitTrapCount = typeof trapTargetCount === 'number';
  const stage3ComingSoon = hasExplicitTrapCount && trapTargetCount === 0;
  const s3Target = hasExplicitTrapCount ? trapTargetCount : TACTICS_TRACK_TARGET;

  const solvedFromTrack = trackProgress?.solvedTacticIds.length ?? 0;
  let tacticsCurrent = 0;
  if (!stage3ComingSoon) {
    if (hasExplicitTrapCount) {
      tacticsCurrent = Math.min(s3Target, solvedFromTrack);
    } else {
      const familySidePack = puzzlePack.filter((p) => p.familyId === family.id && p.side === side);
      const familyAnyPack = puzzlePack.filter((p) => p.familyId === family.id);
      const relevantPack = familySidePack.length >= 3 ? familySidePack : familyAnyPack;
      const solvedFromPack = relevantPack.filter((p) => solvedPuzzleIds.has(p.id)).length;
      const solvedFromSaved = savedPuzzles.filter(
        (p) => p.familyId === family.id && p.side === side && p.solvedCount > 0,
      ).length;
      tacticsCurrent = Math.min(
        s3Target,
        Math.max(solvedFromTrack, solvedFromPack + solvedFromSaved),
      );
    }
  }

  const s3Points = stage3ComingSoon
    ? 0
    : Math.round(clamp(tacticsCurrent / Math.max(1, s3Target), 0, 1) * 15);
  const stage3: CourseStageItem = {
    id: 'tactics',
    order: 3,
    points: s3Points,
    maxPoints: 15,
    percent: stage3ComingSoon ? 0 : pct(s3Points, 15),
    done: !stage3ComingSoon && tacticsCurrent >= s3Target,
    locked: stage3ComingSoon,
    comingSoon: stage3ComingSoon,
    currentCount: stage3ComingSoon ? 0 : Math.min(s3Target, tacticsCurrent),
    targetCount: s3Target,
  };

  // === STAGE 4: Opponent Deviations (15 pts) ===
  const deviations = getOpponentDeviationsForTrack(family, variation, side);
  const deviationIds = deviations.map((d) => d.id);
  const completedDevSet = new Set(trackProgress?.completedDeviationIds ?? []);

  // Also credit any deviation variation the user already mastered in SRS for this side
  for (const d of deviations) {
    const dCards = srsCards.filter(
      (c) => c.familyId === family.id && c.variationId === d.id && c.side === side,
    );
    if (dCards.length > 0 && dCards.some((c) => c.reps >= 1)) {
      completedDevSet.add(d.id);
    }
  }

  const devTarget = Math.max(1, deviationIds.length);
  const devDoneCount =
    deviationIds.length > 0
      ? deviationIds.filter((id) => completedDevSet.has(id)).length
      : completedDevSet.size > 0
        ? 1
        : 0;
  const s4Points = Math.round(clamp(devDoneCount / devTarget, 0, 1) * 15);
  const stage4: CourseStageItem = {
    id: 'deviations',
    order: 4,
    points: s4Points,
    maxPoints: 15,
    percent: pct(s4Points, 15),
    done: devDoneCount >= devTarget,
    currentCount: Math.min(devTarget, devDoneCount),
    targetCount: devTarget,
  };

  // === STAGE 5: Bot Sparring (15 pts) ===
  const matchingSparrings = sparringResults.filter(
    (s) =>
      s.familyId === family.id &&
      s.side === side &&
      (!s.variationId || s.variationId === variation.id),
  );
  const sparCount = matchingSparrings.length;
  const avgSparAcc =
    sparCount > 0
      ? matchingSparrings.reduce((acc, s) => acc + s.accuracy, 0) / sparCount
      : 0;
  const punished = matchingSparrings.reduce((acc, s) => acc + s.punishedBlunders, 0);
  const sparConf = clamp(sparCount / SPARRING_TRACK_TARGET, 0, 1);
  const sparQuality = clamp(avgSparAcc / 90 + Math.min(0.1, punished * 0.05), 0, 1);
  const s5Points = sparCount > 0 ? Math.round(sparQuality * sparConf * 15) : 0;
  const stage5: CourseStageItem = {
    id: 'sparring',
    order: 5,
    points: s5Points,
    maxPoints: 15,
    percent: pct(s5Points, 15),
    done: sparCount >= SPARRING_TRACK_TARGET && s5Points >= 13,
    locked: true,
    comingSoon: true,
    currentCount: Math.min(SPARRING_TRACK_TARGET, sparCount),
    targetCount: SPARRING_TRACK_TARGET,
  };

  // === STAGE 6: Real Human Games (20 pts — coming soon / locked for public beta) ===
  const allPrepDone = stage1.done && stage2.done && stage3.done && stage4.done && stage5.done;
  const realGames = analyzedGames.filter(
    (g) => g.familyId === family.id && g.playerSide === side,
  );
  const gCount = realGames.length;
  let s6Points = 0;
  if (allPrepDone && gCount > 0) {
    const conf = clamp(gCount / REAL_GAMES_TRACK_TARGET, 0, 1);
    const avgAcc = realGames.reduce((a, g) => a + g.openingAccuracy, 0) / gCount;
    const avgCp = realGames.reduce((a, g) => a + g.openingEvalCp, 0) / gCount;
    const wins = realGames.filter((g) => g.result === 'win').length;
    const draws = realGames.filter((g) => g.result === 'draw').length;
    const survival = clamp((avgCp + 220) / 260, 0, 1);
    const bayes = (wins + 0.5 * draws + 2) / (gCount + 4);
    const quality =
      0.45 * clamp(avgAcc / 92, 0, 1) +
      0.35 * survival +
      0.2 * clamp(bayes / 0.62, 0, 1);
    s6Points = Math.round(clamp(quality * conf, 0, 1) * 20);
  }
  const stage6: CourseStageItem = {
    id: 'real_games',
    order: 6,
    points: s6Points,
    maxPoints: 20,
    percent: pct(s6Points, 20),
    done: allPrepDone && gCount >= REAL_GAMES_TRACK_TARGET && s6Points >= 17,
    locked: true,
    comingSoon: true,
    currentCount: allPrepDone ? Math.min(REAL_GAMES_TRACK_TARGET, gCount) : 0,
    targetCount: REAL_GAMES_TRACK_TARGET,
  };

  const stages: [
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
  ] = [stage1, stage2, stage3, stage4, stage5, stage6];

  const localPercent = clamp(s1Points + s2Points + s3Points + s4Points + s5Points, 0, 80);
  const totalPercent = clamp(localPercent + s6Points, 0, 100);

  const firstIncompletePlayable = stages.findIndex((st) => !st.done && !st.locked);
  const activeStageIndex = firstIncompletePlayable >= 0 ? firstIncompletePlayable : 0;

  return {
    trackKey,
    familyId: family.id,
    side,
    variationId: variation.id,
    totalPercent,
    localPercent,
    realGamesPercent: s6Points,
    activeStageIndex,
    stages,
    deviationVariationIds: deviationIds,
  };
}
