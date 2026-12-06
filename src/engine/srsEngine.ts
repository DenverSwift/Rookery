import { db, normalizeFenKey } from '../db/database';
import { getCuratedRepertoireLines, type TrainingLine } from '../data/repertoireLines';
import { localizeVariationName } from '../i18n/openingNames';
import { INITIAL_FEN } from '../utils/chessHelpers';
import { formatPlySan } from '../utils/treeHelpers';
import type {
  Lang,
  MoveTreeNode,
  OpeningFamilyTree,
  OpeningStep,
  OpeningVariation,
  Side,
  SrsCard,
} from '../types/chess';

const DAY_MS = 86_400_000;
const MAX_AUTO_LINE_PLIES = 28;

interface AnnotatedStep extends OpeningStep {
  label?: string;
}

function getSubtreeDepth(node: MoveTreeNode, maxWalk = 24): number {
  if (maxWalk <= 0 || !node.children.length) return 1;
  let best = 0;
  for (const ch of node.children) {
    if (ch.isTemp) continue;
    const d = getSubtreeDepth(ch, maxWalk - 1);
    if (d > best) best = d;
  }
  return 1 + best;
}

function scorePlayerNode(node: MoveTreeNode): number {
  const depth = getSubtreeDepth(node);
  const count = node.lineCount ?? 1;
  // Prefer rich, deep main continuations over shallow dead-end stubs while respecting popularity
  return count * 12 + Math.min(depth, 16) * 8;
}

function trimTrailingOpponentMove(path: AnnotatedStep[], side: Side, minLen: number): AnnotatedStep[] {
  if (path.length <= minLen) return path;
  const last = path[path.length - 1];
  const lastSide: Side = last.ply % 2 === 1 ? 'white' : 'black';
  if (lastSide !== side && path.length - 1 >= minLen) {
    return path.slice(0, -1);
  }
  return path;
}

function countPlayerMovesAfter(path: AnnotatedStep[], fromIdx: number, side: Side): number {
  let count = 0;
  for (let i = fromIdx; i < path.length; i++) {
    const stepSide: Side = path[i].ply % 2 === 1 ? 'white' : 'black';
    if (stepSide === side) count += 1;
  }
  return count;
}

function pickDeepestUniqueLabel(
  path: AnnotatedStep[],
  variationName: string,
  forkPly: number,
): string {
  const baseLower = variationName.trim().toLowerCase();
  // Prefer a label appearing at or after the fork point
  for (let i = path.length - 1; i >= Math.max(0, forkPly); i--) {
    const lbl = path[i].label?.trim();
    if (lbl && lbl.toLowerCase() !== baseLower) return lbl;
  }
  for (let i = path.length - 1; i >= 0; i--) {
    const lbl = path[i].label?.trim();
    if (lbl && lbl.toLowerCase() !== baseLower) return lbl;
  }
  return '';
}

function buildAutoTitle(
  rawLabel: string,
  variationName: string,
  index: number,
  forkStep: AnnotatedStep | undefined,
): Record<Lang, string> {
  if (rawLabel) {
    return {
      ru: localizeVariationName(rawLabel, 'ru'),
      uk: localizeVariationName(rawLabel, 'uk'),
      en: rawLabel,
    };
  }
  if (index === 0) {
    return {
      ru: `${localizeVariationName(variationName, 'ru')} — главная линия`,
      uk: `${localizeVariationName(variationName, 'uk')} — головна лінія`,
      en: `${variationName} — Main Line`,
    };
  }
  if (forkStep) {
    const mvNo = Math.ceil(forkStep.ply / 2);
    return {
      ru: `Ответ на отклонение на ${mvNo}-м ходе`,
      uk: `Відповідь на відхилення на ${mvNo}-му ході`,
      en: `Countering the Move-${mvNo} Deviation`,
    };
  }
  return {
    ru: `${localizeVariationName(variationName, 'ru')} · ветка ${index + 1}`,
    uk: `${localizeVariationName(variationName, 'uk')} · гілка ${index + 1}`,
    en: `${variationName} · Line ${index + 1}`,
  };
}

