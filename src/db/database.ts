import Dexie, { type EntityTable } from 'dexie';
import type {
  AnalyzedGameRecord,
  BriefingProgressRecord,
  CustomPuzzle,
  EngineEval,
  FullGameReviewRecord,
  Side,
  SparringResultRecord,
  SrsCard,
  TrackProgressRecord,
} from '../types/chess';

export interface FavouriteRecord {
  familyId: string;
  addedAt: number;
}

export interface EvalCacheRecord extends EngineEval {
  fenKey: string;
  updatedAt: number;
}

export interface UserStatsRecord {
  key: 'global';
  streakDays: number;
  lastActiveDate: string;
  totalDrillsCompleted: number;
  totalPuzzlesSolved: number;
  puzzleRating?: number;
  puzzleStreak?: number;
  bestRushScore?: number;
  solvedPuzzleIds?: string[];
  failedPuzzleIds?: string[];
}

class RookeryDatabase extends Dexie {
  favourites!: EntityTable<FavouriteRecord, 'familyId'>;
  srsCards!: EntityTable<SrsCard, 'id'>;
  puzzles!: EntityTable<CustomPuzzle, 'id'>;
  evalCache!: EntityTable<EvalCacheRecord, 'fenKey'>;
  userStats!: EntityTable<UserStatsRecord, 'key'>;
  briefingProgress!: EntityTable<BriefingProgressRecord, 'familyId'>;
  sparringResults!: EntityTable<SparringResultRecord, 'id'>;
  analyzedGames!: EntityTable<AnalyzedGameRecord, 'id'>;
  trackProgress!: EntityTable<TrackProgressRecord, 'key'>;
  fullReviews!: EntityTable<FullGameReviewRecord, 'id'>;

  constructor() {
    super('RookeryDB');
    this.version(1).stores({
      favourites: 'familyId, addedAt',
      srsCards: 'id, familyId, variationId, dueAt',
      puzzles: 'id, familyId, source, createdAt',
      evalCache: 'fenKey, updatedAt',
      userStats: 'key',
    });
    this.version(2).stores({
      favourites: 'familyId, addedAt',
      srsCards: 'id, familyId, variationId, dueAt',
      puzzles: 'id, familyId, source, createdAt',
      evalCache: 'fenKey, updatedAt',
      userStats: 'key',
      briefingProgress: 'familyId, completedAt',
      sparringResults: 'id, familyId, side, completedAt',
      analyzedGames: 'id, familyId, source, playedAt, externalId',
    });
    this.version(3).stores({
      favourites: 'familyId, addedAt',
      srsCards: 'id, familyId, variationId, dueAt',
      puzzles: 'id, familyId, source, createdAt',
      evalCache: 'fenKey, updatedAt',
      userStats: 'key',
      briefingProgress: 'familyId, completedAt',
      sparringResults: 'id, familyId, side, completedAt',
      analyzedGames: 'id, familyId, source, playedAt, externalId',
      trackProgress: 'key, familyId, side, variationId, updatedAt',
    });
    this.version(4).stores({
      favourites: 'familyId, addedAt',
      srsCards: 'id, familyId, variationId, dueAt',
      puzzles: 'id, familyId, source, createdAt',
      evalCache: 'fenKey, updatedAt',
      userStats: 'key',
      briefingProgress: 'familyId, completedAt',
      sparringResults: 'id, familyId, side, completedAt',
      analyzedGames: 'id, familyId, source, playedAt, externalId',
      trackProgress: 'key, familyId, side, variationId, updatedAt',
      fullReviews: 'id, familyId, source, playedAt, analyzedAt',
    });
  }
}

export const db = new RookeryDatabase();

export function normalizeFenKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export async function recordActivity(kind: 'drill' | 'puzzle'): Promise<UserStatsRecord> {
  const today = new Date().toISOString().slice(0, 10);
  const existing = await db.userStats.get('global');

  if (!existing) {
    const fresh: UserStatsRecord = {
      key: 'global',
      streakDays: 1,
      lastActiveDate: today,
      totalDrillsCompleted: kind === 'drill' ? 1 : 0,
      totalPuzzlesSolved: kind === 'puzzle' ? 1 : 0,
    };
    await db.userStats.put(fresh);
    return fresh;
  }

  let nextStreak = Math.max(1, existing.streakDays);
  if (existing.lastActiveDate !== today) {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    nextStreak = existing.lastActiveDate === yesterday ? existing.streakDays + 1 : 1;
  }

  const updated: UserStatsRecord = {
    ...existing,
    streakDays: nextStreak,
    lastActiveDate: today,
    totalDrillsCompleted: existing.totalDrillsCompleted + (kind === 'drill' ? 1 : 0),
    totalPuzzlesSolved: existing.totalPuzzlesSolved + (kind === 'puzzle' ? 1 : 0),
  };
  await db.userStats.put(updated);
  return updated;
}

