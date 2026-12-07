import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  CornerUpLeft,
  Pause,
  Play,
  RotateCcw,
  Square as StopIcon,
} from 'lucide-react';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { EvalBar } from '../components/chess/EvalBar';
import { MoveRatingBadge, RATING_META } from '../components/chess/MoveRatingBadge';
import { PieceGlyph } from '../components/chess/MoveChipCard';
import {
  getMovePreviewArrowColor,
  parseSingleMoveSan,
  RichChessText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { SideIcon } from '../components/chess/SideIcon';
import { CoachAvatar, type CoachMood } from '../components/coach/CoachAvatar';
import { EvalGraph } from '../components/review/EvalGraph';
import { ReviewImportHub } from '../components/review/ReviewImportHub';
import { getCoachName } from '../data/coaches';
import { loadOpeningsIndex } from '../data/openingsLoader';
import { db } from '../db/database';
import { parsePgnGames, type ImportedGameRaw } from '../engine/gameImporter';
import {
  ALL_REVIEW_RATINGS,
  decodePgnFromUrl,
  runFullGameReview,
} from '../engine/gameReviewEngine';
import { buildRuleCoachFeedback } from '../engine/ruleCoach';
import { buildAnnotatedPgn } from '../engine/reviewInsights';
import { stockfish } from '../engine/stockfishClient';
import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { useT } from '../i18n/useT';
import { useAppStore } from '../store/useAppStore';
import { formatEvalLabel, INITIAL_FEN } from '../utils/chessHelpers';
import { playErrorSound, playMoveSound, playSuccessSound } from '../utils/sound';
import type {
  EngineEval,
  FullGameReviewRecord,
  MoveRating,
  OpeningFamilySummary,
  ReviewedMove,
  Side,
} from '../types/chess';

type ReviewView = 'summary' | 'moves';

const BEST_ARROW_COLOR = 'rgba(129, 182, 76, 0.92)';
const KEY_MOMENT_RATINGS = new Set<MoveRating>(['brilliant', 'great', 'mistake', 'miss', 'blunder']);

interface WhatIfState {
  basePly: number;
  fen: string;
  lastMove: { from: string; to: string };
  san: string;
  evalData: EngineEval | null;
  thinking: boolean;
}

interface RetryState {
  targetPly: number;
  status: 'prompt' | 'wrong' | 'solved';
  triedSan?: string;
}

function getMoveTextColor(rating: MoveRating | null): string {
  switch (rating) {
    case 'brilliant':
      return 'text-[#26c2a3]';
    case 'great':
      return 'text-[#5c9ee6]';
    case 'best':
      return 'text-[#96d15a]';
    case 'inaccuracy':
      return 'text-[#f7c631]';
    case 'mistake':
      return 'text-[#ffa459]';
    case 'miss':
      return 'text-[#ff7769]';
    case 'blunder':
      return 'text-[#ff6352]';
    default:
      return 'text-[#dce4f0]';
  }
}

export function ReviewPage() {
  const t = useT();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, coachId, setPromptContext } = useAppStore();
  const coachName = getCoachName(coachId, lang);

  const [families, setFamilies] = useState<OpeningFamilySummary[]>([]);
  const [savedReviews, setSavedReviews] = useState<FullGameReviewRecord[]>([]);
  const [depth, setDepth] = useState<12 | 16>(12);

  // Active review session state
  const [review, setReview] = useState<FullGameReviewRecord | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<Side>('white');
  const [view, setView] = useState<ReviewView>('summary');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);

  // Interactive "Retry Mistake" & "What-If" exploration
  const [retryState, setRetryState] = useState<RetryState | null>(null);
  const [whatIf, setWhatIf] = useState<WhatIfState | null>(null);

  const runEpochRef = useRef(0);
  const activeMoveRowRef = useRef<HTMLButtonElement | null>(null);
  const lastHandledPayloadRef = useRef<string | null>(null);

  const refreshSavedReviews = useCallback(async () => {
    try {
      const list = await db.fullReviews.orderBy('analyzedAt').reverse().limit(40).toArray();
      setSavedReviews(list);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void loadOpeningsIndex().then((idx) => setFamilies(idx.families));
    void refreshSavedReviews();
    return () => {
      runEpochRef.current += 1;
      stockfish.stop();
    };
  }, [refreshSavedReviews]);

  const startGameAnalysis = useCallback(
    (game: ImportedGameRaw, opts?: { familiesList?: OpeningFamilySummary[] }) => {
      const fams = opts?.familiesList ?? families;
      runEpochRef.current += 1;
      const myEpoch = runEpochRef.current;

      stockfish.stop();
      setAnalyzing(true);
      setIsAutoPlaying(false);
      setCurrentPly(0);
      setOrientation(game.playerSide);
      setView('summary');
      setRetryState(null);
      setWhatIf(null);
      setHoverMoveRef(null);
      setCopiedPgn(false);

      void runFullGameReview({
        game,
        families: fams,
        depth,
        useCloudEval: true,
        shouldAbort: () => myEpoch !== runEpochRef.current,
        onProgress: (partial) => {
          if (myEpoch !== runEpochRef.current) return;
          setReview(partial);
        },
        persist: true,
      })
        .then((finalRev) => {
          if (myEpoch !== runEpochRef.current) return;
          if (finalRev) {
            setReview(finalRev);
            void refreshSavedReviews();
          }
          setAnalyzing(false);
        })
        .catch(() => {
          if (myEpoch === runEpochRef.current) {
            setAnalyzing(false);
          }
        });
    },
    [depth, families, refreshSavedReviews],
  );

  // Auto-import PGN from Browser Extension or shared URL (?pgn=... or #pgn=...)
  useEffect(() => {
    if (families.length === 0) return;

    const queryPgn = searchParams.get('pgn');
    const hashRaw = location.hash.startsWith('#pgn=') ? location.hash.slice(5) : null;
    const rawPayload = queryPgn || hashRaw;
    if (!rawPayload || lastHandledPayloadRef.current === rawPayload) return;

    lastHandledPayloadRef.current = rawPayload;
    const decoded = decodePgnFromUrl(rawPayload);
    if (!decoded) return;

    const srcParam = searchParams.get('source');
    const source: 'chesscom' | 'lichess' | 'pgn' =
      srcParam === 'chesscom' ? 'chesscom' : srcParam === 'lichess' ? 'lichess' : 'pgn';
    const userHint = searchParams.get('user') ?? undefined;
    const sideParam = searchParams.get('side');
    const defaultSide: Side = sideParam === 'black' ? 'black' : 'white';

    const parsed = parsePgnGames({
      rawPgn: decoded,
      source,
      usernameHint: userHint,
      defaultSide,
      maxGames: 1,
    });

    if (parsed.length > 0) {
      if (queryPgn) {
        setSearchParams({}, { replace: true });
      }
      if (hashRaw) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      startGameAnalysis(parsed[0], { familiesList: families });
    }
  }, [families, location.hash, searchParams, setSearchParams, startGameAnalysis]);

  const handleStopAnalysis = () => {
    runEpochRef.current += 1;
    stockfish.stop();
    setAnalyzing(false);
  };

  const handleBackToHub = () => {
    handleStopAnalysis();
    setIsAutoPlaying(false);
    setReview(null);
    setCurrentPly(0);
    setView('summary');
    setRetryState(null);
    setWhatIf(null);
    setHoverMoveRef(null);
  };

  const handleOpenSavedReview = (saved: FullGameReviewRecord) => {
    handleStopAnalysis();
    setIsAutoPlaying(false);
    setReview(saved);
    setCurrentPly(0);
    setOrientation(saved.playerSide);
    setView('summary');
    setRetryState(null);
    setWhatIf(null);
    setHoverMoveRef(null);
    setCopiedPgn(false);
  };

  const handleDeleteSavedReview = async (id: string) => {
    try {
      await db.fullReviews.delete(id);
      setSavedReviews((prev) => prev.filter((r) => r.id !== id));
    } catch {
      /* ignore */
    }
  };

  const jumpToPly = useCallback(
    (ply: number, openWalkthrough = false) => {
      if (!review) return;
      const clamped = Math.max(0, Math.min(review.moves.length, ply));
      if (clamped !== currentPly && clamped > 0) {
        const mv = review.moves[clamped - 1];
        playMoveSound(Boolean(mv?.san.includes('x')));
      }
      setCurrentPly(clamped);
      if (openWalkthrough) setView('moves');
      setRetryState(null);
      setWhatIf(null);
      setHoverMoveRef(null);
    },
    [currentPly, review],
  );

  const handleStartWalkthrough = () => {
    if (!review) return;
    setIsAutoPlaying(false);
    const startPly = currentPly > 0 ? currentPly : Math.min(1, review.moves.length);
    jumpToPly(startPly, true);
  };

  // Auto-play playback timer (matches Chess.com Play/Pause button)
  useEffect(() => {
    if (!isAutoPlaying || !review) return;
    if (currentPly >= review.moves.length) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      jumpToPly(currentPly + 1);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [currentPly, isAutoPlaying, jumpToPly, review]);

  // Auto-scroll active move into view inside the 2-column Moves table
  useEffect(() => {
    if (view === 'moves' && activeMoveRowRef.current) {
      activeMoveRowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [currentPly, view]);

  // Keyboard navigation (← / → / Home / End / Space / F / Esc)
  useEffect(() => {
    if (!review) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsAutoPlaying(false);
        jumpToPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsAutoPlaying(false);
        jumpToPly(currentPly + 1, view === 'summary' && currentPly === 0);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsAutoPlaying(false);
        jumpToPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsAutoPlaying(false);
        jumpToPly(review.moves.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (view === 'moves') {
          setIsAutoPlaying((p) => !p);
        }
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      } else if (e.key === 'Escape') {
        setIsAutoPlaying(false);
        setRetryState(null);
        setWhatIf(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, jumpToPly, review, view]);

  const activeMove: ReviewedMove | null = useMemo(() => {
    if (!review || currentPly <= 0) return null;
    return review.moves[currentPly - 1] ?? null;
  }, [currentPly, review]);

  const keyMoments = useMemo(() => {
    if (!review) return [];
    return review.moves.filter((m) => m.rating && KEY_MOMENT_RATINGS.has(m.rating));
  }, [review]);

  // Keep global prompt context synced with active position
  useEffect(() => {
    if (!review) {
      setPromptContext(null);
      return;
    }
    const fen = activeMove ? activeMove.fenAfter : INITIAL_FEN;
    const openingName = review.familyId
      ? localizeOpeningName(review.familyId, review.familyName, lang)
      : review.familyName;
    const pgnSlice = review.moves
      .slice(0, currentPly)
      .map((m) => (m.side === 'white' ? `${m.moveNumber}. ${m.san}` : m.san))
      .join(' ');
    const ev = activeMove?.evalAfter ?? review.moves[0]?.evalBefore;
    setPromptContext({
      openingName,
      fen,
      pgn: pgnSlice,
      bestSan: activeMove?.bestSan ?? undefined,
      evalText: ev ? formatEvalLabel(ev.cp, ev.mate) : undefined,
    });
  }, [activeMove, currentPly, lang, review, setPromptContext]);

  const handleCopyAnnotatedPgn = async () => {
    if (!review) return;
    const text = buildAnnotatedPgn(review);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const jumpToNextKeyMoment = () => {
    if (!keyMoments.length) return;
    setIsAutoPlaying(false);
    const next = keyMoments.find((m) => m.ply > currentPly) ?? keyMoments[0];
    if (next) jumpToPly(next.ply, true);
  };

  const jumpToNextOfRating = (targetRating: MoveRating, targetSide?: Side) => {
    if (!review) return;
    setIsAutoPlaying(false);
    const matches = review.moves.filter(
      (m) => m.rating === targetRating && (!targetSide || m.side === targetSide),
    );
    if (!matches.length) return;
    const next = matches.find((m) => m.ply > currentPly) ?? matches[0];
    if (next) jumpToPly(next.ply, true);
  };

  const handleStartRetry = () => {
    if (!activeMove) return;
    setIsAutoPlaying(false);
    setWhatIf(null);
    setHoverMoveRef(null);
    setRetryState({ targetPly: activeMove.ply, status: 'prompt' });
  };

  // Interactive piece moves on the board (Retry Mistake OR What-If exploration)
  const handleBoardMove = (from: string, to: string, promotion?: string): boolean => {
    if (!review) return false;
    setIsAutoPlaying(false);

    // 1. Retry Mistake challenge mode
    if (retryState && retryState.status !== 'solved' && activeMove && activeMove.ply === retryState.targetPly) {
      try {
        const chess = new Chess(activeMove.fenBefore);
        const mv = chess.move({ from, to, promotion: promotion || 'q' });
        if (!mv) return false;
        const playedUci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
        const bestUci = activeMove.bestUci ?? '';
        const secondBestUci = activeMove.secondBestBefore?.bestMoveUci ?? '';

        if (playedUci === bestUci || (playedUci === secondBestUci && activeMove.rating !== 'miss')) {
          playSuccessSound();
          setRetryState({ targetPly: activeMove.ply, status: 'solved', triedSan: mv.san });
          setWhatIf({
            basePly: activeMove.ply,
            fen: chess.fen(),
            lastMove: { from: mv.from, to: mv.to },
            san: mv.san,
            evalData: activeMove.evalBefore,
            thinking: false,
          });
          return true;
        }

        playErrorSound();
        setRetryState({ targetPly: activeMove.ply, status: 'wrong', triedSan: mv.san });
        return false;
      } catch {
        return false;
      }
    }

    // 2. Free "What-If" exploration on the board (instant FEN update per AGENTS.md invariant!)
    const sourceFen = whatIf
      ? whatIf.fen
      : currentPly === 0
        ? INITIAL_FEN
        : (activeMove?.fenAfter ?? INITIAL_FEN);

    try {
      const chess = new Chess(sourceFen);
      const mv = chess.move({ from, to, promotion: promotion || 'q' });
      if (!mv) return false;

      const nextFen = chess.fen();
      playMoveSound(mv.san.includes('x'));
      setHoverMoveRef(null);
      setWhatIf({
        basePly: currentPly,
        fen: nextFen,
        lastMove: { from: mv.from, to: mv.to },
        san: mv.san,
        evalData: null,
        thinking: !analyzing,
      });

      if (!analyzing) {
        void stockfish
          .evaluate(nextFen, { depth: 12 })
          .then((ev) => {
            setWhatIf((prev) => (prev && prev.fen === nextFen ? { ...prev, evalData: ev, thinking: false } : prev));
          })
          .catch(() => {
            setWhatIf((prev) => (prev && prev.fen === nextFen ? { ...prev, thinking: false } : prev));
          });
      }
      return true;
    } catch {
      return false;
    }
  };

  // === IMPORT HUB VIEW (No active game open) ===
  if (!review) {
    return (
      <ReviewImportHub
        lang={lang}
        depth={depth}
        families={families}
        savedReviews={savedReviews}
        onChangeDepth={setDepth}
        onStartReview={(g) => startGameAnalysis(g)}
        onOpenSavedReview={handleOpenSavedReview}
        onDeleteSavedReview={(id) => void handleDeleteSavedReview(id)}
      />
    );
  }

  // === ACTIVE GAME REVIEW WORKBENCH (Chess.com 1:1 Clean 2-Step Flow) ===
  const isRetryingPrompt = Boolean(retryState && retryState.status !== 'solved' && activeMove);

  const displayedFen: string =
    hoverMoveRef?.fen ??
    (whatIf
      ? whatIf.fen
      : isRetryingPrompt && activeMove
        ? activeMove.fenBefore
        : currentPly === 0
          ? INITIAL_FEN
          : (activeMove?.fenAfter ?? INITIAL_FEN));

  const displayedLastMove = hoverMoveRef
    ? { from: hoverMoveRef.from, to: hoverMoveRef.to }
    : whatIf
      ? whatIf.lastMove
      : isRetryingPrompt
        ? currentPly >= 2
          ? { from: review.moves[currentPly - 2].from, to: review.moves[currentPly - 2].to }
          : null
        : activeMove
          ? { from: activeMove.from, to: activeMove.to }
          : null;

  const displayedEval: EngineEval | null = whatIf
    ? whatIf.evalData
    : isRetryingPrompt && activeMove
      ? activeMove.evalBefore
      : currentPly === 0
        ? (review.moves[0]?.evalBefore ?? null)
        : (activeMove?.evalAfter ?? null);

  const displayedBadge =
    !hoverMoveRef && !whatIf && !isRetryingPrompt && activeMove?.rating
      ? { square: activeMove.to, rating: activeMove.rating }
      : null;

  const isErrorMove = Boolean(
    activeMove &&
      (activeMove.rating === 'inaccuracy' ||
        activeMove.rating === 'mistake' ||
        activeMove.rating === 'miss' ||
        activeMove.rating === 'blunder') &&
      activeMove.bestUci &&
      activeMove.bestUci !== activeMove.uci,
  );

  const boardArrows: BoardArrow[] = (() => {
    if (hoverMoveRef) {
      return [
        {
          from: hoverMoveRef.from,
          to: hoverMoveRef.to,
          color: getMovePreviewArrowColor(hoverMoveRef),
        },
      ];
    }
    if (whatIf || isRetryingPrompt) return [];
    if (activeMove && isErrorMove && activeMove.bestUci && activeMove.bestUci.length >= 4) {
      return [
        {
          from: activeMove.bestUci.slice(0, 2),
          to: activeMove.bestUci.slice(2, 4),
          color: BEST_ARROW_COLOR,
        },
      ];
    }
    return [];
  })();

  const coachInteractiveMoves: InteractiveMoveRef[] = (() => {
    if (!activeMove) return [];
    const list: InteractiveMoveRef[] = [];
    if (activeMove.bestUci && activeMove.bestUci.length >= 4 && activeMove.bestSan) {
      try {
        const c = new Chess(activeMove.fenBefore);
        const m = c.move({
          from: activeMove.bestUci.slice(0, 2),
          to: activeMove.bestUci.slice(2, 4),
          promotion: activeMove.bestUci[4],
        });
        if (m) {
          list.push({
            san: m.san,
            from: m.from,
            to: m.to,
            fen: c.fen(),
            ply: activeMove.ply,
            side: activeMove.side,
          });
        }
      } catch {
        /* ignore */
      }
    }
    if (activeMove.evalAfter?.bestMoveUci && activeMove.evalAfter.bestMoveUci.length >= 4) {
      try {
        const c = new Chess(activeMove.fenAfter);
        const u = activeMove.evalAfter.bestMoveUci;
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        if (m) {
          list.push({
            san: m.san,
            from: m.from,
            to: m.to,
            fen: c.fen(),
            ply: activeMove.ply + 1,
            side: activeMove.side === 'white' ? 'black' : 'white',
            tone: 'danger',
          });
        }
      } catch {
        /* ignore */
      }
    }
    return list;
  })();

  const activeFeedback =
    activeMove && activeMove.rating
      ? buildRuleCoachFeedback({
          lang,
          coachId,
          rating: activeMove.rating,
          fenBefore: activeMove.fenBefore,
          fenAfter: activeMove.fenAfter,
          playedSan: activeMove.san,
          playedUci: activeMove.uci,
          beforeEval: activeMove.evalBefore,
          afterEval: activeMove.evalAfter,
          variationLabel: review.variationName ? localizeVariationName(review.variationName, lang) : undefined,
        })
      : null;

  const coachMood: CoachMood = retryState
    ? retryState.status === 'solved'
      ? 'happy'
      : 'thinking'
    : activeMove?.rating === 'brilliant' || activeMove?.rating === 'great' || activeMove?.rating === 'best'
      ? 'happy'
      : activeMove?.rating === 'blunder' || activeMove?.rating === 'mistake' || activeMove?.rating === 'miss'
        ? 'thinking'
        : 'neutral';

  const localizedOpening = review.familyId
    ? localizeOpeningName(review.familyId, review.familyName, lang)
    : review.familyName;
  const localizedVariation = review.variationName ? localizeVariationName(review.variationName, lang) : null;

  const progressPct =
    review.totalPlies > 0 ? Math.round((review.completedPlies / review.totalPlies) * 100) : 0;

  const topPlayer =
    orientation === 'white'
      ? { side: 'black' as const, name: review.blackName, elo: review.blackElo, sum: review.blackSummary }
      : { side: 'white' as const, name: review.whiteName, elo: review.whiteElo, sum: review.whiteSummary };
  const bottomPlayer =
    orientation === 'white'
      ? { side: 'white' as const, name: review.whiteName, elo: review.whiteElo, sum: review.whiteSummary }
      : { side: 'black' as const, name: review.blackName, elo: review.blackElo, sum: review.blackSummary };

  const moveRows: Array<{ moveNumber: number; white?: ReviewedMove; black?: ReviewedMove }> = [];
  for (let i = 0; i < review.moves.length; i += 2) {
    moveRows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: review.moves[i],
      black: review.moves[i + 1],
    });
  }

  const canRetryCurrent = Boolean(
    activeMove &&
      (activeMove.rating === 'mistake' || activeMove.rating === 'miss' || activeMove.rating === 'blunder') &&
      activeMove.bestUci &&
      activeMove.bestUci !== activeMove.uci,
  );

  // Clean Chess.com ordering: Brilliant, Great, Book, Best, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder
  const orderedRatings: MoveRating[] = [
    'brilliant',
    'great',
    'book',
    'best',
    'excellent',
    'good',
    'inaccuracy',
    'mistake',
    'miss',
    'blunder',
  ].filter((r): r is MoveRating => ALL_REVIEW_RATINGS.includes(r as MoveRating));

  const isAtLastMove = currentPly >= review.moves.length;

  return (
    <div className="mx-auto flex w-full max-w-[1540px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-5 lg:overflow-hidden">
      {/* LEFT: EvalBar + Player Nameplates + Interactive ChessBoard */}
      <div className="flex w-full shrink-0 items-stretch justify-center gap-2.5 lg:w-auto">
        <EvalBar
          evaluation={displayedEval}
          orientation={orientation}
          thinking={analyzing || Boolean(whatIf?.thinking)}
          className="my-[34px]"
        />

        <div className="flex w-full max-w-[600px] flex-col gap-1.5 lg:w-[min(calc(100vh-118px),calc(100vw-650px),720px)] lg:max-w-none">
          {/* Top Player Nameplate */}
          <div className="flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <SideIcon side={topPlayer.side} size="sm" />
              <span className="truncate text-sm font-black text-white">{topPlayer.name}</span>
              {topPlayer.elo && (
                <span className="font-mono text-xs font-bold text-[#8d99ae]">({topPlayer.elo})</span>
              )}
            </div>
            {review.completedPlies > 0 && (
              <span className="rounded-md bg-[#242934] px-2 py-0.5 font-mono text-xs font-black text-[#dce4f0]">
                {topPlayer.sum.accuracy.toFixed(1)}%
              </span>
            )}
          </div>

          <ChessBoard
            fen={displayedFen}
            orientation={orientation}
            interactive
            showMaterial={false}
            lastMove={displayedLastMove}
            moveRating={displayedBadge}
            arrows={boardArrows}
            onMove={handleBoardMove}
          />

          {/* Bottom Player Nameplate */}
          <div className="flex h-[28px] items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <SideIcon side={bottomPlayer.side} size="sm" />
              <span className="truncate text-sm font-black text-white">{bottomPlayer.name}</span>
              {bottomPlayer.elo && (
                <span className="font-mono text-xs font-bold text-[#8d99ae]">({bottomPlayer.elo})</span>
              )}
            </div>
            {review.completedPlies > 0 && (
              <span className="rounded-md bg-[#242934] px-2 py-0.5 font-mono text-xs font-black text-[#b0ec74]">
                {bottomPlayer.sum.accuracy.toFixed(1)}%
              </span>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT: Clean Chess.com-Grade Game Review Panel */}
      <section className="flex min-w-0 flex-1 flex-col rounded-2xl bg-[#242934] shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[500px]">
        {/* === SINGLE-ROW MINIMAL HEADER === */}
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-2xl border-b border-white/8 bg-[#20252f] px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => {
              if (view === 'moves') {
                setIsAutoPlaying(false);
                setView('summary');
              } else {
                handleBackToHub();
              }
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 text-xs font-black text-[#aeb9cc] transition hover:bg-[#2e3442] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {view === 'moves'
                ? lang === 'ru'
                  ? 'Обзор'
                  : lang === 'uk'
                    ? 'Огляд'
                    : 'Overview'
                : lang === 'ru'
                  ? 'Анализ'
                  : lang === 'uk'
                    ? 'Аналіз'
                    : 'Analysis'}
            </span>
          </button>

          {analyzing ? (
            <div className="flex items-center gap-2">
              <div className="h-2 w-20 overflow-hidden rounded-full bg-[#181c24]">
                <div
                  className="h-full rounded-full bg-[#81b64c] transition-[width] duration-200"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] font-black text-[#b0ec74]">
                {review.completedPlies}/{review.totalPlies}
              </span>
              <button
                type="button"
                onClick={handleStopAnalysis}
                className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#362226] text-[#ffb3aa] hover:bg-[#492b30]"
                title={lang === 'ru' ? 'Остановить' : lang === 'uk' ? 'Зупинити' : 'Stop'}
                aria-label="Stop analysis"
              >
                <StopIcon className="h-2.5 w-2.5 fill-current" />
              </button>
            </div>
          ) : (
            <span className="truncate text-sm font-black tracking-tight text-white">
              {lang === 'ru' ? 'Анализ партии' : lang === 'uk' ? 'Аналіз партії' : 'Game Review'}
            </span>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#181c24] text-[#8d99ae] transition hover:bg-[#2e3442] hover:text-white"
              title={lang === 'ru' ? 'Перевернуть доску (F)' : lang === 'uk' ? 'Перевернути дошку (F)' : 'Flip board (F)'}
              aria-label="Flip board"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void handleCopyAnnotatedPgn()}
              className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                copiedPgn ? 'bg-[#223225] text-[#b0ec74]' : 'bg-[#181c24] text-[#8d99ae] hover:bg-[#2e3442] hover:text-white'
              }`}
              title={
                copiedPgn
                  ? lang === 'ru'
                    ? 'PGN скопирован!'
                    : lang === 'uk'
                      ? 'PGN скопійовано!'
                      : 'PGN copied!'
                  : lang === 'ru'
                    ? 'Скопировать PGN'
                    : lang === 'uk'
                      ? 'Скопіювати PGN'
                      : 'Copy PGN'
              }
              aria-label="Copy PGN"
            >
              {copiedPgn ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* === PANEL BODY: 2 CLEAN CHESS.COM VIEWS === */}
        {view === 'summary' ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3.5">
              {/* 1. White Coach Speech Bubble */}
              <div className="flex shrink-0 items-start gap-3">
                <CoachAvatar mood={coachMood} size="md" alt={coachName} interactive />
                <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
                  <span
                    className="pointer-events-none absolute top-5 -left-1.5 h-3 w-3 rotate-45 rounded-[2px] bg-white"
                    aria-hidden="true"
                  />
                  <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">
                    {analyzing
                      ? lang === 'ru'
                        ? 'Оцениваю ходы партии — уже можно нажать «Начать разбор» или кликнуть по графику.'
                        : lang === 'uk'
                          ? 'Оцінюю ходи партії — уже можна натиснути «Розпочати розбір» або клікнути по графіку.'
                          : 'Analyzing moves — you can hit Start Review or click the graph anytime.'
                      : lang === 'ru'
                        ? `Разбор готов! Белые ${review.whiteSummary.accuracy.toFixed(1)}% против Чёрных ${review.blackSummary.accuracy.toFixed(1)}%. ${
                            keyMoments.length > 0
                              ? `Ключевых моментов: ${keyMoments.length}.`
                              : 'Чистая партия без грубых ошибок.'
                          }`
                        : lang === 'uk'
                          ? `Розбір готовий! Білі ${review.whiteSummary.accuracy.toFixed(1)}% проти Чорних ${review.blackSummary.accuracy.toFixed(1)}%. ${
                              keyMoments.length > 0
                                ? `Ключових моментів: ${keyMoments.length}.`
                                : 'Чиста партія без грубих помилок.'
                            }`
                          : `Review ready! White ${review.whiteSummary.accuracy.toFixed(1)}% vs Black ${review.blackSummary.accuracy.toFixed(1)}%. ${
                              keyMoments.length > 0 ? `${keyMoments.length} key moments to inspect.` : 'Clean game!'
                            }`}
                  </p>
                </div>
              </div>

              {/* 2. EvalGraph Directly Below Coach (1:1 Chess.com Summary Screen) */}
              <EvalGraph
                moves={review.moves}
                completedPlies={review.completedPlies}
                currentPly={currentPly}
                onSelectPly={(ply) => jumpToPly(ply, true)}
              />

              {/* 3. Players & Accuracy Comparison Row (1:1 Chess.com Clean Table Header) */}
              <div className="rounded-xl bg-[#1b1f27] px-3.5 py-2.5">
                <div className="grid grid-cols-[1fr_84px_84px] items-center gap-2 text-xs font-extrabold">
                  <span className="text-[#8d99ae]">
                    {lang === 'ru' ? 'Игроки' : lang === 'uk' ? 'Гравці' : 'Players'}
                  </span>
                  <span className="truncate text-center text-white">{review.whiteName}</span>
                  <span className="truncate text-center text-[#cbd5e1]">{review.blackName}</span>
                </div>
                <div className="mt-2 grid grid-cols-[1fr_84px_84px] items-center gap-2">
                  <span className="text-xs font-extrabold text-[#8d99ae]">
                    {lang === 'ru' ? 'Точность' : lang === 'uk' ? 'Точність' : 'Accuracy'}
                  </span>
                  <div className="mx-auto rounded-lg bg-white px-3 py-1 font-mono text-sm font-black text-[#151a22]">
                    {review.completedPlies > 0 ? review.whiteSummary.accuracy.toFixed(1) : '—'}
                  </div>
                  <div className="mx-auto rounded-lg bg-[#2a303d] px-3 py-1 font-mono text-sm font-black text-white">
                    {review.completedPlies > 0 ? review.blackSummary.accuracy.toFixed(1) : '—'}
                  </div>
                </div>
              </div>

              {/* 4. Full Move Classification Breakdown Table (All Rows Visible Without Clipping!) */}
              <div className="divide-y divide-white/6 overflow-hidden rounded-xl bg-[#1b1f27]">
                {orderedRatings.map((rating) => {
                  const wCount = review.whiteSummary.counts[rating];
                  const bCount = review.blackSummary.counts[rating];
                  const hasAny = wCount > 0 || bCount > 0;
                  const metaColor = RATING_META[rating].bg;

                  return (
                    <div
                      key={rating}
                      className={`grid grid-cols-[1fr_48px_36px_48px] items-center px-3.5 py-1.5 text-xs transition ${
                        hasAny ? 'hover:bg-[#242a37]' : 'opacity-45'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!hasAny}
                        onClick={() => jumpToNextOfRating(rating)}
                        className="text-left font-extrabold text-[#dce4f0] disabled:cursor-default"
                      >
                        {t.ratings[rating]}
                      </button>

                      <button
                        type="button"
                        disabled={wCount === 0}
                        onClick={() => jumpToNextOfRating(rating, 'white')}
                        style={wCount > 0 ? { color: metaColor } : undefined}
                        className={`text-center font-mono text-[13px] font-black ${
                          wCount > 0 ? 'hover:underline' : 'cursor-default text-[#566175]'
                        }`}
                      >
                        {wCount}
                      </button>

                      <div className="flex justify-center">
                        <MoveRatingBadge rating={rating} size="xs" />
                      </div>

                      <button
                        type="button"
                        disabled={bCount === 0}
                        onClick={() => jumpToNextOfRating(rating, 'black')}
                        style={bCount > 0 ? { color: metaColor } : undefined}
                        className={`text-center font-mono text-[13px] font-black ${
                          bCount > 0 ? 'hover:underline' : 'cursor-default text-[#566175]'
                        }`}
                      >
                        {bCount}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. Single Focal Green Footer CTA (1:1 Chess.com "Розпочати розбір") */}
            <div className="shrink-0 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-4 py-3">
              <button
                type="button"
                onClick={handleStartWalkthrough}
                className="btn-tactile btn-green flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
              >
                <span>
                  {lang === 'ru'
                    ? 'Начать разбор'
                    : lang === 'uk'
                      ? 'Розпочати розбір'
                      : 'Start Review'}
                </span>
              </button>
            </div>
          </>
        ) : (
          /* === WALKTHROUGH / MOVES VIEW (1:1 Chess.com Screenshots 3 & 4) === */
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 py-3.5">
              {/* What-If Banner (only when user manually explores a side move on board) */}
              {whatIf && !retryState && (
                <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl bg-[#332d1e] px-3 py-2">
                  <div className="min-w-0 text-xs font-extrabold text-[#f7d875]">
                    {lang === 'ru'
                      ? `Свой вариант: ${whatIf.san}`
                      : lang === 'uk'
                        ? `Свій варіант: ${whatIf.san}`
                        : `Exploring: ${whatIf.san}`}
                    {whatIf.evalData && (
                      <span className="ml-2 rounded bg-black/25 px-1.5 py-0.5 font-mono text-white">
                        {formatEvalLabel(whatIf.evalData.cp, whatIf.evalData.mate)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setWhatIf(null)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1b1f27] px-2 py-1 text-xs font-black text-white hover:bg-[#2e3442]"
                  >
                    <CornerUpLeft className="h-3.5 w-3.5" />
                    <span>{lang === 'ru' ? 'К партии' : lang === 'uk' ? 'До партії' : 'Back'}</span>
                  </button>
                </div>
              )}

              {/* 1. White Coach Speech Bubble (Maestro piece icon + rating + eval) */}
              <div className="flex shrink-0 items-start gap-3">
                <CoachAvatar mood={coachMood} size="md" alt={coachName} interactive />

                <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
                  <span
                    className="pointer-events-none absolute top-5 -left-1.5 h-3 w-3 rotate-45 rounded-[2px] bg-white"
                    aria-hidden="true"
                  />

                  {retryState && activeMove ? (
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[#2f6e1c]">
                          {retryState.status === 'solved'
                            ? lang === 'ru'
                              ? 'Отлично найдено!'
                              : lang === 'uk'
                                ? 'Чудово знайдено!'
                                : 'Nailed it!'
                            : lang === 'ru'
                              ? 'Найди лучший ход'
                              : lang === 'uk'
                                ? 'Знайди кращий хід'
                                : 'Find the better move'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRetryState(null);
                            setWhatIf(null);
                          }}
                          className="rounded-md bg-[#eef2f7] px-2 py-0.5 text-[11px] font-extrabold text-[#475569] hover:bg-[#dce4ee]"
                        >
                          {lang === 'ru' ? 'Показать ответ' : lang === 'uk' ? 'Показати відповідь' : 'Reveal'}
                        </button>
                      </div>
                      <p className="text-[13px] font-bold leading-snug text-[#2c3444]">
                        {retryState.status === 'solved'
                          ? lang === 'ru'
                            ? `Да! ${retryState.triedSan} — сильнейшее продолжение вместо ${activeMove.san}.`
                            : lang === 'uk'
                              ? `Так! ${retryState.triedSan} — найсильніше продовження замість ${activeMove.san}.`
                              : `Yes! ${retryState.triedSan} is much stronger than ${activeMove.san}.`
                          : retryState.status === 'wrong'
                            ? lang === 'ru'
                              ? `${retryState.triedSan} — не то. Попробуй другой ход на доске!`
                              : lang === 'uk'
                                ? `${retryState.triedSan} — не те. Спробуй інший хід на дошці!`
                                : `${retryState.triedSan} isn't the strongest — try another move!`
                            : lang === 'ru'
                              ? `В партии было ${activeMove.san}. Сыграй сильнейший ход прямо на доске.`
                              : lang === 'uk'
                                ? `У партії було ${activeMove.san}. Зіграй сильніший хід просто на дошці.`
                                : `${activeMove.san} was played. Find the best move right on the board.`}
                      </p>
                    </div>
                  ) : activeMove && activeMove.rating && activeFeedback ? (
                    (() => {
                      const parsed = parseSingleMoveSan(activeMove.san, activeMove.side);
                      const piece = parsed?.piece ?? 'p';
                      const moveBody = parsed?.displayBody ?? activeMove.san;
                      return (
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <MoveRatingBadge rating={activeMove.rating} size="xs" />
                              <span className="inline-flex items-center gap-1 truncate font-mono text-[13.5px] font-black text-[#151a22]">
                                <PieceGlyph piece={piece} side={activeMove.side} size={18} />
                                <span>{moveBody}</span>
                              </span>
                              <span className="truncate text-xs font-extrabold text-[#5a6578]">
                                — {t.ratings[activeMove.rating].toLowerCase()}
                              </span>
                            </div>

                            {activeMove.evalAfter && (
                              <span className="shrink-0 rounded-md bg-[#eef2f7] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#2c3444]">
                                {formatEvalLabel(activeMove.evalAfter.cp, activeMove.evalAfter.mate)}
                              </span>
                            )}
                          </div>

                          <p className="text-[13px] font-bold leading-snug text-[#2c3444]">
                            <RichChessText
                              text={activeFeedback.message}
                              theme="light"
                              boardFen={activeMove.fenBefore}
                              interactiveMoves={coachInteractiveMoves}
                              onHoverMove={setHoverMoveRef}
                            />
                          </p>

                          {canRetryCurrent && (
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handleStartRetry}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-2.5 py-1 text-xs font-black text-white transition hover:bg-[#72a63f]"
                              >
                                <RotateCcw className="h-3 w-3" strokeWidth={2.8} />
                                <span>
                                  {lang === 'ru' ? 'Повторить' : lang === 'uk' ? 'Повторити' : 'Retry'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <p className="text-[13px] font-bold leading-snug text-[#2c3444]">
                      {lang === 'ru'
                        ? 'Начальная позиция — жми «Следующий» или кликай по любому ходу в списке ниже.'
                        : lang === 'uk'
                          ? 'Початкова позиція — тисни «Наступний» або клікай по будь-якому ходу у списку нижче.'
                          : 'Starting position — hit Next or click any move below.'}
                    </p>
                  )}
                </div>
              </div>

              {/* 2. Primary Green Next CTA Directly Under Coach Bubble (1:1 Chess.com "→ Наступна") */}
              <button
                type="button"
                onClick={() => {
                  setIsAutoPlaying(false);
                  if (isAtLastMove) {
                    setView('summary');
                  } else {
                    jumpToPly(currentPly + 1);
                  }
                }}
                className="btn-tactile btn-green flex w-full shrink-0 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-black"
              >
                {isAtLastMove ? (
                  <>
                    <ArrowLeft className="h-4 w-4" strokeWidth={2.8} />
                    <span>
                      {lang === 'ru' ? 'К обзору' : lang === 'uk' ? 'До огляду' : 'Back to Overview'}
                    </span>
                  </>
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4" strokeWidth={2.8} />
                    <span>
                      {lang === 'ru' ? 'Следующий' : lang === 'uk' ? 'Наступний' : 'Next'}
                    </span>
                  </>
                )}
              </button>

              {/* 3. Scrollable 2-Column Move Notation Table with In-Game Maestro Piece SVGs */}
              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl bg-[#1b1f27] p-2">
                <div className="flex flex-col gap-0.5">
                  {moveRows.map((row) => (
                    <div
                      key={row.moveNumber}
                      className="grid grid-cols-[34px_1fr_1fr] items-center gap-1 text-xs"
                    >
                      <span className="pl-1.5 font-mono text-[11px] font-bold text-[#6c788e]">
                        {row.moveNumber}.
                      </span>

                      {[row.white, row.black].map((mv, colIdx) => {
                        if (!mv) return <span key={colIdx} />;
                        const isActive = currentPly === mv.ply;
                        const parsed = parseSingleMoveSan(mv.san, mv.side);
                        const isPieceMove = Boolean(
                          parsed && parsed.piece !== 'p' && !mv.san.startsWith('O-O'),
                        );
                        const moveBody = parsed?.displayBody ?? mv.san;
                        const showBadge = Boolean(mv.rating && mv.rating !== 'good' && mv.rating !== 'excellent');

                        return (
                          <button
                            key={mv.ply}
                            ref={isActive ? activeMoveRowRef : undefined}
                            type="button"
                            onClick={() => {
                              setIsAutoPlaying(false);
                              jumpToPly(mv.ply);
                            }}
                            className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left font-mono text-[13px] font-extrabold transition ${
                              isActive
                                ? 'bg-[#323a4d] text-white'
                                : 'hover:bg-[#252b38]'
                            }`}
                          >
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                              {showBadge && mv.rating && (
                                <MoveRatingBadge rating={mv.rating} size="xs" />
                              )}
                            </span>
                            {isPieceMove && parsed && (
                              <PieceGlyph piece={parsed.piece} side={mv.side} size={17} />
                            )}
                            <span className={isActive ? 'text-white' : getMoveTextColor(mv.rating)}>
                              {moveBody}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                {/* Quiet Result + Plain Opening Name (Zero Course Links!) */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/6 px-2 pt-2 text-[11.5px] font-bold text-[#7c879b]">
                  <span className="font-mono font-black text-[#aeb9cc]">{review.resultText}</span>
                  {localizedOpening && (
                    <span className="truncate">
                      {localizedOpening}
                      {localizedVariation ? ` · ${localizedVariation}` : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* 4. Optional Key Moments Jump Button (1:1 Chess.com Screenshot 4) */}
              {keyMoments.length > 0 && (
                <button
                  type="button"
                  onClick={jumpToNextKeyMoment}
                  className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1b1f27] py-2 text-xs font-extrabold text-[#cbd5e1] transition hover:bg-[#2c3342] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-[#81b64c]" />
                  <span>
                    {lang === 'ru'
                      ? `Ключевые моменты (${keyMoments.length})`
                      : lang === 'uk'
                        ? `Ключові моменти (${keyMoments.length})`
                        : `Key Moments (${keyMoments.length})`}
                  </span>
                </button>
              )}

              {/* 5. Compact EvalGraph Directly Above Playback Controls (1:1 Chess.com Screenshots 3 & 4) */}
              <div className="shrink-0">
                <EvalGraph
                  moves={review.moves}
                  completedPlies={review.completedPlies}
                  currentPly={currentPly}
                  onSelectPly={(ply) => {
                    setIsAutoPlaying(false);
                    jumpToPly(ply);
                  }}
                />
              </div>
            </div>

            {/* 6. Clean 5-Button Playback Bar (|<  <  ▶/⏸  >  >| — 1:1 Chess.com!) */}
            <div className="grid shrink-0 grid-cols-5 gap-2 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-3.5 py-2.5">
              <button
                type="button"
                disabled={currentPly === 0}
                onClick={() => {
                  setIsAutoPlaying(false);
                  jumpToPly(0);
                }}
                title="Start (Home)"
                aria-label="Start"
                className="btn-tactile btn-slate flex h-10 items-center justify-center rounded-xl disabled:opacity-35"
              >
                <ChevronsLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
              </button>
              <button
                type="button"
                disabled={currentPly === 0}
                onClick={() => {
                  setIsAutoPlaying(false);
                  jumpToPly(currentPly - 1);
                }}
                title="Prev (←)"
                aria-label="Previous move"
                className="btn-tactile btn-slate flex h-10 items-center justify-center rounded-xl disabled:opacity-35"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={2.8} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isAutoPlaying) {
                    setIsAutoPlaying(false);
                  } else {
                    if (isAtLastMove) jumpToPly(0);
                    setIsAutoPlaying(true);
                  }
                }}
                title="Play / Pause (Space)"
                aria-label={isAutoPlaying ? 'Pause' : 'Play'}
                className="btn-tactile btn-slate flex h-10 items-center justify-center rounded-xl"
              >
                {isAutoPlaying ? (
                  <Pause className="h-4.5 w-4.5 fill-current" />
                ) : (
                  <Play className="h-4.5 w-4.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                disabled={isAtLastMove}
                onClick={() => {
                  setIsAutoPlaying(false);
                  jumpToPly(currentPly + 1);
                }}
                title="Next (→)"
                aria-label="Next move"
                className="btn-tactile btn-slate flex h-10 items-center justify-center rounded-xl disabled:opacity-35"
              >
                <ChevronRight className="h-5 w-5" strokeWidth={2.8} />
              </button>
              <button
                type="button"
                disabled={isAtLastMove}
                onClick={() => {
                  setIsAutoPlaying(false);
                  jumpToPly(review.moves.length);
                }}
                title="End (End)"
                aria-label="End"
                className="btn-tactile btn-slate flex h-10 items-center justify-center rounded-xl disabled:opacity-35"
              >
                <ChevronsRight className="h-4.5 w-4.5" strokeWidth={2.6} />
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
