import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crosshair, Home, Maximize2, Minimize2, Minus, Plus, Scan, Star } from 'lucide-react';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { PieceGlyph } from '../chess/MoveChipCard';
import { parseSingleMoveSan } from '../chess/RichChessText';
import { formatPlySan } from '../../utils/treeHelpers';
import { useAppStore } from '../../store/useAppStore';
import { useT } from '../../i18n/useT';
import type { MoveRating, Side } from '../../types/chess';

export interface GraphTreeNode {
  id: string;
  san: string;
  uci?: string;
  fen: string;
  ply: number;
  label?: string;
  lineCount?: number;
  rating?: MoveRating;
  isTemp?: boolean;
  isMainLine?: boolean;
  isCompleted?: boolean;
  meta?: unknown;
  children: GraphTreeNode[];
}

interface OpeningGraphTreeProps {
  root: GraphTreeNode;
  activeNodeId: string;
  activePathIds: Set<string>;
  perspective: Side;
  onSelectNode: (node: GraphTreeNode) => void;
  onHoverNode?: (node: GraphTreeNode | null) => void;
  compact?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  className?: string;
}

export interface LayoutNode {
  kind: 'move' | 'more';
  id: string;
  node?: GraphTreeNode;
  parentId?: string;
  hiddenCount?: number;
  depth: number;
  x: number;
  y: number;
  w: number;
  h: number;
  isOnPath: boolean;
  isActive: boolean;
  isMainLine: boolean;
  isTemp: boolean;
  hasSiblings: boolean;
}

export interface LayoutEdge {
  id: string;
  from: LayoutNode;
  to: LayoutNode;
  isOnPath: boolean;
  isMainLine: boolean;
  isTemp: boolean;
  isMore: boolean;
}

// Top-down fullscreen dimensions (spacious enough for piece glyph + SAN + badge, zero truncation)
const TD_NODE_W = 148;
const TD_NODE_H = 52;
const TD_ROOT_W = 104;
const TD_ROOT_H = 36;
const TD_MORE_W = 92;
const TD_MORE_H = 32;
const TD_COL_GAP = 16;
const TD_ROW_GAP = 34;

// Sidebar Left-to-Right (LTR) dimensions — fits piece tile + move without ever truncating to `2...e...`
const LTR_NODE_W = 132;
const LTR_NODE_H = 38;
const LTR_ROOT_W = 88;
const LTR_ROOT_H = 34;
const LTR_MORE_W = 86;
const LTR_MORE_H = 30;
const LTR_COL_GAP = 28;
const LTR_ROW_GAP = 10;

export interface VisibleWrapper {
  kind: 'move' | 'more';
  id: string;
  node?: GraphTreeNode;
  parentId?: string;
  hiddenCount?: number;
  depth: number;
  children: VisibleWrapper[];
  isMainLine: boolean;
  isOnPath: boolean;
  isActive: boolean;
  isTemp: boolean;
  hasSiblings: boolean;
}

