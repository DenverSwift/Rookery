import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Flame,
  LayoutGrid,
  ListTree,
  RotateCcw,
} from 'lucide-react';
import { loadFamilyTree, loadOpeningsIndex } from '../data/openingsLoader';
import { db } from '../db/database';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { EvalBar } from '../components/chess/EvalBar';
import { MiniBoard } from '../components/chess/MiniBoard';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import { CoachBubble } from '../components/coach/CoachBubble';
import { MoveTreeRenderer } from '../components/explorer/MoveTreeRenderer';
import { CustomSelect } from '../components/ui/CustomSelect';
import { stockfish } from '../engine/stockfishClient';
import { classifyMove } from '../engine/moveClassifier';
import { buildRuleCoachFeedback } from '../engine/ruleCoach';
import { useAppStore } from '../store/useAppStore';
import { useT } from '../i18n/useT';
import { formatCountWord } from '../i18n/translations';
import { getAllOpeningNameAliases, localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { formatEvalLabel, INITIAL_FEN, uciToSan } from '../utils/chessHelpers';
import {
  appendTempNode,
  findChildByUci,
  findNodePathById,
  formatPlySan,
  stepsToPgn,
  updateNodeRating,
} from '../utils/treeHelpers';
import { playMoveSound } from '../utils/sound';
import type {
  CoachFeedback,
  EngineEval,
  MoveRating,
  MoveTreeNode,
  OpeningFamilySummary,
  OpeningFamilyTree,
  OpeningVariation,
  Side,
} from '../types/chess';

export function ExplorerPage() {
  const { familyId = 'kings-gambit' } = useParams();
  const navigate = useNavigate();
  const t = useT();
  const { lang, treeViewMode, setTreeViewMode, setLastFamilyId, setPromptContext } = useAppStore();

  const [allFamilies, setAllFamilies] = useState<OpeningFamilySummary[]>([]);
  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [loading, setLoading] = useState(true);

  // Hybrid navigation state:
  // In 'cards' mode: selectedVarId === null shows Level 1 Variation Cards; non-null shows Level 2 Move Tree.
  // In 'inline' mode: expandedVarIds controls which variation clusters are open in place.
  const [selectedVarId, setSelectedVarId] = useState<string | null>(null);
  const [expandedVarIds, setExpandedVarIds] = useState<Set<string>>(new Set());

  // Mutable working trees per variation (so temporary off-book branches persist during exploration!)
  const [workingTrees, setWorkingTrees] = useState<Record<string, MoveTreeNode[]>>({});

  // Current position state
  const [activeVarId, setActiveVarId] = useState<string | null>(null);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [previewFen, setPreviewFen] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<Side>('white');

  // Engine & Coach state
  const [currentEval, setCurrentEval] = useState<EngineEval | null>(null);
  const [thinking, setThinking] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedback | null>(null);
  const [showBestArrow, setShowBestArrow] = useState(false);
  const [puzzleSaved, setPuzzleSaved] = useState(false);
  const evalReqRef = useRef(0);
  const evalCacheMem = useRef<Map<string, EngineEval>>(new Map());
  const skipAutoEvalFenRef = useRef<string | null>(null);

  // Load opening index for quick switcher
  useEffect(() => {
    void loadOpeningsIndex().then((idx) => setAllFamilies(idx.families));
  }, []);

  // Load family tree when familyId changes
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLastFamilyId(familyId);
    setSelectedVarId(null);
    setActiveNodeId(null);
    setPreviewFen(null);
    setFeedback(null);
    setShowBestArrow(false);

    loadFamilyTree(familyId)
      .then((data) => {
        if (!alive) return;
        setFamily(data);
        setOrientation(data.side);
        const trees: Record<string, MoveTreeNode[]> = {};
        for (const v of data.variations) {
          trees[v.id] = v.tree;
        }
        setWorkingTrees(trees);
        const firstVar = data.variations[0]?.id ?? null;
        setActiveVarId(firstVar);
        setExpandedVarIds(firstVar ? new Set([firstVar]) : new Set());
      })
      .catch(() => {
        if (alive) setFamily(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      stockfish.stop();
    };
  }, [familyId, setLastFamilyId]);

  const activeVariation: OpeningVariation | null = useMemo(() => {
    if (!family) return null;
    const id = selectedVarId ?? activeVarId ?? family.variations[0]?.id;
    return family.variations.find((v) => v.id === id) ?? family.variations[0] ?? null;
  }, [activeVarId, family, selectedVarId]);

  const activeTreeRoots: MoveTreeNode[] = useMemo(() => {
    if (!activeVariation) return [];
    return workingTrees[activeVariation.id] ?? activeVariation.tree;
  }, [activeVariation, workingTrees]);

  const activeNodePath: MoveTreeNode[] = useMemo(() => {
    if (!activeNodeId) return [];
    return findNodePathById(activeTreeRoots, activeNodeId) ?? [];
  }, [activeNodeId, activeTreeRoots]);

  const activePathIds = useMemo(() => new Set(activeNodePath.map((n) => n.id)), [activeNodePath]);

  const currentNode = activeNodePath.length ? activeNodePath[activeNodePath.length - 1] : null;
  const currentFen = previewFen ?? currentNode?.fen ?? family?.rootFen ?? INITIAL_FEN;

  const fullLineSteps = useMemo(() => {
    if (!family) return [];
    const base = family.rootMoves.map((m) => ({
      id: `root-${m.ply}`,
      san: m.san,
      uci: m.uci,
      fen: m.fen,
      ply: m.ply,
      rating: 'book' as MoveRating,
      isTemp: false,
    }));
    const branch = activeNodePath.map((n) => ({
      id: n.id,
      san: n.san,
      uci: n.uci,
      fen: n.fen,
      ply: n.ply,
      rating: n.rating ?? (n.isTemp ? undefined : ('book' as MoveRating)),
      isTemp: Boolean(n.isTemp),
    }));
    return [...base, ...branch];
  }, [activeNodePath, family]);

  const lastMove = useMemo(() => {
    if (previewFen) return null;
    const step = currentNode ?? (family?.rootMoves.length ? family.rootMoves[family.rootMoves.length - 1] : null);
    if (!step?.uci || step.uci.length < 4) return null;
    return { from: step.uci.slice(0, 2), to: step.uci.slice(2, 4) };
  }, [currentNode, family, previewFen]);

  const moveRatingBadge = useMemo(() => {
    if (previewFen || !lastMove) return null;
    if (currentNode) {
      const rating = currentNode.rating ?? (currentNode.isTemp ? undefined : 'book');
      return rating ? { square: lastMove.to, rating } : null;
    }
    return family?.rootMoves.length ? { square: lastMove.to, rating: 'book' as MoveRating } : null;
  }, [currentNode, family, lastMove, previewFen]);

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (showBestArrow && feedback?.bestUci && feedback.bestUci.length >= 4) {
      return [
        {
          from: feedback.bestUci.slice(0, 2),
          to: feedback.bestUci.slice(2, 4),
          color: 'rgba(129, 182, 76, 0.92)',
        },
      ];
    }
    return [];
  }, [feedback, showBestArrow]);

  // Evaluate active position in background with Stockfish 19 WASM
  const runPositionEvaluation = useCallback(
    async (fen: string) => {
      const reqId = ++evalReqRef.current;
      const cached = evalCacheMem.current.get(fen);
      if (cached) {
        setCurrentEval(cached);
        setThinking(false);
        return cached;
      }

      setThinking(true);
      try {
        const res = await stockfish.evaluate(fen, {
          depth: 12,
          onProgress: (partial) => {
            if (reqId === evalReqRef.current) {
              setCurrentEval(partial);
            }
          },
        });
        if (res.depth > 0) evalCacheMem.current.set(fen, res);
        if (reqId === evalReqRef.current) {
          setCurrentEval(res);
          setThinking(false);
        }
        return res;
      } catch {
        if (reqId === evalReqRef.current) setThinking(false);
        return null;
      }
    },
    [],
  );

  // Sync prompt context for AI Coach Modal & trigger background eval on FEN change
  useEffect(() => {
    if (!family || previewFen) return;
    setPuzzleSaved(false);
    if (skipAutoEvalFenRef.current === currentFen) {
      skipAutoEvalFenRef.current = null;
      return;
    }
    void runPositionEvaluation(currentFen).then((ev) => {
      const bestSan = ev?.bestMoveUci ? uciToSan(currentFen, ev.bestMoveUci) ?? undefined : undefined;
      const familyDisplay = localizeOpeningName(family.id, family.name, lang);
      const varDisplay = activeVariation ? localizeVariationName(activeVariation.name, lang) : '';
      setPromptContext({
        openingName: varDisplay ? `${familyDisplay}: ${varDisplay}` : familyDisplay,
        fen: currentFen,
        pgn: stepsToPgn(fullLineSteps),
        bestSan,
        evalText: ev ? formatEvalLabel(ev.cp, ev.mate) : undefined,
      });
    });
  }, [activeVariation, currentFen, family, fullLineSteps, lang, previewFen, runPositionEvaluation, setPromptContext]);

  const handleSelectTreeNode = useCallback(
    (variationId: string, node: MoveTreeNode) => {
      setPreviewFen(null);
      setShowBestArrow(false);
      setActiveVarId(variationId);
      setActiveNodeId(node.id);
      playMoveSound(node.san.includes('x'));

      if (!family) return;
      const roots = workingTrees[variationId] ?? [];
      const path = findNodePathById(roots, node.id) ?? [];
      const prevFen =
        path.length >= 2 ? path[path.length - 2].fen : family.rootFen;
      const rating = node.rating ?? (node.isTemp ? 'good' : 'book');

      setFeedback(
        buildRuleCoachFeedback({
          lang,
          rating,
          fenBefore: prevFen,
          fenAfter: node.fen,
          playedSan: node.san,
          playedUci: node.uci,
          beforeEval: evalCacheMem.current.get(prevFen) ?? null,
          afterEval: evalCacheMem.current.get(node.fen) ?? null,
          variationLabel: node.label ? localizeVariationName(node.label, lang) : undefined,
        }),
      );
    },
    [family, lang, workingTrees],
  );

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!family) return false;
      const fenBefore = currentFen;
      const chess = new Chess(fenBefore);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      playMoveSound(Boolean(move.captured));
      setPreviewFen(null);
      setShowBestArrow(false);

      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      const fenAfter = chess.fen();
      const mover: Side = move.color === 'w' ? 'white' : 'black';

      // Ensure we are inside a variation when playing off-book
      let targetVarId = selectedVarId ?? activeVarId ?? family.variations[0]?.id ?? null;

      // If user is on Level 1 (root), check if the played move matches ANY variation's first move!
      if (!activeNodeId) {
        for (const v of family.variations) {
          const roots = workingTrees[v.id] ?? v.tree;
          const match = findChildByUci(roots, null, uci);
          if (match) {
            targetVarId = v.id;
            setSelectedVarId(v.id);
            setActiveVarId(v.id);
            setExpandedVarIds((prev) => new Set(prev).add(v.id));
            handleSelectTreeNode(v.id, match);
            return true;
          }
        }
      }

      if (!targetVarId) return false;
      const roots = workingTrees[targetVarId] ?? [];
      const existingChild = findChildByUci(roots, activeNodeId, uci);

      if (existingChild) {
        setSelectedVarId(targetVarId);
        setActiveVarId(targetVarId);
        handleSelectTreeNode(targetVarId, existingChild);
        return true;
      }

      // Off-book move -> spawn temporary dashed branch + evaluate live with Stockfish!
      const nextPly = currentNode ? currentNode.ply + 1 : family.rootMoves.length + 1;
      const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const tempNode: MoveTreeNode = {
        id: tempId,
        san: move.san,
        uci,
        fen: fenAfter,
        ply: nextPly,
        isTemp: true,
        children: [],
      };

      // Prevent the [currentFen] effect from racing our beforeEv -> afterEv sequence
      skipAutoEvalFenRef.current = fenAfter;
      setWorkingTrees((prev) => ({
        ...prev,
        [targetVarId]: appendTempNode(prev[targetVarId] ?? [], activeNodeId, tempNode),
      }));
      setSelectedVarId(targetVarId);
      setActiveVarId(targetVarId);
      setExpandedVarIds((prev) => new Set(prev).add(targetVarId));
      setActiveNodeId(tempId);

      // Evaluate before + after sequentially to produce accurate Chess.com rating & Coach explanation
      void (async () => {
        let beforeEv = evalCacheMem.current.get(fenBefore) ?? null;
        if (!beforeEv) {
          try {
            beforeEv = await stockfish.evaluate(fenBefore, { depth: 11 });
            if (beforeEv.depth > 0) evalCacheMem.current.set(fenBefore, beforeEv);
          } catch {
            return;
          }
        }

        const afterEv = await runPositionEvaluation(fenAfter);
        if (!beforeEv || !afterEv || beforeEv.depth === 0 || afterEv.depth === 0) return;

        const rating = classifyMove({
          mover,
          playedUci: uci,
          beforeEval: beforeEv,
          afterEval: afterEv,
          isBookMove: false,
          isSacrifice: Boolean(!move.captured && move.piece !== 'p'),
        });

        setWorkingTrees((prev) => ({
          ...prev,
          [targetVarId]: updateNodeRating(prev[targetVarId] ?? [], tempId, rating, afterEv.cp),
        }));

        const fb = buildRuleCoachFeedback({
          lang,
          rating,
          fenBefore,
          fenAfter,
          playedSan: move.san,
          playedUci: uci,
          beforeEval: beforeEv,
          afterEval: afterEv,
        });
        setFeedback(fb);
        if (rating === 'inaccuracy' || rating === 'mistake' || rating === 'blunder') {
          setShowBestArrow(true);
        }
      })();

      return true;
    },
    [
      activeNodeId,
      activeVarId,
      currentFen,
      currentNode,
      family,
      handleSelectTreeNode,
      lang,
      runPositionEvaluation,
      selectedVarId,
      workingTrees,
    ],
  );

  const handleStepBack = () => {
    setPreviewFen(null);
    setShowBestArrow(false);
    if (activeNodePath.length >= 2 && activeVariation) {
      handleSelectTreeNode(activeVariation.id, activeNodePath[activeNodePath.length - 2]);
    } else {
      setActiveNodeId(null);
      setFeedback(null);
    }
  };

  const handleStepForward = () => {
    setPreviewFen(null);
    setShowBestArrow(false);
    if (!activeVariation) return;
    if (currentNode?.children.length) {
      handleSelectTreeNode(activeVariation.id, currentNode.children[0]);
    } else if (!currentNode && activeTreeRoots.length) {
      setSelectedVarId(activeVariation.id);
      handleSelectTreeNode(activeVariation.id, activeTreeRoots[0]);
    }
  };

  const handleReset = () => {
    setPreviewFen(null);
    setShowBestArrow(false);
    setActiveNodeId(null);
    setFeedback(null);
  };

  const handleShowBestOnBoard = () => {
    if (!feedback?.bestUci || !family) return;
    // Step back to position before mistake and play best move!
    const prevNode = activeNodePath.length >= 2 ? activeNodePath[activeNodePath.length - 2] : null;
    const prevFen = prevNode?.fen ?? family.rootFen;
    const from = feedback.bestUci.slice(0, 2);
    const to = feedback.bestUci.slice(2, 4);
    const promo = feedback.bestUci.length >= 5 ? feedback.bestUci[4] : undefined;

    // Move cursor to parent first, then apply best move cleanly
    setActiveNodeId(prevNode?.id ?? null);
    setShowBestArrow(false);
    window.setTimeout(() => {
      const chess = new Chess(prevFen);
      const m = chess.move({ from, to, promotion: promo || 'q' });
      if (!m || !activeVariation) return;
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      const existing = findChildByUci(workingTrees[activeVariation.id] ?? [], prevNode?.id ?? null, uci);
      if (existing) {
        handleSelectTreeNode(activeVariation.id, existing);
      } else {
        const bestId = `best_${Date.now()}`;
        const bestNode: MoveTreeNode = {
          id: bestId,
          san: m.san,
          uci,
          fen: chess.fen(),
          ply: (prevNode?.ply ?? family.rootMoves.length) + 1,
          isTemp: true,
          rating: 'best',
          children: [],
        };
        setWorkingTrees((prev) => ({
          ...prev,
          [activeVariation.id]: appendTempNode(prev[activeVariation.id] ?? [], prevNode?.id ?? null, bestNode),
        }));
        setActiveNodeId(bestId);
        setFeedback(
          buildRuleCoachFeedback({
            lang,
            rating: 'best',
            fenBefore: prevFen,
            fenAfter: chess.fen(),
            playedSan: m.san,
            playedUci: uci,
            beforeEval: evalCacheMem.current.get(prevFen) ?? null,
            afterEval: null,
          }),
        );
      }
      playMoveSound(Boolean(m.captured));
    }, 0);
  };

  const handleSavePuzzle = async () => {
    if (!family) return;
    const prevNode = activeNodePath.length >= 2 ? activeNodePath[activeNodePath.length - 2] : null;
    const isError =
      feedback && (feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder');

    const puzzleFen = isError ? (prevNode?.fen ?? family.rootFen) : currentFen;
    const solutionUci =
      (isError ? feedback?.bestUci : currentEval?.bestMoveUci) ||
      activeTreeRoots[0]?.uci ||
      '';
    const solutionSan = solutionUci ? uciToSan(puzzleFen, solutionUci) ?? solutionUci : '';
    if (!solutionUci || !solutionSan) return;

    const familyDisplay = localizeOpeningName(family.id, family.name, lang);
    const varDisplay = activeVariation ? localizeVariationName(activeVariation.name, lang) : '';
    const side: Side = puzzleFen.split(' ')[1] === 'b' ? 'black' : 'white';
    await db.puzzles.put({
      id: `user-${Date.now()}`,
      title: varDisplay ? `${familyDisplay}: ${varDisplay}` : familyDisplay,
      familyId: family.id,
      familyName: family.name,
      side,
      fen: puzzleFen,
      solutionUci,
      solutionSan,
      source: 'explorer',
      solvedCount: 0,
      attempts: 0,
      createdAt: Date.now(),
    });
    setPuzzleSaved(true);
  };

  const toggleInlineCluster = (varId: string) => {
    setExpandedVarIds((prev) => {
      const next = new Set(prev);
      if (next.has(varId)) {
        next.delete(varId);
      } else {
        next.add(varId);
        setActiveVarId(varId);
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="h-[520px] animate-pulse rounded-2xl bg-[#242934]" />
      </div>
    );
  }

  if (!family) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-20 text-center">
        <p className="text-xl font-black">{t.library.empty}</p>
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

  const evalBadgeText = currentEval ? formatEvalLabel(currentEval.cp, currentEval.mate) : undefined;

  return (
    <div className="mx-auto flex w-full max-w-[1520px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-5 lg:overflow-hidden">
      {/* LEFT: Full-Scale Chess.com EvalBar + Board */}
      <div className="flex w-full shrink-0 items-stretch justify-center gap-2.5 lg:w-auto">
        <EvalBar evaluation={currentEval} orientation={orientation} thinking={thinking} />
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-36px),calc(100vw-650px),800px)] lg:max-w-none">
          <ChessBoard
            fen={currentFen}
            orientation={orientation}
            lastMove={lastMove}
            moveRating={moveRatingBadge}
            arrows={boardArrows}
            onMove={handleBoardMove}
          />
        </div>
      </div>

      {/* RIGHT: Tall Unified Chess.com-style Inspector Panel */}
      <section className="flex min-w-0 flex-1 flex-col rounded-2xl bg-[#242934] shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[380px] lg:max-w-[540px]">
        {/* Panel Header: Opening Switcher + Train CTA + View Mode Toggle */}
        <div className="flex shrink-0 flex-col gap-2.5 rounded-t-2xl border-b border-white/8 bg-[#20252f] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <CustomSelect
              value={family.id}
              onChange={(val) => navigate(`/explore/${val}`)}
              ariaLabel="Opening"
              searchPlaceholder={t.library.searchPlaceholder}
              className="min-w-0 flex-1"
              options={allFamilies.map((f) => ({
                value: f.id,
                label: localizeOpeningName(f.id, f.name, lang),
                badge: f.rootPgn,
                searchText: `${getAllOpeningNameAliases(f.id, f.name)} ${f.ecoRange}`,
              }))}
            />

            <button
              type="button"
              onClick={() =>
                navigate(
                  `/train?opening=${encodeURIComponent(family.id)}${
                    activeVariation ? `&variation=${encodeURIComponent(activeVariation.id)}` : ''
                  }`,
                )
              }
              className="btn-tactile btn-green flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-black"
            >
              <Flame className="h-4 w-4 fill-current" />
              <span>{t.explorer.trainBtn}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-lg bg-[#81b64c]/20 px-2.5 py-1 font-mono text-xs font-extrabold text-[#b0ec74]">
              {family.rootPgn}
            </span>

            {/* Hybrid Tree Mode Toggle */}
            <div className="inline-flex rounded-xl bg-[#181b22] p-1">
              <button
                type="button"
                onClick={() => setTreeViewMode('cards')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                  treeViewMode === 'cards' ? 'bg-[#81b64c] text-white' : 'text-[#98a4b8] hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>{t.explorer.variationsMode}</span>
              </button>
              <button
                type="button"
                onClick={() => setTreeViewMode('inline')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                  treeViewMode === 'inline' ? 'bg-[#81b64c] text-white' : 'text-[#98a4b8] hover:text-white'
                }`}
              >
                <ListTree className="h-3.5 w-3.5" />
                <span>{t.explorer.inlineMode}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Coach Bubble right at top of Inspector (like Chess.com Game Review) */}
        <div className="shrink-0 border-b border-white/8 px-4 py-3.5">
          <CoachBubble
            feedback={feedback}
            evalLabel={evalBadgeText}
            thinking={thinking}
            onShowBest={handleShowBestOnBoard}
            onSavePuzzle={() => void handleSavePuzzle()}
            puzzleSaved={puzzleSaved}
          />
        </div>

        {/* Center Scrollable Hybrid Opening Tree / Variation Cards */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
          {treeViewMode === 'cards' && !selectedVarId ? (
            /* LEVEL 1: BIG VISUAL VARIATION CARDS */
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-black text-white">{t.explorer.pickVariation}</h2>
                <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 text-xs font-extrabold text-[#98a4b8]">
                  {formatCountWord(lang, family.variations.length, 'variations')}
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {family.variations.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onMouseEnter={() => setPreviewFen(v.fen)}
                    onMouseLeave={() => setPreviewFen(null)}
                    onClick={() => {
                      setPreviewFen(null);
                      setSelectedVarId(v.id);
                      setActiveVarId(v.id);
                      setExpandedVarIds((prev) => new Set(prev).add(v.id));
                      const firstNode = (workingTrees[v.id] ?? v.tree)[0];
                      if (firstNode) {
                        handleSelectTreeNode(v.id, firstNode);
                      } else {
                        setActiveNodeId(null);
                      }
                    }}
                    className="card-tactile group flex w-full shrink-0 items-center gap-3.5 rounded-2xl border-2 border-transparent p-3 text-left transition hover:-translate-y-0.5 hover:border-[#81b64c] hover:bg-[#353d4e]"
                  >
                    <MiniBoard fen={v.fen} orientation={orientation} size={74} />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[16px] font-black text-white">
                          {localizeVariationName(v.name, lang)}
                        </span>
                        <span className="rounded-lg bg-[#81b64c]/20 px-2 py-0.5 font-mono text-xs font-extrabold text-[#b0ec74]">
                          {v.trigger}
                        </span>
                      </div>

                      {/* Visual richness bar */}
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#1b1f27]">
                          <div
                            className="h-full rounded-full bg-[#81b64c]"
                            style={{
                              width: `${Math.min(100, Math.max(12, Math.round((v.lineCount / Math.max(1, family.lineCount)) * 100)))}%`,
                            }}
                          />
                        </div>
                        <span className="shrink-0 text-xs font-extrabold text-[#98a4b8]">
                          {formatCountWord(lang, v.lineCount, 'lines')}
                        </span>
                      </div>
                    </div>

                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#81b64c]/18 text-[#9ee05e] transition group-hover:bg-[#81b64c] group-hover:text-white">
                      <ChevronRight className="h-5 w-5" strokeWidth={2.8} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : treeViewMode === 'cards' && activeVariation ? (
            /* LEVEL 2: MOVE TREE INSIDE SELECTED VARIATION */
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center gap-2.5 border-b border-white/8 pb-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVarId(null);
                    setActiveNodeId(null);
                    setFeedback(null);
                    setShowBestArrow(false);
                  }}
                  className="btn-tactile btn-slate inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={2.8} />
                  <span>{t.explorer.backToVariations}</span>
                </button>
                <h2 className="text-[16px] font-black text-white">
                  {localizeVariationName(activeVariation.name, lang)}
                </h2>
                <span className="rounded-lg bg-[#81b64c]/20 px-2 py-0.5 font-mono text-xs font-extrabold text-[#b0ec74]">
                  {activeVariation.trigger}
                </span>
              </div>

              <MoveTreeRenderer
                nodes={activeTreeRoots}
                activeNodeId={activeNodeId}
                activePathIds={activePathIds}
                onSelectNode={(node) => handleSelectTreeNode(activeVariation.id, node)}
              />
            </div>
          ) : (
            /* HYBRID MODE B: UNIFIED INLINE COLLAPSIBLE VARIATION TREE */
            <div className="flex flex-col gap-2.5">
              {family.variations.map((v) => {
                const isOpen = expandedVarIds.has(v.id);
                const roots = workingTrees[v.id] ?? v.tree;
                const isCurrentVar = activeVariation?.id === v.id;

                return (
                  <div
                    key={v.id}
                    className={`shrink-0 overflow-hidden rounded-2xl border-2 bg-[#2e3442] transition ${
                      isOpen && isCurrentVar ? 'border-[#81b64c]' : 'border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleInlineCluster(v.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#384052]"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <ChevronRight
                          className={`h-5 w-5 text-[#81b64c] transition-transform ${isOpen ? 'rotate-90' : ''}`}
                          strokeWidth={2.8}
                        />
                        <span className="text-[16px] font-black text-white">
                          {localizeVariationName(v.name, lang)}
                        </span>
                        <span className="rounded-lg bg-[#81b64c]/20 px-2 py-0.5 font-mono text-xs font-extrabold text-[#b0ec74]">
                          {v.trigger}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-[#98a4b8]">
                        {formatCountWord(lang, v.lineCount, 'lines')}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="border-t border-white/8 bg-[#1f242f] p-4">
                        <MoveTreeRenderer
                          nodes={roots}
                          activeNodeId={isCurrentVar ? activeNodeId : null}
                          activePathIds={isCurrentVar ? activePathIds : new Set()}
                          onSelectNode={(node) => handleSelectTreeNode(v.id, node)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Docked Move Tape + Big Chess.com Navigation Controls */}
        <div className="flex shrink-0 flex-col gap-2.5 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-4 py-3">
          {fullLineSteps.length > 0 && (
            <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto rounded-xl bg-[#181b22] p-2">
              {fullLineSteps.map((step) => {
                const isNode = !step.id.startsWith('root-');
                const isActive = step.id === activeNodeId;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      if (!isNode) {
                        handleReset();
                      } else if (activeVariation) {
                        const path = findNodePathById(activeTreeRoots, step.id);
                        const target = path?.[path.length - 1];
                        if (target) handleSelectTreeNode(activeVariation.id, target);
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-[13px] font-extrabold transition ${
                      isActive
                        ? 'bg-[#81b64c] text-white'
                        : step.isTemp
                          ? 'bg-[#ffa459]/20 text-[#ffbe85]'
                          : 'bg-[#2e3442] text-[#d5deed] hover:bg-[#384052]'
                    }`}
                  >
                    <span>{formatPlySan(step.ply, step.san)}</span>
                    {step.rating && <MoveRatingBadge rating={step.rating} size="xs" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-5 gap-2">
            <button
              type="button"
              onClick={handleReset}
              title={t.explorer.reset}
              className="btn-tactile btn-slate flex h-12 items-center justify-center rounded-xl"
            >
              <RotateCcw className="h-5 w-5" strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={handleStepBack}
              disabled={!activeNodeId}
              title={t.explorer.prev}
              className="btn-tactile btn-slate flex h-12 items-center justify-center rounded-xl disabled:opacity-40"
            >
              <ChevronLeft className="h-6 w-6" strokeWidth={2.8} />
            </button>
            <button
              type="button"
              onClick={handleStepForward}
              title={t.explorer.next}
              className="btn-tactile btn-slate flex h-12 items-center justify-center rounded-xl"
            >
              <ChevronRight className="h-6 w-6" strokeWidth={2.8} />
            </button>
            <button
              type="button"
              onClick={() => setOrientation((prev) => (prev === 'white' ? 'black' : 'white'))}
              title={t.explorer.flip}
              className="btn-tactile btn-slate flex h-12 items-center justify-center rounded-xl"
            >
              <FlipVertical2 className="h-5 w-5" strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={() => void handleSavePuzzle()}
              title={puzzleSaved ? t.explorer.savedPuzzle : t.explorer.savePuzzle}
              className={`btn-tactile flex h-12 items-center justify-center rounded-xl ${
                puzzleSaved ? 'btn-green' : 'btn-slate'
              }`}
            >
              {puzzleSaved ? (
                <Check className="h-5 w-5 text-white" strokeWidth={2.8} />
              ) : (
                <BookmarkPlus className="h-5 w-5 text-[#ffa459]" strokeWidth={2.5} />
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
