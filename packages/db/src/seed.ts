// Made-up sample data (decision 47).
//
// Scenarios covered:
// - Two profiles of one creator match a campaign: Emma on "Morning workout shake",
//   Chloe on "Weekend city breaks".
// - Suggested price capped at the budget: Daniel on "Morning workout shake" (1,200 -> 500),
//   Chloe on "Weekend city breaks" (525 -> 300), Jack on "Quick dinner kits" (570 -> 400).
// - "Summer protein launch" (closed by the worker on its first run): Daniel (700 for 150,000
//   views) and Emma (480 for 40,000 views) win with 1,180 of 1,200 euros. Emma asks 12 euros
//   per 1,000 views, above the target of 10; together they are at 6.2105, shown as 6.22
//   (rounded up, decision 93). Sophie loses, because all three bids (1,380) exceed the budget.
import { sampleProfileLink } from '@wepush/core';
import { count } from 'drizzle-orm';
import type { Db } from './client.ts';
import { advertisers, bids, campaigns, creators, socialMedia } from './schema.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Profile = Omit<typeof socialMedia.$inferInsert, 'creatorId' | 'profileLink'>;
type Campaign = Omit<typeof campaigns.$inferInsert, 'advertiserId' | 'biddingDeadline'>;

/**
 * Loads the sample data, with times relative to `now`, only if there are no advertisers
 * and no creators yet. Returns whether it was loaded.
 */
