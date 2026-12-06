import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Crosshair, Maximize2, Minimize2, Minus, Plus, Star } from 'lucide-react';
import { MoveRatingBadge } from '../chess/MoveRatingBadge';
import { SideIcon } from '../chess/SideIcon';
import { formatPlySan } from '../../utils/treeHelpers';
import { useT } from '../../i18n/useT';
import type { MoveRating, Side } from '../../types/chess';

export interface GraphTreeNode {
  id: string;
  san: string;
  uci?: string;
  fen: string;
  ply: number;
  label?: string;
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
  compact?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
  className?: string;
}

interface LayoutNode {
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
}

interface LayoutEdge {
  id: string;
  from: LayoutNode;
  to: LayoutNode;
  isOnPath: boolean;
  isMainLine: boolean;
  isTemp: boolean;
  isMore: boolean;
}

const NODE_W = 140;
const NODE_H = 58;
const ROOT_W = 112;
const ROOT_H = 40;
const MORE_W = 54;
const MORE_H = 34;
const COL_GAP = 18;
const ROW_GAP = 36;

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
    };

    if (!node.children.length) return w;

    // Focus-Path expansion (ChessTree-style):
    // 1. Always expand along the user's active move spine (`isOnPath`)
    // 2. Always expand any node that contains active or custom temp descendants
    // 3. Optionally show 1 clean lookahead ply under the active node's Main Line child (on desktop)
    // 4. Never recursively explode unrelated non-active sibling subtrees!
    const hasImportantDescendant = node.children.some(
      (c) => c.isTemp || activePathIds.has(c.id) || c.id === activeNodeId,
    );
    const shouldExpand =
      isOnPath ||
      hasImportantDescendant ||
      expandedDepthNodes.has(node.id) ||
      (!compact && parentIsActive && isMainLine && node.children.length > 0);

    if (!shouldExpand) {
      // Keep non-active sibling cleanly folded as a clickable card (clicking jumps there & unfolds it!)
      return w;
    }

    const showAllSiblings = expandedParents.has(node.id);
    // Active node gets full next-move fanout (wider in fullscreen); ancestor forks stay lean so the spine stays readable
    const limit = isActive
      ? compact
        ? 3
        : wide
          ? 6
          : 4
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

    // Preview lookahead under a non-active main-line child shows at most 2 top replies (3 in fullscreen)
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
      // Preserve natural order (main-line book left, active/temp clearly visible without hiding them)
      const keepIds = new Set([...mustKeep.map((c) => c.id), ...topBook.map((c) => c.id)]);
      chosen = node.children.filter((c) => keepIds.has(c.id));
    }

    const hiddenSiblings = node.children.length - chosen.length;

    chosen.forEach((child, idx) => {
      const childWithMain: GraphTreeNode =
        child.isMainLine !== undefined
          ? child
          : {
              ...child,
              isMainLine: isMainLine && !child.isTemp && idx === 0,
            };
      w.children.push(visit(childWithMain, depth + 1, isMainLine, isActive));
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
      });
    }

    return w;
  };

  return visit(root, 0, true, false);
}

