// The closing job against a real PostgreSQL (decisions 16, 31-38, 79).
import {
  advertisers,
  bids,
  campaigns,
  creators,
  lockCampaignForBids,
  setupDatabase,
  socialMedia,
  transactionConfig,
  type Db,
} from '@wepush/db';
import { createTestDatabase } from '@wepush/db/testing';
import { asc, eq, sql, type SQL } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { closeCampaign, closeOverdueCampaigns } from './closing.ts';

const HOUR = 3_600_000;

let db: Db;
let drop: () => Promise<void>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  await setupDatabase(db, { seed: false });
});

afterAll(async () => {
  await drop?.();
});

beforeEach(async () => {
  await db.execute(sql`drop trigger if exists test_bid_update on bids`);
  await db.execute(sql`truncate advertisers, creators, social_media, campaigns, bids restart identity cascade`);
});

/** Runs `body` (PL/pgSQL) before every update of a bid of the campaign, so inside closing. */
async function onBidUpdate(campaignId: number, body: string) {
  await db.execute(sql.raw(`
    create or replace function test_bid_update() returns trigger language plpgsql
      as $$ begin ${body}; return new; end $$;
    create trigger test_bid_update before update on bids for each row
      when (new.campaign_id = ${campaignId}) execute function test_bid_update();
  `));
}
const failClosingOf = (campaignId: number) => onBidUpdate(campaignId, `raise exception 'test failure'`);

let profileCount = 0;

/** A campaign (budget €1,000, target CPM €10) with one bid per new creator. */
async function addCampaign({
  deadline = new Date(Date.now() - HOUR),
  bidList = [],
}: {
  deadline?: Date | SQL;
  bidList?: { amountEuros: number; averageViews: number }[];
} = {}) {
  const [advertiser] = await db.insert(advertisers).values({ name: 'Advertiser' }).returning();
  const [campaign] = await db
    .insert(campaigns)
    .values({
      advertiserId: advertiser!.id, title: 'Campaign', budgetEuros: 1_000, targetCpmCents: 1_000,
      biddingDeadline: deadline, platform: 'both', genre: 'fitness', minFollowers: 0,
    })
    .returning();
  const bidIds: number[] = [];
  for (const { amountEuros, averageViews } of bidList) {
    const profile = await addProfile(averageViews);
    const [bid] = await db
      .insert(bids)
      .values({ campaignId: campaign!.id, socialMediaId: profile.id, creatorId: profile.creatorId, amountEuros, updatedAt: new Date() })
      .returning();
    bidIds.push(bid!.id);
  }
  return { id: campaign!.id, bidIds };
}

async function addProfile(averageViews: number) {
  const [creator] = await db.insert(creators).values({ name: 'Creator' }).returning();
  const [profile] = await db
    .insert(socialMedia)
    .values({
      creatorId: creator!.id, platform: 'tiktok', handle: `@creator${++profileCount}`, profileLink: 'https://example.com',
      genre: 'fitness', followers: 1_000, engagementRate: 5, averageViews,
    })
    .returning();
  return profile!;
}

async function campaignRow(id: number) {
  const [row] = await db.select().from(campaigns).where(eq(campaigns.id, id));
  return row!;
}

async function results(campaignId: number) {
  const rows = await db.select().from(bids).where(eq(bids.campaignId, campaignId)).orderBy(asc(bids.id));
  return rows.map((b) => b.result);
}

/** Two bids that win together and one that loses, as it would exceed the budget. */
const threeBids = [
  { amountEuros: 600, averageViews: 80_000 },
  { amountEuros: 300, averageViews: 40_000 },
  { amountEuros: 200, averageViews: 20_000 },
];

test('the sample campaign past its deadline is closed with the expected winners', async () => {
  await setupDatabase(db, { seed: true });
  expect(await closeOverdueCampaigns(db)).toEqual({ closed: 1, failed: 0 });

  const all = await db.select().from(campaigns);
  for (const campaign of all) {
    expect(campaign.status).toBe(campaign.title === 'Summer protein launch' ? 'closed' : 'open');
  }
  const summer = all.find((c) => c.title === 'Summer protein launch')!;
  const rows = await db
    .select({ name: creators.name, amountEuros: bids.amountEuros, result: bids.result })
    .from(bids)
    .innerJoin(creators, eq(bids.creatorId, creators.id))
    .where(eq(bids.campaignId, summer.id))
    .orderBy(asc(creators.name));
  expect(rows).toEqual([
    { name: 'Daniel', amountEuros: 700, result: 'won' },
    { name: 'Emma', amountEuros: 480, result: 'won' },
    { name: 'Sophie', amountEuros: 200, result: 'lost' },
  ]);
  const otherResults = await db.select({ result: bids.result }).from(bids).where(sql`${bids.campaignId} <> ${summer.id}`);
  expect(otherResults.every((b) => b.result === null)).toBe(true);
});

