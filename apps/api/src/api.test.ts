// The API against a real PostgreSQL (API.md; decisions 16, 26, 57, 61; practices 1, 4, 7).
import { advertisers, bids, campaigns, creators, setupDatabase, socialMedia, transactionConfig, type Db } from '@wepush/db';
import { createTestDatabase } from '@wepush/db/testing';
import { asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { buildApp } from './app.ts';
import type { CampaignDetail, CampaignListItem, Match, MyBid, NewCampaignRequest, StartResponse } from './contract.ts';

const HOUR = 3_600_000;
const inHours = (n: number) => new Date(Date.now() + n * HOUR);

let db: Db;
let drop: () => Promise<void>;
let app: FastifyInstance;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  await setupDatabase(db, { seed: false });
  app = buildApp(db, { logger: false });
});

afterAll(async () => {
  await app?.close();
  await drop?.();
});

/** The sample people of every test. */
let peak: number; // advertiser
let other: number; // another advertiser
let emma: { id: number; tiktok: number; instagram: number }; // fitness, 40,000 and 15,000 views
let ben: { id: number; tiktok: number }; // fitness, 20,000 views
let carl: { id: number; tiktok: number }; // tech

beforeEach(async () => {
  await db.execute(sql`drop trigger if exists test_bid_change on bids`);
  await db.execute(sql`truncate advertisers, creators, social_media, campaigns, bids restart identity cascade`);
  peak = await addAdvertiser('Peak Nutrition');
  other = await addAdvertiser('Other');
  const emmaId = await addCreator('Emma');
  emma = {
    id: emmaId,
    tiktok: await addProfile(emmaId, 'tiktok', '@emma.fit', 40_000),
    instagram: await addProfile(emmaId, 'instagram', '@emma.gram', 15_000),
  };
  const benId = await addCreator('Ben');
  ben = { id: benId, tiktok: await addProfile(benId, 'tiktok', '@ben.fit', 20_000) };
  const carlId = await addCreator('Carl');
  carl = { id: carlId, tiktok: await addProfile(carlId, 'tiktok', '@carl.tech', 90_000, 'tech') };
});

async function addAdvertiser(name: string) {
  const [row] = await db.insert(advertisers).values({ name }).returning();
  return row!.id;
}

async function addCreator(name: string) {
  const [row] = await db.insert(creators).values({ name }).returning();
  return row!.id;
}

async function addProfile(
  creatorId: number, platform: 'tiktok' | 'instagram', handle: string, averageViews: number, genre: 'fitness' | 'tech' = 'fitness',
) {
  const [row] = await db
    .insert(socialMedia)
    .values({ creatorId, platform, handle, profileLink: 'https://example.com', genre, followers: 10_000, engagementRate: 5, averageViews })
    .returning();
  return row!.id;
}

/** A fitness campaign of Peak: budget €1,000, target CPM €10, deadline in a day. */
async function addCampaign(values: Partial<typeof campaigns.$inferInsert> = {}) {
  const [row] = await db
    .insert(campaigns)
    .values({
      advertiserId: peak, title: 'Campaign', budgetEuros: 1_000, targetCpmCents: 1_000, biddingDeadline: inHours(24),
      platform: 'both', genre: 'fitness', minFollowers: 0, ...values,
    })
    .returning();
  return row!.id;
}

async function addBid(campaignId: number, creatorId: number, socialMediaId: number, amountEuros: number) {
  await db.insert(bids).values({ campaignId, creatorId, socialMediaId, amountEuros, updatedAt: new Date() });
}

const get = (url: string) => app.inject({ method: 'GET', url });
const putBid = (creatorId: number, campaignId: number, payload: object) =>
  app.inject({ method: 'PUT', url: `/api/creators/${creatorId}/campaigns/${campaignId}/bid`, payload });
const withdraw = (creatorId: number, campaignId: number) =>
  app.inject({ method: 'DELETE', url: `/api/creators/${creatorId}/campaigns/${campaignId}/bid` });
const closeNow = (advertiserId: number, campaignId: number) =>
  app.inject({ method: 'POST', url: `/api/advertisers/${advertiserId}/campaigns/${campaignId}/close-now` });

const detail = async (campaignId: number, advertiserId = peak) =>
  (await get(`/api/advertisers/${advertiserId}/campaigns/${campaignId}`)).json<CampaignDetail>();
