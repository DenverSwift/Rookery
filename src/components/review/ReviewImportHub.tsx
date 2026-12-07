import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Clock,
  ExternalLink,
  FileUp,
  History,
  Play,
  Plug,
  Puzzle,
  Search,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { SAMPLE_REVIEW_GAMES } from '../../data/sampleGames';
import { SideIcon } from '../chess/SideIcon';
import { fetchChessComGames, fetchLichessGames, parsePgnGames, type ImportedGameRaw } from '../../engine/gameImporter';
import { buildReviewInsights } from '../../engine/reviewInsights';
import { localizeOpeningName } from '../../i18n/openingNames';
import type { FullGameReviewRecord, Lang } from '../../types/chess';

type ImportSourceTab = 'chesscom' | 'lichess' | 'pgn';

interface ReviewImportHubProps {
  lang: Lang;
  depth: 12 | 16;
  savedReviews: FullGameReviewRecord[];
  onChangeDepth: (depth: 12 | 16) => void;
  onStartReview: (game: ImportedGameRaw, sourceOverride?: 'sample') => void;
  onOpenSavedReview: (review: FullGameReviewRecord) => void;
  onDeleteSavedReview: (id: string) => void;
}

const STORAGE_CHESSCOM_USER = 'rookery.review.chesscomUser';
const STORAGE_LICHESS_USER = 'rookery.review.lichessUser';

