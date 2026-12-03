// The creator's endpoints of API.md. Bidding follows DECISIONS.md, "Transactions of bidding
// and closing": every bid change locks the campaign first (decisions 16, 57; assumption 100).
import { bidState, campaignState, findMatches, isAboveBudget, matches } from '@wepush/core';
import {
  advertisers,
  bids,
  campaigns,
  lockCampaignForBids,
  socialMedia,
  transactionConfig,
  type Db,
  type Transaction,
} from '@wepush/db';
import { and, asc, desc, eq, gt } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { CreatorProfile, Match, MyBid } from './contract.ts';
import { ApiError, notFound } from './errors.ts';
import { bidCount, databaseNow, requireCreator } from './queries.ts';
import { readBid, readId } from './validation.ts';

const biddingClosed = () => new ApiError('bidding_closed', 'Bidding on this campaign has ended');

/** The creator's profiles, with what matching needs. */
function profilesOf(db: Db | Transaction, creatorId: number) {
  return db
    .select({
      id: socialMedia.id,
      platform: socialMedia.platform,
      handle: socialMedia.handle,
      genre: socialMedia.genre,
      followers: socialMedia.followers,
      engagementRate: socialMedia.engagementRate,
      averageViews: socialMedia.averageViews,
    })
    .from(socialMedia)
    .where(eq(socialMedia.creatorId, creatorId))
    .orderBy(asc(socialMedia.id));
}

/** Locks the campaign for a bid change and checks it still takes bids (decision 16). */
async function lockOpenCampaign(tx: Transaction, campaignId: number) {
  const lock = await lockCampaignForBids(tx, campaignId);
  if (lock === undefined) throw notFound();
  if (!lock.acceptsBids) throw biddingClosed();
  return lock;
}

/** The open campaigns that match the creator's profiles, ranked, with the creator's bid if any. */
async function matchesOf(db: Db, creatorId: number, now: Date): Promise<Match[]> {
  const profiles = await profilesOf(db, creatorId);
  const open = await db
    .select({
      id: campaigns.id,
      title: campaigns.title,
      description: campaigns.description,
      advertiserName: advertisers.name,
      platform: campaigns.platform,
      genre: campaigns.genre,
      minFollowers: campaigns.minFollowers,
      minEngagementRate: campaigns.minEngagementRate,
      budgetEuros: campaigns.budgetEuros,
      targetCpmCents: campaigns.targetCpmCents,
      biddingDeadline: campaigns.biddingDeadline,
      bidCount,
    })
    .from(campaigns)
    .innerJoin(advertisers, eq(campaigns.advertiserId, advertisers.id))
    .where(and(eq(campaigns.status, 'open'), gt(campaigns.biddingDeadline, now)));
  const ownBids = await db
    .select({ campaignId: bids.campaignId, profileId: bids.socialMediaId, amountEuros: bids.amountEuros })
    .from(bids)
    .where(eq(bids.creatorId, creatorId));
  const bidByCampaign = new Map(ownBids.map(({ campaignId, ...bid }) => [campaignId, bid]));

  return findMatches(open, profiles, now).map(({ campaign, profiles: matching }) => {
    const bid = bidByCampaign.get(campaign.id) ?? null;
    const profileIds = matching.map((p) => p.profile.id);
    return {
      campaignId: campaign.id,
      title: campaign.title,
      description: campaign.description,
      advertiserName: campaign.advertiserName,
      genre: campaign.genre,
      budgetEuros: campaign.budgetEuros,
      targetCpmCents: campaign.targetCpmCents,
      biddingDeadline: campaign.biddingDeadline.toISOString(),
      bidCount: campaign.bidCount,
      // The bid's profile always matches (decision 56); the check only guards the default.
      defaultProfileId: bid !== null && profileIds.includes(bid.profileId) ? bid.profileId : profileIds[0]!,
      profiles: matching.map(({ profile, suggestedPriceEuros, uncappedPriceEuros }) => ({
        profileId: profile.id,
        platform: profile.platform,
        handle: profile.handle,
        averageViews: profile.averageViews,
        suggestedPriceEuros,
        uncappedPriceEuros,
      })),
      bid,
    };
  });
}

