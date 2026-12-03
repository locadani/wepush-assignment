import { describe, expect, test } from 'vitest';
import {
  isAboveBudget,
  isAboveTargetCpm,
  isWithinTargetCpm,
  pricePer1000ViewsCents,
  resultTotals,
  suggestedPriceEuros,
  uncappedPriceEuros,
} from './pricing.ts';

describe('suggested price', () => {
  test('is average views / 1000 * target CPM', () => {
    expect(suggestedPriceEuros(40_000, 1_000, 1_200)).toBe(400);
  });

  test('is rounded down to whole euros', () => {
    // 12,345 views at €9.99 is €123.33.
    expect(suggestedPriceEuros(12_345, 999, 1_000)).toBe(123);
    // 99 views at €10 is €0.99.
    expect(suggestedPriceEuros(99, 1_000, 1_000)).toBe(0);
  });

  test('is capped at the budget, the uncapped price is kept', () => {
    expect(suggestedPriceEuros(150_000, 800, 500)).toBe(500);
    expect(uncappedPriceEuros(150_000, 800)).toBe(1_200);
  });

  test('is never above the target CPM', () => {
    for (const [views, cpm] of [[12_345, 999], [1, 1], [99_999, 1_234], [7, 100_001]] as const) {
      expect(isWithinTargetCpm(suggestedPriceEuros(views, cpm, 1_000_000), views, cpm)).toBe(true);
    }
  });

  test('stays exact with large numbers', () => {
    // (2^31 - 1)^2 / 100,000 = 46,116,860,141,324.20609
    expect(uncappedPriceEuros(2_147_483_647, 2_147_483_647)).toBe(46_116_860_141_324);
  });
});

describe('bid checks', () => {
  test('a bid equal to the budget is allowed, one euro more is not', () => {
    expect(isAboveBudget(500, 500)).toBe(false);
    expect(isAboveBudget(501, 500)).toBe(true);
  });

  test('a bid exactly on the target CPM is not above it', () => {
    // €10 per 1,000 views on 10,000 views is €100.
    expect(isAboveTargetCpm(100, 10_000, 1_000)).toBe(false);
    expect(isAboveTargetCpm(101, 10_000, 1_000)).toBe(true);
    // €9.99 on 100,000 views is €999.
    expect(isAboveTargetCpm(999, 100_000, 999)).toBe(false);
    expect(isAboveTargetCpm(1_000, 100_000, 999)).toBe(true);
  });
});

describe('price per 1,000 views', () => {
  test('is in cents and exact on the target', () => {
    expect(pricePer1000ViewsCents(480, 40_000)).toBe(1_200);
    expect(pricePer1000ViewsCents(999, 100_000)).toBe(999);
  });

  test('is rounded up, so a price above the target never shows equal to it', () => {
    // €1,001 on 100,099 views is €10.0001 per 1,000: above a €10 target, shown as €10.01.
    expect(pricePer1000ViewsCents(1_001, 100_099)).toBe(1_001);
    expect(isAboveTargetCpm(1_001, 100_099, 1_000)).toBe(true);
  });

  test('is null without views', () => {
    expect(pricePer1000ViewsCents(0, 0)).toBeNull();
  });
});

test('result totals add up the winning bids', () => {
  expect(resultTotals([{ amountEuros: 700, averageViews: 150_000 }, { amountEuros: 480, averageViews: 40_000 }])).toEqual({
    spentEuros: 1_180, expectedViews: 190_000, pricePer1000ViewsCents: 622,
  });
  expect(resultTotals([])).toEqual({ spentEuros: 0, expectedViews: 0, pricePer1000ViewsCents: null });
});