test('a campaign is closed once; running again changes nothing', async () => {
  const campaign = await addCampaign({ bidList: threeBids });

  expect(await closeCampaign(db, campaign.id)).toBe(true);
  expect(await campaignRow(campaign.id)).toMatchObject({ status: 'closed', failedAttempts: 0 });
  expect(await results(campaign.id)).toEqual(['won', 'won', 'lost']);

  expect(await closeCampaign(db, campaign.id)).toBe(false);
  expect(await closeOverdueCampaigns(db)).toEqual({ closed: 0, failed: 0 });
  expect(await results(campaign.id)).toEqual(['won', 'won', 'lost']);
});

test('a campaign before its deadline is not closed', async () => {
  const campaign = await addCampaign({ deadline: new Date(Date.now() + HOUR), bidList: threeBids });
  expect(await closeCampaign(db, campaign.id)).toBe(false);
  expect(await closeOverdueCampaigns(db)).toEqual({ closed: 0, failed: 0 });
  expect((await campaignRow(campaign.id)).status).toBe('open');
  expect(await results(campaign.id)).toEqual([null, null, null]);
});

test('without bids, or with no allowed combination, a campaign closes with no winners', async () => {
  const empty = await addCampaign();
  // €500 for 10,000 views is €50 per 1,000, above the target of €10.
  const tooExpensive = await addCampaign({ bidList: [{ amountEuros: 500, averageViews: 10_000 }] });
  expect(await closeOverdueCampaigns(db)).toEqual({ closed: 2, failed: 0 });
  expect((await campaignRow(empty.id)).status).toBe('closed');
  expect(await results(tooExpensive.id)).toEqual(['lost']);
});

test('all overdue campaigns are closed in one run, oldest deadline first', async () => {
  const days = (n: number) => new Date(Date.now() + n * 24 * HOUR);
  const overdue = [await addCampaign({ deadline: days(-1) }), await addCampaign({ deadline: days(-3) }), await addCampaign()];
  const future = await addCampaign({ deadline: days(1) });

  expect(await closeOverdueCampaigns(db)).toEqual({ closed: 3, failed: 0 });
  for (const { id } of overdue) expect((await campaignRow(id)).status).toBe('closed');
  expect((await campaignRow(future.id)).status).toBe('open');
});

test('concurrent runs close each campaign once', async () => {
  const overdue = [await addCampaign({ bidList: threeBids }), await addCampaign({ bidList: threeBids }), await addCampaign()];

  const runs = await Promise.all([closeOverdueCampaigns(db), closeOverdueCampaigns(db), closeOverdueCampaigns(db)]);
  expect(runs.reduce((sum, run) => sum + run.closed, 0)).toBe(3);
  expect(runs.every((run) => run.failed === 0)).toBe(true);
  for (const { id } of overdue) expect((await campaignRow(id)).status).toBe('closed');
  expect(await results(overdue[0]!.id)).toEqual(['won', 'won', 'lost']);
});

