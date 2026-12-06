import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Flame,
  History,
  Puzzle,
  Square as StopIcon,
  Trash2,
  Upload,
} from 'lucide-react';
import { loadOpeningsIndex } from '../data/openingsLoader';
import { db } from '../db/database';
import {
  fetchChessComGames,
  fetchLichessGames,
  parsePgnGames,
  type ImportedGameRaw,
} from '../engine/gameImporter';
import {
  aggregateOpeningLeaks,
  analyzeGameOpening,
  leakToCustomPuzzle,
} from '../engine/gameOpeningAnalyzer';
import { stockfish } from '../engine/stockfishClient';
import { MiniBoard } from '../components/chess/MiniBoard';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import { MoveTokenBadge } from '../components/chess/RichChessText';
import { SideIcon } from '../components/chess/SideIcon';
import { localizeOpeningName } from '../i18n/openingNames';
import { formatEvalLabel } from '../utils/chessHelpers';
import { useAppStore } from '../store/useAppStore';
import type {
  AnalyzedGameRecord,
  GameOpeningLeak,
  OpeningFamilySummary,
  Side,
} from '../types/chess';

type ImportSource = 'chesscom' | 'lichess' | 'pgn';

export function ReviewPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const lang = useAppStore((s) => s.lang);

  const openingFilter = searchParams.get('opening') || 'all';

  const [families, setFamilies] = useState<OpeningFamilySummary[]>([]);
  const [games, setGames] = useState<AnalyzedGameRecord[]>([]);
  const [savedPuzzleIds, setSavedPuzzleIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  // Import form state
  const [source, setSource] = useState<ImportSource>('chesscom');
  const [username, setUsername] = useState('');
  const [maxGames, setMaxGames] = useState<10 | 20 | 30>(20);
  const [pgnText, setPgnText] = useState('');
  const [pgnSide, setPgnSide] = useState<Side>('white');
  const [autoSaveLeaks, setAutoSaveLeaks] = useState(true);

  // Batch analysis runner state
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; skipped: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const abortRef = useRef(false);

  // UI state
  const [expandedGameId, setExpandedGameId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      loadOpeningsIndex(),
      db.analyzedGames.orderBy('playedAt').reverse().toArray(),
      db.puzzles.toArray(),
    ])
      .then(([idx, analyzed, puzzles]) => {
        if (!alive) return;
        setFamilies(idx.families);
        setGames(analyzed);
        setSavedPuzzleIds(new Set(puzzles.map((p) => p.id)));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      abortRef.current = true;
      stockfish.stop();
    };
  }, []);

  const handleSaveLeakPuzzle = useCallback(
    async (game: AnalyzedGameRecord, leak: GameOpeningLeak) => {
      const rec = leakToCustomPuzzle(game, leak, lang);
      await db.puzzles.put(rec);
      setSavedPuzzleIds((prev) => new Set(prev).add(rec.id));
    },
    [lang],
  );

  const handleStartImport = async () => {
    setErrorMsg(null);
    setStatusBanner(null);
    abortRef.current = false;

    let rawGames: ImportedGameRaw[] = [];
    setImporting(true);
    setProgress(null);

    try {
      if (source === 'chesscom') {
        if (!username.trim()) {
          setErrorMsg(
            lang === 'ru'
              ? 'Введи никнейм Chess.com'
              : lang === 'uk'
                ? 'Введи нікнейм Chess.com'
                : 'Enter a Chess.com username',
          );
          setImporting(false);
          return;
        }
        rawGames = await fetchChessComGames(username.trim(), maxGames);
      } else if (source === 'lichess') {
        if (!username.trim()) {
          setErrorMsg(
            lang === 'ru'
              ? 'Введи никнейм Lichess'
              : lang === 'uk'
                ? 'Введи нікнейм Lichess'
                : 'Enter a Lichess username',
          );
          setImporting(false);
          return;
        }
        rawGames = await fetchLichessGames(username.trim(), maxGames);
      } else {
        rawGames = parsePgnGames({
          rawPgn: pgnText,
          source: 'pgn',
          usernameHint: username.trim() || undefined,
          defaultSide: pgnSide,
          maxGames: 40,
        });
      }

      if (!rawGames.length) {
        setErrorMsg(
          lang === 'ru'
            ? 'Не удалось найти стандартные шахматные партии (минимум 4 полухода).'
            : lang === 'uk'
              ? 'Не вдалося знайти стандартні шахові партії (мінімум 4 півходи).'
              : 'No valid standard chess games found (at least 4 plies required).',
        );
        setImporting(false);
        return;
      }

      // Skip already analyzed games by externalId
      const existingExtIds = new Set(games.map((g) => g.externalId).filter(Boolean));
      const freshGames = rawGames.filter((g) => !existingExtIds.has(g.externalId));
      const skipped = rawGames.length - freshGames.length;

      if (!freshGames.length) {
        setStatusBanner(
          lang === 'ru'
            ? `Все ${rawGames.length} последних партий уже разобраны.`
            : lang === 'uk'
              ? `Усі ${rawGames.length} останніх партій уже розібрано.`
              : `All ${rawGames.length} fetched games are already analyzed.`,
        );
        setImporting(false);
        return;
      }

      setProgress({ done: 0, total: freshGames.length, skipped });
      let savedLeaksCount = 0;
      let analyzedCount = 0;

      for (let i = 0; i < freshGames.length; i++) {
        if (abortRef.current) break;
        const result = await analyzeGameOpening({
          game: freshGames[i],
          families,
          shouldAbort: () => abortRef.current,
        });
        if (!result) break;

        await db.analyzedGames.put(result);
        analyzedCount += 1;

        if (autoSaveLeaks && result.leaks && result.leaks.length > 0) {
          for (const leak of result.leaks) {
            if (leak.rating === 'blunder' || leak.rating === 'mistake') {
              const puz = leakToCustomPuzzle(result, leak, lang);
              await db.puzzles.put(puz);
              setSavedPuzzleIds((prev) => new Set(prev).add(puz.id));
              savedLeaksCount += 1;
            }
          }
        }

        setGames((prev) => {
          const next = [result, ...prev.filter((g) => g.id !== result.id)];
          next.sort((a, b) => b.playedAt - a.playedAt);
          return next;
        });
        setProgress({ done: i + 1, total: freshGames.length, skipped });
      }

      setStatusBanner(
        lang === 'ru'
          ? `Разобрано партий: ${analyzedCount}${savedLeaksCount > 0 ? ` · Добавлено ошибок в «Мои»: ${savedLeaksCount}` : ''}`
          : lang === 'uk'
            ? `Розібрано партій: ${analyzedCount}${savedLeaksCount > 0 ? ` · Додано помилок у «Мої»: ${savedLeaksCount}` : ''}`
            : `Analyzed ${analyzedCount} games${savedLeaksCount > 0 ? ` · Saved ${savedLeaksCount} opening leaks to My Puzzles` : ''}`,
      );
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNKNOWN';
      if (code === 'USER_NOT_FOUND') {
        setErrorMsg(
          lang === 'ru'
            ? `Игрок «${username.trim()}» не найден. Проверь точный никнейм.`
            : lang === 'uk'
              ? `Гравця «${username.trim()}» не знайдено. Перевір точний нікнейм.`
              : `Player "${username.trim()}" was not found. Check the exact username.`,
        );
      } else {
        setErrorMsg(
          lang === 'ru'
            ? `Ошибка загрузки (${code}). Попробуй ещё раз или вставь PGN вручную.`
            : lang === 'uk'
              ? `Помилка завантаження (${code}). Спробуй ще раз або встав PGN вручну.`
              : `Import error (${code}). Please retry or paste PGN manually.`,
        );
      }
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const handleStopImport = () => {
    abortRef.current = true;
    stockfish.stop();
  };

  const handlePgnFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPgnText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleClearAllGames = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    await db.analyzedGames.clear();
    setGames([]);
    setConfirmClear(false);
    setStatusBanner(null);
  };

  const filteredGames = useMemo(() => {
    if (openingFilter === 'all') return games;
    return games.filter((g) => g.familyId === openingFilter);
  }, [games, openingFilter]);

  const openingSummaries = useMemo(() => aggregateOpeningLeaks(games), [games]);

  const globalStats = useMemo(() => {
    const src = filteredGames;
    if (!src.length) {
      return { count: 0, avgAcc: 0, avgEval: 0, totalLeaks: 0 };
    }
    const avgAcc = Math.round(src.reduce((a, g) => a + g.openingAccuracy, 0) / src.length);
    const avgEval = Math.round(src.reduce((a, g) => a + g.openingEvalCp, 0) / src.length);
    const totalLeaks = src.reduce((a, g) => a + (g.leaks?.length ?? 0), 0);
    return { count: src.length, avgAcc, avgEval, totalLeaks };
  }, [filteredGames]);

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-5 sm:px-7 sm:py-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#c9965b] shadow-[0_3px_0_#966b38]">
            <History className="h-6 w-6 text-white" strokeWidth={2.5} />
          </span>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              {lang === 'ru'
                ? 'Партии и разбор дебютов'
                : lang === 'uk'
                  ? 'Партії та розбір дебютів'
                  : 'Real Games & Opening Leak Finder'}
            </h1>
            <p className="text-xs font-bold text-[#98a4b8]">
              {lang === 'ru'
                ? 'Анализ первых 12 ходов прямо в браузере (Stockfish 19) · Разблокирует 35% шкалы мастерства'
                : lang === 'uk'
                  ? 'Аналіз перших 12 ходів прямо в браузері (Stockfish 19) · Розблоковує 35% шкали майстерності'
                  : 'Client-side opening analysis (moves 1–12 via Stockfish 19) · Unlocks 35% real-game Mastery'}
            </p>
          </div>
        </div>

        {games.length > 0 && (
          <button
            type="button"
            onClick={() => void handleClearAllGames()}
            onMouseLeave={() => setConfirmClear(false)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
              confirmClear
                ? 'bg-[#fa412d] text-white'
                : 'bg-[#242934] text-[#98a4b8] hover:bg-[#2e3442] hover:text-white'
            }`}
          >
            <Trash2 className="h-4 w-4" />
            <span>
              {confirmClear
                ? lang === 'ru'
                  ? 'Точно удалить все?'
                  : lang === 'uk'
                    ? 'Точно видалити всі?'
                    : 'Confirm clear all?'
                : lang === 'ru'
                  ? 'Очистить историю'
                  : lang === 'uk'
                    ? 'Очистити історію'
                    : 'Clear games'}
            </span>
          </button>
        )}
      </div>

      {/* IMPORT CONTROL PANEL */}
      <section className="rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.3)] sm:p-6">
        {/* Source Tabs */}
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-[#181b22] p-1 sm:max-w-md">
          {(
            [
              { id: 'chesscom', label: 'Chess.com' },
              { id: 'lichess', label: 'Lichess' },
              { id: 'pgn', label: 'PGN' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              disabled={importing}
              onClick={() => {
                setSource(tab.id);
                setErrorMsg(null);
              }}
              className={`rounded-lg py-2 text-xs font-black transition sm:text-sm ${
                source === tab.id ? 'bg-[#323949] text-white' : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {source !== 'pgn' ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={username}
              disabled={importing}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !importing) void handleStartImport();
              }}
              placeholder={
                source === 'chesscom'
                  ? lang === 'ru'
                    ? 'Ник на Chess.com (например, Hikaru)'
                    : lang === 'uk'
                      ? 'Нік на Chess.com (наприклад, Hikaru)'
                      : 'Chess.com username (e.g. Hikaru)'
                  : lang === 'ru'
                    ? 'Ник на Lichess (например, DrNykterstein)'
                    : lang === 'uk'
                      ? 'Нік на Lichess (наприклад, DrNykterstein)'
                      : 'Lichess username (e.g. DrNykterstein)'
              }
              className="min-w-0 flex-1 rounded-xl bg-[#1b1f27] px-4 py-3 text-sm font-bold text-white placeholder:text-[#7c879b] focus:outline-none focus:ring-2 focus:ring-[#81b64c]"
            />

            <div className="flex items-center gap-1 rounded-xl bg-[#181b22] p-1">
              {([10, 20, 30] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  disabled={importing}
                  onClick={() => setMaxGames(cnt)}
                  className={`rounded-lg px-3 py-2 font-mono text-xs font-black transition ${
                    maxGames === cnt ? 'bg-[#2e3442] text-white' : 'text-[#8d99ae] hover:text-white'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>

            {importing ? (
              <button
                type="button"
                onClick={handleStopImport}
                className="btn-tactile btn-slate inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-black text-[#ff9f94]"
              >
                <StopIcon className="h-4 w-4 fill-current" />
                <span>{lang === 'ru' ? 'Стоп' : lang === 'uk' ? 'Стоп' : 'Stop'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStartImport()}
                className="btn-tactile btn-green inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-black"
              >
                <Download className="h-4.5 w-4.5" />
                <span>
                  {lang === 'ru'
                    ? 'Импорт и разбор'
                    : lang === 'uk'
                      ? 'Імпорт і розбір'
                      : 'Import & Analyze'}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl bg-[#181b22] p-1">
                {(['white', 'black'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setPgnSide(s)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black transition ${
                      pgnSide === s ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                    }`}
                  >
                    <SideIcon side={s} size="sm" />
                    <span>
                      {s === 'white'
                        ? lang === 'ru'
                          ? 'Я белыми'
                          : lang === 'uk'
                            ? 'Я білими'
                            : 'I play White'
                        : lang === 'ru'
                          ? 'Я чёрными'
                          : lang === 'uk'
                            ? 'Я чорними'
                            : 'I play Black'}
                    </span>
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={
                  lang === 'ru'
                    ? 'Твой ник в PGN (необязательно)'
                    : lang === 'uk'
                      ? 'Твій нік у PGN (необов’язково)'
                      : 'Your name in PGN (optional)'
                }
                className="min-w-[200px] flex-1 rounded-xl bg-[#1b1f27] px-3.5 py-2 text-xs font-bold text-white placeholder:text-[#7c879b] focus:outline-none focus:ring-2 focus:ring-[#81b64c]"
              />

              <label className="btn-tactile btn-slate inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black">
                <Upload className="h-4 w-4 text-[#4aa3ff]" />
                <span>{lang === 'ru' ? 'Загрузить .pgn' : lang === 'uk' ? 'Завантажити .pgn' : 'Upload .pgn'}</span>
                <input type="file" accept=".pgn,.txt" onChange={handlePgnFileUpload} className="hidden" />
              </label>
            </div>

            <textarea
              value={pgnText}
              disabled={importing}
              onChange={(e) => setPgnText(e.target.value)}
              rows={4}
              placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 ..."
              className="w-full rounded-xl bg-[#1b1f27] p-3.5 font-mono text-xs font-bold text-[#dce4f0] placeholder:text-[#6c788e] focus:outline-none focus:ring-2 focus:ring-[#81b64c]"
            />

            <div className="flex justify-end">
              {importing ? (
                <button
                  type="button"
                  onClick={handleStopImport}
                  className="btn-tactile btn-slate inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black text-[#ff9f94]"
                >
                  <StopIcon className="h-4 w-4 fill-current" />
                  <span>{lang === 'ru' ? 'Стоп' : lang === 'uk' ? 'Стоп' : 'Stop'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!pgnText.trim()}
                  onClick={() => void handleStartImport()}
                  className="btn-tactile btn-green inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black disabled:opacity-45"
                >
                  <Upload className="h-4 w-4" />
                  <span>
                    {lang === 'ru' ? 'Разобрать PGN' : lang === 'uk' ? 'Розібрати PGN' : 'Analyze PGN'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Auto-save leaks checkbox + progress / alerts */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#aeb9cc]">
            <input
              type="checkbox"
              checked={autoSaveLeaks}
              onChange={(e) => setAutoSaveLeaks(e.target.checked)}
              className="h-4 w-4 accent-[#81b64c]"
            />
            <span>
              {lang === 'ru'
                ? 'Автоматически сохранять дебютные ошибки и зевки в «Задачки → Мои»'
                : lang === 'uk'
                  ? 'Автоматично зберігати дебютні помилки та зівки у «Задачі → Мої»'
                  : 'Automatically save opening mistakes & blunders to My Puzzles'}
            </span>
          </label>
        </div>

        {progress && (
          <div className="mt-4 rounded-xl bg-[#1b1f27] p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-black text-white">
              <span>
                {lang === 'ru'
                  ? `Анализируем дебют (ходы 1–12): ${progress.done} из ${progress.total}`
                  : lang === 'uk'
                    ? `Аналізуємо дебют (ходи 1–12): ${progress.done} з ${progress.total}`
                    : `Analyzing opening phase (moves 1–12): ${progress.done} / ${progress.total}`}
              </span>
              <span className="font-mono text-[#cbd5e1]">
                {Math.round((progress.done / Math.max(1, progress.total)) * 100)}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#13161c]">
              <div
                className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
                style={{ width: `${Math.max(4, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#362226] px-4 py-3 text-sm font-bold text-[#ffb3aa]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#fa412d]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusBanner && !errorMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#223225] px-4 py-3 text-sm font-bold text-[#d7f5ba]">
            <Check className="h-4 w-4 shrink-0 text-[#81b64c]" strokeWidth={2.8} />
            <span>{statusBanner}</span>
          </div>
        )}
      </section>

      {/* Active Opening Filter Pill (if navigated from Opening Hub) */}
      {openingFilter !== 'all' && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#242934] px-4 py-2.5 text-sm font-black">
          <span className="text-[#dce4f0]">
            {lang === 'ru' ? 'Фильтр по дебюту:' : lang === 'uk' ? 'Фільтр за дебютом:' : 'Filtered by opening:'}{' '}
            <span className="text-white">
              {localizeOpeningName(
                openingFilter,
                families.find((f) => f.id === openingFilter)?.name ?? openingFilter,
                lang,
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="rounded-lg bg-[#2e3442] px-3 py-1 text-xs font-black text-white hover:bg-[#3a4254]"
          >
            {lang === 'ru' ? 'Показать все' : lang === 'uk' ? 'Показати всі' : 'Show all'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl bg-[#242934]" />
      ) : games.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#242934] px-6 py-12 text-center">
          <History className="h-12 w-12 text-[#8d99ae]/50" />
          <h2 className="text-lg font-black text-white">
            {lang === 'ru'
              ? 'Партии ещё не загружены'
              : lang === 'uk'
                ? 'Партії ще не завантажено'
                : 'No analyzed games yet'}
          </h2>
          <p className="max-w-md text-sm font-bold text-[#98a4b8]">
            {lang === 'ru'
              ? 'Введи свой ник Chess.com или Lichess (или вставь PGN) — Rookery разберёт первые 12 ходов прямо в браузере, покажет слабые дебюты и разблокирует боевые 35% на шкале мастерства.'
              : lang === 'uk'
                ? 'Введи свій нік Chess.com або Lichess (або встав PGN) — Rookery розбере перші 12 ходів прямо в браузері, покаже слабкі дебюти й розблокує бойові 35% на шкалі майстерності.'
                : 'Enter your Chess.com or Lichess username (or paste a PGN) — Rookery analyzes moves 1–12 locally in your browser, pinpoints recurring opening leaks, and unlocks the 35% battle proof mastery pillar.'}
          </p>
        </div>
      ) : (
        <>
          {/* UNIFIED SUMMARY METRICS STRIP (Single clean bar instead of 4 separate floating boxes) */}
          <section className="grid grid-cols-2 divide-y divide-white/6 rounded-2xl bg-[#202530] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <div className="text-xs font-bold text-[#8d99ae]">
                {lang === 'ru' ? 'Разобрано партий' : lang === 'uk' ? 'Розібрано партій' : 'Analyzed games'}
              </div>
              <div className="mt-1 font-mono text-2xl font-black text-white">{globalStats.count}</div>
            </div>
            <div className="p-4">
              <div className="text-xs font-bold text-[#8d99ae]">
                {lang === 'ru' ? 'Точность в дебюте' : lang === 'uk' ? 'Точність у дебюті' : 'Opening accuracy'}
              </div>
              <div className="mt-1 font-mono text-2xl font-black text-[#81b64c]">{globalStats.avgAcc}%</div>
            </div>
            <div className="p-4">
              <div className="text-xs font-bold text-[#8d99ae]">
                {lang === 'ru' ? 'Средний выход (12 ход)' : lang === 'uk' ? 'Середній вихід (12 хід)' : 'Avg exit (move 12)'}
              </div>
              <div
                className={`mt-1 font-mono text-2xl font-black ${
                  globalStats.avgEval >= 0 ? 'text-[#58ebd0]' : 'text-[#ffa459]'
                }`}
              >
                {formatEvalLabel(globalStats.avgEval, null)}
              </div>
            </div>
            <div className="flex flex-col justify-between p-4">
              <div className="text-xs font-bold text-[#8d99ae]">
                {lang === 'ru' ? 'Ошибок в дебюте' : lang === 'uk' ? 'Помилок у дебюті' : 'Opening leaks'}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-2xl font-black text-[#ffa459]">{globalStats.totalLeaks}</span>
                {globalStats.totalLeaks > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/puzzles?tab=saved')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2b3140] px-2.5 py-1 text-xs font-black text-white hover:bg-[#353d4f]"
                  >
                    <Puzzle className="h-3.5 w-3.5 text-[#4aa3ff]" />
                    <span>{lang === 'ru' ? 'В «Мои»' : lang === 'uk' ? 'У «Мої»' : 'My Puzzles'}</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* RECURRING OPENING LEAKS BY FAMILY */}
          {openingSummaries.length > 0 && (
            <section className="rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
              <h2 className="mb-3.5 text-lg font-black text-white">
                {lang === 'ru'
                  ? 'Твои дебюты и повторяющиеся утечки'
                  : lang === 'uk'
                    ? 'Твої дебюти та повторювані помилки'
                    : 'Your Openings & Recurring Leaks'}
              </h2>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {openingSummaries.map((item) => (
                  <div
                    key={item.familyId}
                    className="flex flex-col justify-between gap-3 rounded-xl bg-[#1b1f27] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-black text-white">
                          {localizeOpeningName(item.familyId, item.familyName, lang)}
                        </h3>
                        <p className="mt-0.5 text-xs font-bold text-[#98a4b8]">
                          {item.gamesCount}{' '}
                          {lang === 'ru' ? 'парт.' : lang === 'uk' ? 'парт.' : 'games'} ·{' '}
                          <span className="text-[#b0ec74]">{item.wins}W</span>–{item.draws}D–
                          <span className="text-[#ff9f94]">{item.losses}L</span> ·{' '}
                          {lang === 'ru' ? 'Выход:' : lang === 'uk' ? 'Вихід:' : 'Exit'}{' '}
                          <span className="font-mono text-white">{formatEvalLabel(item.avgEvalCp, null)}</span>
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-[#242934] px-2.5 py-1 font-mono text-sm font-black text-white">
                        {item.avgAccuracy}%
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-black">
                        {item.totalBlunders > 0 && (
                          <span className="rounded-md bg-[#362226] px-2 py-0.5 text-[#ffb3aa]">
                            ?? {item.totalBlunders}
                          </span>
                        )}
                        {item.totalMistakes > 0 && (
                          <span className="rounded-md bg-[#2e261f] px-2 py-0.5 text-[#ffc58f]">
                            ? {item.totalMistakes}
                          </span>
                        )}
                        {item.totalBlunders === 0 && item.totalMistakes === 0 && (
                          <span className="rounded-md bg-[#223225] px-2 py-0.5 text-[#b0ec74]">
                            {lang === 'ru' ? 'Без провалов' : lang === 'uk' ? 'Без провалів' : 'Clean opening'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/opening/${encodeURIComponent(item.familyId)}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2e3442] px-2.5 py-1.5 text-xs font-black text-white hover:bg-[#3a4254]"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#81b64c]" />
                          <span>{lang === 'ru' ? 'Курс' : lang === 'uk' ? 'Курс' : 'Hub'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/train?opening=${encodeURIComponent(item.familyId)}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#2e3442] px-2.5 py-1.5 text-xs font-black text-white hover:bg-[#3a4254]"
                        >
                          <Flame className="h-3.5 w-3.5 text-[#ffa459]" />
                          <span>{lang === 'ru' ? 'Учить' : lang === 'uk' ? 'Вчити' : 'Train'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ANALYZED GAMES LIST */}
          <section className="rounded-2xl bg-[#242934] p-5 shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
            <h2 className="mb-3.5 text-lg font-black text-white">
              {lang === 'ru' ? 'Разобранные партии' : lang === 'uk' ? 'Розібрані партії' : 'Analyzed Games'} (
              {filteredGames.length})
            </h2>

            <div className="flex flex-col gap-2.5">
              {filteredGames.map((g) => {
                const isExpanded = expandedGameId === g.id;
                const leakCount = g.leaks?.length ?? 0;
                const resultColor =
                  g.result === 'win'
                    ? 'bg-[#223225] text-[#b0ec74]'
                    : g.result === 'loss'
                      ? 'bg-[#362226] text-[#ffb3aa]'
                      : 'bg-[#262c38] text-[#cbd5e1]';
                const resultText = g.result === 'win' ? '1–0' : g.result === 'loss' ? '0–1' : '½';

                return (
                  <div key={g.id} className="rounded-xl bg-[#1b1f27] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SideIcon side={g.playerSide} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-black text-white">
                              {g.familyId
                                ? localizeOpeningName(g.familyId, g.familyName, lang)
                                : g.familyName}
                            </span>
                            <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-black ${resultColor}`}>
                              {resultText}
                            </span>
                            <span className="text-xs font-bold text-[#8d99ae]">vs {g.opponentName}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold text-[#98a4b8]">
                            <span>
                              {lang === 'ru' ? 'Точность:' : lang === 'uk' ? 'Точність:' : 'Acc:'}{' '}
                              <strong className="font-mono text-white">{g.openingAccuracy}%</strong>
                            </span>
                            <span>
                              {lang === 'ru' ? 'Выход:' : lang === 'uk' ? 'Вихід:' : 'Exit:'}{' '}
                              <strong className="font-mono text-white">{formatEvalLabel(g.openingEvalCp, null)}</strong>
                            </span>
                            {g.eco && <span className="font-mono text-[#7c879b]">{g.eco}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {leakCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => setExpandedGameId(isExpanded ? null : g.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2e261f] px-3 py-1.5 text-xs font-black text-[#ffc58f] hover:bg-[#3a2f25]"
                          >
                            <span>
                              {leakCount}{' '}
                              {lang === 'ru' ? 'ошиб.' : lang === 'uk' ? 'помил.' : 'leaks'}
                            </span>
                            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        ) : (
                          <span className="rounded-lg bg-[#223225] px-2.5 py-1 text-xs font-black text-[#b0ec74]">
                            ✓ {lang === 'ru' ? 'Чисто' : lang === 'uk' ? 'Чисто' : 'Clean'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Expanded Opening Mistakes with MiniBoard + Save to My Puzzles */}
                    {isExpanded && g.leaks && g.leaks.length > 0 && (
                      <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-white/8 pt-3 md:grid-cols-2">
                        {g.leaks.map((lk) => {
                          const puzId = `leak-${g.id}-p${lk.ply}`;
                          const isSaved = savedPuzzleIds.has(puzId);
                          const moveNum = Math.ceil(lk.ply / 2);
                          const moveLabel =
                            lk.ply % 2 === 1 ? `${moveNum}. ${lk.playedSan}` : `${moveNum}...${lk.playedSan}`;

                          return (
                            <div
                              key={`${g.id}-${lk.ply}`}
                              className="flex items-center gap-3 rounded-xl bg-[#242934] p-3"
                            >
                              <MiniBoard fen={lk.fenBefore} orientation={g.playerSide} size={76} />
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex items-center gap-1.5">
                                  <MoveRatingBadge rating={lk.rating} size="sm" />
                                  <MoveTokenBadge san={moveLabel} side={g.playerSide} theme="dark" />
                                </div>
                                <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#cbd5e1]">
                                  <span>{lang === 'ru' ? 'Лучше:' : lang === 'uk' ? 'Краще:' : 'Best:'}</span>
                                  <MoveTokenBadge san={lk.bestSan} side={g.playerSide} theme="dark" />
                                  <span className="font-mono text-[#8d99ae]">
                                    ({formatEvalLabel(lk.evalBeforeCp, null)} → {formatEvalLabel(lk.evalAfterCp, null)})
                                  </span>
                                </p>
                                <button
                                  type="button"
                                  disabled={isSaved}
                                  onClick={() => void handleSaveLeakPuzzle(g, lk)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-black transition ${
                                    isSaved
                                      ? 'bg-[#223225] text-[#b0ec74]'
                                      : 'bg-[#2e3442] text-white hover:bg-[#3a4254]'
                                  }`}
                                >
                                  {isSaved ? (
                                    <Check className="h-3.5 w-3.5 text-[#81b64c]" strokeWidth={2.8} />
                                  ) : (
                                    <BookmarkPlus className="h-3.5 w-3.5 text-[#ffa459]" />
                                  )}
                                  <span>
                                    {isSaved
                                      ? lang === 'ru'
                                        ? 'В моих'
                                        : lang === 'uk'
                                          ? 'У моїх'
                                          : 'Saved'
                                      : lang === 'ru'
                                        ? 'В мои'
                                        : lang === 'uk'
                                          ? 'У мої'
                                          : 'Save'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
