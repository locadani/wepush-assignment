// Matching and ranking (decisions 14, 16, 18, 19).
import { possibleEarningsEuros, uncappedPriceEuros } from './pricing.ts';
import type { CampaignPlatform, Genre, Platform } from './values.ts';

export interface MatchableProfile {
  id: number;
  platform: Platform;
  genre: Genre;
  followers: number;
  /** A percentage with at most two decimals, e.g. 4.25. */
  engagementRate: number;
  averageViews: number;
}

export interface MatchableCampaign {
  id: number;
  platform: CampaignPlatform;
  genre: Genre;
  minFollowers: number;
  minEngagementRate: number | null;
  biddingDeadline: Date;
  budgetEuros: number;
  targetCpmCents: number;
}

/** Bids are accepted and campaigns matched only strictly before the deadline (decision 16). */
export function isBeforeDeadline(biddingDeadline: Date, now: Date): boolean {
  return now.getTime() < biddingDeadline.getTime();
}

/** Percentages have two decimals; compared as whole hundredths, so 4.1 >= 4.10 always holds. */
function hundredths(percentage: number): number {
  return Math.round(percentage * 100);
}

/** Whether a profile matches a campaign (decision 18). */
export function matches(profile: MatchableProfile, campaign: MatchableCampaign, now: Date): boolean {
  return (
    isBeforeDeadline(campaign.biddingDeadline, now) &&
    (campaign.platform === 'both' || campaign.platform === profile.platform) &&
    campaign.genre === profile.genre &&
    profile.followers >= campaign.minFollowers &&
    (campaign.minEngagementRate === null ||
      hundredths(profile.engagementRate) >= hundredths(campaign.minEngagementRate))
  );
}

export interface MatchingProfile<P> {
  profile: P;
  /** Equal to the possible earnings. */
  suggestedPriceEuros: number;
  /** Above `budgetEuros` when the suggested price is capped (decision 23). */
  uncappedPriceEuros: number;
}

export interface Match<C, P> {
  campaign: C;
  /** The creator's profiles that match, highest suggested price first, then lowest ID. */
  profiles: MatchingProfile<P>[];
  /** The highest possible earnings among `profiles`, used for ranking (decision 14). */
  possibleEarningsEuros: number;
}

/**
 * The matched list of one creator: each campaign once, with the creator's matching profiles
 * (decision 14). Ranked by highest possible earnings, then earliest deadline (decision 19),
 * then lowest campaign ID (API.md).
 */
export function findMatches<C extends MatchableCampaign, P extends MatchableProfile>(
  campaigns: readonly C[],
  profiles: readonly P[],
  now: Date,
): Match<C, P>[] {
  const result: Match<C, P>[] = [];
  for (const campaign of campaigns) {
    const matching = profiles
      .filter((profile) => matches(profile, campaign, now))
      .map((profile) => ({
        profile,
        suggestedPriceEuros: possibleEarningsEuros(profile.averageViews, campaign.targetCpmCents, campaign.budgetEuros),
        uncappedPriceEuros: uncappedPriceEuros(profile.averageViews, campaign.targetCpmCents),
      }))
      .sort((a, b) => b.suggestedPriceEuros - a.suggestedPriceEuros || a.profile.id - b.profile.id);
    if (matching.length > 0) {
      result.push({ campaign, profiles: matching, possibleEarningsEuros: matching[0]!.suggestedPriceEuros });
    }
  }
  return result.sort(
    (a, b) =>
      b.possibleEarningsEuros - a.possibleEarningsEuros ||
      a.campaign.biddingDeadline.getTime() - b.campaign.biddingDeadline.getTime() ||
      a.campaign.id - b.campaign.id,
  );
}
