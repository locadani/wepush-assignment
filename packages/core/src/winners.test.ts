import { describe, expect, test } from 'vitest';
import { isWithinTargetCpm } from './pricing.ts';
import { selectWinners } from './winners.ts';

interface TestBid {
  id: number;
  amountEuros: number;
  averageViews: number;
  updatedAt: Date;
}

const bid = (id: number, amountEuros: number, averageViews: number, minute = id): TestBid => ({
  id, amountEuros, averageViews, updatedAt: new Date(Date.UTC(2026, 11, 3, 12, minute)),
});

const ids = (bids: TestBid[]) => bids.map((b) => b.id).sort((a, b) => a - b);

/** What decision 30 compares, so results tied beyond it (decision 70) count as equal. */
function rank(bids: TestBid[]) {
  return {
    views: bids.reduce((sum, b) => sum + b.averageViews, 0),
    cost: bids.reduce((sum, b) => sum + b.amountEuros, 0),
    creators: bids.length,
    latestBidTime: Math.max(-Infinity, ...bids.map((b) => b.updatedAt.getTime())),
  };
}

/** Checks every combination, as decisions 25 and 30 say. */
function bruteForce(bids: TestBid[], budgetEuros: number, targetCpmCents: number) {
  let best: TestBid[] = [];
  for (let mask = 1; mask < 1 << bids.length; mask++) {
    const combination = bids.filter((_, i) => mask & (1 << i));
    const r = rank(combination);
    if (r.cost > budgetEuros || !isWithinTargetCpm(r.cost, r.views, targetCpmCents)) continue;
    const b = rank(best);
    const better =
      r.views - b.views || b.cost - r.cost || b.creators - r.creators || b.latestBidTime - r.latestBidTime;
    if (better > 0) best = combination;
  }
  return best;
}

/** A small random generator with a seed, so failures can be repeated. */
function random(seed: number) {
  return (max: number) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % (max + 1);
  };
}

describe('selectWinners', () => {
  test('matches checking every combination on many small random cases, ties included', () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const next = random(seed);
      const count = next(9);
      // Few distinct values, so equal costs, views and times are common.
      const bids = Array.from({ length: count }, (_, i) =>
        bid(i + 1, 1 + next(seed % 2 ? 6 : 40), 1000 * (1 + next(seed % 3 ? 4 : 30)), next(3)),
      );
      const budget = 1 + next(seed % 2 ? 15 : 120);
      const targetCpm = 100 * (1 + next(20));

      const expected = bruteForce(bids, budget, targetCpm);
      const actual = selectWinners(bids, budget, targetCpm);
      expect(rank(actual), `seed ${seed}`).toEqual(rank(expected));
      // The winners are real, distinct bids within both limits.
      expect(new Set(actual).size).toBe(actual.length);
      expect(actual.every((b) => bids.includes(b))).toBe(true);
    }
  });

  test('a bid exactly on the target CPM wins, one euro more does not', () => {
    // €10 per 1,000 views on 10,000 views is €100.
    expect(ids(selectWinners([bid(1, 100, 10_000)], 1_000, 1_000))).toEqual([1]);
    expect(ids(selectWinners([bid(1, 101, 10_000)], 1_000, 1_000))).toEqual([]);
  });

  test('a target CPM with cents is met exactly', () => {
    // €9.99 per 1,000 views on 100,000 views is €999.
    expect(ids(selectWinners([bid(1, 999, 100_000)], 1_000, 999))).toEqual([1]);
    expect(ids(selectWinners([bid(1, 1_000, 100_000)], 1_000, 999))).toEqual([]);
  });

  test('a bid equal to the budget can win, the total never passes it', () => {
    expect(ids(selectWinners([bid(1, 500, 100_000)], 500, 1_000))).toEqual([1]);
    expect(ids(selectWinners([bid(1, 300, 100_000), bid(2, 300, 100_000)], 500, 1_000))).toHaveLength(1);
  });

  test('a cheaper bid balances one above the target (decision 49)', () => {
    // €150 alone is €15 per 1,000 views; with €50 the two together are exactly €10.
    expect(ids(selectWinners([bid(1, 50, 10_000), bid(2, 150, 10_000)], 1_000, 1_000))).toEqual([1, 2]);
  });

  test('a balancing bid that comes later is still found', () => {
    expect(ids(selectWinners([bid(1, 150, 10_000), bid(2, 50, 10_000)], 1_000, 1_000))).toEqual([1, 2]);
  });

  test('no winners when no combination meets both limits', () => {
    expect(selectWinners([bid(1, 200, 10_000), bid(2, 300, 10_000)], 1_000, 1_000)).toEqual([]);
    expect(selectWinners([], 1_000, 1_000)).toEqual([]);
  });

  test('ties: most views, then lowest cost', () => {
    // 1+2 and 3 give the same views; 3 is cheaper.
    expect(ids(selectWinners([bid(1, 40, 5_000), bid(2, 40, 5_000), bid(3, 70, 10_000)], 100, 1_000))).toEqual([3]);
  });

  test('ties: fewest creators at equal views and cost', () => {
    expect(ids(selectWinners([bid(1, 50, 5_000), bid(2, 50, 5_000), bid(3, 100, 10_000)], 100, 1_000))).toEqual([3]);
    expect(ids(selectWinners([bid(3, 100, 10_000), bid(1, 50, 5_000), bid(2, 50, 5_000)], 100, 1_000))).toEqual([3]);
  });

  test('ties: earliest latest bid when views, cost and creators are equal', () => {
    const early = [bid(1, 50, 5_000, 1), bid(2, 50, 5_000, 5)];
    const late = [bid(3, 50, 5_000, 2), bid(4, 50, 5_000, 9)];
    // Either pair costs €100 for 10,000 views; 1+2 completes at minute 5, 3+4 at minute 9;
    // mixed pairs complete at minute 9 or 5 too: 1+4 at 9, 2+3 at 5, 1+3 at 2.
    expect(ids(selectWinners([...late, ...early], 100, 1_000))).toEqual([1, 3]);
    expect(ids(selectWinners([bid(1, 50, 5_000, 1), bid(2, 50, 5_000, 9), bid(3, 50, 5_000, 5)], 100, 1_000))).toEqual([1, 3]);
  });

  test('large numbers stay exact', () => {
    const views = 2_147_483_647;
    expect(ids(selectWinners([bid(1, 2_147_483_647, views), bid(2, 2_147_483_647, views)], 2_147_483_647, 100_000))).toEqual([1]);
  });
});
