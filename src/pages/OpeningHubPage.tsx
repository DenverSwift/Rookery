import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  GitBranch,
  Lock,
  Star,
} from 'lucide-react';
import { loadFamilyTree } from '../data/openingsLoader';
import { loadPuzzlePack } from '../engine/puzzleEngine';
import { buildOpeningBriefing } from '../data/openingBriefings';
import { computeTrackMastery } from '../engine/trackMastery';
import { db, getPuzzleStats, makeTrackKey, saveTrackIdeaDone } from '../db/database';
import { ChessBoard } from '../components/chess/ChessBoard';
import { SideIcon } from '../components/chess/SideIcon';
import { CustomSelect } from '../components/ui/CustomSelect';
import { BriefingSession } from '../components/opening/BriefingSession';
import { useT } from '../i18n/useT';
import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { useAppStore } from '../store/useAppStore';
import type {
  AnalyzedGameRecord,
  BriefingProgressRecord,
  CourseStageId,
  CustomPuzzle,
  OpeningFamilyTree,
  PuzzlePackItem,
  Side,
  SparringResultRecord,
  SrsCard,
  TrackProgressRecord,
} from '../types/chess';

export function OpeningHubPage() {
  const { familyId = 'sicilian-defense' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const t = useT();
  const navigate = useNavigate();
  const { lang, activeTrack, setActiveTrack } = useAppStore();

  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFav, setIsFav] = useState(false);

  const [selectedSide, setSelectedSide] = useState<Side>('white');
  const [selectedVarId, setSelectedVarId] = useState<string>('');

  const [trackMap, setTrackMap] = useState<Record<string, TrackProgressRecord>>({});
  const [legacyBriefing, setLegacyBriefing] = useState<BriefingProgressRecord | null>(null);
  const [srsCards, setSrsCards] = useState<SrsCard[]>([]);
  const [sparringResults, setSparringResults] = useState<SparringResultRecord[]>([]);
  const [puzzlePack, setPuzzlePack] = useState<PuzzlePackItem[]>([]);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<Set<string>>(new Set());
  const [savedPuzzles, setSavedPuzzles] = useState<CustomPuzzle[]>([]);
  const [analyzedGames, setAnalyzedGames] = useState<AnalyzedGameRecord[]>([]);

  const [ideaOpen, setIdeaOpen] = useState(false);

  const loadHubData = useCallback(
    async (id: string) => {
      setLoading(true);
      try {
        const [tree, fav, tracks, brief, srs, spars, pack, pStats, saved, games] = await Promise.all([
          loadFamilyTree(id).catch(() => null),
          db.favourites.get(id),
          db.trackProgress.where('familyId').equals(id).toArray(),
          db.briefingProgress.get(id),
          db.srsCards.where('familyId').equals(id).toArray(),
          db.sparringResults.where('familyId').equals(id).toArray(),
          loadPuzzlePack().catch(() => [] as PuzzlePackItem[]),
          getPuzzleStats(),
          db.puzzles.where('familyId').equals(id).toArray(),
          db.analyzedGames.where('familyId').equals(id).toArray(),
        ]);

        setFamily(tree);
        setIsFav(Boolean(fav));

        const tMap: Record<string, TrackProgressRecord> = {};
        for (const rec of tracks) {
          tMap[rec.key] = rec;
        }
        setTrackMap(tMap);
        setLegacyBriefing(brief ?? null);
        setSrsCards(srs);
        setSparringResults(spars);
        setPuzzlePack(pack);
        setSolvedPuzzleIds(new Set(pStats.solvedIds));
        setSavedPuzzles(saved);
        setAnalyzedGames(games);

        if (tree) {
          const urlSide = searchParams.get('side');
          const urlVar = searchParams.get('variation');
          const remembered = activeTrack && activeTrack.familyId === tree.id ? activeTrack : null;

          const resolvedSide: Side =
            urlSide === 'white' || urlSide === 'black'
              ? urlSide
              : remembered?.side ?? tree.side;

          const sortedVars = [...tree.variations].sort((a, b) => b.lineCount - a.lineCount);
          const resolvedVarId =
            (urlVar && tree.variations.some((v) => v.id === urlVar) ? urlVar : null) ??
            (remembered && tree.variations.some((v) => v.id === remembered.variationId)
              ? remembered.variationId
              : null) ??
            sortedVars[0]?.id ??
            '';

          setSelectedSide(resolvedSide);
          setSelectedVarId(resolvedVarId);
          if (resolvedVarId) {
            setActiveTrack({ familyId: tree.id, side: resolvedSide, variationId: resolvedVarId });
          }
        }
      } finally {
        setLoading(false);
      }
    },
    // Intentionally only re-fetch when familyId changes; URL/activeTrack pickers update state directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [familyId],
  );

  useEffect(() => {
    setIdeaOpen(false);
    void loadHubData(familyId);
  }, [familyId, loadHubData]);

  const sortedVariations = useMemo(() => {
    if (!family) return [];
    return [...family.variations].sort((a, b) => b.lineCount - a.lineCount);
  }, [family]);

  const activeVariation = useMemo(() => {
    if (!family) return null;
    return family.variations.find((v) => v.id === selectedVarId) ?? sortedVariations[0] ?? null;
  }, [family, selectedVarId, sortedVariations]);

  const handleChangeSide = (side: Side) => {
    setSelectedSide(side);
    if (family && activeVariation) {
      setActiveTrack({ familyId: family.id, side, variationId: activeVariation.id });
      setSearchParams({ side, variation: activeVariation.id }, { replace: true });
    }
  };

  const handleChangeVariation = (varId: string) => {
    setSelectedVarId(varId);
    if (family) {
      setActiveTrack({ familyId: family.id, side: selectedSide, variationId: varId });
      setSearchParams({ side: selectedSide, variation: varId }, { replace: true });
    }
  };

  const toggleFavourite = async () => {
    if (!family) return;
    if (isFav) {
      await db.favourites.delete(family.id);
      setIsFav(false);
    } else {
      await db.favourites.put({ familyId: family.id, addedAt: Date.now() });
      setIsFav(true);
    }
  };

  const briefing = useMemo(() => {
    if (!family) return null;
    return buildOpeningBriefing(family, lang);
  }, [family, lang]);

  const trackMastery = useMemo(() => {
    if (!family || !activeVariation) return null;
    const key = makeTrackKey(family.id, selectedSide, activeVariation.id);
    return computeTrackMastery({
      family,
      variation: activeVariation,
      side: selectedSide,
      trackProgress: trackMap[key] ?? null,
      legacyBriefing,
      srsCards,
      sparringResults,
      puzzlePack,
      solvedPuzzleIds,
      savedPuzzles,
      analyzedGames,
    });
  }, [
    activeVariation,
    analyzedGames,
    family,
    legacyBriefing,
    puzzlePack,
    savedPuzzles,
    selectedSide,
    solvedPuzzleIds,
    sparringResults,
    srsCards,
    trackMap,
  ]);

  const handleCompleteIdeaLesson = async (quizScore: number, quizTotal: number) => {
    if (!family || !activeVariation) return;
    const saved = await saveTrackIdeaDone({
      familyId: family.id,
      side: selectedSide,
      variationId: activeVariation.id,
      quizScore,
      quizTotal,
    });
    setTrackMap((prev) => ({ ...prev, [saved.key]: saved }));
    setIdeaOpen(false);
  };

  const launchStage = (stageId: CourseStageId) => {
    if (!family || !activeVariation || !trackMastery) return;
    setActiveTrack({ familyId: family.id, side: selectedSide, variationId: activeVariation.id });

    const baseQuery = `opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
      activeVariation.id,
    )}&side=${selectedSide}&fromCourse=1`;

    if (stageId === 'idea') {
      setIdeaOpen(true);
    } else if (stageId === 'lines') {
      navigate(`/train?${baseQuery}&mode=learn&stage=lines`);
    } else if (stageId === 'tactics') {
      navigate(`/puzzles?${baseQuery}`);
    } else if (stageId === 'deviations') {
      const firstDev = trackMastery.deviationVariationIds[0] ?? activeVariation.id;
      navigate(
        `/train?opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
          firstDev,
        )}&side=${selectedSide}&mode=learn&stage=deviations&trackVar=${encodeURIComponent(
          activeVariation.id,
        )}&fromCourse=1`,
      );
    } else if (stageId === 'sparring') {
      navigate(`/train?${baseQuery}&mode=sparring&stage=sparring`);
    } else {
      navigate(`/review?opening=${encodeURIComponent(family.id)}&side=${selectedSide}`);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6">
        <div className="aspect-square w-full max-w-[600px] animate-pulse rounded-2xl bg-[#242934] lg:w-[min(calc(100vh-80px),680px)]" />
        <div className="h-[520px] flex-1 animate-pulse rounded-2xl bg-[#242934] lg:h-[min(calc(100vh-36px),780px)] lg:max-w-[530px]" />
      </div>
    );
  }

  if (!family || !activeVariation || !trackMastery || !briefing) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-20 text-center">
        <p className="text-xl font-black text-white">{t.library.empty}</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-sm font-black"
        >
          {t.nav.openings}
        </button>
      </div>
    );
  }

  const openingTitle = localizeOpeningName(family.id, family.name, lang);

  if (ideaOpen) {
    return (
      <BriefingSession
        briefing={briefing}
        openingTitle={`${openingTitle} · ${localizeVariationName(activeVariation.name, lang)}`}
        sideOverride={selectedSide}
        lang={lang}
        onComplete={(score, total) => void handleCompleteIdeaLesson(score, total)}
        onClose={() => setIdeaOpen(false)}
      />
    );
  }

  const lastBaseMove = activeVariation.baseMoves[activeVariation.baseMoves.length - 1];
  const boardLastMove =
    lastBaseMove?.uci && lastBaseMove.uci.length >= 4
      ? { from: lastBaseMove.uci.slice(0, 2), to: lastBaseMove.uci.slice(2, 4) }
      : null;

  const stageLabels: Record<CourseStageId, string> = {
    idea: lang === 'ru' ? 'Идея и план' : lang === 'uk' ? 'Ідея та план' : 'Idea & Plan',
    lines: lang === 'ru' ? 'Основные линии' : lang === 'uk' ? 'Основні лінії' : 'Main Lines',
    tactics: lang === 'ru' ? 'Ловушки и тактика' : lang === 'uk' ? 'Пастки і тактика' : 'Traps & Tactics',
    deviations:
      lang === 'ru' ? 'Ответы соперника' : lang === 'uk' ? 'Відповіді суперника' : 'Opponent Deviations',
    sparring: lang === 'ru' ? 'Игра против бота' : lang === 'uk' ? 'Гра проти бота' : 'Bot Sparring',
    real_games:
      lang === 'ru' ? 'Реальные партии' : lang === 'uk' ? 'Реальні партії' : 'Real Games',
  };

  const activeStage = trackMastery.stages[trackMastery.activeStageIndex];
  const primaryBtnText =
    trackMastery.totalPercent === 0
      ? lang === 'ru'
        ? 'Начать обучение'
        : lang === 'uk'
          ? 'Почати навчання'
          : 'Start Course'
      : trackMastery.totalPercent >= 100
        ? lang === 'ru'
          ? 'Повторить курс'
          : lang === 'uk'
            ? 'Повторити курс'
            : 'Review Course'
        : lang === 'ru'
          ? `Продолжить · ${stageLabels[activeStage.id]}`
          : lang === 'uk'
            ? `Продовжити · ${stageLabels[activeStage.id]}`
            : `Continue · ${stageLabels[activeStage.id]}`;

  const sideOptions: Array<{ side: Side; label: string }> =
    family.side === 'black'
      ? [
          {
            side: 'black',
            label: lang === 'ru' ? 'За чёрных' : lang === 'uk' ? 'За чорних' : 'Play Black',
          },
          {
            side: 'white',
            label: lang === 'ru' ? 'Против (Белые)' : lang === 'uk' ? 'Проти (Білі)' : 'Counter (White)',
          },
        ]
      : [
          {
            side: 'white',
            label: lang === 'ru' ? 'За белых' : lang === 'uk' ? 'За білих' : 'Play White',
          },
          {
            side: 'black',
            label: lang === 'ru' ? 'Против (Чёрные)' : lang === 'uk' ? 'Проти (Чорні)' : 'Counter (Black)',
          },
        ];

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Full-Scale Live Chessboard showing selected Variation & Side */}
      <div className="flex w-full shrink-0 flex-col items-center gap-2.5 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-84px),calc(100vw-640px),740px)] lg:max-w-none">
          <ChessBoard
            fen={activeVariation.fen || family.rootFen}
            orientation={selectedSide}
            interactive={false}
            lastMove={boardLastMove}
          />

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#242934] px-3.5 py-2 text-xs font-extrabold text-[#aeb9cc] transition hover:bg-[#2e3442] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.nav.openings}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  navigate(`/explore/${family.id}?variation=${encodeURIComponent(activeVariation.id)}`)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#242934] px-3.5 py-2 text-xs font-extrabold text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
              >
                <GitBranch className="h-4 w-4 text-[#26c2a3]" />
                <span>{t.nav.explorer}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFavourite()}
                className={`flex h-9 w-9 items-center justify-center rounded-xl bg-[#242934] transition hover:bg-[#2e3442] ${
                  isFav ? 'text-[#f7c631]' : 'text-[#8d99ae] hover:text-white'
                }`}
                aria-label="Favourite"
              >
                <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT: Single-Viewport Course Panel (Side + Variation + Mastery % + 6-Stage Sequence) */}
      <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),780px)] lg:min-w-[400px] lg:max-w-[530px]">
        {/* Header: Opening Title + Track Mastery % */}
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="truncate text-2xl font-black tracking-tight text-white">{openingTitle}</h1>
            <span className="shrink-0 font-mono text-2xl font-black text-[#81b64c]">
              {trackMastery.totalPercent}%
            </span>
          </div>

          {/* Segmented Mastery Bar: 80% Course + 20% Real Games */}
          <div className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-[#181b22]">
            <div className="h-full flex-[80] overflow-hidden rounded-l-full bg-[#181b22]">
              <div
                className="h-full rounded-l-full bg-[#81b64c] transition-[width] duration-300"
                style={{ width: `${Math.round((trackMastery.localPercent / 80) * 100)}%` }}
              />
            </div>
            <div className="h-full flex-[20] overflow-hidden rounded-r-full bg-[#181b22]">
              <div
                className="h-full rounded-r-full bg-[#4aa3ff] transition-[width] duration-300"
                style={{ width: `${Math.round((trackMastery.realGamesPercent / 20) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Track Selectors: Side (Play For / Counter-Play) + Exact Variation */}
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#181b22] p-1">
            {sideOptions.map((opt) => (
              <button
                key={opt.side}
                type="button"
                onClick={() => handleChangeSide(opt.side)}
                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-black transition sm:text-sm ${
                  selectedSide === opt.side
                    ? 'bg-[#323949] text-white'
                    : 'text-[#8d99ae] hover:text-white'
                }`}
              >
                <SideIcon side={opt.side} size="sm" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <CustomSelect
            value={activeVariation.id}
            onChange={handleChangeVariation}
            ariaLabel="Variation"
            searchable={sortedVariations.length > 8}
            searchPlaceholder={t.library.searchPlaceholder}
            options={sortedVariations.map((v) => ({
              value: v.id,
              label: localizeVariationName(v.name, lang),
              badge: v.trigger,
              searchText: `${v.name} ${localizeVariationName(v.name, lang)} ${v.trigger}`,
            }))}
          />
        </div>

        {/* 6-STAGE LINEAR COURSE SEQUENCE (Zero micro-subtitles, zero jargon!) */}
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {trackMastery.stages.map((st, idx) => {
            const isCurrent = idx === trackMastery.activeStageIndex && !st.done;
            const rightText = st.done
              ? `${st.maxPoints}%`
              : st.id === 'idea'
                ? '0 / 1'
                : `${st.currentCount} / ${st.targetCount}`;

            return (
              <button
                key={st.id}
                type="button"
                onClick={() => launchStage(st.id)}
                className={`group flex items-center gap-3.5 rounded-xl px-3.5 py-3 text-left transition ${
                  isCurrent
                    ? 'bg-[#223225] ring-2 ring-[#81b64c]/60'
                    : st.done
                      ? 'bg-[#1d232c] hover:bg-[#262d39]'
                      : 'bg-[#1b1f27] hover:bg-[#262c38]'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-black ${
                    st.done
                      ? 'bg-[#81b64c] text-white'
                      : isCurrent
                        ? 'bg-[#81b64c] text-white'
                        : 'bg-[#2a303e] text-[#8d99ae]'
                  }`}
                >
                  {st.done ? (
                    <Check className="h-4 w-4" strokeWidth={3} />
                  ) : st.locked ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    st.order
                  )}
                </span>

                <span
                  className={`min-w-0 flex-1 truncate text-[14.5px] font-extrabold ${
                    st.done || isCurrent ? 'text-white' : st.locked ? 'text-[#8d99ae]' : 'text-[#dce4f0]'
                  }`}
                >
                  {stageLabels[st.id]}
                </span>

                <span
                  className={`shrink-0 font-mono text-xs font-black ${
                    st.done ? 'text-[#b0ec74]' : isCurrent ? 'text-white' : 'text-[#7c879b]'
                  }`}
                >
                  {rightText}
                </span>

                <ChevronRight className="h-4 w-4 shrink-0 text-[#6c788e] transition group-hover:translate-x-0.5 group-hover:text-white" />
              </button>
            );
          })}
        </div>

        {/* Bottom ONE Primary Green CTA */}
        <button
          type="button"
          onClick={() => launchStage(activeStage.id)}
          className="btn-tactile btn-green flex w-full shrink-0 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black"
        >
          <span className="truncate">{primaryBtnText}</span>
          <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} />
        </button>
      </div>
    </div>
  );
}
