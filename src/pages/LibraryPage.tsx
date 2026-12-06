import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Flame, GitBranch, Network, Search, Star, X } from 'lucide-react';
import { loadOpeningsIndex } from '../data/openingsLoader';
import { loadPuzzlePack } from '../engine/puzzleEngine';
import { computeLibraryMasteryMap } from '../engine/masteryEngine';
import { db, getPuzzleStats } from '../db/database';
import { MiniBoard } from '../components/chess/MiniBoard';
import { SideIcon } from '../components/chess/SideIcon';
import { useT } from '../i18n/useT';
import { formatCountWord } from '../i18n/translations';
import { getAllOpeningNameAliases, localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { useAppStore } from '../store/useAppStore';
import type { FirstMoveBucket, OpeningFamilySummary, PuzzlePackItem, Side } from '../types/chess';

type ScopeFilter = 'featured' | 'all' | 'favourites';

const FIRST_MOVES: { id: FirstMoveBucket; label: string }[] = [
  { id: 'e4', label: '1. e4' },
  { id: 'd4', label: '1. d4' },
  { id: 'c4', label: '1. c4' },
  { id: 'nf3', label: '1. Nf3' },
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
  const [sideFilter, setSideFilter] = useState<Side | 'all'>('all');
  const [firstMoveFilter, setFirstMoveFilter] = useState<FirstMoveBucket | 'all'>('all');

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
      .then(([index, favs, briefings, srsCards, sparringResults, puzzlePack, pStats, savedPuzzles, analyzedGames]) => {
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
      })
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
    return families.filter((f) => {
      // When searching, search across ALL 108 families automatically
      if (!q) {
        if (scope === 'featured' && !f.featured) return false;
        if (scope === 'favourites' && !favIds.has(f.id)) return false;
      } else {
        const localizedVars = f.variationNames.map((vn) => localizeVariationName(vn, lang)).join(' ');
        const hay = `${getAllOpeningNameAliases(f.id, f.name)} ${f.ecoRange} ${f.rootPgn} ${f.variationNames.join(' ')} ${localizedVars}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (sideFilter !== 'all' && f.side !== sideFilter) return false;
      if (firstMoveFilter !== 'all' && f.firstMove !== firstMoveFilter) return false;
      return true;
    });
  }, [families, favIds, firstMoveFilter, lang, scope, search, sideFilter]);

  function openHub(id: string) {
    setLastFamilyId(id);
    navigate(`/opening/${id}`);
  }

  function openExplorer(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setLastFamilyId(id);
    navigate(`/explore/${id}`);
  }

  function openTrainer(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    setLastFamilyId(id);
    navigate(`/train?opening=${encodeURIComponent(id)}`);
  }

  function clearFilters() {
    setSearch('');
    setScope('all');
    setSideFilter('all');
    setFirstMoveFilter('all');
  }

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-6 sm:px-7">
      {/* Header + Search + Start From Move 1 CTA */}
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{t.library.title}</h1>
          <button
            type="button"
            onClick={() => navigate('/explore/start', { state: { freeMoves: [] } })}
            className="btn-tactile btn-teal inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-black"
          >
            <Network className="h-4.5 w-4.5" strokeWidth={2.5} />
            <span>{t.explorer.startFromMove1}</span>
          </button>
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

      {/* Crisp Tactile Filter Strip */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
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
              return (
                <article
                  key={fam.id}
                  onClick={() => openHub(fam.id)}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: '0 212px' }}
                  className="card-tactile group flex cursor-pointer flex-col gap-3.5 rounded-2xl border-2 border-transparent p-4 transition-colors hover:border-[#81b64c]/70 hover:bg-[#343b4b]"
                >
                  <div className="flex items-start gap-4">
                    <MiniBoard fen={fam.rootFen} orientation={fam.side} size={96} />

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

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 font-mono text-[13px] font-extrabold text-[#dce4f0]">
                          {fam.rootPgn}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b1f27] px-2.5 py-1 text-[13px] font-extrabold text-[#c4cedf]">
                          <SideIcon side={fam.side} size="sm" />
                          <span>{formatCountWord(lang, fam.variationCount, 'variations')}</span>
                        </span>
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
                    <button
                      type="button"
                      onClick={(e) => openTrainer(e, fam.id)}
                      className="btn-tactile btn-slate flex items-center justify-center rounded-xl px-3 py-2.5 text-sm font-black"
                      title={t.library.train}
                      aria-label={t.library.train}
                    >
                      <Flame className="h-4 w-4 text-[#ffa459]" strokeWidth={2.5} />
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
