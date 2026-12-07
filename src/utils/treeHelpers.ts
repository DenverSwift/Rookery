import type { MoveRating, MoveTreeNode, OpeningStep } from '../types/chess';

export interface ActivePathItem {
  id: string;
  san: string;
  uci: string;
  fen: string;
  ply: number;
  isTemp?: boolean;
  rating?: MoveRating;
  label?: string;
}

/**
 * Finds the path of MoveTreeNodes from top-level roots down to targetNodeId.
 */
export function findNodePathById(roots: MoveTreeNode[], targetId: string): MoveTreeNode[] | null {
  for (const node of roots) {
    if (node.id === targetId) return [node];
    if (node.children.length) {
      const sub = findNodePathById(node.children, targetId);
      if (sub) return [node, ...sub];
    }
  }
  return null;
}

/**
 * Finds a direct child matching a UCI move (either inside `roots` when parentId is null,
 * or inside `parentNode.children`).
 */
export function findChildByUci(
  roots: MoveTreeNode[],
  parentId: string | null,
  uci: string,
): MoveTreeNode | null {
  if (!parentId) {
    return roots.find((n) => n.uci === uci) ?? null;
  }
  const path = findNodePathById(roots, parentId);
  const parent = path?.[path.length - 1];
  if (!parent) return null;
  return parent.children.find((n) => n.uci === uci) ?? null;
}

/**
 * Walks a MoveTreeNode forest following an exact sequence of UCI moves.
 * Returns the final matched node, or null if any move in the prefix is missing.
 */
export function findNodeByUciPath(roots: MoveTreeNode[], uciPath: string[]): MoveTreeNode | null {
  if (!uciPath.length) return null;
  let list = roots;
  let current: MoveTreeNode | null = null;
  for (const uci of uciPath) {
    const found = list.find((n) => n.uci === uci);
    if (!found) return null;
    current = found;
    list = found.children;
  }
  return current;
}

/**
 * Immutably appends a temporary (off-book) child node under `parentId` (or to `roots` if null).
 */
export function appendTempNode(
  roots: MoveTreeNode[],
  parentId: string | null,
  newNode: MoveTreeNode,
): MoveTreeNode[] {
  if (!parentId) {
    if (roots.some((n) => n.uci === newNode.uci)) return roots;
    return [...roots, newNode];
  }

  function mapNodes(list: MoveTreeNode[]): MoveTreeNode[] {
    return list.map((node) => {
      if (node.id === parentId) {
        if (node.children.some((c) => c.uci === newNode.uci)) return node;
        return { ...node, children: [...node.children, newNode] };
      }
      if (node.children.length) {
        return { ...node, children: mapNodes(node.children) };
      }
      return node;
    });
  }

  return mapNodes(roots);
}

/**
 * Immutably updates rating/evalCp on a node by ID.
 */
export function updateNodeRating(
  roots: MoveTreeNode[],
  nodeId: string,
  rating: MoveRating,
  evalCp: number | null,
): MoveTreeNode[] {
  function mapNodes(list: MoveTreeNode[]): MoveTreeNode[] {
    return list.map((node) => {
      if (node.id === nodeId) {
        return { ...node, rating, evalCp };
      }
      if (node.children.length) {
        return { ...node, children: mapNodes(node.children) };
      }
      return node;
    });
  }
  return mapNodes(roots);
}

/**
 * Immutably removes a node (and its subtree) by ID.
 */
export function removeNodeById(roots: MoveTreeNode[], targetId: string): MoveTreeNode[] {
  function filterNodes(list: MoveTreeNode[]): MoveTreeNode[] {
    const next: MoveTreeNode[] = [];
    for (const node of list) {
      if (node.id === targetId) continue;
      if (node.children.length) {
        next.push({ ...node, children: filterNodes(node.children) });
      } else {
        next.push(node);
      }
    }
    return next;
  }
  return filterNodes(roots);
}

/**
 * Collapses an unbranched linear chain starting from `start` into an array of consecutive nodes
 * so the UI renders straight lines horizontally instead of wasting vertical nesting.
 */
export function collectLinearChain(start: MoveTreeNode): {
  chain: MoveTreeNode[];
  tailChildren: MoveTreeNode[];
} {
  const chain: MoveTreeNode[] = [start];
  let curr = start;
  while (curr.children.length === 1 && !curr.label && chain.length < 5) {
    curr = curr.children[0];
    chain.push(curr);
  }
  return { chain, tailChildren: curr.children };
}

export function formatPlySan(ply: number, san: string): string {
  const moveNum = Math.ceil(ply / 2);
  return ply % 2 === 1 ? `${moveNum}. ${san}` : `${moveNum}...${san}`;
}

export function stepsToPgn(steps: Pick<OpeningStep, 'ply' | 'san'>[]): string {
  return steps
    .map((s, idx) => {
      const mvNo = Math.ceil(s.ply / 2);
      if (s.ply % 2 === 1) return `${mvNo}. ${s.san}`;
      return idx === 0 ? `${mvNo}...${s.san}` : s.san;
    })
    .join(' ');
}