export function buildVisibleHierarchy(
  root: GraphTreeNode,
  activeNodeId: string,
  activePathIds: Set<string>,
  expandedParents: Set<string>,
  expandedDepthNodes: Set<string>,
  compact: boolean,
  wide = false,
): VisibleWrapper {
  const visit = (
    node: GraphTreeNode,
    depth: number,
    parentOnMainLine: boolean,
    parentIsActive: boolean,
    hasSiblings: boolean,
  ): VisibleWrapper => {
    const isActive = node.id === activeNodeId;
    const isOnPath = activePathIds.has(node.id) || isActive;
    const isMainLine =
      depth === 0 || Boolean(node.isMainLine) || (parentOnMainLine && Boolean(node.isMainLine));

    const w: VisibleWrapper = {
      kind: 'move',
      id: node.id,
      node,
      depth,
      children: [],
      isMainLine,
      isOnPath,
      isActive,
      isTemp: Boolean(node.isTemp),
      hasSiblings,
    };

    if (!node.children.length) return w;

    // Focus-pruned expansion:
    //  1. Always expand along the active spine (`isOnPath`)
    //  2. Always expand nodes containing active or custom temp descendants
    //  3. In wide/fullscreen mode, show 1 clean lookahead ply under the active node's Main Line child
    //  4. Non-active sibling subtrees stay folded until clicked (clicking jumps & unfolds!)
    const hasImportantDescendant = node.children.some(
      (c) => c.isTemp || activePathIds.has(c.id) || c.id === activeNodeId,
    );
    const shouldExpand =
      isOnPath ||
      hasImportantDescendant ||
      expandedDepthNodes.has(node.id) ||
      (wide && !compact && parentIsActive && isMainLine && node.children.length > 0);

    if (!shouldExpand) {
      return w;
    }

    const showAllSiblings = expandedParents.has(node.id);
    const limit = isActive
      ? compact
        ? 4
        : wide
          ? 7
          : 5
      : depth === 0
        ? compact
          ? 3
          : wide
            ? 6
            : 4
        : compact
          ? 2
          : wide
            ? 4
            : 3;

    const effectiveLimit = !isOnPath && !hasImportantDescendant ? (wide ? 3 : 2) : limit;

    const activeChild = node.children.find((c) => activePathIds.has(c.id) || c.id === activeNodeId);
    const tempChildren = node.children.filter((c) => c.isTemp && c.id !== activeChild?.id);
    const bookChildren = node.children.filter((c) => !c.isTemp && c.id !== activeChild?.id);

    let chosen: GraphTreeNode[];
    if (showAllSiblings || node.children.length <= effectiveLimit) {
      chosen = [...node.children];
    } else {
      const mustKeep: GraphTreeNode[] = [];
      if (activeChild) mustKeep.push(activeChild);
      for (const tc of tempChildren) mustKeep.push(tc);
      const remainingSlots = Math.max(1, effectiveLimit - mustKeep.length);
      const topBook = bookChildren.slice(0, remainingSlots);
      const keepIds = new Set([...mustKeep.map((c) => c.id), ...topBook.map((c) => c.id)]);
      chosen = node.children.filter((c) => keepIds.has(c.id));
    }

    const hiddenSiblings = node.children.length - chosen.length;
    const childHasSiblings = node.children.length > 1;

    chosen.forEach((child, idx) => {
      const childWithMain: GraphTreeNode =
        child.isMainLine !== undefined
          ? child
          : {
              ...child,
              isMainLine: isMainLine && !child.isTemp && idx === 0,
            };
      w.children.push(visit(childWithMain, depth + 1, isMainLine, isActive, childHasSiblings));
    });

    if (hiddenSiblings > 0 && isOnPath) {
      w.children.push({
        kind: 'more',
        id: `more-sib-${node.id}`,
        parentId: node.id,
        hiddenCount: hiddenSiblings,
        depth: depth + 1,
        children: [],
        isMainLine: false,
        isOnPath: false,
        isActive: false,
        isTemp: false,
        hasSiblings: true,
      });
    }

    return w;
  };

  return visit(root, 0, true, false, false);
}

/**
 * Top-down spacious layout for fullscreen 2D graph mode.
 * Mathematically guarantees zero overlapping bounding boxes at every depth.
 */