const matchesOf = async (creatorId: number) => (await get(`/api/creators/${creatorId}/matches`)).json<Match[]>();
const bidsOf = async (creatorId: number) => (await get(`/api/creators/${creatorId}/bids`)).json<MyBid[]>();
const errorCode = (response: { json: () => { error: { code: string } } }) => response.json().error.code;

async function bidRows(campaignId: number) {
  return db.select().from(bids).where(eq(bids.campaignId, campaignId)).orderBy(asc(bids.id));
}

test('GET /api/users lists advertisers and creators with only ID and name', async () => {
  expect((await get('/api/users')).json()).toEqual({
    advertisers: [{ id: peak, name: 'Peak Nutrition' }, { id: other, name: 'Other' }],
    creators: [{ id: emma.id, name: 'Emma' }, { id: ben.id, name: 'Ben' }, { id: carl.id, name: 'Carl' }],
  });
});

test('GET /api/start gives what helps to choose, counting only open campaigns and bids as open (decision 129)', async () => {
  const open = await addCampaign({ genre: 'tech' });
  const past = await addCampaign({ biddingDeadline: inHours(-1) });
  await addBid(open, carl.id, carl.tiktok, 100);
  await addBid(past, carl.id, carl.tiktok, 100);
  const { advertisers: fromStart, creators: people } = (await get('/api/start')).json<StartResponse>();
  expect(fromStart).toEqual([
    { id: peak, name: 'Peak Nutrition', campaignCount: 2, openCampaignCount: 1, genres: ['fitness', 'tech'] },
    { id: other, name: 'Other', campaignCount: 0, openCampaignCount: 0, genres: [] },
  ]);
  expect(people[2]).toEqual({
    id: carl.id, name: 'Carl', openBidCount: 1, profiles: [{ platform: 'tiktok', handle: '@carl.tech', genre: 'tech' }],
  });
});

test('GET profiles lists all of the creator\'s own, also those matching nothing (decision 126)', async () => {
  const profiles = (await get(`/api/creators/${emma.id}/profiles`)).json();
  expect(profiles).toHaveLength(2);
  expect(profiles[0]).toEqual({
    profileId: emma.tiktok, platform: 'tiktok', handle: '@emma.fit', genre: 'fitness', followers: 10_000,
    engagementRate: 5, averageViews: 40_000,
  });
  expect((await get('/api/creators/999/profiles')).statusCode).toBe(404);
});

