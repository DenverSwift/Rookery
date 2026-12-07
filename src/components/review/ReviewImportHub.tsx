import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  FileUp,
  History,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SAMPLE_REVIEW_GAMES, type SampleReviewGame } from '../../data/sampleGames';
import { getCoachName } from '../../data/coaches';
import { ChessBoard } from '../chess/ChessBoard';
import { EvalBar } from '../chess/EvalBar';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { SideIcon } from '../chess/SideIcon';
import { CoachAvatar } from '../coach/CoachAvatar';
import { fetchChessComGames, fetchLichessGames, parsePgnGames, type ImportedGameRaw } from '../../engine/gameImporter';
import { buildReviewInsights } from '../../engine/reviewInsights';
import { localizeOpeningName } from '../../i18n/openingNames';
import { useAppStore } from '../../store/useAppStore';
import { INITIAL_FEN } from '../../utils/chessHelpers';
import type { EngineEval, FullGameReviewRecord, Lang, MoveRating, Side } from '../../types/chess';

type ImportSourceTab = 'chesscom' | 'lichess' | 'pgn';

type SelectedItem =
  | { kind: 'fetched'; game: ImportedGameRaw }
  | { kind: 'saved'; review: FullGameReviewRecord }
  | { kind: 'sample'; sample: SampleReviewGame };

interface BoardPreviewState {
  fen: string;
  orientation: Side;
  lastMove: { from: string; to: string } | null;
  badge: { square: string; rating: MoveRating } | null;
  evalData: EngineEval | null;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  whiteAccuracy?: number;
  blackAccuracy?: number;
}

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

function replayToPly(
  uciMoves: string[],
  targetPly?: number,
): { fen: string; lastMove: { from: string; to: string } | null } {
  const chess = new Chess();
  const limit = targetPly !== undefined ? Math.min(targetPly, uciMoves.length) : uciMoves.length;
  let lastMove: { from: string; to: string } | null = null;
  for (let i = 0; i < limit; i++) {
    const u = uciMoves[i];
    if (!u || u.length < 4) break;
    try {
      const mv = chess.move({
        from: u.slice(0, 2),
        to: u.slice(2, 4),
        promotion: u.length >= 5 ? u[4] : undefined,
      });
      if (!mv) break;
      lastMove = { from: mv.from, to: mv.to };
    } catch {
      break;
    }
  }
  return { fen: chess.fen(), lastMove };
}

function buildSamplePreview(sample: SampleReviewGame): BoardPreviewState {
  const parsed = parsePgnGames({ rawPgn: sample.pgn, source: 'pgn', maxGames: 1 })[0];
  if (!parsed) {
    return {
      fen: INITIAL_FEN,
      orientation: 'white',
      lastMove: null,
      badge: null,
      evalData: null,
      whiteName: 'White',
      blackName: 'Black',
    };
  }
  const snap = replayToPly(parsed.uciMoves, sample.previewPly);
  return {
    fen: snap.fen,
    orientation: 'white',
    lastMove: snap.lastMove,
    badge: snap.lastMove ? { square: snap.lastMove.to, rating: sample.previewRating } : null,
    evalData: {
      fen: snap.fen,
      depth: 16,
      cp: sample.previewCp,
      mate: sample.previewMate,
      bestMoveUci: '',
      pvUci: [],
    },
    whiteName: parsed.whiteName,
    blackName: parsed.blackName,
    whiteElo: parsed.whiteElo,
    blackElo: parsed.blackElo,
  };
}

function buildSavedPreview(rev: FullGameReviewRecord): BoardPreviewState {
  const keyMove =
    rev.moves.find((m) => m.rating === 'brilliant') ??
    rev.moves.find((m) => m.rating === 'blunder') ??
    rev.moves.find((m) => m.rating === 'miss') ??
    rev.moves[rev.moves.length - 1] ??
    null;

  return {
    fen: keyMove ? keyMove.fenAfter : INITIAL_FEN,
    orientation: rev.playerSide,
    lastMove: keyMove ? { from: keyMove.from, to: keyMove.to } : null,
    badge: keyMove && keyMove.rating ? { square: keyMove.to, rating: keyMove.rating } : null,
    evalData: keyMove?.evalAfter ?? null,
    whiteName: rev.whiteName,
    blackName: rev.blackName,
    whiteElo: rev.whiteElo,
    blackElo: rev.blackElo,
    whiteAccuracy: rev.completedPlies > 0 ? rev.whiteSummary.accuracy : undefined,
    blackAccuracy: rev.completedPlies > 0 ? rev.blackSummary.accuracy : undefined,
  };
}