export async function getPuzzleStats(): Promise<{
  rating: number;
  streak: number;
  bestRushScore: number;
  solvedIds: string[];
  failedIds: string[];
}> {
  const rec = await db.userStats.get('global');
  return {
    rating: rec?.puzzleRating ?? 1200,
    streak: rec?.puzzleStreak ?? 0,
    bestRushScore: rec?.bestRushScore ?? 0,
    solvedIds: rec?.solvedPuzzleIds ?? [],
    failedIds: rec?.failedPuzzleIds ?? [],
  };
}

export async function savePuzzleOutcome(params: {
  puzzleId: string;
  solvedCleanly: boolean;
  newRating: number;
}): Promise<{
  rating: number;
  streak: number;
  bestRushScore: number;
  solvedIds: string[];
  failedIds: string[];
}> {
  const today = new Date().toISOString().slice(0, 10);
  const existing = await db.userStats.get('global');
  const prevSolved = new Set(existing?.solvedPuzzleIds ?? []);
  const prevFailed = new Set(existing?.failedPuzzleIds ?? []);
  if (params.solvedCleanly) {
    prevSolved.add(params.puzzleId);
    prevFailed.delete(params.puzzleId);
  } else if (!prevSolved.has(params.puzzleId)) {
    prevFailed.add(params.puzzleId);
  }
  const solvedIds = Array.from(prevSolved);
  const failedIds = Array.from(prevFailed);
  const nextStreak = params.solvedCleanly ? (existing?.puzzleStreak ?? 0) + 1 : 0;

  const updated: UserStatsRecord = {
    key: 'global',
    streakDays: existing?.streakDays ?? (params.solvedCleanly ? 1 : 0),
    lastActiveDate: today,
    totalDrillsCompleted: existing?.totalDrillsCompleted ?? 0,
    totalPuzzlesSolved: (existing?.totalPuzzlesSolved ?? 0) + (params.solvedCleanly ? 1 : 0),
    puzzleRating: params.newRating,
    puzzleStreak: nextStreak,
    bestRushScore: existing?.bestRushScore ?? 0,
    solvedPuzzleIds: solvedIds,
    failedPuzzleIds: failedIds,
  };
  await db.userStats.put(updated);
  return {
    rating: params.newRating,
    streak: nextStreak,
    bestRushScore: updated.bestRushScore ?? 0,
    solvedIds,
    failedIds,
  };
}

export async function saveRushBestScore(score: number): Promise<number> {
  const today = new Date().toISOString().slice(0, 10);
  const existing = await db.userStats.get('global');
  const best = Math.max(score, existing?.bestRushScore ?? 0);
  const updated: UserStatsRecord = {
    key: 'global',
    streakDays: existing?.streakDays ?? (score > 0 ? 1 : 0),
    lastActiveDate: today,
    totalDrillsCompleted: existing?.totalDrillsCompleted ?? 0,
    totalPuzzlesSolved: existing?.totalPuzzlesSolved ?? 0,
    puzzleRating: existing?.puzzleRating ?? 1200,
    puzzleStreak: existing?.puzzleStreak ?? 0,
    bestRushScore: best,
    solvedPuzzleIds: existing?.solvedPuzzleIds ?? [],
    failedPuzzleIds: existing?.failedPuzzleIds ?? [],
  };
  await db.userStats.put(updated);
  return best;
}

export async function saveBriefingCompletion(params: {
  familyId: string;
  quizScore: number;
  quizTotal: number;
}): Promise<BriefingProgressRecord> {
  const existing = await db.briefingProgress.get(params.familyId);
  const record: BriefingProgressRecord = {
    familyId: params.familyId,
    completedAt: Date.now(),
    quizScore: Math.max(existing?.quizScore ?? 0, params.quizScore),
    quizTotal: params.quizTotal,
  };
  await db.briefingProgress.put(record);
  await recordActivity('drill');
  return record;
}

