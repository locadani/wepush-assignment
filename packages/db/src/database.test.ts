// Runs against a real PostgreSQL, in a temporary database that is dropped afterwards.
import { findMatches, isAboveBudget, isAboveTargetCpm, matches, resultTotals, selectWinners } from '@wepush/core';
import { count, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createDb, type Db } from './client.ts';
import { advertisers, bids, campaigns, creators, socialMedia } from './schema.ts';
import { setupDatabase } from './setup.ts';

const serverUrl = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5433/postgres';
const testName = `wepush_test_${process.pid}`;

let server: Db;
let db: Db;

beforeAll(async () => {
  server = createDb(serverUrl);
  await server.execute(sql.raw(`create database ${testName}`));
  const url = new URL(serverUrl);
  url.pathname = `/${testName}`;
  db = createDb(url.toString());
});

afterAll(async () => {
  await db?.$client.end();
  await server.execute(sql.raw(`drop database if exists ${testName} with (force)`));
  await server.$client.end();
});

async function rowCounts() {
  const result: number[] = [];
  for (const table of [advertisers, creators, socialMedia, campaigns, bids]) {
    const [row] = await db.select({ n: count() }).from(table);
    result.push(row!.n);
  }
  return result;
}

test('without sample data the tables are created empty', async () => {
  expect(await setupDatabase(db, { seed: false })).toBe(false);
  expect(await rowCounts()).toEqual([0, 0, 0, 0, 0]);
});

test('sample data is loaded once', async () => {
  expect(await setupDatabase(db, { seed: true })).toBe(true);
  expect(await setupDatabase(db, { seed: true })).toBe(false);
  expect(await rowCounts()).toEqual([2, 8, 12, 6, 10]);
});

// The scenarios listed in seed.ts, checked with the rules of packages/core.
describe('sample data', () => {
  async function load() {
    const [allCampaigns, profiles, allBids, allCreators] = await Promise.all([
      db.select().from(campaigns),
      db.select().from(socialMedia),
      db.select().from(bids),
      db.select().from(creators),
    ]);
    const campaign = (title: string) => allCampaigns.find((c) => c.title === title)!;
    const creatorId = (name: string) => allCreators.find((c) => c.name === name)!.id;
    const profilesOf = (name: string) => profiles.filter((p) => p.creatorId === creatorId(name));
    const profile = (id: number) => profiles.find((p) => p.id === id)!;
    return { allCampaigns, allBids, campaign, profilesOf, profile };
  }

  test('every bid was placed on a matching profile, within the budget', async () => {
    const { allCampaigns, allBids, profile } = await load();
    for (const bid of allBids) {
      const campaign = allCampaigns.find((c) => c.id === bid.campaignId)!;
      expect(matches(profile(bid.socialMediaId), campaign, bid.updatedAt)).toBe(true);
      expect(isAboveBudget(bid.amountEuros, campaign.budgetEuros)).toBe(false);
    }
  });

  test('two profiles of one creator match the same campaign', async () => {
    const { allCampaigns, campaign, profilesOf } = await load();
    const now = new Date();
    for (const [name, title] of [['Anna', 'Morning workout shake'], ['Elena', 'Weekend city breaks']]) {
      const match = findMatches(allCampaigns, profilesOf(name!), now).find((m) => m.campaign.id === campaign(title!).id);
      expect(match?.profiles).toHaveLength(2);
    }
  });

  test('suggested prices capped at the budget', async () => {
    const { allCampaigns, campaign, profilesOf } = await load();
    const now = new Date();
    for (const [name, title, uncapped, capped] of [
      ['Davide', 'Morning workout shake', 1_200, 500],
      ['Elena', 'Weekend city breaks', 525, 300],
      ['Marco', 'Quick dinner kits', 570, 400],
    ] as const) {
      const match = findMatches(allCampaigns, profilesOf(name), now).find((m) => m.campaign.id === campaign(title).id);
      expect(match?.profiles[0]).toMatchObject({ uncappedPriceEuros: uncapped, suggestedPriceEuros: capped });
    }
  });

  test('a bid above the target CPM wins, balanced by another, and one bid loses', async () => {
    const { allBids, campaign, profile, profilesOf } = await load();
    const summer = campaign('Summer protein launch');
    const competing = allBids
      .filter((b) => b.campaignId === summer.id)
      .map((b) => ({ ...b, averageViews: profile(b.socialMediaId).averageViews }));
    const winners = selectWinners(competing, summer.budgetEuros, summer.targetCpmCents);

    const annaId = profilesOf('Anna')[0]!.creatorId;
    const davideId = profilesOf('Davide')[0]!.creatorId;
    expect(competing).toHaveLength(3);
    expect(winners.map((b) => b.creatorId).sort((a, b) => a - b)).toEqual([annaId, davideId].sort((a, b) => a - b));
    const anna = winners.find((b) => b.creatorId === annaId)!;
    expect(isAboveTargetCpm(anna.amountEuros, anna.averageViews, summer.targetCpmCents)).toBe(true);
    expect(resultTotals(winners)).toEqual({ spentEuros: 1_180, expectedViews: 190_000, pricePer1000ViewsCents: 622 });
  });
});