function buildAutoForkReason(
  forkStep: AnnotatedStep,
  replacedStep: AnnotatedStep | undefined,
): Record<Lang, string> {
  const mvNo = Math.ceil(forkStep.ply / 2);
  const played = formatPlySan(forkStep.ply, forkStep.san);
  const instead = replacedStep ? formatPlySan(replacedStep.ply, replacedStep.san) : '';

  if (instead) {
    return {
      ru: `Развилка на ${mvNo}-м ходе: вместо ${instead} соперник сыграл ${played}. Разбираем конкретное продолжение против этого ответа.`,
      uk: `Розвилка на ${mvNo}-му ході: замість ${instead} суперник зіграв ${played}. Розбираємо конкретне продовження проти цієї відповіді.`,
      en: `Branch on move ${mvNo}: instead of ${instead}, the opponent chose ${played}. Learn the concrete continuation against this reply.`,
    };
  }
  return {
    ru: `Развилка на ${mvNo}-м ходе после ${played}: разбираем точный ответ и продолжение на несколько ходов вперёд.`,
    uk: `Розвилка на ${mvNo}-му ході після ${played}: розбираємо точну відповідь і продовження на кілька ходів уперед.`,
    en: `Branch on move ${mvNo} after ${played}: drill the concrete reply and multi-move follow-up.`,
  };
}

/**
 * Extracts ChessReps-grade, side-canonical, deduplicated training lines with rich metadata:
 * 1. Returns hand-crafted curated repertoire lines when available for `(family, variation, side)`.
 * 2. Otherwise extracts clean side-canonical lines from `variation.tree` up to 28 plies:
 *    - Player's turns pick ONE canonical strongest/deepest move (never conflicting lines for the player).
 *    - Opponent's turns branch across distinct replies with real multi-move continuations (>= 2 player moves after fork).
 *    - Drops transposition stubs and trims trailing unanswered opponent moves.
 */