export function creatorRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/creators/:creatorId/profiles', async (request): Promise<CreatorProfile[]> => {
    const creatorId = readId(request.params, 'creatorId');
    await requireCreator(db, creatorId);
    const profiles = await profilesOf(db, creatorId);
    return profiles.map(({ id, engagementRate, ...profile }) => ({
      ...profile,
      profileId: id,
      engagementRate: Number(engagementRate),
    }));
  });

  // Only campaigns not bid on: the others are in "My bids" (decision 128).
  app.get('/api/creators/:creatorId/matches', async (request): Promise<Match[]> => {
    const creatorId = readId(request.params, 'creatorId');
    await requireCreator(db, creatorId);
    const all = await matchesOf(db, creatorId, await databaseNow(db));
    return all.filter((match) => match.bid === null);
  });

  // Places or changes the bid (decisions 16, 17, 24, 56).
  app.put('/api/creators/:creatorId/campaigns/:campaignId/bid', async (request, reply) => {
    const creatorId = readId(request.params, 'creatorId');
    const campaignId = readId(request.params, 'campaignId');
    const { profileId, amountEuros } = readBid(request.body);
    await requireCreator(db, creatorId);
    await db.transaction(async (tx) => {
      const { campaign, now } = await lockOpenCampaign(tx, campaignId);
      if (isAboveBudget(amountEuros, campaign.budgetEuros)) {
        throw new ApiError('above_budget', `The bid is above the budget of €${campaign.budgetEuros}`);
      }
      const profile = (await profilesOf(tx, creatorId)).find((p) => p.id === profileId);
      if (profile === undefined || !matches(profile, campaign, now)) {
        throw new ApiError('profile_not_matching', 'This profile does not match the campaign');
      }
      // One statement for a new and a changed bid, so two requests at once both succeed:
      // the second waits on the unique rule and then changes the bid (decision 62).
      await tx
        .insert(bids)
        .values({ campaignId, creatorId, socialMediaId: profileId, amountEuros, updatedAt: now })
        .onConflictDoUpdate({
          target: [bids.campaignId, bids.creatorId],
          set: { socialMediaId: profileId, amountEuros, updatedAt: now },
        });
    }, transactionConfig);
    request.log.info({ creatorId, campaignId, profileId, amountEuros }, 'Bid saved');
    return reply.status(204).send();
  });

  // Withdraws the bid (decision 57).
  app.delete('/api/creators/:creatorId/campaigns/:campaignId/bid', async (request, reply) => {
    const creatorId = readId(request.params, 'creatorId');
    const campaignId = readId(request.params, 'campaignId');
    await requireCreator(db, creatorId);
    await db.transaction(async (tx) => {
      await lockOpenCampaign(tx, campaignId);
      const deleted = await tx
        .delete(bids)
        .where(and(eq(bids.campaignId, campaignId), eq(bids.creatorId, creatorId)))
        .returning({ id: bids.id });
      if (deleted.length === 0) throw notFound();
    }, transactionConfig);
    request.log.info({ creatorId, campaignId }, 'Bid withdrawn');
    return reply.status(204).send();
  });

  app.get('/api/creators/:creatorId/bids', async (request): Promise<MyBid[]> => {
    const creatorId = readId(request.params, 'creatorId');
    await requireCreator(db, creatorId);
    const now = await databaseNow(db);
    const rows = await db
      .select({
        campaignId: campaigns.id,
        campaignTitle: campaigns.title,
        status: campaigns.status,
        biddingDeadline: campaigns.biddingDeadline,
        platform: socialMedia.platform,
        handle: socialMedia.handle,
        amountEuros: bids.amountEuros,
        result: bids.result,
      })
      .from(bids)
      .innerJoin(campaigns, eq(bids.campaignId, campaigns.id))
      .innerJoin(socialMedia, eq(bids.socialMediaId, socialMedia.id))
      .where(eq(bids.creatorId, creatorId))
      .orderBy(desc(bids.updatedAt), desc(bids.id));
    const cards = new Map((await matchesOf(db, creatorId, now)).map((match) => [match.campaignId, match]));
    return rows.map(({ status, biddingDeadline, result, ...bid }) => {
      const state = bidState(campaignState(status, biddingDeadline, now), result);
      return { ...bid, state, card: state === 'open' ? (cards.get(bid.campaignId) ?? null) : null };
    });
  });
}