export function computeTopDownLayout(rootWrapper: VisibleWrapper): {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
} {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const rowStep = NODE_H + ROW_GAP;

  const getOwnSize = (w: VisibleWrapper) => {
    const isRoot = w.depth === 0 && w.kind === 'move';
    return {
      width: w.kind === 'more' ? MORE_W : isRoot ? ROOT_W : NODE_W,
      height: w.kind === 'more' ? MORE_H : isRoot ? ROOT_H : NODE_H,
    };
  };

  // Pass 1 (bottom-up): compute exact non-overlapping subtree widths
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
      if (i > 0) childrenSum += COL_GAP;
    }
    const total = Math.max(width, childrenSum);
    subtreeWidths.set(w, total);
    return total;
  };
  measure(rootWrapper);

  // Pass 2 (top-down): place every subtree inside its disjoint horizontal slice
  const place = (w: VisibleWrapper, leftX: number): LayoutNode => {
    const { width, height } = getOwnSize(w);
    const totalW = subtreeWidths.get(w) ?? width;
    const y = w.depth * rowStep;

    const childLayouts: LayoutNode[] = [];
    let centerX = leftX + totalW / 2;

    if (w.children.length > 0) {
      let childrenTotal = 0;
      for (let i = 0; i < w.children.length; i++) {
        childrenTotal += subtreeWidths.get(w.children[i]) ?? NODE_W;
        if (i > 0) childrenTotal += COL_GAP;
      }
      let cursorX = leftX + (totalW - childrenTotal) / 2;
      for (const ch of w.children) {
        const chW = subtreeWidths.get(ch) ?? NODE_W;
        childLayouts.push(place(ch, cursorX));
        cursorX += chW + COL_GAP;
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
  perspective,
  onSelectNode,
  compact = false,
  expanded = false,
  onToggleExpand,
  className = '',
}: OpeningGraphTreeProps) {
  const t = useT();
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());
  const [expandedDepthNodes, setExpandedDepthNodes] = useState<Set<string>>(new Set());
  const [camera, setCamera] = useState({ x: 0, y: 24, scale: compact ? 0.9 : 1 });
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

  // Reset expansions when root opening changes
  useEffect(() => {
    setExpandedParents(new Set());
    setExpandedDepthNodes(new Set());
  }, [root.id]);

  const { nodes, edges } = useMemo(() => {
    const hierarchy = buildVisibleHierarchy(
      root,
      activeNodeId,
      activePathIds,
      expandedParents,
      expandedDepthNodes,
      compact,
      expanded,
    );
    return computeTopDownLayout(hierarchy);
  }, [activeNodeId, activePathIds, compact, expanded, expandedDepthNodes, expandedParents, root]);

  // Smoothly center camera on active node (frames children below when present, or recent chain above when leaf)
  const focusActiveNode = useCallback(
    (scaleOverride?: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const target = nodes.find((n) => n.isActive) ?? nodes.find((n) => n.depth === 0) ?? nodes[0];
      if (!target) return;

      const rect = vp.getBoundingClientRect();
      const s = scaleOverride ?? camera.scale;
      const targetCenterX = target.x + target.w / 2;
      const targetCenterY = target.y + target.h / 2;
      const hasVisibleChildren = edges.some((e) => e.from.id === target.id);
      const nextX = rect.width / 2 - targetCenterX * s;
      // Place active node higher (38%) when showing candidate replies below, or lower (66%) at tip of a custom line
      const anchorRatio = hasVisibleChildren ? 0.38 : 0.66;
      const nextY = Math.min(rect.height * anchorRatio - targetCenterY * s, 28);
      setCamera({ x: nextX, y: nextY, scale: s });
    },
    [camera.scale, edges, nodes],
  );

  // Auto-focus whenever activeNodeId, opening root, expand toggle, or visible node count changes
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      focusActiveNode();
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNodeId, root.id, expanded, nodes.length]);

  // Miro / Figma touchpad & mouse wheel controls:
  //  - 2-finger touchpad swipe (or plain wheel): 1:1 smooth pan (deltaX, deltaY)
  //  - Touchpad pinch-to-zoom (ctrlKey/metaKey) or Ctrl+Wheel: smooth exponential zoom around cursor
  //  - Shift+Wheel: horizontal pan on discrete mouse wheels
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      // Disable CSS easing during active wheel gestures so 60Hz trackpad pan/pinch feels 1:1 instant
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
        // Pinch-to-zoom on touchpad or Ctrl+Wheel -> smooth exponential zoom around cursor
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
        // 2-finger trackpad swipe (all directions) or mouse scroll -> Miro-style pan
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
    // Allow clicking buttons directly without starting pan unless dragged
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
        backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
        backgroundSize: '22px 22px',
        backgroundPosition: `${camera.x}px ${camera.y}px`,
      }}
    >
      {/* Floating Zoom & Focus Controls */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 rounded-xl bg-[#202530] p-1 shadow-[0_8px_22px_rgba(0,0,0,0.48)]">
        <button
          type="button"
          data-toolbar="true"
          onClick={() => zoomBy(-0.15)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#b7c2d4] hover:bg-[#2e3442] hover:text-white"
          title="-"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={2.8} />
        </button>
        <span className="min-w-[38px] text-center font-mono text-[11px] font-black text-[#98a4b8]">
          {Math.round(camera.scale * 100)}%
        </span>
        <button
          type="button"
          data-toolbar="true"
          onClick={() => zoomBy(0.15)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#b7c2d4] hover:bg-[#2e3442] hover:text-white"
          title="+"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
        </button>
        <span className="mx-0.5 h-4 w-px bg-white/10" />
        <button
          type="button"
          data-toolbar="true"
          onClick={() => focusActiveNode(compact ? 0.9 : 1)}
          className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-black text-[#dce4f0] hover:bg-[#2e3442] hover:text-white"
          title={t.explorer.focusActive}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t.explorer.focusActive}</span>
        </button>
        {onToggleExpand && (
          <button
            type="button"
            data-toolbar="true"
            onClick={onToggleExpand}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#b7c2d4] hover:bg-[#2e3442] hover:text-white"
            title={expanded ? t.explorer.collapseGraph : t.explorer.expandGraph}
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* World Canvas (Transformed via Camera) */}
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
          transition: isPanning || isWheelActive ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Vertical Top-Down SVG Bezier Edges */}
        <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width="1" height="1">
          {edges.map((edge) => {
            const x1 = edge.from.x + edge.from.w / 2;
            const y1 = edge.from.y + edge.from.h;
            const x2 = edge.to.x + edge.to.w / 2;
            const y2 = edge.to.y;
            const midY = (y1 + y2) / 2;
            const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

            let stroke = '#475569';
            let strokeWidth = 2;
            let dash: string | undefined;

            if (edge.isMore) {
              stroke = '#3b4456';
              strokeWidth = 1.6;
              dash = '4 4';
            } else if (edge.isTemp) {
              stroke = '#ffa459';
              strokeWidth = edge.isOnPath ? 3.0 : 2.0;
              dash = '6 4';
            } else if (edge.isOnPath) {
              stroke = '#cbd5e1';
              strokeWidth = 3.2;
            } else if (edge.isMainLine) {
              stroke = '#c9a24b';
              strokeWidth = 2.4;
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
                opacity={edge.isOnPath ? 1 : edge.isMainLine ? 0.85 : 0.65}
              />
            );
          })}
        </svg>

        {/* Interactive Graph Nodes */}
        {nodes.map((ln) => {
          if (ln.kind === 'more' && ln.parentId) {
            const isDepthMore = ln.id.startsWith('more-depth-');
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
                style={{
                  left: ln.x,
                  top: ln.y,
                  width: ln.w,
                  height: ln.h,
                }}
                className="absolute flex cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-[#5c6880] bg-[#242934] font-mono text-xs font-black text-[#dce4f0] shadow-md transition hover:scale-105 hover:border-white/70 hover:bg-[#2e3442] hover:text-white"
              >
                +{ln.hiddenCount}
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
                className={`absolute flex cursor-pointer items-center justify-center gap-1.5 rounded-full border-2 px-3 text-xs font-black transition ${
                  ln.isActive
                    ? 'border-white/85 bg-[#313847] text-white shadow-[0_6px_18px_rgba(0,0,0,0.48)]'
                    : 'border-transparent bg-[#282e3b] text-[#dce4f0] hover:bg-[#323949] hover:text-white'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-[#cbd5e1]" />
                <span className="truncate">{node.label || t.explorer.startPosition}</span>
              </button>
            );
          }

          const moverSide: Side = node.ply % 2 === 1 ? 'white' : 'black';
          const isMyMove = moverSide === perspective;
          const badgeRating = node.rating ?? (node.isTemp ? undefined : 'book');

          // Top semantic accent strip: Green = My Move | Blue = Opponent Move | Orange = Custom Temp
          const topStripColor = node.isTemp ? '#ffa459' : isMyMove ? '#81b64c' : '#4aa3ff';

          return (
            <button
              key={ln.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isPanning) onSelectNode(node);
              }}
              style={{ left: ln.x, top: ln.y, width: ln.w, height: ln.h }}
              className={`group absolute flex cursor-pointer flex-col justify-between overflow-hidden rounded-xl border-2 px-2 pt-2 pb-1.5 text-left transition ${
                ln.isActive
                  ? 'z-10 border-white/85 bg-[#32394a] text-white shadow-[0_8px_22px_rgba(0,0,0,0.52)]'
                  : node.isTemp
                    ? 'border-dashed border-[#ffa459]/75 bg-[#2a2630] text-white hover:bg-[#342e3b]'
                    : ln.isOnPath
                      ? 'border-[#5c6880] bg-[#2a3140] text-white shadow-md'
                      : ln.isMainLine
                        ? 'border-[#c9a24b]/45 bg-[#272c38] text-white shadow-sm hover:border-[#f7c631]'
                        : 'border-transparent bg-[#262c38] text-[#dce4f0] hover:bg-[#313847]'
              }`}
            >
              {/* Role Color Accent Strip */}
              <span
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px]"
                style={{ backgroundColor: topStripColor }}
              />

              {/* Top micro-row: Role tag + Main-line Star / Completed Check */}
              <div className="flex w-full items-center justify-between gap-1">
                <span
                  className="truncate text-[9.5px] font-black uppercase tracking-wide"
                  style={{
                    color: node.isTemp ? '#ffbe85' : isMyMove ? '#a6e068' : '#7ec1ff',
                  }}
                >
                  {node.isTemp
                    ? t.explorer.tempBranch
                    : isMyMove
                      ? t.explorer.yourMove
                      : t.explorer.opponentMove}
                </span>

                <span className="flex shrink-0 items-center gap-0.5">
                  {ln.isMainLine && !node.isTemp && (
                    <Star className="h-3 w-3 fill-[#f7c631] text-[#f7c631]" aria-label={t.explorer.mainLine} />
                  )}
                  {node.isCompleted && <Check className="h-3 w-3 text-[#81b64c]" strokeWidth={3.2} />}
                </span>
              </div>

              {/* Center row: SideIcon + SAN move + Rating badge */}
              <div className="flex w-full items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1">
                  <SideIcon side={moverSide} size="sm" className="!h-3.5 !w-3.5" />
                  <span className="truncate font-mono text-[13px] font-black leading-none text-white">
                    {formatPlySan(node.ply, node.san)}
                  </span>
                </div>
                {badgeRating && <MoveRatingBadge rating={badgeRating} size="xs" />}
              </div>

              {/* Optional sub-label (opening or variation name) */}
              {node.label && (
                <span className="w-full truncate text-[9.5px] font-extrabold leading-tight text-[#a8b3c7]">
                  {node.label}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Compact Semantic Legend */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-2 z-20 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl bg-[#181c24] px-2.5 py-1 text-[10.5px] font-extrabold text-[#a8b3c7] shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
        <span className="inline-flex items-center gap-1">
          <Star className="h-3 w-3 fill-[#f7c631] text-[#f7c631]" />
          <span>{t.explorer.mainLine}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#81b64c]" />
          <span>{t.explorer.yourMove}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#4aa3ff]" />
          <span>{t.explorer.opponentMove}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-0.5 w-3 border-t-2 border-dashed border-[#ffa459]" />
          <span>{t.explorer.tempBranch}</span>
        </span>
      </div>
    </div>
  );
}
