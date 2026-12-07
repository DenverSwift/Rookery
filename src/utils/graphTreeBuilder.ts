import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { INITIAL_FEN } from './chessHelpers';
import type { GraphTreeNode } from '../components/explorer/OpeningGraphTree';
import type { Lang, MoveRating, MoveTreeNode, OpeningFamilyTree } from '../types/chess';

interface MergeAcc {
  id: string;
  san: string;
  uci: string;
  fen: string;
  ply: number;
  lineCount: number;
  isTemp: boolean;
  isMainLine: boolean;
  rating?: MoveRating;
  explicitLabel?: string;
  fallbackVarLabel?: string;
  variationIds: Set<string>;
  bestVarId: string;
  bestVarLineCount: number;
  bestNode: MoveTreeNode;
  isActiveVarMatch: boolean;
  childrenByUci: Map<string, MergeAcc>;
}

export interface MergedFamilyGraph {
  graphRoot: GraphTreeNode;
  graphActiveId: string;
  graphActivePathIds: Set<string>;
}

/**
 * Merges all variations of an OpeningFamilyTree (plus any temporary off-book user branches)
 * into a single deduplicated Move Trie with globally unique canonical IDs (`g:<uciPath>`).
 *
 * Prevents:
 *  - Duplicate sibling cards (e.g. 12 separate `2. Nf3` nodes in Sicilian Defense)
 *  - Colliding local node IDs (`n_1`, `n_2`) across different variations
 *  - Highlighting the wrong variation when exploring off-book branches
 */
