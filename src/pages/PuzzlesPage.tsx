import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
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
  Puzzle,
  RotateCcw,
  SlidersHorizontal,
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
import { CustomSelect } from '../components/ui/CustomSelect';
import { useT } from '../i18n/useT';
import { getAllOpeningNameAliases, localizeOpeningName, localizePuzzleTitle } from '../i18n/openingNames';
import { uciToSan } from '../utils/chessHelpers';
import { useAppStore } from '../store/useAppStore';
import { playErrorSound, playMoveSound, playSuccessSound } from '../utils/sound';
import type { CustomPuzzle, MoveRating, PuzzlePackItem, PuzzleTheme } from '../types/chess';

type PuzzleTab = 'rated' | 'rush' | 'saved';
type SolveStatus = 'intro' | 'solving' | 'checking' | 'reviewing_wrong' | 'showing_solution' | 'solved';
type RushPhase = 'idle' | 'playing' | 'gameover';

interface ActivePuzzle {
  id: string;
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
}

interface PuzzleHistoryEntry {
  fen: string;
  san: string | null;
  lastMove: { from: string; to: string } | null;
  rating?: MoveRating;
  isBlunderIntro?: boolean;
}

const ALL_THEMES: PuzzleTheme[] = ['opening', 'positional', 'fork', 'pin', 'mate', 'tactics'];
const RUSH_DURATION_SEC = 180;
const RUSH_MAX_LIVES = 3;

function packToActive(p: PuzzlePackItem): ActivePuzzle {
  return {
    id: p.id,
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
  };
}

