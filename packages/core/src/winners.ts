// Winner selection (decisions 25, 30, 50, 70, 80).
import { isWithinTargetCpm } from './pricing.ts';

export interface CompetingBid {
  amountEuros: number;
  averageViews: number;
  /** The bid time; a changed bid has a new time (decision 30). */
  updatedAt: Date;
}

/** A combination of bids, sharing its earlier part with the combination it was made from. */
interface Combination<B> {
  costEuros: number;
  views: number;
  creators: number;
  /** Time of the latest bid, in milliseconds; -Infinity for the empty combination. */
  latestBidTime: number;
  bid: B | null;
  rest: Combination<B> | null;
}

/**
 * Order used to keep useful combinations: lowest cost first; at equal cost, the better one
 * first by the tie-breaks of decision 30 (most views, fewest creators, earliest latest bid).
 */
function compare<B>(a: Combination<B>, b: Combination<B>): number {
  return (
    a.costEuros - b.costEuros ||
    b.views - a.views ||
    a.creators - b.creators ||
    // -Infinity - -Infinity is NaN, which counts as equal.
    (a.latestBidTime - b.latestBidTime || 0)
  );
}

/**
 * Merges two lists sorted by `compare`, keeping only combinations with more views than every
 * cheaper or equally cheap one kept before (decision 50). The result has rising cost and
 * rising views, so at most one combination per cost.
 */
function mergeUseful<B>(a: Combination<B>[], b: Combination<B>[]): Combination<B>[] {
  const result: Combination<B>[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const next = j >= b.length || (i < a.length && compare(a[i]!, b[j]!) <= 0) ? a[i++]! : b[j++]!;
    const last = result.at(-1);
    if (last === undefined || next.views > last.views) result.push(next);
  }
  return result;
}

/**
 * Picks the winning bids (decision 25): the combination with the most total views whose total
 * is within the budget and whose total price per 1,000 views is within the target CPM. Ties go,
 * in order, to the lowest total cost, fewest creators and earliest latest bid (decision 30);
 * a tie beyond those is not defined (decision 70). Returns no bids if nothing qualifies.
 *
 * Exact, with the Nemhauser-Ullmann method (decision 50). Removing a combination that another
 * one beats on cost and views, or on the tie-breaks at equal cost and views, never removes the
 * winner: adding the same later bids to both keeps the remaining one at least as good, and
 * within the budget and the target CPM whenever the removed one was.
 */
export function selectWinners<B extends CompetingBid>(
  bids: readonly B[],
  budgetEuros: number,
  targetCpmCents: number,
): B[] {
  const empty: Combination<B> = { costEuros: 0, views: 0, creators: 0, latestBidTime: -Infinity, bid: null, rest: null };
  let useful: Combination<B>[] = [empty];

  for (const bid of bids) {
    const withBid: Combination<B>[] = [];
    for (const combination of useful) {
      const costEuros = combination.costEuros + bid.amountEuros;
      // `useful` has rising cost, so the rest is above the budget too.
      if (costEuros > budgetEuros) break;
      withBid.push({
        costEuros,
        views: combination.views + bid.averageViews,
        creators: combination.creators + 1,
        latestBidTime: Math.max(combination.latestBidTime, bid.updatedAt.getTime()),
        bid,
        rest: combination,
      });
    }
    useful = mergeUseful(useful, withBid);
  }

  // Views rise with cost, so the last combination within the target CPM has the most views.
  // The empty combination is always within it.
  const best = useful.findLast((c) => isWithinTargetCpm(c.costEuros, c.views, targetCpmCents))!;
  const winners: B[] = [];
  for (let c: Combination<B> | null = best; c?.bid != null; c = c.rest) winners.push(c.bid);
  return winners.reverse();
}
