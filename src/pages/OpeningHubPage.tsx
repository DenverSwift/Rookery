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
import { loadPuzzlePack } from '../engine/puzzleEngine';
import { buildOpeningBriefing } from '../data/openingBriefings';
import { computeTrackMastery } from '../engine/trackMastery';
import { db, getPuzzleStats, makeTrackKey, saveTrackIdeaDone } from '../db/database';
import { ChessBoard } from '../components/chess/ChessBoard';
import { SideIcon } from '../components/chess/SideIcon';
import { CoachAvatar, type CoachMood } from '../components/coach/CoachAvatar';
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
  const [selectedStageId, setSelectedStageId] = useState<CourseStageId | null>(null);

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
    setIdeaOpen(false);
    if (goToMainLines) {
      const baseQuery = `opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
        activeVariation.id,
      )}&side=${selectedSide}&fromCourse=1`;
      navigate(`/train?${baseQuery}&mode=learn&stage=lines`);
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

  if (ideaOpen) {
    return (
      <BriefingSession
        briefing={briefing}
        openingTitle={`${openingTitle} · ${variationTitle}`}
        sideOverride={selectedSide}
        lang={lang}
        onComplete={(score, total, goNext) => void handleCompleteIdeaLesson(score, total, goNext)}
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

  const recommendedStage = trackMastery.stages[trackMastery.activeStageIndex];
  const focusedStage =
    (selectedStageId
      ? trackMastery.stages.find((s) => s.id === selectedStageId)
      : undefined) ?? recommendedStage;

  // Live Mikhail explanation for whichever stage is currently selected
  const coachTip = (() => {
    if (focusedStage.done) {
      return lang === 'ru'
        ? `Этап «${stageLabels[focusedStage.id]}» уже пройден (${focusedStage.points}/${focusedStage.maxPoints}%). Можешь повторить его или выбрать следующий шаг.`
        : lang === 'uk'
          ? `Етап «${stageLabels[focusedStage.id]}» вже пройдено (${focusedStage.points}/${focusedStage.maxPoints}%). Можеш повторити або обрати наступний крок.`
          : `"${stageLabels[focusedStage.id]}" is complete (${focusedStage.points}/${focusedStage.maxPoints}%). Review anytime or pick the next stage.`;
    }
    switch (focusedStage.id) {
      case 'idea':
        return lang === 'ru'
          ? `Познакомимся с «${variationTitle}»: покажу главную фишку на пальцах, план в 3 правила и первый ход на доске.`
          : lang === 'uk'
            ? `Познайомимось із «${variationTitle}»: покажу головну фішку, план у 3 правила й перший хід на дошці.`
            : `Meet "${variationTitle}": core weapon, 3-rule gameplan, and your first move on the board.`;
      case 'lines': {
        const left = Math.max(1, focusedStage.targetCount - focusedStage.currentCount);
        return lang === 'ru'
          ? `Выучим ключевые ходы ветки «${variationTitle}» — осталось закрепить ${left} из ${focusedStage.targetCount}.`
          : lang === 'uk'
            ? `Вивчимо ключові ходи гілки «${variationTitle}» — залишилось закріпити ${left} з ${focusedStage.targetCount}.`
            : `Drill the core moves of "${variationTitle}" — ${left} of ${focusedStage.targetCount} left to lock in.`;
      }
      case 'tactics': {
        const left = Math.max(1, focusedStage.targetCount - focusedStage.currentCount);
        return lang === 'ru'
          ? `Решим ещё ${left} типовых тактических задач, чтобы видеть ловушки и удары с первого взгляда.`
          : lang === 'uk'
            ? `Вирішимо ще ${left} типових тактичних задач, щоб бачити пастки з першого погляду.`
            : `Solve ${left} more thematic tactics so you spot traps instantly in real games.`;
      }
      case 'deviations':
        return lang === 'ru'
          ? `Соперники часто сворачивают с главной линии — разберём ${focusedStage.targetCount} популярных отклонения.`
          : lang === 'uk'
            ? `Суперники часто звертають з головної лінії — розберемо ${focusedStage.targetCount} популярні відхилення.`
            : `Opponents love early sidelines — let’s prep ${focusedStage.targetCount} common deviations.`;
      case 'sparring':
        return lang === 'ru'
          ? `Проверим «${variationTitle}» в живом спарринге против бота (${focusedStage.currentCount}/${focusedStage.targetCount} партий).`
          : lang === 'uk'
            ? `Перевіримо «${variationTitle}» у живому спарингу проти бота (${focusedStage.currentCount}/${focusedStage.targetCount} партій).`
            : `Test "${variationTitle}" in live bot sparring (${focusedStage.currentCount}/${focusedStage.targetCount} games).`;
      case 'real_games':
        return lang === 'ru'
          ? 'Импортируй партии с Chess.com, Lichess или PGN — проверим твои первые 12 ходов против живых людей.'
          : lang === 'uk'
            ? 'Імпортуй партії з Chess.com, Lichess або PGN — перевіримо перші 12 ходів проти реальних гравців.'
            : 'Import games from Chess.com, Lichess, or PGN to verify your opening against real players.';
    }
  })();

  const coachMood: CoachMood = focusedStage.done
    ? 'happy'
    : focusedStage.id === 'real_games' && focusedStage.locked
      ? 'thinking'
      : 'neutral';

  const ctaVerb = focusedStage.done
    ? lang === 'ru'
      ? 'Повторить'
      : lang === 'uk'
        ? 'Повторити'
        : 'Review'
    : focusedStage.currentCount > 0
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

  const primaryBtnText = `${ctaVerb} · ${stageLabels[focusedStage.id]}`;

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
      {/* LEFT: Duolingo Mastery Bar + Full-Scale Live Board */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-56px),calc(100vw-650px),780px)] lg:max-w-none">
          {/* Segmented Track Mastery Bar above board: 80% Course + 20% Real Games */}
          <div className="mb-2.5 flex h-3.5 w-full gap-1.5 overflow-hidden rounded-full bg-[#2a3140] p-[2px] shadow-inner">
            <div className="h-full flex-[80] overflow-hidden rounded-l-full bg-[#1a1f28]">
              <div
                className="h-full rounded-l-full bg-[#81b64c] transition-[width] duration-300"
                style={{ width: `${Math.round((trackMastery.localPercent / 80) * 100)}%` }}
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
            fen={activeVariation.fen || family.rootFen}
            orientation={selectedSide}
            interactive={false}
            lastMove={boardLastMove}
          />
        </div>
      </div>

      {/* RIGHT: Consistent Rookery Course Panel */}
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[530px]">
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
                  navigate(`/explore/${family.id}?variation=${encodeURIComponent(activeVariation.id)}`)
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
              >
                <GitBranch className="h-3.5 w-3.5 text-[#26c2a3]" />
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

              <span className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 font-mono text-xs font-black text-[#b0ec74]">
                <Trophy className="h-3.5 w-3.5 text-[#f7c631]" />
                <span>{trackMastery.totalPercent}%</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#81b64c] shadow-[0_3px_0_#537c2d]">
              <GraduationCap className="h-5 w-5 text-white" />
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

        {/* Coach Mikhail + Signature Chess.com White Speech Bubble (uniform 80px size) */}
        <div className="flex items-start gap-3.5">
          <CoachAvatar mood={coachMood} size="lg" />
          <div className="relative min-h-[80px] min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
            <span
              className="pointer-events-none absolute top-6 -left-1.5 h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white"
              aria-hidden="true"
            />
            <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">{coachTip}</p>
          </div>
        </div>

        {/* 6 SELECTABLE FILLABLE PROGRESS STAGES (Click selects & previews; bottom CTA launches!) */}
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-y-auto p-0.5">
          {trackMastery.stages.map((st) => {
            const isSelected = st.id === focusedStage.id;
            const fillPct = st.done
              ? 100
              : Math.min(100, Math.max(0, Math.round((st.points / Math.max(1, st.maxPoints)) * 100)));
            const isRealGames = st.id === 'real_games';
            const fillBgClass = isRealGames ? 'bg-[#4aa3ff]/18' : 'bg-[#81b64c]/18';
            const barLineClass = isRealGames ? 'bg-[#4aa3ff]' : 'bg-[#81b64c]';
            const countText = st.done
              ? `${st.points}/${st.maxPoints}%`
              : `${st.currentCount}/${st.targetCount}`;

            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedStageId(st.id)}
                onDoubleClick={() => launchStage(st.id)}
                className={`relative flex min-h-[46px] flex-1 items-center gap-3 overflow-hidden rounded-xl px-3.5 py-2 text-left transition ${
                  isSelected
                    ? 'bg-[#202d24] ring-inset ring-2 ring-[#81b64c]'
                    : 'bg-[#191d26] hover:bg-[#232937]'
                }`}
              >
                {/* Horizontal Background Progress Fill */}
                {fillPct > 0 && (
                  <span
                    className={`pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-300 ${fillBgClass}`}
                    style={{ width: `${fillPct}%` }}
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
                      className={`block h-full transition-[width] duration-300 ${barLineClass}`}
                      style={{ width: `${fillPct}%` }}
                    />
                  )}
                </span>

                {/* Step Status Badge */}
                <span
                  className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-black ${
                    st.done
                      ? 'bg-[#81b64c] text-white'
                      : isSelected
                        ? 'bg-[#81b64c] text-white'
                        : fillPct > 0
                          ? isRealGames
                            ? 'bg-[#4aa3ff]/25 text-[#8cc8ff]'
                            : 'bg-[#81b64c]/25 text-[#b0ec74]'
                          : 'bg-[#282f3d] text-[#8d99ae]'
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
                    st.done || isSelected
                      ? 'text-white'
                      : st.locked
                        ? 'text-[#8d99ae]'
                        : 'text-[#dce4f0]'
                  }`}
                >
                  {stageLabels[st.id]}
                </span>

                {/* Progress Readout: Count + Mastery Weight (no misleading '>' link chevron!) */}
                <div className="relative z-10 flex shrink-0 items-center gap-2">
                  <span
                    className={`font-mono text-xs font-black ${
                      st.done
                        ? 'text-[#b0ec74]'
                        : fillPct > 0
                          ? 'text-white'
                          : isSelected
                            ? 'text-[#d7f5ba]'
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
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom ONE Primary Green CTA — launches the currently selected stage */}
        <button
          type="button"
          onClick={() => launchStage(focusedStage.id)}
          className="btn-tactile btn-green flex w-full shrink-0 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black"
        >
          <span className="truncate">{primaryBtnText}</span>
          <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} />
        </button>
      </div>
    </div>
  );
}