describe('creating a campaign', () => {
  const valid: NewCampaignRequest = {
    title: ' Protein bar ', description: '', budgetEuros: 1_000, targetCpmCents: 999, biddingDeadline: inHours(2).toISOString(),
    platform: 'both', genre: 'fitness', minFollowers: 0, minEngagementRate: 4.25,
  };
  const create = (payload: object, advertiserId = peak) =>
    app.inject({ method: 'POST', url: `/api/advertisers/${advertiserId}/campaigns`, payload });

  test('saves it and lists it first', async () => {
    const older = await addCampaign();
    const response = await create(valid);
    expect(response.statusCode).toBe(201);
    const { id } = response.json();
    const list = (await get(`/api/advertisers/${peak}/campaigns`)).json<CampaignListItem[]>();
    expect(list.map((c) => c.id)).toEqual([id, older]);
    expect(list[0]).toEqual({
      id, title: 'Protein bar', state: 'open', biddingDeadline: valid.biddingDeadline, budgetEuros: 1_000, bidCount: 0,
    });
    expect(await detail(id)).toMatchObject({ description: null, targetCpmCents: 999, minEngagementRate: 4.25 });
    // Another advertiser sees neither.
    expect((await get(`/api/advertisers/${other}/campaigns`)).json()).toEqual([]);
  });

  test('rejects invalid fields, naming each', async () => {
    const response = await create({
      title: '  ', description: 'x'.repeat(501), budgetEuros: 0, targetCpmCents: 9.5, biddingDeadline: inHours(-1).toISOString(),
      platform: 'youtube', genre: 'cars', minFollowers: -1, minEngagementRate: 4.255,
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({ code: 'validation', message: 'Check the fields' });
    expect(Object.keys(response.json().error.fields).sort()).toEqual([
      'biddingDeadline', 'budgetEuros', 'description', 'genre', 'minEngagementRate', 'minFollowers', 'platform', 'targetCpmCents', 'title',
    ]);
    expect(response.json().error.fields.biddingDeadline).toBe('Must be in the future');
    for (const change of [
      { biddingDeadline: 'tomorrow' }, { budgetEuros: '1000' }, { title: 'x'.repeat(101) }, { minEngagementRate: 101 }, { budgetEuros: 2 ** 31 },
    ]) {
      expect((await create({ ...valid, ...change })).statusCode).toBe(400);
    }
    expect(errorCode(await create([]))).toBe('validation');
    expect(await db.select().from(campaigns)).toEqual([]);
  });

  test('for an unknown advertiser or an invalid ID', async () => {
    expect((await create(valid, 999)).statusCode).toBe(404);
    expect((await create(valid, 'abc' as never)).statusCode).toBe(400);
    expect((await get('/api/advertisers/0/campaigns')).statusCode).toBe(400);
    expect((await get('/api/advertisers/99999999999/campaigns')).statusCode).toBe(400);
  });
});

describe('campaign detail', () => {
  test('only for its own advertiser', async () => {
    const id = await addCampaign();
    expect((await get(`/api/advertisers/${other}/campaigns/${id}`)).statusCode).toBe(404);
    expect((await get(`/api/advertisers/${peak}/campaigns/999`)).statusCode).toBe(404);
  });

  test('sends all bids before closing and when closing failed, cheapest first, without results (decision 124)', async () => {
    const id = await addCampaign();
    await addBid(id, emma.id, emma.tiktok, 400);
    await addBid(id, ben.id, ben.tiktok, 200);
    const bidsWithoutResults = [
      { bidId: 2, creatorName: 'Ben', platform: 'tiktok', handle: '@ben.fit', amountEuros: 200, averageViews: 20_000, result: null },
      { bidId: 1, creatorName: 'Emma', platform: 'tiktok', handle: '@emma.fit', amountEuros: 400, averageViews: 40_000, result: null },
    ];
    expect(await detail(id)).toMatchObject({ state: 'open', bidCount: 2, bids: bidsWithoutResults });
    // Another advertiser still gets nothing.
    expect((await get(`/api/advertisers/${other}/campaigns/${id}`)).body).not.toMatch(/Emma|amountEuros/);

    await db.update(campaigns).set({ biddingDeadline: inHours(-1) }).where(eq(campaigns.id, id));
    expect(await detail(id)).toMatchObject({ state: 'closing', bids: bidsWithoutResults });
    await db.update(campaigns).set({ status: 'closing_failed' }).where(eq(campaigns.id, id));
    expect(await detail(id)).toMatchObject({ state: 'closing_failed', bids: bidsWithoutResults });
  });

  test('sends all bids with their results once closed, winners first', async () => {
    const id = await addCampaign({ biddingDeadline: inHours(-1), status: 'closed' });
    await addBid(id, emma.id, emma.tiktok, 400);
    await addBid(id, ben.id, ben.tiktok, 900);
    await addBid(id, carl.id, carl.tiktok, 100);
    await db.update(bids).set({ result: sql`case when amount_euros = 900 then 'lost'::bid_result else 'won'::bid_result end` });
    expect((await detail(id)).bids).toEqual([
      { bidId: 3, creatorName: 'Carl', platform: 'tiktok', handle: '@carl.tech', amountEuros: 100, averageViews: 90_000, result: 'won' },
      { bidId: 1, creatorName: 'Emma', platform: 'tiktok', handle: '@emma.fit', amountEuros: 400, averageViews: 40_000, result: 'won' },
      { bidId: 2, creatorName: 'Ben', platform: 'tiktok', handle: '@ben.fit', amountEuros: 900, averageViews: 20_000, result: 'lost' },
    ]);
  });
});

describe('close now', () => {
  test('moves the deadline to now; bidding then ends', async () => {
    const id = await addCampaign();
    expect((await closeNow(peak, id)).statusCode).toBe(204);
    const campaign = await detail(id);
    expect(campaign.state).toBe('closing');
    expect(new Date(campaign.biddingDeadline).getTime()).toBeLessThan(inHours(1).getTime());
    expect(errorCode(await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 100 }))).toBe('bidding_closed');
    // Only before the deadline.
    expect((await closeNow(peak, id)).statusCode).toBe(409);
  });

  test('not for another advertiser, an unknown or a closed campaign', async () => {
    const id = await addCampaign();
    expect((await closeNow(other, id)).statusCode).toBe(404);
    expect((await closeNow(peak, 999)).statusCode).toBe(404);
    const closed = await addCampaign({ status: 'closed', biddingDeadline: inHours(-1) });
    expect(errorCode(await closeNow(peak, closed))).toBe('bidding_closed');
    const failed = await addCampaign({ status: 'closing_failed', biddingDeadline: inHours(-1) });
    expect(errorCode(await closeNow(peak, failed))).toBe('bidding_closed');
  });
});

