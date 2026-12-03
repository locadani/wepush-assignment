// The request and response shapes of API.md, shared with the web. Types only: importing them
// (`import type ... from '@wepush/api/contract'`) brings no server code into the browser.
import type { BidState, CampaignPlatform, CampaignState, Genre, Platform } from '@wepush/core';

export type { BidState, CampaignPlatform, CampaignState, Genre, Platform };

/** Times are ISO 8601 strings in UTC. */
export type Time = string;

export type ErrorCode = 'validation' | 'above_budget' | 'profile_not_matching' | 'not_found' | 'bidding_closed' | 'internal';

export interface ErrorResponse {
  error: {
    code: ErrorCode;
    /** Can be shown to the user. */
    message: string;
    /** Only for `validation`: request field name -> message. */
    fields?: Record<string, string>;
  };
}

// Start

export interface User {
  id: number;
  name: string;
}

/** GET /api/users */
export interface UsersResponse {
  advertisers: User[];
  creators: User[];
}

// Advertiser

/** GET /api/advertisers/:advertiserId/campaigns, newest first. */
export interface CampaignListItem {
  id: number;
  title: string;
  state: CampaignState;
  biddingDeadline: Time;
  budgetEuros: number;
  bidCount: number;
}

/** POST /api/advertisers/:advertiserId/campaigns */
export interface NewCampaignRequest {
  title: string;
  description: string | null;
  budgetEuros: number;
  targetCpmCents: number;
  biddingDeadline: Time;
  platform: CampaignPlatform;
  genre: Genre;
  minFollowers: number;
  /** A percentage, 0 to 100, at most two decimals. */
  minEngagementRate: number | null;
}

/** 201 response of POST /api/advertisers/:advertiserId/campaigns */
export interface NewCampaignResponse {
  id: number;
}

export interface CampaignResult {
  bidId: number;
  creatorName: string;
  platform: Platform;
  handle: string;
  amountEuros: number;
  averageViews: number;
  result: 'won' | 'lost';
}

/** GET /api/advertisers/:advertiserId/campaigns/:campaignId */
export interface CampaignDetail {
  id: number;
  title: string;
  description: string | null;
  state: CampaignState;
  biddingDeadline: Time;
  budgetEuros: number;
  targetCpmCents: number;
  platform: CampaignPlatform;
  genre: Genre;
  minFollowers: number;
  minEngagementRate: number | null;
  bidCount: number;
  /** `null` unless `state` is `closed`. Winners first, then by amount, then by bid ID. */
  results: CampaignResult[] | null;
}

// Creator

export interface MatchProfile {
  profileId: number;
  platform: Platform;
  handle: string;
  averageViews: number;
  /** 0 is shown as "below €1" (decision 55). */
  suggestedPriceEuros: number;
  /** Above `budgetEuros` when the suggested price is capped (decision 23). */
  uncappedPriceEuros: number;
}

/** GET /api/creators/:creatorId/matches, ranked (decision 19). */
export interface Match {
  campaignId: number;
  title: string;
  description: string | null;
  advertiserName: string;
  genre: Genre;
  budgetEuros: number;
  targetCpmCents: number;
  biddingDeadline: Time;
  bidCount: number;
  defaultProfileId: number;
  /** Highest suggested price first, then lowest ID. */
  profiles: MatchProfile[];
  /** `null` if the creator has not bid. */
  bid: { profileId: number; amountEuros: number } | null;
}

/** PUT /api/creators/:creatorId/campaigns/:campaignId/bid; returns 204. */
export interface BidRequest {
  profileId: number;
  amountEuros: number;
}

/** GET /api/creators/:creatorId/bids, newest bid time first. */
export interface MyBid {
  campaignId: number;
  campaignTitle: string;
  platform: Platform;
  handle: string;
  amountEuros: number;
  state: BidState;
}