export function makeTrackKey(familyId: string, side: Side, variationId: string): string {
  return `${familyId}::${side}::${variationId}`;
}

export async function saveTrackIdeaDone(params: {
  familyId: string;
  side: Side;
  variationId: string;
  quizScore: number;
  quizTotal: number;
}): Promise<TrackProgressRecord> {
  const key = makeTrackKey(params.familyId, params.side, params.variationId);
  const existing = await db.trackProgress.get(key);
  const record: TrackProgressRecord = {
    key,
    familyId: params.familyId,
    side: params.side,
    variationId: params.variationId,
    ideaDone: true,
    completedDeviationIds: existing?.completedDeviationIds ?? [],
    solvedTacticIds: existing?.solvedTacticIds ?? [],
    updatedAt: Date.now(),
  };
  await db.trackProgress.put(record);
  await saveBriefingCompletion({
    familyId: params.familyId,
    quizScore: params.quizScore,
    quizTotal: params.quizTotal,
  });
  return record;
}

export async function recordTrackDeviationCompleted(params: {
  familyId: string;
  side: Side;
  variationId: string;
  deviationVarId: string;
}): Promise<TrackProgressRecord> {
  const key = makeTrackKey(params.familyId, params.side, params.variationId);
  const existing = await db.trackProgress.get(key);
  const prev = new Set(existing?.completedDeviationIds ?? []);
  prev.add(params.deviationVarId);
  const record: TrackProgressRecord = {
    key,
    familyId: params.familyId,
    side: params.side,
    variationId: params.variationId,
    ideaDone: existing?.ideaDone ?? false,
    completedDeviationIds: Array.from(prev),
    solvedTacticIds: existing?.solvedTacticIds ?? [],
    updatedAt: Date.now(),
  };
  await db.trackProgress.put(record);
  return record;
}

export async function recordTrackTacticSolved(params: {
  familyId: string;
  side: Side;
  variationId: string;
  puzzleId: string;
}): Promise<TrackProgressRecord> {
  const key = makeTrackKey(params.familyId, params.side, params.variationId);
  const existing = await db.trackProgress.get(key);
  const prev = new Set(existing?.solvedTacticIds ?? []);
  prev.add(params.puzzleId);
  const record: TrackProgressRecord = {
    key,
    familyId: params.familyId,
    side: params.side,
    variationId: params.variationId,
    ideaDone: existing?.ideaDone ?? false,
    completedDeviationIds: existing?.completedDeviationIds ?? [],
    solvedTacticIds: Array.from(prev),
    updatedAt: Date.now(),
  };
  await db.trackProgress.put(record);
  return record;
}

export async function saveTrackTrapsCompleted(params: {
  familyId: string;
  side: Side;
  variationId: string;
  trapIds: string[];
}): Promise<TrackProgressRecord> {
  const key = makeTrackKey(params.familyId, params.side, params.variationId);
  const existing = await db.trackProgress.get(key);
  const prev = new Set(existing?.solvedTacticIds ?? []);
  for (const id of params.trapIds) prev.add(id);
  const record: TrackProgressRecord = {
    key,
    familyId: params.familyId,
    side: params.side,
    variationId: params.variationId,
    ideaDone: existing?.ideaDone ?? false,
    completedDeviationIds: existing?.completedDeviationIds ?? [],
    solvedTacticIds: Array.from(prev),
    updatedAt: Date.now(),
  };
  await db.trackProgress.put(record);
  await recordActivity('puzzle');
  return record;
}

export async function saveSparringResult(params: {
  familyId: string;
  variationId?: string;
  side: Side;
  style: 'club' | 'traps' | 'master';
  accuracy: number;
  movesPlayed: number;
  punishedBlunders: number;
}): Promise<SparringResultRecord> {
  const record: SparringResultRecord = {
    id: `spar-${params.familyId}-${Date.now()}`,
    familyId: params.familyId,
    variationId: params.variationId,
    side: params.side,
    style: params.style,
    accuracy: Math.max(0, Math.min(100, Math.round(params.accuracy))),
    movesPlayed: params.movesPlayed,
    punishedBlunders: params.punishedBlunders,
    completedAt: Date.now(),
  };
  await db.sparringResults.put(record);
  return record;
}
