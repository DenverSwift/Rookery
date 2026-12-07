import type { FullGameReviewRecord, MoveRating, Side } from '../types/chess';

export interface OpeningLeakSummary {
  key: string;
  familyId: string;
  familyName: string;
  side: Side;
  gamesCount: number;
  avgAccuracy: number;
  blunders: number;
  misses: number;
  mistakes: number;
  /** Severity score used for ranking leaks (higher = more urgent to drill) */
  severity: number;
}

export interface ReviewInsightsSummary {
  totalGames: number;
  avgAccuracy: number;
  avgEstimatedElo: number;
  totalBrilliancies: number;
  totalGreats: number;
  totalBlunders: number;
  totalMisses: number;
  totalMistakes: number;
  topLeaks: OpeningLeakSummary[];
  /** True when computed strictly from non-sample games (chesscom / lichess / pgn) */
  fromRealGamesOnly: boolean;
}

const RATING_PGN_GLYPH: Partial<Record<MoveRating, string>> = {
  brilliant: '!!',
  great: '!',
  inaccuracy: '?!',
  mistake: '?',
  miss: '?',
  blunder: '??',
};

/**
 * Aggregates personal Game Review history into an actionable "Top 3 Opening Leaks"
 * study report directly from local IndexedDB `fullReviews` ($0/mo, zero backend).
 */
export function buildReviewInsights(reviews: FullGameReviewRecord[]): ReviewInsightsSummary | null {
  const completed = reviews.filter((r) => r.completedPlies >= 4);
  if (completed.length === 0) return null;

  const realGames = completed.filter((r) => r.source !== 'sample');
  const pool = realGames.length > 0 ? realGames : completed;
  const fromRealGamesOnly = realGames.length > 0;

  let accSum = 0;
  let eloSum = 0;
  let totalBrilliancies = 0;
  let totalGreats = 0;
  let totalBlunders = 0;
  let totalMisses = 0;
  let totalMistakes = 0;

  const leakMap = new Map<
    string,
    {
      familyId: string;
      familyName: string;
      side: Side;
      gamesCount: number;
      accSum: number;
      blunders: number;
      misses: number;
      mistakes: number;
      openingBlunders: number;
    }
  >();

  for (const rev of pool) {
    const side = rev.playerSide;
    const sum = side === 'white' ? rev.whiteSummary : rev.blackSummary;

    accSum += sum.accuracy;
    eloSum += sum.estimatedElo;
    totalBrilliancies += sum.counts.brilliant;
    totalGreats += sum.counts.great;
    totalBlunders += sum.counts.blunder;
    totalMisses += sum.counts.miss;
    totalMistakes += sum.counts.mistake;

    if (!rev.familyId) continue;

    const openingBlunders = rev.moves.filter(
      (m) =>
        m.side === side &&
        m.phase === 'opening' &&
        (m.rating === 'blunder' || m.rating === 'mistake' || m.rating === 'miss'),
    ).length;

    const key = `${rev.familyId}:${side}`;
    const prev = leakMap.get(key);
    if (prev) {
      prev.gamesCount += 1;
      prev.accSum += sum.accuracy;
      prev.blunders += sum.counts.blunder;
      prev.misses += sum.counts.miss;
      prev.mistakes += sum.counts.mistake;
      prev.openingBlunders += openingBlunders;
    } else {
      leakMap.set(key, {
        familyId: rev.familyId,
        familyName: rev.familyName,
        side,
        gamesCount: 1,
        accSum: sum.accuracy,
        blunders: sum.counts.blunder,
        misses: sum.counts.miss,
        mistakes: sum.counts.mistake,
        openingBlunders,
      });
    }
  }

  const topLeaks: OpeningLeakSummary[] = Array.from(leakMap.entries())
    .map(([key, item]) => {
      const avgAccuracy = Math.round((item.accSum / item.gamesCount) * 10) / 10;
      const errorWeight =
        item.blunders * 4 + item.misses * 3 + item.mistakes * 1.8 + item.openingBlunders * 2.5;
      const accuracyGap = Math.max(0, 92 - avgAccuracy) * 0.45;
      const severity = Math.round((errorWeight + accuracyGap) * 10) / 10;

      return {
        key,
        familyId: item.familyId,
        familyName: item.familyName,
        side: item.side,
        gamesCount: item.gamesCount,
        avgAccuracy,
        blunders: item.blunders,
        misses: item.misses,
        mistakes: item.mistakes,
        severity,
      };
    })
    .filter((l) => l.blunders + l.misses + l.mistakes > 0 || l.avgAccuracy < 85)
    .sort((a, b) => b.severity - a.severity || a.avgAccuracy - b.avgAccuracy)
    .slice(0, 3);

  return {
    totalGames: pool.length,
    avgAccuracy: Math.round((accSum / pool.length) * 10) / 10,
    avgEstimatedElo: Math.round(eloSum / pool.length / 10) * 10,
    totalBrilliancies,
    totalGreats,
    totalBlunders,
    totalMisses,
    totalMistakes,
    topLeaks,
    fromRealGamesOnly,
  };
}

/**
 * Formats a reviewed game as a clean, shareable PGN with Chess.com-style NAG
 * annotations (`!!`, `!`, `?!`, `?`, `??`), accuracy tags, and ECO code.
 */
export function buildAnnotatedPgn(review: FullGameReviewRecord): string {
  const safe = (v: string) => v.replace(/[\r\n"]+/g, ' ').trim();
  const headers: string[] = [
    `[Event "Rookery Game Review"]`,
    `[Site "https://denverswift.github.io/Rookery/review"]`,
    `[White "${safe(review.whiteName)}"]`,
    `[Black "${safe(review.blackName)}"]`,
    `[Result "${safe(review.resultText || '*')}"]`,
  ];

  if (review.whiteElo) headers.push(`[WhiteElo "${review.whiteElo}"]`);
  if (review.blackElo) headers.push(`[BlackElo "${review.blackElo}"]`);
  if (review.eco) headers.push(`[ECO "${safe(review.eco)}"]`);
  if (review.familyName) headers.push(`[Opening "${safe(review.familyName)}"]`);
  if (review.completedPlies > 0) {
    headers.push(`[WhiteAccuracy "${review.whiteSummary.accuracy.toFixed(1)}"]`);
    headers.push(`[BlackAccuracy "${review.blackSummary.accuracy.toFixed(1)}"]`);
  }

  const moveTokens: string[] = [];
  for (let i = 0; i < review.moves.length; i++) {
    const mv = review.moves[i];
    const glyph = mv.rating ? (RATING_PGN_GLYPH[mv.rating] ?? '') : '';
    const annotated = `${mv.san}${glyph}`;
    if (mv.side === 'white') {
      moveTokens.push(`${mv.moveNumber}. ${annotated}`);
    } else {
      moveTokens.push(annotated);
    }
  }
  if (review.resultText && review.resultText !== '*') {
    moveTokens.push(review.resultText);
  }

  return `${headers.join('\n')}\n\n${moveTokens.join(' ')}`;
}