describe('the database rejects', () => {
  const profile = {
    creatorId: 1, platform: 'tiktok', handle: '@new', profileLink: 'https://example.com',
    genre: 'tech', followers: 0, engagementRate: 1, averageViews: 1,
  } as const;
  const campaign = {
    advertiserId: 1, title: 'x', budgetEuros: 1, targetCpmCents: 1, biddingDeadline: new Date(),
    platform: 'both', genre: 'tech', minFollowers: 0,
  } as const;
  // Campaign 5 (desk gadget) has no bid from creator 1, who owns profile 1, or from creator 2.
  const bid = { campaignId: 5, socialMediaId: 1, creatorId: 1, amountEuros: 1, updatedAt: new Date() };

  const addProfile = (change: object) => db.insert(socialMedia).values({ ...profile, ...change });
  const addCampaign = (change: object) => db.insert(campaigns).values({ ...campaign, ...change });
  const addBid = (change: object) => db.insert(bids).values({ ...bid, ...change });

  test.each([
    ['negative followers', () => addProfile({ followers: -1 }), 'social_media_followers_check'],
    ['engagement rate above 100', () => addProfile({ engagementRate: 100.01 }), 'social_media_engagement_rate_check'],
    ['average views of 0', () => addProfile({ averageViews: 0 }), 'social_media_average_views_check'],
    ['a handle used twice on a platform', () => addProfile({ handle: '@anna.fit' }), 'social_media_platform_handle_unique'],
    ['a budget of 0', () => addCampaign({ budgetEuros: 0 }), 'campaigns_budget_euros_check'],
    ['a target CPM of 0', () => addCampaign({ targetCpmCents: 0 }), 'campaigns_target_cpm_cents_check'],
    ['negative minimum followers', () => addCampaign({ minFollowers: -1 }), 'campaigns_min_followers_check'],
    ['a negative minimum engagement rate', () => addCampaign({ minEngagementRate: -0.01 }), 'campaigns_min_engagement_rate_check'],
    ['negative failed attempts', () => addCampaign({ failedAttempts: -1 }), 'campaigns_failed_attempts_check'],
    ['a description over 500 characters', () => addCampaign({ description: 'a'.repeat(501) }), 'campaigns_description_check'],
    ['an unknown genre', () => addCampaign({ genre: 'cars' }), 'invalid input value for enum genre'],
    ['a missing title', () => addCampaign({ title: null }), 'null value in column "title"'],
    ['a bid of 0', () => addBid({ amountEuros: 0 }), 'bids_amount_euros_check'],
    ['a second bid on a campaign', () => addBid({ campaignId: 1 }), 'bids_campaign_id_creator_id_unique'],
    ['a profile of another creator', () => addBid({ creatorId: 2 }), 'bids_social_media_creator_fk'],
    ['an unknown campaign', () => addBid({ campaignId: 999 }), 'bids_campaign_id_campaigns_id_fk'],
  ])('%s', async (_, insert, reason) => {
    // Drizzle wraps the PostgreSQL error, which names the broken rule.
    await expect(insert()).rejects.toMatchObject({
      cause: { message: expect.stringContaining(reason) },
    });
  });
});
