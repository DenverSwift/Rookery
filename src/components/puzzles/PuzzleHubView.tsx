import { memo, useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Play,
  Puzzle,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { MiniBoard } from '../chess/MiniBoard';
import { SideIcon } from '../chess/SideIcon';
import { CustomSelect, type CustomSelectOption } from '../ui/CustomSelect';
import { useT } from '../../i18n/useT';
import { getAllOpeningNameAliases, localizeOpeningName } from '../../i18n/openingNames';
import {
  DIFFICULTY_BUCKETS,
  PUZZLES_PER_PAGE,
  filterPackBase,
  filterPackEntries,
  filterSavedPuzzles,
  getPaginationRange,
  matchesDifficulty,
  pickGlobalNextUnsolved,
  type CatalogPackEntry,
  type DifficultyBucket,
  type PuzzleSortOrder,
  type PuzzleStatusFilter,
} from './puzzleCatalog';
import type { CustomPuzzle, Lang, PuzzleTheme } from '../../types/chess';

const ALL_THEMES: PuzzleTheme[] = ['mate', 'fork', 'pin', 'tactics', 'opening', 'positional'];

interface PuzzleHubViewProps {
  lang: Lang;
  loading: boolean;
  entries: CatalogPackEntry[];
  savedPuzzles: CustomPuzzle[];
  solvedIds: ReadonlySet<string>;
  failedIds: ReadonlySet<string>;
  userRating: number;
  puzzleStreak: number;
  bestRushScore: number;
  // Active Hub URL filters
  status: PuzzleStatusFilter;
  diff: DifficultyBucket;
  opening: string;
  theme: PuzzleTheme | 'all';
  sort: PuzzleSortOrder;
  page: number;
  onChangeFilter: (patch: {
    status?: PuzzleStatusFilter;
    diff?: DifficultyBucket;
    opening?: string;
    theme?: PuzzleTheme | 'all';
    sort?: PuzzleSortOrder;
    page?: number;
  }) => void;
  onResetFilters: () => void;
  onLaunchGlobalSequential: (entry: CatalogPackEntry) => void;
  onLaunchGlobalRandom: () => void;
  onLaunchRush: () => void;
  onLaunchFilteredQueue: (mode: 'sequential' | 'random', startId?: string) => void;
  onDeleteSaved: (id: string) => void;
}

function getDifficultyLabel(id: DifficultyBucket, lang: Lang): string {
  if (id === 'all') {
    return lang === 'ru' ? 'Все уровни' : lang === 'uk' ? 'Усі рівні' : 'All ratings';
  }
  if (id === 'beginner') {
    return lang === 'ru' ? 'Новичок (< 1000)' : lang === 'uk' ? 'Новачок (< 1000)' : 'Beginner (< 1000)';
  }
  if (id === 'club') {
    return lang === 'ru' ? 'Клубный (1000–1299)' : lang === 'uk' ? 'Клубний (1000–1299)' : 'Club (1000–1299)';
  }
  if (id === 'advanced') {
    return lang === 'ru' ? 'Продвинутый (1300–1599)' : lang === 'uk' ? 'Просунутий (1300–1599)' : 'Advanced (1300–1599)';
  }
  return lang === 'ru' ? 'Мастер (1600+)' : lang === 'uk' ? 'Майстер (1600+)' : 'Master (1600+)';
}

function formatMoveCount(lang: Lang, count: number): string {
  if (lang === 'en') return count === 1 ? '1 move' : `${count} moves`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (lang === 'uk') {
    if (mod10 === 1 && mod100 !== 11) return `${count} хід`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} ходи`;
    return `${count} ходів`;
  }
  if (mod10 === 1 && mod100 !== 11) return `${count} ход`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} хода`;
  return `${count} ходов`;
}

export const PuzzleHubView = memo(function PuzzleHubView({
  lang,
  loading,
  entries,
  savedPuzzles,
  solvedIds,
  failedIds,
  userRating,
  puzzleStreak,
  bestRushScore,
  status,
  diff,
  opening,
  theme,
  sort,
  page,
  onChangeFilter,
  onResetFilters,
  onLaunchGlobalSequential,
  onLaunchGlobalRandom,
  onLaunchRush,
  onLaunchFilteredQueue,
  onDeleteSaved,
}: PuzzleHubViewProps) {
  const t = useT();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const totalPack = entries.length;
  const totalSolvedPack = useMemo(
    () => entries.filter(({ puzzle }) => solvedIds.has(puzzle.id)).length,
    [entries, solvedIds],
  );
  const totalFailedPack = useMemo(
    () => entries.filter(({ puzzle }) => failedIds.has(puzzle.id) && !solvedIds.has(puzzle.id)).length,
    [entries, failedIds, solvedIds],
  );
  const overallPct = totalPack > 0 ? Math.round((totalSolvedPack / totalPack) * 100) : 0;

  const packNumberById = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) map.set(e.puzzle.id, e.catalogNumber);
    return map;
  }, [entries]);

  const savedPackIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of savedPuzzles) {
      if (s.id.startsWith('pack-')) {
        set.add(s.id.slice(5));
      }
    }
    return set;
  }, [savedPuzzles]);

  // Global primary Hero target (strictly independent of Hub filters!)
  const globalNextEntry = useMemo(
    () => pickGlobalNextUnsolved(entries, solvedIds, failedIds),
    [entries, failedIds, solvedIds],
  );

  // Faceted counts for Status tabs (respecting active diff / opening / theme on pack tabs)
  const facetedBase = useMemo(
    () => filterPackBase(entries, { diff, opening, theme }),
    [diff, entries, opening, theme],
  );
  const facetedCounts = useMemo(() => {
    let solved = 0;
    let unsolved = 0;
    let failed = 0;
    for (const { puzzle } of facetedBase) {
      if (solvedIds.has(puzzle.id)) {
        solved++;
      } else {
        unsolved++;
        if (failedIds.has(puzzle.id)) failed++;
      }
    }
    return { all: facetedBase.length, unsolved, solved, failed };
  }, [facetedBase, failedIds, solvedIds]);

  // Active filtered items
  const isSavedView = status === 'saved';
  const filteredPack = useMemo(
    () =>
      isSavedView
        ? []
        : filterPackEntries(entries, {
            status,
            diff,
            opening,
            theme,
            sort,
            solvedIds,
            failedIds,
          }),
    [diff, entries, failedIds, isSavedView, opening, solvedIds, sort, status, theme],
  );

  const filteredSaved = useMemo(
    () => (isSavedView ? filterSavedPuzzles(savedPuzzles, { opening, sort }) : []),
    [isSavedView, opening, savedPuzzles, sort],
  );

  const filteredCount = isSavedView ? filteredSaved.length : filteredPack.length;
  const filteredSolvedCount = useMemo(() => {
    if (isSavedView) return filteredSaved.filter((s) => s.solvedCount > 0).length;
    return filteredPack.filter(({ puzzle }) => solvedIds.has(puzzle.id)).length;
  }, [filteredPack, filteredSaved, isSavedView, solvedIds]);

  // Faceted option counts for Difficulty / Opening / Theme dropdowns
  const diffOptions: CustomSelectOption[] = useMemo(() => {
    const baseWithoutDiff = entries.filter(({ puzzle }) => {
      if (opening !== 'all' && puzzle.familyId !== opening) return false;
      if (theme !== 'all' && !puzzle.themes.includes(theme)) return false;
      if (status === 'solved' && !solvedIds.has(puzzle.id)) return false;
      if (status === 'unsolved' && solvedIds.has(puzzle.id)) return false;
      if (status === 'failed' && (!failedIds.has(puzzle.id) || solvedIds.has(puzzle.id))) return false;
      return true;
    });
    return [
      { value: 'all', label: getDifficultyLabel('all', lang), badge: String(baseWithoutDiff.length) },
      ...DIFFICULTY_BUCKETS.map((b) => {
        const count = baseWithoutDiff.filter(({ puzzle }) => matchesDifficulty(puzzle.rating, b.id)).length;
        return {
          value: b.id,
          label: getDifficultyLabel(b.id, lang),
          badge: String(count),
          disabled: count === 0 && diff !== b.id,
        };
      }),
    ];
  }, [diff, entries, failedIds, lang, opening, solvedIds, status, theme]);

  const openingOptions: CustomSelectOption[] = useMemo(() => {
    if (isSavedView) {
      const counts = new Map<string, { name: string; count: number }>();
      for (const s of savedPuzzles) {
        const prev = counts.get(s.familyId);
        counts.set(s.familyId, { name: s.familyName, count: (prev?.count ?? 0) + 1 });
      }
      const list = Array.from(counts.entries()).sort((a, b) =>
        localizeOpeningName(a[0], a[1].name, lang).localeCompare(localizeOpeningName(b[0], b[1].name, lang)),
      );
      return [
        { value: 'all', label: t.puzzles.filterAll, badge: String(savedPuzzles.length) },
        ...list.map(([id, info]) => ({
          value: id,
          label: localizeOpeningName(id, info.name, lang),
          badge: String(info.count),
          searchText: getAllOpeningNameAliases(id, info.name),
        })),
      ];
    }

    const allFamiliesMap = new Map<string, string>();
    for (const { puzzle } of entries) {
      if (!allFamiliesMap.has(puzzle.familyId)) allFamiliesMap.set(puzzle.familyId, puzzle.familyName);
    }

    const baseWithoutOpening = entries.filter(({ puzzle }) => {
      if (!matchesDifficulty(puzzle.rating, diff)) return false;
      if (theme !== 'all' && !puzzle.themes.includes(theme)) return false;
      if (status === 'solved' && !solvedIds.has(puzzle.id)) return false;
      if (status === 'unsolved' && solvedIds.has(puzzle.id)) return false;
      if (status === 'failed' && (!failedIds.has(puzzle.id) || solvedIds.has(puzzle.id))) return false;
      return true;
    });
    const counts = new Map<string, number>();
    for (const { puzzle } of baseWithoutOpening) {
      counts.set(puzzle.familyId, (counts.get(puzzle.familyId) ?? 0) + 1);
    }

    const sorted = Array.from(allFamiliesMap.entries()).sort((a, b) =>
      localizeOpeningName(a[0], a[1], lang).localeCompare(localizeOpeningName(b[0], b[1], lang)),
    );
    return [
      { value: 'all', label: t.puzzles.filterAll, badge: String(baseWithoutOpening.length) },
      ...sorted.map(([id, name]) => {
        const c = counts.get(id) ?? 0;
        return {
          value: id,
          label: localizeOpeningName(id, name, lang),
          badge: String(c),
          searchText: getAllOpeningNameAliases(id, name),
          disabled: c === 0 && opening !== id,
        };
      }),
    ];
  }, [diff, entries, failedIds, isSavedView, lang, opening, savedPuzzles, solvedIds, status, t.puzzles.filterAll, theme]);

  const themeOptions: CustomSelectOption[] = useMemo(() => {
    const baseWithoutTheme = entries.filter(({ puzzle }) => {
      if (!matchesDifficulty(puzzle.rating, diff)) return false;
      if (opening !== 'all' && puzzle.familyId !== opening) return false;
      if (status === 'solved' && !solvedIds.has(puzzle.id)) return false;
      if (status === 'unsolved' && solvedIds.has(puzzle.id)) return false;
      if (status === 'failed' && (!failedIds.has(puzzle.id) || solvedIds.has(puzzle.id))) return false;
      return true;
    });
    return [
      { value: 'all', label: t.puzzles.filterAllThemes, badge: String(baseWithoutTheme.length) },
      ...ALL_THEMES.map((th) => {
        const count = baseWithoutTheme.filter(({ puzzle }) => puzzle.themes.includes(th)).length;
        return {
          value: th,
          label: t.puzzles.themes[th],
          badge: String(count),
          disabled: count === 0 && theme !== th,
        };
      }),
    ];
  }, [diff, entries, failedIds, opening, solvedIds, status, t.puzzles.filterAllThemes, t.puzzles.themes, theme]);

  // Pagination (O(1) 24 cards/page)
  const totalPages = Math.max(1, Math.ceil(filteredCount / PUZZLES_PER_PAGE));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const pageStart = (safePage - 1) * PUZZLES_PER_PAGE;
  const pagedPack = isSavedView ? [] : filteredPack.slice(pageStart, pageStart + PUZZLES_PER_PAGE);
  const pagedSaved = isSavedView ? filteredSaved.slice(pageStart, pageStart + PUZZLES_PER_PAGE) : [];
  const paginationRange = useMemo(() => getPaginationRange(safePage, totalPages), [safePage, totalPages]);

  // Scoped "Jump to next unsolved page" (only when viewing pack list & unsolved exists on another page)
  const nextUnsolvedInList = useMemo(() => {
    if (isSavedView || status === 'solved') return null;
    const idx = filteredPack.findIndex(({ puzzle }) => !solvedIds.has(puzzle.id));
    if (idx < 0) return null;
    const targetPage = Math.floor(idx / PUZZLES_PER_PAGE) + 1;
    if (targetPage === safePage) return null;
    return { catalogNumber: filteredPack[idx].catalogNumber, page: targetPage };
  }, [filteredPack, isSavedView, safePage, solvedIds, status]);

  const activeFilterCount =
    (isSavedView ? 0 : diff !== 'all' ? 1 : 0) +
    (opening !== 'all' ? 1 : 0) +
    (isSavedView ? 0 : theme !== 'all' ? 1 : 0);
  const hasAnyNonDefaultFilter =
    activeFilterCount > 0 || status !== 'all' || sort !== (isSavedView ? 'desc' : 'asc');

  // Show contextual "Play Filtered Set" button whenever filters or non-default status narrow the list
  const showContextualLaunch = filteredCount > 0 && (activeFilterCount > 0 || status !== 'all');

  const contextualLaunchLabel =
    status === 'solved'
      ? lang === 'ru'
        ? `Повторить (${filteredCount})`
        : lang === 'uk'
          ? `Повторити (${filteredCount})`
          : `Review (${filteredCount})`
      : status === 'saved'
        ? lang === 'ru'
          ? `Решать мои (${filteredCount})`
          : lang === 'uk'
            ? `Вирішувати мої (${filteredCount})`
            : `Solve Saved (${filteredCount})`
        : lang === 'ru'
          ? `Решать подборку (${filteredCount})`
          : lang === 'uk'
            ? `Вирішувати добірку (${filteredCount})`
            : `Solve Set (${filteredCount})`;

  const statusTabs: Array<{ id: PuzzleStatusFilter; label: string; count: number }> = [
    { id: 'all', label: lang === 'ru' ? 'Все' : lang === 'uk' ? 'Усі' : 'All', count: facetedCounts.all },
    {
      id: 'unsolved',
      label: lang === 'ru' ? 'Нерешённые' : lang === 'uk' ? 'Невирішені' : 'Unsolved',
      count: facetedCounts.unsolved,
    },
    {
      id: 'solved',
      label: lang === 'ru' ? 'Решённые' : lang === 'uk' ? 'Вирішені' : 'Solved',
      count: facetedCounts.solved,
    },
    ...(totalFailedPack > 0 || status === 'failed'
      ? [
          {
            id: 'failed' as const,
            label: lang === 'ru' ? 'Ошибки' : lang === 'uk' ? 'Помилки' : 'Missed',
            count: facetedCounts.failed,
          },
        ]
      : []),
    {
      id: 'saved',
      label: t.puzzles.saved,
      count: savedPuzzles.length,
    },
  ];

  const handleStatusChange = (nextStatus: PuzzleStatusFilter) => {
    onChangeFilter({
      status: nextStatus,
      // Reset pack-only filters cleanly when switching into Saved so custom puzzles never vanish
      ...(nextStatus === 'saved' ? { diff: 'all', theme: 'all', sort: 'desc' } : {}),
      ...(status === 'saved' && nextStatus !== 'saved' ? { sort: 'asc' } : {}),
      page: 1,
    });
  };

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-6 sm:px-7">
      {/* === 1. COMPACT HEADER + PROGRESS + LABELED STAT PILLS === */}
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              {t.puzzles.title}
            </h1>
            {!loading && totalPack > 0 && (
              <div className="inline-flex items-center gap-2.5 rounded-xl bg-[#242934] px-3 py-1.5">
                <div className="h-2 w-24 overflow-hidden rounded-full bg-[#181b22]">
                  <div
                    className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
                    style={{ width: `${Math.max(totalSolvedPack > 0 ? 4 : 0, overallPct)}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-black text-[#cbd5e1]">
                  {totalSolvedPack} / {totalPack}
                </span>
              </div>
            )}
          </div>
          {!loading && totalSolvedPack === 0 && (
            <p className="mt-1.5 text-sm font-semibold text-[#98a4b8]">
              {lang === 'ru'
                ? 'Выбери задачу из каталога или начни по порядку — от простых ударов к мастерским'
                : lang === 'uk'
                  ? 'Обери задачу з каталогу або почни по черзі — від простих ударів до майстерських'
                  : 'Pick any puzzle from the catalog or start sequentially — from quick mates to master tactics'}
            </p>
          )}
        </div>

        {/* Labeled compact stat pills (understated when zero) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#242934] px-3 py-2">
            <Trophy className="h-4 w-4 shrink-0 text-[#4aa3ff]" />
            <span className="text-xs font-bold text-[#8d99ae]">
              {lang === 'ru' ? 'Рейтинг' : lang === 'uk' ? 'Рейтинг' : 'Rating'}
            </span>
            <span className="font-mono text-sm font-black text-white">{userRating}</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#242934] px-3 py-2">
            <Flame
              className={`h-4 w-4 shrink-0 ${
                puzzleStreak > 0 ? 'fill-[#ffa459] text-[#ffa459]' : 'text-[#687387]'
              }`}
            />
            <span className="text-xs font-bold text-[#8d99ae]">
              {lang === 'ru' ? 'Серия' : lang === 'uk' ? 'Серія' : 'Streak'}
            </span>
            <span
              className={`font-mono text-sm font-black ${
                puzzleStreak > 0 ? 'text-[#ffa459]' : 'text-[#7c879b]'
              }`}
            >
              {puzzleStreak}
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl bg-[#242934] px-3 py-2">
            <Zap
              className={`h-4 w-4 shrink-0 ${
                bestRushScore > 0 ? 'fill-[#f7c631] text-[#f7c631]' : 'text-[#687387]'
              }`}
            />
            <span className="text-xs font-bold text-[#8d99ae]">{t.puzzles.rush}</span>
            <span
              className={`font-mono text-sm font-black ${
                bestRushScore > 0 ? 'text-[#f7c631]' : 'text-[#7c879b]'
              }`}
            >
              {bestRushScore}
            </span>
          </div>
        </div>
      </div>

      {/* === 2. ASYMMETRIC GLOBAL QUICK-LAUNCH STRIP (Always globally scoped!) === */}
      <div className="mb-6 grid grid-cols-12 gap-3">
        {/* Primary Hero CTA (col-span-12 lg:col-span-6) */}
        <button
          type="button"
          disabled={loading || totalPack === 0}
          onClick={() => {
            if (globalNextEntry) {
              onLaunchGlobalSequential(globalNextEntry);
            } else {
              onLaunchGlobalRandom();
            }
          }}
          className="btn-tactile btn-green col-span-12 flex items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left disabled:opacity-50 lg:col-span-6"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-lg font-black text-white sm:text-xl">
              <Play className="h-5 w-5 shrink-0 fill-current" />
              <span className="truncate">
                {!globalNextEntry
                  ? lang === 'ru'
                    ? 'Все 500 задач пройдены! Случайный повтор'
                    : lang === 'uk'
                      ? 'Усі 500 задач пройдено! Випадковий повтор'
                      : 'All 500 solved! Random Review'
                  : totalSolvedPack === 0
                    ? lang === 'ru'
                      ? 'Начать с #1 по порядку'
                      : lang === 'uk'
                        ? 'Почати з #1 по черзі'
                        : 'Start from #1 in Order'
                    : lang === 'ru'
                      ? `Продолжить по порядку · #${globalNextEntry.catalogNumber}`
                      : lang === 'uk'
                        ? `Продовжити по черзі · #${globalNextEntry.catalogNumber}`
                        : `Continue in Order · #${globalNextEntry.catalogNumber}`}
              </span>
            </div>
            <p className="mt-1 truncate text-xs font-extrabold text-white/85 sm:text-[13px]">
              {globalNextEntry
                ? `★ ${globalNextEntry.puzzle.rating} · ${localizeOpeningName(
                    globalNextEntry.puzzle.familyId,
                    globalNextEntry.puzzle.familyName,
                    lang,
                  )}`
                : lang === 'ru'
                  ? 'Отрабатывай любимые тактики в свободном режиме'
                  : lang === 'uk'
                    ? 'Відпрацьовуй улюблені тактики у вільному режимі'
                    : 'Keep your tactical edge sharp with mixed positions'}
            </p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/15">
            <ChevronRight className="h-5 w-5 text-white" strokeWidth={3} />
          </span>
        </button>

        {/* Secondary Tile 1: Global Random / Adaptive */}
        <button
          type="button"
          disabled={loading || totalPack === 0}
          onClick={onLaunchGlobalRandom}
          className="card-tactile col-span-6 flex items-center gap-3 rounded-2xl border-2 border-transparent px-4 py-3.5 text-left transition-colors hover:border-[#4aa3ff]/65 hover:bg-[#353d4e] disabled:opacity-50 lg:col-span-3"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#4aa3ff]/16 text-[#4aa3ff]">
            <Shuffle className="h-5 w-5" strokeWidth={2.5} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-black text-white">
              {lang === 'ru' ? 'Случайная' : lang === 'uk' ? 'Випадкова' : 'Random'}
            </div>
            <div className="truncate text-xs font-bold text-[#98a4b8]">
              {lang === 'ru'
                ? `Под рейтинг ~${userRating}`
                : lang === 'uk'
                  ? `Під рейтинг ~${userRating}`
                  : `Near ~${userRating} Elo`}
            </div>
          </div>
        </button>

        {/* Secondary Tile 2: Puzzle Rush (always enters idle Ready screen!) */}
        <button
          type="button"
          disabled={loading || totalPack === 0}
          onClick={onLaunchRush}
          className="card-tactile col-span-6 flex items-center gap-3 rounded-2xl border-2 border-transparent px-4 py-3.5 text-left transition-colors hover:border-[#ffa459]/65 hover:bg-[#353d4e] disabled:opacity-50 lg:col-span-3"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ffa459]/16 text-[#ffa459]">
            <Zap className="h-5 w-5 fill-current" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-black text-white">
              {t.puzzles.rush} · 3 {lang === 'en' ? 'min' : lang === 'uk' ? 'хв' : 'мин'}
            </div>
            <div className="truncate text-xs font-bold text-[#98a4b8]">
              {bestRushScore > 0
                ? `${t.puzzles.rushBest}: ${bestRushScore}`
                : lang === 'ru'
                  ? '3 жизни · на время'
                  : lang === 'uk'
                    ? '3 життя · на час'
                    : '3 lives · timed'}
            </div>
          </div>
        </button>
      </div>

      {/* === 3. CLEAN 2-ROW FILTER & CONTEXTUAL-LAUNCH TOOLBAR === */}
      <div className="mb-5 flex flex-col gap-3">
        {/* Row 1: Faceted Status Tabs + Match Count & Contextual Launch */}
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl bg-[#242934] p-1">
            {statusTabs.map((tabItem) => {
              const active = status === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => handleStatusChange(tabItem.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition sm:px-3.5 sm:text-[13px] ${
                    active
                      ? tabItem.id === 'saved'
                        ? 'bg-[#26c2a3] text-white'
                        : tabItem.id === 'failed'
                          ? 'bg-[#ffa459] text-[#1b1f27]'
                          : 'bg-[#4aa3ff] text-white'
                      : 'text-[#98a4b8] hover:text-white'
                  }`}
                >
                  <span>{tabItem.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-black ${
                      active ? 'bg-black/20 text-current' : 'bg-[#1b1f27] text-[#8d99ae]'
                    }`}
                  >
                    {tabItem.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right side: Match counter + Contextual "Play Filtered Set" CTA */}
          <div className="flex flex-wrap items-center justify-between gap-2 md:justify-end">
            {/* Mobile Filters Trigger (< md) */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#242934] px-3 py-2 text-xs font-black text-[#dce4f0] md:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#4aa3ff]" />
              <span>
                {lang === 'ru' ? 'Фильтры' : lang === 'uk' ? 'Фільтри' : 'Filters'}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>

            <span className="text-xs font-extrabold text-[#98a4b8]">
              {lang === 'ru' ? 'Найдено' : lang === 'uk' ? 'Знайдено' : 'Found'}:{' '}
              <span className="font-mono text-white">{filteredCount}</span>
              {!isSavedView && filteredCount > 0 && status === 'all' && (
                <span className="text-[#7c879b]">
                  {' · '}
                  {lang === 'ru' ? 'решено' : lang === 'uk' ? 'вирішено' : 'solved'}{' '}
                  <span className="font-mono text-[#a6e068]">
                    {filteredSolvedCount}/{filteredCount}
                  </span>
                </span>
              )}
            </span>

            {showContextualLaunch && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onLaunchFilteredQueue('sequential')}
                  className="btn-tactile btn-green inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{contextualLaunchLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onLaunchFilteredQueue('random')}
                  title={
                    lang === 'ru'
                      ? 'Случайно из этой подборки'
                      : lang === 'uk'
                        ? 'Випадково з цієї добірки'
                        : 'Random from this set'
                  }
                  aria-label="Random from set"
                  className="btn-tactile btn-slate flex h-8 w-8 items-center justify-center rounded-xl text-[#4aa3ff]"
                >
                  <Shuffle className="h-3.5 w-3.5" strokeWidth={2.6} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile active filter chips when drawer is collapsed */}
        {!mobileFiltersOpen && activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 md:hidden">
            {!isSavedView && diff !== 'all' && (
              <button
                type="button"
                onClick={() => onChangeFilter({ diff: 'all', page: 1 })}
                className="inline-flex items-center gap-1 rounded-lg bg-[#4aa3ff]/18 px-2.5 py-1 text-xs font-extrabold text-[#9fd0ff]"
              >
                <span>{getDifficultyLabel(diff, lang)}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            {opening !== 'all' && (
              <button
                type="button"
                onClick={() => onChangeFilter({ opening: 'all', page: 1 })}
                className="inline-flex items-center gap-1 rounded-lg bg-[#4aa3ff]/18 px-2.5 py-1 text-xs font-extrabold text-[#9fd0ff]"
              >
                <span>
                  {openingOptions.find((o) => o.value === opening)?.label ?? opening}
                </span>
                <X className="h-3 w-3" />
              </button>
            )}
            {!isSavedView && theme !== 'all' && (
              <button
                type="button"
                onClick={() => onChangeFilter({ theme: 'all', page: 1 })}
                className="inline-flex items-center gap-1 rounded-lg bg-[#4aa3ff]/18 px-2.5 py-1 text-xs font-extrabold text-[#9fd0ff]"
              >
                <span>{t.puzzles.themes[theme]}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* Row 2: Single Calm Desktop Filter Bar (Collapsible on < md) */}
        <div
          className={`${
            mobileFiltersOpen ? 'flex' : 'hidden'
          } flex-col gap-2 rounded-2xl bg-[#242934] p-2.5 md:flex md:flex-row md:flex-wrap md:items-center`}
        >
          {!isSavedView && (
            <CustomSelect
              value={diff}
              onChange={(val) => onChangeFilter({ diff: val as DifficultyBucket, page: 1 })}
              ariaLabel="Difficulty"
              accent="blue"
              searchable={false}
              hideTriggerBadge
              className="w-full md:w-[215px]"
              options={diffOptions}
            />
          )}

          {(!isSavedView || openingOptions.length > 2) && (
            <CustomSelect
              value={opening}
              onChange={(val) => onChangeFilter({ opening: val, page: 1 })}
              ariaLabel={t.puzzles.filterAll}
              accent="blue"
              searchable={openingOptions.length > 8}
              searchPlaceholder={t.library.searchPlaceholder}
              hideTriggerBadge
              className="w-full md:w-[240px]"
              options={openingOptions}
            />
          )}

          {!isSavedView && (
            <CustomSelect
              value={theme}
              onChange={(val) => onChangeFilter({ theme: val as PuzzleTheme | 'all', page: 1 })}
              ariaLabel={t.puzzles.filterAllThemes}
              accent="blue"
              searchable={false}
              hideTriggerBadge
              className="w-full md:w-[205px]"
              options={themeOptions}
            />
          )}

          {/* Compact Explicit Sort Toggle */}
          <button
            type="button"
            onClick={() => onChangeFilter({ sort: sort === 'asc' ? 'desc' : 'asc', page: 1 })}
            className="inline-flex h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2e3442] px-3.5 text-sm font-black text-[#dce4f0] shadow-[0_3px_0_rgba(0,0,0,0.28)] transition hover:bg-[#353d4e] hover:text-white"
            title={
              isSavedView
                ? lang === 'ru'
                  ? 'Порядок списка'
                  : lang === 'uk'
                    ? 'Порядок списку'
                    : 'Sort order'
                : lang === 'ru'
                  ? 'Сортировка по рейтингу задачи'
                  : lang === 'uk'
                    ? 'Сортування за рейтингом задачі'
                    : 'Sort by puzzle rating'
            }
          >
            {sort === 'asc' ? (
              <ArrowUpNarrowWide className="h-4 w-4 text-[#4aa3ff]" />
            ) : (
              <ArrowDownWideNarrow className="h-4 w-4 text-[#4aa3ff]" />
            )}
            <span>
              {isSavedView
                ? sort === 'desc'
                  ? lang === 'ru'
                    ? 'Новые'
                    : lang === 'uk'
                      ? 'Нові'
                      : 'Newest'
                  : lang === 'ru'
                    ? '★ Проще'
                    : lang === 'uk'
                      ? '★ Простіше'
                      : '★ Easiest'
                : sort === 'asc'
                  ? lang === 'ru'
                    ? '★ Проще'
                    : lang === 'uk'
                      ? '★ Простіше'
                      : '★ Easier'
                  : lang === 'ru'
                    ? '★ Сложнее'
                    : lang === 'uk'
                      ? '★ Складніше'
                      : '★ Harder'}
            </span>
          </button>

          {hasAnyNonDefaultFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1b1f27] px-3.5 text-xs font-extrabold text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white md:ml-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.library.clearFilters}</span>
            </button>
          )}
        </div>
      </div>

      {/* === 4. PUZZLE CATALOG GRID & ALL 4 EMPTY STATES === */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-[128px] animate-pulse rounded-2xl bg-[#242934]" />
          ))}
        </div>
      ) : filteredCount === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3.5 rounded-2xl bg-[#242934] px-6 py-14 text-center">
          {status === 'saved' && savedPuzzles.length === 0 ? (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2e261f] text-[#ffa459]">
                <Bookmark className="h-7 w-7" />
              </span>
              <h2 className="text-lg font-black text-white">
                {lang === 'ru'
                  ? 'Личная коллекция пуста'
                  : lang === 'uk'
                    ? 'Особиста колекція порожня'
                    : 'No saved puzzles yet'}
              </h2>
              <p className="max-w-md text-sm font-medium text-[#98a4b8]">
                {lang === 'ru'
                  ? 'Нажимай «В мои» во время решения задач или в Дереве дебютов, чтобы собирать сложные позиции для повторения.'
                  : lang === 'uk'
                    ? 'Натискай «У мої» під час розв’язання задач або в Дереві дебютів, щоб збирати складні позиції.'
                    : 'Click Save while solving puzzles or exploring the Opening Tree to build your personal review collection.'}
              </p>
              <button
                type="button"
                onClick={() => handleStatusChange('unsolved')}
                className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-sm font-black"
              >
                {lang === 'ru'
                  ? 'К нерешённым задачам'
                  : lang === 'uk'
                    ? 'До невирішених задач'
                    : 'Browse Unsolved'}
              </button>
            </>
          ) : status === 'solved' && totalSolvedPack === 0 ? (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1b1f27] text-[#81b64c]">
                <Puzzle className="h-7 w-7" />
              </span>
              <h2 className="text-lg font-black text-white">
                {lang === 'ru'
                  ? 'Пока нет решённых задач'
                  : lang === 'uk'
                    ? 'Поки немає вирішених задач'
                    : 'No solved puzzles yet'}
              </h2>
              <p className="max-w-md text-sm font-medium text-[#98a4b8]">
                {lang === 'ru'
                  ? 'Начни с первой задачи — твой прогресс и рейтинг будут сохраняться автоматически.'
                  : lang === 'uk'
                    ? 'Почни з першої задачі — твій прогрес і рейтинг збережуться автоматично.'
                    : 'Start with puzzle #1 — your progress and tactical Elo will be tracked automatically.'}
              </p>
              {globalNextEntry && (
                <button
                  type="button"
                  onClick={() => onLaunchGlobalSequential(globalNextEntry)}
                  className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-sm font-black"
                >
                  {lang === 'ru' ? 'Начать с #1' : lang === 'uk' ? 'Почати з #1' : 'Start with #1'}
                </button>
              )}
            </>
          ) : status === 'unsolved' && facetedCounts.all > 0 ? (
            <>
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#223225] text-[#81b64c]">
                <Check className="h-7 w-7" strokeWidth={3} />
              </span>
              <h2 className="text-lg font-black text-white">
                {lang === 'ru'
                  ? 'Все задачи в этой подборке решены!'
                  : lang === 'uk'
                    ? 'Усі задачі в цій добірці вирішено!'
                    : 'All puzzles in this set are solved!'}
              </h2>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeFilter({ status: 'solved', page: 1 })}
                  className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-sm font-black"
                >
                  {lang === 'ru'
                    ? 'Повторить решённые'
                    : lang === 'uk'
                      ? 'Повторити вирішені'
                      : 'Review Solved'}
                </button>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="btn-tactile btn-slate rounded-xl px-5 py-2.5 text-sm font-black"
                  >
                    {t.library.clearFilters}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <Puzzle className="h-12 w-12 text-[#4aa3ff]/45" />
              <h2 className="text-lg font-black text-white">
                {lang === 'ru'
                  ? 'По выбранным фильтрам задач нет'
                  : lang === 'uk'
                    ? 'За обраними фільтрами задач немає'
                    : 'No puzzles match these filters'}
              </h2>
              <button
                type="button"
                onClick={onResetFilters}
                className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-sm font-black"
              >
                {t.library.clearFilters}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {isSavedView
              ? pagedSaved.map((p) => {
                  const linkedPackId = p.id.startsWith('pack-') ? p.id.slice(5) : null;
                  const catalogNum = linkedPackId ? packNumberById.get(linkedPackId) : undefined;
                  const isSolved = p.solvedCount > 0 || (linkedPackId ? solvedIds.has(linkedPackId) : false);
                  const moveCount = Math.max(1, Math.ceil((p.solutionMoves?.length ?? 1) / 2));

                  return (
                    <article
                      key={p.id}
                      onClick={() => onLaunchFilteredQueue('sequential', p.id)}
                      className={`card-tactile group flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 p-3.5 transition-colors hover:bg-[#343b4b] ${
                        isSolved
                          ? 'border-[#81b64c]/45 hover:border-[#81b64c]'
                          : 'border-transparent hover:border-[#26c2a3]/75'
                      }`}
                    >
                      <MiniBoard fen={p.fen} orientation={p.side} size={96} />

                      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
                        {/* Row 1: Catalog # or Personal badge + Rating | Solved + Unsave */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {catalogNum ? (
                              <span className="font-mono text-xs font-black text-[#98a4b8]">
                                #{catalogNum}
                              </span>
                            ) : (
                              <span className="rounded-md bg-[#26c2a3]/18 px-1.5 py-0.5 text-[11px] font-black text-[#58ebd0]">
                                {lang === 'ru' ? 'Личная' : lang === 'uk' ? 'Особиста' : 'Personal'}
                              </span>
                            )}
                            {p.rating !== undefined && (
                              <span className="rounded-md bg-[#1b1f27] px-2 py-0.5 font-mono text-xs font-black text-[#cbd5e1]">
                                ★ {p.rating}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isSolved && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#223225] px-2 py-0.5 text-[11px] font-black text-[#b0ec74]">
                                <Check className="h-3 w-3" strokeWidth={3} />
                                <span>{lang === 'ru' ? 'Решено' : lang === 'uk' ? 'Вирішено' : 'Solved'}</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteSaved(p.id);
                              }}
                              title={t.puzzles.deletePuzzle}
                              aria-label={t.puzzles.deletePuzzle}
                              className="rounded-lg p-1 text-[#7c879b] transition hover:bg-[#fa412d]/20 hover:text-[#ff8f82]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {/* Row 2: Full-width Opening Name */}
                        <h3 className="truncate text-[15px] font-extrabold text-white">
                          {localizeOpeningName(p.familyId, p.familyName, lang)}
                        </h3>

                        {/* Row 3: SideIcon + Zero-Spoiler Side (or Move count + themes when solved) */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SideIcon side={p.side} size="sm" />
                          {isSolved ? (
                            <>
                              <span className="text-xs font-bold text-[#98a4b8]">
                                {formatMoveCount(lang, moveCount)}
                              </span>
                              {(p.themes ?? []).slice(0, 2).map((th) => (
                                <span
                                  key={th}
                                  className="rounded-md bg-[#1b1f27] px-1.5 py-0.5 text-[11px] font-bold text-[#a8b3c7]"
                                >
                                  {t.puzzles.themes[th]}
                                </span>
                              ))}
                            </>
                          ) : (
                            <span className="text-xs font-bold text-[#98a4b8]">
                              {p.side === 'white'
                                ? lang === 'ru'
                                  ? 'Ход белых'
                                  : lang === 'uk'
                                    ? 'Хід білих'
                                    : 'White to move'
                                : lang === 'ru'
                                  ? 'Ход чёрных'
                                  : lang === 'uk'
                                    ? 'Хід чорних'
                                    : 'Black to move'}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              : pagedPack.map(({ puzzle, catalogNumber }) => {
                  const isSolved = solvedIds.has(puzzle.id);
                  const isFailed = !isSolved && failedIds.has(puzzle.id);
                  const isSaved = savedPackIds.has(puzzle.id);
                  const moveCount = Math.max(1, Math.ceil(puzzle.solutionMoves.length / 2));

                  return (
                    <article
                      key={puzzle.id}
                      onClick={() => onLaunchFilteredQueue('sequential', puzzle.id)}
                      className={`card-tactile group flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 p-3.5 transition-colors hover:bg-[#343b4b] ${
                        isSolved
                          ? 'border-[#81b64c]/45 hover:border-[#81b64c]'
                          : isFailed
                            ? 'border-[#ffa459]/35 hover:border-[#ffa459]'
                            : 'border-transparent hover:border-[#4aa3ff]/75'
                      }`}
                    >
                      <MiniBoard fen={puzzle.fen} orientation={puzzle.side} size={96} />

                      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
                        {/* Row 1: #N + Rating | Status Pill + Bookmark */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-black text-[#98a4b8]">
                              #{catalogNumber}
                            </span>
                            <span className="rounded-md bg-[#1b1f27] px-2 py-0.5 font-mono text-xs font-black text-[#cbd5e1]">
                              ★ {puzzle.rating}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isSaved && (
                              <Bookmark className="h-3.5 w-3.5 fill-[#ffa459] text-[#ffa459]" aria-label="Saved" />
                            )}
                            {isSolved ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#223225] px-2 py-0.5 text-[11px] font-black text-[#b0ec74]">
                                <Check className="h-3 w-3" strokeWidth={3} />
                                <span>{lang === 'ru' ? 'Решено' : lang === 'uk' ? 'Вирішено' : 'Solved'}</span>
                              </span>
                            ) : isFailed ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#36261d] px-2 py-0.5 text-[11px] font-black text-[#ffc089]">
                                <RotateCcw className="h-3 w-3" strokeWidth={2.6} />
                                <span>{lang === 'ru' ? 'Ошибка' : lang === 'uk' ? 'Помилка' : 'Missed'}</span>
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Row 2: Full-width Opening Name (zero redundant SideIcon here!) */}
                        <h3 className="truncate text-[15px] font-extrabold text-white">
                          {localizeOpeningName(puzzle.familyId, puzzle.familyName, lang)}
                        </h3>

                        {/* Row 3: Deduplicated SideIcon + Zero-Spoiler info */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SideIcon side={puzzle.side} size="sm" />
                          {isSolved ? (
                            <>
                              <span className="text-xs font-bold text-[#98a4b8]">
                                {formatMoveCount(lang, moveCount)}
                              </span>
                              {puzzle.themes.slice(0, 2).map((th) => (
                                <span
                                  key={th}
                                  className="rounded-md bg-[#1b1f27] px-1.5 py-0.5 text-[11px] font-bold text-[#a8b3c7]"
                                >
                                  {t.puzzles.themes[th]}
                                </span>
                              ))}
                            </>
                          ) : (
                            <>
                              <span className="text-xs font-bold text-[#98a4b8]">
                                {puzzle.side === 'white'
                                  ? lang === 'ru'
                                    ? 'Ход белых'
                                    : lang === 'uk'
                                      ? 'Хід білих'
                                      : 'White to move'
                                  : lang === 'ru'
                                    ? 'Ход чёрных'
                                    : lang === 'uk'
                                      ? 'Хід чорних'
                                      : 'Black to move'}
                              </span>
                              {theme !== 'all' && (
                                <span className="rounded-md bg-[#4aa3ff]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#8dc7ff]">
                                  {t.puzzles.themes[theme]}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
          </div>

          {/* === 5. NUMBERED PAGINATION + SCOPED JUMP TO NEXT UNSOLVED === */}
          {(totalPages > 1 || nextUnsolvedInList) && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#242934] px-4 py-3">
              <span className="text-xs font-bold text-[#98a4b8]">
                {pageStart + 1}–{Math.min(pageStart + PUZZLES_PER_PAGE, filteredCount)}{' '}
                {lang === 'ru' ? 'из' : lang === 'uk' ? 'із' : 'of'} {filteredCount}
              </span>

              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => onChangeFilter({ page: safePage - 1 })}
                  aria-label="Previous page"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b1f27] text-[#cbd5e1] transition hover:bg-[#2e3442] hover:text-white disabled:opacity-35"
                >
                  <ChevronLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
                </button>

                {paginationRange.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`e-${idx}`} className="px-1.5 font-mono text-xs font-bold text-[#7c879b]">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => onChangeFilter({ page: item })}
                      className={`flex h-9 min-w-[36px] items-center justify-center rounded-xl px-2 font-mono text-xs font-black transition ${
                        item === safePage
                          ? 'bg-[#4aa3ff] text-white shadow-[0_2px_0_#2573c4]'
                          : 'bg-[#1b1f27] text-[#cbd5e1] hover:bg-[#2e3442] hover:text-white'
                      }`}
                    >
                      {item}
                    </button>
                  ),
                )}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => onChangeFilter({ page: safePage + 1 })}
                  aria-label="Next page"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b1f27] text-[#cbd5e1] transition hover:bg-[#2e3442] hover:text-white disabled:opacity-35"
                >
                  <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.6} />
                </button>
              </div>

              {nextUnsolvedInList ? (
                <button
                  type="button"
                  onClick={() => onChangeFilter({ page: nextUnsolvedInList.page })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-2 text-xs font-extrabold text-[#b0ec74] transition hover:bg-[#2e3442]"
                >
                  <span>
                    {lang === 'ru'
                      ? `К #${nextUnsolvedInList.catalogNumber}`
                      : lang === 'uk'
                        ? `До #${nextUnsolvedInList.catalogNumber}`
                        : `Jump to #${nextUnsolvedInList.catalogNumber}`}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <span className="hidden w-16 sm:inline-block" />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
});
