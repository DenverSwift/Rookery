import { Chess } from 'chess.js';
import { INITIAL_FEN } from './chessHelpers';
import type { MoveTreeNode, OpeningFamilySummary } from '../types/chess';

export interface ParsedFamilyPath {
  family: OpeningFamilySummary;
  uciMoves: string[];
  sanMoves: string[];
  fens: string[];
}

export interface RootTrieNode extends MoveTreeNode {
  /** Opening family triggered directly at this node (if any) */
  familyId?: string;
  familyName?: string;
  /** Number of featured / total families under this subtree (for ordering main lines) */
  weight: number;
  children: RootTrieNode[];
}

function parsePgnToMoves(pgn: string): { uciMoves: string[]; sanMoves: string[]; fens: string[] } | null {
  const tokens = pgn
    .replace(/\d+\.+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!tokens.length) return null;

  const chess = new Chess();
  const uciMoves: string[] = [];
  const sanMoves: string[] = [];
  const fens: string[] = [];

  for (const tok of tokens) {
    try {
      const m = chess.move(tok);
      if (!m) return null;
      uciMoves.push(`${m.from}${m.to}${m.promotion ?? ''}`);
      sanMoves.push(m.san);
      fens.push(chess.fen());
    } catch {
      return null;
    }
  }
  return { uciMoves, sanMoves, fens };
}

let cachedIndexRef: OpeningFamilySummary[] | null = null;
let cachedParsed: ParsedFamilyPath[] = [];
let cachedTrie: RootTrieNode[] = [];

/**
 * Parses all 108 opening families into move paths and constructs a single
 * unified Root Opening Trie starting from INITIAL_FEN (move 1).
 */
export function getRootOpeningData(families: OpeningFamilySummary[]): {
  parsed: ParsedFamilyPath[];
  trie: RootTrieNode[];
} {
  if (cachedIndexRef === families && cachedTrie.length > 0) {
    return { parsed: cachedParsed, trie: cachedTrie };
  }

  const parsed: ParsedFamilyPath[] = [];
  const rootChildren: RootTrieNode[] = [];

  // Prioritize featured & popular openings so main lines sit cleanly at the center/front
  const ordered = [...families].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    if (b.popularity !== a.popularity) return b.popularity - a.popularity;
    return b.lineCount - a.lineCount;
  });

  for (const fam of ordered) {
    const moves = parsePgnToMoves(fam.rootPgn);
    if (!moves) continue;
    parsed.push({ family: fam, ...moves });

    const weightBoost = (fam.featured ? 1000 : 100) + fam.lineCount;
    let level = rootChildren;

    for (let i = 0; i < moves.uciMoves.length; i++) {
      const uci = moves.uciMoves[i];
      const san = moves.sanMoves[i];
      const fen = moves.fens[i];
      const ply = i + 1;
      const isTerminal = i === moves.uciMoves.length - 1;

      let node = level.find((n) => n.uci === uci);
      if (!node) {
        node = {
          id: `root-trie-${moves.uciMoves.slice(0, i + 1).join('_')}`,
          san,
          uci,
          fen,
          ply,
          rating: 'book',
          lineCount: fam.lineCount,
          weight: weightBoost,
          children: [],
        };
        level.push(node);
      } else {
        node.weight += weightBoost;
        node.lineCount = (node.lineCount ?? 0) + fam.lineCount;
      }

      if (isTerminal) {
        // Prefer featured family label if two families share exact rootPgn
        if (!node.familyId || fam.featured) {
          node.familyId = fam.id;
          node.familyName = fam.name;
          node.label = fam.name;
        }
      }

      level = node.children;
    }
  }

  const sortRecursive = (nodes: RootTrieNode[]) => {
    nodes.sort((a, b) => b.weight - a.weight);
    for (const n of nodes) {
      if (n.children.length) sortRecursive(n.children);
    }
  };
  sortRecursive(rootChildren);

  cachedIndexRef = families;
  cachedParsed = parsed;
  cachedTrie = rootChildren;
  return { parsed, trie: rootChildren };
}

/**
 * Finds the exact opening family matching the played UCI move sequence from INITIAL_FEN.
 * Avoids eagerly locking into ultra-generic 2-ply wrappers like "King's Pawn Game (1. e4 e5)"
 * when popular sub-openings (Ruy Lopez, Italian, King's Gambit...) continue deeper —
 * UNLESS `allowGenericWrapper` is true.
 */
const GENERIC_PREFIX_FAMILIES = new Set([
  'kings-pawn-opening',
  'kings-pawn-game',
  'kings-knight-opening',
  'queens-pawn-game',
  'indian-defense',
  'zukertort-opening',
]);

export function findOpeningFamilyByMoves(
  families: OpeningFamilySummary[],
  uciMoves: string[],
  allowGenericWrapper = false,
): OpeningFamilySummary | null {
  if (!uciMoves.length) return null;
  const { parsed } = getRootOpeningData(families);
  const key = uciMoves.join(' ');

  const exactMatches = parsed.filter((p) => p.uciMoves.join(' ') === key);
  if (!exactMatches.length) return null;

  // Prefer featured non-generic opening
  const specific = exactMatches.find((m) => !GENERIC_PREFIX_FAMILIES.has(m.family.id));
  if (specific) return specific.family;
  if (allowGenericWrapper) return exactMatches[0].family;
  return null;
}

/**
 * Checks whether any opening family in the 108-family catalog starts with `uciMoves`
 * and continues deeper (so free-board navigation should keep exploring down the trie).
 */
export function hasDeeperOpeningsFromMoves(
  families: OpeningFamilySummary[],
  uciMoves: string[],
): boolean {
  const { parsed } = getRootOpeningData(families);
  const prefix = uciMoves.join(' ');
  return parsed.some((p) => {
    if (p.uciMoves.length <= uciMoves.length) return false;
    if (!uciMoves.length) return true;
    return p.uciMoves.slice(0, uciMoves.length).join(' ') === prefix;
  });
}

/**
 * Finds the trie node corresponding to a move sequence from INITIAL_FEN.
 */
export function findRootTrieNodeByMoves(
  trie: RootTrieNode[],
  uciMoves: string[],
): RootTrieNode | null {
  let level = trie;
  let current: RootTrieNode | null = null;
  for (const uci of uciMoves) {
    const found = level.find((n) => n.uci === uci);
    if (!found) return null;
    current = found;
    level = found.children;
  }
  return current;
}

/**
 * Replays UCI moves from INITIAL_FEN and returns the resulting FEN + SAN list.
 */
export function replayMovesFromStart(uciMoves: string[]): {
  fen: string;
  steps: Array<{ ply: number; uci: string; san: string; fen: string }>;
} {
  const chess = new Chess(INITIAL_FEN);
  const steps: Array<{ ply: number; uci: string; san: string; fen: string }> = [];
  for (let i = 0; i < uciMoves.length; i++) {
    const uci = uciMoves[i];
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length >= 5 ? uci[4] : undefined,
    });
    if (!m) break;
    steps.push({ ply: i + 1, uci, san: m.san, fen: chess.fen() });
  }
  return { fen: chess.fen(), steps };
}