describe('matches', () => {
  test('ranked, each campaign once with the matching profiles, and only what the card needs', async () => {
    const low = await addCampaign({ targetCpmCents: 500, title: 'Low' }); // Emma earns 200
    const high = await addCampaign({ title: 'High', description: 'Shake', budgetEuros: 300 }); // 400 capped at 300
    const tiktokOnly = await addCampaign({ platform: 'tiktok', title: 'TikTok' }); // 400
    await addCampaign({ genre: 'tech' });
    await addCampaign({ minFollowers: 10_001 });
    await addCampaign({ biddingDeadline: inHours(-1) }); // closing
    await addCampaign({ status: 'closing_failed', biddingDeadline: inHours(-1) });
    await addBid(high, ben.id, ben.tiktok, 100);

    const list = await matchesOf(emma.id);
    expect(list.map((m) => m.campaignId)).toEqual([tiktokOnly, high, low]);
    expect(list[1]).toEqual({
      campaignId: high, title: 'High', description: 'Shake', advertiserName: 'Peak Nutrition', genre: 'fitness',
      budgetEuros: 300, targetCpmCents: 1_000, biddingDeadline: expect.any(String), bidCount: 1,
      defaultProfileId: emma.tiktok,
      profiles: [
        { profileId: emma.tiktok, platform: 'tiktok', handle: '@emma.fit', averageViews: 40_000, suggestedPriceEuros: 300, uncappedPriceEuros: 400 },
        { profileId: emma.instagram, platform: 'instagram', handle: '@emma.gram', averageViews: 15_000, suggestedPriceEuros: 150, uncappedPriceEuros: 150 },
      ],
      bid: null,
    });
    expect(list[0]!.profiles.map((p) => p.profileId)).toEqual([emma.tiktok]);
    // Ben's bid on "High" is counted but not shown.
    expect(JSON.stringify(list)).not.toContain('@ben.fit');
    expect((await matchesOf(carl.id)).map((m) => m.title)).toEqual(['Campaign']);
    expect((await get('/api/creators/999/matches')).statusCode).toBe(404);
  });

  test('a campaign bid on leaves the matches; My bids has its card, with the bid\'s profile as default (decision 128)', async () => {
    const id = await addCampaign();
    expect((await putBid(emma.id, id, { profileId: emma.instagram, amountEuros: 180 })).statusCode).toBe(204);
    expect(await matchesOf(emma.id)).toEqual([]);
    const [mine] = await bidsOf(emma.id);
    expect(mine!.card).toMatchObject({ bidCount: 1, defaultProfileId: emma.instagram, bid: { profileId: emma.instagram, amountEuros: 180 } });
    expect((await matchesOf(ben.id))[0]).toMatchObject({ bidCount: 1, bid: null });
  });
});

