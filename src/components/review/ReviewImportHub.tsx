import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Clock,
  Copy,
  FileUp,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Sun,
  Timer,
  Trash2,
  Unlink,
  X,
  Zap,
} from 'lucide-react';
import { MiniBoard } from '../chess/MiniBoard';
import {
  fetchChessComAvatar,
  fetchChessComGames,
  fetchLichessGames,
  parsePgnGames,
  type GameTermination,
  type ImportedGameRaw,
} from '../../engine/gameImporter';
import { classifyGameOpening } from '../../engine/gameOpeningAnalyzer';
import { localizeOpeningName } from '../../i18n/openingNames';
import { INITIAL_FEN } from '../../utils/chessHelpers';
import type { FullGameReviewRecord, Lang, OpeningFamilySummary, Side } from '../../types/chess';

type AccountProvider = 'chesscom' | 'lichess';
type ScopeFilter = 'all' | 'favorites' | 'analyzed';
type TimeFilter = 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily';
type ResultFilter = 'all' | 'win' | 'loss' | 'draw';
type SortMode = 'newest' | 'oldest' | 'accuracy' | 'elo';
type ViewMode = 'grid' | 'list';
type OpenDropdown = 'result' | 'side' | 'sort' | null;

interface ConnectedAccount {
  provider: AccountProvider;
  username: string;
  avatarUrl?: string;
  syncedAt: number;
}

interface HistoryGameItem {
  id: string;
  source: 'chesscom' | 'lichess' | 'pgn';
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  playerSide: Side;
  pgnResult: '1-0' | '0-1' | '1/2-1/2' | '*';
  result: 'win' | 'draw' | 'loss';
  timeClass: 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily' | 'other';
  timeControlLabel: string;
  termination?: GameTermination;
  playedAt: number;
  totalMoves: number;
  finalFen: string;
  openingLabel: string;
  eco?: string;
  pgn: string;
  savedReview?: FullGameReviewRecord;
  rawGame?: ImportedGameRaw;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  playerAccuracy?: number;
  opponentElo: number;
  isFavorite: boolean;
}

interface ReviewImportHubProps {
  lang: Lang;
  families: OpeningFamilySummary[];
  savedReviews: FullGameReviewRecord[];
  onStartReview: (game: ImportedGameRaw) => void;
  onOpenSavedReview: (review: FullGameReviewRecord) => void;
  onDeleteSavedReview: (id: string) => void;
}

const STORAGE_ACCOUNT = 'rookery.review.account.v1';
const STORAGE_CACHED_GAMES = 'rookery.review.cachedGames.v1';
const STORAGE_FAV_IDS = 'rookery.review.favoriteIds.v1';
const STORAGE_VIEW_MODE = 'rookery.review.viewMode.v2';
const LEGACY_CHESSCOM_USER = 'rookery.review.chesscomUser';
const LEGACY_LICHESS_USER = 'rookery.review.lichessUser';

const finalFenCache = new Map<string, string>();

function computeFinalFen(cacheKey: string, uciMoves: string[]): string {
  const hit = finalFenCache.get(cacheKey);
  if (hit) return hit;
  const chess = new Chess();
  for (const u of uciMoves) {
    if (!u || u.length < 4) break;
    try {
      const mv = chess.move({
        from: u.slice(0, 2),
        to: u.slice(2, 4),
        promotion: u.length >= 5 ? u[4] : undefined,
      });
      if (!mv) break;
    } catch {
      break;
    }
  }
  const fen = chess.fen();
  finalFenCache.set(cacheKey, fen);
  return fen;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota errors */
  }
}

function normalizeTimeClass(raw?: string): HistoryGameItem['timeClass'] {
  const v = (raw ?? '').toLowerCase();
  if (v === 'bullet' || v === 'ultrabullet') return 'bullet';
  if (v === 'blitz') return 'blitz';
  if (v === 'rapid') return 'rapid';
  if (v === 'classical' || v === 'standard') return 'classical';
  if (v === 'daily' || v === 'correspondence') return 'daily';
  if (v.includes('/')) return 'daily';
  const m = v.match(/^(\d+)(?:\+(\d+))?$/);
  if (m) {
    const base = Number.parseInt(m[1], 10);
    const inc = m[2] ? Number.parseInt(m[2], 10) : 0;
    const est = base + inc * 40;
    if (est < 180) return 'bullet';
    if (est < 600) return 'blitz';
    if (est < 1800) return 'rapid';
    return 'classical';
  }
  return 'other';
}

function formatTimeControl(tc: string | undefined, timeClass: HistoryGameItem['timeClass'], lang: Lang): string {
  const minUnit = lang === 'ru' ? 'мин' : lang === 'uk' ? 'хв' : 'min';
  const dayUnit = lang === 'ru' ? 'д' : lang === 'uk' ? 'д' : 'd';
  if (tc) {
    if (tc.includes('/')) {
      const parts = tc.split('/');
      const sec = Number.parseInt(parts[1] ?? '', 10);
      if (Number.isFinite(sec) && sec >= 86400) {
        return `${Math.round(sec / 86400)} ${dayUnit}`;
      }
      return lang === 'ru' ? 'Ежеднев.' : lang === 'uk' ? 'Щоденно' : 'Daily';
    }
    const m = tc.match(/^(\d+)(?:\+(\d+))?$/);
    if (m) {
      const baseSec = Number.parseInt(m[1], 10);
      const inc = m[2] ? Number.parseInt(m[2], 10) : 0;
      const mins = Math.floor(baseSec / 60);
      const remSec = baseSec % 60;
      if (inc > 0) {
        return mins > 0 ? `${mins}+${inc}` : `${baseSec}s+${inc}`;
      }
      if (mins > 0 && remSec === 0) return `${mins} ${minUnit}`;
      if (mins > 0) return `${mins}:${String(remSec).padStart(2, '0')}`;
      return `${baseSec}s`;
    }
  }
  if (timeClass === 'bullet') return lang === 'ru' ? 'Пуля' : lang === 'uk' ? 'Куля' : 'Bullet';
  if (timeClass === 'blitz') return lang === 'ru' ? 'Блиц' : lang === 'uk' ? 'Бліц' : 'Blitz';
  if (timeClass === 'rapid') return lang === 'ru' ? 'Рапид' : lang === 'uk' ? 'Рапід' : 'Rapid';
  if (timeClass === 'classical') return lang === 'ru' ? 'Классика' : lang === 'uk' ? 'Класика' : 'Classical';
  if (timeClass === 'daily') return lang === 'ru' ? 'Ежеднев.' : lang === 'uk' ? 'Щоденно' : 'Daily';
  return 'PGN';
}

function formatTermination(term: GameTermination | undefined, lang: Lang): string {
  if (!term) return '';
  if (term === 'checkmate') return lang === 'ru' ? 'Мат' : lang === 'uk' ? 'Мат' : 'Checkmate';
  if (term === 'resignation') return lang === 'ru' ? 'Сдача' : lang === 'uk' ? 'Здача' : 'Resigned';
  if (term === 'timeout') return lang === 'ru' ? 'Время' : lang === 'uk' ? 'Час' : 'Time';
  if (term === 'abandoned') return lang === 'ru' ? 'Выход' : lang === 'uk' ? 'Покинув гру' : 'Abandoned';
  return lang === 'ru' ? 'Ничья' : lang === 'uk' ? 'Нічия' : 'Draw';
}

