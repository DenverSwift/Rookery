import { Chess } from 'chess.js';
import { normalizeFenKey } from '../db/database';
import { stockfish } from './stockfishClient';
import { classifyMove } from './moveClassifier';
import { buildRuleCoachFeedback } from './ruleCoach';
import { formatEvalLabel } from '../utils/chessHelpers';
import { localizeVariationName } from '../i18n/openingNames';
import { buildMoveIdeaHint } from './moveHints';
import type { EngineEval, Lang, MoveRating, MoveTreeNode, OpeningFamilyTree, Side } from '../types/chess';

export interface BookAlternativeMatch {
  variationId: string;
  variationName: string;
  node: MoveTreeNode;
}

/**
 * Checks whether `playedUci` from `fenBefore` is a valid theoretical book move
 * anywhere inside the current opening family (different variation or sibling branch).
 * Runs synchronously in <1ms so we NEVER mislabel a valid theoretical move as an error!
 */
export function findBookAlternativeInFamily(
  family: OpeningFamilyTree | null,
  fenBefore: string,
  playedUci: string,
): BookAlternativeMatch | null {
  if (!family) return null;
  const targetKey = normalizeFenKey(fenBefore);

  // 1. Check if fenBefore is the family root (matching the first move of another variation!)
  if (normalizeFenKey(family.rootFen) === targetKey) {
    for (const v of family.variations) {
      const rootChild = v.tree.find((n) => n.uci === playedUci && !n.isTemp);
      if (rootChild) {
        return { variationId: v.id, variationName: v.name, node: rootChild };
      }
    }
  }

  // 2. Walk every variation tree looking for a node whose fen matches fenBefore
  //    and has a book child matching playedUci.
  const searchNodes = (
    nodes: MoveTreeNode[],
    variationId: string,
    variationName: string,
  ): BookAlternativeMatch | null => {
    for (const n of nodes) {
      if (n.isTemp) continue;
      if (normalizeFenKey(n.fen) === targetKey) {
        const match = n.children.find((c) => c.uci === playedUci && !c.isTemp);
        if (match) {
          return {
            variationId,
            variationName: match.label || variationName,
            node: match,
          };
        }
      }
      if (n.children.length) {
        const deeper = searchNodes(n.children, variationId, variationName);
        if (deeper) return deeper;
      }
    }
    return null;
  };

  for (const v of family.variations) {
    const found = searchNodes(v.tree, v.id, v.name);
    if (found) return found;
  }

  return null;
}

export type UnexpectedMoveVerdict =
  | {
      kind: 'alternative_book';
      rating: 'book';
      playedSan: string;
      playedUci: string;
      fenAfter: string;
      headline: string;
      message: string;
      alternativeVariationId: string;
      alternativeVariationName: string;
    }
  | {
      kind: 'alternative_playable';
      rating: 'good' | 'best';
      playedSan: string;
      playedUci: string;
      fenAfter: string;
      evalText: string;
      headline: string;
      message: string;
    }
  | {
      kind: 'mistake_refuted';
      rating: MoveRating;
      playedSan: string;
      playedUci: string;
      fenAfter: string;
      evalText: string;
      headline: string;
      message: string;
      refutationUci: string | null;
      refutationSan: string | null;
      fenAfterRefutation: string | null;
    };

/**
 * 3-tier ChessReps × Chess.com move judge for unexpected moves in Training:
 *  1) Valid theoretical alternative in the same opening? -> Honest "Book alternative" (NO penalty!)
 *  2) Engine-solid playable move off-book? -> Honest "Playable off-line move" (NO penalty!)
 *  3) Real inaccuracy / mistake / blunder? -> Chess.com-style WHY explanation + Opponent's refutation move!
 */