describe('placing and changing a bid', () => {
  test('changing keeps one bid, with the new amount, profile and time', async () => {
    const id = await addCampaign();
    expect((await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 400 })).statusCode).toBe(204);
    const [first] = await bidRows(id);
    expect((await putBid(emma.id, id, { profileId: emma.instagram, amountEuros: 1_000 })).statusCode).toBe(204);
    const rows = await bidRows(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: first!.id, socialMediaId: emma.instagram, amountEuros: 1_000, result: null });
    expect(rows[0]!.updatedAt.getTime()).toBeGreaterThan(first!.updatedAt.getTime());
  });

  test('a bid above the budget is rejected; above the target CPM is accepted', async () => {
    const id = await addCampaign();
    expect(errorCode(await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 1_001 }))).toBe('above_budget');
    expect((await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 1_000 })).statusCode).toBe(204);
  });

  test('the profile must be the creator\'s and match the campaign (decision 56)', async () => {
    const id = await addCampaign({ platform: 'tiktok' });
    expect(errorCode(await putBid(emma.id, id, { profileId: ben.tiktok, amountEuros: 100 }))).toBe('profile_not_matching');
    expect(errorCode(await putBid(emma.id, id, { profileId: emma.instagram, amountEuros: 100 }))).toBe('profile_not_matching');
    expect(errorCode(await putBid(carl.id, id, { profileId: carl.tiktok, amountEuros: 100 }))).toBe('profile_not_matching');
    expect(errorCode(await putBid(emma.id, id, { profileId: 999, amountEuros: 100 }))).toBe('profile_not_matching');
    expect(await bidRows(id)).toEqual([]);
  });

  test('invalid input, unknown IDs', async () => {
    const id = await addCampaign();
    const invalid = await putBid(emma.id, id, { profileId: 'x', amountEuros: 0.5 });
    expect(invalid.json().error).toMatchObject({ code: 'validation', fields: { profileId: expect.any(String), amountEuros: expect.any(String) } });
    expect(errorCode(await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 0 }))).toBe('validation');
    expect(errorCode(await putBid(emma.id, 999, { profileId: emma.tiktok, amountEuros: 100 }))).toBe('not_found');
    expect(errorCode(await putBid(999, id, { profileId: emma.tiktok, amountEuros: 100 }))).toBe('not_found');
    const notJson = await app.inject({
      method: 'PUT', url: `/api/creators/${emma.id}/campaigns/${id}/bid`, headers: { 'content-type': 'application/json' }, payload: '{',
    });
    expect(notJson.json()).toEqual({ error: { code: 'validation', message: 'The request is not valid' } });
  });

  test('rejected after the deadline, even before closing, and when closed or closing failed (decision 16)', async () => {
    for (const values of [
      { biddingDeadline: inHours(-1) },
      { biddingDeadline: inHours(-1), status: 'closed' as const },
      { biddingDeadline: inHours(-1), status: 'closing_failed' as const },
    ]) {
      const id = await addCampaign(values);
      const response = await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 100 });
      expect(response.statusCode).toBe(409);
      expect(errorCode(response)).toBe('bidding_closed');
      expect(await bidRows(id)).toEqual([]);
    }
  });

  test('two requests at once by the same creator both succeed, leaving one bid', async () => {
    const id = await addCampaign();
    const responses = await Promise.all(
      [100, 200, 300, 400, 500].map((amountEuros) => putBid(emma.id, id, { profileId: emma.tiktok, amountEuros })),
    );
    expect(responses.map((r) => r.statusCode)).toEqual([204, 204, 204, 204, 204]);
    expect(await bidRows(id)).toHaveLength(1);
  });
});

describe('withdrawing a bid (decision 57)', () => {
  test('deletes it: fewer bids, not bid on, out of My bids, and the creator can bid again', async () => {
    const id = await addCampaign();
    await addBid(id, ben.id, ben.tiktok, 100);
    await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 400 });
    expect((await bidsOf(emma.id))[0]!.card).toMatchObject({ bidCount: 2 });

    expect((await withdraw(emma.id, id)).statusCode).toBe(204);
    expect((await matchesOf(emma.id))[0]).toMatchObject({ bidCount: 1, bid: null });
    expect(await bidsOf(emma.id)).toEqual([]);
    expect((await detail(id)).bidCount).toBe(1);

    expect((await putBid(emma.id, id, { profileId: emma.instagram, amountEuros: 150 })).statusCode).toBe(204);
    expect((await bidsOf(emma.id))[0]!.card).toMatchObject({ bidCount: 2, bid: { profileId: emma.instagram, amountEuros: 150 } });
  });

  test('not without a bid, nor after the deadline', async () => {
    const id = await addCampaign();
    expect(errorCode(await withdraw(emma.id, id))).toBe('not_found');
    expect(errorCode(await withdraw(emma.id, 999))).toBe('not_found');
    const past = await addCampaign({ biddingDeadline: inHours(-1) });
    await addBid(past, emma.id, emma.tiktok, 400);
    expect(errorCode(await withdraw(emma.id, past))).toBe('bidding_closed');
    expect(await bidRows(past)).toHaveLength(1);
  });
});