export function computeTopDownLayout(rootWrapper: VisibleWrapper): {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
} {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const rowStep = TD_NODE_H + TD_ROW_GAP;

  const getOwnSize = (w: VisibleWrapper) => {
    const isRoot = w.depth === 0 && w.kind === 'move';
    return {
      width: w.kind === 'more' ? TD_MORE_W : isRoot ? TD_ROOT_W : TD_NODE_W,
      height: w.kind === 'more' ? TD_MORE_H : isRoot ? TD_ROOT_H : TD_NODE_H,
    };
  };

  const subtreeWidths = new Map<VisibleWrapper, number>();
  const measure = (w: VisibleWrapper): number => {
    const { width } = getOwnSize(w);
    if (!w.children.length) {
      subtreeWidths.set(w, width);
      return width;
    }
    let childrenSum = 0;
    for (let i = 0; i < w.children.length; i++) {
      childrenSum += measure(w.children[i]);
      if (i > 0) childrenSum += TD_COL_GAP;
    }
    const total = Math.max(width, childrenSum);
    subtreeWidths.set(w, total);
    return total;
  };
  measure(rootWrapper);

  const place = (w: VisibleWrapper, leftX: number): LayoutNode => {
    const { width, height } = getOwnSize(w);
    const totalW = subtreeWidths.get(w) ?? width;
    const y = w.depth * rowStep;

    const childLayouts: LayoutNode[] = [];
    let centerX = leftX + totalW / 2;

    if (w.children.length > 0) {
      let childrenTotal = 0;
      for (let i = 0; i < w.children.length; i++) {
        childrenTotal += subtreeWidths.get(w.children[i]) ?? TD_NODE_W;
        if (i > 0) childrenTotal += TD_COL_GAP;
      }
      let cursorX = leftX + (totalW - childrenTotal) / 2;
      for (const ch of w.children) {
        const chW = subtreeWidths.get(ch) ?? TD_NODE_W;
        childLayouts.push(place(ch, cursorX));
        cursorX += chW + TD_COL_GAP;
      }
      const firstCenter = childLayouts[0].x + childLayouts[0].w / 2;
      const lastCenter =
        childLayouts[childLayouts.length - 1].x + childLayouts[childLayouts.length - 1].w / 2;
      centerX = (firstCenter + lastCenter) / 2;
    }

    const ln: LayoutNode = {
      kind: w.kind,
      id: w.id,
      node: w.node,
      parentId: w.parentId,
      hiddenCount: w.hiddenCount,
      depth: w.depth,
      x: centerX - width / 2,
      y,
      w: width,
      h: height,
      isOnPath: w.isOnPath,
      isActive: w.isActive,
      isMainLine: w.isMainLine,
      isTemp: w.isTemp,
      hasSiblings: w.hasSiblings,
    };

    nodes.push(ln);

    for (const chLn of childLayouts) {
      edges.push({
        id: `${ln.id}__${chLn.id}`,
        from: ln,
        to: chLn,
        isOnPath: ln.isOnPath && chLn.isOnPath,
        isMainLine: ln.isMainLine && chLn.isMainLine,
        isTemp: chLn.isTemp,
        isMore: chLn.kind === 'more',
      });
    }

    return ln;
  };

  place(rootWrapper, 0);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x + n.w);
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y + n.h);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 200;
    minY = 0;
    maxY = 200;
  }

  return { nodes, edges, bounds: { minX, maxX, minY, maxY } };
}

/**
 * Left-to-Right (LTR) compact layout for the sidebar inspector.
 * Depth advances horizontally left -> right; branches fan cleanly top -> bottom
 * so multi-branch positions never clip out of the 410-560px sidebar.
 */
export function computeLtrLayout(rootWrapper: VisibleWrapper): {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
} {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const colStep = LTR_NODE_W + LTR_COL_GAP;

  const getOwnSize = (w: VisibleWrapper) => {
    const isRoot = w.depth === 0 && w.kind === 'move';
    return {
      width: w.kind === 'more' ? LTR_MORE_W : isRoot ? LTR_ROOT_W : LTR_NODE_W,
      height: w.kind === 'more' ? LTR_MORE_H : isRoot ? LTR_ROOT_H : LTR_NODE_H,
    };
  };

  const subtreeHeights = new Map<VisibleWrapper, number>();
  const measure = (w: VisibleWrapper): number => {
    const { height } = getOwnSize(w);
    if (!w.children.length) {
      subtreeHeights.set(w, height);
      return height;
    }
    let childrenSum = 0;
    for (let i = 0; i < w.children.length; i++) {
      childrenSum += measure(w.children[i]);
      if (i > 0) childrenSum += LTR_ROW_GAP;
    }
    const total = Math.max(height, childrenSum);
    subtreeHeights.set(w, total);
    return total;
  };
  measure(rootWrapper);

  const place = (w: VisibleWrapper, topY: number): LayoutNode => {
    const { width, height } = getOwnSize(w);
    const totalH = subtreeHeights.get(w) ?? height;
    const x = w.depth === 0 ? 0 : LTR_ROOT_W + LTR_COL_GAP + (w.depth - 1) * colStep;

    const childLayouts: LayoutNode[] = [];
    let centerY = topY + totalH / 2;

    if (w.children.length > 0) {
      let childrenTotal = 0;
      for (let i = 0; i < w.children.length; i++) {
        childrenTotal += subtreeHeights.get(w.children[i]) ?? LTR_NODE_H;
        if (i > 0) childrenTotal += LTR_ROW_GAP;
      }
      let cursorY = topY + (totalH - childrenTotal) / 2;
      for (const ch of w.children) {
        const chH = subtreeHeights.get(ch) ?? LTR_NODE_H;
        childLayouts.push(place(ch, cursorY));
        cursorY += chH + LTR_ROW_GAP;
      }
      const firstCenter = childLayouts[0].y + childLayouts[0].h / 2;
      const lastCenter =
        childLayouts[childLayouts.length - 1].y + childLayouts[childLayouts.length - 1].h / 2;
      centerY = (firstCenter + lastCenter) / 2;
    }

    const ln: LayoutNode = {
      kind: w.kind,
      id: w.id,
      node: w.node,
      parentId: w.parentId,
      hiddenCount: w.hiddenCount,
      depth: w.depth,
      x,
      y: centerY - height / 2,
      w: width,
      h: height,
      isOnPath: w.isOnPath,
      isActive: w.isActive,
      isMainLine: w.isMainLine,
      isTemp: w.isTemp,
      hasSiblings: w.hasSiblings,
    };

    nodes.push(ln);

    for (const chLn of childLayouts) {
      edges.push({
        id: `${ln.id}__${chLn.id}`,
        from: ln,
        to: chLn,
        isOnPath: ln.isOnPath && chLn.isOnPath,
        isMainLine: ln.isMainLine && chLn.isMainLine,
        isTemp: chLn.isTemp,
        isMore: chLn.kind === 'more',
      });
    }

    return ln;
  };

  place(rootWrapper, 0);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x + n.w);
    minY = Math.min(minY, n.y);
    maxY = Math.max(maxY, n.y + n.h);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 200;
    minY = 0;
    maxY = 200;
  }

  return { nodes, edges, bounds: { minX, maxX, minY, maxY } };
}