export async function judgeUnexpectedMove(params: {
  family: OpeningFamilyTree | null;
  fenBefore: string;
  playedUci: string;
  playedSan: string;
  fenAfter: string;
  mover: Side;
  lang: Lang;
  expectedUci?: string;
  expectedSan?: string;
  prevOpponentSan?: string;
  revealExpectedInAlternative?: boolean;
}): Promise<UnexpectedMoveVerdict> {
  const {
    family,
    fenBefore,
    playedUci,
    playedSan,
    fenAfter,
    mover,
    lang,
    expectedUci,
    expectedSan,
    prevOpponentSan,
    revealExpectedInAlternative = false,
  } = params;

  const targetHintText = expectedUci
    ? buildMoveIdeaHint(fenBefore, expectedUci, lang, { prevOpponentSan }).idea
    : '';

  // Tier 1: Theoretical alternative in the opening tree (0ms!)
  const bookAlt = findBookAlternativeInFamily(family, fenBefore, playedUci);
  if (bookAlt) {
    const altLabel = localizeVariationName(bookAlt.variationName, lang);
    const planGuidance =
      revealExpectedInAlternative && expectedSan
        ? lang === 'ru'
          ? ` В текущей ветке вместо этого играем ${expectedSan}: ${targetHintText}`
          : lang === 'uk'
            ? ` У поточній гілці замість цього граємо ${expectedSan}: ${targetHintText}`
            : ` In this branch we play ${expectedSan} instead: ${targetHintText}`
        : targetHintText
          ? lang === 'ru'
            ? ` План текущей ветки: ${targetHintText}`
            : lang === 'uk'
              ? ` План поточної гілки: ${targetHintText}`
              : ` Current branch plan: ${targetHintText}`
          : '';

    return {
      kind: 'alternative_book',
      rating: 'book',
      playedSan,
      playedUci,
      fenAfter,
      alternativeVariationId: bookAlt.variationId,
      alternativeVariationName: altLabel,
      headline:
        lang === 'ru'
          ? `${playedSan} — другая ветка теории`
          : lang === 'uk'
            ? `${playedSan} — інша гілка теорії`
            : `${playedSan} — Valid Theory`,
      message:
        lang === 'ru'
          ? `Хороший ход («${altLabel}»), это не ошибка!${planGuidance}`
          : lang === 'uk'
            ? `Хороший хід («${altLabel}»), це не помилка!${planGuidance}`
            : `Good theoretical move (${altLabel}), not a mistake!${planGuidance}`,
    };
  }

  // Tier 2 & 3: Live Stockfish 19 WASM evaluation (before -> after)
  const beforeEval = await stockfish.evaluate(fenBefore, { depth: 10 });
  const afterEval = await stockfish.evaluate(fenAfter, { depth: 11 });
  const evalText = formatEvalLabel(afterEval.cp, afterEval.mate);

  const rating = classifyMove({
    mover,
    playedUci,
    beforeEval,
    afterEval,
    fenBefore,
    isBookMove: false,
  });

  // Tier 2: Engine says the move is solid / playable (not a blunder/mistake/inaccuracy!)
  if (rating === 'brilliant' || rating === 'great' || rating === 'best' || rating === 'good') {
    const planGuidance =
      revealExpectedInAlternative && expectedSan
        ? lang === 'ru'
          ? ` По плану этой ветки сильнее ${expectedSan}: ${targetHintText}`
          : lang === 'uk'
            ? ` За планом цієї гілки тут грають ${expectedSan}: ${targetHintText}`
            : ` In this line the plan is ${expectedSan}: ${targetHintText}`
        : targetHintText
          ? lang === 'ru'
            ? ` Идея текущей ветки: ${targetHintText}`
            : lang === 'uk'
              ? ` Ідея поточної гілки: ${targetHintText}`
              : ` Target plan: ${targetHintText}`
          : '';

    return {
      kind: 'alternative_playable',
      rating: rating === 'good' ? 'good' : 'best',
      playedSan,
      playedUci,
      fenAfter,
      evalText,
      headline:
        lang === 'ru'
          ? `${playedSan} — игровой ход (${evalText})`
          : lang === 'uk'
            ? `${playedSan} — ігровий хід (${evalText})`
            : `${playedSan} — Playable (${evalText})`,
      message:
        lang === 'ru'
          ? `Крепкий ход, не ошибка.${planGuidance}`
          : lang === 'uk'
            ? `Міцний хід, не помилка.${planGuidance}`
            : `Solid playable move, not a mistake.${planGuidance}`,
    };
  }

  // Tier 3: Real inaccuracy / mistake / blunder -> explain WHY + compute opponent's refutation move!
  const refutationUci = afterEval.bestMoveUci || null;
  let refutationSan: string | null = null;
  let fenAfterRefutation: string | null = null;

  if (refutationUci && refutationUci.length >= 4) {
    try {
      const refChess = new Chess(fenAfter);
      const rm = refChess.move({
        from: refutationUci.slice(0, 2),
        to: refutationUci.slice(2, 4),
        promotion: refutationUci.length >= 5 ? refutationUci[4] : undefined,
      });
      if (rm) {
        refutationSan = rm.san;
        fenAfterRefutation = refChess.fen();
      }
    } catch {
      /* ignore invalid refutation */
    }
  }

  // Build WHY message WITHOUT spoiling the answer (omit beforeEval.bestMoveUci so user still solves it!)
  const fb = buildRuleCoachFeedback({
    lang,
    rating,
    fenBefore,
    fenAfter,
    playedSan,
    playedUci,
    beforeEval: { ...beforeEval, bestMoveUci: '' },
    afterEval,
  });

  // Ensure the opponent's refutation move is clearly highlighted in the explanation
  const refHint =
    refutationSan && !fb.message.includes(refutationSan)
      ? lang === 'ru'
        ? ` Соперник наказывает ходом ${refutationSan}.`
        : lang === 'uk'
          ? ` Суперник карає ходом ${refutationSan}.`
          : ` Opponent punishes with ${refutationSan}.`
      : '';

  return {
    kind: 'mistake_refuted',
    rating,
    playedSan,
    playedUci,
    fenAfter,
    evalText,
    headline: fb.headline,
    message: `${fb.message}${refHint}`.trim(),
    refutationUci,
    refutationSan,
    fenAfterRefutation,
  };
}