describe('bid changes and closing lock the campaign (decisions 16, 57)', () => {
  /** Resolves when the promise settles, or with 'pending' after `ms`. */
  const settledWithin = (promise: Promise<unknown>, ms: number) =>
    Promise.race([promise.then(() => 'settled'), new Promise((r) => setTimeout(() => r('pending'), ms))]);

  /** Holds the campaign row as closing does, until `finish` is called with the status to save. */
  function holdAsClosing(campaignId: number) {
    let finish!: (status: 'open' | 'closed') => void;
    const decided = new Promise<'open' | 'closed'>((r) => (finish = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const done = db.transaction(async (tx) => {
      await tx.update(campaigns).set({ failedAttempts: 0 }).where(eq(campaigns.id, campaignId));
      locked();
      await tx.update(campaigns).set({ status: await decided }).where(eq(campaigns.id, campaignId));
    }, transactionConfig);
    return { isLocked, finish, done };
  }

  test('a bid or a withdrawal waiting for closing is rejected once the campaign is closed', async () => {
    const id = await addCampaign();
    await addBid(id, ben.id, ben.tiktok, 100);
    const closing = holdAsClosing(id);
    await closing.isLocked;
    const bid = putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 400 });
    const withdrawal = withdraw(ben.id, id);
    const whileClosing = await settledWithin(Promise.all([bid, withdrawal]), 300);
    closing.finish('closed');
    await closing.done;
    expect(whileClosing).toBe('pending');
    expect(errorCode(await bid)).toBe('bidding_closed');
    expect(errorCode(await withdrawal)).toBe('bidding_closed');
    expect((await bidRows(id)).map((b) => b.creatorId)).toEqual([ben.id]);
  });

  test('a bid waiting for a lock that is released without closing is saved', async () => {
    const id = await addCampaign();
    const closing = holdAsClosing(id);
    await closing.isLocked;
    const bid = putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 400 });
    expect(await settledWithin(bid, 300)).toBe('pending');
    closing.finish('open');
    await closing.done;
    expect((await bid).statusCode).toBe(204);
  });

  test('close now waits for a bid in progress, which is kept', async () => {
    const id = await addCampaign();
    // Keeps the bid transaction open, after its lock, for a moment.
    await db.execute(sql.raw(`
      create or replace function test_bid_change() returns trigger language plpgsql
        as $$ begin perform pg_sleep(0.5); return new; end $$;
      create trigger test_bid_change before insert on bids for each row execute function test_bid_change();
    `));
    const bid = putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 400 });
    await db.execute(sql`select pg_sleep(0.2)`);
    const close = closeNow(peak, id);
    expect(await settledWithin(close, 100)).toBe('pending');
    expect((await bid).statusCode).toBe(204);
    expect((await close).statusCode).toBe(204);
    expect(await bidRows(id)).toHaveLength(1);
    expect((await detail(id)).state).toBe('closing');
  });

  test('an unexpected database error is a 500 with no details', async () => {
    const id = await addCampaign();
    await db.execute(sql.raw(`
      create or replace function test_bid_change() returns trigger language plpgsql
        as $$ begin raise exception 'secret detail'; end $$;
      create trigger test_bid_change before insert on bids for each row execute function test_bid_change();
    `));
    const response = await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 400 });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: { code: 'internal', message: 'Something went wrong' } });
  });
});

