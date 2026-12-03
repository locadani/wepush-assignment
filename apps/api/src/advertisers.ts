// The advertiser's endpoints of API.md.
import { campaignState } from '@wepush/core';
import { bids, campaigns, creators, socialMedia, type Db } from '@wepush/db';
import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { CampaignBid, CampaignDetail, CampaignListItem, NewCampaignResponse } from './contract.ts';
import { ApiError, notFound } from './errors.ts';
import { bidCount, databaseNow, requireAdvertiser } from './queries.ts';
import { readId, readNewCampaign } from './validation.ts';

export function advertiserRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/advertisers/:advertiserId/campaigns', async (request): Promise<CampaignListItem[]> => {
    const advertiserId = readId(request.params, 'advertiserId');
    await requireAdvertiser(db, advertiserId);
    const now = await databaseNow(db);
    const rows = await db
      .select({
        id: campaigns.id,
        title: campaigns.title,
        status: campaigns.status,
        biddingDeadline: campaigns.biddingDeadline,
        budgetEuros: campaigns.budgetEuros,
        bidCount,
      })
      .from(campaigns)
      .where(eq(campaigns.advertiserId, advertiserId))
      .orderBy(desc(campaigns.id));
    return rows.map(({ status, biddingDeadline, ...row }) => ({
      ...row,
      state: campaignState(status, biddingDeadline, now),
      biddingDeadline: biddingDeadline.toISOString(),
    }));
  });

  app.post('/api/advertisers/:advertiserId/campaigns', async (request, reply) => {
    const advertiserId = readId(request.params, 'advertiserId');
    await requireAdvertiser(db, advertiserId);
    const campaign = readNewCampaign(request.body, await databaseNow(db));
    const [row] = await db
      .insert(campaigns)
      .values({ ...campaign, advertiserId, biddingDeadline: new Date(campaign.biddingDeadline) })
      .returning({ id: campaigns.id });
    const response: NewCampaignResponse = { id: row!.id };
    return reply.status(201).send(response);
  });

  app.get('/api/advertisers/:advertiserId/campaigns/:campaignId', async (request): Promise<CampaignDetail> => {
    const advertiserId = readId(request.params, 'advertiserId');
    const campaignId = readId(request.params, 'campaignId');
    const now = await databaseNow(db);
    const [row] = await db
      .select({
        id: campaigns.id,
        title: campaigns.title,
        description: campaigns.description,
        status: campaigns.status,
        biddingDeadline: campaigns.biddingDeadline,
        budgetEuros: campaigns.budgetEuros,
        targetCpmCents: campaigns.targetCpmCents,
        platform: campaigns.platform,
        genre: campaigns.genre,
        minFollowers: campaigns.minFollowers,
        minEngagementRate: campaigns.minEngagementRate,
        bidCount,
      })
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.advertiserId, advertiserId)));
    if (row === undefined) throw notFound();
    const { status, biddingDeadline, ...campaign } = row;
    const state = campaignState(status, biddingDeadline, now);
    return {
      ...campaign,
      state,
      biddingDeadline: biddingDeadline.toISOString(),
      // The advertiser sees their campaign's bids at all times (decision 124).
      bids: await campaignBids(db, campaignId, state === 'closed'),
    };
  });

  // "Close now" (decision 39): moves the deadline to now; the closing job closes as usual.
  // One statement, on the database clock, waiting for bids in progress (assumption 102).
  app.post('/api/advertisers/:advertiserId/campaigns/:campaignId/close-now', async (request, reply) => {
    const advertiserId = readId(request.params, 'advertiserId');
    const campaignId = readId(request.params, 'campaignId');
    const ofAdvertiser = and(eq(campaigns.id, campaignId), eq(campaigns.advertiserId, advertiserId));
    const moved = await db
      .update(campaigns)
      .set({ biddingDeadline: sql`now()` })
      .where(and(ofAdvertiser, eq(campaigns.status, 'open'), gt(campaigns.biddingDeadline, sql`now()`)))
      .returning({ id: campaigns.id });
    if (moved.length === 0) {
      const [existing] = await db.select({ id: campaigns.id }).from(campaigns).where(ofAdvertiser);
      if (existing === undefined) throw notFound();
      throw new ApiError('bidding_closed', 'Bidding on this campaign has already ended');
    }
    request.log.info({ campaignId }, 'Campaign deadline moved to now');
    return reply.status(204).send();
  });
}

/** All bids of a campaign: winners first once closed, then by amount, then by bid ID. */
async function campaignBids(db: Db, campaignId: number, closed: boolean): Promise<CampaignBid[]> {
  const rows = await db
    .select({
      bidId: bids.id,
      creatorName: creators.name,
      platform: socialMedia.platform,
      handle: socialMedia.handle,
      amountEuros: bids.amountEuros,
      averageViews: socialMedia.averageViews,
      result: bids.result,
    })
    .from(bids)
    .innerJoin(socialMedia, eq(bids.socialMediaId, socialMedia.id))
    .innerJoin(creators, eq(bids.creatorId, creators.id))
    .where(eq(bids.campaignId, campaignId))
    // 'won' < 'lost' in the enum order, so winners come first. Before closing no bid has a result.
    .orderBy(asc(bids.result), asc(bids.amountEuros), asc(bids.id));
  return rows.map((row) => {
    // The campaign may have been closed since its state was read: results are shown only with `closed`.
    if (!closed) return { ...row, result: null };
    if (row.result === null) throw new Error(`Bid ${row.bidId} of closed campaign ${campaignId} has no result`);
    return row;
  });
}
