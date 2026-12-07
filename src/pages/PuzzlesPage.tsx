import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  GitBranch,
  Heart,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Trash2,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  db,
  getPuzzleStats,
  recordActivity,
  recordTrackTacticSolved,
  savePuzzleOutcome,
  saveRushBestScore,
} from '../db/database';
import {
  computePuzzleElo,
  getPuzzleSolutionMoves,
  judgePuzzleAttempt,
  loadPuzzlePack,
  pickAdaptivePuzzle,
  pickRushPuzzle,
  type PuzzleAttemptVerdict,
} from '../engine/puzzleEngine';
import { buildMoveIdeaHint } from '../engine/moveHints';
import { detectTruePieceSacrifice } from '../engine/moveClassifier';
import { stockfish } from '../engine/stockfishClient';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { InlineMovePill } from '../components/chess/MoveChipCard';
import {
  getMovePreviewArrowColor,
  RichChessText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import { SideIcon } from '../components/chess/SideIcon';
import { CoachAvatar, type CoachMood } from '../components/coach/CoachAvatar';
import { PuzzleHubView } from '../components/puzzles/PuzzleHubView';
import {
  buildCatalogEntries,
  filterPackEntries,
  filterSavedPuzzles,
  type CatalogPackEntry,
  type DifficultyBucket,
  type PuzzleSortOrder,
  type PuzzleStatusFilter,
} from '../components/puzzles/puzzleCatalog';
import { useT } from '../i18n/useT';
import { localizeOpeningName } from '../i18n/openingNames';
import { getCoachName } from '../data/coaches';
import { uciToSan } from '../utils/chessHelpers';
import { useAppStore } from '../store/useAppStore';
import { playErrorSound, playMoveSound, playSuccessSound } from '../utils/sound';
import type { CustomPuzzle, MoveRating, PuzzlePackItem, PuzzleTheme } from '../types/chess';

type PlayMode = 'sequential' | 'random' | 'rush';
type SolveStatus = 'intro' | 'solving' | 'checking' | 'reviewing_wrong' | 'showing_solution' | 'solved';
type RushPhase = 'idle' | 'playing' | 'gameover';

interface ActivePuzzle {
  id: string;
  catalogNumber?: number;
  title?: string;
  familyId: string;
  familyName: string;
  side: 'white' | 'black';
  setupFen?: string;
  blunderUci?: string;
  fen: string;
  solutionMoves: string[];
  rating: number;
  themes: PuzzleTheme[];
  source: 'lichess-pack' | 'explorer' | 'curated' | 'game-review';
  isSavedCollectionItem?: boolean;
}

interface PuzzleHistoryEntry {
  fen: string;
  san: string | null;
  lastMove: { from: string; to: string } | null;
  rating?: MoveRating;
  isBlunderIntro?: boolean;
}

const VALID_STATUSES: PuzzleStatusFilter[] = ['all', 'unsolved', 'solved', 'failed', 'saved'];
const VALID_DIFFS: DifficultyBucket[] = ['all', 'beginner', 'club', 'advanced', 'master'];
const VALID_THEMES: Array<PuzzleTheme | 'all'> = [
  'all',
  'opening',
  'positional',
  'fork',
  'pin',
  'mate',
  'tactics',
];
const RUSH_DURATION_SEC = 180;
const RUSH_MAX_LIVES = 3;

function packToActive(p: PuzzlePackItem, catalogNumber?: number): ActivePuzzle {
  return {
    id: p.id,
    catalogNumber,
    familyId: p.familyId,
    familyName: p.familyName,
    side: p.side,
    setupFen: p.setupFen,
    blunderUci: p.blunderUci,
    fen: p.fen,
    solutionMoves: p.solutionMoves,
    rating: p.rating,
    themes: p.themes,
    source: 'lichess-pack',
    isSavedCollectionItem: false,
  };
}

function savedToActive(p: CustomPuzzle, catalogNumber?: number): ActivePuzzle {
  return {
    id: p.id,
    catalogNumber,
    title: p.title,
    familyId: p.familyId,
    familyName: p.familyName,
    side: p.side,
    setupFen: p.setupFen,
    blunderUci: p.blunderUci,
    fen: p.fen,
    solutionMoves: getPuzzleSolutionMoves(p),
    rating: p.rating ?? 1300,
    themes: p.themes ?? ['opening'],
    source: p.source,
    isSavedCollectionItem: true,
  };
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function PuzzlesPage() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, coachId } = useAppStore();
  const coachName = getCoachName(coachId, lang);

  // Data & profile
  const [pack, setPack] = useState<PuzzlePackItem[]>([]);
  const [packLoading, setPackLoading] = useState(true);
  const [savedPuzzles, setSavedPuzzles] = useState<CustomPuzzle[]>([]);
  const [userRating, setUserRating] = useState(1200);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [puzzleStreak, setPuzzleStreak] = useState(0);
  const [bestRushScore, setBestRushScore] = useState(0);
  const [solvedIds, setSolvedIds] = useState<Set<string>>(new Set());
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set());
  const recentIdsRef = useRef<Set<string>>(new Set());

  // Parse URL params cleanly
  const rawTab = searchParams.get('tab');
  const rawStatus = searchParams.get('status');
  const statusFilter: PuzzleStatusFilter = VALID_STATUSES.includes(rawStatus as PuzzleStatusFilter)
    ? (rawStatus as PuzzleStatusFilter)
    : rawTab === 'saved'
      ? 'saved'
      : 'all';

  const rawDiff = searchParams.get('diff');
  const diffFilter: DifficultyBucket = VALID_DIFFS.includes(rawDiff as DifficultyBucket)
    ? (rawDiff as DifficultyBucket)
    : 'all';

  const openingFilter = searchParams.get('opening') || 'all';
  const rawTheme = searchParams.get('theme');
  const themeFilter: PuzzleTheme | 'all' = VALID_THEMES.includes(rawTheme as PuzzleTheme | 'all')
    ? (rawTheme as PuzzleTheme | 'all')
    : 'all';

  const rawSort = searchParams.get('sort');
  const sortOrder: PuzzleSortOrder =
    rawSort === 'asc' || rawSort === 'desc'
      ? rawSort
      : statusFilter === 'saved'
        ? 'desc'
        : 'asc';

  const rawPage = Number(searchParams.get('page'));
  const pageNum = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const playId = searchParams.get('play');
  const rawMode = searchParams.get('mode');
  const playMode: PlayMode | null =
    rawMode === 'rush' || rawTab === 'rush'
      ? 'rush'
      : playId
        ? rawMode === 'random'
          ? 'random'
          : 'sequential'
        : null;
  const playScopeGlobal = searchParams.get('scope') === 'global';

  // Legacy course compatibility
  const fromCourse = searchParams.get('fromCourse') === '1';
  const courseOpeningId = searchParams.get('opening') || '';
  const courseVariationId = searchParams.get('variation') || '';
  const courseSideParam = searchParams.get('side');
  const courseSide = courseSideParam === 'white' || courseSideParam === 'black' ? courseSideParam : null;

  const isSolverView = playMode !== null;

  // Derived catalog structures
  const catalogEntries = useMemo(() => buildCatalogEntries(pack), [pack]);
  const entryById = useMemo(() => {
    const map = new Map<string, CatalogPackEntry>();
    for (const e of catalogEntries) map.set(e.puzzle.id, e);
    return map;
  }, [catalogEntries]);
  const savedById = useMemo(() => {
    const map = new Map<string, CustomPuzzle>();
    for (const s of savedPuzzles) map.set(s.id, s);
    return map;
  }, [savedPuzzles]);

  // Snapshot queue so solving puzzles inside `status=unsolved` NEVER shifts indices or skips items!
  const queueIdsRef = useRef<string[]>([]);
  const [queueMeta, setQueueMeta] = useState<{ index: number; total: number }>({ index: 0, total: 0 });
  const [queueCompleted, setQueueCompleted] = useState(false);

  // Active puzzle solving state
  const [current, setCurrent] = useState<ActivePuzzle | null>(null);
  const [wasAlreadySolvedOnLoad, setWasAlreadySolvedOnLoad] = useState(false);
  const [boardFen, setBoardFen] = useState<string>('');
  const [overrideFen, setOverrideFen] = useState<string | null>(null);
  const [moveStep, setMoveStep] = useState(0);
  const [status, setStatus] = useState<SolveStatus>('solving');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [hadMistakeOrFullHint, setHadMistakeOrFullHint] = useState(false);
  const [eloRecordedForCurrent, setEloRecordedForCurrent] = useState(false);
  const [savedCurrent, setSavedCurrent] = useState(false);

  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [ratingBadge, setRatingBadge] = useState<{ square: string; rating: MoveRating } | null>(null);
  const [history, setHistory] = useState<PuzzleHistoryEntry[]>([]);
  const [viewIdx, setViewIdx] = useState(0);
  const [verdict, setVerdict] = useState<PuzzleAttemptVerdict | null>(null);
  const [refutationShown, setRefutationShown] = useState(false);
  const [refutationArrow, setRefutationArrow] = useState<BoardArrow | null>(null);
  const [hoverArrow, setHoverArrow] = useState<BoardArrow | null>(null);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const suppressHoverRef = useRef(false);

  // Puzzle Rush state
  const [rushPhase, setRushPhase] = useState<RushPhase>('idle');
  const [rushConfirmExit, setRushConfirmExit] = useState(false);
  const [rushTimeLeft, setRushTimeLeft] = useState(RUSH_DURATION_SEC);
  const [rushLives, setRushLives] = useState(RUSH_MAX_LIVES);
  const [rushScore, setRushScore] = useState(0);
  const [rushHistory, setRushHistory] = useState<Array<{ puzzle: PuzzlePackItem; ok: boolean }>>([]);
  const rushUsedIdsRef = useRef<Set<string>>(new Set());

  // Async & timer guards
  const epochRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    setHoverMoveRef(null);
  }, [boardFen, status, current?.id]);

  // Load puzzle pack, saved puzzles, and user stats on mount
  useEffect(() => {
    let alive = true;
    Promise.all([
      loadPuzzlePack().catch(() => [] as PuzzlePackItem[]),
      db.puzzles.orderBy('createdAt').reverse().toArray(),
      getPuzzleStats(),
    ]).then(([items, saved, stats]) => {
      if (!alive) return;
      setPack(items);
      setSavedPuzzles(saved);
      setUserRating(stats.rating);
      setPuzzleStreak(stats.streak);
      setBestRushScore(stats.bestRushScore);
      setSolvedIds(new Set(stats.solvedIds));
      setFailedIds(new Set(stats.failedIds));
      setPackLoading(false);
    });
    return () => {
      alive = false;
      clearTimers();
      stockfish.stop();
    };
  }, [clearTimers]);

  // Helper to update URL searchParams cleanly without dropping unrelated Hub params
  const updateUrlParams = useCallback(
    (
      mutator: (next: URLSearchParams) => void,
      opts?: { replace?: boolean },
    ) => {
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      mutator(next);
      // Keep default values omitted for clean URLs
      if (next.get('status') === 'all') next.delete('status');
      if (next.get('diff') === 'all') next.delete('diff');
      if (next.get('opening') === 'all') next.delete('opening');
      if (next.get('theme') === 'all') next.delete('theme');
      if (next.get('page') === '1') next.delete('page');
      setSearchParams(next, { replace: opts?.replace ?? true });
    },
    [searchParams, setSearchParams],
  );

  // Resolve any puzzle ID (from pack or saved collection) into an ActivePuzzle
  const resolveActiveById = useCallback(
    (id: string): ActivePuzzle | null => {
      const packEntry = entryById.get(id);
      if (packEntry && (playScopeGlobal || statusFilter !== 'saved')) {
        return packToActive(packEntry.puzzle, packEntry.catalogNumber);
      }
      const savedItem = savedById.get(id);
      if (savedItem) {
        const linkedId = savedItem.id.startsWith('pack-') ? savedItem.id.slice(5) : null;
        const linkedNum = linkedId ? entryById.get(linkedId)?.catalogNumber : undefined;
        return savedToActive(savedItem, linkedNum);
      }
      if (packEntry) {
        return packToActive(packEntry.puzzle, packEntry.catalogNumber);
      }
      return null;
    },
    [entryById, playScopeGlobal, savedById, statusFilter],
  );

  // Mount any puzzle into the interactive board with animated opponent blunder intro!
  const loadActivePuzzle = useCallback(
    (puzzle: ActivePuzzle | null, solvedSnapshot?: ReadonlySet<string>) => {
      epochRef.current += 1;
      const epoch = epochRef.current;
      clearTimers();
      stockfish.stop();

      const solvedRef = solvedSnapshot ?? solvedIds;
      const alreadySolved = puzzle
        ? puzzle.isSavedCollectionItem
          ? Boolean(savedById.get(puzzle.id)?.solvedCount)
          : solvedRef.has(puzzle.id)
        : false;

      setCurrent(puzzle);
      setWasAlreadySolvedOnLoad(alreadySolved);
      setQueueCompleted(false);
      setOverrideFen(null);
      setMoveStep(0);
      setHintLevel(0);
      setHadMistakeOrFullHint(false);
      setEloRecordedForCurrent(false);
      setRatingDelta(null);
      setVerdict(null);
      setRefutationShown(false);
      setRefutationArrow(null);
      setHoverArrow(null);
      suppressHoverRef.current = false;
      setRatingBadge(null);
      setSavedCurrent(false);

      if (!puzzle) {
        setBoardFen('');
        setLastMove(null);
        setHistory([]);
        setViewIdx(0);
        setStatus('solving');
        return;
      }

      if (puzzle.setupFen && puzzle.blunderUci && puzzle.blunderUci.length >= 4) {
        const startEntry: PuzzleHistoryEntry = { fen: puzzle.setupFen, san: null, lastMove: null };
        setBoardFen(puzzle.setupFen);
        setLastMove(null);
        setHistory([startEntry]);
        setViewIdx(0);
        setStatus('intro');
        schedule(() => {
          if (epoch !== epochRef.current) return;
          const uci = puzzle.blunderUci!;
          const san = uciToSan(puzzle.setupFen!, uci) ?? '';
          const lm = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
          playMoveSound(san.includes('x'));
          setBoardFen(puzzle.fen);
          setLastMove(lm);
          setHistory([
            startEntry,
            { fen: puzzle.fen, san: san || uci, lastMove: lm, isBlunderIntro: true },
          ]);
          setViewIdx(1);
          setStatus('solving');
        }, 300);
      } else {
        setBoardFen(puzzle.fen);
        setLastMove(null);
        setHistory([{ fen: puzzle.fen, san: null, lastMove: null }]);
        setViewIdx(0);
        setStatus('solving');
      }
    },
    [clearTimers, savedById, schedule, solvedIds],
  );

  // Sync URL (?play=<id>&mode=...) with active solver state + reload resilience!
  useEffect(() => {
    if (packLoading) return;

    if (!playMode) {
      // Returned to Hub: clear timers & active rush
      clearTimers();
      stockfish.stop();
      setRushPhase('idle');
      setRushConfirmExit(false);
      setQueueCompleted(false);
      return;
    }

    if (playMode === 'rush') {
      // Rush always starts in idle Ready screen (never auto-drains clock on mount!)
      setRushConfirmExit(false);
      if (rushPhase === 'idle') {
        setCurrent(null);
      }
      return;
    }

    if (!playId) return;

    const resolved = resolveActiveById(playId);
    if (!resolved) {
      // Truly unknown ?play= ID -> cleanly return to Hub
      updateUrlParams(
        (next) => {
          next.delete('play');
          next.delete('mode');
          next.delete('scope');
        },
        { replace: true },
      );
      return;
    }

    // Reconstruct snapshot queue on reload if queueIdsRef is empty or doesn't include playId
    if (queueIdsRef.current.length === 0 || !queueIdsRef.current.includes(playId)) {
      let ids: string[];
      if (playScopeGlobal) {
        ids = catalogEntries.map((e) => e.puzzle.id);
      } else if (statusFilter === 'saved') {
        ids = filterSavedPuzzles(savedPuzzles, { opening: openingFilter, sort: sortOrder }).map((p) => p.id);
      } else {
        ids = filterPackEntries(catalogEntries, {
          status: statusFilter,
          diff: diffFilter,
          opening: openingFilter,
          theme: themeFilter,
          sort: sortOrder,
          solvedIds,
          failedIds,
        }).map((e) => e.puzzle.id);
      }
      if (!ids.includes(playId)) {
        // Keep the requested puzzle at the front on mid-session reload even if just solved under status=unsolved!
        ids = [playId, ...ids];
      }
      queueIdsRef.current = ids;
    }

    const idx = Math.max(0, queueIdsRef.current.indexOf(playId));
    setQueueMeta({ index: idx, total: queueIdsRef.current.length });

    if (current?.id !== resolved.id) {
      loadActivePuzzle(resolved);
    }
    // Intentionally scoped to URL/loading transitions so solving doesn't reload the active puzzle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packLoading, playId, playMode, playScopeGlobal]);

  // === HUB LAUNCH HANDLERS ===
  const handleChangeFilter = useCallback(
    (patch: {
      status?: PuzzleStatusFilter;
      diff?: DifficultyBucket;
      opening?: string;
      theme?: PuzzleTheme | 'all';
      sort?: PuzzleSortOrder;
      page?: number;
    }) => {
      updateUrlParams(
        (next) => {
          if (patch.status !== undefined) next.set('status', patch.status);
          if (patch.diff !== undefined) next.set('diff', patch.diff);
          if (patch.opening !== undefined) next.set('opening', patch.opening);
          if (patch.theme !== undefined) next.set('theme', patch.theme);
          if (patch.sort !== undefined) next.set('sort', patch.sort);
          if (patch.page !== undefined) next.set('page', String(patch.page));
        },
        { replace: true },
      );
    },
    [updateUrlParams],
  );

  const handleResetFilters = useCallback(() => {
    updateUrlParams(
      (next) => {
        next.delete('status');
        next.delete('diff');
        next.delete('opening');
        next.delete('theme');
        next.delete('sort');
        next.delete('page');
      },
      { replace: true },
    );
  }, [updateUrlParams]);

  const handleLaunchGlobalSequential = useCallback(
    (entry: CatalogPackEntry) => {
      const ids = catalogEntries.map((e) => e.puzzle.id);
      queueIdsRef.current = ids;
      recentIdsRef.current.add(entry.puzzle.id);
      updateUrlParams(
        (next) => {
          next.set('play', entry.puzzle.id);
          next.set('mode', 'sequential');
          next.set('scope', 'global');
        },
        { replace: false },
      );
    },
    [catalogEntries, updateUrlParams],
  );

  const handleLaunchGlobalRandom = useCallback(() => {
    const picked = pickAdaptivePuzzle({
      pool: pack,
      targetRating: userRating,
      solvedIds,
      recentIds: recentIdsRef.current,
      familyFilter: 'all',
      themeFilter: 'all',
    });
    if (!picked) return;
    queueIdsRef.current = catalogEntries.map((e) => e.puzzle.id);
    recentIdsRef.current.add(picked.id);
    updateUrlParams(
      (next) => {
        next.set('play', picked.id);
        next.set('mode', 'random');
        next.set('scope', 'global');
      },
      { replace: false },
    );
  }, [catalogEntries, pack, solvedIds, updateUrlParams, userRating]);

  const handleLaunchRush = useCallback(() => {
    setRushPhase('idle');
    setRushConfirmExit(false);
    updateUrlParams(
      (next) => {
        next.delete('play');
        next.delete('scope');
        next.set('mode', 'rush');
      },
      { replace: false },
    );
  }, [updateUrlParams]);

  const handleLaunchFilteredQueue = useCallback(
    (mode: 'sequential' | 'random', startId?: string) => {
      let ids: string[];
      if (statusFilter === 'saved') {
        ids = filterSavedPuzzles(savedPuzzles, { opening: openingFilter, sort: sortOrder }).map((p) => p.id);
      } else {
        ids = filterPackEntries(catalogEntries, {
          status: statusFilter,
          diff: diffFilter,
          opening: openingFilter,
          theme: themeFilter,
          sort: sortOrder,
          solvedIds,
          failedIds,
        }).map((e) => e.puzzle.id);
      }
      if (ids.length === 0) return;

      queueIdsRef.current = ids;
      let targetId = startId && ids.includes(startId) ? startId : ids[0];

      if (mode === 'random' && !startId) {
        const poolItems = ids
          .map((id) => entryById.get(id)?.puzzle)
          .filter((p): p is PuzzlePackItem => Boolean(p));
        if (poolItems.length > 0) {
          const picked = pickAdaptivePuzzle({
            pool: poolItems,
            targetRating: userRating,
            solvedIds: statusFilter === 'solved' ? new Set() : solvedIds,
            recentIds: recentIdsRef.current,
            familyFilter: 'all',
            themeFilter: 'all',
          });
          targetId = picked?.id ?? ids[Math.floor(Math.random() * ids.length)];
        } else {
          targetId = ids[Math.floor(Math.random() * ids.length)];
        }
      }

      recentIdsRef.current.add(targetId);
      updateUrlParams(
        (next) => {
          next.set('play', targetId);
          next.set('mode', mode);
          next.delete('scope');
        },
        { replace: false },
      );
    },
    [
      catalogEntries,
      diffFilter,
      entryById,
      failedIds,
      openingFilter,
      savedPuzzles,
      solvedIds,
      sortOrder,
      statusFilter,
      themeFilter,
      updateUrlParams,
      userRating,
    ],
  );

  const handleBackToHub = useCallback(() => {
    if (playMode === 'rush' && rushPhase === 'playing' && !rushConfirmExit) {
      setRushConfirmExit(true);
      return;
    }
    clearTimers();
    stockfish.stop();
    setRushPhase('idle');
    setRushConfirmExit(false);
    setQueueCompleted(false);
    queueIdsRef.current = [];
    updateUrlParams(
      (next) => {
        next.delete('play');
        next.delete('mode');
        next.delete('scope');
      },
      { replace: true },
    );
  }, [clearTimers, playMode, rushConfirmExit, rushPhase, updateUrlParams]);

  // === PUZZLE RUSH TIMER & FLOW ===
  useEffect(() => {
    if (playMode !== 'rush' || rushPhase !== 'playing') return;
    const interval = window.setInterval(() => {
      setRushTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setRushPhase('gameover');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [playMode, rushPhase]);

  useEffect(() => {
    if (rushPhase === 'gameover') {
      void saveRushBestScore(rushScore).then(setBestRushScore);
    }
  }, [rushPhase, rushScore]);

  const startRush = useCallback(() => {
    rushUsedIdsRef.current = new Set();
    setRushTimeLeft(RUSH_DURATION_SEC);
    setRushLives(RUSH_MAX_LIVES);
    setRushScore(0);
    setRushHistory([]);
    setRushConfirmExit(false);
    setRushPhase('playing');

    const first = pickRushPuzzle(pack, 0, rushUsedIdsRef.current);
    if (first) {
      rushUsedIdsRef.current.add(first.id);
      loadActivePuzzle(packToActive(first, entryById.get(first.id)?.catalogNumber));
    }
  }, [entryById, loadActivePuzzle, pack]);

  const advanceRushNext = useCallback(
    (nextScore: number) => {
      const next = pickRushPuzzle(pack, nextScore, rushUsedIdsRef.current);
      if (next) {
        rushUsedIdsRef.current.add(next.id);
        loadActivePuzzle(packToActive(next, entryById.get(next.id)?.catalogNumber));
      } else {
        setRushPhase('gameover');
      }
    },
    [entryById, loadActivePuzzle, pack],
  );

  // === SOLVER LOGIC ===
  const expectedUci = current?.solutionMoves[moveStep] ?? '';
  const currentPlayerMoveNumber = Math.floor(moveStep / 2) + 1;

  const ideaHint = useMemo(() => {
    if (!current || !expectedUci || !boardFen || status !== 'solving') return null;
    return buildMoveIdeaHint(boardFen, expectedUci, lang);
  }, [boardFen, current, expectedUci, lang, status]);

  const finishPuzzleSuccess = useCallback(
    (puzzle: ActivePuzzle, solvedCleanly: boolean, altVerdict?: PuzzleAttemptVerdict) => {
      playSuccessSound();
      setStatus('solved');
      setHintLevel(0);
      setOverrideFen(null);
      setRefutationArrow(null);
      if (altVerdict) setVerdict(altVerdict);
      void recordActivity('puzzle');

      if (playMode === 'rush' && rushPhase === 'playing') {
        const packItem = pack.find((p) => p.id === puzzle.id);
        const nextScore = rushScore + 1;
        setRushScore(nextScore);
        if (packItem) {
          setRushHistory((prev) => [...prev, { puzzle: packItem, ok: true }]);
        }
        const epoch = epochRef.current;
        schedule(() => {
          if (epoch !== epochRef.current) return;
          advanceRushNext(nextScore);
        }, 420);
        return;
      }

      if (puzzle.isSavedCollectionItem) {
        const rec = savedPuzzles.find((s) => s.id === puzzle.id);
        if (rec) {
          const nextSolved = rec.solvedCount + 1;
          const nextAttempts = rec.attempts + 1;
          void db.puzzles.update(rec.id, { solvedCount: nextSolved, attempts: nextAttempts });
          setSavedPuzzles((prev) =>
            prev.map((p) => (p.id === rec.id ? { ...p, solvedCount: nextSolved, attempts: nextAttempts } : p)),
          );
        }
        return;
      }

      if (fromCourse && courseOpeningId && courseVariationId && courseSide && solvedCleanly) {
        void recordTrackTacticSolved({
          familyId: courseOpeningId,
          side: courseSide,
          variationId: courseVariationId,
          puzzleId: puzzle.id,
        });
      }

      // Fair Elo & Streak rule: re-solving an already-solved puzzle NEVER alters Elo or farms Streak!
      if (!wasAlreadySolvedOnLoad && !eloRecordedForCurrent) {
        setEloRecordedForCurrent(true);
        if (solvedCleanly) {
          const { newRating, delta } = computePuzzleElo(userRating, puzzle.rating, true);
          setRatingDelta(delta);
          void savePuzzleOutcome({ puzzleId: puzzle.id, solvedCleanly: true, newRating }).then((st) => {
            setUserRating(st.rating);
            setPuzzleStreak(st.streak);
            setSolvedIds(new Set(st.solvedIds));
            setFailedIds(new Set(st.failedIds));
          });
        } else {
          setRatingDelta(0);
        }
      }
    },
    [
      advanceRushNext,
      courseOpeningId,
      courseSide,
      courseVariationId,
      eloRecordedForCurrent,
      fromCourse,
      pack,
      playMode,
      rushPhase,
      rushScore,
      savedPuzzles,
      schedule,
      userRating,
      wasAlreadySolvedOnLoad,
    ],
  );

  // Record a rated Elo penalty + failed status at most once per unsolved puzzle
  const recordRatedMissOnce = useCallback(
    (puzzle: ActivePuzzle) => {
      if (playMode === 'rush' || puzzle.isSavedCollectionItem || wasAlreadySolvedOnLoad || eloRecordedForCurrent) {
        return;
      }
      setEloRecordedForCurrent(true);
      const { newRating, delta } = computePuzzleElo(userRating, puzzle.rating, false);
      setRatingDelta(delta);
      void savePuzzleOutcome({ puzzleId: puzzle.id, solvedCleanly: false, newRating }).then((st) => {
        setUserRating(st.rating);
        setPuzzleStreak(st.streak);
        setSolvedIds(new Set(st.solvedIds));
        setFailedIds(new Set(st.failedIds));
      });
    },
    [eloRecordedForCurrent, playMode, userRating, wasAlreadySolvedOnLoad],
  );

  // Handle user move on board
  const handleMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!current || status !== 'solving' || !boardFen) return false;
      const chess = new Chess(boardFen);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
      const fenAfter = chess.fen();

      // 1. Matches main tactical line!
      if (playedUci === expectedUci) {
        playSuccessSound();
        setHintLevel(0);
        setVerdict(null);
        setRefutationArrow(null);
        setBoardFen(fenAfter);
        setLastMove({ from, to });

        const nextStep = moveStep + 1;
        const playerMoveRating: MoveRating =
          nextStep >= current.solutionMoves.length && detectTruePieceSacrifice(boardFen, playedUci)
            ? 'brilliant'
            : 'best';

        setHistory((prev) => {
          const next = [
            ...prev,
            { fen: fenAfter, san: move.san, lastMove: { from, to }, rating: playerMoveRating },
          ];
          setViewIdx(next.length - 1);
          return next;
        });

        if (nextStep >= current.solutionMoves.length) {
          setRatingBadge({ square: to, rating: playerMoveRating });
          finishPuzzleSuccess(current, !hadMistakeOrFullHint);
          return true;
        }

        // More moves remain -> smoothly animate opponent's forced reply!
        setRatingBadge({ square: to, rating: 'best' });
        setMoveStep(nextStep);
        const epoch = epochRef.current;
        const oppUci = current.solutionMoves[nextStep];

        schedule(() => {
          if (epoch !== epochRef.current) return;
          const oppChess = new Chess(fenAfter);
          const oppMove = oppChess.move({
            from: oppUci.slice(0, 2),
            to: oppUci.slice(2, 4),
            promotion: oppUci.length >= 5 ? oppUci[4] : undefined,
          });
          if (!oppMove) {
            finishPuzzleSuccess(current, !hadMistakeOrFullHint);
            return;
          }
          const oppFen = oppChess.fen();
          const oppLm = { from: oppUci.slice(0, 2), to: oppUci.slice(2, 4) };
          playMoveSound(Boolean(oppMove.captured));
          setBoardFen(oppFen);
          setLastMove(oppLm);
          setRatingBadge(null);
          setHistory((prev) => {
            const next = [...prev, { fen: oppFen, san: oppMove.san, lastMove: oppLm }];
            setViewIdx(next.length - 1);
            return next;
          });
          setMoveStep(nextStep + 1);
        }, 380);

        return true;
      }

      // 2. Rush mode: fast check
      if (playMode === 'rush' && rushPhase === 'playing') {
        if (chess.isCheckmate()) {
          const rushRating: MoveRating = detectTruePieceSacrifice(boardFen, playedUci)
            ? 'brilliant'
            : 'best';
          setBoardFen(fenAfter);
          setLastMove({ from, to });
          setRatingBadge({ square: to, rating: rushRating });
          setHistory((prev) => {
            const next = [
              ...prev,
              { fen: fenAfter, san: move.san, lastMove: { from, to }, rating: rushRating },
            ];
            setViewIdx(next.length - 1);
            return next;
          });
          finishPuzzleSuccess(current, true);
          return true;
        }

        playErrorSound();
        setOverrideFen(fenAfter);
        setLastMove({ from, to });
        setRatingBadge({ square: to, rating: 'blunder' });

        const packItem = pack.find((p) => p.id === current.id);
        if (packItem) {
          setRushHistory((prev) => [...prev, { puzzle: packItem, ok: false }]);
        }
        const nextLives = rushLives - 1;
        setRushLives(nextLives);

        const epoch = epochRef.current;
        schedule(() => {
          if (epoch !== epochRef.current) return;
          if (nextLives <= 0) {
            setRushPhase('gameover');
          } else {
            advanceRushNext(rushScore);
          }
        }, 460);

        return true;
      }

      // 3. Standard mode: animate move & run Stockfish 19 judge
      playMoveSound(Boolean(move.captured));
      const epoch = ++epochRef.current;
      setOverrideFen(fenAfter);
      setLastMove({ from, to });
      setStatus('checking');
      setVerdict(null);
      setRefutationShown(false);
      setRefutationArrow(null);

      void (async () => {
        try {
          const res = await judgePuzzleAttempt({
            fenBefore: boardFen,
            playedUci,
            playedSan: move.san,
            fenAfter,
            mover: current.side,
            lang,
          });
          if (epoch !== epochRef.current) return;

          if (res.kind === 'alternative_winning') {
            setBoardFen(fenAfter);
            setOverrideFen(null);
            setRatingBadge({ square: to, rating: res.rating });
            setHistory((prev) => {
              const next = [
                ...prev,
                { fen: fenAfter, san: move.san, lastMove: { from, to }, rating: res.rating },
              ];
              setViewIdx(next.length - 1);
              return next;
            });
            finishPuzzleSuccess(current, !hadMistakeOrFullHint, res);
            return;
          }

          playErrorSound();
          setHadMistakeOrFullHint(true);
          recordRatedMissOnce(current);
          setVerdict(res);
          setRatingBadge({ square: to, rating: res.rating });
          setStatus('reviewing_wrong');

          if (res.refutationUci && res.fenAfterRefutation) {
            const refUci = res.refutationUci;
            const refFen = res.fenAfterRefutation;
            const refSan = res.refutationSan;
            setRefutationArrow({
              from: refUci.slice(0, 2),
              to: refUci.slice(2, 4),
              color: 'rgba(250, 65, 45, 0.92)',
            });
            schedule(() => {
              if (epoch !== epochRef.current) return;
              playMoveSound(Boolean(refSan?.includes('x')));
              setOverrideFen(refFen);
              setLastMove({ from: refUci.slice(0, 2), to: refUci.slice(2, 4) });
              setRatingBadge({ square: refUci.slice(2, 4), rating: 'best' });
              setRefutationShown(true);
            }, 700);
          }
        } catch {
          if (epoch === epochRef.current) {
            setOverrideFen(null);
            setStatus('solving');
          }
        }
      })();

      return true;
    },
    [
      advanceRushNext,
      boardFen,
      current,
      expectedUci,
      finishPuzzleSuccess,
      hadMistakeOrFullHint,
      lang,
      moveStep,
      pack,
      playMode,
      recordRatedMissOnce,
      rushLives,
      rushPhase,
      rushScore,
      schedule,
      status,
    ],
  );

  const handleRetryWrong = useCallback(() => {
    epochRef.current += 1;
    clearTimers();
    setOverrideFen(null);
    setVerdict(null);
    setRefutationShown(false);
    setRefutationArrow(null);
    setHoverArrow(null);
    suppressHoverRef.current = false;
    setRatingBadge(null);
    setViewIdx((idx) => (history.length ? history.length - 1 : idx));
    const latest = history[history.length - 1];
    setLastMove(latest?.lastMove ?? null);
    setStatus('solving');
  }, [clearTimers, history]);

  const handleStepHistory = useCallback(
    (delta: number) => {
      if (status === 'intro' || status === 'checking' || status === 'showing_solution') return;
      if (delta < 0 && status === 'reviewing_wrong') {
        handleRetryWrong();
        playMoveSound(false);
        return;
      }
      if (!history.length) return;
      const nextIdx = Math.max(0, Math.min(history.length - 1, viewIdx + delta));
      if (nextIdx === viewIdx) return;
      setViewIdx(nextIdx);
      playMoveSound(Boolean(history[nextIdx]?.san?.includes('x')));
    },
    [handleRetryWrong, history, status, viewIdx],
  );

  // Keyboard ArrowLeft / ArrowRight scrubbing inside Solver
  useEffect(() => {
    if (!isSolverView || (playMode === 'rush' && rushPhase === 'playing')) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepHistory(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepHistory(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStepHistory, isSolverView, playMode, rushPhase]);

  const handleShowSolution = () => {
    if (!current || !boardFen) return;
    epochRef.current += 1;
    const epoch = epochRef.current;
    clearTimers();
    setOverrideFen(null);
    setVerdict(null);
    setRefutationArrow(null);
    setHadMistakeOrFullHint(true);
    recordRatedMissOnce(current);
    setStatus('showing_solution');

    let workingFen = boardFen;
    const remaining = current.solutionMoves.slice(moveStep);

    remaining.forEach((uci, idx) => {
      schedule(() => {
        if (epoch !== epochRef.current) return;
        const c = new Chess(workingFen);
        const m = c.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length >= 5 ? uci[4] : undefined,
        });
        if (!m) return;
        workingFen = c.fen();
        const lm = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
        const stepRating: MoveRating | undefined = idx % 2 === 0 ? 'best' : undefined;
        playMoveSound(Boolean(m.captured));
        setBoardFen(workingFen);
        setLastMove(lm);
        setRatingBadge(stepRating ? { square: uci.slice(2, 4), rating: stepRating } : null);
        setHistory((prev) => {
          const next = [...prev, { fen: workingFen, san: m.san, lastMove: lm, rating: stepRating }];
          setViewIdx(next.length - 1);
          return next;
        });

        if (idx === remaining.length - 1) {
          setMoveStep(current.solutionMoves.length);
          setStatus('solved');
        }
      }, idx * 680 + 160);
    });
  };

  const handleProgressiveHint = () => {
    if (!current || status !== 'solving') return;
    setHintLevel((prev) => {
      if (prev === 0) return 1;
      setHadMistakeOrFullHint(true);
      recordRatedMissOnce(current);
      return 2;
    });
  };

  // Advance to next puzzle inside Solver using `replace: true` (1 Browser Back ALWAYS returns to Hub!)
  const handleNextInSolver = useCallback(() => {
    const queue = queueIdsRef.current;
    if (playMode === 'random') {
      const poolItems = queue
        .map((id) => entryById.get(id)?.puzzle)
        .filter((p): p is PuzzlePackItem => Boolean(p));

      let nextId: string | null = null;
      if (poolItems.length > 0) {
        const picked = pickAdaptivePuzzle({
          pool: poolItems,
          targetRating: userRating,
          solvedIds: statusFilter === 'solved' ? new Set() : solvedIds,
          recentIds: recentIdsRef.current,
          familyFilter: 'all',
          themeFilter: 'all',
        });
        nextId = picked?.id ?? null;
      } else if (queue.length > 1) {
        const others = queue.filter((id) => id !== current?.id);
        nextId = others[Math.floor(Math.random() * others.length)] ?? queue[0];
      }

      if (!nextId) {
        setQueueCompleted(true);
        return;
      }
      recentIdsRef.current.add(nextId);
      if (recentIdsRef.current.size > 30) {
        recentIdsRef.current.clear();
        recentIdsRef.current.add(nextId);
      }
      updateUrlParams(
        (next) => {
          next.set('play', nextId!);
          next.set('mode', 'random');
        },
        { replace: true },
      );
      return;
    }

    // Sequential mode over snapshotted queueIdsRef
    const curIdx = current ? queue.indexOf(current.id) : -1;
    const nextIdx = curIdx + 1;
    if (nextIdx >= queue.length) {
      setQueueCompleted(true);
      return;
    }
    const nextId = queue[nextIdx];
    recentIdsRef.current.add(nextId);
    updateUrlParams(
      (next) => {
        next.set('play', nextId);
        next.set('mode', 'sequential');
      },
      { replace: true },
    );
  }, [current, entryById, playMode, solvedIds, statusFilter, updateUrlParams, userRating]);

  const handleDeleteSaved = useCallback(
    async (id: string) => {
      await db.puzzles.delete(id);
      setSavedPuzzles((prev) => prev.filter((p) => p.id !== id));
      if (current?.id === id) {
        const remaining = queueIdsRef.current.filter((qid) => qid !== id);
        queueIdsRef.current = remaining;
        if (remaining.length > 0) {
          updateUrlParams((next) => next.set('play', remaining[0]), { replace: true });
        } else {
          handleBackToHub();
        }
      }
    },
    [current?.id, handleBackToHub, updateUrlParams],
  );

  const isCurrentBookmarked = useMemo(() => {
    if (savedCurrent) return true;
    if (!current || current.isSavedCollectionItem) return false;
    const savedId = `pack-${current.id}`;
    return savedPuzzles.some((p) => p.id === savedId || p.fen === current.fen);
  }, [current, savedCurrent, savedPuzzles]);

  const handleSaveCurrentToMyPuzzles = useCallback(async () => {
    if (!current || current.isSavedCollectionItem) return;
    const savedId = `pack-${current.id}`;
    const famDisplay = localizeOpeningName(current.familyId, current.familyName, lang);
    const firstUci = current.solutionMoves[0] ?? '';
    const firstSan = firstUci ? uciToSan(current.fen, firstUci) ?? firstUci : '';
    const record: CustomPuzzle = {
      id: savedId,
      title: famDisplay,
      familyId: current.familyId,
      familyName: current.familyName,
      side: current.side,
      setupFen: current.setupFen,
      blunderUci: current.blunderUci,
      fen: current.fen,
      solutionMoves: current.solutionMoves,
      solutionUci: firstUci,
      solutionSan: firstSan,
      rating: current.rating,
      themes: current.themes,
      source: 'explorer',
      solvedCount: solvedIds.has(current.id) ? 1 : 0,
      attempts: 0,
      createdAt: Date.now(),
    };
    await db.puzzles.put(record);
    setSavedPuzzles((prev) => [record, ...prev.filter((p) => p.id !== savedId)]);
    setSavedCurrent(true);
  }, [current, lang, solvedIds]);

  const handleReviewMissedFromRush = (item: PuzzlePackItem) => {
    setRushPhase('idle');
    setRushConfirmExit(false);
    queueIdsRef.current = catalogEntries.map((e) => e.puzzle.id);
    updateUrlParams(
      (next) => {
        next.set('play', item.id);
        next.set('mode', 'sequential');
        next.set('scope', 'global');
      },
      { replace: true },
    );
  };

  // === BOARD COMPUTED VISUALS ===
  const isReviewingPast = history.length > 0 && viewIdx < history.length - 1;
  const viewedEntry = isReviewingPast ? history[viewIdx] : null;

  const arrows: BoardArrow[] = useMemo(() => {
    if (hoverMoveRef) {
      return [{ from: hoverMoveRef.from, to: hoverMoveRef.to, color: getMovePreviewArrowColor(hoverMoveRef) }];
    }
    if (isReviewingPast) return [];
    if (hoverArrow) return [hoverArrow];
    if (refutationArrow) return [refutationArrow];
    if (status === 'solving' && hintLevel === 2 && expectedUci.length >= 4) {
      return [
        {
          from: expectedUci.slice(0, 2),
          to: expectedUci.slice(2, 4),
          color: 'rgba(129, 182, 76, 0.92)',
        },
      ];
    }
    return [];
  }, [expectedUci, hintLevel, hoverArrow, hoverMoveRef, isReviewingPast, refutationArrow, status]);

  const hintSquare =
    !isReviewingPast && status === 'solving' && hintLevel === 1 && expectedUci.length >= 2
      ? expectedUci.slice(0, 2)
      : null;

  const stableBoardFen = viewedEntry ? viewedEntry.fen : (overrideFen ?? boardFen);
  const displayedFen = hoverMoveRef?.fen ?? stableBoardFen;
  const displayedLastMove = hoverMoveRef
    ? { from: hoverMoveRef.from, to: hoverMoveRef.to }
    : viewedEntry
      ? viewedEntry.lastMove
      : lastMove;
  const displayedRatingBadge = hoverMoveRef
    ? null
    : viewedEntry
      ? viewedEntry.rating && viewedEntry.lastMove
        ? { square: viewedEntry.lastMove.to, rating: viewedEntry.rating }
        : null
      : ratingBadge;

  const puzzleInteractiveMoves = useMemo<InteractiveMoveRef[]>(() => {
    const list: InteractiveMoveRef[] = [];
    if (verdict) {
      if (verdict.playedUci && verdict.playedUci.length >= 4) {
        list.push({
          san: verdict.playedSan,
          from: verdict.playedUci.slice(0, 2),
          to: verdict.playedUci.slice(2, 4),
          fen: verdict.fenAfter,
          side: current?.side,
          tone: verdict.kind === 'wrong_refuted' ? 'danger' : 'good',
        });
      }
      if (
        verdict.kind === 'wrong_refuted' &&
        verdict.refutationUci &&
        verdict.refutationUci.length >= 4 &&
        verdict.refutationSan
      ) {
        list.push({
          san: verdict.refutationSan,
          from: verdict.refutationUci.slice(0, 2),
          to: verdict.refutationUci.slice(2, 4),
          fen: verdict.fenAfterRefutation ?? undefined,
          side: current?.side === 'white' ? 'black' : 'white',
          tone: 'danger',
        });
      }
    }
    return list;
  }, [current?.side, verdict]);

  const missedInRush = useMemo(() => rushHistory.filter((h) => !h.ok), [rushHistory]);

  const solverCoachMood: CoachMood =
    status === 'solved'
      ? 'happy'
      : status === 'reviewing_wrong' || status === 'checking' || hintLevel > 0
        ? 'thinking'
        : 'neutral';

  // === LEVEL 1: PUZZLES HUB ===
  if (!isSolverView) {
    return (
      <PuzzleHubView
        lang={lang}
        loading={packLoading}
        entries={catalogEntries}
        savedPuzzles={savedPuzzles}
        solvedIds={solvedIds}
        failedIds={failedIds}
        userRating={userRating}
        puzzleStreak={puzzleStreak}
        bestRushScore={bestRushScore}
        status={statusFilter}
        diff={diffFilter}
        opening={openingFilter}
        theme={themeFilter}
        sort={sortOrder}
        page={pageNum}
        onChangeFilter={handleChangeFilter}
        onResetFilters={handleResetFilters}
        onLaunchGlobalSequential={handleLaunchGlobalSequential}
        onLaunchGlobalRandom={handleLaunchGlobalRandom}
        onLaunchRush={handleLaunchRush}
        onLaunchFilteredQueue={handleLaunchFilteredQueue}
        onDeleteSaved={(id) => void handleDeleteSaved(id)}
      />
    );
  }

  // === LEVEL 2: FOCUSED PUZZLE SOLVER / RUSH ===
  const queueLabel =
    playMode === 'rush'
      ? `${t.puzzles.rush} · 3 ${lang === 'en' ? 'min' : lang === 'uk' ? 'хв' : 'мин'}`
      : playMode === 'random'
        ? current?.catalogNumber
          ? `${lang === 'ru' ? 'Случайная' : lang === 'uk' ? 'Випадкова' : 'Random'} · #${current.catalogNumber}`
          : lang === 'ru'
            ? 'Случайная'
            : lang === 'uk'
              ? 'Випадкова'
              : 'Random'
        : current?.catalogNumber
          ? `#${current.catalogNumber} · ${queueMeta.index + 1} / ${Math.max(1, queueMeta.total)}`
          : `${queueMeta.index + 1} / ${Math.max(1, queueMeta.total)}`;

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-3.5 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* Compact Mobile Top Bar (< lg) so board sits high above the fold */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <button
          type="button"
          onClick={handleBackToHub}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#242934] px-3 text-xs font-black text-[#dce4f0]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#4aa3ff]" />
          <span>{lang === 'ru' ? 'Список' : lang === 'uk' ? 'Список' : 'Puzzles'}</span>
        </button>

        <span className="truncate font-mono text-xs font-black text-[#cbd5e1]">{queueLabel}</span>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#242934] px-2.5 py-1.5 font-mono text-xs font-black text-[#4aa3ff]">
            <Trophy className="h-3.5 w-3.5" />
            <span>{userRating}</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#242934] px-2 py-1.5 font-mono text-xs font-black text-[#ffa459]">
            <Flame className="h-3.5 w-3.5 fill-current" />
            <span>{puzzleStreak}</span>
          </span>
        </div>
      </div>

      {/* LEFT: Full-Scale Chess.com Animated Board */}
      <div className="flex w-full shrink-0 justify-center lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-92px),calc(100vw-650px),740px)] lg:max-w-none">
          <ChessBoard
            fen={displayedFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'}
            orientation={current?.side ?? 'white'}
            interactive={
              Boolean(current) &&
              !queueCompleted &&
              status === 'solving' &&
              !isReviewingPast &&
              (playMode !== 'rush' || rushPhase === 'playing')
            }
            lastMove={displayedLastMove}
            moveRating={displayedRatingBadge}
            arrows={arrows}
            hintSquare={hintSquare}
            onMove={handleMove}
          />
        </div>
      </div>

      {/* RIGHT: Clean, Focused Solver Panel (Zero embedded tabs/filter clutter!) */}
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl bg-[#242934] p-4 shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:p-5 lg:h-[min(calc(100vh-36px),780px)] lg:min-w-[390px] lg:max-w-[530px]">
        {/* Desktop Header: Back to Hub + Queue Context + Elo & Streak */}
        <div className="hidden items-center justify-between gap-2 border-b border-white/8 pb-3 lg:flex">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleBackToHub}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#4aa3ff]" />
              <span>{lang === 'ru' ? 'К списку' : lang === 'uk' ? 'До списку' : 'All Puzzles'}</span>
            </button>
            <span className="truncate font-mono text-xs font-black text-[#98a4b8]">{queueLabel}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 font-mono text-sm font-black text-[#4aa3ff]">
              <Trophy className="h-3.5 w-3.5" />
              <span>{userRating}</span>
              {ratingDelta !== null && ratingDelta !== 0 && (
                <span className={ratingDelta > 0 ? 'text-[#81b64c]' : 'text-[#fa412d]'}>
                  {ratingDelta > 0 ? `+${ratingDelta}` : ratingDelta}
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 font-mono text-sm font-black text-[#ffa459]">
              <Flame className="h-3.5 w-3.5 fill-current" />
              <span>{puzzleStreak}</span>
            </span>
          </div>
        </div>

        {/* Rush Mid-Run Exit Confirmation Guard */}
        {playMode === 'rush' && rushConfirmExit && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#362226] px-3.5 py-2.5 text-xs font-bold text-[#ffd2cc]">
            <span>
              {lang === 'ru'
                ? 'Завершить текущий Штурм и выйти?'
                : lang === 'uk'
                  ? 'Завершити поточний Штурм і вийти?'
                  : 'Exit current Puzzle Rush?'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRushConfirmExit(false)}
                className="rounded-lg bg-[#242934] px-2.5 py-1 text-xs font-black text-white hover:bg-[#2e3442]"
              >
                {lang === 'ru' ? 'Остаться' : lang === 'uk' ? 'Залишитись' : 'Stay'}
              </button>
              <button
                type="button"
                onClick={handleBackToHub}
                className="rounded-lg bg-[#fa412d] px-2.5 py-1 text-xs font-black text-white hover:bg-[#e53724]"
              >
                {lang === 'ru' ? 'Выйти' : lang === 'uk' ? 'Вийти' : 'Exit'}
              </button>
            </div>
          </div>
        )}

        {/* === MODE: PUZZLE RUSH === */}
        {playMode === 'rush' ? (
          rushPhase === 'idle' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-2xl bg-[#1b1f27] p-6 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#ffa459] shadow-[0_4px_0_#c46c22]">
                <Zap className="h-8 w-8 fill-white text-white" />
              </span>
              <div>
                <h2 className="text-2xl font-black text-white">{t.puzzles.rushTitle}</h2>
                <p className="mt-2 max-w-xs text-sm font-medium text-[#98a4b8]">{t.puzzles.rushDesc}</p>
              </div>
              {bestRushScore > 0 && (
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#242934] px-4 py-2 text-sm font-black text-[#f7c631]">
                  <Trophy className="h-4.5 w-4.5" />
                  <span>
                    {t.puzzles.rushBest}: {bestRushScore}
                  </span>
                </span>
              )}
              <button
                type="button"
                disabled={pack.length === 0}
                onClick={startRush}
                className="btn-tactile btn-green flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-black disabled:opacity-50"
              >
                <Zap className="h-5 w-5 fill-current" />
                <span>{t.puzzles.rushStart}</span>
              </button>
            </div>
          ) : rushPhase === 'gameover' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4 rounded-2xl bg-[#1b1f27] p-5">
              <div className="flex flex-col items-center gap-2 border-b border-white/8 pb-4 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ffa459] shadow-[0_4px_0_#c46c22]">
                  <Trophy className="h-7 w-7 text-white" />
                </span>
                <h2 className="text-2xl font-black text-white">{t.puzzles.rushOver}</h2>
                <div className="flex items-center gap-3">
                  <span className="rounded-xl bg-[#81b64c]/20 px-4 py-1.5 text-lg font-black text-[#b0ec74]">
                    {t.puzzles.rushScore}: {rushScore}
                  </span>
                  <span className="rounded-xl bg-[#242934] px-3.5 py-1.5 text-sm font-black text-[#f7c631]">
                    {t.puzzles.rushBest}: {Math.max(bestRushScore, rushScore)}
                  </span>
                </div>
              </div>

              {missedInRush.length > 0 && (
                <div className="flex min-h-0 flex-1 flex-col gap-2">
                  <p className="text-xs font-black uppercase tracking-wider text-[#98a4b8]">
                    {t.puzzles.rushMissed} ({missedInRush.length})
                  </p>
                  <div className="flex flex-col gap-2 overflow-y-auto pr-1">
                    {missedInRush.map(({ puzzle }, i) => (
                      <button
                        key={`${puzzle.id}-${i}`}
                        type="button"
                        onClick={() => handleReviewMissedFromRush(puzzle)}
                        className="flex items-center justify-between rounded-xl bg-[#242934] px-3.5 py-2.5 text-left transition hover:bg-[#2e3442]"
                      >
                        <div className="flex items-center gap-2.5">
                          <SideIcon side={puzzle.side} size="sm" />
                          <span className="text-sm font-black text-white">
                            {localizeOpeningName(puzzle.familyId, puzzle.familyName, lang)}
                          </span>
                        </div>
                        <span className="rounded-lg bg-[#fa412d]/20 px-2 py-0.5 font-mono text-xs font-black text-[#ff9f94]">
                          {puzzle.rating}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-auto flex gap-2">
                <button
                  type="button"
                  onClick={handleBackToHub}
                  className="btn-tactile btn-slate rounded-xl px-4 py-3.5 text-sm font-black"
                >
                  {lang === 'ru' ? 'К списку' : lang === 'uk' ? 'До списку' : 'Catalog'}
                </button>
                <button
                  type="button"
                  onClick={startRush}
                  className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black"
                >
                  <Zap className="h-5 w-5 fill-current" />
                  <span>{t.puzzles.rushPlayAgain}</span>
                </button>
              </div>
            </div>
          ) : (
            /* RUSH PLAYING HUD */
            <div className="flex flex-1 flex-col gap-4">
              <div className="grid grid-cols-3 gap-2">
                <div
                  className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-3 font-mono text-2xl font-black ${
                    rushTimeLeft <= 20 ? 'bg-[#fa412d]/20 text-[#ff8678]' : 'bg-[#1b1f27] text-white'
                  }`}
                >
                  <Clock className="h-5 w-5 text-[#ffa459]" />
                  <span>{formatTimer(rushTimeLeft)}</span>
                </div>

                <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#1b1f27] px-3 py-3">
                  {Array.from({ length: RUSH_MAX_LIVES }, (_, idx) => (
                    <Heart
                      key={idx}
                      className={`h-6 w-6 transition ${
                        idx < rushLives ? 'fill-[#fa412d] text-[#fa412d]' : 'text-[#3a4254]'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-[#1b1f27] px-3 py-3 font-mono text-2xl font-black text-[#81b64c]">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>{rushScore}</span>
                </div>
              </div>

              {current && (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-[#1b1f27] p-6 text-center">
                  <div className="flex items-center gap-2">
                    <SideIcon side={current.side} size="md" />
                    <span className="text-sm font-black text-[#c8d2e3]">
                      {localizeOpeningName(current.familyId, current.familyName, lang)}
                    </span>
                    <span className="rounded-lg bg-[#242934] px-2 py-0.5 font-mono text-xs font-black text-[#98a4b8]">
                      ★ {current.rating}
                    </span>
                  </div>

                  <p className="text-xl font-black text-white">
                    {current.side === 'white' ? t.puzzles.solvePromptWhite : t.puzzles.solvePromptBlack}
                  </p>

                  {moveStep >= 2 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#223225] px-3 py-1 text-xs font-black text-[#b0ec74]">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      <span>
                        {lang === 'ru'
                          ? `Продолжай (ход ${currentPlayerMoveNumber})`
                          : lang === 'uk'
                            ? `Продовжуй (хід ${currentPlayerMoveNumber})`
                            : `Keep going (move ${currentPlayerMoveNumber})`}
                      </span>
                    </span>
                  )}

                  {rushHistory.length > 0 && (
                    <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                      {rushHistory.slice(-14).map((h, i) =>
                        h.ok ? (
                          <CheckCircle2 key={i} className="h-5 w-5 text-[#81b64c]" />
                        ) : (
                          <XCircle key={i} className="h-5 w-5 text-[#fa412d]" />
                        ),
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        ) : queueCompleted ? (
          /* === QUEUE COMPLETED CELEBRATION PANEL === */
          <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl bg-[#1b1f27] p-6 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#81b64c] shadow-[0_4px_0_#5c8a31]">
              <Trophy className="h-8 w-8 text-white" />
            </span>
            <div>
              <h2 className="text-2xl font-black text-white">
                {lang === 'ru'
                  ? 'Подборка завершена!'
                  : lang === 'uk'
                    ? 'Добірку завершено!'
                    : 'Set Completed!'}
              </h2>
              <p className="mt-1 text-sm font-medium text-[#98a4b8]">
                {lang === 'ru'
                  ? `Пройдено задач в этой очереди: ${queueMeta.total}`
                  : lang === 'uk'
                    ? `Пройдено задач у цій черзі: ${queueMeta.total}`
                    : `Finished all ${queueMeta.total} puzzles in this queue`}
              </p>
            </div>
            <div className="mt-2 flex w-full flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleBackToHub}
                className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{lang === 'ru' ? 'К списку задач' : lang === 'uk' ? 'До списку задач' : 'Back to Catalog'}</span>
              </button>
              <button
                type="button"
                onClick={handleLaunchGlobalRandom}
                className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
              >
                <Shuffle className="h-4 w-4 text-[#4aa3ff]" />
                <span>{lang === 'ru' ? 'Случайная' : lang === 'uk' ? 'Випадкова' : 'Random'}</span>
              </button>
            </div>
          </div>
        ) : !current ? (
          <div className="flex flex-1 items-center justify-center rounded-2xl bg-[#1b1f27]">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-[#4aa3ff]/25 border-t-[#4aa3ff]" />
          </div>
        ) : (
          /* === FOCUSED PUZZLE SOLVER BODY === */
          <>
            {/* Zero-Spoiler Metadata Bar */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[#1b1f27] px-2.5 py-1.5 text-xs font-black text-[#dce4f0]">
                  <SideIcon side={current.side} size="sm" />
                  <span className="truncate">
                    {localizeOpeningName(current.familyId, current.familyName, lang)}
                  </span>
                </span>
                <span className="rounded-lg bg-[#1b1f27] px-2 py-1.5 font-mono text-xs font-black text-[#98a4b8]">
                  ★ {current.rating}
                </span>
                {wasAlreadySolvedOnLoad && (
                  <span
                    className="inline-flex items-center gap-1 rounded-lg bg-[#223225] px-2 py-1.5 text-[11px] font-black text-[#b0ec74]"
                    title={
                      lang === 'ru'
                        ? 'Повторное решение не меняет рейтинг и серию'
                        : lang === 'uk'
                          ? 'Повторне розв’язання не змінює рейтинг і серію'
                          : 'Re-solving does not alter Elo or streak'
                    }
                  >
                    <Check className="h-3 w-3" strokeWidth={3} />
                    <span>{lang === 'ru' ? 'Повтор' : lang === 'uk' ? 'Повтор' : 'Review'}</span>
                  </span>
                )}
              </div>

              {!current.isSavedCollectionItem ? (
                <button
                  type="button"
                  onClick={() => void handleSaveCurrentToMyPuzzles()}
                  disabled={isCurrentBookmarked}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition ${
                    isCurrentBookmarked
                      ? 'bg-[#223225] text-[#b0ec74]'
                      : 'bg-[#2e3442] text-[#dce4f0] hover:bg-[#384052] hover:text-white'
                  }`}
                  title={isCurrentBookmarked ? t.explorer.savedPuzzle : t.explorer.savePuzzle}
                >
                  {isCurrentBookmarked ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#81b64c]" strokeWidth={2.8} />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5 shrink-0 text-[#ffa459]" strokeWidth={2.5} />
                  )}
                  <span className="whitespace-nowrap">
                    {isCurrentBookmarked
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
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDeleteSaved(current.id)}
                  className="rounded-xl bg-[#2e3442] p-2 text-[#98a4b8] hover:bg-[#fa412d]/20 hover:text-[#fa412d]"
                  title={t.puzzles.deletePuzzle}
                  aria-label={t.puzzles.deletePuzzle}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Warm Coach Solving / Feedback Card (Replaces empty dark void!) */}
            <div className="flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-y-auto rounded-2xl bg-[#1b1f27] p-4 sm:p-5">
              {status === 'checking' ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
                  <span className="h-9 w-9 animate-spin rounded-full border-4 border-[#4aa3ff]/25 border-t-[#4aa3ff]" />
                  <p className="text-sm font-black text-[#c8d2e3]">{t.puzzles.checkingMove}</p>
                </div>
              ) : status === 'reviewing_wrong' && verdict?.kind === 'wrong_refuted' ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <MoveRatingBadge rating={verdict.rating} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-[16px] font-black text-white">
                          <RichChessText
                            text={verdict.headline}
                            theme="dark"
                            boardFen={boardFen}
                            interactiveMoves={puzzleInteractiveMoves}
                            onHoverMove={setHoverMoveRef}
                          />
                        </h3>
                        <span className="shrink-0 rounded-md bg-[#2e3442] px-2 py-0.5 font-mono text-xs font-black text-white">
                          {verdict.evalText}
                        </span>
                      </div>
                      <p className="mt-1 text-[14px] font-medium leading-snug text-[#cbd5e1]">
                        <RichChessText
                          text={verdict.message}
                          theme="dark"
                          boardFen={boardFen}
                          interactiveMoves={puzzleInteractiveMoves}
                          onHoverMove={setHoverMoveRef}
                        />
                      </p>
                    </div>
                  </div>

                  {verdict.refutationUci && (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-sm font-black transition ${
                        refutationShown ? 'bg-[#362226] text-[#ffb3aa]' : 'bg-[#242934] text-[#98a4b8]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-[#fa412d]" />
                        <span>{t.puzzles.opponentReplies}:</span>
                      </span>
                      <InlineMovePill
                        fen={verdict.fenAfter}
                        uci={verdict.refutationUci}
                        lang={lang}
                        tone="danger"
                        pinned={
                          refutationArrow?.from === verdict.refutationUci.slice(0, 2) &&
                          refutationArrow?.to === verdict.refutationUci.slice(2, 4)
                        }
                        onHoverMove={(m) => {
                          if (!m) {
                            suppressHoverRef.current = false;
                            setHoverArrow(null);
                            return;
                          }
                          if (suppressHoverRef.current) return;
                          setHoverArrow({ from: m.from, to: m.to, color: 'rgba(250, 65, 45, 0.92)' });
                        }}
                        onTogglePin={(from, to) =>
                          setRefutationArrow((prev) => {
                            if (prev && prev.from === from && prev.to === to) {
                              suppressHoverRef.current = true;
                              setHoverArrow(null);
                              return null;
                            }
                            suppressHoverRef.current = false;
                            return { from, to, color: 'rgba(250, 65, 45, 0.92)' };
                          })
                        }
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleRetryWrong}
                      className="btn-tactile btn-green flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                      <span>{t.puzzles.retryMove}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShowSolution}
                      className="btn-tactile btn-slate flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-black"
                    >
                      <Eye className="h-4 w-4 shrink-0 text-[#f7c631]" />
                      <span>{t.puzzles.showSolution}</span>
                    </button>
                  </div>
                </div>
              ) : status === 'solved' ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#81b64c] shadow-[0_4px_0_#5c8a31]">
                    <CheckCircle2 className="h-8 w-8 text-white" />
                  </span>
                  <p className="text-xl font-black text-[#b0ec74]">
                    {verdict?.kind === 'alternative_winning' ? (
                      <RichChessText
                        text={verdict.headline}
                        theme="dark"
                        boardFen={boardFen}
                        interactiveMoves={puzzleInteractiveMoves}
                        onHoverMove={setHoverMoveRef}
                      />
                    ) : (
                      t.puzzles.solved
                    )}
                  </p>
                  {verdict?.kind === 'alternative_winning' && (
                    <p className="max-w-xs text-sm font-medium text-[#c8d2e3]">
                      <RichChessText
                        text={verdict.message}
                        theme="dark"
                        boardFen={boardFen}
                        interactiveMoves={puzzleInteractiveMoves}
                        onHoverMove={setHoverMoveRef}
                      />
                    </p>
                  )}
                  {wasAlreadySolvedOnLoad && (
                    <p className="text-xs font-bold text-[#8d99ae]">
                      {lang === 'ru'
                        ? 'Тренировочный повтор — рейтинг не изменился'
                        : lang === 'uk'
                          ? 'Тренувальний повтор — рейтинг не змінився'
                          : 'Practice review — rating unchanged'}
                    </p>
                  )}
                  {/* Reveal theme tags ONLY after solving (zero spoilers before!) */}
                  {current.themes.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {current.themes.map((th) => (
                        <span
                          key={th}
                          className="rounded-lg bg-[#242934] px-2.5 py-1 text-xs font-extrabold text-[#c8d2e3]"
                        >
                          {t.puzzles.themes[th]}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : isReviewingPast ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4 text-center">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#242934] px-3 py-1 text-xs font-black text-[#dce4f0]">
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ru'
                        ? 'Просмотр хода'
                        : lang === 'uk'
                          ? 'Перегляд ходу'
                          : 'Viewing earlier move'}
                    </span>
                  </span>
                  <p className="text-sm font-bold text-[#cbd5e1]">
                    {lang === 'ru'
                      ? 'Вернись к текущей позиции, чтобы сделать ход.'
                      : lang === 'uk'
                        ? 'Повернись до поточної позиції, щоб зробити хід.'
                        : 'Return to the live position to make your move.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setViewIdx(history.length - 1)}
                    className="btn-tactile btn-green inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
                  >
                    <span>
                      {lang === 'ru'
                        ? 'К текущей позиции'
                        : lang === 'uk'
                          ? 'До поточної позиції'
                          : 'Jump to live'}
                    </span>
                    <ChevronRight className="h-4 w-4" strokeWidth={2.8} />
                  </button>
                </div>
              ) : (
                /* WARM COACH SOLVING PROMPT (Zero spoilers!) */
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <CoachAvatar mood={solverCoachMood} size="md" alt={coachName} interactive />
                    <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_3px_0_rgba(0,0,0,0.22)]">
                      <span
                        className="pointer-events-none absolute top-5 -left-1.5 h-3 w-3 rotate-45 rounded-[2px] bg-white"
                        aria-hidden="true"
                      />
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#4b5669]">{coachName}</span>
                        {moveStep >= 2 && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#e8f5df] px-2 py-0.5 text-[11px] font-extrabold text-[#2f6e1c]">
                            <Check className="h-3 w-3" strokeWidth={3} />
                            <span>
                              {lang === 'ru'
                                ? `Ход ${currentPlayerMoveNumber}`
                                : lang === 'uk'
                                  ? `Хід ${currentPlayerMoveNumber}`
                                  : `Move ${currentPlayerMoveNumber}`}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="text-[15px] font-extrabold leading-snug text-[#151a22]">
                        {moveStep >= 2
                          ? lang === 'ru'
                            ? 'Отлично! Доведи комбинацию до конца.'
                            : lang === 'uk'
                              ? 'Чудово! Доведи комбінацію до кінця.'
                              : 'Nice! Finish the combination on the board.'
                          : current.side === 'white'
                            ? t.puzzles.solvePromptWhite
                            : t.puzzles.solvePromptBlack}
                      </p>
                    </div>
                  </div>

                  {hintLevel >= 1 && ideaHint && (
                    <div className="rounded-xl bg-[#332d1e] px-3.5 py-2.5 text-sm font-bold text-[#f7d875]">
                      {hintLevel === 1 ? ideaHint.idea : ideaHint.pieceNudge}
                    </div>
                  )}
                </div>
              )}

              {/* Subtle Move History Tape pinned at bottom of card */}
              {history.length > 0 && (
                <div className="mt-auto flex items-center gap-1.5 rounded-xl bg-[#242934] p-1.5">
                  <button
                    type="button"
                    onClick={() => handleStepHistory(-1)}
                    disabled={viewIdx <= 0 && status !== 'reviewing_wrong'}
                    title={`${t.explorer.prev} (←)`}
                    aria-label={t.explorer.prev}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1b1f27] text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4.5 w-4.5" strokeWidth={2.8} />
                  </button>

                  <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
                    {history.map((entry, idx) => {
                      const isSelected = idx === viewIdx && status !== 'reviewing_wrong';
                      return (
                        <button
                          key={`${idx}-${entry.san ?? 'start'}`}
                          type="button"
                          onClick={() => {
                            if (status === 'reviewing_wrong') handleRetryWrong();
                            setViewIdx(idx);
                            playMoveSound(Boolean(entry.san?.includes('x')));
                          }}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-extrabold transition ${
                            isSelected
                              ? 'bg-[#3c4557] text-white ring-2 ring-white/75'
                              : entry.isBlunderIntro
                                ? 'bg-[#2a2730] text-[#e2d4c8] hover:bg-[#36313d]'
                                : 'bg-[#1b1f27] text-[#cbd5e1] hover:bg-[#2e3442]'
                          }`}
                        >
                          <span>
                            {entry.san ??
                              (lang === 'ru' ? 'До' : lang === 'uk' ? 'До' : 'Start')}
                          </span>
                          {entry.rating && <MoveRatingBadge rating={entry.rating} size="xs" />}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStepHistory(1)}
                    disabled={viewIdx >= history.length - 1 || status === 'reviewing_wrong'}
                    title={`${t.explorer.next} (→)`}
                    aria-label={t.explorer.next}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1b1f27] text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white disabled:opacity-35"
                  >
                    <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.8} />
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Controls */}
            <div className="flex gap-2">
              {status === 'solved' ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(`/explore/${current.familyId}`)}
                    className="btn-tactile btn-slate flex items-center justify-center gap-1.5 rounded-xl px-4 py-3.5 text-sm font-black"
                  >
                    <GitBranch className="h-4.5 w-4.5 text-[#26c2a3]" />
                    <span>{t.puzzles.openInExplorer}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextInSolver}
                    className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black"
                  >
                    <span>{t.puzzles.nextPuzzle}</span>
                    <ArrowRight className="h-5 w-5" strokeWidth={2.8} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={status !== 'solving' || hintLevel === 2 || isReviewingPast}
                    onClick={handleProgressiveHint}
                    className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-black disabled:opacity-45"
                  >
                    <Lightbulb className="h-4.5 w-4.5 text-[#f7c631]" />
                    <span>
                      {hintLevel === 0
                        ? t.puzzles.hintPiece
                        : hintLevel === 1
                          ? t.puzzles.hintMove
                          : t.puzzles.showHint}
                    </span>
                  </button>
                  {status !== 'reviewing_wrong' && (
                    <button
                      type="button"
                      disabled={status === 'showing_solution'}
                      onClick={handleShowSolution}
                      className="btn-tactile btn-slate flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-3 text-sm font-black disabled:opacity-45"
                      title={t.puzzles.showSolution}
                      aria-label={t.puzzles.showSolution}
                    >
                      <Eye className="h-4.5 w-4.5 text-[#98a4b8]" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNextInSolver}
                    className="btn-tactile btn-slate flex items-center justify-center rounded-xl px-4 py-3 text-sm font-black"
                    title={
                      lang === 'ru'
                        ? 'Пропустить (без потери рейтинга)'
                        : lang === 'uk'
                          ? 'Пропустити (без втрати рейтингу)'
                          : 'Skip (no Elo penalty)'
                    }
                    aria-label="Skip puzzle"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
