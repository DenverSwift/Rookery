import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  History,
  Lock,
  Puzzle,
  Star,
  Swords,
} from 'lucide-react';
import { loadFamilyTree } from '../data/openingsLoader';
import { loadPuzzlePack } from '../engine/puzzleEngine';
import { buildOpeningBriefing } from '../data/openingBriefings';
import { computeOpeningMastery } from '../engine/masteryEngine';
import { db, getPuzzleStats, saveBriefingCompletion } from '../db/database';
import { MiniBoard } from '../components/chess/MiniBoard';
import { SideIcon } from '../components/chess/SideIcon';
import { BriefingSession } from '../components/opening/BriefingSession';
import { useT } from '../i18n/useT';
import { formatCountWord } from '../i18n/translations';
import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { useAppStore } from '../store/useAppStore';
import { formatEvalLabel } from '../utils/chessHelpers';
import type {
  AnalyzedGameRecord,
  BriefingProgressRecord,
  CustomPuzzle,
  OpeningFamilyTree,
  PuzzlePackItem,
  SparringResultRecord,
  SrsCard,
} from '../types/chess';

export function OpeningHubPage() {
  const { familyId = 'sicilian-defense' } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const lang = useAppStore((s) => s.lang);
  const setLastFamilyId = useAppStore((s) => s.setLastFamilyId);

  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFav, setIsFav] = useState(false);

  const [briefingRec, setBriefingRec] = useState<BriefingProgressRecord | null>(null);
  const [srsCards, setSrsCards] = useState<SrsCard[]>([]);
  const [sparringResults, setSparringResults] = useState<SparringResultRecord[]>([]);
  const [puzzlePack, setPuzzlePack] = useState<PuzzlePackItem[]>([]);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<Set<string>>(new Set());
  const [savedPuzzles, setSavedPuzzles] = useState<CustomPuzzle[]>([]);
  const [analyzedGames, setAnalyzedGames] = useState<AnalyzedGameRecord[]>([]);

  const [briefingOpen, setBriefingOpen] = useState(false);
  const [showAllVariations, setShowAllVariations] = useState(false);

  const loadHubData = useCallback(
    async (id: string) => {
      setLoading(true);
      setLastFamilyId(id);
      try {
        const [tree, fav, brief, srs, spars, pack, pStats, saved, games] = await Promise.all([
          loadFamilyTree(id).catch(() => null),
          db.favourites.get(id),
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
        setBriefingRec(brief ?? null);
        setSrsCards(srs);
        setSparringResults(spars);
        setPuzzlePack(pack);
        setSolvedPuzzleIds(new Set(pStats.solvedIds));
        setSavedPuzzles(saved);
        setAnalyzedGames(games);
      } finally {
        setLoading(false);
      }
    },
    [setLastFamilyId],
  );

  useEffect(() => {
    setBriefingOpen(false);
    setShowAllVariations(false);
    void loadHubData(familyId);
  }, [familyId, loadHubData]);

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

  const mastery = useMemo(() => {
    if (!family) return null;
    return computeOpeningMastery({
      family,
      briefing: briefingRec,
      srsCards,
      sparringResults,
      puzzlePack,
      solvedPuzzleIds,
      savedPuzzles,
      analyzedGames,
    });
  }, [analyzedGames, briefingRec, family, puzzlePack, savedPuzzles, solvedPuzzleIds, sparringResults, srsCards]);

  const handleCompleteBriefing = async (quizScore: number, quizTotal: number) => {
    if (!family) return;
    const saved = await saveBriefingCompletion({
      familyId: family.id,
      quizScore,
      quizTotal,
    });
    setBriefingRec(saved);
    setBriefingOpen(false);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-7 sm:px-8">
        <div className="h-14 w-72 animate-pulse rounded-xl bg-[#242934]" />
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_336px]">
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-2xl bg-[#242934]" />
            <div className="h-56 animate-pulse rounded-2xl bg-[#202530]" />
          </div>
          <div className="h-96 animate-pulse rounded-2xl bg-[#202530]" />
        </div>
      </div>
    );
  }

  if (!family || !mastery || !briefing) {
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

  if (briefingOpen) {
    return (
      <BriefingSession
        briefing={briefing}
        openingTitle={openingTitle}
        lang={lang}
        onComplete={(score, total) => void handleCompleteBriefing(score, total)}
        onClose={() => setBriefingOpen(false)}
      />
    );
  }

  const { principlesAndLines: p1, sparring: p2, tactics: p3, realGames: p4 } = mastery.pillars;

  const runNextStep = () => {
    const ns = mastery.nextStep;
    if (ns.kind === 'briefing') {
      setBriefingOpen(true);
    } else if (ns.kind === 'learn') {
      navigate(
        `/train?opening=${encodeURIComponent(family.id)}${
          ns.variationId ? `&variation=${encodeURIComponent(ns.variationId)}` : ''
        }`,
      );
    } else if (ns.kind === 'practice') {
      navigate(
        `/train?opening=${encodeURIComponent(family.id)}&mode=practice${
          ns.variationId ? `&variation=${encodeURIComponent(ns.variationId)}` : ''
        }`,
      );
    } else if (ns.kind === 'sparring') {
      navigate(`/train?opening=${encodeURIComponent(family.id)}&mode=sparring`);
    } else if (ns.kind === 'puzzles') {
      navigate(`/puzzles?opening=${encodeURIComponent(family.id)}`);
    } else {
      navigate(`/review?opening=${encodeURIComponent(family.id)}`);
    }
  };

  const nextStepMeta = (() => {
    const ns = mastery.nextStep;
    const targetVar = ns.variationId
      ? mastery.variations.find((v) => v.variationId === ns.variationId)
      : mastery.variations[0];
    const targetVarLabel = targetVar ? localizeVariationName(targetVar.name, lang) : '';

    if (ns.kind === 'briefing') {
      return {
        eyebrow:
          lang === 'ru'
            ? 'Следующий шаг · Старт курса'
            : lang === 'uk'
              ? 'Наступний крок · Старт курсу'
              : 'Next Step · Start Here',
        title:
          lang === 'ru'
            ? 'Пройди 60-секундный брифинг'
            : lang === 'uk'
              ? 'Пройди 60-секундний брифінг'
              : 'Take the 60-second Briefing',
        desc:
          lang === 'ru'
            ? 'Пешечный скелет, главный план, типовой ход на доске и мини-проверка (+5% к мастерству).'
            : lang === 'uk'
              ? 'Пішаковий скелет, головний план, типовий хід на дошці та міні-перевірка (+5% до майстерності).'
              : 'Pawn skeleton, middlegame plan, one move on the board, and a quick principle check (+5% mastery).',
        cta:
          lang === 'ru' ? 'Начать брифинг' : lang === 'uk' ? 'Почати брифінг' : 'Start Briefing',
      };
    }
    if (ns.kind === 'learn') {
      return {
        eyebrow:
          lang === 'ru'
            ? 'Следующий шаг · Теория линий'
            : lang === 'uk'
              ? 'Наступний крок · Теорія ліній'
              : 'Next Step · Core Lines',
        title:
          lang === 'ru'
            ? `Выучи ветку «${targetVarLabel}»`
            : lang === 'uk'
              ? `Вивчи гілку «${targetVarLabel}»`
              : `Learn "${targetVarLabel}"`,
        desc:
          lang === 'ru'
            ? 'Пошаговая тренировка с подсказками идей и закреплением карточек SRS.'
            : lang === 'uk'
              ? 'Покрокове тренування з підказками ідей та закріпленням карток SRS.'
              : 'Guided step-by-step rehearsal with idea clues and spaced repetition.',
        cta:
          lang === 'ru' ? 'Начать тренировку' : lang === 'uk' ? 'Почати тренування' : 'Start Training',
      };
    }
    if (ns.kind === 'puzzles') {
      return {
        eyebrow:
          lang === 'ru'
            ? 'Следующий шаг · Тактика'
            : lang === 'uk'
              ? 'Наступний крок · Тактика'
              : 'Next Step · Tactics',
        title:
          lang === 'ru'
            ? 'Реши типовые задачи дебюта'
            : lang === 'uk'
              ? 'Розв’яжи типові задачі дебюту'
              : 'Solve Opening Tactics',
        desc:
          lang === 'ru'
            ? `Осталось закрыть ${Math.max(1, Math.min(5, p3.packTotal) - p3.packSolved)} задач из реальных партий в этом дебюте.`
            : lang === 'uk'
              ? `Залишилось закрити ${Math.max(1, Math.min(5, p3.packTotal) - p3.packSolved)} задач із реальних партій у цьому дебюті.`
              : `${Math.max(1, Math.min(5, p3.packTotal) - p3.packSolved)} opening-tagged tactical puzzles left to unlock full tactics credit.`,
        cta:
          lang === 'ru' ? 'Решать задачи' : lang === 'uk' ? 'Розв’язати задачі' : 'Solve Puzzles',
      };
    }
    if (ns.kind === 'sparring') {
      return {
        eyebrow:
          lang === 'ru'
            ? 'Следующий шаг · Спарринг'
            : lang === 'uk'
              ? 'Наступний крок · Спаринг'
              : 'Next Step · Off-Book Sparring',
        title:
          lang === 'ru'
            ? 'Проверь себя против отклонений'
            : lang === 'uk'
              ? 'Перевір себе проти відхилень'
              : 'Test Against Unexpected Moves',
        desc:
          lang === 'ru'
            ? 'Живой соперник уходит с теории и иногда ошибается — удержи точность 85%+.'
            : lang === 'uk'
              ? 'Живий суперник сходить із теорії й інколи помиляється — втримай точність 85%+.'
              : 'Live opponent deviates off-book and slips occasionally — punish mistakes at 85%+ accuracy.',
        cta:
          lang === 'ru' ? 'Запустить спарринг' : lang === 'uk' ? 'Запустити спаринг' : 'Start Sparring',
      };
    }
    if (ns.kind === 'review') {
      return {
        eyebrow:
          lang === 'ru'
            ? 'Финальный этап · Боевые 35%'
            : lang === 'uk'
              ? 'Фінальний етап · Бойові 35%'
              : 'Final Stage · 35% Battle Proof',
        title:
          lang === 'ru'
            ? 'Подтверди дебют в реальных партиях'
            : lang === 'uk'
              ? 'Підтверди дебют у реальних партіях'
              : 'Verify Against Real Human Opponents',
        desc:
          lang === 'ru'
            ? 'Подключи Chess.com / Lichess или загрузи PGN — проверим первые 12 ходов и найдём реальные утечки.'
            : lang === 'uk'
              ? 'Підключи Chess.com / Lichess або завантаж PGN — перевіримо перші 12 ходів і знайдемо реальні помилки.'
              : 'Import Chess.com / Lichess / PGN — Stockfish checks moves 1–12 and turns real blunders into personal drills.',
        cta:
          lang === 'ru' ? 'Импортировать партии' : lang === 'uk' ? 'Імпортувати партії' : 'Import Real Games',
      };
    }
    return {
      eyebrow:
        lang === 'ru'
          ? 'Поддержка формы · SRS'
          : lang === 'uk'
            ? 'Підтримка форми · SRS'
            : 'Maintenance · SRS Recall',
      title:
        lang === 'ru'
          ? 'Закрепи линии повторением'
          : lang === 'uk'
            ? 'Закріпи лінії повторенням'
            : 'Keep Lines Sharp with SRS',
      desc:
        lang === 'ru'
          ? 'Быстрое повторение ключевых развилок без подсказок.'
          : lang === 'uk'
            ? 'Швидке повторення ключових розвилок без підказок.'
            : 'Quick active-recall review of your core branches.',
      cta: lang === 'ru' ? 'Повторить сейчас' : lang === 'uk' ? 'Повторити зараз' : 'Practice Now',
    };
  })();

  const pillarRows = [
    {
      id: 'principles',
      title:
        lang === 'ru'
          ? 'Принципы и вариации'
          : lang === 'uk'
            ? 'Принципи та варіації'
            : 'Principles & Variations',
      meta: p1.briefingDone
        ? lang === 'ru'
          ? `Брифинг пройден · Ветки ${p1.coveredVariations}/${p1.trackedVariations} · SRS ${p1.masteredCards}/${p1.totalCards}`
          : lang === 'uk'
            ? `Брифінг пройдено · Гілки ${p1.coveredVariations}/${p1.trackedVariations} · SRS ${p1.masteredCards}/${p1.totalCards}`
            : `Briefing done · Branches ${p1.coveredVariations}/${p1.trackedVariations} · SRS ${p1.masteredCards}/${p1.totalCards}`
        : lang === 'ru'
          ? `60-сек брифинг · Ветки ${p1.coveredVariations}/${p1.trackedVariations}`
          : lang === 'uk'
            ? `60-сек брифінг · Гілки ${p1.coveredVariations}/${p1.trackedVariations}`
            : `60s briefing · Branches ${p1.coveredVariations}/${p1.trackedVariations}`,
      points: p1.points,
      maxPoints: p1.maxPoints,
      percent: p1.percent,
      barColor: 'bg-[#26c2a3]',
      icon: p1.briefingDone ? CheckCircle2 : BookOpen,
      iconColor: p1.briefingDone ? 'text-[#81b64c]' : 'text-[#98a4b8]',
      isActive: mastery.nextStep.kind === 'briefing' || mastery.nextStep.kind === 'learn',
      onClick: () =>
        p1.briefingDone
          ? navigate(`/train?opening=${encodeURIComponent(family.id)}`)
          : setBriefingOpen(true),
    },
    {
      id: 'tactics',
      title: lang === 'ru' ? 'Тактика дебюта' : lang === 'uk' ? 'Тактика дебюту' : 'Opening Tactics',
      meta:
        p3.packTotal > 0
          ? lang === 'ru'
            ? `Решено ${p3.packSolved} из ${Math.min(5, p3.packTotal)} (всего ${p3.packTotal} задач)`
            : lang === 'uk'
              ? `Розв’язано ${p3.packSolved} з ${Math.min(5, p3.packTotal)} (усього ${p3.packTotal} задач)`
              : `Solved ${p3.packSolved} of ${Math.min(5, p3.packTotal)} (${p3.packTotal} available)`
          : lang === 'ru'
            ? `Личных задач решено: ${p3.myCleared}`
            : lang === 'uk'
              ? `Особистих задач розв’язано: ${p3.myCleared}`
              : `Saved puzzles cleared: ${p3.myCleared}`,
      points: p3.points,
      maxPoints: p3.maxPoints,
      percent: p3.percent,
      barColor: 'bg-[#4aa3ff]',
      icon: Puzzle,
      iconColor: p3.points > 0 ? 'text-[#4aa3ff]' : 'text-[#98a4b8]',
      isActive: mastery.nextStep.kind === 'puzzles',
      onClick: () => navigate(`/puzzles?opening=${encodeURIComponent(family.id)}`),
    },
    {
      id: 'sparring',
      title:
        lang === 'ru'
          ? 'Непредвиденные ходы (Спарринг)'
          : lang === 'uk'
            ? 'Несподівані ходи (Спаринг)'
            : 'Off-Book Resilience (Sparring)',
      meta:
        p2.sessionsCount > 0
          ? lang === 'ru'
            ? `Спаррингов: ${p2.sessionsCount}/2 · Точность ${p2.avgAccuracy}%`
            : lang === 'uk'
              ? `Спарингів: ${p2.sessionsCount}/2 · Точність ${p2.avgAccuracy}%`
              : `Runs: ${p2.sessionsCount}/2 · Accuracy ${p2.avgAccuracy}%`
          : lang === 'ru'
            ? 'Сыграй 2 спарринга против клубных отклонений'
            : lang === 'uk'
              ? 'Зіграй 2 спаринги проти клубних відхилень'
              : 'Complete 2 sparring runs vs off-book moves',
      points: p2.points,
      maxPoints: p2.maxPoints,
      percent: p2.percent,
      barColor: 'bg-[#ffa459]',
      icon: Swords,
      iconColor: p2.points > 0 ? 'text-[#ffa459]' : 'text-[#98a4b8]',
      isActive: mastery.nextStep.kind === 'sparring',
      onClick: () => navigate(`/train?opening=${encodeURIComponent(family.id)}&mode=sparring`),
    },
    {
      id: 'realGames',
      title:
        lang === 'ru'
          ? 'Боевой опыт против людей'
          : lang === 'uk'
            ? 'Бойовий досвід проти людей'
            : 'Real Human Battle Proof',
      meta: p4.locked
        ? lang === 'ru'
          ? 'Подключи Chess.com / Lichess или PGN — потолок без партий 65%'
          : lang === 'uk'
            ? 'Підключи Chess.com / Lichess або PGN — максимум без партій 65%'
            : 'Connect Chess.com / Lichess / PGN — capped at 65% without games'
        : lang === 'ru'
          ? `${p4.gamesCount}/${p4.targetGames} парт. (${p4.wins}W–${p4.draws}D–${p4.losses}L) · Точность ${p4.avgOpeningAccuracy}% · Выход ${formatEvalLabel(p4.avgOpeningEvalCp, null)}`
          : lang === 'uk'
            ? `${p4.gamesCount}/${p4.targetGames} парт. (${p4.wins}W–${p4.draws}D–${p4.losses}L) · Точність ${p4.avgOpeningAccuracy}% · Вихід ${formatEvalLabel(p4.avgOpeningEvalCp, null)}`
            : `${p4.gamesCount}/${p4.targetGames} games (${p4.wins}W–${p4.draws}D–${p4.losses}L) · Acc ${p4.avgOpeningAccuracy}% · Exit ${formatEvalLabel(p4.avgOpeningEvalCp, null)}`,
      points: p4.points,
      maxPoints: p4.maxPoints,
      percent: p4.percent,
      barColor: 'bg-[#81b64c]',
      icon: p4.locked ? Lock : History,
      iconColor: p4.locked ? 'text-[#6c788e]' : 'text-[#81b64c]',
      isActive: mastery.nextStep.kind === 'review',
      onClick: () => navigate(`/review?opening=${encodeURIComponent(family.id)}`),
    },
  ];

  const visibleVariations = showAllVariations ? mastery.variations : mastery.variations.slice(0, 6);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-5 sm:px-8 sm:py-7">
      {/* LEVEL 3: Quiet Canvas-Level Header (ZERO card wrapper, ZERO boxed pill soup!) */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#8d99ae] transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.nav.openings}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFavourite()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
              isFav ? 'text-[#f7c631]' : 'text-[#8d99ae] hover:bg-[#242934] hover:text-white'
            }`}
          >
            <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
            <span>
              {isFav
                ? lang === 'ru'
                  ? 'В избранном'
                  : lang === 'uk'
                    ? 'В обраному'
                    : 'Favourited'
                : lang === 'ru'
                  ? 'В избранное'
                  : lang === 'uk'
                    ? 'В обране'
                    : 'Favourite'}
            </span>
          </button>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">{openingTitle}</h1>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-bold text-[#8d99ae]">
            <span className="inline-flex items-center gap-1.5 text-[#cbd5e1]">
              <SideIcon side={family.side} size="sm" />
              <span>{family.side === 'white' ? t.library.white : t.library.black}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#cbd5e1]">{family.rootPgn}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{family.ecoRange}</span>
            <span aria-hidden="true">·</span>
            <span>{formatCountWord(lang, family.variations.length, 'variations')}</span>
          </div>

          <p className="max-w-2xl text-[15px] font-semibold text-[#98a4b8]">{briefing.tagline}</p>
        </div>
      </header>

      {/* ASYMMETRIC 2-COLUMN STAGE (65% Guided Action & Lists | 35% Sticky Board & Mastery Anchor) */}
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_336px]">
        {/* MAIN COLUMN */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* LEVEL 1: SINGLE DOMINANT FOCAL CARD (The ONLY primary green CTA on the screen!) */}
          <section className="rounded-2xl bg-[#242934] p-6 shadow-[0_12px_32px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#98d15e]">
              {nextStepMeta.eyebrow}
            </p>
            <h2 className="mt-1.5 text-2xl font-black tracking-tight text-white">
              {nextStepMeta.title}
            </h2>
            <p className="mt-2 max-w-xl text-sm font-bold leading-relaxed text-[#aeb9cc]">
              {nextStepMeta.desc}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={runNextStep}
                className="btn-tactile btn-green inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-[15px] font-black"
              >
                <span>{nextStepMeta.cta}</span>
                <ArrowRight className="h-4.5 w-4.5" strokeWidth={2.8} />
              </button>

              {mastery.nextStep.kind !== 'briefing' && (
                <button
                  type="button"
                  onClick={() => setBriefingOpen(true)}
                  className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#98a4b8] transition hover:text-white"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>
                    {lang === 'ru'
                      ? 'Повторить брифинг'
                      : lang === 'uk'
                        ? 'Повторити брифінг'
                        : 'Replay 60s briefing'}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* LEVEL 2: COMPACT 4-ROW MASTERY BREAKDOWN (Single quiet surface, whole rows clickable!) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black uppercase tracking-[0.12em] text-[#7c879b]">
                {lang === 'ru'
                  ? 'Из чего складывается 100%'
                  : lang === 'uk'
                    ? 'З чого складається 100%'
                    : 'Mastery Breakdown'}
              </h3>
              <span className="font-mono text-xs font-extrabold text-[#7c879b]">
                {mastery.totalPercent} / 100%
              </span>
            </div>

            <div className="divide-y divide-white/6 overflow-hidden rounded-2xl bg-[#202530]">
              {pillarRows.map((row) => {
                const Icon = row.icon;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={row.onClick}
                    className={`group flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-[#272d3b] ${
                      row.isActive ? 'bg-[#242a37]' : ''
                    }`}
                  >
                    <Icon className={`h-4.5 w-4.5 shrink-0 ${row.iconColor}`} strokeWidth={2.3} />

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-extrabold text-white">{row.title}</div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-[#8d99ae]">{row.meta}</div>
                    </div>

                    <div className="hidden w-20 shrink-0 sm:block">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#151820]">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${row.barColor}`}
                          style={{ width: `${row.percent}%` }}
                        />
                      </div>
                    </div>

                    <span className="w-12 shrink-0 text-right font-mono text-xs font-black text-[#cbd5e1]">
                      {row.points}/{row.maxPoints}%
                    </span>

                    <ChevronRight className="h-4 w-4 shrink-0 text-[#6c788e] transition group-hover:translate-x-0.5 group-hover:text-white" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* LEVEL 2: VARIATIONS COURSE LIST (Clean flat rows, visible above the fold!) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black uppercase tracking-[0.12em] text-[#7c879b]">
                {lang === 'ru'
                  ? `Главные вариации (${mastery.variations.length})`
                  : lang === 'uk'
                    ? `Головні варіації (${mastery.variations.length})`
                    : `Key Variations (${mastery.variations.length})`}
              </h3>
              {mastery.variations.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllVariations((prev) => !prev)}
                  className="text-xs font-extrabold text-[#98a4b8] transition hover:text-white"
                >
                  {showAllVariations
                    ? lang === 'ru'
                      ? 'Свернуть'
                      : lang === 'uk'
                        ? 'Згорнути'
                        : 'Show less'
                    : lang === 'ru'
                      ? `Показать все (${mastery.variations.length})`
                      : lang === 'uk'
                        ? `Показати всі (${mastery.variations.length})`
                        : `Show all (${mastery.variations.length})`}
                </button>
              )}
            </div>

            <div className="divide-y divide-white/6 overflow-hidden rounded-2xl bg-[#202530]">
              {visibleVariations.map((v, idx) => (
                <div
                  key={v.variationId}
                  className="group flex items-center gap-3 px-4 py-3 transition hover:bg-[#272d3b]"
                >
                  <span className="w-5 shrink-0 font-mono text-xs font-bold text-[#6c788e]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/train?opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
                          v.variationId,
                        )}`,
                      )
                    }
                    className="flex min-w-0 flex-1 items-baseline gap-2 text-left"
                  >
                    <span className="truncate text-sm font-extrabold text-white group-hover:text-[#b0ec74]">
                      {localizeVariationName(v.name, lang)}
                    </span>
                    {v.trigger && (
                      <span className="shrink-0 font-mono text-xs font-semibold text-[#7c879b]">
                        {v.trigger}
                      </span>
                    )}
                  </button>

                  <div className="hidden items-center gap-2 sm:flex">
                    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#151820]">
                      <div
                        className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
                        style={{ width: `${v.percent}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-[11px] font-bold text-[#8d99ae]">
                      {v.percent}%
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/explore/${family.id}?variation=${encodeURIComponent(v.variationId)}`)
                    }
                    className="rounded-lg p-1.5 text-[#7c879b] transition hover:bg-[#323949] hover:text-white"
                    title={t.nav.explorer}
                    aria-label={t.nav.explorer}
                  >
                    <GitBranch className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT STICKY RAIL: Large Chessboard Anchor + Clean Mastery Readout (ZERO competing CTAs) */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-6">
          {/* Interactive-looking Board Preview -> clicks straight into Opening Graph Tree */}
          <button
            type="button"
            onClick={() => navigate(`/explore/${family.id}`)}
            className="group flex flex-col items-center rounded-2xl bg-[#202530] p-4 text-left transition hover:bg-[#252b38]"
          >
            <MiniBoard fen={family.rootFen} orientation={family.side} fluid className="max-w-[304px]" />
            <div className="mt-3 flex w-full items-center justify-between text-xs font-extrabold">
              <span className="font-mono text-[#cbd5e1]">{family.rootPgn}</span>
              <span className="inline-flex items-center gap-1 text-[#98a4b8] transition group-hover:text-white">
                <GitBranch className="h-3.5 w-3.5" />
                <span>
                  {lang === 'ru' ? 'Открыть дерево' : lang === 'uk' ? 'Відкрити дерево' : 'Open Tree'}
                </span>
              </span>
            </div>
          </button>

          {/* Compact Mastery Gauge (Typographic clarity, NO duplicate CTA button) */}
          <div className="rounded-2xl bg-[#202530] p-5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-black uppercase tracking-[0.12em] text-[#7c879b]">
                {lang === 'ru' ? 'Мастерство' : lang === 'uk' ? 'Майстерність' : 'Mastery'}
              </span>
              <span className="font-mono text-3xl font-black text-white">{mastery.totalPercent}%</span>
            </div>

            <div className="mt-3 flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-[#151820]">
              <div className="relative h-full flex-[65] overflow-hidden rounded-l-full bg-[#2a303e]">
                <div
                  className="h-full rounded-l-full bg-[#81b64c] transition-[width] duration-300"
                  style={{ width: `${Math.round((mastery.localPercent / 65) * 100)}%` }}
                />
              </div>
              <div className="relative h-full flex-[35] overflow-hidden rounded-r-full bg-[#2a303e]">
                <div
                  className="h-full rounded-r-full bg-[#4aa3ff] transition-[width] duration-300"
                  style={{ width: `${p4.percent}%` }}
                />
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-xs font-bold text-[#8d99ae]">
              <span>
                {lang === 'ru' ? 'Подготовка' : lang === 'uk' ? 'Підготовка' : 'Prep'} {mastery.localPercent}/65%
              </span>
              <span className={p4.locked ? 'text-[#6c788e]' : 'text-[#8dc7ff]'}>
                {lang === 'ru' ? 'Партии' : lang === 'uk' ? 'Партії' : 'Games'} {p4.points}/35%
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