function buildFetchedPreview(game: ImportedGameRaw): BoardPreviewState {
  const snap = replayToPly(game.uciMoves);
  return {
    fen: snap.fen,
    orientation: game.playerSide,
    lastMove: snap.lastMove,
    badge: null,
    evalData: null,
    whiteName: game.whiteName,
    blackName: game.blackName,
    whiteElo: game.whiteElo,
    blackElo: game.blackElo,
  };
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
  const { coachId } = useAppStore();
  const coachName = getCoachName(coachId, lang);

  const [sourceTab, setSourceTab] = useState<ImportSourceTab>('chesscom');
  const [chessComUser, setChessComUser] = useState(() => readStoredUser(STORAGE_CHESSCOM_USER));
  const [lichessUser, setLichessUser] = useState(() => readStoredUser(STORAGE_LICHESS_USER));
  const [pgnInput, setPgnInput] = useState('');
  const [fetchedGames, setFetchedGames] = useState<ImportedGameRaw[]>([]);
  const [fetchedOwner, setFetchedOwner] = useState('');
  const [fetching, setFetching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedItem>(() => ({
    kind: 'sample',
    sample: SAMPLE_REVIEW_GAMES[0],
  }));
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const insights = useMemo(() => buildReviewInsights(savedReviews), [savedReviews]);

  const parsedPgnGame = useMemo(() => {
    if (!pgnInput.trim()) return null;
    const list = parsePgnGames({ rawPgn: pgnInput, source: 'pgn', maxGames: 1 });
    return list[0] ?? null;
  }, [pgnInput]);

  // Keep selected item valid if a saved review is deleted
  const effectiveSelected: SelectedItem = useMemo(() => {
    if (selected.kind === 'saved') {
      const stillExists = savedReviews.find((r) => r.id === selected.review.id);
      if (stillExists) return { kind: 'saved', review: stillExists };
      return savedReviews[0]
        ? { kind: 'saved', review: savedReviews[0] }
        : { kind: 'sample', sample: SAMPLE_REVIEW_GAMES[0] };
    }
    return selected;
  }, [savedReviews, selected]);

  // Live full-scale board preview updates instantaneously when selecting games or pasting PGN
  const preview: BoardPreviewState = useMemo(() => {
    if (sourceTab === 'pgn' && parsedPgnGame) {
      return buildFetchedPreview(parsedPgnGame);
    }
    if (effectiveSelected.kind === 'fetched') {
      return buildFetchedPreview(effectiveSelected.game);
    }
    if (effectiveSelected.kind === 'saved') {
      return buildSavedPreview(effectiveSelected.review);
    }
    return buildSamplePreview(effectiveSelected.sample);
  }, [effectiveSelected, parsedPgnGame, sourceTab]);

  const topPlayer =
    preview.orientation === 'white'
      ? { side: 'black' as const, name: preview.blackName, elo: preview.blackElo, acc: preview.blackAccuracy }
      : { side: 'white' as const, name: preview.whiteName, elo: preview.whiteElo, acc: preview.whiteAccuracy };
  const bottomPlayer =
    preview.orientation === 'white'
      ? { side: 'white' as const, name: preview.whiteName, elo: preview.whiteElo, acc: preview.whiteAccuracy }
      : { side: 'black' as const, name: preview.blackName, elo: preview.blackElo, acc: preview.blackAccuracy };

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
      setFetchedOwner(username);
      if (games.length > 0) {
        setSelected({ kind: 'fetched', game: games[0] });
      } else {
        setErrorMsg(
          lang === 'ru'
            ? 'Не найдено недавних партий у этого игрока'
            : lang === 'uk'
              ? 'Не знайдено нещодавніх партій у цього гравця'
              : 'No recent standard games found for this player',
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

  const launchSample = (sample: SampleReviewGame) => {
    const parsed = parsePgnGames({ rawPgn: sample.pgn, source: 'pgn', maxGames: 1 });
    if (parsed.length > 0) {
      onStartReview(parsed[0], 'sample');
    }
  };

  const handlePrimaryLaunch = () => {
    if (sourceTab === 'pgn') {
      if (!parsedPgnGame) {
        setErrorMsg(
          lang === 'ru'
            ? 'Вставь корректный PGN (например, 1. e4 e5 2. Nf3...)'
            : lang === 'uk'
              ? 'Встав коректний PGN (наприклад, 1. e4 e5 2. Nf3...)'
              : 'Paste valid PGN moves (e.g. 1. e4 e5 2. Nf3...)',
        );
        return;
      }
      onStartReview(parsedPgnGame);
      return;
    }

    if (effectiveSelected.kind === 'saved') {
      onOpenSavedReview(effectiveSelected.review);
      return;
    }
    if (effectiveSelected.kind === 'fetched') {
      onStartReview(effectiveSelected.game);
      return;
    }
    launchSample(effectiveSelected.sample);
  };

  const primaryCtaLabel = (() => {
    if (sourceTab === 'pgn') {
      return lang === 'ru' ? 'Разобрать PGN' : lang === 'uk' ? 'Розібрати PGN' : 'Analyze PGN';
    }
    if (effectiveSelected.kind === 'saved') {
      return lang === 'ru' ? 'Открыть разбор' : lang === 'uk' ? 'Відкрити розбір' : 'Open Review';
    }
    return lang === 'ru' ? 'Разобрать партию' : lang === 'uk' ? 'Розібрати партію' : 'Start Review';
  })();

  const primaryCtaDisabled = sourceTab === 'pgn' && !parsedPgnGame;

  // Dynamic, concise 1-sentence Coach greeting (zero SaaS marketing fluff!)
  const coachText = (() => {
    if (sourceTab === 'pgn' && parsedPgnGame) {
      const mvCount = Math.ceil(parsedPgnGame.uciMoves.length / 2);
      return lang === 'ru'
        ? `Вижу партию ${parsedPgnGame.whiteName} — ${parsedPgnGame.blackName} (${mvCount} х.). Жми «Разобрать PGN» — проверю каждый ход.`
        : lang === 'uk'
          ? `Бачу партію ${parsedPgnGame.whiteName} — ${parsedPgnGame.blackName} (${mvCount} х.). Тисни «Розібрати PGN» — перевірю кожен хід.`
          : `Loaded ${parsedPgnGame.whiteName} vs ${parsedPgnGame.blackName} (${mvCount} moves). Hit Analyze PGN to inspect every move.`;
    }
    if (insights && insights.topLeaks.length > 0) {
      const leak = insights.topLeaks[0];
      const leakName = localizeOpeningName(leak.familyId, leak.familyName, lang);
      return lang === 'ru'
        ? `Средняя точность ${insights.avgAccuracy.toFixed(1)}%. Чаще всего проседает «${leakName}» — разберём свежую партию или закрепим в курсе.`
        : lang === 'uk'
          ? `Середня точність ${insights.avgAccuracy.toFixed(1)}%. Найчастіше просідає «${leakName}» — розберемо свіжу партію чи закріпимо в курсі.`
          : `Average accuracy ${insights.avgAccuracy.toFixed(1)}%. Biggest leak so far is ${leakName} — pick a game to review or drill the course.`;
    }
    return lang === 'ru'
      ? 'Выбери партию с Chess.com, Lichess или вставь PGN — покажу точность, зевки и сильнейшие продолжения.'
      : lang === 'uk'
        ? 'Вибери партію з Chess.com, Lichess або встав PGN — покажу точність, зівки й найсильніші продовження.'
        : 'Load a game from Chess.com, Lichess, or paste PGN — I will break down every blunder, miss, and best line.';
  })();

  const topLeak = insights?.topLeaks[0] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-[1540px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-5 lg:overflow-hidden">
      {/* LEFT: Full-Scale Live Board Preview + Flush EvalBar (matches active ReviewPage 1:1) */}
      <div className="flex w-full shrink-0 items-stretch justify-center gap-2.5 lg:w-auto">
        <EvalBar
          evaluation={preview.evalData}
          orientation={preview.orientation}
          className="my-[34px]"
        />

        <div className="flex w-full max-w-[600px] flex-col gap-1.5 lg:w-[min(calc(100vh-118px),calc(100vw-650px),720px)] lg:max-w-none">
          {/* Top Player Bar */}
          <div className="flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <SideIcon side={topPlayer.side} size="sm" />
              <span className="truncate text-sm font-black text-white">{topPlayer.name}</span>
              {topPlayer.elo && (
                <span className="font-mono text-xs font-bold text-[#8d99ae]">({topPlayer.elo})</span>
              )}
            </div>
            {topPlayer.acc !== undefined && (
              <span className="rounded-md bg-[#242934] px-2 py-0.5 font-mono text-xs font-black text-[#dce4f0]">
                {topPlayer.acc.toFixed(1)}%
              </span>
            )}
          </div>

          <ChessBoard
            fen={preview.fen}
            orientation={preview.orientation}
            interactive={false}
            showMaterial={false}
            lastMove={preview.lastMove}
            moveRating={preview.badge}
          />

          {/* Bottom Player Bar */}
          <div className="flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <SideIcon side={bottomPlayer.side} size="sm" />
              <span className="truncate text-sm font-black text-white">{bottomPlayer.name}</span>
              {bottomPlayer.elo && (
                <span className="font-mono text-xs font-bold text-[#8d99ae]">({bottomPlayer.elo})</span>
              )}
            </div>
            {bottomPlayer.acc !== undefined && (
              <span className="rounded-md bg-[#242934] px-2 py-0.5 font-mono text-xs font-black text-[#b0ec74]">
                {bottomPlayer.acc.toFixed(1)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT: Single-Viewport Rookery Workbench Panel (Zero AI-Slop Filler!) */}
      <section className="flex min-w-0 flex-1 flex-col rounded-2xl bg-[#242934] shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[410px] lg:max-w-[540px]">
        {/* === 1. COMPACT PANEL HEADER === */}
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-2xl border-b border-white/8 bg-[#20252f] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#c9965b] text-white shadow-[0_3px_0_#946b3b]">
              <History className="h-4.5 w-4.5" strokeWidth={2.5} />
            </span>
            <h1 className="truncate text-lg font-black tracking-tight text-white">
              {lang === 'ru' ? 'Разбор партий' : lang === 'uk' ? 'Розбір партій' : 'Game Review'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-xl bg-[#181c24] p-0.5">
              {([12, 16] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeDepth(d)}
                  className={`rounded-lg px-2 py-1 font-mono text-[11px] font-black transition ${
                    depth === d ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                  }`}
                >
                  d{d}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={lang === 'ru' ? 'Загрузить .pgn' : lang === 'uk' ? 'Завантажити .pgn' : 'Upload .pgn'}
              aria-label="Upload PGN file"
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#181c24] text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white"
            >
              <FileUp className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pgn,.txt"
              className="hidden"
              onChange={handleFileUpload}
            />
          </div>
        </div>

        {/* === 2. MAIN BODY === */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 py-3.5">
          {/* Signature Rookery Coach Speech Bubble */}
          <div className="flex shrink-0 items-start gap-3">
            <CoachAvatar mood="neutral" size="md" alt={coachName} interactive />
            <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
              <span
                className="pointer-events-none absolute top-5 -left-1.5 h-3 w-3 rotate-45 rounded-[2px] bg-white"
                aria-hidden="true"
              />
              <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">{coachText}</p>
            </div>
          </div>

          {/* Neutral Source Switcher (Green strictly reserved for bottom Primary CTA!) */}
          <div className="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-[#181c24] p-1">
            {(
              [
                { id: 'chesscom' as const, label: 'Chess.com' },
                { id: 'lichess' as const, label: 'Lichess' },
                { id: 'pgn' as const, label: 'PGN' },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSourceTab(tab.id);
                  setErrorMsg(null);
                }}
                className={`rounded-lg py-1.5 text-xs font-black transition sm:text-[13px] ${
                  sourceTab === tab.id ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {sourceTab === 'pgn' ? (
            /* === PGN PASTE MODE === */
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              <textarea
                value={pgnInput}
                onChange={(e) => {
                  setPgnInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={
                  lang === 'ru'
                    ? 'Вставь PGN партии (1. e4 e5 2. Nf3 Nc6...) или нажми иконку файла сверху'
                    : lang === 'uk'
                      ? 'Встав PGN партії (1. e4 e5 2. Nf3 Nc6...) або натисни іконку файлу зверху'
                      : 'Paste a PGN (1. e4 e5 2. Nf3 Nc6...) or click the file icon above'
                }
                className="min-h-[180px] w-full flex-1 resize-none rounded-xl border-2 border-transparent bg-[#1b1f27] p-3.5 font-mono text-xs font-semibold text-[#e2e8f0] placeholder:text-[#667289] focus:border-[#81b64c] focus:outline-none"
              />
              {errorMsg && (
                <div className="rounded-xl bg-[#362226] px-3.5 py-2 text-xs font-extrabold text-[#ffb3aa]">
                  {errorMsg}
                </div>
              )}
            </div>
          ) : (
            /* === CHESS.COM / LICHESS IMPORT + SELECTABLE GAME LIST === */
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleFetchGames();
                }}
                className="flex shrink-0 gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7c879b]" />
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
                          ? 'Никнейм на Chess.com...'
                          : lang === 'uk'
                            ? 'Нікнейм на Chess.com...'
                            : 'Chess.com username...'
                        : lang === 'ru'
                          ? 'Никнейм на Lichess...'
                          : lang === 'uk'
                            ? 'Нікнейм на Lichess...'
                            : 'Lichess username...'
                    }
                    className="w-full rounded-xl border-2 border-transparent bg-[#1b1f27] py-2.5 pr-3 pl-9 text-sm font-bold text-white placeholder:text-[#667289] focus:border-[#81b64c] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={fetching}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2e3442] px-4 py-2.5 text-xs font-black text-white transition hover:bg-[#384052] disabled:opacity-50"
                >
                  {fetching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>{lang === 'ru' ? 'Найти' : lang === 'uk' ? 'Знайти' : 'Load'}</span>
                  )}
                </button>
              </form>

              {errorMsg && (
                <div className="shrink-0 rounded-xl bg-[#362226] px-3.5 py-2 text-xs font-extrabold text-[#ffb3aa]">
                  {errorMsg}
                </div>
              )}

              {/* Scrollable Clean Selectable Rows (Zero Card Soup!) */}
              <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {fetchedGames.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between px-1 pt-0.5">
                      <span className="text-[11px] font-extrabold tracking-wide text-[#8d99ae] uppercase">
                        {fetchedOwner} · {fetchedGames.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFetchedGames([]);
                          setFetchedOwner('');
                          setSelected(
                            savedReviews[0]
                              ? { kind: 'saved', review: savedReviews[0] }
                              : { kind: 'sample', sample: SAMPLE_REVIEW_GAMES[0] },
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold text-[#8d99ae] hover:bg-[#2e3442] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                        <span>{lang === 'ru' ? 'Скрыть' : lang === 'uk' ? 'Сховати' : 'Clear'}</span>
                      </button>
                    </div>

                    {fetchedGames.map((g) => {
                      const isActive =
                        effectiveSelected.kind === 'fetched' &&
                        effectiveSelected.game.externalId === g.externalId;
                      const resBg =
                        g.result === 'win'
                          ? 'bg-[#223225] text-[#b0ec74]'
                          : g.result === 'loss'
                            ? 'bg-[#362226] text-[#ffb3aa]'
                            : 'bg-[#2a303d] text-[#cbd5e1]';
                      const resChar =
                        g.result === 'win'
                          ? lang === 'en'
                            ? 'W'
                            : 'В'
                          : g.result === 'loss'
                            ? lang === 'en'
                              ? 'L'
                              : 'П'
                            : '½';
                      const opponent = g.playerSide === 'white' ? g.blackName : g.whiteName;
                      const opponentElo = g.playerSide === 'white' ? g.blackElo : g.whiteElo;
                      const totalMoves = Math.ceil(g.uciMoves.length / 2);

                      return (
                        <button
                          key={g.externalId}
                          type="button"
                          onClick={() => setSelected({ kind: 'fetched', game: g })}
                          onDoubleClick={() => onStartReview(g)}
                          style={
                            isActive
                              ? { backgroundColor: '#222c26', boxShadow: 'inset 0 0 0 2px #81b64c' }
                              : undefined
                          }
                          className={`flex w-full shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                            isActive ? '' : 'bg-[#191d26] hover:bg-[#232937]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black ${resBg}`}
                            >
                              {resChar}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[13px] font-black text-white">
                                <span className="truncate">{opponent}</span>
                                {opponentElo && (
                                  <span className="font-mono text-[11px] font-bold text-[#8d99ae]">
                                    ({opponentElo})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8d99ae]">
                                <span>
                                  {totalMoves} {lang === 'en' ? 'mv' : 'х.'}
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
                          <SideIcon side={g.playerSide} size="sm" />
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <>
                    {/* Compact 1-line Leak Shortcut (only when user has reviewed games with a leak) */}
                    {topLeak && (
                      <button
                        type="button"
                        onClick={() => navigate(`/opening/${topLeak.familyId}?side=${topLeak.side}`)}
                        className="mb-1 flex shrink-0 items-center justify-between gap-2 rounded-xl bg-[#2a2320] px-3 py-2 text-left transition hover:bg-[#352a25]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-[#f08030]" />
                          <span className="truncate text-xs font-extrabold text-[#ffd4b0]">
                            {localizeOpeningName(topLeak.familyId, topLeak.familyName, lang)} ·{' '}
                            <span className="font-mono">{topLeak.avgAccuracy.toFixed(0)}%</span>
                          </span>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-black text-[#ffb67d]">
                          <span>{lang === 'ru' ? 'Курс' : lang === 'uk' ? 'Курс' : 'Drill'}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    )}

                    {/* Saved Recent Reviews (compact selectable rows) */}
                    {savedReviews.length > 0 && (
                      <>
                        <div className="px-1 pt-0.5 text-[11px] font-extrabold tracking-wide text-[#8d99ae] uppercase">
                          {lang === 'ru'
                            ? 'Недавние разборы'
                            : lang === 'uk'
                              ? 'Нещодавні розбори'
                              : 'Recent reviews'}
                        </div>
                        {savedReviews.slice(0, 8).map((rev) => {
                          const isActive =
                            effectiveSelected.kind === 'saved' && effectiveSelected.review.id === rev.id;
                          const famTitle = rev.familyId
                            ? localizeOpeningName(rev.familyId, rev.familyName, lang)
                            : rev.familyName;
                          return (
                            <div
                              key={rev.id}
                              style={
                                isActive
                                  ? { backgroundColor: '#222c26', boxShadow: 'inset 0 0 0 2px #81b64c' }
                                  : undefined
                              }
                              className={`group flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 transition ${
                                isActive ? '' : 'bg-[#191d26] hover:bg-[#232937]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelected({ kind: 'saved', review: rev })}
                                onDoubleClick={() => onOpenSavedReview(rev)}
                                className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                              >
                                <div className="min-w-0">
                                  <div className="truncate text-[13px] font-black text-white">
                                    {rev.whiteName} vs {rev.blackName}
                                  </div>
                                  <div className="truncate text-[11px] font-bold text-[#8d99ae]">
                                    {famTitle} · {rev.resultText}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1 font-mono text-[11px] font-black">
                                  <span className="rounded bg-[#2b3240] px-1.5 py-0.5 text-white">
                                    {rev.whiteSummary.accuracy.toFixed(0)}%
                                  </span>
                                  <span className="rounded bg-[#14171f] px-1.5 py-0.5 text-[#aeb9cc]">
                                    {rev.blackSummary.accuracy.toFixed(0)}%
                                  </span>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => onDeleteSavedReview(rev.id)}
                                className="shrink-0 rounded-lg p-1 text-[#636f85] opacity-0 transition group-hover:opacity-100 hover:bg-[#362226] hover:text-[#ffb3aa]"
                                aria-label="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </>
                    )}

                    {/* Compact Selectable Showcase Examples (hover/click previews right on the huge board!) */}
                    <div className="px-1 pt-1 text-[11px] font-extrabold tracking-wide text-[#8d99ae] uppercase">
                      {lang === 'ru'
                        ? 'Примеры партий'
                        : lang === 'uk'
                          ? 'Приклади партій'
                          : 'Sample games'}
                    </div>
                    {SAMPLE_REVIEW_GAMES.map((sample) => {
                      const isActive =
                        effectiveSelected.kind === 'sample' && effectiveSelected.sample.id === sample.id;
                      return (
                        <button
                          key={sample.id}
                          type="button"
                          onClick={() => setSelected({ kind: 'sample', sample })}
                          onDoubleClick={() => launchSample(sample)}
                          style={
                            isActive
                              ? { backgroundColor: '#222c26', boxShadow: 'inset 0 0 0 2px #81b64c' }
                              : undefined
                          }
                          className={`flex w-full shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                            isActive ? '' : 'bg-[#191d26] hover:bg-[#232937]'
                          }`}
                        >
                          <MoveRatingBadge rating={sample.previewRating} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13.5px] font-black text-white">
                              {sample.title[lang]}
                            </div>
                            <div className="truncate text-[11.5px] font-bold text-[#8d99ae]">
                              {sample.subtitle[lang]}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* === 3. SINGLE DOMINANT BOTTOM PRIMARY CTA (60/30/10 RULE) === */}
        <div className="shrink-0 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-4 py-3">
          <button
            type="button"
            disabled={primaryCtaDisabled}
            onClick={handlePrimaryLaunch}
            className="btn-tactile btn-green flex w-full items-center justify-center gap-2 rounded-xl py-3 text-[15px] font-black disabled:opacity-45"
          >
            <span>{primaryCtaLabel}</span>
            <ArrowRight className="h-4.5 w-4.5" strokeWidth={2.8} />
          </button>
        </div>
      </section>
    </div>
  );
}
