import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  GitBranch,
  LayoutGrid,
  ListTree,
  Minimize2,
  Network,
  RotateCcw,
} from 'lucide-react';
import { loadFamilyTree, loadOpeningsIndex } from '../data/openingsLoader';
import { db } from '../db/database';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { EvalBar } from '../components/chess/EvalBar';
import { MiniBoard } from '../components/chess/MiniBoard';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import {
  getMovePreviewArrowColor,
  RichChessText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { CoachBubble } from '../components/coach/CoachBubble';
import { MoveTreeRenderer } from '../components/explorer/MoveTreeRenderer';
import { OpeningGraphTree, type GraphTreeNode } from '../components/explorer/OpeningGraphTree';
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
  findOpeningFamilyByMoves,
  findRootTrieNodeByMoves,
  getRootOpeningData,
  replayMovesFromStart,
  resolveCrossFamilyMove,
  type RootTrieNode,
} from '../utils/openingRouter';
import {
  appendTempNode,
  findChildByUci,
  findNodeByUciPath,
  findNodePathById,
  formatPlySan,
  stepsToPgn,
  updateNodeRating,
} from '../utils/treeHelpers';
import { buildMergedFamilyGraph } from '../utils/graphTreeBuilder';
import { playMoveSound } from '../utils/sound';
import type {
  CoachFeedback,
  EngineEval,
  Lang,
  MoveRating,
  MoveTreeNode,
  OpeningFamilySummary,
  OpeningFamilyTree,
  OpeningVariation,
  Side,
} from '../types/chess';

interface ExplorerLocationState {
  freeMoves?: string[];
  preserveOrientation?: Side;
}

interface VariationCardsListProps {
  variations: OpeningVariation[];
  totalLineCount: number;
  orientation: Side;
  lang: Lang;
  pickVariationLabel: string;
  onPreviewFen: (fen: string | null) => void;
  onSelectVariation: (variation: OpeningVariation) => void;
}

