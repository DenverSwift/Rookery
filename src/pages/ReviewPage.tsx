import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  CornerUpLeft,
  Eye,
  EyeOff,
  List,
  Puzzle,
  RotateCcw,
  Sparkles,
  Square as StopIcon,
  Target,
} from 'lucide-react';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { EvalBar } from '../components/chess/EvalBar';
import { MoveRatingBadge, RATING_META } from '../components/chess/MoveRatingBadge';
import {
  getMovePreviewArrowColor,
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
  extractReviewMistakes,
  reviewMoveToCustomPuzzle,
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

type ReviewPanelTab = 'summary' | 'moves';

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

export function ReviewPage() {
  const t = useT();
  const navigate = useNavigate();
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
  const [panelTab, setPanelTab] = useState<ReviewPanelTab>('summary');
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);

  // Interactive "Retry Mistake" & "What-If" exploration
  const [retryState, setRetryState] = useState<RetryState | null>(null);
  const [whatIf, setWhatIf] = useState<WhatIfState | null>(null);

  // Saved-to-puzzles confirmation + side scope
  const [mistakeScope, setMistakeScope] = useState<'player' | 'both'>('both');
  const [exportedCount, setExportedCount] = useState<number | null>(null);
  const [singleSavedPlies, setSingleSavedPlies] = useState<Set<number>>(new Set());

  const runEpochRef = useRef(0);
  const activeMoveRowRef = useRef<HTMLButtonElement | null>(null);
  const lastHandledPayloadRef = useRef<string | null>(null);

  const refreshSavedReviews = useCallback(async () => {
    try {
      const list = await db.fullReviews.orderBy('analyzedAt').reverse().limit(25).toArray();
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
    (
      game: ImportedGameRaw,
      opts?: { depthOverride?: 12 | 16; familiesList?: OpeningFamilySummary[]; sourceOverride?: 'sample' },
    ) => {
      const fams = opts?.familiesList ?? families;
      const targetDepth = opts?.depthOverride ?? depth;
      runEpochRef.current += 1;
      const myEpoch = runEpochRef.current;

      stockfish.stop();
      setAnalyzing(true);
      setCurrentPly(0);
      setOrientation(game.playerSide);
      setPanelTab('summary');
      setRetryState(null);
      setWhatIf(null);
      setHoverMoveRef(null);
      setExportedCount(null);
      setSingleSavedPlies(new Set());
      setCopiedPgn(false);
      setMistakeScope(game.source === 'chesscom' || game.source === 'lichess' ? 'player' : 'both');

      void runFullGameReview({
        game,
        families: fams,
        depth: targetDepth,
        useCloudEval: true,
        shouldAbort: () => myEpoch !== runEpochRef.current,
        onProgress: (partial) => {
          if (myEpoch !== runEpochRef.current) return;
          const patched = opts?.sourceOverride ? { ...partial, source: opts.sourceOverride } : partial;
          setReview(patched);
        },
        persist: true,
      })
        .then((finalRev) => {
          if (myEpoch !== runEpochRef.current) return;
          if (finalRev) {
            const patched = opts?.sourceOverride ? { ...finalRev, source: opts.sourceOverride } : finalRev;
            setReview(patched);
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
      // Clean URL after consuming payload so refresh stays clean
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
    setReview(null);
    setCurrentPly(0);
    setRetryState(null);
    setWhatIf(null);
    setHoverMoveRef(null);
  };

  const handleOpenSavedReview = (saved: FullGameReviewRecord) => {
    handleStopAnalysis();
    setReview(saved);
    setCurrentPly(0);
    setOrientation(saved.playerSide);
    setPanelTab('summary');
    setRetryState(null);
    setWhatIf(null);
    setHoverMoveRef(null);
    setExportedCount(null);
    setSingleSavedPlies(new Set());
    setCopiedPgn(false);
    setMistakeScope(saved.source === 'chesscom' || saved.source === 'lichess' ? 'player' : 'both');
  };

  const handleDeleteSavedReview = async (id: string) => {
    try {
      await db.fullReviews.delete(id);
      setSavedReviews((prev) => prev.filter((r) => r.id !== id));
    } catch {
      /* ignore */
    }
  };

  const handleReanalyzeAtDepth = (nextDepth: 12 | 16) => {
    setDepth(nextDepth);
    if (!review) return;
    const parsed = parsePgnGames({
      rawPgn: review.pgn,
      source: review.source === 'sample' ? 'pgn' : review.source,
      defaultSide: review.playerSide,
      maxGames: 1,
    });
    if (parsed.length > 0) {
      startGameAnalysis(parsed[0], {
        depthOverride: nextDepth,
        sourceOverride: review.source === 'sample' ? 'sample' : undefined,
      });
    }
  };

  const jumpToPly = useCallback(
    (ply: number) => {
      if (!review) return;
      const clamped = Math.max(0, Math.min(review.moves.length, ply));
      if (clamped !== currentPly && clamped > 0) {
        const mv = review.moves[clamped - 1];
        playMoveSound(Boolean(mv?.san.includes('x')));
      }
      setCurrentPly(clamped);
      setRetryState(null);
      setWhatIf(null);
      setHoverMoveRef(null);
    },
    [currentPly, review],
  );

  // Auto-scroll active row into view inside Moves list
  useEffect(() => {
    if (panelTab === 'moves' && activeMoveRowRef.current) {
      activeMoveRowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [currentPly, panelTab]);

  // Keyboard navigation (← / → / Home / End / F / Esc)
  useEffect(() => {
    if (!review) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        jumpToPly(currentPly - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        jumpToPly(currentPly + 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        jumpToPly(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        jumpToPly(review.moves.length);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      } else if (e.key === 'Escape') {
        setRetryState(null);
        setWhatIf(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, jumpToPly, review]);

  const activeMove: ReviewedMove | null = useMemo(() => {
    if (!review || currentPly <= 0) return null;
    return review.moves[currentPly - 1] ?? null;
  }, [currentPly, review]);

  const keyMoments = useMemo(() => {
    if (!review) return [];
    return review.moves.filter((m) => m.rating && KEY_MOMENT_RATINGS.has(m.rating));
  }, [review]);

  const allMistakes = useMemo(() => {
    if (!review) return [];
    return extractReviewMistakes(review, 'both');
  }, [review]);

  const playerMistakes = useMemo(() => {
    if (!review) return [];
    return extractReviewMistakes(review, review.playerSide);
  }, [review]);

  const actionableMistakes = useMemo(() => {
    if (mistakeScope === 'player' && playerMistakes.length > 0) return playerMistakes;
    return allMistakes;
  }, [allMistakes, mistakeScope, playerMistakes]);

  // Keep global prompt context synced with active position for Coach / Copy Prompt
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
    const next = keyMoments.find((m) => m.ply > currentPly) ?? keyMoments[0];
    if (next) jumpToPly(next.ply);
  };

  const jumpToNextOfRating = (targetRating: MoveRating, targetSide?: Side) => {
    if (!review) return;
    const matches = review.moves.filter(
      (m) => m.rating === targetRating && (!targetSide || m.side === targetSide),
    );
    if (!matches.length) return;
    const next = matches.find((m) => m.ply > currentPly) ?? matches[0];
    if (next) jumpToPly(next.ply);
  };

  const handleExportAllMistakes = async () => {
    if (!review || !actionableMistakes.length) return;
    let saved = 0;
    const newPlies = new Set(singleSavedPlies);
    for (const mv of actionableMistakes) {
      const puzzle = reviewMoveToCustomPuzzle(review, mv, lang);
      if (!puzzle) continue;
      try {
        await db.puzzles.put(puzzle);
        saved += 1;
        newPlies.add(mv.ply);
      } catch {
        /* ignore */
      }
    }
    setSingleSavedPlies(newPlies);
    setExportedCount(saved);
    playSuccessSound();
  };

  const handleSaveSingleMistake = async (mv: ReviewedMove) => {
    if (!review) return;
    const puzzle = reviewMoveToCustomPuzzle(review, mv, lang);
    if (!puzzle) return;
    try {
      await db.puzzles.put(puzzle);
      setSingleSavedPlies((prev) => new Set(prev).add(mv.ply));
      playSuccessSound();
    } catch {
      /* ignore */
    }
  };

  const handleStartRetry = () => {
    if (!activeMove) return;
    setWhatIf(null);
    setHoverMoveRef(null);
    setRetryState({ targetPly: activeMove.ply, status: 'prompt' });
  };

  // Handle interactive piece moves on the board (either Retry Mistake OR What-If exploration)
  const handleBoardMove = (from: string, to: string, promotion?: string): boolean => {
    if (!review) return false;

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

      // Only invoke live Stockfish on what-if if full-game background analysis isn't currently running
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
        savedReviews={savedReviews}
        onChangeDepth={setDepth}
        onStartReview={(g, sourceOverride) => startGameAnalysis(g, { sourceOverride })}
        onOpenSavedReview={handleOpenSavedReview}
        onDeleteSavedReview={(id) => void handleDeleteSavedReview(id)}
      />
    );
  }

  // === ACTIVE GAME REVIEW WORKBENCH ===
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
    if (showBestArrow && activeMove && isErrorMove && activeMove.bestUci && activeMove.bestUci.length >= 4) {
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

  // Build interactive move refs so hovering best move / refutation pills previews on the board!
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

  // Build Coach feedback for the currently selected move
  const activeFeedback = activeMove && activeMove.rating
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
  const localizedVariation = review.variationName
    ? localizeVariationName(review.variationName, lang)
    : null;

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

  // Group moves into full-move rows for the 2-column Moves tab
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

  // Visible rows in Chess.com classification table (always show core rows + any non-zero rows)
  const coreRatings = new Set<MoveRating>(['brilliant', 'great', 'best', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']);
  const visibleRatings = ALL_REVIEW_RATINGS.filter(
    (r) => coreRatings.has(r) || review.whiteSummary.counts[r] > 0 || review.blackSummary.counts[r] > 0,
  );

  return (
    <div className="mx-auto flex w-full max-w-[1540px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-5 lg:overflow-hidden">
      {/* LEFT: EvalBar + Player Bars + Interactive ChessBoard */}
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

      {/* RIGHT: Chess.com-Grade Game Review Inspector Panel */}
      <section className="flex min-w-0 flex-1 flex-col rounded-2xl bg-[#242934] shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[410px] lg:max-w-[540px]">
        {/* === TOP HEADER === */}
        <div className="flex shrink-0 flex-col gap-2.5 rounded-t-2xl border-b border-white/8 bg-[#20252f] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBackToHub}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 text-xs font-black text-[#aeb9cc] transition hover:bg-[#2e3442] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{lang === 'ru' ? 'Анализ' : lang === 'uk' ? 'Аналіз' : 'Analysis'}</span>
            </button>

            <div className="flex items-center gap-1.5">
              {/* Depth Switcher */}
              <div className="inline-flex rounded-xl bg-[#181c24] p-0.5">
                {([12, 16] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleReanalyzeAtDepth(d)}
                    className={`rounded-lg px-2 py-1 font-mono text-[11px] font-black transition ${
                      depth === d ? 'bg-[#323949] text-white' : 'text-[#8d99ae] hover:text-white'
                    }`}
                  >
                    d{d}
                  </button>
                ))}
              </div>

              {/* Best Arrow Toggle */}
              <button
                type="button"
                onClick={() => setShowBestArrow((v) => !v)}
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                  showBestArrow
                    ? 'bg-[#223225] text-[#b0ec74]'
                    : 'bg-[#181c24] text-[#8d99ae] hover:text-white'
                }`}
                title={
                  lang === 'ru'
                    ? 'Стрелка лучшего хода'
                    : lang === 'uk'
                      ? 'Стрілка найкращого ходу'
                      : 'Best move arrow'
                }
                aria-label="Toggle best move arrow"
              >
                {showBestArrow ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>

              {/* Copy Annotated PGN */}
              <button
                type="button"
                onClick={() => void handleCopyAnnotatedPgn()}
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                  copiedPgn
                    ? 'bg-[#223225] text-[#b0ec74]'
                    : 'bg-[#181c24] text-[#8d99ae] hover:text-white'
                }`}
                title={
                  copiedPgn
                    ? lang === 'ru'
                      ? 'PGN скопирован!'
                      : lang === 'uk'
                        ? 'PGN скопійовано!'
                        : 'PGN copied!'
                    : lang === 'ru'
                      ? 'Скопировать PGN с оценками'
                      : lang === 'uk'
                        ? 'Скопіювати PGN з оцінками'
                        : 'Copy annotated PGN'
                }
                aria-label="Copy annotated PGN"
              >
                {copiedPgn ? <Check className="h-4 w-4" strokeWidth={2.8} /> : <Copy className="h-3.5 w-3.5" />}
              </button>

              {analyzing && (
                <button
                  type="button"
                  onClick={handleStopAnalysis}
                  className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#362226] px-2.5 text-xs font-black text-[#ffb3aa] transition hover:bg-[#492b30]"
                >
                  <StopIcon className="h-3 w-3 fill-current" />
                  <span>{lang === 'ru' ? 'Стоп' : lang === 'uk' ? 'Стоп' : 'Stop'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 2 Clean Panel Tabs + Progress Indicator */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#181c24] p-1">
              {(
                [
                  {
                    id: 'summary' as const,
                    label: lang === 'ru' ? 'Обзор' : lang === 'uk' ? 'Огляд' : 'Overview',
                    icon: Sparkles,
                  },
                  {
                    id: 'moves' as const,
                    label: lang === 'ru' ? 'Ходы' : lang === 'uk' ? 'Ходи' : 'Moves',
                    icon: List,
                  },
                ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = panelTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPanelTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                      active ? 'bg-[#2e3442] text-white' : 'text-[#8e9bb0] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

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
              </div>
            ) : (
              <span className="rounded-lg bg-[#181c24] px-2.5 py-1 font-mono text-[11px] font-black text-[#cbd5e1]">
                {review.resultText} · {Math.ceil(review.totalPlies / 2)}{' '}
                {lang === 'en' ? 'mv' : 'х.'}
              </span>
            )}
          </div>
        </div>

        {/* === SCROLLABLE WORKBENCH BODY === */}
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-3.5">
          {/* What-If Exploration Banner */}
          {whatIf && !retryState && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#332d1e] px-3.5 py-2.5">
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
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1b1f27] px-2.5 py-1 text-xs font-black text-white transition hover:bg-[#2e3442]"
              >
                <CornerUpLeft className="h-3.5 w-3.5" />
                <span>{lang === 'ru' ? 'К партии' : lang === 'uk' ? 'До партії' : 'Back'}</span>
              </button>
            </div>
          )}

          {/* Interactive Eval Graph (always visible in Summary tab) */}
          {panelTab === 'summary' && (
            <EvalGraph
              moves={review.moves}
              completedPlies={review.completedPlies}
              currentPly={currentPly}
              onSelectPly={jumpToPly}
            />
          )}

          {/* Active Coach Speech Bubble (Chess.com signature white bubble!) */}
          <div className="flex items-start gap-3">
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
                          ? 'Попробуй найти лучший ход'
                          : lang === 'uk'
                            ? 'Спробуй знайти кращий хід'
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
                  <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">
                    {retryState.status === 'solved'
                      ? lang === 'ru'
                        ? `Да! ${retryState.triedSan} — это сильнейшее продолжение вместо ${activeMove.san}.`
                        : lang === 'uk'
                          ? `Так! ${retryState.triedSan} — найсильніше продовження замість ${activeMove.san}.`
                          : `Yes! ${retryState.triedSan} is the winning continuation instead of ${activeMove.san}.`
                      : retryState.status === 'wrong'
                        ? lang === 'ru'
                          ? `${retryState.triedSan} — не совсем то. Поищи ещё сильнее на доске!`
                          : lang === 'uk'
                            ? `${retryState.triedSan} — не зовсім те. Пошукай ще сильніше на дошці!`
                            : `${retryState.triedSan} isn't the strongest — look closer on the board!`
                        : lang === 'ru'
                          ? `В партии было сыграно ${activeMove.san}. Сделай лучший ход прямо на доске!`
                          : lang === 'uk'
                            ? `У партії було зіграно ${activeMove.san}. Зроби кращий хід просто на дошці!`
                            : `${activeMove.san} was played in the game. Play the stronger move right on the board!`}
                  </p>
                </div>
              ) : activeMove && activeMove.rating && activeFeedback ? (
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <MoveRatingBadge rating={activeMove.rating} size="xs" />
                      <span className="font-mono text-sm font-black text-[#151a22]">
                        {activeMove.side === 'white'
                          ? `${activeMove.moveNumber}. ${activeMove.san}`
                          : `${activeMove.moveNumber}...${activeMove.san}`}
                      </span>
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10.5px] font-black text-white"
                        style={{ backgroundColor: RATING_META[activeMove.rating].bg }}
                      >
                        {t.ratings[activeMove.rating]}
                      </span>
                    </div>

                    {activeMove.evalAfter && (
                      <span className="rounded-md bg-[#eef2f7] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#2c3444]">
                        {formatEvalLabel(activeMove.evalAfter.cp, activeMove.evalAfter.mate)}
                      </span>
                    )}
                  </div>

                  <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">
                    <RichChessText
                      text={activeFeedback.message}
                      theme="light"
                      boardFen={activeMove.fenBefore}
                      interactiveMoves={coachInteractiveMoves}
                      onHoverMove={setHoverMoveRef}
                    />
                  </p>

                  {/* Action pills on error moves: Retry Mistake + Save Single Puzzle */}
                  {canRetryCurrent && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleStartRetry}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-2.5 py-1 text-xs font-black text-white transition hover:bg-[#72a63f]"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={2.8} />
                        <span>
                          {lang === 'ru'
                            ? 'Попробовать снова'
                            : lang === 'uk'
                              ? 'Спробувати знову'
                              : 'Retry move'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={singleSavedPlies.has(activeMove.ply)}
                        onClick={() => void handleSaveSingleMistake(activeMove)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#eef2f7] px-2.5 py-1 text-xs font-extrabold text-[#2c3444] transition hover:bg-[#dce4ee] disabled:opacity-60"
                      >
                        {singleSavedPlies.has(activeMove.ply) ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#5ea129]" strokeWidth={3} />
                            <span>{lang === 'ru' ? 'В задачках' : lang === 'uk' ? 'У задачах' : 'Saved'}</span>
                          </>
                        ) : (
                          <>
                            <Puzzle className="h-3.5 w-3.5 text-[#4aa3ff]" />
                            <span>{lang === 'ru' ? 'В задачки' : lang === 'uk' ? 'У задачі' : 'To Puzzles'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="mb-0.5 text-xs font-extrabold text-[#5c8a31]">{coachName}</div>
                  <p className="text-[13.5px] font-bold leading-snug text-[#2c3444]">
                    {analyzing
                      ? lang === 'ru'
                        ? `Считаю партию на глубине d${review.depth} (MultiPV 2) — уже можно листать ходы и кликать по графику.`
                        : lang === 'uk'
                          ? `Рахую партію на глибині d${review.depth} (MultiPV 2) — уже можна гортати ходи й клікати по графіку.`
                          : `Analyzing at depth d${review.depth} (MultiPV 2) — scrub moves or click the graph anytime.`
                      : lang === 'ru'
                        ? `Разбор готов! Белые ${review.whiteSummary.accuracy.toFixed(1)}% vs Чёрные ${review.blackSummary.accuracy.toFixed(1)}%. ${
                            keyMoments.length > 0
                              ? `Найдено ключевых моментов: ${keyMoments.length}.`
                              : 'Очень чистая партия!'
                          }`
                        : lang === 'uk'
                          ? `Розбір готовий! Білі ${review.whiteSummary.accuracy.toFixed(1)}% vs Чорні ${review.blackSummary.accuracy.toFixed(1)}%. ${
                              keyMoments.length > 0
                                ? `Знайдено ключових моментів: ${keyMoments.length}.`
                                : 'Дуже чиста партія!'
                            }`
                          : `Review complete! White ${review.whiteSummary.accuracy.toFixed(1)}% vs Black ${review.blackSummary.accuracy.toFixed(1)}%. ${
                              keyMoments.length > 0
                                ? `${keyMoments.length} key moments to inspect.`
                                : 'Super clean game!'
                            }`}
                  </p>
                </div>
              )}
            </div>
          </div>

          {panelTab === 'summary' ? (
            <>
              {/* Accuracy & Estimated Game Rating Comparison (1:1 Chess.com layout) */}
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      side: 'white' as const,
                      name: review.whiteName,
                      sum: review.whiteSummary,
                    },
                    {
                      side: 'black' as const,
                      name: review.blackName,
                      sum: review.blackSummary,
                    },
                  ]
                ).map((item) => (
                  <div
                    key={item.side}
                    className="flex flex-col items-center rounded-xl bg-[#1b1f27] px-3 py-3 text-center"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#98a4b8]">
                      <SideIcon side={item.side} size="sm" className="!h-3.5 !w-3.5" />
                      <span className="max-w-[130px] truncate">{item.name}</span>
                    </div>
                    <div className="mt-1 font-mono text-2xl font-black text-white">
                      {review.completedPlies > 0 ? `${item.sum.accuracy.toFixed(1)}%` : '—'}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-[#8d99ae]">
                      <span>{lang === 'ru' ? 'Оценка' : lang === 'uk' ? 'Оцінка' : 'Rating'}:</span>
                      <span className="rounded bg-[#2a303d] px-1.5 py-0.5 font-mono text-[#e2e8f0]">
                        {review.completedPlies > 0 ? item.sum.estimatedElo : '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Detected Opening -> Direct Link into Opening Course */}
              {review.familyId && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1b1f27] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-black text-white">
                      {review.eco && (
                        <span className="rounded bg-[#2e3442] px-1.5 py-0.5 font-mono text-[10.5px] text-[#c9965b]">
                          {review.eco}
                        </span>
                      )}
                      <span className="truncate">{localizedOpening}</span>
                    </div>
                    {localizedVariation && (
                      <div className="mt-0.5 truncate text-[11.5px] font-bold text-[#8d99ae]">
                        {localizedVariation}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/opening/${review.familyId}?side=${review.playerSide}`)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#223225] px-2.5 py-1.5 text-xs font-black text-[#b0ec74] transition hover:bg-[#2c4230]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{lang === 'ru' ? 'Курс' : lang === 'uk' ? 'Курс' : 'Course'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Chess.com 1:1 Move Classification Breakdown Table (clickable rows!) */}
              <div className="divide-y divide-white/6 overflow-hidden rounded-xl bg-[#1b1f27]">
                {visibleRatings.map((rating) => {
                  const wCount = review.whiteSummary.counts[rating];
                  const bCount = review.blackSummary.counts[rating];
                  const hasAny = wCount > 0 || bCount > 0;
                  return (
                    <div
                      key={rating}
                      className={`grid grid-cols-[52px_1fr_52px] items-center px-3 py-2 text-xs transition ${
                        hasAny ? 'hover:bg-[#242a37]' : 'opacity-50'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={wCount === 0}
                        onClick={() => jumpToNextOfRating(rating, 'white')}
                        className={`text-left font-mono text-sm font-black ${
                          wCount > 0 ? 'text-white hover:underline' : 'cursor-default text-[#5c667a]'
                        }`}
                      >
                        {wCount}
                      </button>

                      <button
                        type="button"
                        disabled={!hasAny}
                        onClick={() => jumpToNextOfRating(rating)}
                        className="flex items-center justify-center gap-2 font-extrabold text-[#dce4f0] disabled:cursor-default"
                      >
                        <MoveRatingBadge rating={rating} size="xs" />
                        <span>{t.ratings[rating]}</span>
                      </button>

                      <button
                        type="button"
                        disabled={bCount === 0}
                        onClick={() => jumpToNextOfRating(rating, 'black')}
                        className={`text-right font-mono text-sm font-black ${
                          bCount > 0 ? 'text-white hover:underline' : 'cursor-default text-[#5c667a]'
                        }`}
                      >
                        {bCount}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Phase Accuracy Compact Strip (Opening / Middlegame / Endgame) */}
              {review.completedPlies > 4 && (
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        label: lang === 'ru' ? 'Дебют' : lang === 'uk' ? 'Дебют' : 'Opening',
                        w: review.whiteSummary.openingAccuracy,
                        b: review.blackSummary.openingAccuracy,
                      },
                      {
                        label: lang === 'ru' ? 'Миттельшпиль' : lang === 'uk' ? 'Мітельшпіль' : 'Middlegame',
                        w: review.whiteSummary.middlegameAccuracy,
                        b: review.blackSummary.middlegameAccuracy,
                      },
                      {
                        label: lang === 'ru' ? 'Эндшпиль' : lang === 'uk' ? 'Ендшпіль' : 'Endgame',
                        w: review.whiteSummary.endgameAccuracy,
                        b: review.blackSummary.endgameAccuracy,
                      },
                    ]
                  ).map((ph) => (
                    <div key={ph.label} className="rounded-xl bg-[#1b1f27] px-2.5 py-2 text-center">
                      <div className="truncate text-[10.5px] font-extrabold text-[#8d99ae]">{ph.label}</div>
                      <div className="mt-1 flex items-center justify-center gap-1.5 font-mono text-xs font-black">
                        <span className="text-white">{ph.w !== null ? `${ph.w}%` : '—'}</span>
                        <span className="text-[#566175]">/</span>
                        <span className="text-[#aeb9cc]">{ph.b !== null ? `${ph.b}%` : '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Primary Closed-Loop Action: Send Mistakes to My Puzzles */}
              {allMistakes.length > 0 && (
                <div className="flex flex-col gap-2 pt-1">
                  {playerMistakes.length > 0 && playerMistakes.length < allMistakes.length && exportedCount === null && (
                    <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] font-extrabold text-[#8d99ae]">
                      <span>
                        {lang === 'ru'
                          ? 'Какие ошибки забрать:'
                          : lang === 'uk'
                            ? 'Які помилки забрати:'
                            : 'Mistakes to export:'}
                      </span>
                      <div className="inline-flex rounded-lg bg-[#181c24] p-0.5">
                        <button
                          type="button"
                          onClick={() => setMistakeScope('player')}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-black transition ${
                            mistakeScope === 'player' ? 'bg-[#2e3442] text-white' : 'text-[#8d99ae] hover:text-white'
                          }`}
                        >
                          {review.playerSide === 'white'
                            ? lang === 'ru'
                              ? `Белых (${playerMistakes.length})`
                              : lang === 'uk'
                                ? `Білих (${playerMistakes.length})`
                                : `White (${playerMistakes.length})`
                            : lang === 'ru'
                              ? `Чёрных (${playerMistakes.length})`
                              : lang === 'uk'
                                ? `Чорних (${playerMistakes.length})`
                                : `Black (${playerMistakes.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMistakeScope('both')}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-black transition ${
                            mistakeScope === 'both' ? 'bg-[#2e3442] text-white' : 'text-[#8d99ae] hover:text-white'
                          }`}
                        >
                          {lang === 'ru'
                            ? `Все (${allMistakes.length})`
                            : lang === 'uk'
                              ? `Усі (${allMistakes.length})`
                              : `Both (${allMistakes.length})`}
                        </button>
                      </div>
                    </div>
                  )}

                  {exportedCount !== null ? (
                    <button
                      type="button"
                      onClick={() => navigate('/puzzles?status=saved')}
                      className="btn-tactile btn-teal flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
                    >
                      <Check className="h-4.5 w-4.5" strokeWidth={3} />
                      <span>
                        {lang === 'ru'
                          ? `Сохранено ${exportedCount} задач · Решать в «Задачках»`
                          : lang === 'uk'
                            ? `Збережено ${exportedCount} задач · Вирішувати в «Задачах»`
                            : `Saved ${exportedCount} puzzles · Solve in Puzzles`}
                      </span>
                      <ArrowUpRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleExportAllMistakes()}
                      className="btn-tactile btn-green flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
                    >
                      <Puzzle className="h-4.5 w-4.5" />
                      <span>
                        {lang === 'ru'
                          ? `Забрать ошибки в Мои задачки (${actionableMistakes.length})`
                          : lang === 'uk'
                            ? `Забрати помилки в Мої задачі (${actionableMistakes.length})`
                            : `Send mistakes to My Puzzles (${actionableMistakes.length})`}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            /* === MOVES TAB: Clean 2-column Chess.com Move Table === */
            <div className="flex flex-col gap-1 rounded-xl bg-[#1b1f27] p-2">
              {moveRows.map((row) => (
                <div
                  key={row.moveNumber}
                  className="grid grid-cols-[36px_1fr_1fr] items-center gap-1 text-xs"
                >
                  <span className="pl-1.5 font-mono text-[11px] font-bold text-[#6c788e]">
                    {row.moveNumber}.
                  </span>

                  {[row.white, row.black].map((mv, colIdx) => {
                    if (!mv) return <span key={colIdx} />;
                    const isActive = currentPly === mv.ply;
                    return (
                      <button
                        key={mv.ply}
                        ref={isActive ? activeMoveRowRef : undefined}
                        type="button"
                        onClick={() => jumpToPly(mv.ply)}
                        className={`flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[13px] font-extrabold transition ${
                          isActive
                            ? 'bg-[#323a4d] text-white'
                            : 'text-[#d2dbe8] hover:bg-[#252b38] hover:text-white'
                        }`}
                      >
                        <span>{mv.san}</span>
                        {mv.rating && <MoveRatingBadge rating={mv.rating} size="xs" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* === COMPACT SINGLE-ROW PLAYBACK CONTROLS === */}
        <div className="flex shrink-0 items-center gap-2 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-3.5 py-2.5">
          <button
            type="button"
            disabled={currentPly === 0}
            onClick={() => jumpToPly(0)}
            title="Start (Home)"
            aria-label="Start"
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-35"
          >
            <ChevronsLeft className="h-4.5 w-4.5" strokeWidth={2.6} />
          </button>
          <button
            type="button"
            disabled={currentPly === 0}
            onClick={() => jumpToPly(currentPly - 1)}
            title="Prev (←)"
            aria-label="Previous move"
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-35"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2.8} />
          </button>
          <button
            type="button"
            disabled={currentPly >= review.moves.length}
            onClick={() => jumpToPly(currentPly + 1)}
            title="Next (→)"
            aria-label="Next move"
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-35"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2.8} />
          </button>
          <button
            type="button"
            disabled={currentPly >= review.moves.length}
            onClick={() => jumpToPly(review.moves.length)}
            title="End (End)"
            aria-label="End"
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-35"
          >
            <ChevronsRight className="h-4.5 w-4.5" strokeWidth={2.6} />
          </button>

          <button
            type="button"
            disabled={keyMoments.length === 0}
            onClick={jumpToNextKeyMoment}
            className="btn-tactile btn-slate flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black disabled:opacity-35"
          >
            <Target className="h-4 w-4 text-[#f08030]" strokeWidth={2.5} />
            <span className="truncate">
              {lang === 'ru'
                ? `Ключевой момент (${keyMoments.length})`
                : lang === 'uk'
                  ? `Ключовий момент (${keyMoments.length})`
                  : `Key moment (${keyMoments.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
            title="Flip (F)"
            aria-label="Flip board"
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          >
            <ArrowUpDown className="h-4 w-4" strokeWidth={2.6} />
          </button>
        </div>
      </section>
    </div>
  );
}