export function extractTrainingLines(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  side: Side = family.side,
  maxLines = 7,
): TrainingLine[] {
  const curated = getCuratedRepertoireLines(family.id, variation.id, side);
  if (curated && curated.length > 0) {
    return curated.slice(0, Math.max(curated.length, maxLines));
  }

  const rawPaths: AnnotatedStep[][] = [];

  function walk(node: MoveTreeNode, path: AnnotatedStep[]) {
    if (node.isTemp) return;
    const nextPath: AnnotatedStep[] = [
      ...path,
      { san: node.san, uci: node.uci, fen: node.fen, ply: node.ply, label: node.label },
    ];
    const validChildren = node.children.filter((c) => !c.isTemp);
    if (!validChildren.length || nextPath.length >= MAX_AUTO_LINE_PLIES) {
      rawPaths.push(nextPath);
      return;
    }

    const nextTurnSide: Side = (node.ply + 1) % 2 === 1 ? 'white' : 'black';
    if (nextTurnSide === side) {
      // PLAYER TURN: canonical 1 move only! Pick deepest/most popular continuation
      const best = [...validChildren].sort((a, b) => scorePlayerNode(b) - scorePlayerNode(a))[0];
      if (best) walk(best, nextPath);
    } else {
      // OPPONENT TURN: branch across distinct replies sorted by popularity + depth
      const sortedOpp = [...validChildren].sort((a, b) => {
        const diff = (b.lineCount ?? 0) - (a.lineCount ?? 0);
        return diff !== 0 ? diff : getSubtreeDepth(b) - getSubtreeDepth(a);
      });
      for (const child of sortedOpp.slice(0, 4)) {
        walk(child, nextPath);
      }
    }
  }

  const validTop = variation.tree.filter((c) => !c.isTemp);
  const firstTurnSide: Side = (family.rootMoves.length + 1) % 2 === 1 ? 'white' : 'black';
  const topCandidates =
    firstTurnSide === side
      ? [...validTop].sort((a, b) => scorePlayerNode(b) - scorePlayerNode(a)).slice(0, 1)
      : [...validTop]
          .sort((a, b) => {
            const diff = (b.lineCount ?? 0) - (a.lineCount ?? 0);
            return diff !== 0 ? diff : getSubtreeDepth(b) - getSubtreeDepth(a);
          })
          .slice(0, 4);

  const rootAnnotated: AnnotatedStep[] = family.rootMoves.map((m) => ({ ...m }));
  for (const top of topCandidates) {
    walk(top, rootAnnotated);
  }

  const minBaseLen = Math.max(family.rootMoves.length + 2, variation.baseMoves.length);
  const trimmedPaths = rawPaths.map((p) => trimTrailingOpponentMove(p, side, Math.min(p.length, minBaseLen)));
  const hasRichLines = trimmedPaths.some((p) => p.length >= minBaseLen + 2);

  const kept: Array<{
    path: AnnotatedStep[];
    forkPly: number;
    parentIdx: number;
  }> = [];

  for (const candidate of trimmedPaths) {
    if (kept.length >= maxLines) break;
    if (hasRichLines && candidate.length < minBaseLen + 2) continue;

    if (kept.length === 0) {
      kept.push({ path: candidate, forkPly: 0, parentIdx: -1 });
      continue;
    }

    // Find closest already-kept sibling (longest shared prefix)
    let bestCommon = -1;
    let bestParentIdx = 0;
    let isTranspositionDup = false;
    const candidateEndFen = normalizeFenKey(candidate[candidate.length - 1].fen);

    for (let i = 0; i < kept.length; i++) {
      const prev = kept[i].path;
      let common = 0;
      while (common < prev.length && common < candidate.length && prev[common].uci === candidate[common].uci) {
        common += 1;
      }
      if (common > bestCommon) {
        bestCommon = common;
        bestParentIdx = i;
      }
      // Drop pure transposition stubs whose final position already appears in a kept line
      if (prev.some((s) => normalizeFenKey(s.fen) === candidateEndFen)) {
        isTranspositionDup = true;
        break;
      }
    }

    if (isTranspositionDup) continue;

    // Require genuine post-fork continuation: at least 2 moves by the player after the opponent's deviation!
    const playerFollowUp = countPlayerMovesAfter(candidate, bestCommon, side);
    if (playerFollowUp < 2) continue;

    kept.push({
      path: candidate,
      forkPly: bestCommon,
      parentIdx: bestParentIdx,
    });
  }

  // Fallback if aggressive filtering left nothing (very shallow rare ECO variation)
  if (!kept.length && trimmedPaths.length > 0) {
    const longest = [...trimmedPaths].sort((a, b) => b.length - a.length)[0];
    kept.push({ path: longest, forkPly: 0, parentIdx: -1 });
  } else if (!kept.length && variation.baseMoves.length > 0) {
    kept.push({
      path: variation.baseMoves.map((m) => ({ ...m })),
      forkPly: 0,
      parentIdx: -1,
    });
  }

  return kept.map((entry, idx) => {
    const forkStep = entry.forkPly > 0 ? entry.path[entry.forkPly] : undefined;
    const replacedStep =
      entry.parentIdx >= 0 && entry.forkPly > 0 ? kept[entry.parentIdx]?.path[entry.forkPly] : undefined;
    const rawLabel = pickDeepestUniqueLabel(entry.path, variation.name, entry.forkPly);
    const title = buildAutoTitle(rawLabel, variation.name, idx, forkStep);
    const totalMoves = Math.ceil(entry.path.length / 2);

    return {
      id: `${variation.id}::${side}::line-${idx + 1}`,
      title,
      summary:
        forkStep
          ? buildAutoForkReason(forkStep, replacedStep)
          : {
              ru: `Главная теоретическая ветка варианта «${localizeVariationName(variation.name, 'ru')}» (${totalMoves} ходов).`,
              uk: `Головна теоретична гілка варіанта «${localizeVariationName(variation.name, 'uk')}» (${totalMoves} ходів).`,
              en: `Main theoretical line of ${variation.name} (${totalMoves} moves).`,
            },
      forkPly: entry.forkPly,
      forkMoveSan: forkStep?.san,
      forkMoveSide: forkStep ? (forkStep.ply % 2 === 1 ? 'white' : 'black') : undefined,
      forkReplacedSan: replacedStep?.san,
      forkReason: forkStep ? buildAutoForkReason(forkStep, replacedStep) : undefined,
      completionSummary: {
        ru: `Ветка «${title.ru}» пройдена до ${totalMoves}-го хода. Ты закрепил ключевые ходы и план ответа против этой линии.`,
        uk: `Гілку «${title.uk}» пройдено до ${totalMoves}-го ходу. Ти закріпив ключові ходи й план відповіді.`,
        en: `Completed "${title.en}" through move ${totalMoves}. You reinforced the key moves and plan against this line.`,
      },
      steps: entry.path.map(({ san, uci, fen, ply }) => ({ san, uci, fen, ply })),
      moveNotes: {},
      isCurated: false,
    };
  });
}