test('My bids: the creator\'s own bids, newest first, with their state', async () => {
  const open = await addCampaign({ title: 'Open' });
  const closing = await addCampaign({ title: 'Closing' });
  const failed = await addCampaign({ title: 'Failed' });
  const won = await addCampaign({ title: 'Won' });
  const lost = await addCampaign({ title: 'Lost' });
  for (const id of [lost, won, failed, closing, open]) await putBid(emma.id, id, { profileId: emma.tiktok, amountEuros: 300 });
  await putBid(ben.id, open, { profileId: ben.tiktok, amountEuros: 100 });
  await db.update(campaigns).set({ biddingDeadline: inHours(-1) }).where(sql`${campaigns.id} <> ${open}`);
  await db.update(campaigns).set({ status: 'closing_failed' }).where(eq(campaigns.id, failed));
  await db.update(campaigns).set({ status: 'closed' }).where(sql`${campaigns.id} in (${won}, ${lost})`);
  await db.update(bids).set({ result: 'won' }).where(eq(bids.campaignId, won));
  await db.update(bids).set({ result: 'lost' }).where(eq(bids.campaignId, lost));

  expect(await bidsOf(emma.id)).toEqual([
    { campaignId: open, campaignTitle: 'Open', platform: 'tiktok', handle: '@emma.fit', amountEuros: 300, state: 'open', card: expect.objectContaining({ campaignId: open }) },
    { campaignId: closing, campaignTitle: 'Closing', platform: 'tiktok', handle: '@emma.fit', amountEuros: 300, state: 'closing', card: null },
    { campaignId: failed, campaignTitle: 'Failed', platform: 'tiktok', handle: '@emma.fit', amountEuros: 300, state: 'closing_failed', card: null },
    { campaignId: won, campaignTitle: 'Won', platform: 'tiktok', handle: '@emma.fit', amountEuros: 300, state: 'won', card: null },
    { campaignId: lost, campaignTitle: 'Lost', platform: 'tiktok', handle: '@emma.fit', amountEuros: 300, state: 'lost', card: null },
  ]);
  // A closed campaign leaves the matched list; My bids keeps it.
  expect(await matchesOf(emma.id)).toEqual([]);
  expect(await bidsOf(ben.id)).toHaveLength(1);
  expect((await get('/api/creators/999/bids')).statusCode).toBe(404);
});

describe('new advertisers and creators (decision 133)', () => {
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  const profile = {
    platform: 'tiktok', handle: 'New.One', genre: 'fitness', followers: 20_000, engagementRate: 4.25, averageViews: 30_000,
  };

  test('an advertiser needs only a name', async () => {
    const response = await post('/api/advertisers', { name: '  Bright Labs ' });
    expect(response.statusCode).toBe(201);
    const { id } = response.json<{ id: number }>();
    expect((await db.select().from(advertisers).where(eq(advertisers.id, id)))[0]!.name).toBe('Bright Labs');
    expect((await post('/api/advertisers', { name: ' ' })).json().error.fields).toEqual({ name: 'Required' });
  });

  test('a creator is saved with their profiles, which take part in matching', async () => {
    const campaign = await addCampaign();
    const response = await post('/api/creators', {
      name: 'Nina', profiles: [profile, { ...profile, platform: 'instagram', handle: '@new.one' }],
    });
    expect(response.statusCode).toBe(201);
    const { id } = response.json<{ id: number }>();
    const saved = await db.select().from(socialMedia).where(eq(socialMedia.creatorId, id)).orderBy(asc(socialMedia.id));
    expect(saved.map((p) => [p.handle, p.profileLink])).toEqual([
      ['@new.one', 'https://tiktok.example.com/new.one'],
      ['@new.one', 'https://instagram.example.com/new.one'],
    ]);
    expect((await matchesOf(id)).map((m) => m.campaignId)).toEqual([campaign]);
  });

  test('invalid fields are named by profile', async () => {
    expect((await post('/api/creators', { name: 'Nina', profiles: [] })).json().error.fields).toEqual({
      profiles: 'Add at least one profile',
    });
    const response = await post('/api/creators', {
      name: 'Nina', profiles: [profile, { ...profile, platform: 'instagram', handle: 'a b', followers: -1, engagementRate: 101, averageViews: 0 }],
    });
    expect(Object.keys(response.json().error.fields)).toEqual(
      ['handle', 'followers', 'engagementRate', 'averageViews'].map((f) => `profiles.1.${f}`),
    );
  });

  test('at most one profile per platform (decision 135)', async () => {
    const response = await post('/api/creators', { name: 'Nina', profiles: [profile, { ...profile, handle: 'two' }] });
    expect(response.json().error.fields).toEqual({ 'profiles.1.platform': 'At most one profile per platform' });
  });

  test('a handle already used on the platform saves nothing', async () => {
    const before = await db.select().from(creators);
    const response = await post('/api/creators', { name: 'Nina', profiles: [{ ...profile, platform: 'instagram' }, { ...profile, handle: '@Emma.fit' }] });
    expect(response.statusCode).toBe(400);
    expect(Object.keys(response.json().error.fields)).toEqual(['profiles.1.handle']);
    expect(await db.select().from(creators)).toEqual(before);
  });
});

test('an unknown route is a JSON 404', async () => {
  expect((await get('/api/nothing')).json()).toEqual({ error: { code: 'not_found', message: 'Not found' } });
});
