// Prices and money checks (decisions 22-24, 51, 55, 59, 80).
// Rules are checked with whole numbers only. Products can pass 2^53, so they are made with
// BigInt; every result returned here is a safe whole number.

/** Cents per euro (100) times views per CPM (1,000). */
const CENTS_PER_1000_VIEWS = 100_000n;

/**
 * Whether paying `amountEuros` for `views` expected views is at most the target CPM:
 * `amountEuros * 100000 <= targetCpmCents * views` (decision 80). Used for one bid and for
 * the winners together (totals).
 */
export function isWithinTargetCpm(amountEuros: number, views: number, targetCpmCents: number): boolean {
  return BigInt(amountEuros) * CENTS_PER_1000_VIEWS <= BigInt(targetCpmCents) * BigInt(views);
}

/** A bid above the target CPM is accepted, but the creator is warned (decision 24). */
export function isAboveTargetCpm(amountEuros: number, averageViews: number, targetCpmCents: number): boolean {
  return !isWithinTargetCpm(amountEuros, averageViews, targetCpmCents);
}

/** A bid above the budget is rejected; one equal to the budget is allowed (decision 24). */
export function isAboveBudget(amountEuros: number, budgetEuros: number): boolean {
  return amountEuros > budgetEuros;
}

/**
 * `averageViews` / 1000 * target CPM, rounded down to whole euros, not capped
 * (decisions 23, 51, 80).
 */
export function uncappedPriceEuros(averageViews: number, targetCpmCents: number): number {
  return Number((BigInt(targetCpmCents) * BigInt(averageViews)) / CENTS_PER_1000_VIEWS);
}

/**
 * The suggested price: the uncapped price, never more than the budget (decisions 22, 80).
 * It can be 0, shown as "below €1" (decision 55).
 */
export function suggestedPriceEuros(averageViews: number, targetCpmCents: number, budgetEuros: number): number {
  return Math.min(uncappedPriceEuros(averageViews, targetCpmCents), budgetEuros);
}

/** Possible earnings (GLOSSARY) are the suggested price; they rank the matches (decision 19). */
export const possibleEarningsEuros = suggestedPriceEuros;

/**
 * Price per 1,000 views in cents, for display only (decision 51), or `null` when there are
 * no views. Rounded up, so a price above the target CPM never shows as equal to it, and one
 * on the target shows exactly the target.
 */
export function pricePer1000ViewsCents(amountEuros: number, views: number): number | null {
  if (views === 0) return null;
  const numerator = BigInt(amountEuros) * CENTS_PER_1000_VIEWS;
  const divisor = BigInt(views);
  return Number((numerator + divisor - 1n) / divisor);
}

export interface PricedBid {
  amountEuros: number;
  averageViews: number;
}

/** The summary line of a closed campaign's results, from its winning bids (decision 59). */
export function resultTotals(winners: readonly PricedBid[]) {
  const spentEuros = winners.reduce((sum, bid) => sum + bid.amountEuros, 0);
  const expectedViews = winners.reduce((sum, bid) => sum + bid.averageViews, 0);
  return { spentEuros, expectedViews, pricePer1000ViewsCents: pricePer1000ViewsCents(spentEuros, expectedViews) };
}