function formatShortDate(ms: number, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : lang === 'uk' ? 'uk-UA' : 'en-US', {
      day: 'numeric',
      month: 'short',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function formatMovesWord(count: number, lang: Lang): string {
  if (lang === 'en') return `${count} ${count === 1 ? 'move' : 'moves'}`;
  const mod10 = count % 10;
  const mod100 = count % 100;
  const form =
    mod10 === 1 && mod100 !== 11
      ? 'one'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'few'
        : 'many';
  if (lang === 'uk') {
    return `${count} ${form === 'one' ? 'хід' : form === 'few' ? 'ходи' : 'ходів'}`;
  }
  return `${count} ${form === 'one' ? 'ход' : form === 'few' ? 'хода' : 'ходов'}`;
}

function resolveResultFromPgn(pgnResult: '1-0' | '0-1' | '1/2-1/2' | '*', side: Side): 'win' | 'draw' | 'loss' {
  if (pgnResult === '1-0') return side === 'white' ? 'win' : 'loss';
  if (pgnResult === '0-1') return side === 'black' ? 'win' : 'loss';
  return 'draw';
}

function BulletIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <g transform="rotate(-45 12 12)">
        <path
          d="M13.6 8.6h2.6c2.8 0 5.1 1.5 6.1 3.4-1 1.9-3.3 3.4-6.1 3.4h-2.6V8.6Z"
          fill="currentColor"
        />
        <rect x="8.8" y="8.6" width="3.5" height="6.8" rx="0.9" fill="currentColor" />
        <path
          d="M2.2 10h4.2M3.2 14h3.2"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

function TimeClassIcon({ timeClass, className = 'h-4 w-4' }: { timeClass: HistoryGameItem['timeClass']; className?: string }) {
  if (timeClass === 'bullet') return <BulletIcon className={`${className} text-[#f0b429]`} />;
  if (timeClass === 'blitz') return <Zap className={`${className} fill-[#f7c631] text-[#f7c631]`} />;
  if (timeClass === 'rapid') return <Timer className={`${className} text-[#81b64c]`} strokeWidth={2.3} />;
  if (timeClass === 'daily') return <Sun className={`${className} text-[#f7c631]`} strokeWidth={2.3} />;
  return <Clock className={`${className} text-[#98a4b8]`} strokeWidth={2.2} />;
}

export function ReviewImportHub({
  lang,
  families,
  savedReviews,
  onStartReview,
  onOpenSavedReview,
  onDeleteSavedReview,
}: ReviewImportHubProps) {
  // Persistent account, cached fetched games, favorites, view mode (default: list!)
  const [account, setAccount] = useState<ConnectedAccount | null>(() => readJson<ConnectedAccount | null>(STORAGE_ACCOUNT, null));
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [fetchedGames, setFetchedGames] = useState<ImportedGameRaw[]>(() => readJson<ImportedGameRaw[]>(STORAGE_CACHED_GAMES, []));
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(readJson<string[]>(STORAGE_FAV_IDS, [])));
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_VIEW_MODE);
      return saved === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });

  // Sync / load state
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [fetchLimit, setFetchLimit] = useState(() => Math.min(100, Math.max(25, fetchedGames.length)));
  const [hasMoreRemote, setHasMoreRemote] = useState(
    () => fetchedGames.length >= 25 && fetchedGames.length < 100,
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters & search
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');
  const [sideFilter, setSideFilter] = useState<Side | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [openMenu, setOpenMenu] = useState<OpenDropdown>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);

  // Modals (Connect Account + Import PGN)
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [modalProvider, setModalProvider] = useState<AccountProvider>(() => account?.provider ?? 'chesscom');
  const [modalUsername, setModalUsername] = useState(() => {
    if (account?.username) return account.username;
    try {
      return localStorage.getItem(LEGACY_CHESSCOM_USER) || localStorage.getItem(LEGACY_LICHESS_USER) || '';
    } catch {
      return '';
    }
  });
  const [modalError, setModalError] = useState<string | null>(null);

  const [pgnModalOpen, setPgnModalOpen] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Persist view mode
  const handleSetViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(STORAGE_VIEW_MODE, mode);
    } catch {
      /* ignore */
    }
  };

  // Toggle favorite star
  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeJson(STORAGE_FAV_IDS, Array.from(next));
      return next;
    });
  };

  // Copy PGN
  const handleCopyPgn = async (id: string, pgn: string) => {
    try {
      await navigator.clipboard.writeText(pgn);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1600);
    } catch {
      /* ignore */
    }
  };

  // Sync account games
  const syncAccountGames = useCallback(
    async (provider: AccountProvider, username: string, limit: number, closeModalOnSuccess = false) => {
      const clean = username.trim();
      if (!clean) {
        setModalError(
          lang === 'ru'
            ? 'Введи никнейм игрока'
            : lang === 'uk'
              ? 'Введи нікнейм гравця'
              : 'Enter a username first',
        );
        return;
      }

      setSyncing(true);
      setSyncError(null);
      setModalError(null);

      try {
        const [games, avatarUrl] =
          provider === 'chesscom'
            ? await Promise.all([
                fetchChessComGames(clean, limit),
                fetchChessComAvatar(clean),
              ])
            : [await fetchLichessGames(clean, limit), undefined];

        const nextAccount: ConnectedAccount = {
          provider,
          username: clean,
          avatarUrl,
          syncedAt: Date.now(),
        };
        setAccount(nextAccount);
        setAvatarBroken(false);
        setFetchedGames(games);
        setFetchLimit(limit);
        setHasMoreRemote(games.length >= limit && limit < 100);
        writeJson(STORAGE_ACCOUNT, nextAccount);
        writeJson(STORAGE_CACHED_GAMES, games.slice(0, 100));

        if (games.length === 0) {
          const msg =
            lang === 'ru'
              ? 'У этого игрока пока нет недавних стандартных партий'
              : lang === 'uk'
                ? 'У цього гравця поки немає нещодавніх стандартних партій'
                : 'No recent standard games found for this player';
          if (closeModalOnSuccess) setModalError(msg);
          else setSyncError(msg);
        } else if (closeModalOnSuccess) {
          setAccountModalOpen(false);
        }
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        const msg =
          code === 'USER_NOT_FOUND'
            ? lang === 'ru'
              ? `Игрок «${clean}» не найден`
              : lang === 'uk'
                ? `Гравця «${clean}» не знайдено`
                : `Player "${clean}" was not found`
            : lang === 'ru'
              ? 'Не удалось загрузить партии — проверь ник или подключение'
              : lang === 'uk'
                ? 'Не вдалося завантажити партії — перевір нік або інтернет'
                : 'Could not load games — check username or connection';
        if (closeModalOnSuccess) setModalError(msg);
        else setSyncError(msg);
      } finally {
        setSyncing(false);
      }
    },
    [lang],
  );

  // Disconnect account
  const handleDisconnectAccount = () => {
    setAccount(null);
    setFetchedGames([]);
    setFetchLimit(25);
    setHasMoreRemote(false);
    setSyncError(null);
    setModalError(null);
    setAccountModalOpen(false);
    try {
      localStorage.removeItem(STORAGE_ACCOUNT);
      localStorage.removeItem(STORAGE_CACHED_GAMES);
    } catch {
      /* ignore */
    }
  };

  // Close modals on Escape
  useEffect(() => {
    if (!accountModalOpen && !pgnModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountModalOpen(false);
        setPgnModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accountModalOpen, pgnModalOpen]);

  // Backfill Chess.com player avatar automatically for already-connected accounts
  useEffect(() => {
    if (!account || account.provider !== 'chesscom' || account.avatarUrl) return;
    let cancelled = false;
    void fetchChessComAvatar(account.username).then((url) => {
      if (cancelled || !url) return;
      setAccount((prev) => {
        if (!prev || prev.provider !== 'chesscom' || prev.username !== account.username) return prev;
        const updated: ConnectedAccount = { ...prev, avatarUrl: url };
        writeJson(STORAGE_ACCOUNT, updated);
        return updated;
      });
      setAvatarBroken(false);
    });
    return () => {
      cancelled = true;
    };
  }, [account]);

  // Close filter/sort dropdowns on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  // Parsed PGN preview inside modal
  const parsedModalPgns = useMemo(() => {
    if (!pgnInput.trim()) return [];
    return parsePgnGames({ rawPgn: pgnInput, source: 'pgn', maxGames: 20 });
  }, [pgnInput]);

  const handlePgnFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setPgnInput(text);
      setPgnError(null);
      setPgnModalOpen(true);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddPgnsToHistory = () => {
    if (parsedModalPgns.length === 0) return;
    setFetchedGames((prev) => {
      const existingIds = new Set(prev.map((g) => g.externalId));
      const fresh = parsedModalPgns.filter((g) => !existingIds.has(g.externalId));
      const merged = [...fresh, ...prev].slice(0, 60);
      writeJson(STORAGE_CACHED_GAMES, merged);
      return merged;
    });
    setPgnInput('');
    setPgnError(null);
    setPgnModalOpen(false);
  };

  const handleLaunchPgn = () => {
    if (parsedModalPgns.length === 0) {
      setPgnError(
        lang === 'ru'
          ? 'Вставь корректный PGN (например, 1. e4 e5 2. Nf3 Nc6...)'
          : lang === 'uk'
            ? 'Встав коректний PGN (наприклад, 1. e4 e5 2. Nf3 Nc6...)'
            : 'Paste valid PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6...)',
      );
      return;
    }
    setPgnModalOpen(false);
    setPgnError(null);
    onStartReview(parsedModalPgns[0]);
  };

  // Merge saved reviews + fetched account games into a single deduplicated history feed
  const allItems: HistoryGameItem[] = useMemo(() => {
    const reviewByExternal = new Map<string, FullGameReviewRecord>();
    const realSavedReviews = savedReviews.filter((r) => r.source !== 'sample');
    for (const r of realSavedReviews) {
      if (r.externalId) reviewByExternal.set(r.externalId, r);
    }

    const usedReviewIds = new Set<string>();
    const items: HistoryGameItem[] = [];

    // 1. Fetched account games (enriched with saved review accuracy if already analyzed!)
    for (const g of fetchedGames) {
      const matchedRev = reviewByExternal.get(g.externalId);
      if (matchedRev) usedReviewIds.add(matchedRev.id);

      const id = g.externalId;
      const timeClass = normalizeTimeClass(g.timeClass ?? g.timeControl);
      const timeControlLabel = formatTimeControl(g.timeControl ?? g.timeClass, timeClass, lang);
      const finalFen = matchedRev?.moves.length
        ? matchedRev.moves[matchedRev.moves.length - 1].fenAfter
        : computeFinalFen(id, g.uciMoves);

      let openingLabel = '';
      const eco = g.eco ?? matchedRev?.eco;
      if (matchedRev?.familyId) {
        openingLabel = localizeOpeningName(matchedRev.familyId, matchedRev.familyName, lang);
      } else if (families.length > 0) {
        const cls = classifyGameOpening(g.uciMoves, families);
        if (cls.familyId) {
          openingLabel = localizeOpeningName(cls.familyId, cls.familyName, lang);
        }
      }
      if (!openingLabel) {
        openingLabel =
          matchedRev?.familyName ||
          g.openingHeader ||
          (lang === 'ru' ? 'Партия' : lang === 'uk' ? 'Партія' : 'Standard Game');
      }

      const whiteAccuracy = matchedRev && matchedRev.completedPlies > 0 ? matchedRev.whiteSummary.accuracy : undefined;
      const blackAccuracy = matchedRev && matchedRev.completedPlies > 0 ? matchedRev.blackSummary.accuracy : undefined;
      const playerAccuracy = g.playerSide === 'white' ? whiteAccuracy : blackAccuracy;

      items.push({
        id,
        source: g.source,
        whiteName: g.whiteName,
        blackName: g.blackName,
        whiteElo: g.whiteElo,
        blackElo: g.blackElo,
        playerSide: g.playerSide,
        pgnResult: g.pgnResult,
        result: g.result,
        timeClass,
        timeControlLabel,
        termination: g.termination,
        playedAt: g.playedAt,
        totalMoves: Math.max(1, Math.ceil(g.uciMoves.length / 2)),
        finalFen,
        openingLabel,
        eco,
        pgn: g.pgn,
        savedReview: matchedRev,
        rawGame: g,
        whiteAccuracy,
        blackAccuracy,
        playerAccuracy,
        opponentElo: (g.playerSide === 'white' ? g.blackElo : g.whiteElo) ?? 0,
        isFavorite: favoriteIds.has(id),
      });
    }

    // 2. Saved reviews not present in current fetched batch (e.g. PGN imports or older synced games)
    for (const rev of realSavedReviews) {
      if (usedReviewIds.has(rev.id)) continue;
      const id = rev.externalId || rev.id;
      const timeClass = normalizeTimeClass(rev.timeClass);
      const timeControlLabel = formatTimeControl(rev.timeClass, timeClass, lang);
      const finalFen = rev.moves.length ? rev.moves[rev.moves.length - 1].fenAfter : INITIAL_FEN;
      const openingLabel = rev.familyId
        ? localizeOpeningName(rev.familyId, rev.familyName, lang)
        : rev.familyName;
      const whiteAccuracy = rev.completedPlies > 0 ? rev.whiteSummary.accuracy : undefined;
      const blackAccuracy = rev.completedPlies > 0 ? rev.blackSummary.accuracy : undefined;
      const playerAccuracy = rev.playerSide === 'white' ? whiteAccuracy : blackAccuracy;
      const lastSan = rev.moves[rev.moves.length - 1]?.san;

      items.push({
        id,
        source: rev.source === 'chesscom' || rev.source === 'lichess' ? rev.source : 'pgn',
        whiteName: rev.whiteName,
        blackName: rev.blackName,
        whiteElo: rev.whiteElo,
        blackElo: rev.blackElo,
        playerSide: rev.playerSide,
        pgnResult: rev.resultText,
        result: resolveResultFromPgn(rev.resultText, rev.playerSide),
        timeClass,
        timeControlLabel,
        termination: lastSan?.endsWith('#') ? 'checkmate' : rev.resultText === '1/2-1/2' ? 'draw' : undefined,
        playedAt: rev.playedAt || rev.analyzedAt,
        totalMoves: Math.max(1, Math.ceil((rev.totalPlies || rev.moves.length) / 2)),
        finalFen,
        openingLabel,
        eco: rev.eco,
        pgn: rev.pgn,
        savedReview: rev,
        whiteAccuracy,
        blackAccuracy,
        playerAccuracy,
        opponentElo: (rev.playerSide === 'white' ? rev.blackElo : rev.whiteElo) ?? 0,
        isFavorite: favoriteIds.has(id),
      });
    }

    return items;
  }, [families, favoriteIds, fetchedGames, lang, savedReviews]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (scope === 'favorites' && !item.isFavorite) return false;
      if (scope === 'analyzed' && !item.savedReview) return false;
      if (timeFilter !== 'all' && item.timeClass !== timeFilter) return false;
      if (resultFilter !== 'all' && item.result !== resultFilter) return false;
      if (sideFilter !== 'all' && item.playerSide !== sideFilter) return false;
      if (q) {
        const hay = `${item.whiteName} ${item.blackName} ${item.openingLabel} ${item.eco ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'oldest') return a.playedAt - b.playedAt;
      if (sortMode === 'accuracy') {
        const aa = a.playerAccuracy ?? -1;
        const ba = b.playerAccuracy ?? -1;
        if (ba !== aa) return ba - aa;
        return b.playedAt - a.playedAt;
      }
      if (sortMode === 'elo') {
        if (b.opponentElo !== a.opponentElo) return b.opponentElo - a.opponentElo;
        return b.playedAt - a.playedAt;
      }
      return b.playedAt - a.playedAt;
    });
  }, [allItems, resultFilter, scope, search, sideFilter, sortMode, timeFilter]);

  const hasActiveFilters =
    scope !== 'all' || timeFilter !== 'all' || resultFilter !== 'all' || sideFilter !== 'all' || search.trim() !== '';

  const clearFilters = () => {
    setScope('all');
    setTimeFilter('all');
    setResultFilter('all');
    setSideFilter('all');
    setSearch('');
  };

  const sortOptions: Array<{ id: SortMode; shortLabel: string; fullLabel: string }> = [
    {
      id: 'newest',
      shortLabel: lang === 'ru' ? 'Новые' : lang === 'uk' ? 'Нові' : 'Newest',
      fullLabel: lang === 'ru' ? 'Сначала новые' : lang === 'uk' ? 'Спочатку нові' : 'Newest first',
    },
    {
      id: 'oldest',
      shortLabel: lang === 'ru' ? 'Старые' : lang === 'uk' ? 'Давні' : 'Oldest',
      fullLabel: lang === 'ru' ? 'Сначала старые' : lang === 'uk' ? 'Спочатку давні' : 'Oldest first',
    },
    {
      id: 'accuracy',
      shortLabel: lang === 'ru' ? 'Точность' : lang === 'uk' ? 'Точність' : 'Accuracy',
      fullLabel: lang === 'ru' ? 'По точности' : lang === 'uk' ? 'За точністю' : 'By accuracy',
    },
    {
      id: 'elo',
      shortLabel: lang === 'ru' ? 'Рейтинг' : lang === 'uk' ? 'Рейтинг' : 'Rating',
      fullLabel: lang === 'ru' ? 'По рейтингу' : lang === 'uk' ? 'За рейтингом' : 'By rating',
    },
  ];
  const activeSortOption = sortOptions.find((o) => o.id === sortMode) ?? sortOptions[0];

  const resultOptions: Array<{
    id: ResultFilter;
    label: string;
    shortLabel: string;
    dotCls?: string;
    activeTextCls: string;
  }> = [
    {
      id: 'all',
      label: lang === 'ru' ? 'Все итоги' : lang === 'uk' ? 'Усі підсумки' : 'All results',
      shortLabel: lang === 'ru' ? 'Итог' : lang === 'uk' ? 'Підсумок' : 'Result',
      activeTextCls: 'text-[#dce4f0]',
    },
    {
      id: 'win',
      label: lang === 'ru' ? 'Победы' : lang === 'uk' ? 'Перемоги' : 'Wins',
      shortLabel: lang === 'ru' ? 'Победы' : lang === 'uk' ? 'Перемоги' : 'Wins',
      dotCls: 'bg-[#81b64c]',
      activeTextCls: 'text-[#b0ec74]',
    },
    {
      id: 'loss',
      label: lang === 'ru' ? 'Поражения' : lang === 'uk' ? 'Поразки' : 'Losses',
      shortLabel: lang === 'ru' ? 'Поражения' : lang === 'uk' ? 'Поразки' : 'Losses',
      dotCls: 'bg-[#e05246]',
      activeTextCls: 'text-[#ffb3aa]',
    },
    {
      id: 'draw',
      label: lang === 'ru' ? 'Ничьи' : lang === 'uk' ? 'Нічиї' : 'Draws',
      shortLabel: lang === 'ru' ? 'Ничьи' : lang === 'uk' ? 'Нічиї' : 'Draws',
      dotCls: 'bg-[#8d99ae]',
      activeTextCls: 'text-white',
    },
  ];
  const activeResultOption = resultOptions.find((o) => o.id === resultFilter) ?? resultOptions[0];

  const sideOptions: Array<{ id: Side | 'all'; label: string; shortLabel: string }> = [
    {
      id: 'all',
      label: lang === 'ru' ? 'Любой цвет' : lang === 'uk' ? 'Будь-який колір' : 'Any color',
      shortLabel: lang === 'ru' ? 'Цвет' : lang === 'uk' ? 'Колір' : 'Color',
    },
    {
      id: 'white',
      label: lang === 'ru' ? 'Белые' : lang === 'uk' ? 'Білі' : 'White',
      shortLabel: lang === 'ru' ? 'Белые' : lang === 'uk' ? 'Білі' : 'White',
    },
    {
      id: 'black',
      label: lang === 'ru' ? 'Чёрные' : lang === 'uk' ? 'Чорні' : 'Black',
      shortLabel: lang === 'ru' ? 'Чёрные' : lang === 'uk' ? 'Чорні' : 'Black',
    },
  ];
  const activeSideOption = sideOptions.find((o) => o.id === sideFilter) ?? sideOptions[0];

  const handleAnalyzeItem = (item: HistoryGameItem, forceReanalyze = false) => {
    if (item.savedReview && !forceReanalyze) {
      onOpenSavedReview(item.savedReview);
      return;
    }
    if (item.rawGame) {
      onStartReview(item.rawGame);
      return;
    }
    if (item.savedReview) {
      const parsed = parsePgnGames({
        rawPgn: item.savedReview.pgn,
        source: item.source,
        defaultSide: item.playerSide,
        maxGames: 1,
      });
      if (parsed.length > 0) {
        onStartReview(parsed[0]);
      }
    }
  };

  const openAccountModal = () => {
    setModalProvider(account?.provider ?? 'chesscom');
    setModalUsername(account?.username ?? modalUsername);
    setModalError(null);
    setAccountModalOpen(true);
  };

  const analyzeBtnLabel = lang === 'ru' ? 'Анализировать' : lang === 'uk' ? 'Аналізувати' : 'Analyze';
  const openBtnLabel = lang === 'ru' ? 'Открыть' : lang === 'uk' ? 'Відкрити' : 'Open';
  const pageTitle = lang === 'ru' ? 'Анализ' : lang === 'uk' ? 'Аналіз' : 'Analysis';

  const scoreTexts = (pgnResult: HistoryGameItem['pgnResult']) => {
    if (pgnResult === '1-0') return { w: '1', b: '0' };
    if (pgnResult === '0-1') return { w: '0', b: '1' };
    if (pgnResult === '1/2-1/2') return { w: '½', b: '½' };
    return { w: '·', b: '·' };
  };

  const resultBadge = (res: HistoryGameItem['result']) => {
    if (res === 'win') {
      return {
        bg: 'bg-[#81b64c] text-white',
        bar: 'bg-[#81b64c]',
        sym: '+',
        label: lang === 'ru' ? 'Победа' : lang === 'uk' ? 'Перемога' : 'Win',
      };
    }
    if (res === 'loss') {
      return {
        bg: 'bg-[#e05246] text-white',
        bar: 'bg-[#e05246]',
        sym: '−',
        label: lang === 'ru' ? 'Поражение' : lang === 'uk' ? 'Поразка' : 'Loss',
      };
    }
    return {
      bg: 'bg-[#566278] text-white',
      bar: 'bg-[#566278]',
      sym: '=',
      label: lang === 'ru' ? 'Ничья' : lang === 'uk' ? 'Нічия' : 'Draw',
    };
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-136px)] max-w-[1480px] flex-col px-4 py-6 sm:px-7 md:min-h-screen">
      {/* Hidden .pgn file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pgn,.txt"
        className="hidden"
        onChange={handlePgnFilePick}
      />

      {/* === 1. UNIFORM-HEIGHT HEADER (ALL Controls Exact h-10 = 40px, Icons 16px) === */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[32px] leading-none font-black tracking-tight text-white">
            {pageTitle}
          </h1>

          {account && (
            <div className="inline-flex h-10 items-center gap-1 rounded-xl bg-[#242934] p-1 pl-1.5">
              <button
                type="button"
                onClick={openAccountModal}
                className="inline-flex h-8 items-center gap-2.5 rounded-lg pr-2 text-[13.5px] font-bold text-[#dce4f0] transition hover:text-white"
                title={
                  lang === 'ru'
                    ? 'Сменить или отключить аккаунт'
                    : lang === 'uk'
                      ? 'Змінити або відключити акаунт'
                      : 'Switch or disconnect account'
                }
              >
                {account.avatarUrl && !avatarBroken ? (
                  <img
                    src={account.avatarUrl}
                    alt={account.username}
                    onError={() => setAvatarBroken(true)}
                    className="h-7 w-7 shrink-0 rounded-lg bg-[#1b1f27] object-cover"
                  />
                ) : (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#323949] text-xs font-black text-white uppercase"
                    aria-hidden="true"
                  >
                    {account.username.slice(0, 1)}
                  </span>
                )}
                <span className="font-black text-white">{account.username}</span>
                <span className="text-xs font-bold text-[#7c879b]">
                  {account.provider === 'chesscom' ? 'Chess.com' : 'Lichess'}
                </span>
              </button>
              <span className="h-4 w-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                disabled={syncing}
                onClick={() => void syncAccountGames(account.provider, account.username, fetchLimit)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white disabled:opacity-50"
                title={lang === 'ru' ? 'Обновить партии' : lang === 'uk' ? 'Оновити партії' : 'Sync games'}
                aria-label="Sync games"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}
        </div>

        {allItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative h-10 min-w-[210px] flex-1 sm:w-[260px] sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8d99ae]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'ru'
                    ? 'Соперник или дебют...'
                    : lang === 'uk'
                      ? 'Суперник або дебют...'
                      : 'Opponent or opening...'
                }
                className="h-10 w-full rounded-xl bg-[#242934] pr-9 pl-10 text-[13px] font-bold text-white placeholder:text-[#7c879b] focus:ring-2 focus:ring-[#81b64c] focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#98a4b8] hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setPgnError(null);
                setPgnModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#242934] px-3.5 text-[13px] font-extrabold text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
            >
              <Plus className="h-4 w-4" strokeWidth={2.6} />
              <span>PGN</span>
            </button>

            {!account && (
              <button
                type="button"
                onClick={openAccountModal}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#81b64c] px-4 text-[13px] font-black text-white transition hover:bg-[#73a640]"
              >
                <Link2 className="h-4 w-4" strokeWidth={2.5} />
                <span>
                  {lang === 'ru' ? 'Аккаунт' : lang === 'uk' ? 'Акаунт' : 'Account'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sync error banner (borderless opaque danger tint) */}
      {syncError && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-[#362226] px-4 py-2.5 text-xs font-extrabold text-[#ffb3aa]">
          <span>{syncError}</span>
          <button
            type="button"
            onClick={() => setSyncError(null)}
            className="rounded-lg p-1 hover:bg-black/20"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* === 2. SINGLE-LINE CONTROL BAR (ALL Controls Exact h-9 = 36px, Clean Icons & Dropdowns) === */}
      {allItems.length > 0 && (
        <div
          ref={filterBarRef}
          className="mb-5 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-2">
            {/* Primary Scope Tabs: Все | ★ | Разобранные (Zero noisy counters!) */}
            <div className="inline-flex h-9 items-center gap-0.5 rounded-xl bg-[#242934] p-1">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`inline-flex h-7 items-center rounded-lg px-3 text-[13px] font-extrabold transition ${
                  scope === 'all' ? 'bg-[#81b64c] text-white' : 'text-[#98a4b8] hover:text-white'
                }`}
              >
                {lang === 'ru' ? 'Все' : lang === 'uk' ? 'Усі' : 'All'}
              </button>

              <button
                type="button"
                onClick={() => setScope((cur) => (cur === 'favorites' ? 'all' : 'favorites'))}
                className={`inline-flex h-7 w-8 items-center justify-center rounded-lg transition ${
                  scope === 'favorites'
                    ? 'bg-[#81b64c] text-white'
                    : 'text-[#98a4b8] hover:text-[#f7c631]'
                }`}
                title={lang === 'ru' ? 'Избранные' : lang === 'uk' ? 'Улюблені' : 'Favorites'}
                aria-label="Favorites"
              >
                <Star className={`h-4 w-4 ${scope === 'favorites' ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => setScope((cur) => (cur === 'analyzed' ? 'all' : 'analyzed'))}
                className={`inline-flex h-7 items-center rounded-lg px-3 text-[13px] font-extrabold transition ${
                  scope === 'analyzed' ? 'bg-[#81b64c] text-white' : 'text-[#98a4b8] hover:text-white'
                }`}
              >
                {lang === 'ru' ? 'Разобранные' : lang === 'uk' ? 'Розібрані' : 'Reviewed'}
              </button>
            </div>

            {/* Time Control Icons (Chess.com-matched: 45° Bullet, Solid Bolt Blitz, Green Rapid, Sun Daily, Clock Classical) */}
            <div className="inline-flex h-9 items-center gap-0.5 rounded-xl bg-[#242934] p-1">
              {(
                [
                  {
                    id: 'bullet' as const,
                    title: lang === 'ru' ? 'Пуля' : lang === 'uk' ? 'Куля' : 'Bullet',
                    colorCls: 'text-[#f0b429]',
                    icon: <BulletIcon className="h-[18px] w-[18px]" />,
                  },
                  {
                    id: 'blitz' as const,
                    title: lang === 'ru' ? 'Блиц' : lang === 'uk' ? 'Бліц' : 'Blitz',
                    colorCls: 'text-[#f7c631]',
                    icon: <Zap className="h-4 w-4 fill-current" />,
                  },
                  {
                    id: 'rapid' as const,
                    title: lang === 'ru' ? 'Рапид' : lang === 'uk' ? 'Рапід' : 'Rapid',
                    colorCls: 'text-[#81b64c]',
                    icon: <Timer className="h-4 w-4" strokeWidth={2.3} />,
                  },
                  {
                    id: 'daily' as const,
                    title: lang === 'ru' ? 'Ежедневные' : lang === 'uk' ? 'Щоденно' : 'Daily',
                    colorCls: 'text-[#f7c631]',
                    icon: <Sun className="h-4 w-4" strokeWidth={2.3} />,
                  },
                  {
                    id: 'classical' as const,
                    title: lang === 'ru' ? 'Классика' : lang === 'uk' ? 'Класика' : 'Classical',
                    colorCls: 'text-[#aeb9cc]',
                    icon: <Clock className="h-4 w-4" strokeWidth={2.2} />,
                  },
                ] as const
              ).map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setTimeFilter((cur) => (cur === tc.id ? 'all' : tc.id))}
                  className={`flex h-7 w-8 items-center justify-center rounded-lg transition ${tc.colorCls} ${
                    timeFilter === tc.id
                      ? 'bg-[#323949] opacity-100'
                      : 'opacity-70 hover:bg-[#2b3140] hover:opacity-100'
                  }`}
                  title={tc.title}
                  aria-label={tc.title}
                  aria-pressed={timeFilter === tc.id}
                >
                  {tc.icon}
                </button>
              ))}
            </div>

            {/* Result Filter Dropdown (Clean popover — zero ugly ASCII + - =) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'result' ? null : 'result'))}
                className={`inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-extrabold transition ${
                  resultFilter !== 'all'
                    ? `bg-[#2c3342] ${activeResultOption.activeTextCls}`
                    : 'bg-[#242934] text-[#cbd5e1] hover:bg-[#2e3442] hover:text-white'
                }`}
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'result'}
              >
                {activeResultOption.dotCls && (
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${activeResultOption.dotCls}`} aria-hidden="true" />
                )}
                <span>{activeResultOption.shortLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#8d99ae] transition-transform ${
                    openMenu === 'result' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openMenu === 'result' && (
                <div
                  role="listbox"
                  className="absolute top-[calc(100%+6px)] left-0 z-30 w-44 rounded-xl bg-[#242934] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  {resultOptions.map((opt) => {
                    const selected = resultFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setResultFilter(opt.id);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-extrabold transition ${
                          selected
                            ? 'bg-[#323949] text-white'
                            : 'text-[#aeb9cc] hover:bg-[#2b3140] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${opt.dotCls ?? 'bg-[#4b566d]'}`}
                            aria-hidden="true"
                          />
                          <span>{opt.label}</span>
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#81b64c]" strokeWidth={2.8} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Side / Color Filter Dropdown (Clean white/black squares — zero blurry tiny kings!) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'side' ? null : 'side'))}
                className={`inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-extrabold transition ${
                  sideFilter !== 'all'
                    ? 'bg-[#2c3342] text-white'
                    : 'bg-[#242934] text-[#cbd5e1] hover:bg-[#2e3442] hover:text-white'
                }`}
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'side'}
              >
                {sideFilter !== 'all' && (
                  <span
                    className={`h-3 w-3 shrink-0 rounded-[3px] ${
                      sideFilter === 'white' ? 'bg-[#eef2f7]' : 'bg-[#3c4659] ring-1 ring-white/30'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{activeSideOption.shortLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#8d99ae] transition-transform ${
                    openMenu === 'side' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openMenu === 'side' && (
                <div
                  role="listbox"
                  className="absolute top-[calc(100%+6px)] left-0 z-30 w-40 rounded-xl bg-[#242934] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  {sideOptions.map((opt) => {
                    const selected = sideFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setSideFilter(opt.id);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-extrabold transition ${
                          selected
                            ? 'bg-[#323949] text-white'
                            : 'text-[#aeb9cc] hover:bg-[#2b3140] hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {opt.id === 'white' ? (
                            <span className="h-3 w-3 shrink-0 rounded-[3px] bg-[#eef2f7]" aria-hidden="true" />
                          ) : opt.id === 'black' ? (
                            <span className="h-3 w-3 shrink-0 rounded-[3px] bg-[#3c4659] ring-1 ring-white/30" aria-hidden="true" />
                          ) : (
                            <span className="h-3 w-3 shrink-0 rounded-[3px] bg-gradient-to-br from-[#eef2f7] from-50% to-[#3c4659] to-50%" aria-hidden="true" />
                          )}
                          <span>{opt.label}</span>
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#81b64c]" strokeWidth={2.8} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Reset All Filters Icon Button (Only when active) */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#242934] text-[#98a4b8] transition hover:bg-[#362226] hover:text-[#ffb3aa]"
                title={lang === 'ru' ? 'Сбросить фильтры' : lang === 'uk' ? 'Скинути фільтри' : 'Reset filters'}
                aria-label="Reset filters"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Right: Clean Sort Dropdown + List (Default!) / Grid Switcher */}
          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'sort' ? null : 'sort'))}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#242934] px-3 text-[13px] font-extrabold text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'sort'}
              >
                <ArrowUpDown className="h-4 w-4 text-[#81b64c]" />
                <span>{activeSortOption.shortLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#8d99ae] transition-transform ${
                    openMenu === 'sort' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openMenu === 'sort' && (
                <div
                  role="listbox"
                  className="absolute top-[calc(100%+6px)] right-0 z-30 w-44 rounded-xl bg-[#242934] p-1 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  {sortOptions.map((opt) => {
                    const selected = sortMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setSortMode(opt.id);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-extrabold transition ${
                          selected
                            ? 'bg-[#323949] text-white'
                            : 'text-[#aeb9cc] hover:bg-[#2b3140] hover:text-white'
                        }`}
                      >
                        <span>{opt.fullLabel}</span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#81b64c]" strokeWidth={2.8} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="inline-flex h-9 items-center gap-0.5 rounded-xl bg-[#242934] p-1">
              <button
                type="button"
                onClick={() => handleSetViewMode('list')}
                className={`flex h-7 w-8 items-center justify-center rounded-lg transition ${
                  viewMode === 'list' ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                }`}
                title={lang === 'ru' ? 'Список' : lang === 'uk' ? 'Список' : 'List'}
                aria-label="List view"
              >
                <ListIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('grid')}
                className={`flex h-7 w-8 items-center justify-center rounded-lg transition ${
                  viewMode === 'grid' ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                }`}
                title={lang === 'ru' ? 'Карточки' : lang === 'uk' ? 'Картки' : 'Grid'}
                aria-label="Grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === 3. MAIN CONTENT: Honest Variant 3 Empty State | Mini-Board Cards Grid | Chess.com Clean Rows === */}
      {allItems.length === 0 ? (
        <div className="relative flex min-h-[420px] flex-1 items-center justify-center overflow-hidden rounded-2xl bg-[#1f242e] p-6 sm:p-8">
          {/* Calm ghost silhouettes of Variant 3 Mini-Board cards (zero fake games!) */}
          <div
            className="pointer-events-none grid w-full max-w-[1060px] grid-cols-1 gap-4 opacity-40 md:grid-cols-2"
            aria-hidden="true"
          >
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3.5 rounded-2xl bg-[#282e3b] p-4">
                <div className="h-[82px] w-[82px] shrink-0 rounded-xl bg-[#343c4e]" />
                <div className="flex flex-1 flex-col gap-2.5">
                  <div className="h-3 w-3/4 rounded-md bg-[#3c4559]" />
                  <div className="h-3 w-1/2 rounded-md bg-[#343c4e]" />
                  <div className="mt-1 flex items-center justify-between">
                    <div className="h-2.5 w-1/3 rounded-md bg-[#343c4e]" />
                    <div className="h-6 w-24 rounded-lg bg-[#3c4559]" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Centered Empty State Callout (soft radial backing keeps silhouettes crisp around edges) */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
            style={{
              background:
                'radial-gradient(ellipse 68% 72% at 50% 50%, rgba(27,31,39,0.92) 0%, rgba(27,31,39,0.58) 62%, rgba(27,31,39,0.28) 100%)',
            }}
          >
            <h2 className="text-xl font-black tracking-tight text-white sm:text-2xl">
              {lang === 'ru'
                ? 'Подключи Chess.com или Lichess'
                : lang === 'uk'
                  ? 'Підключи Chess.com або Lichess'
                  : 'Connect Chess.com or Lichess'}
            </h2>
            <p className="mt-2 max-w-md text-sm font-semibold text-[#98a4b8]">
              {lang === 'ru'
                ? 'Твои последние партии появятся здесь с мини-досками, точностью и фильтрами — или загрузи PGN вручную.'
                : lang === 'uk'
                  ? 'Твої останні партії зʼявляться тут із міні-дошками, точністю та фільтрами — або завантаж PGN вручну.'
                  : 'Your recent games will appear here with mini-boards, accuracy, and filters — or import a PGN manually.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openAccountModal}
                className="btn-tactile btn-green inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-black"
              >
                <Link2 className="h-4 w-4" strokeWidth={2.6} />
                <span>
                  {lang === 'ru' ? 'Подключить аккаунт' : lang === 'uk' ? 'Підключити акаунт' : 'Connect account'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPgnError(null);
                  setPgnModalOpen(true);
                }}
                className="btn-tactile btn-slate inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-black"
              >
                <Plus className="h-4 w-4" strokeWidth={2.8} />
                <span>{lang === 'ru' ? 'Вставить PGN' : lang === 'uk' ? 'Вставити PGN' : 'Paste PGN'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold text-[#98a4b8] transition hover:bg-[#242934] hover:text-white"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>
                {lang === 'ru' ? 'Загрузить файл .pgn' : lang === 'uk' ? 'Завантажити файл .pgn' : 'Upload .pgn file'}
              </span>
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex min-h-[360px] flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-[#242934] px-6 py-14 text-center">
          <p className="text-base font-black text-white">
            {lang === 'ru'
              ? 'По выбранным фильтрам партий не найдено'
              : lang === 'uk'
                ? 'За вибраними фільтрами партій не знайдено'
                : 'No games match these filters'}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="btn-tactile btn-slate rounded-xl px-4 py-2 text-xs font-black"
          >
            {lang === 'ru' ? 'Сбросить фильтры' : lang === 'uk' ? 'Скинути фільтри' : 'Reset filters'}
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* === SPACIOUS 2-COLUMN MINI-BOARD CARDS GRID (Readable 15px / 13px Typography) === */
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredItems.map((item) => {
            const scores = scoreTexts(item.pgnResult);
            const badge = resultBadge(item.result);
            const termLabel = formatTermination(item.termination, lang);
            const isAnalyzed = Boolean(item.savedReview);

            return (
              <div
                key={item.id}
                onClick={() => handleAnalyzeItem(item)}
                className="group relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-2xl bg-[#242934] p-4 pl-5 shadow-[0_4px_14px_rgba(0,0,0,0.22)] transition hover:bg-[#2a303e]"
              >
                <span className={`absolute inset-y-0 left-0 w-1 ${badge.bar}`} aria-hidden="true" />
                <MiniBoard fen={item.finalFen} orientation={item.playerSide} size={104} />

                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  {/* Stacked Players + Score + Result Badge */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 text-[15px] leading-snug">
                        <span className="h-3 w-3 shrink-0 rounded-[3px] bg-[#eef2f7]" aria-hidden="true" />
                        <span
                          className={`truncate ${
                            item.playerSide === 'white' ? 'font-black text-white' : 'font-bold text-[#cbd5e1]'
                          }`}
                        >
                          {item.whiteName}
                        </span>
                        {item.whiteElo && (
                          <span className="shrink-0 font-mono text-[13px] font-bold text-[#8d99ae]">
                            ({item.whiteElo})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[15px] leading-snug">
                        <span className="h-3 w-3 shrink-0 rounded-[3px] bg-[#3c4659] ring-1 ring-white/20" aria-hidden="true" />
                        <span
                          className={`truncate ${
                            item.playerSide === 'black' ? 'font-black text-white' : 'font-bold text-[#cbd5e1]'
                          }`}
                        >
                          {item.blackName}
                        </span>
                        {item.blackElo && (
                          <span className="shrink-0 font-mono text-[13px] font-bold text-[#8d99ae]">
                            ({item.blackElo})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Score + Vivid Solid W/L/D Badge */}
                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="flex flex-col items-end font-mono text-sm leading-tight font-black">
                        <span className={scores.w === '1' ? 'text-white' : 'text-[#6c788e]'}>{scores.w}</span>
                        <span className={scores.b === '1' ? 'text-white' : 'text-[#6c788e]'}>{scores.b}</span>
                      </div>
                      <span
                        title={badge.label}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-base leading-none font-black ${badge.bg}`}
                      >
                        {badge.sym}
                      </span>
                    </div>
                  </div>

                  {/* Speed + Opening + Moves + Termination */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-bold text-[#8d99ae]">
                    <span className="inline-flex items-center gap-1.5 text-[#dce4f0]">
                      <TimeClassIcon timeClass={item.timeClass} className="h-4 w-4" />
                      <span>{item.timeControlLabel}</span>
                    </span>
                    <span>·</span>
                    <span className="truncate text-[#cbd5e1]">{item.openingLabel}</span>
                    <span>·</span>
                    <span>{formatMovesWord(item.totalMoves, lang)}</span>
                    {termLabel && (
                      <>
                        <span>·</span>
                        <span>{termLabel}</span>
                      </>
                    )}
                  </div>

                  {/* Footer: Date + Quick Controls | Accuracy & CTA */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="mr-1.5 text-[13px] font-bold text-[#8d99ae]">
                        {formatShortDate(item.playedAt, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(item.id)}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                          item.isFavorite
                            ? 'bg-[#332d1e] text-[#f7c631]'
                            : 'text-[#8d99ae] hover:bg-[#323949] hover:text-white'
                        }`}
                        title={lang === 'ru' ? 'В избранное' : lang === 'uk' ? 'В улюблені' : 'Favorite'}
                        aria-label="Toggle favorite"
                      >
                        <Star className={`h-4 w-4 ${item.isFavorite ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyPgn(item.id, item.pgn)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8d99ae] transition hover:bg-[#323949] hover:text-white"
                        title={lang === 'ru' ? 'Копировать PGN' : lang === 'uk' ? 'Копіювати PGN' : 'Copy PGN'}
                        aria-label="Copy PGN"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-4 w-4 text-[#81b64c]" strokeWidth={3} />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                      {item.savedReview && (
                        <button
                          type="button"
                          onClick={() => onDeleteSavedReview(item.savedReview!.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8d99ae] transition hover:bg-[#362226] hover:text-[#ffb3aa]"
                          title={lang === 'ru' ? 'Удалить разбор' : lang === 'uk' ? 'Видалити розбір' : 'Delete review'}
                          aria-label="Delete review"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isAnalyzed && item.whiteAccuracy !== undefined && item.blackAccuracy !== undefined ? (
                        <>
                          <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1.5 font-mono text-xs font-black text-[#b0ec74]">
                            {item.whiteAccuracy.toFixed(1)}% / {item.blackAccuracy.toFixed(1)}%
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAnalyzeItem(item, true)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2e3442] text-[#aeb9cc] transition hover:bg-[#384052] hover:text-white"
                            title={
                              lang === 'ru'
                                ? 'Анализировать заново'
                                : lang === 'uk'
                                  ? 'Аналізувати заново'
                                  : 'Re-analyze'
                            }
                            aria-label="Re-analyze"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAnalyzeItem(item)}
                            className="btn-tactile btn-slate rounded-xl px-3.5 py-2 text-[13px] font-black"
                          >
                            {openBtnLabel}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAnalyzeItem(item)}
                          className="btn-tactile btn-green rounded-xl px-4 py-2 text-[13px] font-black"
                        >
                          {analyzeBtnLabel}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* === DEFAULT VIEW: CHESS.COM-GRADE SPACIOUS MINI-BOARD LIST ROWS === */
        <div className="divide-y divide-white/6 overflow-hidden rounded-2xl bg-[#242934] shadow-[0_6px_18px_rgba(0,0,0,0.26)]">
          {filteredItems.map((item) => {
            const scores = scoreTexts(item.pgnResult);
            const badge = resultBadge(item.result);
            const termLabel = formatTermination(item.termination, lang);
            const isAnalyzed = Boolean(item.savedReview);

            return (
              <div
                key={item.id}
                onClick={() => handleAnalyzeItem(item)}
                className="relative flex cursor-pointer items-center gap-4 py-4 pr-5 pl-6 transition hover:bg-[#2a303e] sm:gap-5"
              >
                <span className={`absolute inset-y-0 left-0 w-1 ${badge.bar}`} aria-hidden="true" />
                {/* 1. Crisp Mini-board */}
                <MiniBoard fen={item.finalFen} orientation={item.playerSide} size={82} />

                {/* 2. Speed Column */}
                <div className="hidden w-16 shrink-0 flex-col items-center justify-center gap-1 text-center sm:flex">
                  <TimeClassIcon timeClass={item.timeClass} className="h-5 w-5" />
                  <span className="text-xs font-extrabold text-[#cbd5e1]">{item.timeControlLabel}</span>
                </div>

                {/* 3. Stacked Players + Opening / Moves / Termination */}
                <div className="min-w-0 flex-1">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 text-[15px] leading-snug">
                      <span className="h-3 w-3 shrink-0 rounded-[3px] bg-[#eef2f7]" aria-hidden="true" />
                      <span
                        className={`truncate ${
                          item.playerSide === 'white' ? 'font-black text-white' : 'font-bold text-[#cbd5e1]'
                        }`}
                      >
                        {item.whiteName}
                      </span>
                      {item.whiteElo && (
                        <span className="shrink-0 font-mono text-[13px] font-bold text-[#8d99ae]">
                          ({item.whiteElo})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 text-[15px] leading-snug">
                      <span className="h-3 w-3 shrink-0 rounded-[3px] bg-[#3c4659] ring-1 ring-white/20" aria-hidden="true" />
                      <span
                        className={`truncate ${
                          item.playerSide === 'black' ? 'font-black text-white' : 'font-bold text-[#cbd5e1]'
                        }`}
                      >
                        {item.blackName}
                      </span>
                      {item.blackElo && (
                        <span className="shrink-0 font-mono text-[13px] font-bold text-[#8d99ae]">
                          ({item.blackElo})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-bold text-[#8d99ae]">
                    <span className="truncate text-[#cbd5e1]">{item.openingLabel}</span>
                    <span>·</span>
                    <span>{formatMovesWord(item.totalMoves, lang)}</span>
                    {termLabel && (
                      <>
                        <span>·</span>
                        <span>{termLabel}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* 4. Score + Vivid Solid W/L/D Badge */}
                <div className="flex shrink-0 items-center gap-3">
                  <div className="flex flex-col items-end font-mono text-sm leading-tight font-black">
                    <span className={scores.w === '1' ? 'text-white' : 'text-[#6c788e]'}>{scores.w}</span>
                    <span className={scores.b === '1' ? 'text-white' : 'text-[#6c788e]'}>{scores.b}</span>
                  </div>
                  <span
                    title={badge.label}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-base leading-none font-black ${badge.bg}`}
                  >
                    {badge.sym}
                  </span>
                </div>

                {/* 5. Accuracy OR Анализировать Button */}
                <div
                  className="flex w-[172px] shrink-0 items-center justify-end gap-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isAnalyzed && item.whiteAccuracy !== undefined && item.blackAccuracy !== undefined ? (
                    <>
                      <div className="flex flex-col items-end font-mono text-[13px] leading-tight font-black">
                        <span className="text-white">{item.whiteAccuracy.toFixed(1)}%</span>
                        <span className="text-[#98a4b8]">{item.blackAccuracy.toFixed(1)}%</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAnalyzeItem(item)}
                        className="btn-tactile btn-slate rounded-xl px-3.5 py-2 text-[13px] font-black"
                      >
                        {openBtnLabel}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAnalyzeItem(item)}
                      className="btn-tactile btn-green rounded-xl px-4 py-2 text-[13px] font-black"
                    >
                      {analyzeBtnLabel}
                    </button>
                  )}
                </div>

                {/* 6. Date + Quick Actions (Favorite, Copy PGN, Delete) */}
                <div
                  className="hidden w-[166px] shrink-0 items-center justify-end gap-1 lg:flex"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="mr-2 text-[13px] font-bold text-[#8d99ae]">
                    {formatShortDate(item.playedAt, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(item.id)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                      item.isFavorite
                        ? 'bg-[#332d1e] text-[#f7c631]'
                        : 'text-[#8d99ae] hover:bg-[#323949] hover:text-white'
                    }`}
                    title={lang === 'ru' ? 'В избранное' : lang === 'uk' ? 'В улюблені' : 'Favorite'}
                    aria-label="Toggle favorite"
                  >
                    <Star className={`h-4 w-4 ${item.isFavorite ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPgn(item.id, item.pgn)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8d99ae] transition hover:bg-[#323949] hover:text-white"
                    title={lang === 'ru' ? 'Копировать PGN' : lang === 'uk' ? 'Копіювати PGN' : 'Copy PGN'}
                    aria-label="Copy PGN"
                  >
                    {copiedId === item.id ? (
                      <Check className="h-4 w-4 text-[#81b64c]" strokeWidth={3} />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                  {item.savedReview && (
                    <button
                      type="button"
                      onClick={() => onDeleteSavedReview(item.savedReview!.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8d99ae] transition hover:bg-[#362226] hover:text-[#ffb3aa]"
                      title={lang === 'ru' ? 'Удалить разбор' : lang === 'uk' ? 'Видалити розбір' : 'Delete review'}
                      aria-label="Delete review"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Load More Games Button — STRICT Contract: ONLY on unfiltered 'all' feed with visible rows AND more remote games */}
      {account &&
        scope === 'all' &&
        !hasActiveFilters &&
        filteredItems.length > 0 &&
        hasMoreRemote &&
        fetchLimit < 100 && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void syncAccountGames(account.provider, account.username, Math.min(100, fetchLimit + 25))}
            className="btn-tactile btn-slate inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black disabled:opacity-50"
          >
            {syncing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {lang === 'ru'
                ? 'Загрузить ещё партии'
                : lang === 'uk'
                  ? 'Завантажити ще партії'
                  : 'Load more games'}
            </span>
          </button>
        </div>
      )}

      {/* === MODAL 1: CONNECT CHESS.COM / LICHESS ACCOUNT (Zero 1px Borders!) === */}
      {accountModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setAccountModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#242934] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-white">
                {account
                  ? lang === 'ru'
                    ? 'Подключённый аккаунт'
                    : lang === 'uk'
                      ? 'Підключений акаунт'
                      : 'Connected account'
                  : lang === 'ru'
                    ? 'Подключить аккаунт'
                    : lang === 'uk'
                      ? 'Підключити акаунт'
                      : 'Connect account'}
              </h2>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1b1f27] text-[#98a4b8] hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3.5 grid grid-cols-2 gap-1 rounded-xl bg-[#181c24] p-1">
              {(['chesscom', 'lichess'] as const).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => {
                    setModalProvider(prov);
                    setModalError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-black transition ${
                    modalProvider === prov ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                  }`}
                >
                  {prov === 'chesscom' ? 'Chess.com' : 'Lichess'}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void syncAccountGames(modalProvider, modalUsername, 25, true);
              }}
              className="flex flex-col gap-3"
            >
              <input
                type="text"
                autoFocus
                value={modalUsername}
                onChange={(e) => {
                  setModalUsername(e.target.value);
                  setModalError(null);
                }}
                placeholder={
                  modalProvider === 'chesscom'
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
                className="w-full rounded-xl border-2 border-transparent bg-[#1b1f27] px-3.5 py-3 text-sm font-bold text-white placeholder:text-[#667289] focus:border-[#81b64c] focus:outline-none"
              />

              {modalError && (
                <div className="rounded-xl bg-[#362226] px-3.5 py-2 text-xs font-extrabold text-[#ffb3aa]">
                  {modalError}
                </div>
              )}

              <div className="mt-1 flex items-center justify-between gap-2">
                {account ? (
                  <button
                    type="button"
                    onClick={handleDisconnectAccount}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#362226] px-3.5 py-2.5 text-xs font-extrabold text-[#ffb3aa] transition hover:bg-[#462a30]"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    <span>{lang === 'ru' ? 'Отключить' : lang === 'uk' ? 'Відключити' : 'Disconnect'}</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={syncing}
                  className="btn-tactile btn-green inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black disabled:opacity-50"
                >
                  {syncing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {lang === 'ru' ? 'Загрузить партии' : lang === 'uk' ? 'Завантажити партії' : 'Load games'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL 2: IMPORT PGN (Paste or Upload .pgn, Zero 1px Borders!) === */}
      {pgnModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPgnModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#242934] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="text-lg font-black text-white">
                {lang === 'ru' ? 'Импорт PGN' : lang === 'uk' ? 'Імпорт PGN' : 'Import PGN'}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-1.5 text-xs font-extrabold text-[#cbd5e1] transition hover:bg-[#2e3442] hover:text-white"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>.pgn</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPgnModalOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1b1f27] text-[#98a4b8] hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <textarea
              autoFocus
              value={pgnInput}
              onChange={(e) => {
                setPgnInput(e.target.value);
                setPgnError(null);
              }}
              placeholder={
                lang === 'ru'
                  ? 'Вставь PGN партии (1. e4 e5 2. Nf3 Nc6...) или выбери файл .pgn сверху'
                  : lang === 'uk'
                    ? 'Встав PGN партії (1. e4 e5 2. Nf3 Nc6...) або обери файл .pgn зверху'
                    : 'Paste PGN moves (1. e4 e5 2. Nf3 Nc6...) or upload a .pgn file above'
              }
              className="h-48 w-full resize-none rounded-xl border-2 border-transparent bg-[#1b1f27] p-3.5 font-mono text-xs font-semibold text-[#e2e8f0] placeholder:text-[#667289] focus:border-[#81b64c] focus:outline-none"
            />

            {parsedModalPgns.length > 0 && (
              <div className="mt-2.5 flex items-center justify-between rounded-xl bg-[#223225] px-3.5 py-2 text-xs font-extrabold text-[#b0ec74]">
                <span className="truncate">
                  {parsedModalPgns[0].whiteName} — {parsedModalPgns[0].blackName} (
                  {formatMovesWord(Math.ceil(parsedModalPgns[0].uciMoves.length / 2), lang)})
                </span>
                {parsedModalPgns.length > 1 && (
                  <span className="shrink-0 font-mono">+{parsedModalPgns.length - 1}</span>
                )}
              </div>
            )}

            {pgnError && (
              <div className="mt-2.5 rounded-xl bg-[#362226] px-3.5 py-2 text-xs font-extrabold text-[#ffb3aa]">
                {pgnError}
              </div>
            )}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPgnModalOpen(false)}
                className="btn-tactile btn-slate rounded-xl px-4 py-2.5 text-xs font-black"
              >
                {lang === 'ru' ? 'Отмена' : lang === 'uk' ? 'Скасувати' : 'Cancel'}
              </button>
              {parsedModalPgns.length > 1 && (
                <button
                  type="button"
                  onClick={handleAddPgnsToHistory}
                  className="btn-tactile btn-slate rounded-xl px-4 py-2.5 text-xs font-black"
                >
                  {lang === 'ru'
                    ? `В список (${parsedModalPgns.length})`
                    : lang === 'uk'
                      ? `У список (${parsedModalPgns.length})`
                      : `Add all (${parsedModalPgns.length})`}
                </button>
              )}
              <button
                type="button"
                disabled={parsedModalPgns.length === 0}
                onClick={handleLaunchPgn}
                className="btn-tactile btn-green rounded-xl px-5 py-2.5 text-xs font-black disabled:opacity-45"
              >
                {analyzeBtnLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