export type SparringStyle = 'club' | 'traps' | 'master';

export interface SparringOpponentChoice {
  uci: string;
  san: string;
  fenAfter: string;
  isBook: boolean;
  isMistake: boolean;
  branchLabel?: string;
}

/**
 * Finds all theoretical book continuations from `fen` across the entire opening family.
 */
export function findBookContinuationsInFamily(
  family: OpeningFamilyTree | null,
  fen: string,
): Array<{ uci: string; san: string; fen: string; label?: string }> {
  if (!family) return [];
  const targetKey = normalizeFenKey(fen);
  const byUci = new Map<string, { uci: string; san: string; fen: string; label?: string }>();

  if (normalizeFenKey(family.rootFen) === targetKey) {
    for (const v of family.variations) {
      for (const root of v.tree) {
        if (!root.isTemp && !byUci.has(root.uci)) {
          byUci.set(root.uci, { uci: root.uci, san: root.san, fen: root.fen, label: v.name });
        }
      }
    }
  }

  const walk = (nodes: MoveTreeNode[], varName: string) => {
    for (const n of nodes) {
      if (n.isTemp) continue;
      if (normalizeFenKey(n.fen) === targetKey) {
        for (const c of n.children) {
          if (!c.isTemp && !byUci.has(c.uci)) {
            byUci.set(c.uci, { uci: c.uci, san: c.san, fen: c.fen, label: c.label || varName });
          }
        }
      }
      if (n.children.length) walk(n.children, varName);
    }
  };

  for (const v of family.variations) {
    walk(v.tree, v.name);
  }

  return Array.from(byUci.values());
}

/**
 * Picks a realistic non-linear opponent reply for Sparring mode:
 *  - 'master': unpredictably branches across ALL real theory lines in the opening, then strong Stockfish.
 *  - 'club': 55% varied theory branches, 45% human-like deviations / mild inaccuracies via MultiPV.
 *  - 'traps': deliberately introduces a realistic club mistake (-1.0..-3.5 pawns) for the user to punish!
 */