export function buildMergedFamilyGraph(params: {
  family: OpeningFamilyTree;
  workingTrees: Record<string, MoveTreeNode[]>;
  activeVarId: string | null;
  activeNodePath: MoveTreeNode[];
  restrictToVarId?: string | null;
  lang: Lang;
  startLabel: string;
}): MergedFamilyGraph {
  const { family, workingTrees, activeVarId, activeNodePath, restrictToVarId, lang, startLabel } = params;

  const pathSet = new Set<string>(['graph-start']);

  const startNode: GraphTreeNode = {
    id: 'graph-start',
    san: 'Start',
    fen: INITIAL_FEN,
    ply: 0,
    label: startLabel,
    isMainLine: true,
    meta: { kind: 'start' },
    children: [],
  };

  // Build rootMoves trunk (Start -> 1. e4 -> 1...c5 ...)
  let trunkTail = startNode;
  const rootUcis: string[] = [];
  for (let i = 0; i < family.rootMoves.length; i++) {
    const rm = family.rootMoves[i];
    rootUcis.push(rm.uci);
    const isLastRoot = i === family.rootMoves.length - 1;
    const trunkId = `root-${rm.ply}`;
    pathSet.add(trunkId);

    const node: GraphTreeNode = {
      id: trunkId,
      san: rm.san,
      uci: rm.uci,
      fen: rm.fen,
      ply: rm.ply,
      label: isLastRoot ? localizeOpeningName(family.id, family.name, lang) : undefined,
      rating: 'book',
      isMainLine: true,
      meta: { kind: 'root-move', ucis: [...rootUcis], isLastRoot },
      children: [],
    };
    trunkTail.children = [node];
    trunkTail = node;
  }

  // Exact canonical IDs along the user's current active branch path
  const activeStepKeyByDepth = new Set<string>();
  const activePrefixUcis = [...rootUcis];
  let graphActiveId = trunkTail.id;
  for (const step of activeNodePath) {
    activePrefixUcis.push(step.uci);
    const cid = `g:${activePrefixUcis.join('>')}`;
    activeStepKeyByDepth.add(cid);
    pathSet.add(cid);
    graphActiveId = cid;
  }

  const mainVarId = family.variations[0]?.id ?? null;
  const varsToShow = restrictToVarId
    ? family.variations.filter((v) => v.id === restrictToVarId)
    : family.variations;

  const rootChildrenMap = new Map<string, MergeAcc>();

  const mergeNodeList = (
    nodes: MoveTreeNode[],
    targetMap: Map<string, MergeAcc>,
    parentUcis: string[],
    variationId: string,
    variationName: string,
    isMainVar: boolean,
    isTopLevel: boolean,
    parentMainLine: boolean,
  ) => {
    nodes.forEach((n, idx) => {
      const nextUcis = [...parentUcis, n.uci];
      const cid = `g:${nextUcis.join('>')}`;
      const isNodeMain =
        parentMainLine && !n.isTemp && (isTopLevel ? isMainVar && idx === 0 : idx === 0);
      const nodeCount = n.lineCount ?? (n.isTemp ? 0 : 1);
      const isActiveExact = variationId === activeVarId && activeStepKeyByDepth.has(cid);

      let acc = targetMap.get(n.uci);
      if (!acc) {
        acc = {
          id: cid,
          san: n.san,
          uci: n.uci,
          fen: n.fen,
          ply: n.ply,
          lineCount: nodeCount,
          isTemp: Boolean(n.isTemp),
          isMainLine: isNodeMain,
          rating: n.rating ?? (n.isTemp ? undefined : 'book'),
          explicitLabel: n.label ? localizeVariationName(n.label, lang) : undefined,
          fallbackVarLabel: isTopLevel ? localizeVariationName(variationName, lang) : undefined,
          variationIds: new Set([variationId]),
          bestVarId: variationId,
          bestVarLineCount: nodeCount,
          bestNode: n,
          isActiveVarMatch: isActiveExact,
          childrenByUci: new Map(),
        };
        targetMap.set(n.uci, acc);
      } else {
        acc.lineCount += nodeCount;
        acc.variationIds.add(variationId);
        // Book always beats temp if both exist on the same move
        if (!n.isTemp) {
          acc.isTemp = false;
          if (!acc.rating) acc.rating = 'book';
        }
        if (isNodeMain) acc.isMainLine = true;
        if (n.rating && (n.isTemp || !acc.rating || acc.rating === 'book')) {
          acc.rating = n.rating;
        }
        if (!acc.explicitLabel && n.label) {
          acc.explicitLabel = localizeVariationName(n.label, lang);
        }
        // Prefer the active variation's node if we are currently inside it, otherwise richest branch
        if (isActiveExact || (!acc.isActiveVarMatch && nodeCount > acc.bestVarLineCount)) {
          acc.bestVarId = variationId;
          acc.bestVarLineCount = nodeCount;
          acc.bestNode = n;
          if (isActiveExact) acc.isActiveVarMatch = true;
        }
      }

      if (n.children.length > 0) {
        mergeNodeList(
          n.children,
          acc.childrenByUci,
          nextUcis,
          variationId,
          variationName,
          isMainVar,
          false,
          isNodeMain,
        );
      }
    });
  };

  for (const v of varsToShow) {
    const roots = workingTrees[v.id] ?? v.tree;
    mergeNodeList(roots, rootChildrenMap, rootUcis, v.id, v.name, v.id === mainVarId, true, true);
  }

  const materialize = (map: Map<string, MergeAcc>): GraphTreeNode[] => {
    const list = [...map.values()];
    // Sort: book continuations by popularity (lineCount desc), with main line first, temp branches preserved
    list.sort((a, b) => {
      if (a.isTemp !== b.isTemp) return a.isTemp ? 1 : -1;
      if (a.isMainLine !== b.isMainLine) return a.isMainLine ? -1 : 1;
      return b.lineCount - a.lineCount;
    });

    return list.map((acc) => {
      // Only attach variation fallback label if this node belongs exclusively to one variation
      const label =
        acc.explicitLabel ?? (acc.variationIds.size === 1 ? acc.fallbackVarLabel : undefined);
      return {
        id: acc.id,
        san: acc.san,
        uci: acc.uci,
        fen: acc.fen,
        ply: acc.ply,
        label,
        lineCount: acc.lineCount,
        rating: acc.rating ?? (acc.isTemp ? undefined : 'book'),
        isTemp: acc.isTemp,
        isMainLine: acc.isMainLine && !acc.isTemp,
        meta: { kind: 'branch', variationId: acc.bestVarId, node: acc.bestNode },
        children: materialize(acc.childrenByUci),
      };
    });
  };

  trunkTail.children = materialize(rootChildrenMap);

  return {
    graphRoot: startNode,
    graphActiveId,
    graphActivePathIds: pathSet,
  };
}
