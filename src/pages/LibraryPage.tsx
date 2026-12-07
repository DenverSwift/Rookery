import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpDown, BookOpen, GitBranch, Search, Star, X, Zap } from 'lucide-react';
import { loadOpeningsIndex } from '../data/openingsLoader';
import {
  getOpeningDifficulty,
  getOpeningDifficultyMeta,
  matchesDifficultyFilter,
  type DifficultyTierFilter,
} from '../data/openingDifficulty';
import { loadPuzzlePack } from '../engine/puzzleEngine';
import { computeLibraryMasteryMap } from '../engine/masteryEngine';
import { db, getPuzzleStats } from '../db/database';
import { MiniBoard } from '../components/chess/MiniBoard';
import { SideIcon } from '../components/chess/SideIcon';
import { useT } from '../i18n/useT';
import { formatCountWord } from '../i18n/translations';
import {
  getAllOpeningNameAliases,
  localizeOpeningName,
  localizeVariationName,
} from '../i18n/openingNames';
import { useAppStore } from '../store/useAppStore';
import type { FirstMoveBucket, OpeningFamilySummary, PuzzlePackItem, Side } from '../types/chess';

type ScopeFilter = 'featured' | 'all' | 'favourites';
type LibrarySort = 'popular' | 'easy_first' | 'hard_first';

const FIRST_MOVES: { id: FirstMoveBucket; label: string }[] = [
  { id: 'e4', label: '1. e4' },
  { id: 'd4', label: '1. d4' },
  { id: 'c4', label: '1. c4' },
  { id: 'nf3', label: '1. Nf3' },
];

const DIFFICULTY_FILTERS: {
  id: DifficultyTierFilter;
  hex?: string;
  activeBg?: string;
  activeText?: string;
  badgeText: string;
}[] = [
  { id: 'all', badgeText: 'all' },
  { id: 'easy', hex: '#81b64c', activeBg: 'rgba(129, 182, 76, 0.22)', activeText: '#a6dc6e', badgeText: '1–2' },
  { id: 'medium', hex: '#f7c631', activeBg: 'rgba(247, 198, 49, 0.22)', activeText: '#fad864', badgeText: '3' },
  { id: 'hard', hex: '#fa412d', activeBg: 'rgba(250, 65, 45, 0.22)', activeText: '#ff8577', badgeText: '4' },
  { id: 'master', hex: '#a855f7', activeBg: 'rgba(168, 85, 247, 0.24)', activeText: '#c993ff', badgeText: '5' },
];

