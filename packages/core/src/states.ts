// Campaign and bid states shown to users (decisions 33, 36, 40).
import { isBeforeDeadline } from './matching.ts';

/** The status stored on a campaign (decision 32). */
export type CampaignStatus = 'open' | 'closed' | 'closing_failed';
/** `closing` is not stored: an open campaign whose deadline has passed (decision 33). */
export type CampaignState = CampaignStatus | 'closing';
export type BidResult = 'won' | 'lost';
/** The state of a bid in "My bids" (decision 40). */
export type BidState = 'open' | 'closing' | 'closing_failed' | BidResult;

export function campaignState(status: CampaignStatus, biddingDeadline: Date, now: Date): CampaignState {
  return status === 'open' && !isBeforeDeadline(biddingDeadline, now) ? 'closing' : status;
}

/** A bid takes its campaign's state, or its result once the campaign is closed. */
export function bidState(state: CampaignState, result: BidResult | null): BidState {
  if (state !== 'closed') return state;
  // Closing saves a result on every bid together with `closed` (decision 34).
  if (result === null) throw new Error('A bid of a closed campaign has no result');
  return result;
}
