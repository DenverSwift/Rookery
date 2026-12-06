import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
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

  const activeStage = trackMastery.stages[trackMastery.activeStageIndex];

  // Live Mikhail one-line coaching summary tailored to the active stage & variation
  const coachTip = (() => {
    if (trackMastery.totalPercent >= 100) {
      return lang === 'ru'
        ? `Отличная работа! «${variationTitle}» доведён до 100% — можешь шлифовать спарринг или брать новую ветку.`
        : lang === 'uk'
          ? `Чудова робота! «${variationTitle}» доведено до 100% — можеш шліфувати спаринг або брати нову гілку.`
          : `Mastered! "${variationTitle}" is at 100% — keep sharp in sparring or pick a new variation.`;
    }
    switch (activeStage.id) {
      case 'idea':
        return lang === 'ru'
          ? `Начнём с «${variationTitle}»: покажу главную фишку на пальцах, план в 3 правила и первый ход на доске.`
          : lang === 'uk'
            ? `Почнемо з «${variationTitle}»: покажу головну фішку, план у 3 правила й перший хід на дошці.`
            : `Let’s start "${variationTitle}": core weapon, 3-rule gameplan, and your first move on the board.`;
      case 'lines':
        return lang === 'ru'
          ? `Закрепим ${activeStage.targetCount} ключевых ходов ветки «${variationTitle}» до уверенного автоматизма.`
          : lang === 'uk'
            ? `Закріпимо ${activeStage.targetCount} ключових ходів гілки «${variationTitle}» до автоматизму.`
            : `Lock in ${activeStage.targetCount} core moves of "${variationTitle}" until they feel automatic.`;
      case 'tactics':
        return lang === 'ru'
          ? `Решим ${Math.max(1, activeStage.targetCount - activeStage.currentCount)} типовых тактических задач, чтобы видеть ловушки с первого взгляда.`
          : lang === 'uk'
            ? `Вирішимо ${Math.max(1, activeStage.targetCount - activeStage.currentCount)} типових тактичних задач, щоб бачити пастки з першого погляду.`
            : `Solve ${Math.max(1, activeStage.targetCount - activeStage.currentCount)} thematic tactics so you spot traps instantly.`;
      case 'deviations':
        return lang === 'ru'
          ? `Соперники часто уходят в сторону — разберём ${activeStage.targetCount} популярных отклонения.`
          : lang === 'uk'
            ? `Суперники часто ухиляються — розберемо ${activeStage.targetCount} популярні відхилення.`
            : `Opponents love sidelines — let’s prep ${activeStage.targetCount} common early deviations.`;
      case 'sparring':
        return lang === 'ru'
          ? 'Проверим ветку в живом спарринге против бота с непредсказуемыми ответами.'
          : lang === 'uk'
            ? 'Перевіримо гілку в живому спарингу проти бота з непередбачуваними ходами.'
            : 'Test your prep in live bot sparring against realistic club replies.';
      case 'real_games':
        return lang === 'ru'
          ? 'Подключи партии с Chess.com, Lichess или PGN — проверим первые 12 ходов против живых людей.'
          : lang === 'uk'
            ? 'Підключи партії з Chess.com, Lichess або PGN — перевіримо перші 12 ходів проти реальних гравців.'
            : 'Import games from Chess.com, Lichess, or PGN to verify your opening against real players.';
    }
  })();

  const coachMood: CoachMood =
    trackMastery.totalPercent >= 100
      ? 'happy'
      : activeStage.id === 'real_games' && activeStage.locked
        ? 'thinking'
        : 'neutral';

  const primaryBtnText =
    trackMastery.totalPercent === 0
      ? lang === 'ru'
        ? `Начать · ${stageLabels[activeStage.id]}`
        : lang === 'uk'
          ? `Почати · ${stageLabels[activeStage.id]}`
          : `Start · ${stageLabels[activeStage.id]}`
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
      {/* LEFT: Duolingo Mastery Bar + Full-Scale Live Board (consistent with TrainerPage!) */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-56px),calc(100vw-650px),780px)] lg:max-w-none">
          {/* Segmented Track Mastery Bar above board: 80% Course + 20% Real Games */}
          <div className="mb-2.5 flex h-3.5 w-full gap-1 overflow-hidden rounded-full bg-[#242934] shadow-inner">
            <div className="h-full flex-[80] overflow-hidden rounded-l-full bg-[#242934]">
              <div
                className="h-full rounded-l-full bg-[#81b64c] transition-[width] duration-300"
                style={{ width: `${Math.round((trackMastery.localPercent / 80) * 100)}%` }}
              />
            </div>
            <div className="h-full flex-[20] overflow-hidden rounded-r-full bg-[#242934]">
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

      {/* RIGHT: Consistent Rookery Course Panel (Header + Pickers + Mikhail + 6 Fillable Progress Bars + 1 CTA) */}
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[530px]">
        {/* Consistent Rookery Header Row (matches TrainerPage & ExplorerPage) */}
        <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#81b64c] shadow-[0_3px_0_#537c2d]">
              <GraduationCap className="h-5 w-5 text-white" />
            </span>
            <h1 className="truncate text-xl font-black tracking-tight text-white">{openingTitle}</h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b1f27] text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white"
              title={t.nav.openings}
              aria-label={t.nav.openings}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                navigate(`/explore/${family.id}?variation=${encodeURIComponent(activeVariation.id)}`)
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
              title={t.nav.explorer}
            >
              <GitBranch className="h-4 w-4 text-[#26c2a3]" />
              <span className="hidden sm:inline">{t.nav.explorer}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleFavourite()}
              className={`flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b1f27] transition hover:bg-[#2e3442] ${
                isFav ? 'text-[#f7c631]' : 'text-[#8d99ae] hover:text-white'
              }`}
              aria-label="Favourite"
            >
              <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
            </button>

            <span className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 font-mono text-sm font-black text-[#b0ec74]">
              <Trophy className="h-4 w-4 text-[#f7c631]" />
              <span>{trackMastery.totalPercent}%</span>
            </span>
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

        {/* Coach Mikhail Compact Guidance Strip */}
        <div className="flex items-center gap-3 rounded-xl bg-[#1b1f27] p-2.5">
          <CoachAvatar mood={coachMood} size="sm" />
          <p className="min-w-0 flex-1 text-[13px] font-bold leading-snug text-[#dce4f0]">
            {coachTip}
          </p>
        </div>

        {/* 6 FILLABLE PROGRESS STAGE BARS (Each block visually fills with its own progress!) */}
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-y-auto pr-0.5">
          {trackMastery.stages.map((st, idx) => {
            const isCurrent = idx === trackMastery.activeStageIndex && !st.done;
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
                onClick={() => launchStage(st.id)}
                className={`group relative flex min-h-[52px] flex-1 items-center gap-3 overflow-hidden rounded-xl px-3.5 py-2.5 text-left transition ${
                  isCurrent
                    ? 'bg-[#202d24] ring-2 ring-[#81b64c]/80'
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
                      : isCurrent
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
                    st.done || isCurrent
                      ? 'text-white'
                      : st.locked
                        ? 'text-[#8d99ae]'
                        : 'text-[#dce4f0]'
                  }`}
                >
                  {stageLabels[st.id]}
                </span>

                {/* Informative Progress Readout: Count + Mastery Weight */}
                <div className="relative z-10 flex shrink-0 items-center gap-2">
                  <span
                    className={`font-mono text-xs font-black ${
                      st.done
                        ? 'text-[#b0ec74]'
                        : fillPct > 0
                          ? 'text-white'
                          : isCurrent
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
                  <ChevronRight className="h-4 w-4 text-[#6c788e] transition group-hover:translate-x-0.5 group-hover:text-white" />
                </div>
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