export async function loadSampleData(db: Db, now: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [advertiserRows] = await tx.select({ n: count() }).from(advertisers);
    const [creatorRows] = await tx.select({ n: count() }).from(creators);
    if (advertiserRows!.n > 0 || creatorRows!.n > 0) return false;

    const fromNow = (ms: number) => new Date(now.getTime() + ms);

    async function addAdvertiser(name: string) {
      const [row] = await tx.insert(advertisers).values({ name }).returning();
      return row!.id;
    }

    async function addCreator(name: string, ...profiles: Profile[]) {
      const [creator] = await tx.insert(creators).values({ name }).returning();
      return tx
        .insert(socialMedia)
        .values(profiles.map((p) => ({ ...p, creatorId: creator!.id, profileLink: sampleProfileLink(p.platform, p.handle) })))
        .returning();
    }

    async function addCampaign(advertiserId: number, deadlineIn: number, campaign: Campaign) {
      const [row] = await tx
        .insert(campaigns)
        .values({ ...campaign, advertiserId, biddingDeadline: fromNow(deadlineIn) })
        .returning();
      return row!.id;
    }

    async function addBid(
      campaignId: number,
      profile: { id: number; creatorId: number } | undefined,
      amountEuros: number,
      placedAgo: number,
    ) {
      await tx.insert(bids).values({
        campaignId,
        socialMediaId: profile!.id,
        creatorId: profile!.creatorId,
        amountEuros,
        updatedAt: fromNow(-placedAgo),
      });
    }

    const peak = await addAdvertiser('Peak Nutrition');
    const bright = await addAdvertiser('Bright Labs');

    const [emmaTiktok] = await addCreator(
      'Emma',
      { platform: 'tiktok', handle: '@emma.fit', genre: 'fitness', followers: 85_000, engagementRate: 6.4, averageViews: 40_000 },
      { platform: 'instagram', handle: '@emma.fit', genre: 'fitness', followers: 32_000, engagementRate: 4.1, averageViews: 15_000 },
    );
    const [jackTiktok, jackInstagram] = await addCreator(
      'Jack',
      { platform: 'tiktok', handle: '@jack.cooks', genre: 'food', followers: 120_000, engagementRate: 5.2, averageViews: 60_000 },
      { platform: 'instagram', handle: '@jack.travels', genre: 'travel', followers: 18_000, engagementRate: 3.8, averageViews: 7_000 },
    );
    const [graceInstagram] = await addCreator(
      'Grace',
      { platform: 'instagram', handle: '@grace.glow', genre: 'beauty', followers: 64_000, engagementRate: 4.75, averageViews: 25_000 },
      { platform: 'tiktok', handle: '@grace.glow', genre: 'beauty', followers: 150_000, engagementRate: 7.1, averageViews: 80_000 },
    );
    const [liamTiktok] = await addCreator('Liam', {
      platform: 'tiktok', handle: '@liam.bytes', genre: 'tech', followers: 45_000, engagementRate: 5.9, averageViews: 22_000,
    });
    const [sophieInstagram] = await addCreator('Sophie', {
      platform: 'instagram', handle: '@sophie.moves', genre: 'fitness', followers: 22_000, engagementRate: 8.3, averageViews: 12_000,
    });
    const [danielTiktok] = await addCreator('Daniel', {
      platform: 'tiktok', handle: '@daniel.lifts', genre: 'fitness', followers: 300_000, engagementRate: 3.2, averageViews: 150_000,
    });
    await addCreator(
      'Chloe',
      { platform: 'instagram', handle: '@chloe.wanders', genre: 'travel', followers: 95_000, engagementRate: 4.4, averageViews: 35_000 },
      { platform: 'tiktok', handle: '@chloe.wanders', genre: 'travel', followers: 40_000, engagementRate: 6.0, averageViews: 18_000 },
    );
    const [harryInstagram] = await addCreator('Harry', {
      platform: 'instagram', handle: '@harry.eats', genre: 'food', followers: 9_000, engagementRate: 9.5, averageViews: 4_000,
    });

    // Already past its deadline but still open: the worker closes it with the real logic.
    const summer = await addCampaign(peak, -HOUR, {
      title: 'Summer protein launch',
      description: 'One short video showing our new protein bar during a workout.',
      budgetEuros: 1_200, targetCpmCents: 1_000, platform: 'both', genre: 'fitness',
      minFollowers: 10_000,
    });
    await addBid(summer, danielTiktok, 700, 2 * DAY);
    await addBid(summer, emmaTiktok, 480, DAY);
    await addBid(summer, sophieInstagram, 200, 5 * HOUR);

    const shake = await addCampaign(peak, 10 * MINUTE, {
      title: 'Morning workout shake',
      description: 'Show how you prepare our shake before training.',
      budgetEuros: 500, targetCpmCents: 800, platform: 'both', genre: 'fitness',
      minFollowers: 10_000,
    });
    await addBid(shake, emmaTiktok, 300, 3 * HOUR);
    await addBid(shake, sophieInstagram, 100, 2 * HOUR);

    const skincare = await addCampaign(bright, 2 * DAY, {
      title: 'Skincare routine',
      description: 'Include our face cream in your evening routine.',
      budgetEuros: 800, targetCpmCents: 1_200, platform: 'instagram', genre: 'beauty',
      minFollowers: 20_000, minEngagementRate: 4,
    });
    await addBid(skincare, graceInstagram, 300, 4 * HOUR);

    const cityBreaks = await addCampaign(bright, 3 * DAY, {
      title: 'Weekend city breaks',
      description: 'A weekend in a city of your choice, planned with our app.',
      budgetEuros: 300, targetCpmCents: 1_500, platform: 'both', genre: 'travel',
      minFollowers: 5_000,
    });
    await addBid(cityBreaks, jackInstagram, 100, 6 * HOUR);

    const gadget = await addCampaign(bright, 5 * DAY, {
      title: 'Desk gadget review',
      description: null,
      budgetEuros: 600, targetCpmCents: 2_000, platform: 'tiktok', genre: 'tech',
      minFollowers: 10_000, minEngagementRate: 5,
    });
    await addBid(gadget, liamTiktok, 450, HOUR);

    const dinner = await addCampaign(peak, 7 * DAY, {
      title: 'Quick dinner kits',
      description: 'Cook one of our dinner kits in under a minute of video.',
      budgetEuros: 400, targetCpmCents: 950, platform: 'both', genre: 'food',
      minFollowers: 1_000,
    });
    await addBid(dinner, jackTiktok, 380, 8 * HOUR);
    await addBid(dinner, harryInstagram, 40, 7 * HOUR);

    return true;
  });
}