export async function pickSparringOpponentMove(params: {
  family: OpeningFamilyTree | null;
  fen: string;
  style: SparringStyle;
  plyCount: number;
  alreadyBlundered: boolean;
}): Promise<SparringOpponentChoice | null> {
  const { family, fen, style, plyCount, alreadyBlundered } = params;
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (!legal.length) return null;

  const opponentSide: Side = chess.turn() === 'w' ? 'white' : 'black';
  const bookMoves = findBookContinuationsInFamily(family, fen);

  const applyUci = (uci: string, isBook: boolean, isMistake: boolean, branchLabel?: string): SparringOpponentChoice | null => {
    try {
      const c = new Chess(fen);
      const m = c.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length >= 5 ? uci[4] : undefined,
      });
      if (!m) return null;
      return { uci, san: m.san, fenAfter: c.fen(), isBook, isMistake, branchLabel };
    } catch {
      return null;
    }
  };

  // Master style: diverse theory lines across the whole family, then full-strength engine
  if (style === 'master') {
    if (bookMoves.length > 0) {
      const picked = bookMoves[Math.floor(Math.random() * Math.min(bookMoves.length, 6))];
      return applyUci(picked.uci, true, false, picked.label);
    }
    const ev = await stockfish.evaluate(fen, { depth: 11 });
    return ev.bestMoveUci ? applyUci(ev.bestMoveUci, false, false) : null;
  }

  // Club style: 55% varied book branch, 45% human deviation via MultiPV
  if (style === 'club' && bookMoves.length > 0 && Math.random() < 0.55) {
    const picked = bookMoves[Math.floor(Math.random() * Math.min(bookMoves.length, 6))];
    return applyUci(picked.uci, true, false, picked.label);
  }

  // Evaluate top 4 moves via MultiPV
  const candidates: EngineEval[] = await stockfish.evaluateMultiPv(fen, { depth: 9, multiPv: 4 });
  if (!candidates.length) {
    const fallback = legal[0];
    return applyUci(`${fallback.from}${fallback.to}${fallback.promotion ?? ''}`, false, false);
  }

  const top = candidates[0];
  const scoreForOpp = (ev: EngineEval) => (opponentSide === 'white' ? ev.cp : -ev.cp);
  const topScore = scoreForOpp(top);

  // Traps & Mistakes style (or occasional club slip after ply 4): find a realistic 95..340cp mistake!
  const shouldInjectMistake =
    (style === 'traps' && plyCount >= 4 && !alreadyBlundered) ||
    (style === 'club' && plyCount >= 5 && !alreadyBlundered && Math.random() < 0.45);

  if (shouldInjectMistake) {
    // 1. Check MultiPV candidates #2..#4 first
    const flawed = candidates.slice(1).find((c) => {
      const loss = topScore - scoreForOpp(c);
      return loss >= 95 && loss <= 360;
    });
    if (flawed?.bestMoveUci) {
      return applyUci(flawed.bestMoveUci, false, true);
    }

    // 2. If all top-4 moves are solid, pick a plausible non-book developing/pawn move and verify it's a real club inaccuracy
    const bookSet = new Set(bookMoves.map((b) => b.uci));
    const topSet = new Set(candidates.map((c) => c.bestMoveUci));
    const plausibleHumanSlips = legal
      .filter((m) => !bookSet.has(`${m.from}${m.to}`) && !topSet.has(`${m.from}${m.to}`) && m.piece !== 'k')
      .slice(0, 6);

    for (const m of plausibleHumanSlips) {
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      const probe = new Chess(fen);
      probe.move(m);
      const afterEv = await stockfish.evaluate(probe.fen(), { depth: 8 });
      const loss = topScore - scoreForOpp(afterEv);
      if (loss >= 110 && loss <= 380) {
        return applyUci(uci, false, true);
      }
    }
  }

  // Otherwise pick randomly among #1 and #2 (or #3 in club mode) for organic variety
  const poolSize = style === 'club' ? Math.min(candidates.length, 3) : Math.min(candidates.length, 2);
  const pick = candidates[Math.floor(Math.random() * poolSize)];
  const loss = topScore - scoreForOpp(pick);
  const bookHit = bookMoves.find((b) => b.uci === pick.bestMoveUci);
  return applyUci(pick.bestMoveUci, Boolean(bookHit), loss >= 110, bookHit?.label);
}
