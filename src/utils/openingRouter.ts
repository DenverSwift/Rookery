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
 * Shared early move-order crossroads where multiple major opening families diverge deeper.
 * Free-board exploration from Move 1 must stay in the Root Opening Trie here rather than
 * jumping prematurely into a low-line-count or sub-defense family whose LCA happened to
 * collapse to this prefix (e.g. `rat-defense` on `1. e4`, `london-system` on `1. d4`,
 * `benoni-defense` on `1. d4 Nf6 2. c4`).
 */
const INTERMEDIATE_PREFIX_KEYS = new Set([
  'e2e4',
  'd2d4',
  'e2e4 e7e5',
  'e2e4 e7e5 g1f3',
  'd2d4 g8f6',
  'd2d4 g8f6 c2c4',
  'd2d4 g8f6 c2c4 e7e6',
  'd2d4 g8f6 c2c4 g7g6',
]);

/** Preferred umbrella label when a shared prefix node in the Root Opening Trie is displayed */
const PREFERRED_PREFIX_LABEL_FAMILIES: Record<string, string> = {
  e2e4: 'kings-pawn-game',
  d2d4: 'queens-pawn-game',
  'e2e4 e7e5': 'kings-pawn-opening',
  'e2e4 e7e5 g1f3': 'kings-knight-opening',
  'd2d4 g8f6': 'indian-defense',
};

const GENERIC_PREFIX_FAMILIES = new Set([
  'kings-pawn-opening',
  'kings-pawn-game',
  'kings-knight-opening',
  'queens-pawn-game',
  'indian-defense',
  'zukertort-opening',
]);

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
      const prefixKey = moves.uciMoves.slice(0, i + 1).join(' ');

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
        if (INTERMEDIATE_PREFIX_KEYS.has(prefixKey)) {
          // On shared crossroads, only label with the canonical umbrella family (never "Rat Defense" on 1. e4!)
          const preferredId = PREFERRED_PREFIX_LABEL_FAMILIES[prefixKey];
          if (preferredId && fam.id === preferredId) {
            node.familyId = fam.id;
            node.familyName = fam.name;
            node.label = fam.name;
          }
        } else if (!node.familyId || fam.featured) {
          // Prefer featured family label if two families share exact rootPgn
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
 * Avoids eagerly locking into shared crossroads (`1. e4`, `1. d4`, `1. e4 e5`, `1. d4 Nf6 2. c4`, etc.)
 * or non-featured prefixes when featured/multiple deeper openings continue below —
 * UNLESS `allowGenericWrapper` is true.
 */
export function findOpeningFamilyByMoves(
  families: OpeningFamilySummary[],
  uciMoves: string[],
  allowGenericWrapper = false,
): OpeningFamilySummary | null {
  if (!uciMoves.length) return null;
  const { parsed } = getRootOpeningData(families);
  const key = uciMoves.join(' ');

  if (!allowGenericWrapper && INTERMEDIATE_PREFIX_KEYS.has(key)) {
    return null;
  }

  const exactMatches = parsed.filter((p) => p.uciMoves.join(' ') === key);
  if (!exactMatches.length) return null;

  // Prefer featured non-generic opening
  const specific = exactMatches.find((m) => !GENERIC_PREFIX_FAMILIES.has(m.family.id));
  if (specific) {
    if (!allowGenericWrapper && !specific.family.featured) {
      const deeper = parsed.filter(
        (p) => p.uciMoves.length > uciMoves.length && p.uciMoves.slice(0, uciMoves.length).join(' ') === key,
      );
      if (deeper.some((d) => d.family.featured) || deeper.length >= 3) {
        return null;
      }
    }
    return specific.family;
  }
  if (allowGenericWrapper) return exactMatches[0].family;
  return null;
}

/**
 * Resolves a full UCI move sequence played while exploring inside an existing family
 * when the move isn't present in that family's own tree:
 * - transitions to another matching opening family (e.g. `1. e4 e5 2. f4` -> King's Gambit), or
 * - transitions to the shared Root Opening Trie (e.g. `1. e4 e5` from Rat Defense)
 * so genuine book theory is never misclassified as an off-book mistake.
 */
export function resolveCrossFamilyMove(
  families: OpeningFamilySummary[],
  fullUcis: string[],
  currentFamilyId?: string,
): { kind: 'family'; family: OpeningFamilySummary } | { kind: 'trie'; ucis: string[] } | null {
  if (!fullUcis.length) return null;
  const matched = findOpeningFamilyByMoves(families, fullUcis);
  if (matched && matched.id !== currentFamilyId) {
    return { kind: 'family', family: matched };
  }
  const { trie } = getRootOpeningData(families);
  if (findRootTrieNodeByMoves(trie, fullUcis)) {
    return { kind: 'trie', ucis: fullUcis };
  }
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
 * Summarizes the opening families reachable from a UCI move prefix on the Root Opening Trie.
 * Used to give honest umbrella labels (e.g. "Sicilian, Ruy Lopez, French…") and accurate
 * opening family counts for root candidate rows instead of cryptic wrapper names.
 */
export function getRootPrefixSummary(
  families: OpeningFamilySummary[],
  uciPrefix: string[],
): {
  familyCount: number;
  topFamilies: OpeningFamilySummary[];
  exactFamily: OpeningFamilySummary | null;
} {
  const { parsed } = getRootOpeningData(families);
  const matched: OpeningFamilySummary[] = [];

  for (const p of parsed) {
    if (p.uciMoves.length < uciPrefix.length) continue;
    let ok = true;
    for (let i = 0; i < uciPrefix.length; i++) {
      if (p.uciMoves[i] !== uciPrefix[i]) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push(p.family);
  }

  const exactFamily = findOpeningFamilyByMoves(families, uciPrefix);
  const specific = matched.filter((f) => !GENERIC_PREFIX_FAMILIES.has(f.id));
  const pool = specific.length > 0 ? specific : matched;

  return {
    familyCount: matched.length,
    topFamilies: pool.slice(0, 3),
    exactFamily,
  };
}

/**
 * Returns all opening families reachable from `uciPrefix` (sorted by featured & popularity),
 * excluding generic umbrella wrappers when concrete openings exist under that prefix.
 */
export function getMatchingFamiliesForPrefix(
  families: OpeningFamilySummary[],
  uciPrefix: string[],
): OpeningFamilySummary[] {
  const { parsed } = getRootOpeningData(families);
  const matched: OpeningFamilySummary[] = [];

  for (const p of parsed) {
    if (p.uciMoves.length < uciPrefix.length) continue;
    let ok = true;
    for (let i = 0; i < uciPrefix.length; i++) {
      if (p.uciMoves[i] !== uciPrefix[i]) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push(p.family);
  }

  const concrete = matched.filter((f) => !GENERIC_PREFIX_FAMILIES.has(f.id));
  return concrete.length > 0 ? concrete : matched;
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
