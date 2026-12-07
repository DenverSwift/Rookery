import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Eye,
  EyeOff,
  Home,
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  Network,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  getCachedFamilyTree,
  loadFamilyTree,
  loadOpeningsIndex,
  prefetchFamilyTree,
} from '../data/openingsLoader';
import { db } from '../db/database';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { EvalBar } from '../components/chess/EvalBar';
import { MiniBoard } from '../components/chess/MiniBoard';
import { MoveRatingBadge, RATING_META } from '../components/chess/MoveRatingBadge';
import {
  getMovePreviewArrowColor,
  RichChessText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { CoachAvatar, type CoachMood } from '../components/coach/CoachAvatar';
import {
  ExplorerMovesList,
  type CandidateMoveItem,
  type EngineContinuationInfo,
  type UserBranchItem,
} from '../components/explorer/ExplorerMovesList';
import { OpeningGraphTree, type GraphTreeNode } from '../components/explorer/OpeningGraphTree';
import { CustomSelect } from '../components/ui/CustomSelect';
import { stockfish } from '../engine/stockfishClient';
import { classifyMove } from '../engine/moveClassifier';
import { buildRuleCoachFeedback } from '../engine/ruleCoach';
import { useAppStore } from '../store/useAppStore';
import { useT } from '../i18n/useT';
import { formatCountWord } from '../i18n/translations';
import {
  getAllOpeningNameAliases,
  localizeOpeningName,
  localizeVariationName,
} from '../i18n/openingNames';
import { formatEvalLabel, INITIAL_FEN, uciToSan } from '../utils/chessHelpers';
import {
  findOpeningFamilyByMoves,
  findRootTrieNodeByMoves,
  getRootOpeningData,
  getRootPrefixSummary,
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
  removeNodeById,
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
  transposedFrom?: { id: string; name: string };
  pendingFen?: string;
  pendingMoves?: string[];
}

interface FuturePgnStep {
  id: string;
  ply: number;
  san: string;
  uci: string;
  kind: 'free' | 'family-node';
  freeUcis?: string[];
  variationId?: string;
  nodeId?: string;
}

const GREEN_BEST_ARROW = 'rgba(129, 182, 76, 0.92)';
const BLUE_HOVER_ARROW = 'rgba(74, 163, 255, 0.90)';

interface VariationCardsListProps {
  variations: OpeningVariation[];
  totalLineCount: number;
  activeVarId: string | null;
  orientation: Side;
  lang: Lang;
  pickVariationLabel: string;
  onPreviewFen: (fen: string | null) => void;
  onSelectVariation: (variation: OpeningVariation) => void;
}

const VariationCardsList = memo(function VariationCardsList({
  variations,
  totalLineCount,
  activeVarId,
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
      className="flex h-full flex-col gap-2.5 overflow-y-auto overscroll-contain pr-0.5"
      onScroll={handleScroll}
    >
      <div className="flex items-center justify-between px-1">
        <span className="text-[13px] font-extrabold text-[#dce4f0]">{pickVariationLabel}</span>
        <span className="rounded-lg bg-[#1b1f27] px-2 py-0.5 text-[11px] font-extrabold text-[#98a4b8]">
          {formatCountWord(lang, variations.length, 'variations')}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {variations.map((v) => {
          const isSelected = activeVarId === v.id;
          return (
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
              className={`card-tactile group flex w-full shrink-0 items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
                isSelected
                  ? 'border-[#26c2a3]/80 bg-[#25353a]'
                  : 'border-white/6 hover:border-[#26c2a3]/60 hover:bg-[#323a4b]'
              }`}
            >
              <MiniBoard fen={v.fen} orientation={orientation} size={68} />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[14.5px] font-black text-white">
                    {localizeVariationName(v.name, lang)}
                  </span>
                  <span className="rounded-md bg-[#26c2a3]/18 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[#6ee7d0]">
                    {v.trigger}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1b1f27]">
                    <div
                      className="h-full rounded-full bg-[#26c2a3]/80"
                      style={{
                        width: `${Math.min(100, Math.max(10, Math.round((v.lineCount / Math.max(1, totalLineCount)) * 100)))}%`,
                      }}
                    />
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-extrabold text-[#98a4b8]">
                    {formatCountWord(lang, v.lineCount, 'lines')}
                  </span>
                </div>
              </div>

              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#26c2a3]/14 text-[#5ce1c6] transition group-hover:bg-[#26c2a3] group-hover:text-white">
                <ChevronRight className="h-4.5 w-4.5" strokeWidth={2.8} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

function findGraphNodeById(root: GraphTreeNode, targetId: string): GraphTreeNode | null {
  if (root.id === targetId) return root;
  for (const ch of root.children) {
    const hit = findGraphNodeById(ch, targetId);
    if (hit) return hit;
  }
  return null;
}

export function ExplorerPage() {
  const { familyId = 'start' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const t = useT();
  const { lang, treeViewMode, setTreeViewMode, setLastFamilyId, setPromptContext } = useAppStore();

  const isFreeStartMode = familyId === 'start';
  const locationStateRef = useRef<ExplorerLocationState | null>(null);
  locationStateRef.current = location.state as ExplorerLocationState | null;

  const [allFamilies, setAllFamilies] = useState<OpeningFamilySummary[]>([]);
  const [family, setFamily] = useState<OpeningFamilyTree | null>(() =>
    isFreeStartMode ? null : getCachedFamilyTree(familyId),
  );
  const [loading, setLoading] = useState(() =>
    isFreeStartMode ? false : !getCachedFamilyTree(familyId),
  );
  const [loadFailed, setLoadFailed] = useState(false);
  const [graphExpanded, setGraphExpanded] = useState(false);
  const [pipHidden, setPipHidden] = useState(false);
  const [transposedFrom, setTransposedFrom] = useState<{ id: string; name: string } | null>(null);

  // Free start-from-move-1 state
  const [freeMoves, setFreeMoves] = useState<string[]>(() => {
    const st = location.state as ExplorerLocationState | null;
    return st?.freeMoves ?? [];
  });

  // Dimmed forward PGN trail when user steps back (so `> Forward` is 100% transparent!)
  const [futureTrail, setFutureTrail] = useState<FuturePgnStep[]>([]);

  // Active variation & node inside family tree
  const [selectedVarId, setSelectedVarId] = useState<string | null>(null);
  const [activeVarId, setActiveVarId] = useState<string | null>(null);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);

  // Mutable working trees per variation (persists user off-book branches)
  const [workingTrees, setWorkingTrees] = useState<Record<string, MoveTreeNode[]>>({});
  const workingTreesRef = useRef(workingTrees);
  workingTreesRef.current = workingTrees;

  // Board display & hover states
  const [previewFen, setPreviewFen] = useState<string | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const [hoverArrow, setHoverArrow] = useState<{ from: string; to: string; color: string } | null>(null);
  const [highlightedMoveIdx, setHighlightedMoveIdx] = useState<number | null>(null);
  const [orientation, setOrientation] = useState<Side>('white');

  // Engine & Coach state
  const [currentEval, setCurrentEval] = useState<EngineEval | null>(null);
  const [thinking, setThinking] = useState(false);
  const [offBookEvaluating, setOffBookEvaluating] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedback | null>(null);
  const [showBestArrow, setShowBestArrow] = useState(false);
  const [puzzleSaved, setPuzzleSaved] = useState(false);
  const evalReqRef = useRef(0);
  const evalCacheMem = useRef<Map<string, EngineEval>>(new Map());
  const skipAutoEvalFenRef = useRef<string | null>(null);
  const pgnStripRef = useRef<HTMLDivElement | null>(null);

  // Effective view mode ('cards' only exists when a family tree is loaded)
  const effectiveViewMode = isFreeStartMode && treeViewMode === 'cards' ? 'moves' : treeViewMode;

  // Sync freeMoves on navigation to /explore/start
  useEffect(() => {
    if (!isFreeStartMode) return;
    const st = location.state as ExplorerLocationState | null;
    setFreeMoves(st?.freeMoves ?? []);
    setFutureTrail([]);
    setFeedback(null);
    setShowBestArrow(false);
    setOffBookEvaluating(false);
    setTransposedFrom(null);
    setOrientation(st?.preserveOrientation ?? 'white');
  }, [isFreeStartMode, location.key, location.state]);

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
    setHoverArrow(null);
    setHighlightedMoveIdx(null);
  }, [activeNodeId, activeVarId, freeMoves.length, effectiveViewMode]);

  // Load opening index
  useEffect(() => {
    void loadOpeningsIndex().then((idx) => setAllFamilies(idx.families));
  }, []);

  // Load family tree when familyId changes (uses synchronous cache fast-path to prevent any flash!)
  useEffect(() => {
    if (isFreeStartMode) {
      setFamily(null);
      setLoading(false);
      setLoadFailed(false);
      setSelectedVarId(null);
      setActiveNodeId(null);
      setPreviewFen(null);
      return;
    }

    const applyLoadedFamily = (data: OpeningFamilyTree) => {
      setFamily(data);
      setLoadFailed(false);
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
      const matchedVar = requestedVar
        ? (data.variations.find((v) => v.id === requestedVar)?.id ?? null)
        : null;
      const firstVar = matchedVar ?? data.variations[0]?.id ?? null;
      setActiveVarId(firstVar);
      setSelectedVarId(matchedVar);
      setLoading(false);
    };

    setLastFamilyId(familyId);
    setSelectedVarId(null);
    setActiveNodeId(null);
    setFutureTrail([]);
    setPreviewFen(null);
    setFeedback(null);
    setShowBestArrow(false);
    setOffBookEvaluating(false);
    setLoadFailed(false);
    setTransposedFrom(locationStateRef.current?.transposedFrom ?? null);

    // Synchronous cache fast-path: zero loading frame!
    const cached = getCachedFamilyTree(familyId);
    if (cached) {
      applyLoadedFamily(cached);
      return () => {
        stockfish.stop();
      };
    }

    let alive = true;
    setLoading(true);

    loadFamilyTree(familyId)
      .then((data) => {
        if (!alive) return;
        applyLoadedFamily(data);
      })
      .catch(() => {
        if (alive) {
          setFamily(null);
          setLoadFailed(true);
          setLoading(false);
        }
      });

    return () => {
      alive = false;
      stockfish.stop();
    };
  }, [familyId, isFreeStartMode, searchParams, setLastFamilyId]);

  const isFamilyLoading = !isFreeStartMode && (loading || !family || family.id !== familyId);
  const loadedFamily = !isFreeStartMode && family && family.id === familyId ? family : null;
  const pendingFamilySummary = useMemo(
    () => (isFreeStartMode ? null : (allFamilies.find((f) => f.id === familyId) ?? null)),
    [allFamilies, familyId, isFreeStartMode],
  );
  const pendingMoves = (location.state as ExplorerLocationState | null)?.pendingMoves;
  const pendingFen = (location.state as ExplorerLocationState | null)?.pendingFen;
  const pendingReplay = useMemo(
    () => (pendingMoves && pendingMoves.length > 0 ? replayMovesFromStart(pendingMoves) : null),
    [pendingMoves],
  );

  const activeVariation: OpeningVariation | null = useMemo(() => {
    if (!loadedFamily) return null;
    const id = selectedVarId ?? activeVarId ?? loadedFamily.variations[0]?.id;
    return loadedFamily.variations.find((v) => v.id === id) ?? loadedFamily.variations[0] ?? null;
  }, [activeVarId, loadedFamily, selectedVarId]);

  const activeTreeRoots: MoveTreeNode[] = useMemo(() => {
    if (!activeVariation) return [];
    return workingTrees[activeVariation.id] ?? activeVariation.tree;
  }, [activeVariation, workingTrees]);

  const activeNodePath: MoveTreeNode[] = useMemo(() => {
    if (!activeNodeId) return [];
    return findNodePathById(activeTreeRoots, activeNodeId) ?? [];
  }, [activeNodeId, activeTreeRoots]);

  const freeReplay = useMemo(() => replayMovesFromStart(freeMoves), [freeMoves]);

  // Detect if free-start position matches an opening family (or umbrella prefix)
  const freePrefixSummary = useMemo(() => {
    if (!isFreeStartMode || !freeMoves.length || !allFamilies.length) return null;
    return getRootPrefixSummary(allFamilies, freeMoves);
  }, [allFamilies, freeMoves, isFreeStartMode]);

  const freeTrieNode = useMemo(() => {
    if (!isFreeStartMode || !freeMoves.length || !allFamilies.length) return null;
    const { trie } = getRootOpeningData(allFamilies);
    return findRootTrieNodeByMoves(trie, freeMoves);
  }, [allFamilies, freeMoves, isFreeStartMode]);

  const recognizedFreeFamily: OpeningFamilySummary | null = useMemo(() => {
    if (!isFreeStartMode || !freeMoves.length || !allFamilies.length) return null;
    const exact = findOpeningFamilyByMoves(allFamilies, freeMoves, true);
    if (exact) return exact;
    if (freeTrieNode?.familyId) {
      return allFamilies.find((f) => f.id === freeTrieNode.familyId) ?? null;
    }
    return null;
  }, [allFamilies, freeMoves, freeTrieNode?.familyId, isFreeStartMode]);

  const currentNode = activeNodePath.length ? activeNodePath[activeNodePath.length - 1] : null;
  const currentFen = isFreeStartMode
    ? freeReplay.fen
    : loadedFamily
      ? (currentNode?.fen ?? loadedFamily.rootFen)
      : (pendingReplay?.fen ?? pendingFen ?? pendingFamilySummary?.rootFen ?? family?.rootFen ?? INITIAL_FEN);

  const sideToMove: Side = useMemo(
    () => (currentFen.split(' ')[1] === 'b' ? 'black' : 'white'),
    [currentFen],
  );

  // Determine cleanly whether current position is off-book!
  const isOffBook = useMemo(() => {
    if (isFreeStartMode) {
      return freeMoves.length > 0 && !freeTrieNode;
    }
    return Boolean(currentNode?.isTemp);
  }, [currentNode?.isTemp, freeMoves.length, freeTrieNode, isFreeStartMode]);

  const fullLineSteps = useMemo(() => {
    if (isFreeStartMode) {
      const { trie } = getRootOpeningData(allFamilies);
      return freeReplay.steps.map((s, idx) => {
        const prefix = freeMoves.slice(0, idx + 1);
        const onBook = Boolean(findRootTrieNodeByMoves(trie, prefix));
        return {
          id: `free-${s.ply}`,
          san: s.san,
          uci: s.uci,
          fen: s.fen,
          ply: s.ply,
          rating: (onBook ? 'book' : idx === freeReplay.steps.length - 1 ? feedback?.rating : undefined) as
            | MoveRating
            | undefined,
          isTemp: !onBook,
        };
      });
    }
    if (!loadedFamily) {
      if (pendingReplay?.steps.length) {
        return pendingReplay.steps.map((s) => ({
          id: `pending-${s.ply}`,
          san: s.san,
          uci: s.uci,
          fen: s.fen,
          ply: s.ply,
          rating: 'book' as MoveRating,
          isTemp: false,
        }));
      }
      return [];
    }
    const base = loadedFamily.rootMoves.map((m) => ({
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
  }, [
    activeNodePath,
    allFamilies,
    feedback?.rating,
    freeMoves,
    freeReplay.steps,
    isFreeStartMode,
    loadedFamily,
    pendingReplay,
  ]);

  // Auto-scroll horizontal PGN strip to keep active move in view
  useEffect(() => {
    const el = pgnStripRef.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
  }, [fullLineSteps.length]);

  const lastStep = fullLineSteps.length ? fullLineSteps[fullLineSteps.length - 1] : null;
  const lastMove = useMemo(() => {
    if (!lastStep?.uci || lastStep.uci.length < 4) return null;
    return { from: lastStep.uci.slice(0, 2), to: lastStep.uci.slice(2, 4) };
  }, [lastStep]);

  // Show MoveRatingBadge on the board ONLY for engine-evaluated off-book moves (never spam book badge!)
  const moveRatingBadge = useMemo(() => {
    if (!lastMove || !isOffBook) return null;
    const rating = isFreeStartMode ? feedback?.rating : currentNode?.rating ?? feedback?.rating;
    if (!rating || rating === 'book') return null;
    return { square: lastMove.to, rating };
  }, [currentNode?.rating, feedback?.rating, isFreeStartMode, isOffBook, lastMove]);

  // Guardrail #2: Show `Лучше было:` ONLY when bestUci differs from the played move!
  const canShowBetterAlternative = Boolean(
    isOffBook &&
      feedback &&
      feedback.bestSan &&
      feedback.bestUci &&
      feedback.bestUci.length >= 4 &&
      feedback.bestUci !== lastStep?.uci &&
      (feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder'),
  );

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (showBestArrow && canShowBetterAlternative && feedback?.bestUci) {
      return [
        {
          from: feedback.bestUci.slice(0, 2),
          to: feedback.bestUci.slice(2, 4),
          color: GREEN_BEST_ARROW,
        },
      ];
    }
    return [];
  }, [canShowBetterAlternative, feedback?.bestUci, showBestArrow]);

  // === UNIFIED MERGED VISUAL GRAPH DATA ===
  const { graphRoot, graphActiveId, graphActivePathIds } = useMemo(() => {
    const pathSet = new Set<string>(['graph-start']);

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
          label:
            n.familyId && n.familyName
              ? localizeOpeningName(n.familyId, n.familyName, lang)
              : undefined,
          lineCount: n.lineCount,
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

    if (!loadedFamily) {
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
      family: loadedFamily,
      workingTrees,
      activeVarId: selectedVarId ?? activeVarId,
      activeNodePath,
      restrictToVarId: null,
      lang,
      startLabel: t.explorer.startPosition,
    });
  }, [
    activeNodePath,
    activeVarId,
    allFamilies,
    feedback?.rating,
    freeMoves,
    freeReplay.steps,
    isFreeStartMode,
    lang,
    loadedFamily,
    selectedVarId,
    t.explorer.startPosition,
    workingTrees,
  ]);

  // === BUILD CANDIDATE MOVES & USER BRANCHES FOR DEFAULT "ХОДЫ" VIEW ===
  const { bookCandidates, userBranches } = useMemo(() => {
    const activeGraphNode = findGraphNodeById(graphRoot, graphActiveId);
    if (!activeGraphNode) {
      return { bookCandidates: [] as CandidateMoveItem[], userBranches: [] as UserBranchItem[] };
    }

    const books: CandidateMoveItem[] = [];
    const users: UserBranchItem[] = [];

    for (const ch of activeGraphNode.children) {
      if (!ch.uci) continue;

      if (ch.isTemp) {
        const meta = ch.meta as
          | { kind: 'branch'; variationId: string; node: MoveTreeNode }
          | { kind: 'free-step'; ucis: string[] }
          | undefined;
        users.push({
          id: ch.id,
          variationId: meta && meta.kind === 'branch' ? meta.variationId : null,
          uci: ch.uci,
          san: ch.san,
          ply: ch.ply,
          fen: ch.fen,
          rating: ch.rating,
          evalCp: meta && meta.kind === 'branch' ? meta.node.evalCp : null,
          meta: ch.meta,
        });
        continue;
      }

      if (isFreeStartMode) {
        const meta = ch.meta as { kind: 'trie'; ucis: string[]; familyId?: string } | undefined;
        const prefixUcis = meta?.ucis ?? [...freeMoves, ch.uci];
        const summary = getRootPrefixSummary(allFamilies, prefixUcis);

        let label: string;
        if (summary.exactFamily && summary.familyCount <= 2) {
          label = localizeOpeningName(summary.exactFamily.id, summary.exactFamily.name, lang);
        } else if (summary.topFamilies.length > 0) {
          const names = summary.topFamilies.map((f) => localizeOpeningName(f.id, f.name, lang));
          label =
            summary.familyCount > names.length
              ? `${names.slice(0, 2).join(', ')}…`
              : names.join(', ');
        } else if (ch.label) {
          label = ch.label;
        } else {
          label = ch.isMainLine
            ? lang === 'ru'
              ? 'Основная линия'
              : lang === 'uk'
                ? 'Основна лінія'
                : 'Main line'
            : lang === 'ru'
              ? 'Альтернатива'
              : lang === 'uk'
                ? 'Альтернатива'
                : 'Alternative';
        }

        books.push({
          id: ch.id,
          uci: ch.uci,
          san: ch.san,
          ply: ch.ply,
          fen: ch.fen,
          label,
          count: Math.max(1, summary.familyCount),
          unit: 'openings',
          isMainLine: Boolean(ch.isMainLine),
          meta: ch.meta,
        });
      } else {
        const label =
          ch.label ||
          (ch.isMainLine
            ? lang === 'ru'
              ? 'Основная линия'
              : lang === 'uk'
                ? 'Основна лінія'
                : 'Main line'
            : lang === 'ru'
              ? 'Альтернатива'
              : lang === 'uk'
                ? 'Альтернатива'
                : 'Alternative');

        books.push({
          id: ch.id,
          uci: ch.uci,
          san: ch.san,
          ply: ch.ply,
          fen: ch.fen,
          label,
          count: Math.max(1, ch.lineCount ?? 1),
          unit: 'lines',
          isMainLine: Boolean(ch.isMainLine),
          meta: ch.meta,
        });
      }
    }

    return { bookCandidates: books, userBranches: users };
  }, [allFamilies, freeMoves, graphActiveId, graphRoot, isFreeStartMode, lang]);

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

  // Silently prefetch immediate 1-move target families while exploring from Move 1 so transitions are 0ms instant!
  useEffect(() => {
    if (!isFreeStartMode || !allFamilies.length || !bookCandidates.length) return;
    let prefetched = 0;
    for (const c of bookCandidates) {
      if (prefetched >= 6) break;
      const meta = c.meta as { kind: 'trie'; ucis: string[] } | undefined;
      if (meta?.kind !== 'trie') continue;
      const target = findOpeningFamilyByMoves(allFamilies, meta.ucis);
      if (target) {
        prefetchFamilyTree(target.id);
        prefetched++;
      }
    }
  }, [allFamilies, bookCandidates, isFreeStartMode]);

  // Sync prompt context & trigger background eval on FEN change
  useEffect(() => {
    if (!isFreeStartMode && !loadedFamily) return;

    setPuzzleSaved(false);
    if (skipAutoEvalFenRef.current === currentFen) {
      skipAutoEvalFenRef.current = null;
      return;
    }
    void runPositionEvaluation(currentFen).then((ev) => {
      const bestSan = ev?.bestMoveUci ? (uciToSan(currentFen, ev.bestMoveUci) ?? undefined) : undefined;
      const openingName = loadedFamily
        ? (() => {
            const famDisplay = localizeOpeningName(loadedFamily.id, loadedFamily.name, lang);
            const varDisplay = activeVariation ? localizeVariationName(activeVariation.name, lang) : '';
            return varDisplay ? `${famDisplay}: ${varDisplay}` : famDisplay;
          })()
        : recognizedFreeFamily
          ? localizeOpeningName(recognizedFreeFamily.id, recognizedFreeFamily.name, lang)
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
    fullLineSteps,
    isFreeStartMode,
    lang,
    loadedFamily,
    recognizedFreeFamily,
    runPositionEvaluation,
    setPromptContext,
    t.explorer.startPosition,
  ]);

  const handleSelectTreeNode = useCallback(
    (variationId: string, node: MoveTreeNode, preserveFuture = false) => {
      setPreviewFen(null);
      setHoverArrow(null);
      setShowBestArrow(false);
      setActiveVarId(variationId);
      setActiveNodeId(node.id);
      if (!preserveFuture) setFutureTrail([]);
      playMoveSound(node.san.includes('x'));

      if (!family) return;

      if (!node.isTemp) {
        setFeedback(null);
        setOffBookEvaluating(false);
        return;
      }

      const roots = workingTreesRef.current[variationId] ?? [];
      const path = findNodePathById(roots, node.id) ?? [];
      const prevFen = path.length >= 2 ? path[path.length - 2].fen : family.rootFen;
      const rating = node.rating ?? 'good';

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
      setOffBookEvaluating(false);
    },
    [family, lang],
  );

  // Handle selecting any Graph / Candidate node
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
      setHoverArrow(null);
      setFutureTrail([]);

      if (meta.kind === 'start') {
        playMoveSound(false);
        navigate('/explore/start', { state: { freeMoves: [], preserveOrientation: orientation } });
        return;
      }

      if (meta.kind === 'root-move') {
        if (meta.isLastRoot) {
          setPreviewFen(null);
          setShowBestArrow(false);
          setActiveNodeId(null);
          setFeedback(null);
          setOffBookEvaluating(false);
          playMoveSound(false);
        } else {
          playMoveSound(false);
          navigate('/explore/start', {
            state: { freeMoves: meta.ucis, preserveOrientation: orientation },
          });
        }
        return;
      }

      if (meta.kind === 'trie') {
        playMoveSound(gNode.san.includes('x'));
        const matched = findOpeningFamilyByMoves(allFamilies, meta.ucis);
        if (matched) {
          navigate(`/explore/${matched.id}`, {
            state: {
              preserveOrientation: orientation,
              pendingFen: gNode.fen,
              pendingMoves: meta.ucis,
            },
          });
        } else {
          setFreeMoves(meta.ucis);
          setFeedback(null);
          setOffBookEvaluating(false);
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
        handleSelectTreeNode(meta.variationId, meta.node);
      }
    },
    [allFamilies, handleSelectTreeNode, navigate, orientation],
  );

  const handlePlayBookCandidate = useCallback(
    (item: CandidateMoveItem) => {
      handleSelectGraphNode({
        id: item.id,
        san: item.san,
        uci: item.uci,
        fen: item.fen,
        ply: item.ply,
        meta: item.meta,
        children: [],
      });
    },
    [handleSelectGraphNode],
  );

  const handlePlayUserBranch = useCallback(
    (item: UserBranchItem) => {
      handleSelectGraphNode({
        id: item.id,
        san: item.san,
        uci: item.uci,
        fen: item.fen,
        ply: item.ply,
        isTemp: true,
        rating: item.rating,
        meta: item.meta,
        children: [],
      });
    },
    [handleSelectGraphNode],
  );

  const handleDeleteUserBranch = useCallback(
    (item: UserBranchItem) => {
      if (!item.variationId) return;
      const meta = item.meta as { kind: 'branch'; variationId: string; node: MoveTreeNode } | undefined;
      const realNodeId = meta?.kind === 'branch' ? meta.node.id : item.id;
      setWorkingTrees((prev) => ({
        ...prev,
        [item.variationId!]: removeNodeById(prev[item.variationId!] ?? [], realNodeId),
      }));
      if (activeNodeId === realNodeId) {
        setActiveNodeId(null);
        setFeedback(null);
      }
    },
    [activeNodeId],
  );

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      const fenBefore = currentFen;
      const chess = new Chess(fenBefore);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      playMoveSound(Boolean(move.captured));
      setPreviewFen(null);
      setHoverArrow(null);
      setShowBestArrow(false);
      setFutureTrail([]);

      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      const fenAfter = chess.fen();
      const mover: Side = move.color === 'w' ? 'white' : 'black';

      // === FREE START MODE ===
      if (isFreeStartMode) {
        const nextMoves = [...freeMoves, uci];
        const matched = findOpeningFamilyByMoves(allFamilies, nextMoves);
        if (matched) {
          navigate(`/explore/${matched.id}`, {
            state: {
              preserveOrientation: orientation,
              pendingFen: fenAfter,
              pendingMoves: nextMoves,
            },
          });
          return true;
        }

        const { trie } = getRootOpeningData(allFamilies);
        const trieHit = findRootTrieNodeByMoves(trie, nextMoves);
        setFreeMoves(nextMoves);

        if (trieHit) {
          setFeedback(null);
          setOffBookEvaluating(false);
          return true;
        }

        // Off-book from start -> evaluate live with Stockfish!
        setFeedback(null);
        setOffBookEvaluating(true);
        skipAutoEvalFenRef.current = fenAfter;

        void (async () => {
          let beforeEv = evalCacheMem.current.get(fenBefore) ?? null;
          if (!beforeEv) {
            try {
              beforeEv = await stockfish.evaluate(fenBefore, { depth: 12 });
              if (beforeEv.depth > 0) evalCacheMem.current.set(fenBefore, beforeEv);
            } catch {
              setOffBookEvaluating(false);
              return;
            }
          }
          const afterEv = await runPositionEvaluation(fenAfter);
          if (!beforeEv || !afterEv || beforeEv.depth === 0 || afterEv.depth === 0) {
            setOffBookEvaluating(false);
            return;
          }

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
          setOffBookEvaluating(false);
          if (
            (rating === 'inaccuracy' || rating === 'mistake' || rating === 'blunder') &&
            fb.bestUci &&
            fb.bestUci !== uci
          ) {
            setShowBestArrow(true);
          }
        })();

        return true;
      }

      if (!loadedFamily) return false;

      // 1. Existing direct child in current variation
      const targetVarId = selectedVarId ?? activeVarId ?? loadedFamily.variations[0]?.id ?? null;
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

      // 2. Cross-variation book lookup inside same family
      const nextUciPath = [...activeNodePath.map((n) => n.uci), uci];
      for (const v of loadedFamily.variations) {
        const vRoots = workingTrees[v.id] ?? v.tree;
        const matchedNode = findNodeByUciPath(vRoots, nextUciPath);
        if (matchedNode) {
          setSelectedVarId(v.id);
          setActiveVarId(v.id);
          handleSelectTreeNode(v.id, matchedNode);
          return true;
        }
      }

      // 3. Cross-family book transition (preserving context with back pill!)
      const fullUcis = [
        ...loadedFamily.rootMoves.map((m) => m.uci),
        ...activeNodePath.map((n) => n.uci),
        uci,
      ];
      const crossMatch = resolveCrossFamilyMove(allFamilies, fullUcis, loadedFamily.id);
      if (crossMatch?.kind === 'family') {
        navigate(`/explore/${crossMatch.family.id}`, {
          state: {
            preserveOrientation: orientation,
            pendingFen: fenAfter,
            pendingMoves: fullUcis,
            transposedFrom: {
              id: loadedFamily.id,
              name: localizeOpeningName(loadedFamily.id, loadedFamily.name, lang),
            },
          },
        });
        return true;
      }
      if (crossMatch?.kind === 'trie') {
        navigate('/explore/start', {
          state: { freeMoves: crossMatch.ucis, preserveOrientation: orientation },
        });
        return true;
      }

      if (!targetVarId) return false;

      // 4. Off-book move -> attach temp branch & evaluate with Stockfish
      const nextPly = currentNode ? currentNode.ply + 1 : loadedFamily.rootMoves.length + 1;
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

      setFeedback(null);
      setOffBookEvaluating(true);
      skipAutoEvalFenRef.current = fenAfter;
      setWorkingTrees((prev) => ({
        ...prev,
        [targetVarId]: appendTempNode(prev[targetVarId] ?? [], activeNodeId, tempNode),
      }));
      setSelectedVarId(targetVarId);
      setActiveVarId(targetVarId);
      setActiveNodeId(tempId);

      void (async () => {
        let beforeEv = evalCacheMem.current.get(fenBefore) ?? null;
        if (!beforeEv) {
          try {
            beforeEv = await stockfish.evaluate(fenBefore, { depth: 12 });
            if (beforeEv.depth > 0) evalCacheMem.current.set(fenBefore, beforeEv);
          } catch {
            setOffBookEvaluating(false);
            return;
          }
        }

        const afterEv = await runPositionEvaluation(fenAfter);
        if (!beforeEv || !afterEv || beforeEv.depth === 0 || afterEv.depth === 0) {
          setOffBookEvaluating(false);
          return;
        }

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
        setOffBookEvaluating(false);
        if (
          (rating === 'inaccuracy' || rating === 'mistake' || rating === 'blunder') &&
          fb.bestUci &&
          fb.bestUci !== uci
        ) {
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
      freeMoves,
      handleSelectTreeNode,
      isFreeStartMode,
      lang,
      loadedFamily,
      navigate,
      orientation,
      runPositionEvaluation,
      selectedVarId,
      workingTrees,
    ],
  );

  const handlePlayEngineUci = useCallback(
    (uci: string) => {
      if (uci.length < 4) return;
      handleBoardMove(uci.slice(0, 2), uci.slice(2, 4), uci.length >= 5 ? uci[4] : undefined);
    },
    [handleBoardMove],
  );

  // Jump straight back to the LAST book node (even from multiple plies off-book!)
  const handleReturnToTheory = useCallback(() => {
    setPreviewFen(null);
    setHoverArrow(null);
    setShowBestArrow(false);
    setFeedback(null);
    setOffBookEvaluating(false);
    setFutureTrail([]);
    playMoveSound(false);

    if (isFreeStartMode) {
      const { trie } = getRootOpeningData(allFamilies);
      let lastBookLen = 0;
      for (let len = freeMoves.length; len >= 1; len--) {
        if (findRootTrieNodeByMoves(trie, freeMoves.slice(0, len))) {
          lastBookLen = len;
          break;
        }
      }
      setFreeMoves(freeMoves.slice(0, lastBookLen));
      return;
    }

    if (!family || !activeVariation) return;
    let lastBookNode: MoveTreeNode | null = null;
    for (let i = activeNodePath.length - 1; i >= 0; i--) {
      if (!activeNodePath[i].isTemp) {
        lastBookNode = activeNodePath[i];
        break;
      }
    }
    if (lastBookNode) {
      handleSelectTreeNode(activeVariation.id, lastBookNode);
    } else {
      setActiveNodeId(null);
    }
  }, [activeNodePath, activeVariation, allFamilies, family, freeMoves, handleSelectTreeNode, isFreeStartMode]);

  const handleStepBack = useCallback(() => {
    setPreviewFen(null);
    setHoverArrow(null);
    setShowBestArrow(false);

    if (isFreeStartMode) {
      if (freeMoves.length > 0) {
        const last = freeReplay.steps[freeReplay.steps.length - 1];
        if (last) {
          setFutureTrail((prev) => [
            {
              id: `future-free-${last.ply}-${last.uci}`,
              ply: last.ply,
              san: last.san,
              uci: last.uci,
              kind: 'free',
              freeUcis: [...freeMoves],
            },
            ...prev,
          ]);
        }
        playMoveSound(false);
        setFreeMoves((prev) => prev.slice(0, -1));
        setFeedback(null);
        setOffBookEvaluating(false);
      }
      return;
    }

    if (activeNodePath.length >= 2 && activeVariation) {
      const popped = activeNodePath[activeNodePath.length - 1];
      setFutureTrail((prev) => [
        {
          id: `future-${popped.id}`,
          ply: popped.ply,
          san: popped.san,
          uci: popped.uci,
          kind: 'family-node',
          variationId: activeVariation.id,
          nodeId: popped.id,
        },
        ...prev,
      ]);
      handleSelectTreeNode(activeVariation.id, activeNodePath[activeNodePath.length - 2], true);
    } else if (activeNodeId && activeVariation && currentNode) {
      setFutureTrail((prev) => [
        {
          id: `future-${currentNode.id}`,
          ply: currentNode.ply,
          san: currentNode.san,
          uci: currentNode.uci,
          kind: 'family-node',
          variationId: activeVariation.id,
          nodeId: currentNode.id,
        },
        ...prev,
      ]);
      setActiveNodeId(null);
      setFeedback(null);
      setOffBookEvaluating(false);
      playMoveSound(false);
    } else if (family && family.rootMoves.length > 0) {
      playMoveSound(false);
      const prevRootUcis = family.rootMoves.slice(0, -1).map((m) => m.uci);
      navigate('/explore/start', {
        state: { freeMoves: prevRootUcis, preserveOrientation: orientation },
      });
    }
  }, [
    activeNodeId,
    activeNodePath,
    activeVariation,
    currentNode,
    family,
    freeMoves,
    freeReplay.steps,
    handleSelectTreeNode,
    isFreeStartMode,
    navigate,
    orientation,
  ]);

  const handleStepForward = useCallback(() => {
    setPreviewFen(null);
    setHoverArrow(null);
    setShowBestArrow(false);

    // 1. Follow dimmed future trail first if the user stepped back!
    if (futureTrail.length > 0) {
      const [nextStep, ...rest] = futureTrail;
      setFutureTrail(rest);
      if (nextStep.kind === 'free' && nextStep.freeUcis) {
        playMoveSound(nextStep.san.includes('x'));
        setFreeMoves(nextStep.freeUcis);
        return;
      }
      if (nextStep.kind === 'family-node' && nextStep.variationId && nextStep.nodeId) {
        const roots = workingTreesRef.current[nextStep.variationId] ?? [];
        const path = findNodePathById(roots, nextStep.nodeId);
        const target = path?.[path.length - 1];
        if (target) {
          handleSelectTreeNode(nextStep.variationId, target, true);
          return;
        }
      }
    }

    // 2. Otherwise follow top book candidate (main line)
    if (bookCandidates.length > 0) {
      handlePlayBookCandidate(bookCandidates[0]);
      return;
    }

    // 3. Fallback to first child in current tree
    if (!isFreeStartMode && activeVariation && currentNode?.children.length) {
      handleSelectTreeNode(activeVariation.id, currentNode.children[0]);
    }
  }, [
    activeVariation,
    bookCandidates,
    currentNode,
    futureTrail,
    handlePlayBookCandidate,
    handleSelectTreeNode,
    isFreeStartMode,
  ]);

  const handleReset = useCallback(() => {
    setPreviewFen(null);
    setHoverArrow(null);
    setShowBestArrow(false);
    setFeedback(null);
    setOffBookEvaluating(false);
    setFutureTrail([]);
    playMoveSound(false);

    if (isFreeStartMode) {
      setFreeMoves([]);
      return;
    }

    if (activeNodeId) {
      setActiveNodeId(null);
    } else {
      navigate('/explore/start', { state: { freeMoves: [], preserveOrientation: orientation } });
    }
  }, [activeNodeId, isFreeStartMode, navigate, orientation]);

  // Play previous-ply Stockfish best move ("Лучше было: <san>")
  const handleShowBestOnBoard = useCallback(() => {
    if (!canShowBetterAlternative || !feedback?.bestUci) return;

    setFutureTrail([]);
    setHoverArrow(null);
    setShowBestArrow(false);

    if (isFreeStartMode) {
      const prevMoves = freeMoves.slice(0, -1);
      const bestUci = feedback.bestUci;
      const nextMoves = [...prevMoves, bestUci];
      const matched = findOpeningFamilyByMoves(allFamilies, nextMoves);
      playMoveSound(false);
      if (matched) {
        navigate(`/explore/${matched.id}`, {
          state: {
            preserveOrientation: orientation,
            pendingMoves: nextMoves,
          },
        });
      } else {
        setFreeMoves(nextMoves);
        setFeedback(null);
        setOffBookEvaluating(false);
      }
      return;
    }

    if (!family || !activeVariation) return;
    const prevNode = activeNodePath.length >= 2 ? activeNodePath[activeNodePath.length - 2] : null;
    const prevFen = prevNode?.fen ?? family.rootFen;
    const from = feedback.bestUci.slice(0, 2);
    const to = feedback.bestUci.slice(2, 4);
    const promo = feedback.bestUci.length >= 5 ? feedback.bestUci[4] : undefined;

    const chess = new Chess(prevFen);
    const m = chess.move({ from, to, promotion: promo || 'q' });
    if (!m) return;

    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
    const existing = findChildByUci(workingTreesRef.current[activeVariation.id] ?? [], prevNode?.id ?? null, uci);
    if (existing) {
      handleSelectTreeNode(activeVariation.id, existing);
      return;
    }

    const bestUciPath = [...activeNodePath.slice(0, -1).map((n) => n.uci), uci];
    for (const v of family.variations) {
      const hit = findNodeByUciPath(workingTreesRef.current[v.id] ?? v.tree, bestUciPath);
      if (hit) {
        setSelectedVarId(v.id);
        setActiveVarId(v.id);
        handleSelectTreeNode(v.id, hit);
        return;
      }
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
    playMoveSound(Boolean(m.captured));
  }, [
    activeNodePath,
    activeVariation,
    allFamilies,
    canShowBetterAlternative,
    family,
    feedback?.bestUci,
    freeMoves,
    handleSelectTreeNode,
    isFreeStartMode,
    lang,
    navigate,
    orientation,
  ]);

  const handleSavePuzzle = async () => {
    if (fullLineSteps.length === 0) return;

    const prevNode = activeNodePath.length >= 2 ? activeNodePath[activeNodePath.length - 2] : null;
    const isError =
      isOffBook &&
      feedback &&
      (feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder');

    const puzzleFen = isFreeStartMode
      ? isError
        ? replayMovesFromStart(freeMoves.slice(0, -1)).fen
        : currentFen
      : isError
        ? (prevNode?.fen ?? family?.rootFen ?? INITIAL_FEN)
        : currentFen;

    const solutionUci =
      (isError ? feedback?.bestUci : currentEval?.bestMoveUci) ||
      bookCandidates[0]?.uci ||
      activeTreeRoots[0]?.uci ||
      '';
    const solutionSan = solutionUci ? (uciToSan(puzzleFen, solutionUci) ?? solutionUci) : '';
    if (!solutionUci || !solutionSan) return;

    const targetFam = family ?? recognizedFreeFamily;
    const famId = targetFam?.id ?? 'custom-position';
    const famName = targetFam?.name ?? t.explorer.startPosition;
    const familyDisplay = targetFam
      ? localizeOpeningName(targetFam.id, targetFam.name, lang)
      : t.explorer.startPosition;
    const varDisplay = activeVariation && selectedVarId ? localizeVariationName(activeVariation.name, lang) : '';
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

  // Selecting a variation card jumps to its trigger AND switches smoothly to "Ходы"!
  const handleSelectVariationCard = useCallback(
    (v: OpeningVariation) => {
      scheduleCardPreview(null);
      setSelectedVarId(v.id);
      setActiveVarId(v.id);
      setFutureTrail([]);
      const firstNode = (workingTreesRef.current[v.id] ?? v.tree)[0];
      if (firstNode) {
        handleSelectTreeNode(v.id, firstNode);
      } else {
        setActiveNodeId(null);
      }
      setTreeViewMode('moves');
    },
    [handleSelectTreeNode, scheduleCardPreview, setTreeViewMode],
  );

  // Guarded Keyboard Shortcuts (disabled when focus is inside inputs/dropdowns!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[role="combobox"]') ||
          target.closest('[role="listbox"]'))
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (graphExpanded) {
          setGraphExpanded(false);
        } else if (highlightedMoveIdx !== null) {
          setHighlightedMoveIdx(null);
          setHoverArrow(null);
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepBack();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepForward();
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setOrientation((prev) => (prev === 'white' ? 'black' : 'white'));
        return;
      }

      if (!graphExpanded && effectiveViewMode === 'moves' && bookCandidates.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setHighlightedMoveIdx((prev) => {
            const next = prev === null ? 0 : (prev + 1) % bookCandidates.length;
            const c = bookCandidates[next];
            if (c?.uci.length >= 4) {
              setHoverArrow({
                from: c.uci.slice(0, 2),
                to: c.uci.slice(2, 4),
                color: BLUE_HOVER_ARROW,
              });
            }
            return next;
          });
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setHighlightedMoveIdx((prev) => {
            const next =
              prev === null
                ? bookCandidates.length - 1
                : (prev - 1 + bookCandidates.length) % bookCandidates.length;
            const c = bookCandidates[next];
            if (c?.uci.length >= 4) {
              setHoverArrow({
                from: c.uci.slice(0, 2),
                to: c.uci.slice(2, 4),
                color: BLUE_HOVER_ARROW,
              });
            }
            return next;
          });
          return;
        }
        if (e.key === 'Enter' && highlightedMoveIdx !== null) {
          const picked = bookCandidates[highlightedMoveIdx];
          if (picked) {
            e.preventDefault();
            handlePlayBookCandidate(picked);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bookCandidates,
    effectiveViewMode,
    graphExpanded,
    handlePlayBookCandidate,
    handleStepBack,
    handleStepForward,
    highlightedMoveIdx,
  ]);

  const selectOptions = useMemo(
    () => [
      {
        value: 'start',
        label: lang === 'ru' ? 'Свободная доска (с 1-го хода)' : lang === 'uk' ? 'Вільна дошка (з 1-го ходу)' : 'Free Board (from Move 1)',
        badge: '1. ?',
        searchText: 'start initial move 1 старт с первого хода свободная доска з першого ходу',
      },
      ...allFamilies.map((f) => ({
        value: f.id,
        label: localizeOpeningName(f.id, f.name, lang),
        badge: f.rootPgn,
        searchText: `${getAllOpeningNameAliases(f.id, f.name)} ${f.ecoRange}`,
      })),
    ],
    [allFamilies, lang],
  );

  // Determine course link target (works in BOTH family mode AND recognized free-start positions!)
  const courseTargetFamilyId =
    loadedFamily?.id ?? pendingFamilySummary?.id ?? recognizedFreeFamily?.id ?? null;
  const openCourse = useCallback(() => {
    if (!courseTargetFamilyId) return;
    setGraphExpanded(false);
    const varQuery =
      family && selectedVarId ? `&variation=${encodeURIComponent(selectedVarId)}` : '';
    navigate(`/opening/${encodeURIComponent(courseTargetFamilyId)}?side=${orientation}${varQuery}`);
  }, [courseTargetFamilyId, family, navigate, orientation, selectedVarId]);

  // Engine continuation info for current board (distinct from previous-ply "Лучше было")
  const engineContinuation: EngineContinuationInfo | null = useMemo(() => {
    if (!currentEval?.bestMoveUci && !thinking) return null;
    const uci = currentEval?.bestMoveUci ?? '';
    const san = uci ? (uciToSan(currentFen, uci) ?? uci) : '';
    return {
      uci,
      san,
      evalText: currentEval ? formatEvalLabel(currentEval.cp, currentEval.mate) : undefined,
      thinking: thinking && !uci,
    };
  }, [currentEval, currentFen, thinking]);

  if (!isFreeStartMode && loadFailed && !loading) {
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

  const evalBadgeText = currentEval ? formatEvalLabel(currentEval.cp, currentEval.mate) : '0.0';
  const canStepBack = isFreeStartMode
    ? freeMoves.length > 0
    : Boolean(activeNodeId || (family && family.rootMoves.length > 0));
  const canStepForward =
    futureTrail.length > 0 ||
    bookCandidates.length > 0 ||
    (!isFreeStartMode && Boolean(currentNode?.children.length));
  const canBookmark = fullLineSteps.length > 0;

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
    ...(canShowBetterAlternative && feedback?.bestUci && feedback.bestSan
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
  const displayedBoardArrows: BoardArrow[] = hoverArrow
    ? [hoverArrow]
    : hoverMoveRef
      ? [{ from: hoverMoveRef.from, to: hoverMoveRef.to, color: getMovePreviewArrowColor(hoverMoveRef) }]
      : previewFen
        ? []
        : boardArrows;

  // Non-redundant contextual sub-tag under PGN strip (ONLY when it adds info beyond Row 1 dropdown)
  const activeVariationLabel =
    !isFreeStartMode && selectedVarId && activeVariation
      ? `${localizeVariationName(activeVariation.name, lang)}${activeVariation.eco ? ` · ${activeVariation.eco}` : ''}`
      : null;

  const freeRecognizedTag =
    isFreeStartMode && recognizedFreeFamily
      ? localizeOpeningName(recognizedFreeFamily.id, recognizedFreeFamily.name, lang)
      : null;

  // Coach mood for Off-Book card
  const offBookMood: CoachMood = offBookEvaluating
    ? 'thinking'
    : !feedback
      ? 'neutral'
      : feedback.rating === 'brilliant' || feedback.rating === 'great' || feedback.rating === 'best'
        ? 'happy'
        : feedback.rating === 'inaccuracy' || feedback.rating === 'mistake' || feedback.rating === 'blunder'
          ? 'thinking'
          : 'neutral';

  const handleGraphHoverNode = (node: GraphTreeNode | null) => {
    if (!node?.uci || node.uci.length < 4) {
      setHoverArrow(null);
      return;
    }
    setHoverArrow({
      from: node.uci.slice(0, 2),
      to: node.uci.slice(2, 4),
      color: node.isTemp ? 'rgba(255, 164, 89, 0.9)' : BLUE_HOVER_ARROW,
    });
  };

  // === FULLSCREEN 2D GRAPH MODE ===
  if (graphExpanded) {
    return (
      <div className="fixed inset-0 z-50 bg-[#161921]">
        <OpeningGraphTree
          root={graphRoot}
          activeNodeId={graphActiveId}
          activePathIds={graphActivePathIds}
          perspective={orientation}
          onSelectNode={handleSelectGraphNode}
          onHoverNode={handleGraphHoverNode}
          expanded
          onToggleExpand={() => setGraphExpanded(false)}
          className="rounded-none"
        />

        {/* Floating Top-Left Control Bar */}
        <div className="pointer-events-auto absolute top-3 left-3 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-[#202530]/95 p-2 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-xs">
          <CustomSelect
            value={isFreeStartMode ? 'start' : familyId}
            onChange={(val) => {
              if (val === 'start') {
                navigate('/explore/start', { state: { freeMoves: [], preserveOrientation: orientation } });
              } else {
                navigate(`/explore/${val}`);
              }
            }}
            ariaLabel="Opening"
            searchPlaceholder={t.library.searchPlaceholder}
            hideTriggerBadge
            className="w-[210px] sm:w-[260px]"
            options={selectOptions}
          />

          {courseTargetFamilyId && (
            <button
              type="button"
              onClick={openCourse}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#81b64c]/35 bg-[#81b64c]/15 px-3 py-2 text-xs font-extrabold text-[#a6dc6e] transition hover:bg-[#81b64c]/25"
            >
              <BookOpen className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span className="hidden sm:inline">
                {lang === 'ru' ? 'Курс' : lang === 'uk' ? 'Курс' : 'Study'}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setGraphExpanded(false)}
            className="btn-tactile btn-slate flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black"
            title={`${t.explorer.collapseGraph} (Esc)`}
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t.explorer.collapseGraph}</span>
          </button>
        </div>

        {/* Floating Bottom-Left Interactive Picture-in-Picture Board */}
        <div className="pointer-events-auto absolute bottom-4 left-3 z-30">
          {pipHidden ? (
            <button
              type="button"
              onClick={() => setPipHidden(false)}
              className="btn-tactile btn-slate flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-black shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
            >
              <Eye className="h-4 w-4 text-[#cbd5e1]" />
              <span className="font-mono">{evalBadgeText}</span>
            </button>
          ) : (
            <div className="flex w-[244px] flex-col gap-2 rounded-2xl border border-white/8 bg-[#202530]/95 p-2.5 shadow-[0_16px_42px_rgba(0,0,0,0.65)] backdrop-blur-xs">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="truncate font-mono text-[11.5px] font-extrabold text-[#dce4f0]">
                  {fullLineSteps.length ? stepsToPgn(fullLineSteps) : t.explorer.startPosition}
                </span>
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
                  disabled={!canStepForward}
                  title={t.explorer.next}
                  className="btn-tactile btn-slate flex h-8 items-center justify-center rounded-lg disabled:opacity-40"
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
      {/* LEFT: EvalBar + Interactive Board */}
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

      {/* RIGHT: Rebuilt Opening Explorer Inspector */}
      <section className="flex min-w-0 flex-1 flex-col rounded-2xl bg-[#242934] shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[540px]">
        {/* === UNIFIED HEADER (Zero Duplicate "Start", Zero Redundant Labels) === */}
        <div className="flex shrink-0 flex-col gap-2.5 rounded-t-2xl border-b border-white/8 bg-[#20252f] px-3.5 py-3">
          {/* Row 1: Opening Switcher + Calm Secondary Course Pill + Inline Eval */}
          <div className="flex items-center gap-2">
            <CustomSelect
              value={isFreeStartMode ? 'start' : familyId}
              onChange={(val) => {
                if (val === 'start') {
                  navigate('/explore/start', {
                    state: { freeMoves: [], preserveOrientation: orientation },
                  });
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

            {courseTargetFamilyId && (
              <button
                type="button"
                onClick={openCourse}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#81b64c]/30 bg-[#81b64c]/15 px-2.5 py-2 text-xs font-extrabold text-[#9fd36b] transition hover:bg-[#81b64c]/25"
                title={lang === 'ru' ? 'Открыть курс дебюта' : lang === 'uk' ? 'Відкрити курс дебюту' : 'Open opening course'}
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={2.4} />
                <span className="hidden sm:inline">
                  {lang === 'ru' ? 'Курс' : lang === 'uk' ? 'Курс' : 'Course'}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-80" />
              </button>
            )}

            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#181c24] px-2.5 py-2 font-mono text-xs font-black text-[#dce4f0]"
              title="Stockfish"
            >
              {thinking && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#26c2a3]" />}
              <span>{evalBadgeText}</span>
            </span>
          </div>

          {/* Row 2: Explorer Teal View Tabs (Ходы | Варианты | Граф) + Fullscreen Toggle */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#181c24] p-1">
              {(
                [
                  {
                    id: 'moves' as const,
                    label: lang === 'ru' ? 'Ходы' : lang === 'uk' ? 'Ходи' : 'Moves',
                    icon: List,
                    show: true,
                  },
                  {
                    id: 'cards' as const,
                    label: lang === 'ru' ? 'Варианты' : lang === 'uk' ? 'Варіанти' : 'Lines',
                    icon: LayoutGrid,
                    show: !isFreeStartMode && Boolean(family),
                  },
                  {
                    id: 'graph' as const,
                    label: t.explorer.graphMode,
                    icon: Network,
                    show: true,
                  },
                ]
              )
                .filter((m) => m.show)
                .map((m) => {
                  const Icon = m.icon;
                  const active = effectiveViewMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTreeViewMode(m.id)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-extrabold transition ${
                        active
                          ? 'border-[#26c2a3]/45 bg-[#26c2a3]/18 text-[#5ce1c6]'
                          : 'border-transparent text-[#8e9bb0] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
            </div>

            <button
              type="button"
              onClick={() => setGraphExpanded(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#181c24] text-[#98a4b8] transition hover:bg-[#2c3342] hover:text-white"
              title={t.explorer.expandGraph}
              aria-label={t.explorer.expandGraph}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Row 3: Interactive Single-Line PGN Move Strip (Guardrail #1: calm hint at ply 0; dimmed future plies!) */}
          <div className="flex flex-col gap-1.5">
            <div
              ref={pgnStripRef}
              className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-[#181c24] px-2 py-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  setFutureTrail([]);
                  setFeedback(null);
                  setOffBookEvaluating(false);
                  if (isFreeStartMode) {
                    setFreeMoves([]);
                  } else {
                    navigate('/explore/start', {
                      state: { freeMoves: [], preserveOrientation: orientation },
                    });
                  }
                }}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${
                  fullLineSteps.length === 0
                    ? 'bg-[#26c2a3]/20 text-[#5ce1c6]'
                    : 'text-[#8a96ab] hover:bg-[#2a3140] hover:text-white'
                }`}
                title={t.explorer.startPosition}
                aria-label={t.explorer.startPosition}
              >
                <Home className="h-3.5 w-3.5" />
              </button>

              {fullLineSteps.length === 0 && futureTrail.length === 0 ? (
                <span className="truncate px-1.5 text-[12px] font-semibold text-[#8a96ab]">
                  {lang === 'ru'
                    ? 'Начальная позиция — сделай ход на доске или выбери ниже'
                    : lang === 'uk'
                      ? 'Початкова позиція — зроби хід на дошці або обери нижче'
                      : 'Starting position — move on the board or pick below'}
                </span>
              ) : (
                <>
                  {fullLineSteps.map((step, idx) => {
                    const isRootMove = step.id.startsWith('root-');
                    const isFreeStep = step.id.startsWith('free-');
                    const isActive = idx === fullLineSteps.length - 1;
                    const moveNum = Math.ceil(step.ply / 2);
                    const showNum = step.ply % 2 === 1 || idx === 0;
                    const numPrefix = step.ply % 2 === 1 ? `${moveNum}.` : `${moveNum}...`;

                    return (
                      <div key={step.id} className="inline-flex shrink-0 items-center gap-0.5">
                        {showNum && (
                          <span className="pl-1 font-mono text-[11px] font-bold text-[#647087]">
                            {numPrefix}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isActive) return;
                            if (isFreeStep) {
                              const slicedFuture: FuturePgnStep[] = freeReplay.steps
                                .slice(idx + 1)
                                .map((fs, fIdx) => ({
                                  id: `future-free-${fs.ply}-${fs.uci}`,
                                  ply: fs.ply,
                                  san: fs.san,
                                  uci: fs.uci,
                                  kind: 'free',
                                  freeUcis: freeMoves.slice(0, idx + 2 + fIdx),
                                }));
                              setFutureTrail(slicedFuture);
                              setFreeMoves(freeMoves.slice(0, idx + 1));
                              setFeedback(null);
                              setOffBookEvaluating(false);
                            } else if (isRootMove && family) {
                              if (idx === family.rootMoves.length - 1) {
                                if (activeVariation && activeNodePath.length > 0) {
                                  setFutureTrail(
                                    activeNodePath.map((n) => ({
                                      id: `future-${n.id}`,
                                      ply: n.ply,
                                      san: n.san,
                                      uci: n.uci,
                                      kind: 'family-node',
                                      variationId: activeVariation.id,
                                      nodeId: n.id,
                                    })),
                                  );
                                }
                                setActiveNodeId(null);
                                setFeedback(null);
                                setOffBookEvaluating(false);
                              } else {
                                navigate('/explore/start', {
                                  state: {
                                    freeMoves: family.rootMoves.slice(0, idx + 1).map((m) => m.uci),
                                    preserveOrientation: orientation,
                                  },
                                });
                              }
                            } else if (activeVariation) {
                              const branchIdx = idx - (family?.rootMoves.length ?? 0);
                              const remaining = activeNodePath.slice(branchIdx + 1);
                              setFutureTrail(
                                remaining.map((n) => ({
                                  id: `future-${n.id}`,
                                  ply: n.ply,
                                  san: n.san,
                                  uci: n.uci,
                                  kind: 'family-node',
                                  variationId: activeVariation.id,
                                  nodeId: n.id,
                                })),
                              );
                              const target = activeNodePath[branchIdx];
                              if (target) handleSelectTreeNode(activeVariation.id, target, true);
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[12px] font-extrabold transition ${
                            isActive
                              ? step.isTemp
                                ? 'bg-[#ffa459]/22 text-[#ffd4ad] ring-1 ring-[#ffa459]/60'
                                : 'bg-[#26c2a3]/22 text-[#6ee7d0] ring-1 ring-[#26c2a3]/55'
                              : step.isTemp
                                ? 'text-[#d9b696] hover:bg-[#2c2732] hover:text-white'
                                : 'text-[#cbd5e1] hover:bg-[#2a3140] hover:text-white'
                          }`}
                        >
                          <span>{step.san}</span>
                        </button>
                      </div>
                    );
                  })}

                  {/* Dimmed Future Plies when user stepped back! */}
                  {futureTrail.map((fStep, fIdx) => {
                    const moveNum = Math.ceil(fStep.ply / 2);
                    const showNum = fStep.ply % 2 === 1;
                    return (
                      <div
                        key={fStep.id}
                        className="inline-flex shrink-0 items-center gap-0.5 opacity-45 transition hover:opacity-85"
                      >
                        {showNum && (
                          <span className="pl-1 font-mono text-[11px] font-bold text-[#647087]">
                            {moveNum}.
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const nextRemaining = futureTrail.slice(fIdx + 1);
                            setFutureTrail(nextRemaining);
                            if (fStep.kind === 'free' && fStep.freeUcis) {
                              playMoveSound(fStep.san.includes('x'));
                              setFreeMoves(fStep.freeUcis);
                            } else if (fStep.kind === 'family-node' && fStep.variationId && fStep.nodeId) {
                              const roots = workingTreesRef.current[fStep.variationId] ?? [];
                              const path = findNodePathById(roots, fStep.nodeId);
                              const target = path?.[path.length - 1];
                              if (target) handleSelectTreeNode(fStep.variationId, target, true);
                            }
                          }}
                          className="rounded-md px-1.5 py-0.5 font-mono text-[12px] font-bold text-[#98a4b8] hover:bg-[#2a3140] hover:text-white"
                        >
                          {fStep.san}
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>

            {/* Non-redundant Variation / Transposition Context Bar */}
            {(activeVariationLabel || transposedFrom || (isFreeStartMode && freeRecognizedTag)) && (
              <div className="flex flex-wrap items-center gap-1.5 px-0.5">
                {activeVariationLabel && (
                  <span className="rounded-md bg-[#181c24] px-2 py-0.5 text-[11.5px] font-bold text-[#b8c4d8]">
                    {activeVariationLabel}
                  </span>
                )}

                {transposedFrom && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/explore/${transposedFrom.id}`, {
                        state: { preserveOrientation: orientation },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#26c2a3]/30 bg-[#26c2a3]/12 px-2 py-0.5 text-[11px] font-extrabold text-[#6ee7d0] transition hover:bg-[#26c2a3]/22"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    <span>
                      {lang === 'ru' ? 'Назад к' : lang === 'uk' ? 'Назад до' : 'Back to'}{' '}
                      {transposedFrom.name}
                    </span>
                  </button>
                )}

                {isFreeStartMode && recognizedFreeFamily && freeRecognizedTag && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/explore/${recognizedFreeFamily.id}`, {
                        state: { preserveOrientation: orientation },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[#26c2a3]/35 bg-[#26c2a3]/14 px-2 py-0.5 text-[11px] font-extrabold text-[#6ee7d0] transition hover:bg-[#26c2a3]/24"
                  >
                    <span>
                      {lang === 'ru' ? 'Переход →' : lang === 'uk' ? 'Перехід →' : 'Open →'}{' '}
                      {freeRecognizedTag}
                    </span>
                    {freePrefixSummary && freePrefixSummary.familyCount > 1 && (
                      <span className="opacity-70">({freePrefixSummary.familyCount})</span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* === OFF-BOOK COACH DEVIATION CARD (Rendered ONLY when off-book; fixed min-height = 0 layout jump!) === */}
        {isOffBook && (
          <div className="shrink-0 border-b border-white/8 bg-[#222430] px-3.5 py-3">
            <div className="flex min-h-[104px] flex-col justify-between gap-2.5 rounded-2xl border border-[#ffa459]/30 bg-[#1b1e28] p-3">
              <div className="flex items-start gap-2.5">
                <CoachAvatar mood={offBookMood} size="sm" interactive />
                <div className="min-w-0 flex-1">
                  {offBookEvaluating && !feedback ? (
                    <div className="flex flex-col gap-1.5 pt-0.5">
                      <div className="flex items-center gap-2 text-[13px] font-extrabold text-[#cbd5e1]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#ffa459]" />
                        <span>
                          {lang === 'ru'
                            ? 'Вне теории — оцениваю ход…'
                            : lang === 'uk'
                              ? 'Поза теорією — оцінюю хід…'
                              : 'Out of book — evaluating move…'}
                        </span>
                      </div>
                      <div className="h-3 w-3/4 animate-pulse rounded bg-white/8" />
                    </div>
                  ) : feedback ? (
                    <>
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <MoveRatingBadge rating={feedback.rating} size="xs" />
                        <span className="font-mono text-[13px] font-black text-white">
                          {lastStep ? formatPlySan(lastStep.ply, lastStep.san) : feedback.playedSan}
                        </span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10.5px] font-black text-white"
                          style={{ backgroundColor: RATING_META[feedback.rating].bg }}
                        >
                          {t.ratings[feedback.rating]}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-[12.5px] font-medium leading-relaxed text-[#c6d1e3]">
                        <RichChessText
                          text={feedback.message}
                          theme="dark"
                          boardFen={currentFen}
                          interactiveMoves={explorerInteractiveMoves}
                          onHoverMove={setHoverMoveRef}
                        />
                      </p>
                    </>
                  ) : (
                    <p className="pt-1 text-[13px] font-bold text-[#c6d1e3]">
                      {lang === 'ru'
                        ? 'Вы вышли за пределы дебютной теории.'
                        : lang === 'uk'
                          ? 'Ви вийшли за межі дебютної теорії.'
                          : 'You left opening book theory.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleReturnToTheory}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#2a3140] px-3 py-1.5 text-xs font-extrabold text-[#dce4f0] transition hover:border-[#26c2a3]/60 hover:bg-[#333c4e] hover:text-white"
                >
                  <CornerUpLeft className="h-3.5 w-3.5 text-[#5ce1c6]" />
                  <span>
                    {lang === 'ru'
                      ? 'Вернуться в теорию'
                      : lang === 'uk'
                        ? 'Повернутись у теорію'
                        : 'Return to theory'}
                  </span>
                </button>

                {/* Guardrail #2: Show "Лучше было" ONLY if bestUci !== playedUci */}
                {canShowBetterAlternative && feedback?.bestUci && feedback.bestSan && (
                  <button
                    type="button"
                    onMouseEnter={() =>
                      setHoverArrow({
                        from: feedback.bestUci!.slice(0, 2),
                        to: feedback.bestUci!.slice(2, 4),
                        color: GREEN_BEST_ARROW,
                      })
                    }
                    onMouseLeave={() => setHoverArrow(null)}
                    onClick={handleShowBestOnBoard}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#81b64c]/40 bg-[#81b64c]/18 px-3 py-1.5 text-xs font-extrabold text-[#b8ec81] transition hover:bg-[#81b64c]/30"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>
                      {lang === 'ru'
                        ? `Лучше было: ${feedback.bestSan}`
                        : lang === 'uk'
                          ? `Краще було: ${feedback.bestSan}`
                          : `Better was: ${feedback.bestSan}`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* === CENTER WORKSPACE: Ходы (default) | Варианты | Граф (LTR sidebar / mobile fullscreen CTA) === */}
        <div className="min-h-0 flex-1 overflow-hidden p-3">
          {isFamilyLoading ? (
            <div className="flex h-full flex-col gap-2 pt-1">
              {Array.from({ length: 5 }, (_, i) => (
                <div
                  key={i}
                  className="h-11 animate-pulse rounded-xl bg-[#2a303d]"
                  style={{ opacity: 1 - i * 0.14 }}
                />
              ))}
            </div>
          ) : effectiveViewMode === 'moves' ? (
            <ExplorerMovesList
              lang={lang}
              sideToMove={sideToMove}
              perspective={orientation}
              isOffBook={isOffBook}
              bookCandidates={bookCandidates}
              userBranches={userBranches}
              highlightedIndex={highlightedMoveIdx}
              engineContinuation={engineContinuation}
              onHoverArrow={setHoverArrow}
              onPlayBookCandidate={handlePlayBookCandidate}
              onPlayUserBranch={handlePlayUserBranch}
              onDeleteUserBranch={!isFreeStartMode ? handleDeleteUserBranch : undefined}
              onPlayEngineMove={handlePlayEngineUci}
              onOpenCourse={courseTargetFamilyId ? openCourse : undefined}
            />
          ) : effectiveViewMode === 'cards' && family ? (
            <VariationCardsList
              variations={family.variations}
              totalLineCount={family.lineCount}
              activeVarId={selectedVarId}
              orientation={orientation}
              lang={lang}
              pickVariationLabel={t.explorer.pickVariation}
              onPreviewFen={scheduleCardPreview}
              onSelectVariation={handleSelectVariationCard}
            />
          ) : (
            /* GRAPH MODE: Desktop = LTR Focus-Pruned Graph | Mobile (<md) = Non-Scroll-Hijacking Fullscreen CTA */
            <>
              <div className="hidden h-full md:block">
                <OpeningGraphTree
                  root={graphRoot}
                  activeNodeId={graphActiveId}
                  activePathIds={graphActivePathIds}
                  perspective={orientation}
                  onSelectNode={handleSelectGraphNode}
                  onHoverNode={handleGraphHoverNode}
                  expanded={false}
                  onToggleExpand={() => setGraphExpanded(true)}
                />
              </div>

              <div className="flex h-full flex-col items-center justify-center gap-3 rounded-2xl border border-white/8 bg-[#1b1f27] p-6 text-center md:hidden">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#26c2a3]/15 text-[#5ce1c6]">
                  <Network className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-[15px] font-black text-white">
                    {lang === 'ru'
                      ? 'Интерактивный граф дебюта'
                      : lang === 'uk'
                        ? 'Інтерактивний граф дебюту'
                        : 'Interactive opening graph'}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#98a4b8]">
                    {lang === 'ru'
                      ? 'На узком экране удобнее открывать граф на весь экран с масштабированием.'
                      : lang === 'uk'
                        ? 'На вузькому екрані зручніше відкривати граф на весь екран із масштабуванням.'
                        : 'On smaller screens, open the graph fullscreen for smooth pan and zoom.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGraphExpanded(true)}
                  className="btn-tactile btn-teal inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black"
                >
                  <Maximize2 className="h-4 w-4" />
                  <span>
                    {lang === 'ru'
                      ? 'Открыть граф на весь экран'
                      : lang === 'uk'
                        ? 'Відкрити граф на весь екран'
                        : 'Open fullscreen graph'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* === COMPACT SINGLE-ROW BOTTOM ACTION BAR (Zero Duplicate Move Tape!) === */}
        <div className="flex shrink-0 items-center gap-2 rounded-b-2xl border-t border-white/8 bg-[#20252f] px-3.5 py-2.5">
          <button
            type="button"
            onClick={handleReset}
            title={t.explorer.reset}
            aria-label={t.explorer.reset}
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          >
            <RotateCcw className="h-4.5 w-4.5" strokeWidth={2.5} />
          </button>
          <button
            type="button"
            onClick={handleStepBack}
            disabled={!canStepBack}
            title={`${t.explorer.prev} (←)`}
            aria-label={t.explorer.prev}
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-40"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2.8} />
          </button>
          <button
            type="button"
            onClick={handleStepForward}
            disabled={!canStepForward}
            title={`${t.explorer.next} (→)`}
            aria-label={t.explorer.next}
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2.8} />
          </button>
          <button
            type="button"
            onClick={() => setOrientation((prev) => (prev === 'white' ? 'black' : 'white'))}
            title={`${t.explorer.flip} (F)`}
            aria-label={t.explorer.flip}
            className="btn-tactile btn-slate flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          >
            <ArrowUpDown className="h-4.5 w-4.5" strokeWidth={2.5} />
          </button>

          <button
            type="button"
            disabled={!canBookmark}
            onClick={() => void handleSavePuzzle()}
            title={
              !canBookmark
                ? lang === 'ru'
                  ? 'Сделайте хотя бы 1 ход'
                  : lang === 'uk'
                    ? 'Зробіть хоча б 1 хід'
                    : 'Make at least 1 move'
                : puzzleSaved
                  ? t.explorer.savedPuzzle
                  : t.explorer.savePuzzle
            }
            className={`btn-tactile flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-black disabled:cursor-not-allowed disabled:opacity-40 ${
              puzzleSaved ? 'btn-green' : 'btn-slate'
            }`}
          >
            {puzzleSaved ? (
              <>
                <Check className="h-4 w-4 text-white" strokeWidth={2.8} />
                <span>{lang === 'ru' ? 'В моих' : lang === 'uk' ? 'У моїх' : 'Saved'}</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-4 w-4 text-[#ffa459]" strokeWidth={2.5} />
                <span>{lang === 'ru' ? 'В мои' : lang === 'uk' ? 'У мої' : 'Bookmark'}</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
