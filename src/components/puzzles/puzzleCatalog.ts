import type { CustomPuzzle, PuzzlePackItem, PuzzleTheme } from '../../types/chess';

export type PuzzleStatusFilter = 'all' | 'unsolved' | 'solved' | 'failed' | 'saved';
export type DifficultyBucket = 'all' | 'beginner' | 'club' | 'advanced' | 'master';
export type PuzzleSortOrder = 'asc' | 'desc';

export const PUZZLES_PER_PAGE = 24;

export const DIFFICULTY_BUCKETS: Array<{
  id: Exclude<DifficultyBucket, 'all'>;
  min: number;
  max: number;
}> = [
  { id: 'beginner', min: 0, max: 999 },
  { id: 'club', min: 1000, max: 1299 },
  { id: 'advanced', min: 1300, max: 1599 },
  { id: 'master', min: 1600, max: 9999 },
];

export function matchesDifficulty(rating: number, diff: DifficultyBucket): boolean {
  if (diff === 'all') return true;
  const bucket = DIFFICULTY_BUCKETS.find((b) => b.id === diff);
  if (!bucket) return true;
  return rating >= bucket.min && rating <= bucket.max;
}

export interface CatalogPackEntry {
  puzzle: PuzzlePackItem;
  /** 1-based global catalog index (#1..#500) */
  catalogNumber: number;
}

export function buildCatalogEntries(pack: PuzzlePackItem[]): CatalogPackEntry[] {
  return pack.map((puzzle, idx) => ({ puzzle, catalogNumber: idx + 1 }));
}

export function filterPackBase(
  entries: CatalogPackEntry[],
  opts: {
    diff: DifficultyBucket;
    opening: string;
    theme: PuzzleTheme | 'all';
  },
): CatalogPackEntry[] {
  return entries.filter(({ puzzle }) => {
    if (!matchesDifficulty(puzzle.rating, opts.diff)) return false;
    if (opts.opening !== 'all' && puzzle.familyId !== opts.opening) return false;
    if (opts.theme !== 'all' && !puzzle.themes.includes(opts.theme)) return false;
    return true;
  });
}

export function filterPackEntries(
  entries: CatalogPackEntry[],
  opts: {
    status: Exclude<PuzzleStatusFilter, 'saved'>;
    diff: DifficultyBucket;
    opening: string;
    theme: PuzzleTheme | 'all';
    sort: PuzzleSortOrder;
    solvedIds: ReadonlySet<string>;
    failedIds: ReadonlySet<string>;
  },
): CatalogPackEntry[] {
  const base = filterPackBase(entries, opts);
  const byStatus = base.filter(({ puzzle }) => {
    if (opts.status === 'solved') return opts.solvedIds.has(puzzle.id);
    if (opts.status === 'unsolved') return !opts.solvedIds.has(puzzle.id);
    if (opts.status === 'failed') return opts.failedIds.has(puzzle.id) && !opts.solvedIds.has(puzzle.id);
    return true;
  });
  return opts.sort === 'desc' ? [...byStatus].reverse() : byStatus;
}

export function filterSavedPuzzles(
  saved: CustomPuzzle[],
  opts: {
    opening: string;
    sort: PuzzleSortOrder;
  },
): CustomPuzzle[] {
  const list = opts.opening === 'all' ? saved : saved.filter((p) => p.familyId === opts.opening);
  if (opts.sort === 'asc') {
    return [...list].sort((a, b) => (a.rating ?? 1200) - (b.rating ?? 1200));
  }
  // Default 'desc' for saved shows newest bookmarked first
  return [...list].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/**
 * Picks the next global puzzle for the primary "Continue" Hero CTA:
 *  1. First untouched unsolved puzzle (#1..#500) so a tough failed puzzle never traps "Continue"
 *  2. If every untouched puzzle is finished, falls back to the first failed-but-unsolved puzzle
 *  3. Returns null only when ALL 500 puzzles are solved
 */
export function pickGlobalNextUnsolved(
  entries: CatalogPackEntry[],
  solvedIds: ReadonlySet<string>,
  failedIds: ReadonlySet<string>,
): CatalogPackEntry | null {
  const firstUntouched = entries.find(
    ({ puzzle }) => !solvedIds.has(puzzle.id) && !failedIds.has(puzzle.id),
  );
  if (firstUntouched) return firstUntouched;
  return entries.find(({ puzzle }) => !solvedIds.has(puzzle.id)) ?? null;
}

export function getPaginationRange(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const out: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) out.push('ellipsis');
  for (let p = left; p <= right; p++) {
    out.push(p);
  }
  if (right < totalPages - 1) out.push('ellipsis');
  out.push(totalPages);
  return out;
}
