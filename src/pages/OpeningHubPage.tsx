import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GitBranch,
  GraduationCap,
  Lock,
  Star,
  Trophy,
} from 'lucide-react';
import { loadFamilyTree } from '../data/openingsLoader';
import { getOpeningDifficulty, getOpeningDifficultyMeta } from '../data/openingDifficulty';
import { loadPuzzlePack } from '../engine/puzzleEngine';
import { buildOpeningBriefing } from '../data/openingBriefings';
import { buildOpeningTrapLesson, getTrapLessonIds } from '../data/openingTrapLessons';
import { computeTrackMastery, pickNextIncompleteDeviationId } from '../engine/trackMastery';
import {
  db,
  getPuzzleStats,
  makeTrackKey,
  saveTrackIdeaDone,
  saveTrackTrapsCompleted,
} from '../db/database';
import { ChessBoard } from '../components/chess/ChessBoard';
import {
  getMovePreviewArrowColor,
  RichChessText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { SideIcon } from '../components/chess/SideIcon';
import { CoachAvatar, type CoachMood } from '../components/coach/CoachAvatar';
import { getCoachHubTip } from '../data/coaches';
import { CustomSelect } from '../components/ui/CustomSelect';
import { BriefingSession } from '../components/opening/BriefingSession';
import { useT } from '../i18n/useT';
import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import {
  loadLessonCheckpoint,
  loadTrainerCheckpoint,
  makeLessonCheckpointKey,
  makeTrainerCheckpointKey,
} from '../utils/lessonProgress';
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
  const { lang, coachId, activeTrack, setActiveTrack } = useAppStore();

  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFav, setIsFav] = useState(false);

  const [selectedSide, setSelectedSide] = useState<Side>('white');
  const [selectedVarId, setSelectedVarId] = useState<string>('');
  const [selectedStageId, setSelectedStageId] = useState<CourseStageId | null>(null);

  const [trackMap, setTrackMap] = useState<Record<string, TrackProgressRecord>>({});
  const [legacyBriefing, setLegacyBriefing] = useState<BriefingProgressRecord | null>(null);
  const [srsCards, setSrsCards] = useState<SrsCard[]>([]);
  const [sparringResults, setSparringResults] = useState<SparringResultRecord[]>([]);
  const [puzzlePack, setPuzzlePack] = useState<PuzzlePackItem[]>([]);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<Set<string>>(new Set());
  const [savedPuzzles, setSavedPuzzles] = useState<CustomPuzzle[]>([]);
  const [analyzedGames, setAnalyzedGames] = useState<AnalyzedGameRecord[]>([]);

  const [activeLessonMode, setActiveLessonMode] = useState<'idea' | 'traps' | null>(null);
  const [checkpointTick, setCheckpointTick] = useState(0);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);

  useEffect(() => {
    setHoverMoveRef(null);
  }, [selectedVarId, selectedSide, familyId]);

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
          setSelectedStageId(null);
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
    setActiveLessonMode(null);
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
    setSelectedStageId(null);
    if (family && activeVariation) {
      setActiveTrack({ familyId: family.id, side, variationId: activeVariation.id });
      setSearchParams({ side, variation: activeVariation.id }, { replace: true });
    }
  };

  const handleChangeVariation = (varId: string) => {
    setSelectedVarId(varId);
    setSelectedStageId(null);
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
    return buildOpeningBriefing(family, lang, {
      variationId: activeVariation?.id,
      side: selectedSide,
    });
  }, [activeVariation?.id, family, lang, selectedSide]);

  const trapLesson = useMemo(() => {
    if (!family || !activeVariation) return null;
    return buildOpeningTrapLesson(family.id, activeVariation.id, selectedSide, lang, {
      puzzlePack,
      family,
    });
  }, [activeVariation, family, lang, puzzlePack, selectedSide]);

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

  const pickTargetDeviationId = () => {
    if (!family || !activeVariation || !trackMastery) return activeVariation?.id ?? '';
    const key = makeTrackKey(family.id, selectedSide, activeVariation.id);
    const doneSet = new Set<string>(trackMap[key]?.completedDeviationIds ?? []);
    for (const devId of trackMastery.deviationVariationIds) {
      if (srsCards.some((c) => c.familyId === family.id && c.variationId === devId && c.side === selectedSide && c.reps >= 1)) {
        doneSet.add(devId);
      }
    }
    return (
      pickNextIncompleteDeviationId(trackMastery.deviationVariationIds, null, doneSet) ??
      trackMastery.deviationVariationIds[0] ??
      activeVariation.id
    );
  };

  const openActiveLesson = useCallback(
    (lessonMode: 'idea' | 'traps') => {
      setActiveLessonMode(lessonMode);
      if (activeVariation) {
        setSearchParams(
          { side: selectedSide, variation: activeVariation.id, lesson: lessonMode },
          { replace: true },
        );
      }
    },
    [activeVariation, selectedSide, setSearchParams],
  );

  const closeActiveLesson = useCallback(() => {
    setActiveLessonMode(null);
    setCheckpointTick((v) => v + 1);
    if (activeVariation) {
      setSearchParams({ side: selectedSide, variation: activeVariation.id }, { replace: true });
    }
  }, [activeVariation, selectedSide, setSearchParams]);

  useEffect(() => {
    if (loading || !family || !activeVariation) return;
    const launchParam = searchParams.get('launch');
    const lessonParam = searchParams.get('lesson');

    if (launchParam === 'traps') {
      if (trapLesson) {
        openActiveLesson('traps');
      } else {
        setSearchParams({ side: selectedSide, variation: activeVariation.id }, { replace: true });
        navigate(
          `/puzzles?opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
            activeVariation.id,
          )}&side=${selectedSide}&fromCourse=1`,
        );
      }
      return;
    }

    if (lessonParam === 'idea') {
      setActiveLessonMode('idea');
    } else if (lessonParam === 'traps' && trapLesson) {
      setActiveLessonMode('traps');
    }
  }, [
    activeVariation,
    family,
    loading,
    navigate,
    openActiveLesson,
    searchParams,
    selectedSide,
    setSearchParams,
    trapLesson,
  ]);

  const launchStage = (stageId: CourseStageId) => {
    if (!family || !activeVariation || !trackMastery) return;
    const targetStage = trackMastery.stages.find((s) => s.id === stageId);
    if (targetStage?.locked) return;
    setActiveTrack({ familyId: family.id, side: selectedSide, variationId: activeVariation.id });

    const baseQuery = `opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
      activeVariation.id,
    )}&side=${selectedSide}&fromCourse=1`;

    if (stageId === 'idea') {
      openActiveLesson('idea');
    } else if (stageId === 'lines') {
      navigate(`/train?${baseQuery}&mode=learn&stage=lines`);
    } else if (stageId === 'tactics') {
      if (trapLesson) {
        openActiveLesson('traps');
      } else {
        navigate(`/puzzles?${baseQuery}`);
      }
    } else if (stageId === 'deviations') {
      const targetDev = pickTargetDeviationId();
      navigate(
        `/train?opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
          targetDev,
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

  const handleCompleteIdeaLesson = async (
    quizScore: number,
    quizTotal: number,
    goToMainLines?: boolean,
  ) => {
    if (!family || !activeVariation) return;
    const saved = await saveTrackIdeaDone({
      familyId: family.id,
      side: selectedSide,
      variationId: activeVariation.id,
      quizScore,
      quizTotal,
    });
    setTrackMap((prev) => ({ ...prev, [saved.key]: saved }));
    setSelectedStageId(null);
    setActiveLessonMode(null);
    setCheckpointTick((v) => v + 1);
    if (goToMainLines) {
      const baseQuery = `opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
        activeVariation.id,
      )}&side=${selectedSide}&fromCourse=1`;
      navigate(`/train?${baseQuery}&mode=learn&stage=lines`);
    } else {
      setSearchParams({ side: selectedSide, variation: activeVariation.id }, { replace: true });
    }
  };

  const handleCompleteTrapLesson = async (goToDeviations?: boolean) => {
    if (!family || !activeVariation || !trackMastery) return;
    const trapIds = getTrapLessonIds(family.id, activeVariation.id, selectedSide, {
      puzzlePack,
      family,
    });
    const saved = await saveTrackTrapsCompleted({
      familyId: family.id,
      side: selectedSide,
      variationId: activeVariation.id,
      trapIds,
    });
    setTrackMap((prev) => ({ ...prev, [saved.key]: saved }));
    setSelectedStageId(null);
    setActiveLessonMode(null);
    setCheckpointTick((v) => v + 1);
    if (goToDeviations) {
      const targetDev = pickTargetDeviationId();
      navigate(
        `/train?opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
          targetDev,
        )}&side=${selectedSide}&mode=learn&stage=deviations&trackVar=${encodeURIComponent(
          activeVariation.id,
        )}&fromCourse=1`,
      );
    } else {
      setSearchParams({ side: selectedSide, variation: activeVariation.id }, { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6">
        <div className="aspect-square w-full max-w-[600px] animate-pulse rounded-2xl bg-[#242934] lg:w-[min(calc(100vh-56px),680px)]" />
        <div className="h-[520px] flex-1 animate-pulse rounded-2xl bg-[#242934] lg:h-[min(calc(100vh-36px),800px)] lg:max-w-[530px]" />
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
  const variationTitle = localizeVariationName(activeVariation.name, lang);
  const diffMeta = getOpeningDifficultyMeta(getOpeningDifficulty(family), lang);

  const ideaResumeKey = makeLessonCheckpointKey('idea', family.id, activeVariation.id, selectedSide);
  const trapsResumeKey = makeLessonCheckpointKey('traps', family.id, activeVariation.id, selectedSide);

  if (activeLessonMode === 'idea') {
    return (
      <BriefingSession
        key={ideaResumeKey}
        briefing={briefing}
        openingTitle={`${openingTitle} · ${variationTitle}`}
        sideOverride={selectedSide}
        lang={lang}
        theme={diffMeta}
        resumeKey={ideaResumeKey}
        onComplete={(score, total, goNext) => void handleCompleteIdeaLesson(score, total, goNext)}
        onClose={closeActiveLesson}
      />
    );
  }

  if (activeLessonMode === 'traps' && trapLesson) {
    return (
      <BriefingSession
        key={trapsResumeKey}
        briefing={trapLesson}
        openingTitle={`${openingTitle} · ${variationTitle}`}
        sideOverride={selectedSide}
        lang={lang}
        theme={diffMeta}
        resumeKey={trapsResumeKey}
        finalCtaLabel={
          lang === 'ru'
            ? 'К ответам соперника'
            : lang === 'uk'
              ? 'До відповідей суперника'
              : 'Next: Opponent Deviations'
        }
        onComplete={(_score, _total, goNext) => void handleCompleteTrapLesson(goNext)}
        onClose={closeActiveLesson}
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

  const recommendedStage = trackMastery.stages[trackMastery.activeStageIndex];
  const focusedStage =
    (selectedStageId
      ? trackMastery.stages.find((s) => s.id === selectedStageId)
      : undefined) ?? recommendedStage;

  // Live selected coach explanation for whichever stage is currently selected
  const coachTip = getCoachHubTip({
    coachId,
    stage: focusedStage,
    stageLabel: stageLabels[focusedStage.id],
    variationTitle,
    lang,
  });

  const coachMood: CoachMood = focusedStage.done
    ? 'happy'
    : focusedStage.locked
      ? 'thinking'
      : 'neutral';

  // Include mid-lesson & mid-branch saved checkpoints so Hub displays real partial progress & "Continue" CTA
  void checkpointTick;
  const ideaCheckpoint = loadLessonCheckpoint(ideaResumeKey);
  const trapsCheckpoint = loadLessonCheckpoint(trapsResumeKey);
  const linesCheckpoint = loadTrainerCheckpoint(
    makeTrainerCheckpointKey('lines', family.id, activeVariation.id, selectedSide),
  );
  const activeDevTargetId = pickTargetDeviationId();
  const deviationsCheckpoint = loadTrainerCheckpoint(
    makeTrainerCheckpointKey('deviations', family.id, activeDevTargetId, selectedSide),
  );
  const focusedHasCheckpoint =
    (focusedStage.id === 'idea' && Boolean(ideaCheckpoint && ideaCheckpoint.maxStepIdx > 0)) ||
    (focusedStage.id === 'tactics' && Boolean(trapsCheckpoint && trapsCheckpoint.maxStepIdx > 0)) ||
    (focusedStage.id === 'lines' && Boolean(linesCheckpoint)) ||
    (focusedStage.id === 'deviations' && Boolean(deviationsCheckpoint));

  const ctaVerb = focusedStage.done
    ? lang === 'ru'
      ? 'Повторить'
      : lang === 'uk'
        ? 'Повторити'
        : 'Review'
    : focusedStage.currentCount > 0 || focusedHasCheckpoint
      ? lang === 'ru'
        ? 'Продолжить'
        : lang === 'uk'
          ? 'Продовжити'
          : 'Continue'
      : lang === 'ru'
        ? 'Начать'
        : lang === 'uk'
          ? 'Почати'
          : 'Start';

  const primaryBtnText = focusedStage.comingSoon
    ? lang === 'ru'
      ? 'Будет сделано позже'
      : lang === 'uk'
        ? 'Буде зроблено пізніше'
        : 'Coming soon'
    : focusedStage.locked
      ? lang === 'ru'
        ? 'Заверши предыдущие этапы'
        : lang === 'uk'
          ? 'Заверши попередні етапи'
          : 'Complete earlier stages'
      : `${ctaVerb} · ${stageLabels[focusedStage.id]}`;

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

  const hubBoardFen = activeVariation.fen || family.rootFen;
  const hubInteractiveMoves: InteractiveMoveRef[] = (
    activeVariation.baseMoves.length ? activeVariation.baseMoves : family.rootMoves
  )
    .filter((m) => m.uci.length >= 4)
    .map((m) => ({
      san: m.san,
      from: m.uci.slice(0, 2),
      to: m.uci.slice(2, 4),
      fen: m.fen,
      ply: m.ply,
      side: m.ply % 2 === 1 ? 'white' : 'black',
    }));

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Duolingo Mastery Bar + Full-Scale Live Board */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-112px),calc(100vw-650px),740px)] lg:max-w-none">
          {/* Segmented Track Mastery Bar above board: 80% Course + 20% Real Games */}
          <div className="mb-2.5 flex h-3.5 w-full gap-1.5 overflow-hidden rounded-full bg-[#2a3140] p-[2px] shadow-inner">
            <div className="h-full flex-[80] overflow-hidden rounded-l-full bg-[#1a1f28]">
              <div
                className="h-full rounded-l-full transition-[width] duration-300"
                style={{
                  width: `${Math.round((trackMastery.localPercent / 80) * 100)}%`,
                  backgroundColor: diffMeta.hex,
                }}
              />
            </div>
            <div className="h-full flex-[20] overflow-hidden rounded-r-full bg-[#1a1f28]">
              <div
                className="h-full rounded-r-full bg-[#4aa3ff] transition-[width] duration-300"
                style={{ width: `${Math.round((trackMastery.realGamesPercent / 20) * 100)}%` }}
              />
            </div>
          </div>

          <ChessBoard
            fen={hoverMoveRef?.fen ?? hubBoardFen}
            orientation={selectedSide}
            interactive={false}
            lastMove={hoverMoveRef ? { from: hoverMoveRef.from, to: hoverMoveRef.to } : boardLastMove}
            arrows={
              hoverMoveRef
                ? [
                    {
                      from: hoverMoveRef.from,
                      to: hoverMoveRef.to,
                      color: getMovePreviewArrowColor(hoverMoveRef),
                    },
                  ]
                : []
            }
          />
        </div>
      </div>

      {/* RIGHT: Consistent Rookery Course Panel synced to Opening Difficulty Color */}
      <div
        style={{ backgroundImage: diffMeta.panelWash }}
        className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[530px]"
      >
        {/* Clean 2-line Header: Top Nav/Actions + Full Untruncated Opening Title */}
        <div className="flex flex-col gap-2.5 border-b border-white/8 pb-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 text-xs font-black text-[#aeb9cc] transition hover:bg-[#2e3442] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t.nav.openings}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/explore/${family.id}?variation=${encodeURIComponent(activeVariation.id)}&side=${selectedSide}`,
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
              >
                <GitBranch className="h-3.5 w-3.5" style={{ color: diffMeta.textColor }} />
                <span>{t.nav.explorer}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFavourite()}
                className={`flex h-8 w-8 items-center justify-center rounded-xl bg-[#1b1f27] transition hover:bg-[#2e3442] ${
                  isFav ? 'text-[#f7c631]' : 'text-[#8d99ae] hover:text-white'
                }`}
                aria-label="Favourite"
              >
                <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
              </button>

              <span
                style={{ color: diffMeta.textColor }}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 font-mono text-xs font-black"
              >
                <Trophy className="h-3.5 w-3.5 text-[#f7c631]" />
                <span>{trackMastery.totalPercent}%</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              style={{
                backgroundColor: diffMeta.btnBg,
                boxShadow: `0 3px 0 ${diffMeta.btnLip}`,
                color: diffMeta.btnTextColor,
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            >
              <GraduationCap className="h-5 w-5" />
            </span>
            <h1 className="min-w-0 flex-1 truncate text-xl font-black tracking-tight text-white">
              {openingTitle}
            </h1>
          </div>
        </div>

        {/* Track Selectors: Side (For / Counter) + Variation */}
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#181b22] p-1">
            {sideOptions.map((opt) => (
              <button
                key={opt.side}
                type="button"
                onClick={() => handleChangeSide(opt.side)}
                className={`flex items-center justify-center gap-2 rounded-lg py-1.5 text-xs font-black transition sm:text-sm ${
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
            accent={diffMeta.selectAccent}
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

        {/* Active Coach + Signature Chess.com White Speech Bubble (click avatar to switch coach) */}
        <div className="flex items-start gap-3.5">
          <CoachAvatar mood={coachMood} size="lg" interactive />
          <div className="relative min-h-[80px] min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
            <span
              className="pointer-events-none absolute top-6 -left-1.5 h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white"
              aria-hidden="true"
            />
            <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">
              <RichChessText
                text={coachTip}
                theme="light"
                boardFen={hubBoardFen}
                interactiveMoves={hubInteractiveMoves}
                onHoverMove={setHoverMoveRef}
              />
            </p>
          </div>
        </div>

        {/* 6 SELECTABLE FILLABLE PROGRESS STAGES (Click selects & previews; bottom CTA launches!) */}
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-y-auto p-0.5">
          {trackMastery.stages.map((st) => {
            const isSelected = st.id === focusedStage.id;
            const stageCheckpoint =
              !st.done && st.id === 'idea'
                ? ideaCheckpoint
                : !st.done && st.id === 'tactics'
                  ? trapsCheckpoint
                  : null;
            const checkpointTotal =
              stageCheckpoint && stageCheckpoint.totalSteps > 0
                ? stageCheckpoint.totalSteps
                : st.id === 'idea'
                  ? briefing.steps.length
                  : trapLesson?.steps.length ?? 0;
            const checkpointFillPct =
              stageCheckpoint && stageCheckpoint.maxStepIdx > 0 && checkpointTotal > 0
                ? Math.min(95, Math.round((stageCheckpoint.maxStepIdx / checkpointTotal) * 100))
                : 0;
            const fillPct = st.done
              ? 100
              : Math.max(
                  checkpointFillPct,
                  Math.min(100, Math.max(0, Math.round((st.points / Math.max(1, st.maxPoints)) * 100))),
                );
            const isRealGames = st.id === 'real_games';
            const fillBgColor = isRealGames ? 'rgba(74, 163, 255, 0.18)' : diffMeta.softBg;
            const barLineColor = isRealGames ? '#4aa3ff' : diffMeta.hex;
            const countText = st.done
              ? `${st.points}/${st.maxPoints}%`
              : stageCheckpoint && stageCheckpoint.maxStepIdx > 0 && checkpointTotal > 0
                ? `${stageCheckpoint.maxStepIdx}/${checkpointTotal}`
                : `${st.currentCount}/${st.targetCount}`;

            const rowStyle = isSelected
              ? st.locked
                ? {
                    backgroundColor: '#1b202b',
                    boxShadow: `inset 0 0 0 2px ${diffMeta.cardBorder}`,
                  }
                : {
                    backgroundColor: diffMeta.activeRowBg,
                    boxShadow: `inset 0 0 0 2px ${diffMeta.hex}`,
                  }
              : undefined;

            const badgeStyle = st.locked
              ? undefined
              : st.done || isSelected
                ? {
                    backgroundColor: diffMeta.btnBg,
                    color: diffMeta.btnTextColor,
                  }
                : fillPct > 0
                  ? isRealGames
                    ? { backgroundColor: 'rgba(74, 163, 255, 0.25)', color: '#8cc8ff' }
                    : { backgroundColor: diffMeta.softBg, color: diffMeta.textColor }
                  : undefined;

            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedStageId(st.id)}
                onDoubleClick={() => {
                  if (!st.locked) launchStage(st.id);
                }}
                style={rowStyle}
                className={`relative flex min-h-[46px] flex-1 items-center gap-3 overflow-hidden rounded-xl px-3.5 py-2 text-left transition ${
                  st.locked
                    ? isSelected
                      ? 'opacity-85'
                      : 'bg-[#181c24] opacity-65 hover:opacity-80'
                    : isSelected
                      ? ''
                      : 'bg-[#191d26] hover:bg-[#232937]'
                }`}
              >
                {/* Horizontal Background Progress Fill */}
                {fillPct > 0 && (
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-300"
                    style={{ width: `${fillPct}%`, backgroundColor: fillBgColor }}
                    aria-hidden="true"
                  />
                )}

                {/* Bottom 3px Progress Track */}
                <span
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/25"
                  aria-hidden="true"
                >
                  {fillPct > 0 && (
                    <span
                      className="block h-full transition-[width] duration-300"
                      style={{ width: `${fillPct}%`, backgroundColor: barLineColor }}
                    />
                  )}
                </span>

                {/* Step Status Badge */}
                <span
                  style={badgeStyle}
                  className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-black ${
                    !badgeStyle ? 'bg-[#282f3d] text-[#8d99ae]' : ''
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

                {/* Stage Title */}
                <span
                  className={`relative z-10 min-w-0 flex-1 truncate text-[14.5px] font-extrabold ${
                    st.locked
                      ? 'text-[#8d99ae]'
                      : st.done || isSelected
                        ? 'text-white'
                        : 'text-[#dce4f0]'
                  }`}
                >
                  {stageLabels[st.id]}
                </span>

                {/* Progress Readout: Count + Mastery Weight (or Coming Soon pill) */}
                <div className="relative z-10 flex shrink-0 items-center gap-2">
                  {st.comingSoon ? (
                    <span className="rounded-md bg-black/30 px-2 py-0.5 text-[11px] font-bold text-[#8d99ae]">
                      {lang === 'ru' ? 'Скоро' : lang === 'uk' ? 'Скоро' : 'Soon'}
                    </span>
                  ) : (
                    <>
                      <span
                        style={
                          !st.locked && (st.done || (isSelected && fillPct === 0))
                            ? { color: diffMeta.textColor }
                            : undefined
                        }
                        className={`font-mono text-xs font-black ${
                          st.locked
                            ? 'text-[#6c788e]'
                            : st.done
                              ? ''
                              : fillPct > 0
                                ? 'text-white'
                                : isSelected
                                  ? ''
                                  : 'text-[#8490a6]'
                        }`}
                      >
                        {countText}
                      </span>
                      {!st.done && (
                        <span className="rounded-md bg-black/25 px-1.5 py-0.5 font-mono text-[11px] font-black text-[#8d99ae]">
                          +{st.maxPoints}%
                        </span>
                      )}
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom ONE Primary CTA — synced to Opening Difficulty Color */}
        <button
          type="button"
          disabled={focusedStage.locked}
          onClick={() => launchStage(focusedStage.id)}
          className={`btn-tactile flex w-full shrink-0 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black ${
            focusedStage.locked
              ? 'btn-slate cursor-not-allowed opacity-55'
              : diffMeta.btnClass
          }`}
        >
          {focusedStage.locked && <Lock className="h-4 w-4 shrink-0" />}
          <span className="truncate">{primaryBtnText}</span>
          {!focusedStage.locked && <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} />}
        </button>
      </div>
    </div>
  );
}