export function OpeningGraphTree({
  root,
  activeNodeId,
  activePathIds,
  perspective: _perspective,
  onSelectNode,
  onHoverNode,
  compact = false,
  expanded = false,
  onToggleExpand,
  className = '',
}: OpeningGraphTreeProps) {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const isLtr = !expanded;

  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());
  const [expandedDepthNodes, setExpandedDepthNodes] = useState<Set<string>>(new Set());
  const [camera, setCamera] = useState({ x: 18, y: 24, scale: compact ? 0.92 : 1 });
  const [isPanning, setIsPanning] = useState(false);
  const [isWheelActive, setIsWheelActive] = useState(false);
  const wheelTimerRef = useRef<number | null>(null);

  const panRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startCamX: number;
    startCamY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    setExpandedParents(new Set());
    setExpandedDepthNodes(new Set());
  }, [root.id]);

  const { nodes, edges, bounds } = useMemo(() => {
    const hierarchy = buildVisibleHierarchy(
      root,
      activeNodeId,
      activePathIds,
      expandedParents,
      expandedDepthNodes,
      compact,
      expanded,
    );
    return isLtr ? computeLtrLayout(hierarchy) : computeTopDownLayout(hierarchy);
  }, [activeNodeId, activePathIds, compact, expanded, expandedDepthNodes, expandedParents, isLtr, root]);

  const focusActiveNode = useCallback(
    (scaleOverride?: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const target = nodes.find((n) => n.isActive) ?? nodes.find((n) => n.depth === 0) ?? nodes[0];
      if (!target) return;

      const rect = vp.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const s = scaleOverride ?? camera.scale;
      const targetCenterX = target.x + target.w / 2;
      const targetCenterY = target.y + target.h / 2;
      const hasVisibleChildren = edges.some((e) => e.from.id === target.id);

      if (isLtr) {
        // Anchor active node ~32% from left edge when showing children to its right,
        // or ~64% when at the tip of a branch so recent history stays legible.
        const anchorX = hasVisibleChildren ? 0.32 : 0.64;
        const nextX = Math.min(rect.width * anchorX - targetCenterX * s, 20);
        const nextY = rect.height * 0.5 - targetCenterY * s;
        setCamera({ x: nextX, y: nextY, scale: s });
      } else {
        const nextX = rect.width / 2 - targetCenterX * s;
        const anchorRatio = hasVisibleChildren ? 0.34 : 0.64;
        const nextY = Math.min(rect.height * anchorRatio - targetCenterY * s, 72);
        setCamera({ x: nextX, y: nextY, scale: s });
      }
    },
    [camera.scale, edges, isLtr, nodes],
  );

  const fitAllVisible = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const padX = expanded ? 72 : 28;
    const padY = expanded ? 84 : 44;
    const contentW = Math.max(120, bounds.maxX - bounds.minX);
    const contentH = Math.max(80, bounds.maxY - bounds.minY);
    const fitScale = Math.max(
      0.55,
      Math.min(1.15, (rect.width - padX * 2) / contentW, (rect.height - padY * 2) / contentH),
    );
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    setCamera({
      scale: fitScale,
      x: rect.width / 2 - cx * fitScale,
      y: rect.height / 2 - cy * fitScale,
    });
  }, [bounds.maxX, bounds.maxY, bounds.minX, bounds.minY, expanded]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      focusActiveNode(compact ? 0.92 : 1);
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNodeId, root.id, expanded, nodes.length]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      setIsWheelActive(true);
      if (wheelTimerRef.current !== null) {
        window.clearTimeout(wheelTimerRef.current);
      }
      wheelTimerRef.current = window.setTimeout(() => {
        setIsWheelActive(false);
        wheelTimerRef.current = null;
      }, 140);

      const scaleUnit = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * scaleUnit;
      const dy = e.deltaY * scaleUnit;

      if (e.ctrlKey || e.metaKey) {
        const rect = vp.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        setCamera((prev) => {
          const factor = Math.exp(-dy * 0.0085);
          const nextScale = Math.max(0.45, Math.min(1.6, prev.scale * factor));
          const worldX = (mouseX - prev.x) / prev.scale;
          const worldY = (mouseY - prev.y) / prev.scale;
          return {
            scale: nextScale,
            x: mouseX - worldX * nextScale,
            y: mouseY - worldY * nextScale,
          };
        });
      } else {
        const panX = e.shiftKey && dx === 0 ? dy : dx;
        const panY = e.shiftKey && dx === 0 ? 0 : dy;
        setCamera((prev) => ({
          ...prev,
          x: prev.x - panX,
          y: prev.y - panY,
        }));
      }
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      vp.removeEventListener('wheel', onWheel);
      if (wheelTimerRef.current !== null) {
        window.clearTimeout(wheelTimerRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button[data-toolbar="true"]')) return;
    panRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCamX: camera.x,
      startCamY: camera.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const p = panRef.current;
    if (!p || !p.active) return;
    const dx = e.clientX - p.startClientX;
    const dy = e.clientY - p.startClientY;
    if (!p.moved && Math.hypot(dx, dy) > 4) {
      p.moved = true;
      setIsPanning(true);
      viewportRef.current?.setPointerCapture?.(e.pointerId);
    }
    if (p.moved) {
      setCamera((prev) => ({
        ...prev,
        x: p.startCamX + dx,
        y: p.startCamY + dy,
      }));
    }
  };

  const handlePointerUp = () => {
    if (panRef.current?.moved) {
      window.setTimeout(() => setIsPanning(false), 40);
    }
    panRef.current = null;
  };

  const zoomBy = (delta: number) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setCamera((prev) => {
      const nextScale = Math.max(0.5, Math.min(1.5, prev.scale + delta));
      const wx = (cx - prev.x) / prev.scale;
      const wy = (cy - prev.y) / prev.scale;
      return { scale: nextScale, x: cx - wx * nextScale, y: cy - wy * nextScale };
    });
  };

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative h-full w-full touch-none overscroll-none overflow-hidden rounded-2xl bg-[#181c24] select-none ${
        isPanning ? 'cursor-grabbing' : 'cursor-grab'
      } ${className}`}
      style={{
        backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.11) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
        backgroundPosition: `${camera.x}px ${camera.y}px`,
      }}
    >
      {/* Floating Minimal Zoom & Focus Toolbar (Borderless solid dark surface) */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-xl bg-[#202530] p-1 shadow-[0_8px_22px_rgba(0,0,0,0.48)]">
        <button
          type="button"
          data-toolbar="true"
          onClick={() => zoomBy(-0.15)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#b7c2d4] hover:bg-[#2e3442] hover:text-white"
          title="-"
          aria-label="Zoom out"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={2.6} />
        </button>
        <span className="min-w-[36px] text-center font-mono text-[11px] font-bold text-[#98a4b8]">
          {Math.round(camera.scale * 100)}%
        </span>
        <button
          type="button"
          data-toolbar="true"
          onClick={() => zoomBy(0.15)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#b7c2d4] hover:bg-[#2e3442] hover:text-white"
          title="+"
          aria-label="Zoom in"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.6} />
        </button>
        <span className="mx-0.5 h-4 w-px bg-white/10" />
        <button
          type="button"
          data-toolbar="true"
          onClick={() => focusActiveNode(compact ? 0.92 : 1)}
          className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-[#dce4f0] hover:bg-[#2e3442] hover:text-white"
          title={t.explorer.focusActive}
        >
          <Crosshair className="h-3.5 w-3.5 text-[#81b64c]" />
          <span className="hidden sm:inline">{t.explorer.focusActive}</span>
        </button>
        {expanded && (
          <button
            type="button"
            data-toolbar="true"
            onClick={fitAllVisible}
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-[#dce4f0] hover:bg-[#2e3442] hover:text-white"
            title="Fit"
          >
            <Scan className="h-3.5 w-3.5" />
          </button>
        )}
        {onToggleExpand && (
          <button
            type="button"
            data-toolbar="true"
            onClick={onToggleExpand}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#b7c2d4] hover:bg-[#2e3442] hover:text-white"
            title={expanded ? t.explorer.collapseGraph : t.explorer.expandGraph}
            aria-label={expanded ? t.explorer.collapseGraph : t.explorer.expandGraph}
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* World Canvas */}
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
          transition: isPanning || isWheelActive ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Clean SVG Cubic Bezier Edges */}
        <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width="1" height="1">
          {edges.map((edge) => {
            let d: string;
            if (isLtr) {
              const x1 = edge.from.x + edge.from.w;
              const y1 = edge.from.y + edge.from.h / 2;
              const x2 = edge.to.x;
              const y2 = edge.to.y + edge.to.h / 2;
              const midX = (x1 + x2) / 2;
              d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
            } else {
              const x1 = edge.from.x + edge.from.w / 2;
              const y1 = edge.from.y + edge.from.h;
              const x2 = edge.to.x + edge.to.w / 2;
              const y2 = edge.to.y;
              const midY = (y1 + y2) / 2;
              d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
            }

            let stroke = '#3b4456';
            let strokeWidth = 1.8;
            let dash: string | undefined;

            if (edge.isMore) {
              stroke = '#3f485b';
              strokeWidth = 1.4;
              dash = '4 4';
            } else if (edge.isTemp) {
              stroke = '#e5a93c';
              strokeWidth = edge.isOnPath ? 2.6 : 1.8;
              dash = '5 4';
            } else if (edge.isOnPath) {
              stroke = '#81b64c';
              strokeWidth = 2.8;
            } else if (edge.isMainLine) {
              stroke = '#64728c';
              strokeWidth = 2.0;
            }

            return (
              <path
                key={edge.id}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={dash}
                strokeLinecap="round"
                opacity={edge.isOnPath ? 1 : edge.isMainLine ? 0.9 : 0.65}
              />
            );
          })}
        </svg>

        {/* Clean Interactive Nodes — Piece Figures, Zero Dots, Zero 1px Outlines, Always Rookery Green */}
        {nodes.map((ln) => {
          if (ln.kind === 'more' && ln.parentId) {
            const isDepthMore = ln.id.startsWith('more-depth-');
            const moreLabel =
              lang === 'ru'
                ? `Ещё ${ln.hiddenCount}`
                : lang === 'uk'
                  ? `Ще ${ln.hiddenCount}`
                  : `${ln.hiddenCount} more`;
            return (
              <button
                key={ln.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isPanning) return;
                  if (isDepthMore) {
                    setExpandedDepthNodes((prev) => new Set(prev).add(ln.parentId!));
                  } else {
                    setExpandedParents((prev) => new Set(prev).add(ln.parentId!));
                  }
                }}
                style={{ left: ln.x, top: ln.y, width: ln.w, height: ln.h }}
                className="absolute flex cursor-pointer items-center justify-center rounded-xl bg-[#252b37] px-2 text-[11.5px] font-extrabold text-[#b8c4d8] transition hover:bg-[#313847] hover:text-white"
              >
                {moreLabel}
              </button>
            );
          }

          const node = ln.node!;
          const isRoot = node.ply === 0;

          if (isRoot) {
            return (
              <button
                key={ln.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isPanning) onSelectNode(node);
                }}
                style={{ left: ln.x, top: ln.y, width: ln.w, height: ln.h }}
                className={`absolute flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-extrabold transition ${
                  ln.isActive
                    ? 'bg-[#81b64c] text-white shadow-[0_2px_0_#5c8a31]'
                    : 'bg-[#262c38] text-[#cbd5e1] hover:bg-[#31394a] hover:text-white'
                }`}
              >
                <Home className="h-3.5 w-3.5 shrink-0 opacity-85" strokeWidth={2.4} />
                <span className="truncate">{node.label || t.explorer.startPosition}</span>
              </button>
            );
          }

          const isWhiteMove = node.ply % 2 === 1;
          const moveNum = Math.ceil(node.ply / 2);
          const numPrefix = isWhiteMove ? `${moveNum}.` : `${moveNum}...`;
          const parsed = parseSingleMoveSan(node.san, isWhiteMove ? 'white' : 'black');
          const piece = parsed?.piece ?? 'p';
          const moveBody = parsed?.displayBody ?? node.san;
          const sanText = formatPlySan(node.ply, node.san);
          const nonBookRating = node.rating && node.rating !== 'book' ? node.rating : undefined;
          const tooltipText = node.label ? `${sanText} — ${node.label}` : sanText;

          return (
            <button
              key={ln.id}
              type="button"
              title={tooltipText}
              onMouseEnter={() => onHoverNode?.(node)}
              onMouseLeave={() => onHoverNode?.(null)}
              onClick={(e) => {
                e.stopPropagation();
                onHoverNode?.(null);
                if (!isPanning) onSelectNode(node);
              }}
              style={{ left: ln.x, top: ln.y, width: ln.w, height: ln.h }}
              className={`group absolute flex cursor-pointer flex-col justify-center overflow-hidden rounded-xl px-2 text-left transition ${
                ln.isActive
                  ? node.isTemp
                    ? 'z-10 bg-[#3d331d] text-[#ffe184] shadow-[0_2px_0_#211b0f]'
                    : 'z-10 bg-[#81b64c] text-white shadow-[0_2px_0_#5c8a31]'
                  : node.isTemp
                    ? 'bg-[#332d1e] text-[#f7d875] hover:bg-[#3e3623]'
                    : ln.isOnPath
                      ? 'bg-[#343c4e] text-white hover:bg-[#3d465b]'
                      : 'bg-[#262c38] text-[#e2e8f2] hover:bg-[#31394a] hover:text-white'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1">
                  <span
                    className={`shrink-0 font-mono text-[10.5px] font-bold leading-none ${
                      ln.isActive && !node.isTemp ? 'text-white/85' : 'text-[#8c98ae]'
                    }`}
                  >
                    {numPrefix}
                  </span>

                  {/* Crisp chess piece figure tile (White vs Black piece, zero dots!) */}
                  <span
                    className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] ${
                      isWhiteMove
                        ? 'bg-[#eef2f7] text-[#181c24]'
                        : 'bg-[#141821] text-[#f1f5f9]'
                    }`}
                    aria-hidden="true"
                  >
                    <PieceGlyph piece={piece} size={13} />
                  </span>

                  <span className="truncate font-mono text-[12px] font-extrabold leading-none text-current">
                    {moveBody}
                  </span>
                </div>

                <span className="flex shrink-0 items-center gap-0.5">
                  {nonBookRating && <MoveRatingBadge rating={nonBookRating} size="xs" />}
                  {ln.isMainLine && !node.isTemp && ln.hasSiblings && (
                    <Star
                      className={`h-2.5 w-2.5 ${
                        ln.isActive ? 'fill-white text-white' : 'fill-[#f7c631] text-[#f7c631]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  {node.isCompleted && (
                    <Check
                      className={`h-2.5 w-2.5 ${ln.isActive ? 'text-white' : 'text-[#81b64c]'}`}
                      strokeWidth={3}
                    />
                  )}
                </span>
              </div>

              {/* In fullscreen mode, show clean 1-line variation/opening label */}
              {expanded && node.label && (
                <span
                  className={`mt-0.5 w-full truncate text-[10px] font-bold leading-tight ${
                    ln.isActive && !node.isTemp ? 'text-white/85' : 'text-[#98a4b8]'
                  }`}
                >
                  {node.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