function savedToActive(p: CustomPuzzle): ActivePuzzle {
  return {
    id: p.id,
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
  const [searchParams] = useSearchParams();
  const lang = useAppStore((s) => s.lang);

  // Data & profile
  const [pack, setPack] = useState<PuzzlePackItem[]>([]);
  const [packLoading, setPackLoading] = useState(true);
  const [savedPuzzles, setSavedPuzzles] = useState<CustomPuzzle[]>([]);
  const [userRating, setUserRating] = useState(1200);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [puzzleStreak, setPuzzleStreak] = useState(0);
  const [bestRushScore, setBestRushScore] = useState(0);
  const [solvedIds, setSolvedIds] = useState<Set<string>>(new Set());
  const recentIdsRef = useRef<Set<string>>(new Set());

  // Navigation & Filters
  const rawTab = searchParams.get('tab');
  const fromCourse = searchParams.get('fromCourse') === '1';
  const courseOpeningId = searchParams.get('opening') || '';
  const courseVariationId = searchParams.get('variation') || '';
  const courseSideParam = searchParams.get('side');
  const courseSide = courseSideParam === 'white' || courseSideParam === 'black' ? courseSideParam : null;
  const [tab, setTab] = useState<PuzzleTab>(
    rawTab === 'saved' || rawTab === 'rush' || rawTab === 'rated' ? rawTab : 'rated',
  );
  const [familyFilter, setFamilyFilter] = useState<string>(() => searchParams.get('opening') || 'all');
  const [themeFilter, setThemeFilter] = useState<PuzzleTheme | 'all'>('all');
  const [savedIdx, setSavedIdx] = useState(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [savedCurrent, setSavedCurrent] = useState(false);

  // Active puzzle solving state
  const [current, setCurrent] = useState<ActivePuzzle | null>(null);
  const [boardFen, setBoardFen] = useState<string>('');
  const [overrideFen, setOverrideFen] = useState<string | null>(null);
  const [moveStep, setMoveStep] = useState(0);
  const [status, setStatus] = useState<SolveStatus>('solving');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [hadMistakeOrFullHint, setHadMistakeOrFullHint] = useState(false);
  const [eloRecordedForCurrent, setEloRecordedForCurrent] = useState(false);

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

  useEffect(() => {
    setHoverMoveRef(null);
  }, [boardFen, status, current?.id]);

  // Puzzle Rush state
  const [rushPhase, setRushPhase] = useState<RushPhase>('idle');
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
      setPackLoading(false);
    });
    return () => {
      alive = false;
      clearTimers();
      stockfish.stop();
    };
  }, [clearTimers]);

  // Mount any puzzle into the interactive board with animated opponent blunder intro!
  const loadActivePuzzle = useCallback(
    (puzzle: ActivePuzzle | null) => {
      epochRef.current += 1;
      const epoch = epochRef.current;
      clearTimers();
      stockfish.stop();

      setCurrent(puzzle);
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
        // Show pre-blunder position, then smoothly animate opponent's mistake!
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
    [clearTimers, schedule],
  );

  // Pick next adaptive puzzle for 'rated' tab
  const pickNextRated = useCallback(
    (ratingOverride?: number, solvedOverride?: Set<string>) => {
      const next = pickAdaptivePuzzle({
        pool: pack,
        targetRating: ratingOverride ?? userRating,
        solvedIds: solvedOverride ?? solvedIds,
        recentIds: recentIdsRef.current,
        familyFilter,
        themeFilter,
        sideFilter: fromCourse ? courseSide : null,
        fallbackToOpeningPool: fromCourse || familyFilter !== 'all',
      });
      if (next) {
        recentIdsRef.current.add(next.id);
        if (recentIdsRef.current.size > 30) {
          recentIdsRef.current.clear();
          recentIdsRef.current.add(next.id);
        }
        loadActivePuzzle(packToActive(next));
      } else {
        loadActivePuzzle(null);
      }
    },
    [courseSide, familyFilter, fromCourse, loadActivePuzzle, pack, solvedIds, themeFilter, userRating],
  );

  // Initial load for rated & saved tabs when filters/pack change
  useEffect(() => {
    if (packLoading) return;
    if (tab === 'rated') {
      pickNextRated();
    } else if (tab === 'saved') {
      const filteredSaved =
        familyFilter === 'all' ? savedPuzzles : savedPuzzles.filter((p) => p.familyId === familyFilter);
      const item = filteredSaved[savedIdx % Math.max(1, filteredSaved.length)] ?? null;
      loadActivePuzzle(item ? savedToActive(item) : null);
    }
    // Intentionally scoped to filter/tab/packLoading transitions so solving doesn't auto-jump
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, familyFilter, themeFilter, packLoading, savedIdx]);

  // Puzzle Rush countdown timer
  useEffect(() => {
    if (tab !== 'rush' || rushPhase !== 'playing') return;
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
  }, [rushPhase, tab]);

  // Save best Rush score on gameover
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
    setRushPhase('playing');

    const first = pickRushPuzzle(pack, 0, rushUsedIdsRef.current);
    if (first) {
      rushUsedIdsRef.current.add(first.id);
      loadActivePuzzle(packToActive(first));
    }
  }, [loadActivePuzzle, pack]);

  const advanceRushNext = useCallback(
    (nextScore: number) => {
      const next = pickRushPuzzle(pack, nextScore, rushUsedIdsRef.current);
      if (next) {
        rushUsedIdsRef.current.add(next.id);
        loadActivePuzzle(packToActive(next));
      } else {
        setRushPhase('gameover');
      }
    },
    [loadActivePuzzle, pack],
  );

  // Unique opening families available for the filter dropdown
  const availableFamilies = useMemo(() => {
    const map = new Map<string, string>();
    const source = tab === 'saved' ? savedPuzzles : pack;
    for (const p of source) {
      if (!map.has(p.familyId)) {
        map.set(p.familyId, p.familyName);
      }
    }
    return Array.from(map.entries()).sort((a, b) =>
      localizeOpeningName(a[0], a[1], lang).localeCompare(localizeOpeningName(b[0], b[1], lang)),
    );
  }, [lang, pack, savedPuzzles, tab]);

  const expectedUci = current?.solutionMoves[moveStep] ?? '';
  const totalPlayerMoves = current ? Math.ceil(current.solutionMoves.length / 2) : 1;
  const currentPlayerMoveNumber = Math.min(totalPlayerMoves, Math.floor(moveStep / 2) + 1);

  // Conceptual non-spoiler hint for current puzzle step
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

      if (tab === 'rush' && rushPhase === 'playing') {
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

      if (tab === 'saved') {
        const rec = savedPuzzles.find((s) => s.id === puzzle.id);
        if (rec) {
          const nextSolved = rec.solvedCount + 1;
          const nextAttempts = rec.attempts + 1;
          void db.puzzles.update(rec.id, {
            solvedCount: nextSolved,
            attempts: nextAttempts,
          });
          setSavedPuzzles((prev) =>
            prev.map((p) => (p.id === rec.id ? { ...p, solvedCount: nextSolved, attempts: nextAttempts } : p)),
          );
        }
      }

      if (fromCourse && courseOpeningId && courseVariationId && courseSide && solvedCleanly) {
        void recordTrackTacticSolved({
          familyId: courseOpeningId,
          side: courseSide,
          variationId: courseVariationId,
          puzzleId: puzzle.id,
        });
      }

      if (tab === 'rated' && !eloRecordedForCurrent) {
        setEloRecordedForCurrent(true);
        if (solvedCleanly) {
          const { newRating, delta } = computePuzzleElo(userRating, puzzle.rating, true);
          setRatingDelta(delta);
          void savePuzzleOutcome({ puzzleId: puzzle.id, solvedCleanly: true, newRating }).then((st) => {
            setUserRating(st.rating);
            setPuzzleStreak(st.streak);
            setSolvedIds(new Set(st.solvedIds));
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
      rushPhase,
      rushScore,
      savedPuzzles,
      schedule,
      tab,
      userRating,
    ],
  );

  // Record a rated Elo penalty at most once per puzzle
  const recordRatedMissOnce = useCallback(
    (puzzle: ActivePuzzle) => {
      if (tab !== 'rated' || eloRecordedForCurrent) return;
      setEloRecordedForCurrent(true);
      const { newRating, delta } = computePuzzleElo(userRating, puzzle.rating, false);
      setRatingDelta(delta);
      void savePuzzleOutcome({ puzzleId: puzzle.id, solvedCleanly: false, newRating }).then((st) => {
        setUserRating(st.rating);
        setPuzzleStreak(st.streak);
      });
    },
    [eloRecordedForCurrent, tab, userRating],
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
          setRatingBadge({
            square: to,
            rating: playerMoveRating,
          });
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

      // 2. Rush mode: fast check (instant mate wins, otherwise -1 heart & next!)
      if (tab === 'rush' && rushPhase === 'playing') {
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

      // 3. Rated / Saved mode: animate move & run Stockfish 19 judge (accepts alt wins, refutes mistakes!)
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

          // Genuine failed attempt -> explain WHY + animate opponent's refutation!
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
      recordRatedMissOnce,
      rushLives,
      rushPhase,
      rushScore,
      schedule,
      status,
      tab,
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

  // Step backward / forward through played puzzle moves (including pre-blunder setup!)
  const handleStepHistory = useCallback(
    (delta: number) => {
      if (status === 'intro' || status === 'checking' || status === 'showing_solution') return;
      // Pressing Back while reviewing a wrong move acts as instant "Undo wrong move"!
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

  // Keyboard ArrowLeft / ArrowRight scrubbing through puzzle moves
  useEffect(() => {
    if (tab === 'rush' && rushPhase === 'playing') return;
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
  }, [handleStepHistory, rushPhase, tab]);

  // Play out the remaining solution moves step-by-step with smooth animations!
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

  const handleNext = () => {
    if (tab === 'saved') {
      setSavedIdx((prev) => prev + 1);
    } else if (tab === 'rated') {
      pickNextRated();
    }
  };

  const handleDeleteSaved = async (id: string) => {
    await db.puzzles.delete(id);
    setSavedPuzzles((prev) => prev.filter((p) => p.id !== id));
    setSavedIdx(0);
  };

  const isCurrentBookmarked = useMemo(() => {
    if (savedCurrent) return true;
    if (!current || tab !== 'rated') return false;
    const savedId = `pack-${current.id}`;
    return savedPuzzles.some((p) => p.id === savedId || p.fen === current.fen);
  }, [current, savedCurrent, savedPuzzles, tab]);

  const handleSaveCurrentToMyPuzzles = useCallback(async () => {
    if (!current || tab !== 'rated') return;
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
      solvedCount: 0,
      attempts: 0,
      createdAt: Date.now(),
    };
    await db.puzzles.put(record);
    setSavedPuzzles((prev) => [record, ...prev.filter((p) => p.id !== savedId)]);
    setSavedCurrent(true);
  }, [current, lang, tab]);

  const handleReviewMissedFromRush = (item: PuzzlePackItem) => {
    setTab('rated');
    setRushPhase('idle');
    loadActivePuzzle(packToActive(item));
  };

  const isReviewingPast = history.length > 0 && viewIdx < history.length - 1;
  const viewedEntry = isReviewingPast ? history[viewIdx] : null;

  // Board arrows & hint square (hidden while scrubbing historical moves so old hints don't misalign)
  const arrows: BoardArrow[] = useMemo(() => {
    if (hoverMoveRef) {
      return [
        {
          from: hoverMoveRef.from,
          to: hoverMoveRef.to,
          color: getMovePreviewArrowColor(hoverMoveRef),
        },
      ];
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

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Full-Scale Chess.com Animated Board */}
      <div className="flex w-full shrink-0 justify-center lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-92px),calc(100vw-650px),740px)] lg:max-w-none">
          <ChessBoard
            fen={displayedFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'}
            orientation={current?.side ?? 'white'}
            interactive={
              Boolean(current) &&
              status === 'solving' &&
              !isReviewingPast &&
              (tab !== 'rush' || rushPhase === 'playing')
            }
            lastMove={displayedLastMove}
            moveRating={displayedRatingBadge}
            arrows={arrows}
            hintSquare={hintSquare}
            onMove={handleMove}
          />
        </div>
      </div>

      {/* RIGHT: Tall Puzzle Inspector Panel */}
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),780px)] lg:min-w-[390px] lg:max-w-[530px]">
        {/* Header + Adaptive Elo Rating & Streak */}
        <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4aa3ff] shadow-[0_3px_0_#2573c4]">
              <Puzzle className="h-5 w-5 text-white" strokeWidth={2.5} />
            </span>
            <h1 className="text-xl font-black tracking-tight text-white">{t.puzzles.title}</h1>
          </div>

          <div className="flex items-center gap-2">
            {fromCourse && courseOpeningId && (
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/opening/${encodeURIComponent(courseOpeningId)}?side=${courseSide || 'white'}${
                      courseVariationId ? `&variation=${encodeURIComponent(courseVariationId)}` : ''
                    }`,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
              >
                <BookOpen className="h-4 w-4 text-[#81b64c]" />
                <span>{lang === 'ru' ? 'К курсу' : lang === 'uk' ? 'До курсу' : 'Course'}</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-1.5 font-mono text-sm font-black text-[#4aa3ff]">
              <Trophy className="h-4 w-4" />
              <span>{userRating}</span>
              {ratingDelta !== null && ratingDelta !== 0 && (
                <span className={ratingDelta > 0 ? 'text-[#81b64c]' : 'text-[#fa412d]'}>
                  {ratingDelta > 0 ? `+${ratingDelta}` : ratingDelta}
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 text-sm font-black text-[#ffa459]">
              <Flame className="h-4 w-4 fill-current" />
              <span>{puzzleStreak}</span>
            </span>
          </div>
        </div>

        {/* 3-Mode Tab Switcher: Puzzles | Rush | Saved */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#181b22] p-1">
          {(
            [
              { id: 'rated', label: `${t.puzzles.curated} (${pack.length})`, activeBg: 'bg-[#4aa3ff]' },
              { id: 'rush', label: t.puzzles.rush, activeBg: 'bg-[#ffa459]' },
              { id: 'saved', label: `${t.puzzles.saved} (${savedPuzzles.length})`, activeBg: 'bg-[#26c2a3]' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                clearTimers();
                setTab(item.id);
                if (item.id === 'rush') {
                  setRushPhase('idle');
                }
              }}
              className={`rounded-lg py-2 text-[13px] font-black transition ${
                tab === item.id ? `${item.activeBg} text-white` : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* === MODE: PUZZLE RUSH === */}
        {tab === 'rush' ? (
          rushPhase === 'idle' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-2xl bg-[#1b1f27] p-6 text-center">
              <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#ffa459] shadow-[0_5px_0_#c46c22]">
                <Zap className="h-10 w-10 fill-white text-white" />
              </span>
              <div>
                <h2 className="text-2xl font-black text-white">{t.puzzles.rushTitle}</h2>
                <p className="mt-2 max-w-xs text-sm font-bold text-[#98a4b8]">{t.puzzles.rushDesc}</p>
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

              <button
                type="button"
                onClick={startRush}
                className="btn-tactile btn-green mt-auto flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black"
              >
                <Zap className="h-5 w-5 fill-current" />
                <span>{t.puzzles.rushPlayAgain}</span>
              </button>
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
                      {current.rating}
                    </span>
                  </div>

                  <p className="text-xl font-black text-white">
                    {current.side === 'white' ? t.puzzles.solvePromptWhite : t.puzzles.solvePromptBlack}
                  </p>

                  {totalPlayerMoves > 1 && (
                    <span className="rounded-lg bg-[#242934] px-3 py-1 text-xs font-black text-[#98a4b8]">
                      {t.puzzles.stepLabel} {currentPlayerMoveNumber} / {totalPlayerMoves}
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
        ) : (
          /* === MODES: RATED ADAPTIVE PUZZLES & SAVED PUZZLES === */
          <>
            {/* Mobile Compact Filter Toggle Bar (< lg) */}
            {(tab === 'rated' || savedPuzzles.length > 0) && (
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#181b22] px-3 py-2 text-left text-xs font-extrabold text-[#cbd5e1] lg:hidden"
              >
                <span className="min-w-0 truncate">
                  {familyFilter === 'all'
                    ? t.puzzles.filterAll
                    : localizeOpeningName(
                        familyFilter,
                        availableFamilies.find(([id]) => id === familyFilter)?.[1] ?? familyFilter,
                        lang,
                      )}
                  {tab === 'rated' && (
                    <span className="text-[#8d99ae]">
                      {' · '}
                      {themeFilter === 'all' ? t.puzzles.filterAllThemes : t.puzzles.themes[themeFilter]}
                    </span>
                  )}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#262c38] px-2 py-1 text-[11px] font-black text-white">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {mobileFiltersOpen
                      ? lang === 'ru'
                        ? 'Скрыть'
                        : lang === 'uk'
                          ? 'Сховати'
                          : 'Hide'
                      : lang === 'ru'
                        ? 'Фильтры'
                        : lang === 'uk'
                          ? 'Фільтри'
                          : 'Filters'}
                  </span>
                </span>
              </button>
            )}

            {/* Opening & Theme Filters (collapsible on mobile, always shown on desktop) */}
            {(tab === 'rated' || savedPuzzles.length > 0) && (
              <div
                className={`${mobileFiltersOpen ? 'grid' : 'hidden'} gap-2 lg:grid ${
                  tab === 'rated' ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                <CustomSelect
                  value={familyFilter}
                  onChange={(val) => {
                    setFamilyFilter(val);
                    setSavedIdx(0);
                  }}
                  ariaLabel={t.puzzles.filterAll}
                  accent="blue"
                  searchable={availableFamilies.length > 8}
                  searchPlaceholder={t.library.searchPlaceholder}
                  options={[
                    { value: 'all', label: t.puzzles.filterAll },
                    ...availableFamilies.map(([id, name]) => ({
                      value: id,
                      label: localizeOpeningName(id, name, lang),
                      searchText: getAllOpeningNameAliases(id, name),
                    })),
                  ]}
                />

                {tab === 'rated' && (
                  <CustomSelect
                    value={themeFilter}
                    onChange={(val) => setThemeFilter(val as PuzzleTheme | 'all')}
                    ariaLabel={t.puzzles.filterAllThemes}
                    accent="blue"
                    searchable={false}
                    options={[
                      { value: 'all', label: t.puzzles.filterAllThemes },
                      ...ALL_THEMES.map((th) => ({
                        value: th,
                        label: t.puzzles.themes[th],
                      })),
                    ]}
                  />
                )}
              </div>
            )}

            {packLoading ? (
              <div className="flex flex-1 items-center justify-center rounded-2xl bg-[#1b1f27]">
                <span className="h-10 w-10 animate-spin rounded-full border-4 border-[#4aa3ff]/25 border-t-[#4aa3ff]" />
              </div>
            ) : !current ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl bg-[#1b1f27] p-6 text-center">
                {tab === 'saved' ? (
                  <>
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2e261f] text-[#ffa459]">
                      <BookmarkPlus className="h-7 w-7" strokeWidth={2.4} />
                    </span>
                    <div className="max-w-xs space-y-1.5">
                      <h2 className="text-lg font-black text-white">
                        {lang === 'ru'
                          ? 'Личная коллекция пуста'
                          : lang === 'uk'
                            ? 'Особиста колекція порожня'
                            : 'No saved puzzles yet'}
                      </h2>
                      <p className="text-[13.5px] font-bold leading-snug text-[#98a4b8]">
                        {lang === 'ru'
                          ? 'Нажимай оранжевую кнопку закладки «В мои» в Задачках, Дереве или после ошибки в Тренировке — позиция сохранится сюда.'
                          : lang === 'uk'
                            ? 'Натискай помаранчеву кнопку закладки «У мої» у Задачах, Дереві або після помилки у Тренуванні — позиція збережеться сюди.'
                            : 'Tap the orange Bookmark button in Puzzles, Tree, or after a mistake in Trainer to save positions here for review.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('rated')}
                        className="btn-tactile btn-green inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
                      >
                        <Puzzle className="h-4 w-4" />
                        <span>
                          {t.puzzles.curated} ({pack.length})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/explore/start')}
                        className="btn-tactile btn-slate inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
                      >
                        <GitBranch className="h-4 w-4 text-[#26c2a3]" />
                        <span>{t.nav.explorer}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <Puzzle className="h-12 w-12 text-[#4aa3ff]/50" />
                    <p className="max-w-xs text-sm font-extrabold text-[#98a4b8]">{t.puzzles.emptyFilter}</p>
                    {(familyFilter !== 'all' || themeFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setFamilyFilter('all');
                          setThemeFilter('all');
                        }}
                        className="btn-tactile btn-green rounded-xl px-4 py-2 text-sm font-black"
                      >
                        {t.library.clearFilters}
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <>
                {/* Puzzle Metadata Header (NO spoilers in title!) */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b1f27] px-3 py-1.5 text-xs font-black text-[#dce4f0]">
                      <SideIcon side={current.side} size="sm" />
                      <span>{localizeOpeningName(current.familyId, current.familyName, lang)}</span>
                    </span>
                    <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1.5 font-mono text-xs font-black text-[#98a4b8]">
                      ★ {current.rating}
                    </span>
                    {totalPlayerMoves > 1 && (
                      <span className="rounded-lg bg-[#4aa3ff]/18 px-2.5 py-1.5 text-xs font-black text-[#8dc7ff]">
                        {t.puzzles.stepLabel} {currentPlayerMoveNumber} / {totalPlayerMoves}
                      </span>
                    )}
                  </div>

                  {tab === 'rated' && (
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
                  )}

                  {tab === 'saved' && (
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

                {/* Main Feedback / Solving Card */}
                <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 overflow-y-auto rounded-2xl bg-[#1b1f27] p-5">
                  {status === 'checking' ? (
                    <div className="flex flex-col items-center gap-3 text-center">
                      <span className="h-10 w-10 animate-spin rounded-full border-4 border-[#4aa3ff]/25 border-t-[#4aa3ff]" />
                      <p className="text-base font-black text-[#c8d2e3]">{t.puzzles.checkingMove}</p>
                    </div>
                  ) : status === 'reviewing_wrong' && verdict?.kind === 'wrong_refuted' ? (
                    /* CHESS.COM WRONG MOVE + ANIMATED REFUTATION CARD */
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
                          <p className="mt-1 text-[14px] font-bold leading-snug text-[#cbd5e1]">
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
                    <div className="flex flex-col items-center gap-3 text-center">
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#26c2a3] shadow-[0_4px_0_#188c75]">
                        <CheckCircle2 className="h-9 w-9 text-white" />
                      </span>
                      <p className="text-2xl font-black text-[#58ebd0]">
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
                        <p className="max-w-xs text-sm font-bold text-[#c8d2e3]">
                          <RichChessText
                            text={verdict.message}
                            theme="dark"
                            boardFen={boardFen}
                            interactiveMoves={puzzleInteractiveMoves}
                            onHoverMove={setHoverMoveRef}
                          />
                        </p>
                      )}
                      {/* Reveal theme tags ONLY after solving (no spoilers before!) */}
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
                  ) : (
                    /* SOLVING PROMPT (No title spoilers!) */
                    <div className="flex flex-col items-center gap-3 text-center">
                      {isReviewingPast ? (
                        <>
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
                          <p className="text-base font-extrabold text-[#cbd5e1]">
                            {lang === 'ru'
                              ? 'Вернись к текущей позиции, чтобы сделать ход.'
                              : lang === 'uk'
                                ? 'Повернись до поточної позиції, щоб зробити хід.'
                                : 'Return to the current position to play your move.'}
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
                        </>
                      ) : (
                        <>
                          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#4aa3ff] shadow-[0_4px_0_#2573c4]">
                            <Puzzle className="h-7 w-7 text-white" />
                          </span>
                          {moveStep >= 2 && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#223225] px-2.5 py-1 text-xs font-black text-[#b0ec74]">
                              <Check className="h-3.5 w-3.5" strokeWidth={3} />
                              <span>
                                {lang === 'ru'
                                  ? 'Отлично! Продолжай'
                                  : lang === 'uk'
                                    ? 'Чудово! Продовжуй'
                                    : 'Nice! Keep going'}
                              </span>
                            </span>
                          )}
                          <p className="text-xl font-black text-white">
                            {current.side === 'white' ? t.puzzles.solvePromptWhite : t.puzzles.solvePromptBlack}
                          </p>
                          {tab === 'saved' && current.title && (
                            <p className="text-xs font-extrabold text-[#98a4b8]">
                              {localizePuzzleTitle(current.id, current.title, lang)}
                            </p>
                          )}
                          {hintLevel >= 1 && ideaHint && (
                            <div className="mt-1 rounded-xl bg-[#332d1e] px-4 py-2.5 text-sm font-bold text-[#f7d875]">
                              {hintLevel === 1 ? ideaHint.idea : ideaHint.pieceNudge}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Interactive Move History Tape & Step Back/Forward Controls */}
                {history.length > 0 && (
                  <div className="flex items-center gap-1.5 rounded-xl bg-[#181b22] p-1.5">
                    <button
                      type="button"
                      onClick={() => handleStepHistory(-1)}
                      disabled={viewIdx <= 0 && status !== 'reviewing_wrong'}
                      title={`${t.explorer.prev} (←)`}
                      aria-label={t.explorer.prev}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#262c38] text-[#dce4f0] transition hover:bg-[#323949] hover:text-white disabled:opacity-35"
                    >
                      <ChevronLeft className="h-4.5 w-4.5" strokeWidth={2.8} />
                    </button>

                    <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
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
                                  : 'bg-[#262c38] text-[#cbd5e1] hover:bg-[#323949]'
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
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#262c38] text-[#dce4f0] transition hover:bg-[#323949] hover:text-white disabled:opacity-35"
                    >
                      <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.8} />
                    </button>
                  </div>
                )}

                {/* Bottom Controls */}
                <div className="flex gap-2.5">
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
                        onClick={handleNext}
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
                        >
                          <Eye className="h-4.5 w-4.5 text-[#98a4b8]" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleNext}
                        className="btn-tactile btn-slate flex items-center justify-center rounded-xl px-4 py-3 text-sm font-black"
                        title={t.puzzles.nextPuzzle}
                      >
                        <ArrowRight className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