export function LibraryPage() {
  const t = useT();
  const navigate = useNavigate();
  const lang = useAppStore((s) => s.lang);
  const setLastFamilyId = useAppStore((s) => s.setLastFamilyId);

  const [families, setFamilies] = useState<OpeningFamilySummary[]>([]);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [masteryMap, setMasteryMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('featured');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyTierFilter>('all');
  const [sideFilter, setSideFilter] = useState<Side | 'all'>('all');
  const [firstMoveFilter, setFirstMoveFilter] = useState<FirstMoveBucket | 'all'>('all');
  const [sortBy, setSortBy] = useState<LibrarySort>('popular');

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOpeningsIndex(),
      db.favourites.toArray(),
      db.briefingProgress.toArray(),
      db.srsCards.toArray(),
      db.sparringResults.toArray(),
      loadPuzzlePack().catch(() => [] as PuzzlePackItem[]),
      getPuzzleStats(),
      db.puzzles.toArray(),
      db.analyzedGames.toArray(),
    ])
      .then(
        ([
          index,
          favs,
          briefings,
          srsCards,
          sparringResults,
          puzzlePack,
          pStats,
          savedPuzzles,
          analyzedGames,
        ]) => {
          if (!active) return;
          setFamilies(index.families);
          setFavIds(new Set(favs.map((f) => f.familyId)));
          setMasteryMap(
            computeLibraryMasteryMap({
              families: index.families,
              briefings,
              srsCards,
              sparringResults,
              puzzlePack,
              solvedPuzzleIds: new Set(pStats.solvedIds),
              savedPuzzles,
              analyzedGames,
            }),
          );
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function toggleFavourite(e: React.MouseEvent, familyId: string) {
    e.stopPropagation();
    const next = new Set(favIds);
    if (next.has(familyId)) {
      next.delete(familyId);
      await db.favourites.delete(familyId);
    } else {
      next.add(familyId);
      await db.favourites.put({ familyId, addedAt: Date.now() });
    }
    setFavIds(next);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = families.filter((f) => {
      // When searching, search across ALL 108 families automatically
      if (!q) {
        if (scope === 'featured' && !f.featured) return false;
        if (scope === 'favourites' && !favIds.has(f.id)) return false;
      } else {
        const localizedVars = f.variationNames.map((vn) => localizeVariationName(vn, lang)).join(' ');
        const hay =
          `${getAllOpeningNameAliases(f.id, f.name)} ${f.ecoRange} ${f.rootPgn} ${f.variationNames.join(' ')} ${localizedVars}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const level = getOpeningDifficulty(f);
      if (!matchesDifficultyFilter(level, difficultyFilter)) return false;
      if (sideFilter !== 'all' && f.side !== sideFilter) return false;
      if (firstMoveFilter !== 'all' && f.firstMove !== firstMoveFilter) return false;
      return true;
    });

    if (sortBy === 'popular') return list;

    return [...list].sort((a, b) => {
      const da = getOpeningDifficulty(a);
      const dbLevel = getOpeningDifficulty(b);
      if (da !== dbLevel) {
        return sortBy === 'easy_first' ? da - dbLevel : dbLevel - da;
      }
      return b.popularity - a.popularity;
    });
  }, [difficultyFilter, families, favIds, firstMoveFilter, lang, scope, search, sideFilter, sortBy]);

  function openHub(id: string) {
    setLastFamilyId(id);
    navigate(`/opening/${id}`);
  }

  function openExplorer(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setLastFamilyId(id);
    navigate(`/explore/${id}`);
  }

  function clearFilters() {
    setSearch('');
    setScope('all');
    setDifficultyFilter('all');
    setSideFilter('all');
    setFirstMoveFilter('all');
    setSortBy('popular');
  }

  function cycleSort() {
    setSortBy((prev) =>
      prev === 'popular' ? 'easy_first' : prev === 'easy_first' ? 'hard_first' : 'popular',
    );
  }

  const sortLabel =
    sortBy === 'popular'
      ? lang === 'ru'
        ? 'По популярности'
        : lang === 'uk'
          ? 'За популярністю'
          : 'Popular'
      : sortBy === 'easy_first'
        ? lang === 'ru'
          ? 'От простых ↑'
          : lang === 'uk'
            ? 'Від простих ↑'
            : 'Easiest first ↑'
        : lang === 'ru'
          ? 'От сложных ↓'
          : lang === 'uk'
            ? 'Від складних ↓'
            : 'Hardest first ↓';

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-6 sm:px-7">
      {/* Clean Header + Search */}
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{t.library.title}</h1>
          {!loading && (
            <span className="font-mono text-xs font-extrabold text-[#7c879b]">
              {filtered.length} / {families.length}
            </span>
          )}
        </div>

        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#98a4b8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.library.searchPlaceholder}
            className="w-full rounded-2xl border-2 border-transparent bg-[#242934] py-3 pr-10 pl-11 text-[15px] font-bold text-white placeholder:text-[#7c879b] focus:border-[#81b64c] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[#98a4b8] hover:text-white"
              aria-label="Clear"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tactile Filter & Complexity Strip */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {/* Scope pills */}
        <div className="inline-flex rounded-xl bg-[#242934] p-1">
          {(['featured', 'all', 'favourites'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setScope(tab)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                scope === tab ? 'bg-[#81b64c] text-white' : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              {tab === 'favourites' && <Star className="h-3.5 w-3.5 fill-current" />}
              <span>
                {tab === 'featured'
                  ? t.library.featured
                  : tab === 'all'
                    ? `${t.library.all} (${families.length})`
                    : t.library.favourites}
              </span>
            </button>
          ))}
        </div>

        {/* Color-Coded Difficulty Filter (1–2 Green, 3 Yellow, 4 Red, 5 Purple) */}
        <div className="inline-flex flex-wrap items-center gap-0.5 rounded-xl bg-[#242934] p-1">
          {DIFFICULTY_FILTERS.map((df) => {
            const active = difficultyFilter === df.id;
            const label =
              df.id === 'all'
                ? lang === 'ru'
                  ? 'Сложность'
                  : lang === 'uk'
                    ? 'Складність'
                    : 'All levels'
                : df.badgeText;

            return (
              <button
                key={df.id}
                type="button"
                onClick={() => setDifficultyFilter(df.id)}
                style={
                  active && df.activeBg
                    ? {
                        backgroundColor: df.activeBg,
                        color: df.activeText,
                        boxShadow: `inset 0 0 0 1px ${df.hex}66`,
                      }
                    : undefined
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                  active && !df.activeBg
                    ? 'bg-[#384052] text-white'
                    : !active
                      ? 'text-[#98a4b8] hover:bg-white/5 hover:text-white'
                      : ''
                }`}
              >
                {df.hex && (
                  <Zap
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: df.hex, fill: active ? df.hex : 'transparent' }}
                    strokeWidth={2.5}
                  />
                )}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Side pills */}
        <div className="inline-flex rounded-xl bg-[#242934] p-1">
          {(['all', 'white', 'black'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSideFilter(s)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                sideFilter === s ? 'bg-[#384052] text-white' : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              {s !== 'all' && <SideIcon side={s} size="sm" />}
              <span>{s === 'all' ? t.library.all : s === 'white' ? t.library.white : t.library.black}</span>
            </button>
          ))}
        </div>

        {/* First move pills */}
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#242934] p-1">
          {FIRST_MOVES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setFirstMoveFilter((prev) => (prev === m.id ? 'all' : m.id))}
              className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-extrabold transition ${
                firstMoveFilter === m.id ? 'bg-[#26c2a3] text-white' : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Sort toggle (Popular / Easiest first / Hardest first) */}
        <button
          type="button"
          onClick={cycleSort}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
            sortBy === 'popular'
              ? 'bg-[#242934] text-[#98a4b8] hover:bg-[#2f3645] hover:text-white'
              : 'bg-[#384052] text-white'
          }`}
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          <span>{sortLabel}</span>
        </button>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-[#242934]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#242934] py-16 text-center">
          <p className="text-lg font-extrabold text-[#98a4b8]">{t.library.empty}</p>
          <button
            type="button"
            onClick={clearFilters}
            className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-sm font-black"
          >
            {t.library.clearFilters}
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((fam) => {
              const isFav = favIds.has(fam.id);
              const masteryPct = masteryMap[fam.id] ?? 0;
              const diffLevel = getOpeningDifficulty(fam);
              const diffMeta = getOpeningDifficultyMeta(diffLevel, lang);

              const cardStyle: CSSProperties = {
                borderColor: diffMeta.cardBorder,
                backgroundImage: diffMeta.cardWash,
              };

              return (
                <article
                  key={fam.id}
                  onClick={() => openHub(fam.id)}
                  style={cardStyle}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = diffMeta.cardHoverBorder;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = diffMeta.cardBorder;
                  }}
                  className="card-tactile group flex cursor-pointer flex-col gap-3.5 rounded-2xl border-2 p-4 transition-colors hover:bg-[#323949]"
                >
                  <div className="flex items-start gap-4">
                    <div title={fam.rootPgn} className="shrink-0">
                      <MiniBoard fen={fam.rootFen} orientation={fam.side} size={96} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="line-clamp-2 break-words text-[17px] font-black leading-snug text-white">
                          {localizeOpeningName(fam.id, fam.name, lang)}
                        </h2>
                        <button
                          type="button"
                          onClick={(e) => void toggleFavourite(e, fam.id)}
                          className={`shrink-0 rounded-lg p-1 transition ${
                            isFav ? 'text-[#f7c631]' : 'text-[#6c788e] hover:text-white'
                          }`}
                          aria-label="Favourite"
                        >
                          <Star className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      {/* Primary Orientation Signal: 1–5 Lightning Complexity Scale */}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span
                          title={`${diffLevel}/5 · ${diffMeta.hint}`}
                          style={{
                            backgroundColor: diffMeta.badgeBg,
                            borderColor: diffMeta.badgeBorder,
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1"
                        >
                          <span className="inline-flex items-center gap-0.5" aria-label={`${diffLevel} / 5`}>
                            {([1, 2, 3, 4, 5] as const).map((bolt) => {
                              const filled = bolt <= diffLevel;
                              return (
                                <Zap
                                  key={bolt}
                                  className="h-3.5 w-3.5"
                                  strokeWidth={2.4}
                                  style={{
                                    color: filled ? diffMeta.hex : '#485368',
                                    fill: filled ? diffMeta.hex : 'transparent',
                                  }}
                                />
                              );
                            })}
                          </span>
                          <span
                            style={{ color: diffMeta.textColor }}
                            className="text-[11.5px] font-black leading-none"
                          >
                            {diffMeta.label}
                          </span>
                        </span>
                      </div>

                      {/* Clean Human-Readable Side & Variation Count */}
                      <div className="mt-2 flex items-center gap-2 text-[12.5px] font-extrabold text-[#aeb9cc]">
                        <SideIcon side={fam.side} size="sm" />
                        <span>
                          {fam.side === 'white' ? t.library.white : t.library.black}
                        </span>
                        <span className="text-[#5a657a]">·</span>
                        <span>{formatCountWord(lang, fam.variationCount, 'variations')}</span>
                      </div>

                      {/* Compact Mastery Progress Meter */}
                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#181b22]">
                          <div
                            className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
                            style={{ width: `${masteryPct}%` }}
                          />
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[11px] font-black ${
                            masteryPct > 0 ? 'text-[#cbd5e1]' : 'text-[#7c879b]'
                          }`}
                        >
                          {masteryPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openHub(fam.id);
                      }}
                      className="btn-tactile btn-green flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-black"
                    >
                      <BookOpen className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                      <span>{lang === 'ru' ? 'Курс' : lang === 'uk' ? 'Курс' : 'Study'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => openExplorer(e, fam.id)}
                      className="btn-tactile btn-slate flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-black"
                      title={t.library.explore}
                    >
                      <GitBranch className="h-4 w-4 shrink-0 text-[#cbd5e1]" strokeWidth={2.5} />
                      <span>{t.library.explore}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {scope === 'featured' && !search && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => setScope('all')}
                className="btn-tactile btn-slate rounded-xl px-6 py-3 text-sm font-black"
              >
                {t.library.showAll} ({families.length})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