const VariationCardsList = memo(function VariationCardsList({
  variations,
  totalLineCount,
  orientation,
  lang,
  pickVariationLabel,
  onPreviewFen,
  onSelectVariation,
}: VariationCardsListProps) {
  const isScrollingRef = useRef(false);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    if (!isScrollingRef.current) {
      isScrollingRef.current = true;
      onPreviewFen(null);
    }
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      isScrollingRef.current = false;
    }, 220);
  }, [onPreviewFen]);

  return (
    <div
      className="flex h-full flex-col gap-3 overflow-y-auto overscroll-contain px-1"
      onScroll={handleScroll}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-black text-white">{pickVariationLabel}</h2>
        <span className="rounded-lg bg-[#1b1f27] px-2.5 py-1 text-xs font-extrabold text-[#98a4b8]">
          {formatCountWord(lang, variations.length, 'variations')}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {variations.map((v) => (
          <button
            key={v.id}
            type="button"
            onMouseEnter={() => {
              if (!isScrollingRef.current) onPreviewFen(v.fen);
            }}
            onMouseLeave={() => {
              if (!isScrollingRef.current) onPreviewFen(null);
            }}
            onClick={() => onSelectVariation(v)}
            className="card-tactile group flex w-full shrink-0 items-center gap-3.5 rounded-2xl border-2 border-transparent p-3 text-left transition-colors hover:border-[#81b64c] hover:bg-[#353d4e]"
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

              <div className="mt-2.5 flex items-center gap-2.5">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#1b1f27]">
                  <div
                    className="h-full rounded-full bg-[#525e75]"
                    style={{
                      width: `${Math.min(100, Math.max(12, Math.round((v.lineCount / Math.max(1, totalLineCount)) * 100)))}%`,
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
  );
});

export function ExplorerPage() {
  const { familyId = 'kings-gambit' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const t = useT();
  const { lang, treeViewMode, setTreeViewMode, setLastFamilyId, setPromptContext } = useAppStore();

  const isFreeStartMode = familyId === 'start';
  const locationStateRef = useRef<ExplorerLocationState | null>(null);
  locationStateRef.current = location.state as ExplorerLocationState | null;

  const [allFamilies, setAllFamilies] = useState<OpeningFamilySummary[]>([]);
  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [loading, setLoading] = useState(!isFreeStartMode);
  const [graphExpanded, setGraphExpanded] = useState(false);
  const [pipHidden, setPipHidden] = useState(false);

  // Allow pressing Escape to exit fullscreen graph cleanly
  useEffect(() => {
    if (!graphExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGraphExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [graphExpanded]);

  // Free start-from-move-1 state (choose 1st move directly on board!)
  const [freeMoves, setFreeMoves] = useState<string[]>(() => {
    const st = location.state as ExplorerLocationState | null;
    return st?.freeMoves ?? [];
  });

  // Sync freeMoves if navigated into /explore/start with state (e.g., stepping back from a family root)
  useEffect(() => {
    if (!isFreeStartMode) return;
    const st = location.state as ExplorerLocationState | null;
    if (st?.freeMoves) {
      setFreeMoves(st.freeMoves);
    } else {
      setFreeMoves([]);
    }
    setFeedback(null);
    setShowBestArrow(false);
    setOrientation(st?.preserveOrientation ?? 'white');
  }, [isFreeStartMode, location.key, location.state]);

  // Hybrid navigation state:
  const [selectedVarId, setSelectedVarId] = useState<string | null>(null);
  const [expandedVarIds, setExpandedVarIds] = useState<Set<string>>(new Set());

  // Mutable working trees per variation (so temporary off-book branches persist during exploration!)
  const [workingTrees, setWorkingTrees] = useState<Record<string, MoveTreeNode[]>>({});
  const workingTreesRef = useRef(workingTrees);
  workingTreesRef.current = workingTrees;

  // Current position state
  const [activeVarId, setActiveVarId] = useState<string | null>(null);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [previewFen, setPreviewFen] = useState<string | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const [orientation, setOrientation] = useState<Side>('white');

  const scheduleCardPreview = useCallback((fen: string | null) => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (fen === null) {
      setPreviewFen((prev) => (prev === null ? prev : null));
      return;
    }
    previewTimerRef.current = window.setTimeout(() => {
      previewTimerRef.current = null;
      setPreviewFen((prev) => (prev === fen ? prev : fen));
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setHoverMoveRef(null);
  }, [activeNodeId, activeVarId, freeMoves.length]);

  // Engine & Coach state
  const [currentEval, setCurrentEval] = useState<EngineEval | null>(null);
  const [thinking, setThinking] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedback | null>(null);
  const [showBestArrow, setShowBestArrow] = useState(false);
  const [puzzleSaved, setPuzzleSaved] = useState(false);
  const evalReqRef = useRef(0);
  const evalCacheMem = useRef<Map<string, EngineEval>>(new Map());
  const skipAutoEvalFenRef = useRef<string | null>(null);

  // Load opening index for quick switcher & root opening trie
  useEffect(() => {
    void loadOpeningsIndex().then((idx) => setAllFamilies(idx.families));
  }, []);

  // Load family tree when familyId changes
  useEffect(() => {
    if (isFreeStartMode) {
      setFamily(null);
      setLoading(false);
      setSelectedVarId(null);
      setActiveNodeId(null);
      setPreviewFen(null);
      return;
    }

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
        const urlSide = searchParams.get('side');
        const preserved = locationStateRef.current?.preserveOrientation;
        setOrientation(
          urlSide === 'white' || urlSide === 'black'
            ? urlSide
            : (preserved ?? data.side),
        );
        const trees: Record<string, MoveTreeNode[]> = {};
        for (const v of data.variations) {
          trees[v.id] = v.tree;
        }
        setWorkingTrees(trees);
        const requestedVar = searchParams.get('variation');
        const matchedVar = requestedVar ? data.variations.find((v) => v.id === requestedVar)?.id ?? null : null;
        const firstVar = matchedVar ?? data.variations[0]?.id ?? null;
        setActiveVarId(firstVar);
        setSelectedVarId(matchedVar);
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
  }, [familyId, isFreeStartMode, searchParams, setLastFamilyId]);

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

  const freeReplay = useMemo(() => replayMovesFromStart(freeMoves), [freeMoves]);

  const currentNode = activeNodePath.length ? activeNodePath[activeNodePath.length - 1] : null;
  const currentFen = isFreeStartMode
    ? freeReplay.fen
    : (currentNode?.fen ?? family?.rootFen ?? INITIAL_FEN);

  const fullLineSteps = useMemo(() => {
    if (isFreeStartMode) {
      return freeReplay.steps.map((s) => ({
        id: `free-${s.ply}`,
        san: s.san,
        uci: s.uci,
        fen: s.fen,
        ply: s.ply,
        rating: 'book' as MoveRating,
        isTemp: false,
      }));
    }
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
  }, [activeNodePath, family, freeReplay.steps, isFreeStartMode]);

  const lastMove = useMemo(() => {
    if (isFreeStartMode) {
      const last = freeReplay.steps[freeReplay.steps.length - 1];
      return last ? { from: last.uci.slice(0, 2), to: last.uci.slice(2, 4) } : null;
    }
    const step = currentNode ?? (family?.rootMoves.length ? family.rootMoves[family.rootMoves.length - 1] : null);
    if (!step?.uci || step.uci.length < 4) return null;
    return { from: step.uci.slice(0, 2), to: step.uci.slice(2, 4) };
  }, [currentNode, family, freeReplay.steps, isFreeStartMode]);

  const moveRatingBadge = useMemo(() => {
    if (!lastMove) return null;
    if (isFreeStartMode) {
      return freeReplay.steps.length ? { square: lastMove.to, rating: (feedback?.rating ?? 'book') as MoveRating } : null;
    }
    if (currentNode) {
      const rating = currentNode.rating ?? (currentNode.isTemp ? undefined : 'book');
      return rating ? { square: lastMove.to, rating } : null;
    }
    return family?.rootMoves.length ? { square: lastMove.to, rating: 'book' as MoveRating } : null;
  }, [currentNode, family, feedback?.rating, freeReplay.steps.length, isFreeStartMode, lastMove]);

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

  // === BUILD TOP-DOWN VISUAL GRAPH DATA ===
  const { graphRoot, graphActiveId, graphActivePathIds } = useMemo(() => {
    const pathSet = new Set<string>(['graph-start']);

    // Mode 1: Free start from move 1 -> unified Root Opening Trie of all 108 openings!
    if (isFreeStartMode) {
      const { trie } = getRootOpeningData(allFamilies);

      const convertTrie = (n: RootTrieNode, pathUcis: string[], isMain: boolean): GraphTreeNode => {
        const nextUcis = [...pathUcis, n.uci];
        return {
          id: n.id,
          san: n.san,
          uci: n.uci,
          fen: n.fen,
          ply: n.ply,
          label: n.familyId && n.familyName ? localizeOpeningName(n.familyId, n.familyName, lang) : undefined,
          rating: 'book',
          isMainLine: isMain,
          meta: { kind: 'trie', ucis: nextUcis, familyId: n.familyId },
          children: n.children.map((ch, idx) => convertTrie(ch, nextUcis, isMain && idx === 0)),
        };
      };

      const rootNode: GraphTreeNode = {
        id: 'graph-start',
        san: 'Start',
        fen: INITIAL_FEN,
        ply: 0,
        label: t.explorer.startPosition,
        isMainLine: true,
        meta: { kind: 'start' },
        children: trie.map((ch, idx) => convertTrie(ch, [], idx === 0)),
      };

      // Trace freeMoves along the trie; if user went off-book from start, attach custom dashed chain!
      let activeId = 'graph-start';
      let cursor: GraphTreeNode = rootNode;
      for (let i = 0; i < freeReplay.steps.length; i++) {
        const step = freeReplay.steps[i];
        const existing = cursor.children.find((c) => c.uci === step.uci);
        if (existing) {
          pathSet.add(existing.id);
          activeId = existing.id;
          cursor = existing;
        } else {
          const tempId = `free-temp-${i + 1}-${step.uci}`;
          const tempNode: GraphTreeNode = {
            id: tempId,
            san: step.san,
            uci: step.uci,
            fen: step.fen,
            ply: step.ply,
            isTemp: true,
            rating: i === freeReplay.steps.length - 1 ? feedback?.rating : undefined,
            meta: { kind: 'free-step', ucis: freeMoves.slice(0, i + 1) },
            children: [],
          };
          cursor.children = [tempNode, ...cursor.children];
          pathSet.add(tempId);
          activeId = tempId;
          cursor = tempNode;
        }
      }

      return { graphRoot: rootNode, graphActiveId: activeId, graphActivePathIds: pathSet };
    }

    // Mode 2: Opening Family Graph (Deduplicated merged Move Trie with canonical unique IDs!)
    if (!family) {
      const startNode: GraphTreeNode = {
        id: 'graph-start',
        san: 'Start',
        fen: INITIAL_FEN,
        ply: 0,
        label: t.explorer.startPosition,
        isMainLine: true,
        meta: { kind: 'start' },
        children: [],
      };
      return { graphRoot: startNode, graphActiveId: 'graph-start', graphActivePathIds: pathSet };
    }

    return buildMergedFamilyGraph({
      family,
      workingTrees,
      activeVarId: selectedVarId ?? activeVarId,
      activeNodePath,
      restrictToVarId: treeViewMode === 'cards' ? selectedVarId : null,
      lang,
      startLabel: t.explorer.startPosition,
    });
  }, [
    activeNodePath,
    activeVarId,
    allFamilies,
    family,
    feedback?.rating,
    freeMoves,
    freeReplay.steps,
    isFreeStartMode,
    lang,
    selectedVarId,
    t.explorer.startPosition,
    treeViewMode,
    workingTrees,
  ]);

  // Evaluate active position in background with Stockfish 19 WASM
  const runPositionEvaluation = useCallback(async (fen: string) => {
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
  }, []);

  // Sync prompt context for AI Coach Modal & trigger background eval on FEN change
  useEffect(() => {
    if (!isFreeStartMode && !family) return;

    setPuzzleSaved(false);
    if (skipAutoEvalFenRef.current === currentFen) {
      skipAutoEvalFenRef.current = null;
      return;
    }
    void runPositionEvaluation(currentFen).then((ev) => {
      const bestSan = ev?.bestMoveUci ? uciToSan(currentFen, ev.bestMoveUci) ?? undefined : undefined;
      const openingName = family
        ? (() => {
            const famDisplay = localizeOpeningName(family.id, family.name, lang);
            const varDisplay = activeVariation ? localizeVariationName(activeVariation.name, lang) : '';
            return varDisplay ? `${famDisplay}: ${varDisplay}` : famDisplay;
          })()
        : t.explorer.startPosition;

      setPromptContext({
        openingName,
        fen: currentFen,
        pgn: stepsToPgn(fullLineSteps),
        bestSan,
        evalText: ev ? formatEvalLabel(ev.cp, ev.mate) : undefined,
      });
    });
  }, [
    activeVariation,
    currentFen,
    family,
    fullLineSteps,
    isFreeStartMode,
    lang,
    runPositionEvaluation,
    setPromptContext,
    t.explorer.startPosition,
  ]);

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
      const prevFen = path.length >= 2 ? path[path.length - 2].fen : family.rootFen;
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

  // Handle clicking any node in the top-down Visual Graph
  const handleSelectGraphNode = useCallback(
    (gNode: GraphTreeNode) => {
      const meta = gNode.meta as
        | { kind: 'start' }
        | { kind: 'root-move'; ucis: string[]; isLastRoot: boolean }
        | { kind: 'trie'; ucis: string[]; familyId?: string }
        | { kind: 'free-step'; ucis: string[] }
        | { kind: 'branch'; variationId: string; node: MoveTreeNode }
        | undefined;

      if (!meta) return;

      if (meta.kind === 'start') {
        playMoveSound(false);
        navigate('/explore/start', { state: { freeMoves: [] } });
        return;
      }

      if (meta.kind === 'root-move') {
        if (meta.isLastRoot) {
          setPreviewFen(null);
          setShowBestArrow(false);
          setActiveNodeId(null);
          setFeedback(null);
          playMoveSound(false);
        } else {
          // Clicking an earlier root move jumps into free-board mode at that ply so user can branch!
          playMoveSound(false);
          navigate('/explore/start', { state: { freeMoves: meta.ucis, preserveOrientation: orientation } });
        }
        return;
      }

      if (meta.kind === 'trie') {
        playMoveSound(gNode.san.includes('x'));
        const matched = findOpeningFamilyByMoves(allFamilies, meta.ucis);
        if (matched) {
          navigate(`/explore/${matched.id}`, { state: { preserveOrientation: orientation } });
        } else {
          setFreeMoves(meta.ucis);
          setFeedback(null);
          setShowBestArrow(false);
        }
        return;
      }

      if (meta.kind === 'free-step') {
        playMoveSound(false);
        setFreeMoves(meta.ucis);
        return;
      }

      if (meta.kind === 'branch') {
        setSelectedVarId(meta.variationId);
        setExpandedVarIds((prev) => new Set(prev).add(meta.variationId));
        handleSelectTreeNode(meta.variationId, meta.node);
      }
    },
    [allFamilies, handleSelectTreeNode, navigate, orientation],
  );

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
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

      // === FREE START MODE: Pick opening directly on the board from Move 1! ===
      if (isFreeStartMode) {
        const nextMoves = [...freeMoves, uci];
        const matched = findOpeningFamilyByMoves(allFamilies, nextMoves);
        if (matched) {
          navigate(`/explore/${matched.id}`, { state: { preserveOrientation: orientation } });
          return true;
        }

        const { trie } = getRootOpeningData(allFamilies);
        const trieHit = findRootTrieNodeByMoves(trie, nextMoves);
        setFreeMoves(nextMoves);

        if (trieHit) {
          setFeedback(
            buildRuleCoachFeedback({
              lang,
              rating: 'book',
              fenBefore,
              fenAfter,
              playedSan: move.san,
              playedUci: uci,
              beforeEval: evalCacheMem.current.get(fenBefore) ?? null,
              afterEval: evalCacheMem.current.get(fenAfter) ?? null,
              variationLabel:
                trieHit.familyId && trieHit.familyName
                  ? localizeOpeningName(trieHit.familyId, trieHit.familyName, lang)
                  : undefined,
            }),
          );
          return true;
        }

        // Off-book move played from start -> evaluate live with Stockfish!
        skipAutoEvalFenRef.current = fenAfter;
        void (async () => {
          let beforeEv = evalCacheMem.current.get(fenBefore) ?? null;
          if (!beforeEv) {
            try {
              beforeEv = await stockfish.evaluate(fenBefore, { depth: 12 });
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
            fenBefore,
            isBookMove: false,
          });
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
      }

      if (!family) return false;

      // 1. Check if move matches an existing direct child (book or already-explored temp) in current variation
      const targetVarId = selectedVarId ?? activeVarId ?? family.variations[0]?.id ?? null;
      if (targetVarId) {
        const roots = workingTrees[targetVarId] ?? [];
        const existingChild = findChildByUci(roots, activeNodeId, uci);
        if (existingChild) {
          setSelectedVarId(targetVarId);
          setActiveVarId(targetVarId);
          handleSelectTreeNode(targetVarId, existingChild);
          return true;
        }
      }

      // 2. Cross-variation book lookup: if the move matches ANY variation's tree along this exact UCI prefix
      //    (e.g., Sicilian 1. e4 c5 2. Nf3 -> 2... Nc6 vs 2... d6, or 1. e4 c5 -> 2. d4!), transition cleanly!
      const nextUciPath = [...activeNodePath.map((n) => n.uci), uci];
      for (const v of family.variations) {
        const vRoots = workingTrees[v.id] ?? v.tree;
        const matchedNode = findNodeByUciPath(vRoots, nextUciPath);
        if (matchedNode) {
          setSelectedVarId(v.id);
          setActiveVarId(v.id);
          setExpandedVarIds((prev) => new Set(prev).add(v.id));
          handleSelectTreeNode(v.id, matchedNode);
          return true;
        }
      }

      // 3. Cross-family book transition: if this move enters another known opening family
      //    (e.g., 1. e4 e5 2. f4 -> King's Gambit, or 3...d5 -> Grünfeld) or a shared Root Trie
      //    crossroad (e.g., 1. e4 e5 while inside Rat Defense), transition seamlessly as Book!
      const fullUcis = [
        ...family.rootMoves.map((m) => m.uci),
        ...activeNodePath.map((n) => n.uci),
        uci,
      ];
      const crossMatch = resolveCrossFamilyMove(allFamilies, fullUcis, family.id);
      if (crossMatch?.kind === 'family') {
        navigate(`/explore/${crossMatch.family.id}`, { state: { preserveOrientation: orientation } });
        return true;
      }
      if (crossMatch?.kind === 'trie') {
        navigate('/explore/start', {
          state: { freeMoves: crossMatch.ucis, preserveOrientation: orientation },
        });
        return true;
      }

      if (!targetVarId) return false;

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

      void (async () => {
        let beforeEv = evalCacheMem.current.get(fenBefore) ?? null;
        if (!beforeEv) {
          try {
            beforeEv = await stockfish.evaluate(fenBefore, { depth: 12 });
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
          fenBefore,
          isBookMove: false,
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
      activeNodePath,
      activeVarId,
      allFamilies,
      currentFen,
      currentNode,
      family,
      freeMoves,
      handleSelectTreeNode,
      isFreeStartMode,
      lang,
      navigate,
      orientation,
      runPositionEvaluation,
      selectedVarId,
      workingTrees,
    ],
  );

  const handleStepBack = () => {
    setPreviewFen(null);
    setShowBestArrow(false);

    if (isFreeStartMode) {
      if (freeMoves.length > 0) {
        playMoveSound(false);
        setFreeMoves((prev) => prev.slice(0, -1));
        setFeedback(null);
      }
      return;
    }

    if (activeNodePath.length >= 2 && activeVariation) {
      handleSelectTreeNode(activeVariation.id, activeNodePath[activeNodePath.length - 2]);
    } else if (activeNodeId) {
      setActiveNodeId(null);
      setFeedback(null);
      playMoveSound(false);
    } else if (family && family.rootMoves.length > 0) {
      // Stepping back past the opening's root moves drops into free start mode right before the last root move!
      playMoveSound(false);
      const prevRootUcis = family.rootMoves.slice(0, -1).map((m) => m.uci);
      navigate('/explore/start', { state: { freeMoves: prevRootUcis, preserveOrientation: orientation } });
    }
  };

  const handleStepForward = () => {
    setPreviewFen(null);
    setShowBestArrow(false);

    if (isFreeStartMode) {
      const { trie } = getRootOpeningData(allFamilies);
      const cur = freeMoves.length ? findRootTrieNodeByMoves(trie, freeMoves) : null;
      const nextChild = cur ? cur.children[0] : trie[0];
      if (nextChild) {
        const nextUcis = [...freeMoves, nextChild.uci];
        const matched = findOpeningFamilyByMoves(allFamilies, nextUcis);
        playMoveSound(nextChild.san.includes('x'));
        if (matched) {
          navigate(`/explore/${matched.id}`, { state: { preserveOrientation: orientation } });
        } else {
          setFreeMoves(nextUcis);
        }
      }
      return;
    }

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
    setFeedback(null);
    playMoveSound(false);

    if (isFreeStartMode) {
      setFreeMoves([]);
      return;
    }

    if (activeNodeId) {
      // First press resets to opening root; pressing Reset again goes to Move 1 (Start)!
      setActiveNodeId(null);
    } else {
      navigate('/explore/start', { state: { freeMoves: [] } });
    }
  };

  const handleShowBestOnBoard = () => {
    if (!feedback?.bestUci) return;

    if (isFreeStartMode) {
      const prevMoves = freeMoves.slice(0, -1);
      const bestUci = feedback.bestUci;
      setShowBestArrow(false);
      const nextMoves = [...prevMoves, bestUci];
      const matched = findOpeningFamilyByMoves(allFamilies, nextMoves);
      if (matched) {
        navigate(`/explore/${matched.id}`, { state: { preserveOrientation: orientation } });
      } else {
        setFreeMoves(nextMoves);
        setFeedback(null);
      }
      playMoveSound(false);
      return;
    }

    if (!family) return;
    const prevNode = activeNodePath.length >= 2 ? activeNodePath[activeNodePath.length - 2] : null;
    const prevFen = prevNode?.fen ?? family.rootFen;
    const from = feedback.bestUci.slice(0, 2);
    const to = feedback.bestUci.slice(2, 4);
    const promo = feedback.bestUci.length >= 5 ? feedback.bestUci[4] : undefined;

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
        const bestUciPath = [...activeNodePath.slice(0, -1).map((n) => n.uci), uci];
        let crossMatch: { varId: string; node: MoveTreeNode } | null = null;
        for (const v of family.variations) {
          const hit = findNodeByUciPath(workingTrees[v.id] ?? v.tree, bestUciPath);
          if (hit) {
            crossMatch = { varId: v.id, node: hit };
            break;
          }
        }
        if (crossMatch) {
          setSelectedVarId(crossMatch.varId);
          setActiveVarId(crossMatch.varId);
          handleSelectTreeNode(crossMatch.varId, crossMatch.node);
          playMoveSound(Boolean(m.captured));
          return;
        }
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
    const prevNode = activeNodePath.length >= 2 ? activeNodePath[activeNodePath.length - 2] : null;
    const isError =
      feedback && (feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder');

    const puzzleFen = isFreeStartMode
      ? isError
        ? replayMovesFromStart(freeMoves.slice(0, -1)).fen
        : currentFen
      : isError
        ? (prevNode?.fen ?? family?.rootFen ?? INITIAL_FEN)
        : currentFen;

    const solutionUci =
      (isError ? feedback?.bestUci : currentEval?.bestMoveUci) ||
      activeTreeRoots[0]?.uci ||
      '';
    const solutionSan = solutionUci ? uciToSan(puzzleFen, solutionUci) ?? solutionUci : '';
    if (!solutionUci || !solutionSan) return;

    const famId = family?.id ?? 'kings-gambit';
    const famName = family?.name ?? t.explorer.startPosition;
    const familyDisplay = family ? localizeOpeningName(family.id, family.name, lang) : t.explorer.startPosition;
    const varDisplay = activeVariation ? localizeVariationName(activeVariation.name, lang) : '';
    const side: Side = puzzleFen.split(' ')[1] === 'b' ? 'black' : 'white';

    await db.puzzles.put({
      id: `user-${Date.now()}`,
      title: varDisplay ? `${familyDisplay}: ${varDisplay}` : familyDisplay,
      familyId: famId,
      familyName: famName,
      side,
      fen: puzzleFen,
      solutionMoves: [solutionUci],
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

  const handleSelectVariationCard = useCallback(
    (v: OpeningVariation) => {
      scheduleCardPreview(null);
      setSelectedVarId(v.id);
      setActiveVarId(v.id);
      setExpandedVarIds((prev) => new Set(prev).add(v.id));
      const firstNode = (workingTreesRef.current[v.id] ?? v.tree)[0];
      if (firstNode) {
        handleSelectTreeNode(v.id, firstNode);
      } else {
        setActiveNodeId(null);
      }
    },
    [handleSelectTreeNode, scheduleCardPreview],
  );

  const selectOptions = useMemo(
    () => [
      {
        value: 'start',
        label: t.explorer.startFromMove1,
        badge: '1. ?',
        searchText: 'start initial move 1 старт с первого хода з першого ходу',
      },
      ...allFamilies.map((f) => ({
        value: f.id,
        label: localizeOpeningName(f.id, f.name, lang),
        badge: f.rootPgn,
        searchText: `${getAllOpeningNameAliases(f.id, f.name)} ${f.ecoRange}`,
      })),
    ],
    [allFamilies, lang, t.explorer.startFromMove1],
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="h-[520px] animate-pulse rounded-2xl bg-[#242934]" />
      </div>
    );
  }

  if (!isFreeStartMode && !family) {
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
  const canStepBack = isFreeStartMode ? freeMoves.length > 0 : Boolean(activeNodeId || (family && family.rootMoves.length > 0));
  const explorerInteractiveMoves: InteractiveMoveRef[] = [
    ...fullLineSteps
      .filter((s) => s.uci.length >= 4)
      .map((s) => ({
        san: s.san,
        from: s.uci.slice(0, 2),
        to: s.uci.slice(2, 4),
        fen: s.fen,
        ply: s.ply,
        side: (s.ply % 2 === 1 ? 'white' : 'black') as Side,
      })),
    ...(feedback?.bestUci && feedback.bestUci.length >= 4 && feedback.bestSan
      ? [
          {
            san: feedback.bestSan,
            from: feedback.bestUci.slice(0, 2),
            to: feedback.bestUci.slice(2, 4),
            tone: 'good' as const,
          },
        ]
      : []),
  ];
  const displayedBoardFen = hoverMoveRef?.fen ?? previewFen ?? currentFen;
  const displayedBoardLastMove = hoverMoveRef
    ? { from: hoverMoveRef.from, to: hoverMoveRef.to }
    : previewFen
      ? null
      : lastMove;
  const displayedBoardBadge = hoverMoveRef || previewFen ? null : moveRatingBadge;
  const displayedBoardArrows: BoardArrow[] = hoverMoveRef
    ? [{ from: hoverMoveRef.from, to: hoverMoveRef.to, color: getMovePreviewArrowColor(hoverMoveRef) }]
    : previewFen
      ? []
      : boardArrows;

  // True Fullscreen Tree Canvas Mode (edge-to-edge Miro-style canvas + floating live PiP chessboard)
  if (graphExpanded && (isFreeStartMode || treeViewMode === 'graph')) {
    return (
      <div className="fixed inset-0 z-50 bg-[#161921]">
        <OpeningGraphTree
          root={graphRoot}
          activeNodeId={graphActiveId}
          activePathIds={graphActivePathIds}
          perspective={orientation}
          onSelectNode={handleSelectGraphNode}
          expanded
          onToggleExpand={() => setGraphExpanded(false)}
          className="rounded-none"
        />

        {/* Floating Top-Left Control Bar (Opening Picker + Train CTA + Exit Fullscreen) */}
        <div className="pointer-events-auto absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2 rounded-2xl bg-[#202530] p-2 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
          <CustomSelect
            value={isFreeStartMode ? 'start' : (family?.id ?? 'start')}
            onChange={(val) => {
              if (val === 'start') {
                navigate('/explore/start', { state: { freeMoves: [] } });
              } else {
                navigate(`/explore/${val}`);
              }
            }}
            ariaLabel="Opening"
            searchPlaceholder={t.library.searchPlaceholder}
            hideTriggerBadge
            className="w-[220px] sm:w-[270px]"
            options={selectOptions}
          />

          {family && (
            <button
              type="button"
              onClick={() => {
                setGraphExpanded(false);
                navigate(
                  `/train?opening=${encodeURIComponent(family.id)}${
                    activeVariation ? `&variation=${encodeURIComponent(activeVariation.id)}` : ''
                  }`,
                );
              }}
              className="btn-tactile btn-green flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-black"
            >
              <Flame className="h-4 w-4 fill-current" />
              <span className="hidden sm:inline">{t.explorer.trainBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setGraphExpanded(false)}
            className="btn-tactile btn-slate flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-black"
            title={`${t.explorer.collapseGraph} (Esc)`}
          >
            <Minimize2 className="h-4 w-4" />
            <span className="hidden md:inline">{t.explorer.collapseGraph}</span>
          </button>
        </div>

        {/* Floating Bottom-Left Interactive Picture-in-Picture Board (collapsible) */}
        <div className="pointer-events-auto absolute bottom-12 left-3 z-30">
          {pipHidden ? (
            <button
              type="button"
              onClick={() => setPipHidden(false)}
              className="btn-tactile btn-slate flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-black shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
            >
              <Eye className="h-4 w-4 text-[#cbd5e1]" />
              <span>{evalBadgeText}</span>
            </button>
          ) : (
            <div className="flex w-[248px] flex-col gap-2 rounded-2xl bg-[#202530] p-2.5 shadow-[0_16px_42px_rgba(0,0,0,0.65)]">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  {feedback && <MoveRatingBadge rating={feedback.rating} size="xs" />}
                  <span className="truncate text-xs font-black text-white">
                    {feedback ? (
                      <RichChessText
                        text={feedback.headline}
                        theme="dark"
                        boardFen={currentFen}
                        interactiveMoves={explorerInteractiveMoves}
                        onHoverMove={setHoverMoveRef}
                      />
                    ) : (
                      family?.rootPgn || t.explorer.startPosition
                    )}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-md bg-[#161921] px-1.5 py-0.5 font-mono text-[11px] font-black text-[#dce4f0]">
                    {evalBadgeText}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPipHidden(true)}
                    className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2e3442] text-[#98a4b8] hover:text-white"
                    title="Hide board"
                    aria-label="Hide board"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <ChessBoard
                fen={displayedBoardFen}
                orientation={orientation}
                lastMove={displayedBoardLastMove}
                moveRating={displayedBoardBadge}
                arrows={displayedBoardArrows}
                onMove={handleBoardMove}
              />

              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={handleReset}
                  title={t.explorer.reset}
                  className="btn-tactile btn-slate flex h-8 items-center justify-center rounded-lg"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.6} />
                </button>
                <button
                  type="button"
                  onClick={handleStepBack}
                  disabled={!canStepBack}
                  title={t.explorer.prev}
                  className="btn-tactile btn-slate flex h-8 items-center justify-center rounded-lg disabled:opacity-40"
                >
                  <ChevronLeft className="h-4.5 w-4.5" strokeWidth={2.8} />
                </button>
                <button
                  type="button"
                  onClick={handleStepForward}
                  title={t.explorer.next}
                  className="btn-tactile btn-slate flex h-8 items-center justify-center rounded-lg"
                >
                  <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.8} />
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation((prev) => (prev === 'white' ? 'black' : 'white'))}
                  title={t.explorer.flip}
                  aria-label={t.explorer.flip}
                  className="btn-tactile btn-slate flex h-8 items-center justify-center rounded-lg"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={2.6} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1540px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-5 lg:overflow-hidden">
      {/* LEFT: Full-Scale Chess.com EvalBar + Animated Board with Material Bars */}
      <div className="flex w-full shrink-0 items-stretch justify-center gap-2.5 lg:w-auto">
        <EvalBar evaluation={currentEval} orientation={orientation} thinking={thinking} className="my-[28px]" />
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-92px),calc(100vw-650px),760px)] lg:max-w-none">
          <ChessBoard
            fen={displayedBoardFen}
            orientation={orientation}
            lastMove={displayedBoardLastMove}
            moveRating={displayedBoardBadge}
            arrows={displayedBoardArrows}
            onMove={handleBoardMove}
          />
        </div>
      </div>

      {/* RIGHT: Tall Unified Chess.com-style Inspector Panel with Top-Down Opening Graph */}
      <section className="flex min-w-0 flex-1 flex-col rounded-2xl bg-[#242934] shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[390px] lg:max-w-[560px]">
        {/* Panel Header: Opening Switcher (incl. Free Move 1!) + Train CTA + View Mode Toggle */}
        <div className="flex shrink-0 flex-col gap-2.5 rounded-t-2xl border-b border-white/8 bg-[#20252f] px-4 py-3">
          <div className="flex items-center gap-2">
            <CustomSelect
              value={isFreeStartMode ? 'start' : (family?.id ?? 'start')}
              onChange={(val) => {
                if (val === 'start') {
                  navigate('/explore/start', { state: { freeMoves: [] } });
                } else {
                  navigate(`/explore/${val}`);
                }
              }}
              ariaLabel="Opening"
              searchPlaceholder={t.library.searchPlaceholder}
              hideTriggerBadge
              className="min-w-0 flex-1"
              options={selectOptions}
            />

            {family && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigate(`/opening/${encodeURIComponent(family.id)}`)}
                  className="btn-tactile btn-slate flex h-10 w-10 items-center justify-center rounded-xl"
                  title={lang === 'ru' ? 'Страница дебюта' : lang === 'uk' ? 'Сторінка дебюту' : 'Opening Hub'}
                  aria-label={lang === 'ru' ? 'Страница дебюта' : lang === 'uk' ? 'Сторінка дебюту' : 'Opening Hub'}
                >
                  <BookOpen className="h-4.5 w-4.5 text-[#81b64c]" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/train?opening=${encodeURIComponent(family.id)}${
                        activeVariation ? `&variation=${encodeURIComponent(activeVariation.id)}` : ''
                      }`,
                    )
                  }
                  className="btn-tactile btn-green flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-black"
                >
                  <Flame className="h-4 w-4 fill-current" />
                  <span>{t.explorer.trainBtn}</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isFreeStartMode ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#181b22] px-2.5 py-1 text-xs font-black text-[#c8d2e3]">
                <GitBranch className="h-3.5 w-3.5 text-[#98a4b8]" />
                <span>
                  {freeReplay.steps.length ? stepsToPgn(fullLineSteps) : t.explorer.startPosition}
                </span>
              </span>
            ) : (
              <span className="rounded-lg bg-[#181b22] px-2.5 py-1 font-mono text-xs font-extrabold text-[#c8d2e3]">
                {family?.rootPgn}
              </span>
            )}

            {/* 3-Mode View Switcher: Graph (Top-Down) | Cards | List (neutral chrome so move ratings pop!) */}
            {!isFreeStartMode && (
              <div className="inline-flex rounded-xl bg-[#181b22] p-1">
                {(
                  [
                    { id: 'graph', label: t.explorer.graphMode, icon: Network },
                    { id: 'cards', label: t.explorer.variationsMode, icon: LayoutGrid },
                    { id: 'inline', label: t.explorer.inlineMode, icon: ListTree },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTreeViewMode(m.id)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                        treeViewMode === m.id
                          ? 'bg-[#353d4e] text-white shadow-xs'
                          : 'text-[#8e9bb0] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Coach Speech Bubble */}
        <div className="shrink-0 border-b border-white/8 px-4 py-3">
          <CoachBubble
            feedback={feedback}
            evalLabel={evalBadgeText}
            thinking={thinking}
            emptyPrompt={isFreeStartMode ? t.explorer.playFirstMovePrompt : t.explorer.playOnBoard}
            boardFen={currentFen}
            interactiveMoves={explorerInteractiveMoves}
            onHoverMove={setHoverMoveRef}
            onShowBest={handleShowBestOnBoard}
            onSavePuzzle={() => void handleSavePuzzle()}
            puzzleSaved={puzzleSaved}
          />
        </div>

        {/* Center Main Workspace: Vertical Top-Down Graph | Cards | List */}
        <div className="min-h-0 flex-1 overflow-hidden p-3">
          {isFreeStartMode || treeViewMode === 'graph' ? (
            <OpeningGraphTree
              root={graphRoot}
              activeNodeId={graphActiveId}
              activePathIds={graphActivePathIds}
              perspective={orientation}
              onSelectNode={handleSelectGraphNode}
              expanded={graphExpanded}
              onToggleExpand={() => setGraphExpanded((prev) => !prev)}
            />
          ) : treeViewMode === 'cards' && !selectedVarId && family ? (
            /* LEVEL 1: BIG VISUAL VARIATION CARDS (Memoized single-canvas boards + scroll-locked hover preview) */
            <VariationCardsList
              variations={family.variations}
              totalLineCount={family.lineCount}
              orientation={orientation}
              lang={lang}
              pickVariationLabel={t.explorer.pickVariation}
              onPreviewFen={scheduleCardPreview}
              onSelectVariation={handleSelectVariationCard}
            />
          ) : treeViewMode === 'cards' && activeVariation ? (
            /* LEVEL 2 FROM CARDS: VERTICAL GRAPH FOCUSED ON SELECTED VARIATION */
            <div className="flex h-full flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVarId(null);
                    setActiveNodeId(null);
                    setFeedback(null);
                    setShowBestArrow(false);
                  }}
                  className="btn-tactile btn-slate inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={2.8} />
                  <span>{t.explorer.backToVariations}</span>
                </button>
                <h2 className="text-[15px] font-black text-white">
                  {localizeVariationName(activeVariation.name, lang)}
                </h2>
                <span className="rounded-lg bg-[#81b64c]/20 px-2 py-0.5 font-mono text-xs font-extrabold text-[#b0ec74]">
                  {activeVariation.trigger}
                </span>
              </div>

              <div className="min-h-0 flex-1">
                <OpeningGraphTree
                  root={graphRoot}
                  activeNodeId={graphActiveId}
                  activePathIds={graphActivePathIds}
                  perspective={orientation}
                  onSelectNode={handleSelectGraphNode}
                  expanded={graphExpanded}
                  onToggleExpand={() => setGraphExpanded((prev) => !prev)}
                />
              </div>
            </div>
          ) : (
            /* MODE 3: COMPACT COLLAPSIBLE LIST TREE */
            <div className="flex h-full flex-col gap-2.5 overflow-y-auto px-1">
              {(family?.variations ?? []).map((v) => {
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
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#384052]"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <ChevronRight
                          className={`h-5 w-5 text-[#81b64c] transition-transform ${isOpen ? 'rotate-90' : ''}`}
                          strokeWidth={2.8}
                        />
                        <span className="text-[15px] font-black text-white">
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
        <div className="flex shrink-0 flex-col gap-2 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-4 py-2.5">
          {fullLineSteps.length > 0 && (
            <div className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto rounded-xl bg-[#181b22] p-2">
              {fullLineSteps.map((step, idx) => {
                const isRootMove = step.id.startsWith('root-');
                const isFreeStep = step.id.startsWith('free-');
                const isActive = isFreeStep
                  ? idx === fullLineSteps.length - 1
                  : isRootMove
                    ? !activeNodeId && idx === fullLineSteps.length - 1
                    : step.id === activeNodeId;

                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => {
                      if (isFreeStep) {
                        setFreeMoves(freeMoves.slice(0, idx + 1));
                      } else if (isRootMove && family) {
                        if (idx === family.rootMoves.length - 1) {
                          setActiveNodeId(null);
                          setFeedback(null);
                        } else {
                          navigate('/explore/start', {
                            state: {
                              freeMoves: family.rootMoves.slice(0, idx + 1).map((m) => m.uci),
                              preserveOrientation: orientation,
                            },
                          });
                        }
                      } else if (activeVariation) {
                        const path = findNodePathById(activeTreeRoots, step.id);
                        const target = path?.[path.length - 1];
                        if (target) handleSelectTreeNode(activeVariation.id, target);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 font-mono text-[12.5px] font-extrabold transition ${
                      isActive
                        ? 'bg-[#3c4557] text-white ring-2 ring-white/75'
                        : step.isTemp
                          ? 'bg-[#2a2730] text-[#e2d4c8] hover:bg-[#36313d]'
                          : 'bg-[#262c38] text-[#cbd5e1] hover:bg-[#323949]'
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
              className="btn-tactile btn-slate flex h-11 items-center justify-center rounded-xl"
            >
              <RotateCcw className="h-5 w-5" strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={handleStepBack}
              disabled={!canStepBack}
              title={t.explorer.prev}
              className="btn-tactile btn-slate flex h-11 items-center justify-center rounded-xl disabled:opacity-40"
            >
              <ChevronLeft className="h-6 w-6" strokeWidth={2.8} />
            </button>
            <button
              type="button"
              onClick={handleStepForward}
              title={t.explorer.next}
              className="btn-tactile btn-slate flex h-11 items-center justify-center rounded-xl"
            >
              <ChevronRight className="h-6 w-6" strokeWidth={2.8} />
            </button>
            <button
              type="button"
              onClick={() => setOrientation((prev) => (prev === 'white' ? 'black' : 'white'))}
              title={t.explorer.flip}
              aria-label={t.explorer.flip}
              className="btn-tactile btn-slate flex h-11 items-center justify-center rounded-xl"
            >
              <ArrowUpDown className="h-5 w-5" strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={() => void handleSavePuzzle()}
              title={puzzleSaved ? t.explorer.savedPuzzle : t.explorer.savePuzzle}
              aria-label={puzzleSaved ? t.explorer.savedPuzzle : t.explorer.savePuzzle}
              className={`btn-tactile flex h-11 items-center justify-center rounded-xl ${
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
