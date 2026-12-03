// The start page's list of who to act as, with what helps to choose (decision 129).
import { campaignState, GENRES } from '@wepush/core';
import { advertisers, bids, campaigns, creators, socialMedia, type Db } from '@wepush/db';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { StartResponse } from './contract.ts';
import { databaseNow } from './queries.ts';

export function startRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/start', async (): Promise<StartResponse> => {
    const now = await databaseNow(db);
    const advertiserRows = await db.select({ id: advertisers.id, name: advertisers.name }).from(advertisers).orderBy(asc(advertisers.id));
    const creatorRows = await db.select({ id: creators.id, name: creators.name }).from(creators).orderBy(asc(creators.id));
    const campaignRows = await db
      .select({
        advertiserId: campaigns.advertiserId,
        genre: campaigns.genre,
        status: campaigns.status,
        biddingDeadline: campaigns.biddingDeadline,
      })
      .from(campaigns);
    const profileRows = await db
      .select({
        creatorId: socialMedia.creatorId,
        platform: socialMedia.platform,
        handle: socialMedia.handle,
        genre: socialMedia.genre,
      })
      .from(socialMedia)
      .orderBy(asc(socialMedia.id));
    const bidRows = await db
      .select({ creatorId: bids.creatorId, status: campaigns.status, biddingDeadline: campaigns.biddingDeadline })
      .from(bids)
      .innerJoin(campaigns, eq(bids.campaignId, campaigns.id));
    const isOpen = (row: (typeof bidRows)[number] | (typeof campaignRows)[number]) =>
      campaignState(row.status, row.biddingDeadline, now) === 'open';

    return {
      advertisers: advertiserRows.map((advertiser) => {
        const own = campaignRows.filter((c) => c.advertiserId === advertiser.id);
        return {
          ...advertiser,
          campaignCount: own.length,
          openCampaignCount: own.filter(isOpen).length,
          genres: GENRES.filter((genre) => own.some((c) => c.genre === genre)),
        };
      }),
      creators: creatorRows.map((creator) => ({
        ...creator,
        openBidCount: bidRows.filter((b) => b.creatorId === creator.id && isOpen(b)).length,
        profiles: profileRows
          .filter((p) => p.creatorId === creator.id)
          .map(({ platform, handle, genre }) => ({ platform, handle, genre })),
      })),
    };
  });
}