describe('a failed closing', () => {
  test('is undone entirely and counted', async () => {
    const campaign = await addCampaign({ bidList: threeBids });
    await failClosingOf(campaign.id);

    expect(await closeOverdueCampaigns(db)).toEqual({ closed: 0, failed: 1 });
    // The claim (closed) was undone with the results; only the failure count remains.
    expect(await campaignRow(campaign.id)).toMatchObject({ status: 'open', failedAttempts: 1 });
    expect(await results(campaign.id)).toEqual([null, null, null]);
  });

  test('is retried; after more than 3 failures the status becomes closing_failed', async () => {
    const campaign = await addCampaign({ bidList: threeBids });
    await failClosingOf(campaign.id);

    for (const attempts of [1, 2, 3]) {
      expect(await closeOverdueCampaigns(db)).toEqual({ closed: 0, failed: 1 });
      expect(await campaignRow(campaign.id)).toMatchObject({ status: 'open', failedAttempts: attempts });
    }
    expect(await closeOverdueCampaigns(db)).toEqual({ closed: 0, failed: 1 });
    expect(await campaignRow(campaign.id)).toMatchObject({ status: 'closing_failed', failedAttempts: 4 });

    // No longer tried, even once the cause is gone.
    await db.execute(sql`drop trigger test_bid_update on bids`);
    expect(await closeOverdueCampaigns(db)).toEqual({ closed: 0, failed: 0 });
    expect(await campaignRow(campaign.id)).toMatchObject({ status: 'closing_failed', failedAttempts: 4 });
    expect(await results(campaign.id)).toEqual([null, null, null]);
  });

  test('does not stop the other campaigns from closing', async () => {
    const failing = await addCampaign({ deadline: new Date(Date.now() - 2 * HOUR), bidList: threeBids });
    const other = await addCampaign({ bidList: threeBids });
    await failClosingOf(failing.id);

    expect(await closeOverdueCampaigns(db)).toEqual({ closed: 1, failed: 1 });
    expect((await campaignRow(failing.id)).status).toBe('open');
    expect((await campaignRow(other.id)).status).toBe('closed');
    expect(await results(other.id)).toEqual(['won', 'won', 'lost']);
  });
});

describe('bidding and closing at the same time (decision 16)', () => {
  /** Resolves when the promise settles, or with 'pending' after `ms`. */
  const settledWithin = (promise: Promise<unknown>, ms: number) =>
    Promise.race([promise.then(() => 'settled'), new Promise((r) => setTimeout(() => r('pending'), ms))]);

  test('closing waits for a bid that holds the campaign lock, and includes it', async () => {
    // A deadline one second from now by the database clock.
    const campaign = await addCampaign({ deadline: sql`now() + interval '1 second'`, bidList: [threeBids[0]!] });
    const profile = await addProfile(40_000);

    let locked!: () => void;
    let release!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const released = new Promise<void>((r) => (release = r));
    const bidding = db.transaction(async (tx) => {
      const lock = await lockCampaignForBids(tx, campaign.id);
      locked();
      await released;
      if (!lock?.acceptsBids) return false;
      await tx.insert(bids).values({
        campaignId: campaign.id, socialMediaId: profile.id, creatorId: profile.creatorId, amountEuros: 300, updatedAt: lock.now,
      });
      return true;
    }, transactionConfig);

    await isLocked;
    await db.execute(sql`select pg_sleep(1.2)`); // The deadline passes while the bid is open.
    const closing = closeCampaign(db, campaign.id);
    const whileBidOpen = await settledWithin(closing, 500);
    release(); // Before any check, so a failure does not leave the transaction open.
    expect(whileBidOpen).toBe('pending');
    expect(await bidding).toBe(true);
    expect(await closing).toBe(true);
    expect(await results(campaign.id)).toEqual(['won', 'won']);
  });

  test('a bid waiting for closing is rejected once closing has finished', async () => {
    const campaign = await addCampaign({ bidList: threeBids });
    await onBidUpdate(campaign.id, 'perform pg_sleep(0.2)'); // Keeps closing in its transaction.

    const closing = closeCampaign(db, campaign.id);
    await db.execute(sql`select pg_sleep(0.1)`);
    const bidding = db.transaction((tx) => lockCampaignForBids(tx, campaign.id), transactionConfig);
    expect(await settledWithin(bidding, 300)).toBe('pending');

    expect(await closing).toBe(true);
    expect(await bidding).toMatchObject({ acceptsBids: false, campaign: { status: 'closed' } });
  });

  test('bids are rejected after the deadline, even before closing', async () => {
    const campaign = await addCampaign();
    const lock = await db.transaction((tx) => lockCampaignForBids(tx, campaign.id), transactionConfig);
    expect(lock).toMatchObject({ acceptsBids: false, campaign: { status: 'open' } });
  });

  test('bids are accepted before the deadline', async () => {
    const campaign = await addCampaign({ deadline: new Date(Date.now() + HOUR) });
    const lock = await db.transaction((tx) => lockCampaignForBids(tx, campaign.id), transactionConfig);
    expect(lock?.acceptsBids).toBe(true);
    expect(lock?.now).toBeInstanceOf(Date);
    expect(await db.transaction((tx) => lockCampaignForBids(tx, 999), transactionConfig)).toBeUndefined();
  });
});
