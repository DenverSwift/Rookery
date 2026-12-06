import { db, normalizeFenKey } from '../db/database';
import { INITIAL_FEN } from '../utils/chessHelpers';
import type { MoveTreeNode, OpeningFamilyTree, OpeningStep, OpeningVariation, Side, SrsCard } from '../types/chess';

const DAY_MS = 86_400_000;

/**
 * Extracts clean trainable lines (up to `maxLines`) from an OpeningVariation tree.
 * Prefers the richest (highest lineCount) main branches first.
 */
export function extractVariationLines(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  maxLines = 8,
): OpeningStep[][] {
  const lines: OpeningStep[][] = [];

  function walk(node: MoveTreeNode, path: OpeningStep[]) {
    if (lines.length >= maxLines) return;
    const nextPath = [...path, { san: node.san, uci: node.uci, fen: node.fen, ply: node.ply }];
    if (!node.children.length || nextPath.length >= 14) {
      lines.push(nextPath);
      return;
    }
    const sorted = [...node.children].sort((a, b) => (b.lineCount ?? 0) - (a.lineCount ?? 0));
    for (const child of sorted.slice(0, 3)) {
      walk(child, nextPath);
      if (lines.length >= maxLines) break;
    }
  }

  for (const top of variation.tree.slice(0, 4)) {
    walk(top, family.rootMoves);
    if (lines.length >= maxLines) break;
  }

  if (!lines.length && variation.baseMoves.length) {
    lines.push(variation.baseMoves);
  }
  return lines;
}

/**
 * Finds a complete OpeningStep[] line in `variation.tree` that matches `prefixUcis`
 * followed by `nextUci`, then follows the highest-lineCount continuation up to 14 plies.
 */
export function extractLineMatchingBranch(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  prefixUcis: string[],
  nextUci: string,
): OpeningStep[] | null {
  const rootUcis = family.rootMoves.map((m) => m.uci);
  const fullTarget = [...prefixUcis, nextUci];
  if (fullTarget.length <= rootUcis.length) return null;
  for (let i = 0; i < rootUcis.length; i++) {
    if (fullTarget[i] !== rootUcis[i]) return null;
  }

  const remaining = fullTarget.slice(rootUcis.length);
  let candidates = variation.tree;
  const path: OpeningStep[] = [...family.rootMoves];
  let matchedNode: MoveTreeNode | null = null;

  for (const uci of remaining) {
    const found = candidates.find((n) => n.uci === uci && !n.isTemp);
    if (!found) return null;
    path.push({ san: found.san, uci: found.uci, fen: found.fen, ply: found.ply });
    matchedNode = found;
    candidates = found.children;
  }

  let cur = matchedNode;
  while (cur && cur.children.length > 0 && path.length < 14) {
    const next = [...cur.children].sort((a, b) => (b.lineCount ?? 0) - (a.lineCount ?? 0))[0];
    if (!next || next.isTemp) break;
    path.push({ san: next.san, uci: next.uci, fen: next.fen, ply: next.ply });
    cur = next;
  }

  return path;
}

/**
 * Ensures SRS cards exist in IndexedDB for a chosen family + variation + player side.
 */
export async function ensureSrsCardsForVariation(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  side: Side,
): Promise<SrsCard[]> {
  const lines = extractVariationLines(family, variation, 6);
  const cards: SrsCard[] = [];
  const seenIds = new Set<string>();

  for (const line of lines) {
    let prevFen = INITIAL_FEN;
    for (let i = 0; i < line.length; i++) {
      const step = line[i];
      const stepSide: Side = step.ply % 2 === 1 ? 'white' : 'black';
      if (stepSide === side) {
        const id = `${family.id}::${variation.id}::${side}::${normalizeFenKey(prevFen)}`;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          const existing = await db.srsCards.get(id);
          if (existing) {
            cards.push(existing);
          } else {
            const fresh: SrsCard = {
              id,
              familyId: family.id,
              familyName: family.name,
              variationId: variation.id,
              variationName: variation.name,
              side,
              fen: prevFen,
              expectedUci: step.uci,
              expectedSan: step.san,
              lineMoves: line.slice(0, i + 1),
              ease: 2.5,
              intervalDays: 0,
              reps: 0,
              lapses: 0,
              dueAt: Date.now(),
              lastReviewedAt: null,
            };
            await db.srsCards.put(fresh);
            cards.push(fresh);
          }
        }
      }
      prevFen = step.fen;
    }
  }

  return cards;
}

/**
 * SM-2 / FSRS-inspired next interval update.
 */
export function computeNextSrsState(card: SrsCard, success: boolean, now = Date.now()): SrsCard {
  if (!success) {
    return {
      ...card,
      reps: 0,
      lapses: card.lapses + 1,
      ease: Math.max(1.3, Number((card.ease - 0.2).toFixed(2))),
      intervalDays: 0.01, // Re-queue shortly (~15 min)
      dueAt: now + 10 * 60_000,
      lastReviewedAt: now,
    };
  }

  const nextReps = card.reps + 1;
  let nextInterval: number;
  if (nextReps === 1) nextInterval = 1;
  else if (nextReps === 2) nextInterval = 3;
  else nextInterval = Math.round(card.intervalDays * card.ease);

  const nextEase = Math.min(3.0, Number((card.ease + 0.08).toFixed(2)));
  return {
    ...card,
    reps: nextReps,
    ease: nextEase,
    intervalDays: nextInterval,
    dueAt: now + nextInterval * DAY_MS,
    lastReviewedAt: now,
  };
}

export async function gradeSrsCard(card: SrsCard, success: boolean): Promise<SrsCard> {
  const updated = computeNextSrsState(card, success);
  await db.srsCards.put(updated);
  return updated;
}
