import Dexie, { type EntityTable } from 'dexie';
import type { CustomPuzzle, EngineEval, SrsCard } from '../types/chess';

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
}

class RookeryDatabase extends Dexie {
  favourites!: EntityTable<FavouriteRecord, 'familyId'>;
  srsCards!: EntityTable<SrsCard, 'id'>;
  puzzles!: EntityTable<CustomPuzzle, 'id'>;
  evalCache!: EntityTable<EvalCacheRecord, 'fenKey'>;
  userStats!: EntityTable<UserStatsRecord, 'key'>;

  constructor() {
    super('RookeryDB');
    this.version(1).stores({
      favourites: 'familyId, addedAt',
      srsCards: 'id, familyId, variationId, dueAt',
      puzzles: 'id, familyId, source, createdAt',
      evalCache: 'fenKey, updatedAt',
      userStats: 'key',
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

  let nextStreak = existing.streakDays;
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
