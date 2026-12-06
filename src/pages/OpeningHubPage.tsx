import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  GitBranch,
  History,
  Lock,
  Puzzle,
  Sparkles,
  Star,
  Swords,
  Trophy,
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

  const loadHubData = useCallback(async (id: string) => {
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
  }, [setLastFamilyId]);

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
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-6 sm:px-7">
        <div className="h-52 animate-pulse rounded-2xl bg-[#242934]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-36 animate-pulse rounded-2xl bg-[#242934]" />
          <div className="h-36 animate-pulse rounded-2xl bg-[#242934]" />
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

  const nextStepLabel = (() => {
    const ns = mastery.nextStep.kind;
    if (ns === 'briefing') {
      return lang === 'ru'
        ? 'Начать 60-сек брифинг'
        : lang === 'uk'
          ? 'Почати 60-сек брифінг'
          : 'Start 60s Briefing';
    }
    if (ns === 'learn') {
      return lang === 'ru'
        ? 'Учить главную вариацию'
        : lang === 'uk'
          ? 'Вчити головну варіацію'
          : 'Learn Main Variation';
    }
    if (ns === 'puzzles') {
      return lang === 'ru'
        ? 'Решать тактику дебюта'
        : lang === 'uk'
          ? 'Розв’язати тактику дебюту'
          : 'Solve Opening Tactics';
    }
    if (ns === 'sparring') {
      return lang === 'ru'
        ? 'Проверить в спарринге'
        : lang === 'uk'
          ? 'Перевірити у спарингу'
          : 'Test in Live Sparring';
    }
    if (ns === 'review') {
      return lang === 'ru'
        ? 'Подтвердить в реальных партиях'
        : lang === 'uk'
          ? 'Підтвердити у реальних партіях'
          : 'Verify in Real Games';
    }
    return lang === 'ru'
      ? 'Закрепить повторением'
      : lang === 'uk'
        ? 'Закріпити повторенням'
        : 'Practice SRS Recall';
  })();

  const { principlesAndLines: p1, sparring: p2, tactics: p3, realGames: p4 } = mastery.pillars;
  const visibleVariations = showAllVariations ? mastery.variations : mastery.variations.slice(0, 8);

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-5 sm:px-7 sm:py-6">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#242934] px-3.5 py-2 text-sm font-black text-[#cbd5e1] transition hover:bg-[#2e3442] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.nav.openings}</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleFavourite()}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-black transition ${
            isFav ? 'bg-[#352f1e] text-[#f7c631]' : 'bg-[#242934] text-[#98a4b8] hover:text-white'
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

      {/* HERO: Opening Identity + Overall Mastery Scale + Recommended Next Step */}
      <section className="rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.32)] sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4 sm:gap-5">
            <div className="shrink-0">
              <MiniBoard fen={family.rootFen} orientation={family.side} size={126} />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b1f27] px-2.5 py-1 text-xs font-black text-[#dce4f0]">
                  <SideIcon side={family.side} size="sm" />
                  <span>{family.side === 'white' ? t.library.white : t.library.black}</span>
                </span>
                <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 font-mono text-xs font-extrabold text-[#cbd5e1]">
                  {family.rootPgn}
                </span>
                <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 font-mono text-xs font-extrabold text-[#98a4b8]">
                  {family.ecoRange}
                </span>
                <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 text-xs font-extrabold text-[#98a4b8]">
                  {formatCountWord(lang, family.variations.length, 'variations')}
                </span>
              </div>

              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                {openingTitle}
              </h1>

              <p className="max-w-xl text-sm font-bold leading-snug text-[#aeb9cc]">{briefing.tagline}</p>
            </div>
          </div>

          {/* Right: Mastery Meter + Primary Recommended CTA */}
          <div className="flex flex-col gap-3 rounded-2xl bg-[#1b1f27] p-4 lg:ml-auto lg:w-[340px] lg:shrink-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#98a4b8]">
                <Trophy className="h-4 w-4 text-[#f7c631]" />
                <span>
                  {lang === 'ru'
                    ? 'Мастерство дебюта'
                    : lang === 'uk'
                      ? 'Майстерність дебюту'
                      : 'Opening Mastery'}
                </span>
              </span>
              <span className="font-mono text-2xl font-black text-white">{mastery.totalPercent}%</span>
            </div>

            {/* Segmented Bar: 65% local skills + 35% real-game verification */}
            <div className="flex h-3 w-full gap-1 overflow-hidden rounded-full bg-[#13161c] p-0.5">
              <div className="relative h-full flex-[65] overflow-hidden rounded-l-full bg-[#242934]">
                <div
                  className="h-full rounded-l-full bg-[#81b64c] transition-[width] duration-300"
                  style={{ width: `${Math.round((mastery.localPercent / 65) * 100)}%` }}
                />
              </div>
              <div className="relative h-full flex-[35] overflow-hidden rounded-r-full bg-[#242934]">
                <div
                  className="h-full rounded-r-full bg-[#4aa3ff] transition-[width] duration-300"
                  style={{ width: `${p4.percent}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#8d99ae]">
              <span>
                {lang === 'ru' ? 'Подготовка' : lang === 'uk' ? 'Підготовка' : 'Prep'}: {mastery.localPercent}/65%
              </span>
              <span className={p4.locked ? 'text-[#7c879b]' : 'text-[#8dc7ff]'}>
                {lang === 'ru' ? 'Реальные партии' : lang === 'uk' ? 'Реальні партії' : 'Real games'}:{' '}
                {p4.points}/35%
              </span>
            </div>

            <button
              type="button"
              onClick={runNextStep}
              className="btn-tactile btn-green mt-1 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
            >
              <span>{nextStepLabel}</span>
              <ArrowRight className="h-4.5 w-4.5" strokeWidth={2.8} />
            </button>
          </div>
        </div>

        {/* Quick Mode Bar */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => setBriefingOpen(true)}
            className="btn-tactile btn-slate flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black sm:text-sm"
          >
            {p1.briefingDone ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#81b64c]" />
            ) : (
              <BookOpen className="h-4 w-4 shrink-0 text-[#26c2a3]" />
            )}
            <span className="truncate">
              {lang === 'ru' ? 'Брифинг 60с' : lang === 'uk' ? 'Брифінг 60с' : '60s Briefing'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/explore/${family.id}`)}
            className="btn-tactile btn-slate flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black sm:text-sm"
          >
            <GitBranch className="h-4 w-4 shrink-0 text-[#cbd5e1]" />
            <span className="truncate">{t.nav.explorer}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/train?opening=${encodeURIComponent(family.id)}`)}
            className="btn-tactile btn-slate flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black sm:text-sm"
          >
            <Flame className="h-4 w-4 shrink-0 text-[#ffa459]" />
            <span className="truncate">{t.nav.trainer}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/train?opening=${encodeURIComponent(family.id)}&mode=sparring`)}
            className="btn-tactile btn-slate flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black sm:text-sm"
          >
            <Swords className="h-4 w-4 shrink-0 text-[#26c2a3]" />
            <span className="truncate">{t.trainer.sparring}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/puzzles?opening=${encodeURIComponent(family.id)}`)}
            className="btn-tactile btn-slate col-span-2 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black sm:col-span-1 sm:text-sm"
          >
            <Puzzle className="h-4 w-4 shrink-0 text-[#4aa3ff]" />
            <span className="truncate">
              {t.nav.puzzles}
              {p3.packTotal > 0 ? ` (${p3.packTotal})` : ''}
            </span>
          </button>
        </div>
      </section>

      {/* 4-PILLAR MASTERY BREAKDOWN */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Pillar 1: Principles & Variations (25%) */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1d3330] text-[#26c2a3]">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-white">
                  {lang === 'ru'
                    ? '1. Принципы и вариации'
                    : lang === 'uk'
                      ? '1. Принципи та варіації'
                      : '1. Principles & Variations'}
                </h2>
                <p className="text-xs font-bold text-[#98a4b8]">
                  {lang === 'ru'
                    ? `Брифинг: ${p1.briefingDone ? 'пройден' : 'не пройден'} · Карточки SRS: ${p1.masteredCards}/${p1.totalCards}`
                    : lang === 'uk'
                      ? `Брифінг: ${p1.briefingDone ? 'пройдено' : 'не пройдено'} · Картки SRS: ${p1.masteredCards}/${p1.totalCards}`
                      : `Briefing: ${p1.briefingDone ? 'done' : 'pending'} · SRS mastered: ${p1.masteredCards}/${p1.totalCards}`}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-white">
              {p1.points}/{p1.maxPoints}%
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#181b22]">
            <div
              className="h-full rounded-full bg-[#26c2a3] transition-[width] duration-300"
              style={{ width: `${p1.percent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-extrabold text-[#98a4b8]">
            <span>
              {lang === 'ru'
                ? `Ключевые ветки: ${p1.coveredVariations}/${p1.trackedVariations}`
                : lang === 'uk'
                  ? `Ключові гілки: ${p1.coveredVariations}/${p1.trackedVariations}`
                  : `Core branches: ${p1.coveredVariations}/${p1.trackedVariations}`}
            </span>
            <button
              type="button"
              onClick={() =>
                p1.briefingDone
                  ? navigate(`/train?opening=${encodeURIComponent(family.id)}`)
                  : setBriefingOpen(true)
              }
              className="rounded-lg bg-[#2e3442] px-3 py-1.5 font-black text-white transition hover:bg-[#3a4254]"
            >
              {p1.briefingDone
                ? lang === 'ru'
                  ? 'Учить ветки →'
                  : lang === 'uk'
                    ? 'Вчити гілки →'
                    : 'Drill lines →'
                : lang === 'ru'
                  ? 'Пройти брифинг →'
                  : lang === 'uk'
                    ? 'Пройти брифінг →'
                    : 'Take briefing →'}
            </button>
          </div>
        </div>

        {/* Pillar 2: Unexpected Moves / Sparring (20%) */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2e261f] text-[#ffa459]">
                <Swords className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-white">
                  {lang === 'ru'
                    ? '2. Непредвиденные ходы'
                    : lang === 'uk'
                      ? '2. Несподівані ходи'
                      : '2. Off-Book Resilience'}
                </h2>
                <p className="text-xs font-bold text-[#98a4b8]">
                  {p2.sessionsCount > 0
                    ? lang === 'ru'
                      ? `Спаррингов: ${p2.sessionsCount} · Точность: ${p2.avgAccuracy}% · Наказано зевков: ${p2.punishedBlunders}`
                      : lang === 'uk'
                        ? `Спарингів: ${p2.sessionsCount} · Точність: ${p2.avgAccuracy}% · Покарано зівків: ${p2.punishedBlunders}`
                        : `Sparrings: ${p2.sessionsCount} · Accuracy: ${p2.avgAccuracy}% · Slips punished: ${p2.punishedBlunders}`
                    : lang === 'ru'
                      ? 'Сыграй 2 спарринга против клубных отклонений и ловушек'
                      : lang === 'uk'
                        ? 'Зіграй 2 спаринги проти клубних відхилень і пасток'
                        : 'Play 2 sparring sessions vs club deviations & traps'}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-white">
              {p2.points}/{p2.maxPoints}%
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#181b22]">
            <div
              className="h-full rounded-full bg-[#ffa459] transition-[width] duration-300"
              style={{ width: `${p2.percent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-extrabold text-[#98a4b8]">
            <span>
              {lang === 'ru'
                ? 'Цель: ≥ 2 спарринга с точностью 85%+'
                : lang === 'uk'
                  ? 'Ціль: ≥ 2 спаринги з точністю 85%+'
                  : 'Goal: ≥ 2 sparring runs at 85%+ accuracy'}
            </span>
            <button
              type="button"
              onClick={() => navigate(`/train?opening=${encodeURIComponent(family.id)}&mode=sparring`)}
              className="rounded-lg bg-[#2e3442] px-3 py-1.5 font-black text-white transition hover:bg-[#3a4254]"
            >
              {lang === 'ru' ? 'В спарринг →' : lang === 'uk' ? 'У спаринг →' : 'Play sparring →'}
            </button>
          </div>
        </div>

        {/* Pillar 3: Opening Tactics (20%) */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1d2b3c] text-[#4aa3ff]">
                <Puzzle className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-white">
                  {lang === 'ru'
                    ? '3. Тактика дебюта'
                    : lang === 'uk'
                      ? '3. Тактика дебюту'
                      : '3. Opening Tactics'}
                </h2>
                <p className="text-xs font-bold text-[#98a4b8]">
                  {p3.packTotal > 0
                    ? lang === 'ru'
                      ? `Задачи по дебюту: ${p3.packSolved}/${Math.min(5, p3.packTotal)} (всего ${p3.packTotal}) · Личные: ${p3.myCleared}/${p3.myCleared + p3.myPending}`
                      : lang === 'uk'
                        ? `Задачі дебюту: ${p3.packSolved}/${Math.min(5, p3.packTotal)} (усього ${p3.packTotal}) · Особисті: ${p3.myCleared}/${p3.myCleared + p3.myPending}`
                        : `Opening puzzles: ${p3.packSolved}/${Math.min(5, p3.packTotal)} (${p3.packTotal} total) · Saved: ${p3.myCleared}/${p3.myCleared + p3.myPending}`
                    : lang === 'ru'
                      ? `Сохраняй ошибки из Дерева или Тренировки в «Мои» (${p3.myCleared} решено)`
                      : lang === 'uk'
                        ? `Зберігай помилки з Дерева або Тренування у «Мої» (${p3.myCleared} розв’язано)`
                        : `Save positions from Tree or Trainer into My Puzzles (${p3.myCleared} cleared)`}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-white">
              {p3.points}/{p3.maxPoints}%
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#181b22]">
            <div
              className="h-full rounded-full bg-[#4aa3ff] transition-[width] duration-300"
              style={{ width: `${p3.percent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-extrabold text-[#98a4b8]">
            <span>
              {p3.myPending > 0
                ? lang === 'ru'
                  ? `Незакрытых личных ошибок: ${p3.myPending}`
                  : lang === 'uk'
                    ? `Незакритих особистих помилок: ${p3.myPending}`
                    : `Pending saved mistakes: ${p3.myPending}`
                : lang === 'ru'
                  ? 'Типовые удары и ловушки этого дебюта'
                  : lang === 'uk'
                    ? 'Типові удари й пастки цього дебюту'
                    : 'Typical tactical motifs for this opening'}
            </span>
            <button
              type="button"
              onClick={() => navigate(`/puzzles?opening=${encodeURIComponent(family.id)}`)}
              className="rounded-lg bg-[#2e3442] px-3 py-1.5 font-black text-white transition hover:bg-[#3a4254]"
            >
              {lang === 'ru' ? 'Решать задачи →' : lang === 'uk' ? 'До задач →' : 'Open puzzles →'}
            </button>
          </div>
        </div>

        {/* Pillar 4: Real Human Battle Experience (35%) */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  p4.locked ? 'bg-[#1b1f27] text-[#8d99ae]' : 'bg-[#223225] text-[#81b64c]'
                }`}
              >
                {p4.locked ? <Lock className="h-5 w-5" /> : <History className="h-5 w-5" />}
              </span>
              <div>
                <h2 className="text-base font-black text-white">
                  {lang === 'ru'
                    ? '4. Боевой опыт против людей'
                    : lang === 'uk'
                      ? '4. Бойовий досвід проти людей'
                      : '4. Real Human Battle Proof'}
                </h2>
                <p className="text-xs font-bold text-[#98a4b8]">
                  {p4.locked
                    ? lang === 'ru'
                      ? 'Подключи Chess.com / Lichess или загрузи PGN — проверим первые 12 ходов'
                      : lang === 'uk'
                        ? 'Підключи Chess.com / Lichess або завантаж PGN — перевіримо перші 12 ходів'
                        : 'Import Chess.com / Lichess / PGN to verify your first 12 moves'
                    : lang === 'ru'
                      ? `Партий: ${p4.gamesCount}/${p4.targetGames} (${p4.wins}W–${p4.draws}D–${p4.losses}L) · Точность: ${p4.avgOpeningAccuracy}% · Выход: ${formatEvalLabel(p4.avgOpeningEvalCp, null)}`
                      : lang === 'uk'
                        ? `Партій: ${p4.gamesCount}/${p4.targetGames} (${p4.wins}W–${p4.draws}D–${p4.losses}L) · Точність: ${p4.avgOpeningAccuracy}% · Вихід: ${formatEvalLabel(p4.avgOpeningEvalCp, null)}`
                        : `Games: ${p4.gamesCount}/${p4.targetGames} (${p4.wins}W–${p4.draws}D–${p4.losses}L) · Acc: ${p4.avgOpeningAccuracy}% · Exit: ${formatEvalLabel(p4.avgOpeningEvalCp, null)}`}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-white">
              {p4.points}/{p4.maxPoints}%
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#181b22]">
            <div
              className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
              style={{ width: `${p4.percent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-extrabold text-[#98a4b8]">
            <span>
              {p4.locked
                ? lang === 'ru'
                  ? 'Без реальных партий потолок — 65%'
                  : lang === 'uk'
                    ? 'Без реальних партій максимум — 65%'
                    : 'Capped at 65% until verified in real games'
                : lang === 'ru'
                  ? `Для 100% веса нужно ≥ ${p4.targetGames} живых партий`
                  : lang === 'uk'
                    ? `Для 100% ваги потрібно ≥ ${p4.targetGames} живих партій`
                    : `Full weight unlocks at ≥ ${p4.targetGames} real games`}
            </span>
            <button
              type="button"
              onClick={() => navigate(`/review?opening=${encodeURIComponent(family.id)}`)}
              className="rounded-lg bg-[#2e3442] px-3 py-1.5 font-black text-white transition hover:bg-[#3a4254]"
            >
              {p4.locked
                ? lang === 'ru'
                  ? 'Импорт партий →'
                  : lang === 'uk'
                    ? 'Імпорт партій →'
                    : 'Import games →'
                : lang === 'ru'
                  ? 'Разбор партий →'
                  : lang === 'uk'
                    ? 'Розбір партій →'
                    : 'Review games →'}
            </button>
          </div>
        </div>
      </section>

      {/* VARIATIONS COURSE PATH */}
      <section className="rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[#26c2a3]" />
            <h2 className="text-lg font-black text-white">
              {lang === 'ru'
                ? 'Вариации дебюта'
                : lang === 'uk'
                  ? 'Варіації дебюту'
                  : 'Opening Variations'}
            </h2>
            <span className="rounded-lg bg-[#1b1f27] px-2.5 py-0.5 font-mono text-xs font-black text-[#98a4b8]">
              {mastery.variations.length}
            </span>
          </div>
          <span className="text-xs font-bold text-[#8d99ae]">
            {lang === 'ru'
              ? 'Отсортировано от самых частых веток к редким'
              : lang === 'uk'
                ? 'Відсортовано від найчастіших гілок до рідкісних'
                : 'Sorted from most frequent lines to sidelines'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {visibleVariations.map((v, idx) => (
            <div
              key={v.variationId}
              className="flex items-center justify-between gap-3 rounded-xl bg-[#1b1f27] p-3.5 transition hover:bg-[#202530]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#262c38] font-mono text-[11px] font-black text-[#98a4b8]">
                    {idx + 1}
                  </span>
                  <span className="truncate text-sm font-black text-white">
                    {localizeVariationName(v.name, lang)}
                  </span>
                  {v.trigger && (
                    <span className="shrink-0 rounded-md bg-[#262c38] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#cbd5e1]">
                      {v.trigger}
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center gap-2.5">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#13161c]">
                    <div
                      className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
                      style={{ width: `${v.percent}%` }}
                    />
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-black text-[#98a4b8]">
                    {v.percent}% · {formatCountWord(lang, v.lineCount, 'lines')}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/train?opening=${encodeURIComponent(family.id)}&variation=${encodeURIComponent(
                        v.variationId,
                      )}`,
                    )
                  }
                  className="btn-tactile btn-slate inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-black"
                >
                  <Flame className="h-3.5 w-3.5 text-[#ffa459]" />
                  <span>{lang === 'ru' ? 'Учить' : lang === 'uk' ? 'Вчити' : 'Learn'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/explore/${family.id}?variation=${encodeURIComponent(v.variationId)}`)}
                  className="btn-tactile btn-slate flex h-8 w-8 items-center justify-center rounded-lg"
                  title={t.nav.explorer}
                  aria-label={t.nav.explorer}
                >
                  <GitBranch className="h-3.5 w-3.5 text-[#cbd5e1]" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {mastery.variations.length > 8 && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllVariations((prev) => !prev)}
              className="btn-tactile btn-slate rounded-xl px-5 py-2 text-xs font-black"
            >
              {showAllVariations
                ? lang === 'ru'
                  ? 'Свернуть редкие ветки'
                  : lang === 'uk'
                    ? 'Згорнути рідкісні гілки'
                    : 'Show fewer variations'
                : lang === 'ru'
                  ? `Показать все вариации (${mastery.variations.length})`
                  : lang === 'uk'
                    ? `Показати всі варіації (${mastery.variations.length})`
                    : `Show all variations (${mastery.variations.length})`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