/**
 * Extracts clean trainable lines (up to `maxLines`) from an OpeningVariation tree.
 * Delegates to the side-canonical `extractTrainingLines` engine.
 */
export function extractVariationLines(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  maxLines = 8,
  side: Side = family.side,
): OpeningStep[][] {
  return extractTrainingLines(family, variation, side, maxLines).map((l) => l.steps);
}

/**
 * Finds a complete OpeningStep[] line in `variation.tree` that matches `prefixUcis`
 * followed by `nextUci`, then follows the highest-lineCount continuation up to 24 plies.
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
  while (cur && cur.children.length > 0 && path.length < 24) {
    const next = [...cur.children].sort((a, b) => (b.lineCount ?? 0) - (a.lineCount ?? 0))[0];
    if (!next || next.isTemp) break;
    path.push({ san: next.san, uci: next.uci, fen: next.fen, ply: next.ply });
    cur = next;
  }

  return path;
}

/**
 * Ensures SRS cards exist in IndexedDB for a chosen family + variation + player side,
 * synchronized cleanly with the canonical `extractTrainingLines` repertoire.
 */
export async function ensureSrsCardsForVariation(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  side: Side,
): Promise<SrsCard[]> {
  const lines = extractTrainingLines(family, variation, side, 7);
  const cards: SrsCard[] = [];
  const seenIds = new Set<string>();

  for (const line of lines) {
    let prevFen = INITIAL_FEN;
    for (let i = 0; i < line.steps.length; i++) {
      const step = line.steps[i];
      const stepSide: Side = step.ply % 2 === 1 ? 'white' : 'black';
      if (stepSide === side) {
        const id = `${family.id}::${variation.id}::${side}::${normalizeFenKey(prevFen)}`;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          const existing = await db.srsCards.get(id);
          if (existing) {
            // Keep existing mastery progress, updating canonical expected move if repertoire improved
            if (existing.expectedUci !== step.uci) {
              const refreshed: SrsCard = {
                ...existing,
                expectedUci: step.uci,
                expectedSan: step.san,
                lineMoves: line.steps.slice(0, i + 1),
              };
              await db.srsCards.put(refreshed);
              cards.push(refreshed);
            } else {
              cards.push(existing);
            }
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
              lineMoves: line.steps.slice(0, i + 1),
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

  // Prune obsolete unpracticed cards from legacy non-canonical stubs so Stage 2 mastery stays honest
  const allForTrack = await db.srsCards
    .where('familyId')
    .equals(family.id)
    .filter((c) => c.variationId === variation.id && c.side === side)
    .toArray();
  const staleIds = allForTrack.filter((c) => c.reps === 0 && !seenIds.has(c.id)).map((c) => c.id);
  if (staleIds.length > 0) {
    await db.srsCards.bulkDelete(staleIds);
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

/**
 * Credits a position mastered during Learn mode (reps -> 1 on guided learn, reps -> 2 on clean recall pass)
 * without regressing already-higher spaced-repetition intervals.
 */
export async function creditLearnedSrsCard(
  card: SrsCard,
  cleanRecall: boolean,
  now = Date.now(),
): Promise<SrsCard> {
  const minReps = cleanRecall ? 2 : 1;
  if (card.reps >= minReps) return card;

  const updated: SrsCard = {
    ...card,
    reps: minReps,
    intervalDays: Math.max(card.intervalDays, minReps === 2 ? 3 : 1),
    dueAt: Math.max(card.dueAt, now + (minReps === 2 ? 3 : 1) * DAY_MS),
    lastReviewedAt: now,
  };
  await db.srsCards.put(updated);
  return updated;
}
