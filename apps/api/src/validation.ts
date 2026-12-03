// Checks of every input (practice 7). Each function returns the clean value or throws an
// ApiError `validation` naming the invalid fields.
import { CAMPAIGN_PLATFORMS, GENRES, isBeforeDeadline, MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from '@wepush/core';
import type { BidRequest, NewCampaignRequest } from './contract.ts';
import { ApiError } from './errors.ts';

/** The largest value of a PostgreSQL `integer` column. */
const MAX_INTEGER = 2_147_483_647;
/** ISO 8601 with a time zone, e.g. 2026-12-05T17:00:00.000Z or 2026-12-05T18:00+01:00. */
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

function invalid(fields: Record<string, string>): never {
  throw new ApiError('validation', 'Check the fields', fields);
}

/** An ID in the path: a whole number from 1 to the largest database integer. */
export function readId(params: unknown, name: string): number {
  const value = (params as Record<string, unknown>)[name];
  const id = typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : NaN;
  if (!(id <= MAX_INTEGER)) invalid({ [name]: 'Must be a whole number of at least 1' });
  return id;
}

function readObject(body: unknown): Record<string, unknown> {
  if (typeof body === 'object' && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
  throw new ApiError('validation', 'The request body must be a JSON object', {});
}

function isWholeNumber(value: unknown, min: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= MAX_INTEGER;
}

const wholeNumberMessage = (min: number) => `Must be a whole number of at least ${min}`;

/** The campaign form (decisions 53, 54). `now` is the database clock. */
export function readNewCampaign(input: unknown, now: Date): NewCampaignRequest {
  const body = readObject(input);
  const errors: Record<string, string> = {};
  const { budgetEuros, targetCpmCents, platform, genre, minFollowers, minEngagementRate } = body;

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title === '') errors.title = 'Required';
  else if (title.length > MAX_TITLE_LENGTH) errors.title = `At most ${MAX_TITLE_LENGTH} characters`;

  let description: string | null = null;
  if (typeof body.description === 'string') {
    description = body.description.trim() || null;
    if (description !== null && description.length > MAX_DESCRIPTION_LENGTH) {
      errors.description = `At most ${MAX_DESCRIPTION_LENGTH} characters`;
    }
  } else if (body.description !== null && body.description !== undefined) {
    errors.description = 'Must be text';
  }

  if (!isWholeNumber(budgetEuros, 1)) errors.budgetEuros = wholeNumberMessage(1);
  // Cents are whole, so the target CPM in euros has at most 2 decimals.
  if (!isWholeNumber(targetCpmCents, 1)) errors.targetCpmCents = 'Must be above 0, with at most 2 decimals';

  const deadline = typeof body.biddingDeadline === 'string' && ISO_TIME.test(body.biddingDeadline)
    ? new Date(body.biddingDeadline)
    : null;
  if (deadline === null || Number.isNaN(deadline.getTime())) {
    errors.biddingDeadline = 'Must be a date and time';
  } else if (!isBeforeDeadline(deadline, now)) {
    errors.biddingDeadline = 'Must be in the future';
  }

  if (!CAMPAIGN_PLATFORMS.includes(platform as never)) errors.platform = `Must be one of ${CAMPAIGN_PLATFORMS.join(', ')}`;
  if (!GENRES.includes(genre as never)) errors.genre = `Must be one of ${GENRES.join(', ')}`;
  if (!isWholeNumber(minFollowers, 0)) errors.minFollowers = wholeNumberMessage(0);

  if (minEngagementRate !== null && minEngagementRate !== undefined) {
    const ok = typeof minEngagementRate === 'number' && minEngagementRate >= 0 && minEngagementRate <= 100 &&
      Math.abs(minEngagementRate * 100 - Math.round(minEngagementRate * 100)) < 1e-6;
    if (!ok) errors.minEngagementRate = 'Must be from 0 to 100, with at most 2 decimals';
  }

  if (Object.keys(errors).length > 0) invalid(errors);
  return {
    title,
    description,
    budgetEuros: budgetEuros as number,
    targetCpmCents: targetCpmCents as number,
    biddingDeadline: deadline!.toISOString(),
    platform: platform as NewCampaignRequest['platform'],
    genre: genre as NewCampaignRequest['genre'],
    minFollowers: minFollowers as number,
    minEngagementRate: (minEngagementRate as number | null | undefined) ?? null,
  };
}

/** A bid: one of the creator's profiles and a whole amount of at least €1 (decision 51). */
export function readBid(input: unknown): BidRequest {
  const body = readObject(input);
  const errors: Record<string, string> = {};
  if (!isWholeNumber(body.profileId, 1)) errors.profileId = 'Choose a profile';
  if (!isWholeNumber(body.amountEuros, 1)) errors.amountEuros = wholeNumberMessage(1);
  if (Object.keys(errors).length > 0) invalid(errors);
  return { profileId: body.profileId as number, amountEuros: body.amountEuros as number };
}