function readStoredUser(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function saveStoredUser(key: string, val: string) {
  try {
    localStorage.setItem(key, val);
  } catch {
    /* ignore */
  }
}

function formatShortDate(ms: number, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : lang === 'uk' ? 'uk-UA' : 'en-US', {
      day: '2-digit',
      month: 'short',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export function ReviewImportHub({
  lang,
  depth,
  savedReviews,
  onChangeDepth,
  onStartReview,
  onOpenSavedReview,
  onDeleteSavedReview,
}: ReviewImportHubProps) {
  const navigate = useNavigate();
  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('chesscom');
  const [chessComUser, setChessComUser] = useState(() => readStoredUser(STORAGE_CHESSCOM_USER));
  const [lichessUser, setLichessUser] = useState(() => readStoredUser(STORAGE_LICHESS_USER));
  const [pgnInput, setPgnInput] = useState('');
  const [fetchedGames, setFetchedGames] = useState<ImportedGameRaw[]>([]);
  const [fetching, setFetching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const insights = useMemo(() => buildReviewInsights(savedReviews), [savedReviews]);

  const handleFetchGames = async () => {
    setErrorMsg(null);
    const username = sourceTab === 'chesscom' ? chessComUser.trim() : lichessUser.trim();
    if (!username) {
      setErrorMsg(
        lang === 'ru'
          ? 'Введи никнейм игрока'
          : lang === 'uk'
            ? 'Введи нікнейм гравця'
            : 'Enter a username first',
      );
      return;
    }

    if (sourceTab === 'chesscom') saveStoredUser(STORAGE_CHESSCOM_USER, username);
    else saveStoredUser(STORAGE_LICHESS_USER, username);

    setFetching(true);
    try {
      const games =
        sourceTab === 'chesscom'
          ? await fetchChessComGames(username, 20)
          : await fetchLichessGames(username, 20);
      setFetchedGames(games);
      if (games.length === 0) {
        setErrorMsg(
          lang === 'ru'
            ? 'Не найдено стандартных партий за последние месяцы'
            : lang === 'uk'
              ? 'Не знайдено стандартних партій за останні місяці'
              : 'No recent standard games found for this account',
        );
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'USER_NOT_FOUND') {
        setErrorMsg(
          lang === 'ru'
            ? `Игрок «${username}» не найден`
            : lang === 'uk'
              ? `Гравця «${username}» не знайдено`
              : `Player "${username}" was not found`,
        );
      } else {
        setErrorMsg(
          lang === 'ru'
            ? 'Не удалось загрузить партии — проверь ник или интернет'
            : lang === 'uk'
              ? 'Не вдалося завантажити партії — перевір нік або інтернет'
              : 'Could not load games — check username or connection',
        );
      }
      setFetchedGames([]);
    } finally {
      setFetching(false);
    }
  };

  const handleAnalyzePgn = () => {
    setErrorMsg(null);
    const parsed = parsePgnGames({ rawPgn: pgnInput, source: 'pgn', maxGames: 1 });
    if (!parsed.length) {
      setErrorMsg(
        lang === 'ru'
          ? 'Не удалось разобрать PGN — вставь корректную запись ходов (например, 1. e4 e5 2. Nf3...)'
          : lang === 'uk'
            ? 'Не вдалося розібрати PGN — встав коректний запис ходів (наприклад, 1. e4 e5 2. Nf3...)'
            : 'Could not parse PGN — paste valid chess moves (e.g. 1. e4 e5 2. Nf3...)',
      );
      return;
    }
    onStartReview(parsed[0]);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setPgnInput(text);
      setSourceTab('pgn');
      setErrorMsg(null);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLaunchSample = (samplePgn: string) => {
    const parsed = parsePgnGames({ rawPgn: samplePgn, source: 'pgn', maxGames: 1 });
    if (parsed.length > 0) {
      onStartReview(parsed[0], 'sample');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7">
      {/* Clean Canvas Header (Zero card-wrapping!) */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            {lang === 'ru' ? 'Разбор партий' : lang === 'uk' ? 'Розбір партій' : 'Game Review'}
          </h1>
          <p className="mt-1 text-sm font-semibold text-[#98a4b8]">
            {lang === 'ru'
              ? 'Безлимитный разбор с Stockfish 19 прямо в браузере: точность, зевки, жертвы !! и задачки из твоих ошибок'
              : lang === 'uk'
                ? 'Безлімітний розбір зі Stockfish 19 просто в браузері: точність, зівки, жертви !! і задачі з твоїх помилок'
                : 'Unlimited Stockfish 19 Game Review in your browser: accuracy, blunders, brilliancies !!, and mistake puzzles'}
          </p>
        </div>

        {/* Engine Depth Selector */}
        <div className="inline-flex self-start rounded-xl bg-[#242934] p-1 sm:self-auto">
          {(
            [
              {
                val: 12 as const,
                label: lang === 'ru' ? 'Быстро · d12' : lang === 'uk' ? 'Швидко · d12' : 'Fast · d12',
              },
              {
                val: 16 as const,
                label: lang === 'ru' ? 'Точно · d16' : lang === 'uk' ? 'Точно · d16' : 'Deep · d16',
              },
            ]
          ).map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() => onChangeDepth(opt.val)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                depth === opt.val ? 'bg-[#384052] text-white' : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              <Zap className="h-3.5 w-3.5 text-[#81b64c]" />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Asymmetric 2-Column Layout: Main Import Flow (64%) + Sticky History Rail (36%) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT MAIN FLOW */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Primary Import Workbench Card */}
          <div className="rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
            {/* Source Switcher */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#181b22] p-1">
                {(
                  [
                    { id: 'chesscom' as const, label: 'Chess.com' },
                    { id: 'lichess' as const, label: 'Lichess' },
                    {
                      id: 'pgn' as const,
                      label: lang === 'ru' ? 'Вставить PGN' : lang === 'uk' ? 'Вставити PGN' : 'Paste PGN',
                    },
                  ]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSourceTab(tab.id);
                      setErrorMsg(null);
                    }}
                    className={`rounded-lg px-3.5 py-2 text-xs font-black transition sm:text-sm ${
                      sourceTab === tab.id
                        ? 'bg-[#81b64c] text-white'
                        : 'text-[#98a4b8] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-2 text-xs font-extrabold text-[#cbd5e1] transition hover:bg-[#2e3442] hover:text-white"
              >
                <FileUp className="h-3.5 w-3.5 text-[#81b64c]" />
                <span>{lang === 'ru' ? 'Загрузить .pgn' : lang === 'uk' ? 'Завантажити .pgn' : 'Upload .pgn'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pgn,.txt"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>

            {sourceTab !== 'pgn' ? (
              <div className="flex flex-col gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleFetchGames();
                  }}
                  className="flex flex-col gap-2.5 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-[#8d99ae]" />
                    <input
                      type="text"
                      value={sourceTab === 'chesscom' ? chessComUser : lichessUser}
                      onChange={(e) =>
                        sourceTab === 'chesscom'
                          ? setChessComUser(e.target.value)
                          : setLichessUser(e.target.value)
                      }
                      placeholder={
                        sourceTab === 'chesscom'
                          ? lang === 'ru'
                            ? 'Никнейм на Chess.com (например, Hikaru)...'
                            : lang === 'uk'
                              ? 'Нікнейм на Chess.com (наприклад, Hikaru)...'
                              : 'Chess.com username (e.g. Hikaru)...'
                          : lang === 'ru'
                            ? 'Никнейм на Lichess...'
                            : lang === 'uk'
                              ? 'Нікнейм на Lichess...'
                              : 'Lichess username...'
                      }
                      className="w-full rounded-xl border-2 border-transparent bg-[#1b1f27] py-3 pr-4 pl-10 text-sm font-bold text-white placeholder:text-[#6f7b91] focus:border-[#81b64c] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={fetching}
                    className="btn-tactile btn-green shrink-0 rounded-xl px-5 py-3 text-sm font-black disabled:opacity-50"
                  >
                    {fetching
                      ? lang === 'ru'
                        ? 'Загружаю...'
                        : lang === 'uk'
                          ? 'Завантажую...'
                          : 'Loading...'
                      : lang === 'ru'
                        ? 'Найти партии'
                        : lang === 'uk'
                          ? 'Знайти партії'
                          : 'Load Games'}
                  </button>
                </form>

                {errorMsg && (
                  <div className="rounded-xl bg-[#362226] px-4 py-2.5 text-xs font-extrabold text-[#ffb3aa]">
                    {errorMsg}
                  </div>
                )}

                {fetchedGames.length > 0 && (
                  <div className="mt-1 divide-y divide-white/6 overflow-hidden rounded-xl bg-[#1b1f27]">
                    {fetchedGames.map((g) => {
                      const resBadgeBg =
                        g.result === 'win'
                          ? 'bg-[#223225] text-[#b0ec74]'
                          : g.result === 'loss'
                            ? 'bg-[#362226] text-[#ffb3aa]'
                            : 'bg-[#2a303d] text-[#cbd5e1]';
                      const resLetter =
                        g.result === 'win'
                          ? lang === 'en'
                            ? 'W'
                            : 'В'
                          : g.result === 'loss'
                            ? lang === 'en'
                              ? 'L'
                              : 'П'
                            : '½';
                      const totalMoves = Math.ceil(g.uciMoves.length / 2);

                      return (
                        <button
                          key={g.externalId}
                          type="button"
                          onClick={() => onStartReview(g)}
                          className="group flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition hover:bg-[#252b38]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black ${resBadgeBg}`}
                            >
                              {resLetter}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-sm font-black text-white">
                                <span className="truncate">
                                  {g.whiteName}
                                  {g.whiteElo ? ` (${g.whiteElo})` : ''} vs {g.blackName}
                                  {g.blackElo ? ` (${g.blackElo})` : ''}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold text-[#8d99ae]">
                                <span className="font-mono">{g.pgnResult}</span>
                                <span>·</span>
                                <span>
                                  {totalMoves} {lang === 'en' ? 'moves' : lang === 'uk' ? 'ходів' : 'ходов'}
                                </span>
                                {g.timeClass && (
                                  <>
                                    <span>·</span>
                                    <span className="capitalize">{g.timeClass}</span>
                                  </>
                                )}
                                <span>·</span>
                                <span>{formatShortDate(g.playedAt, lang)}</span>
                              </div>
                            </div>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2e3442] px-3 py-1.5 text-xs font-black text-white transition group-hover:bg-[#81b64c]">
                            <span>{lang === 'ru' ? 'Разобрать' : lang === 'uk' ? 'Розібрати' : 'Review'}</span>
                            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.8} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <textarea
                  rows={6}
                  value={pgnInput}
                  onChange={(e) => setPgnInput(e.target.value)}
                  placeholder={
                    lang === 'ru'
                      ? 'Вставь PGN партии (с Chess.com, Lichess или просто 1. e4 e5 2. Nf3 Nc6...)'
                      : lang === 'uk'
                        ? 'Встав PGN партії (з Chess.com, Lichess або просто 1. e4 e5 2. Nf3 Nc6...)'
                        : 'Paste a full PGN (from Chess.com, Lichess, or plain moves 1. e4 e5 2. Nf3...)'
                  }
                  className="w-full rounded-xl border-2 border-transparent bg-[#1b1f27] p-3.5 font-mono text-xs font-semibold text-[#e2e8f0] placeholder:text-[#68748a] focus:border-[#81b64c] focus:outline-none"
                />
                {errorMsg && (
                  <div className="rounded-xl bg-[#362226] px-4 py-2.5 text-xs font-extrabold text-[#ffb3aa]">
                    {errorMsg}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleAnalyzePgn}
                  disabled={!pgnInput.trim()}
                  className="btn-tactile btn-green flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black disabled:opacity-45"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {lang === 'ru'
                      ? 'Запустить разбор партии'
                      : lang === 'uk'
                        ? 'Запустити розбір партії'
                        : 'Start Game Review'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* 1-Click Iconic Sample Games */}
          <div>
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <Sparkles className="h-4 w-4 text-[#81b64c]" />
              <h2 className="text-sm font-black tracking-wide text-[#cbd5e1] uppercase">
                {lang === 'ru'
                  ? 'Попробовать сразу в 1 клик'
                  : lang === 'uk'
                    ? 'Спробувати одразу в 1 клік'
                    : 'Try instantly in 1 click'}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {SAMPLE_REVIEW_GAMES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLaunchSample(sample.pgn)}
                  className="card-tactile group flex flex-col items-start gap-2 rounded-2xl border-2 border-transparent p-4 text-left transition hover:border-[#4b566d] hover:bg-[#323949]"
                >
                  <span className="rounded-md bg-[#1b1f27] px-2 py-0.5 text-[11px] font-black text-[#a6dc6e]">
                    {sample.badge[lang]}
                  </span>
                  <div className="text-[15px] font-black leading-snug text-white">
                    {sample.title[lang]}
                  </div>
                  <p className="text-xs font-semibold leading-relaxed text-[#98a4b8]">
                    {sample.subtitle[lang]}
                  </p>
                  <span className="mt-auto inline-flex items-center gap-1 pt-1 text-xs font-black text-[#a6dc6e] group-hover:underline">
                    <span>{lang === 'ru' ? 'Разобрать' : lang === 'uk' ? 'Розібрати' : 'Analyze'}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Personal Opening Leaks & Stats Card (Auto-populated from local review history) */}
          {insights && (
            <div className="rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4.5 w-4.5 text-[#f08030]" />
                  <h2 className="text-base font-black text-white">
                    {lang === 'ru'
                      ? 'Твои слабые места по разобранным партиям'
                      : lang === 'uk'
                        ? 'Твої слабкі місця за розібраними партіями'
                        : 'Your Top Leaks Across Reviewed Games'}
                  </h2>
                </div>
                <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 font-mono text-xs font-black text-[#98a4b8]">
                  {insights.totalGames}{' '}
                  {lang === 'en' ? 'games' : lang === 'uk' ? 'парт.' : 'парт.'}
                </span>
              </div>

              {/* Compact KPI Strip */}
              <div className="mb-3.5 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#1b1f27] px-3 py-2.5 text-center">
                  <div className="text-[11px] font-extrabold text-[#8d99ae]">
                    {lang === 'ru' ? 'Средняя точность' : lang === 'uk' ? 'Середня точність' : 'Avg Accuracy'}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-black text-[#b0ec74]">
                    {insights.avgAccuracy.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#1b1f27] px-3 py-2.5 text-center">
                  <div className="text-[11px] font-extrabold text-[#8d99ae]">
                    {lang === 'ru' ? 'Оценка игры' : lang === 'uk' ? 'Оцінка гри' : 'Est. Rating'}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-black text-white">
                    {insights.avgEstimatedElo}
                  </div>
                </div>
                <div className="rounded-xl bg-[#1b1f27] px-3 py-2.5 text-center">
                  <div className="text-[11px] font-extrabold text-[#8d99ae]">
                    {lang === 'ru' ? 'Зевки / Упущения' : lang === 'uk' ? 'Зівки / Упущення' : 'Blunders / Misses'}
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-black text-[#ffb3aa]">
                    {insights.totalBlunders + insights.totalMisses}
                  </div>
                </div>
              </div>

              {insights.topLeaks.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {insights.topLeaks.map((leak) => {
                    const name = localizeOpeningName(leak.familyId, leak.familyName, lang);
                    const totalErr = leak.blunders + leak.misses + leak.mistakes;
                    return (
                      <div
                        key={leak.key}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#1b1f27] px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <SideIcon side={leak.side} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-black text-white">{name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold text-[#8d99ae]">
                              <span className="font-mono text-[#cbd5e1]">{leak.avgAccuracy.toFixed(1)}%</span>
                              <span>·</span>
                              <span className="text-[#ffb3aa]">
                                {totalErr}{' '}
                                {lang === 'en' ? 'errors' : lang === 'uk' ? 'помилок' : 'ошибок'}
                              </span>
                              <span>·</span>
                              <span>
                                {leak.gamesCount}{' '}
                                {lang === 'en' ? 'g.' : 'п.'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => navigate(`/opening/${leak.familyId}?side=${leak.side}`)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#223225] px-3 py-1.5 text-xs font-black text-[#b0ec74] transition hover:bg-[#2c4230]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>
                            {lang === 'ru'
                              ? 'Закрыть в курсе'
                              : lang === 'uk'
                                ? 'Закрити в курсі'
                                : 'Drill Course'}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-[#1b1f27] px-3.5 py-2.5 text-xs font-bold text-[#98a4b8]">
                  {lang === 'ru'
                    ? 'Явных дебютных провалов пока не найдено — отличная стабильность!'
                    : lang === 'uk'
                      ? 'Явних дебютних провалів поки не знайдено — чудова стабільність!'
                      : 'No major recurring opening leaks detected yet — solid consistency!'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* RIGHT STICKY RAIL: Saved History + Browser Extension Hint */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div className="rounded-2xl bg-[#242934] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4.5 w-4.5 text-[#c9965b]" />
                <h2 className="text-base font-black text-white">
                  {lang === 'ru'
                    ? 'Недавние разборы'
                    : lang === 'uk'
                      ? 'Нещодавні розбори'
                      : 'Recent Reviews'}
                </h2>
              </div>
              <span className="rounded-lg bg-[#1b1f27] px-2 py-0.5 font-mono text-xs font-black text-[#98a4b8]">
                {savedReviews.length}
              </span>
            </div>

            {savedReviews.length === 0 ? (
              <div className="rounded-xl bg-[#1b1f27] px-4 py-6 text-center">
                <Clock className="mx-auto mb-2 h-6 w-6 text-[#5f6b80]" />
                <p className="text-xs font-bold text-[#8d99ae]">
                  {lang === 'ru'
                    ? 'Разобранные партии сохраняются локально — можно вернуться к ним мгновенно без повторного расчёта.'
                    : lang === 'uk'
                      ? 'Розібрані партії зберігаються локально — можна повернутись до них миттєво без повторного розрахунку.'
                      : 'Analyzed games are cached locally so you can reopen them instantly without re-running Stockfish.'}
                </p>
              </div>
            ) : (
              <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto pr-0.5">
                {savedReviews.map((rev) => {
                  const famTitle = rev.familyId
                    ? localizeOpeningName(rev.familyId, rev.familyName, lang)
                    : rev.familyName;
                  return (
                    <div
                      key={rev.id}
                      className="group flex items-center gap-2 rounded-xl bg-[#1b1f27] p-2.5 transition hover:bg-[#2a3140]"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenSavedReview(rev)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-black text-white">
                          {rev.whiteName} vs {rev.blackName}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] font-bold text-[#8d99ae]">
                          {famTitle} · {rev.resultText}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 font-mono text-[11px] font-black">
                          <span className="inline-flex items-center gap-1 rounded bg-[#2b3240] px-1.5 py-0.5 text-white">
                            <SideIcon side="white" size="sm" className="!h-3 !w-3" />
                            <span>{rev.whiteSummary.accuracy.toFixed(1)}%</span>
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-[#14171f] px-1.5 py-0.5 text-[#cbd5e1]">
                            <SideIcon side="black" size="sm" className="!h-3 !w-3" />
                            <span>{rev.blackSummary.accuracy.toFixed(1)}%</span>
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteSavedReview(rev.id)}
                        className="shrink-0 rounded-lg p-1.5 text-[#6c788e] transition hover:bg-[#362226] hover:text-[#ffb3aa]"
                        aria-label="Delete"
                        title={lang === 'ru' ? 'Удалить' : lang === 'uk' ? 'Видалити' : 'Delete'}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mistake -> Puzzle Loop Callout */}
          <div className="rounded-2xl bg-[#223225] p-4">
            <div className="flex items-center gap-2 text-sm font-black text-[#b0ec74]">
              <Puzzle className="h-4.5 w-4.5 shrink-0" />
              <span>
                {lang === 'ru'
                  ? 'Ошибки → твои задачки'
                  : lang === 'uk'
                    ? 'Помилки → твої задачі'
                    : 'Mistakes → Your Puzzles'}
              </span>
            </div>
            <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#cfe8bc]">
              {lang === 'ru'
                ? 'После разбора нажми «Забрать ошибки в Мои задачки» — каждый зевок и упущенный шанс автоматически превратится в задачу в разделе «Задачки».'
                : lang === 'uk'
                  ? 'Після розбору натисни «Забрати помилки в Мої задачі» — кожен зівок і упущений шанс автоматично стане задачею в розділі «Задачі».'
                  : 'After every review, click "Send mistakes to My Puzzles" to convert your real blunders and misses into playable drills.'}
            </p>
          </div>

          {/* 1-Click Chess.com & Lichess Browser Extension Card */}
          <div className="rounded-2xl bg-[#242934] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-black text-white">
                <Plug className="h-4 w-4 shrink-0 text-[#81b64c]" />
                <span>
                  {lang === 'ru'
                    ? 'Расширение для браузера'
                    : lang === 'uk'
                      ? 'Розширення для браузера'
                      : 'Browser Extension'}
                </span>
              </div>
              <span className="rounded-md bg-[#1b1f27] px-2 py-0.5 font-mono text-[10.5px] font-black text-[#a6dc6e]">
                Chrome · Edge · Firefox
              </span>
            </div>
            <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#98a4b8]">
              {lang === 'ru'
                ? 'Добавляет кнопку «Разобрать в Rookery» прямо на страницы партий Chess.com и Lichess — бесплатный разбор в 1 клик без копирования PGN.'
                : lang === 'uk'
                  ? 'Додає кнопку «Розібрати в Rookery» просто на сторінки партій Chess.com і Lichess — безкоштовний розбір в 1 клік без копіювання PGN.'
                  : 'Adds a 1-click "Review in Rookery" button directly onto Chess.com and Lichess game pages — no manual PGN copy needed.'}
            </p>
            <a
              href="https://github.com/DenverSwift/Rookery/tree/main/extension#readme"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-2 text-xs font-black text-[#a6dc6e] transition hover:bg-[#2e3442]"
            >
              <span>
                {lang === 'ru'
                  ? 'Установить расширение (30 сек)'
                  : lang === 'uk'
                    ? 'Встановити розширення (30 сек)'
                    : 'Install extension (30s setup)'}
              </span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
