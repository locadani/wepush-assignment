// Made-up sample data (decision 47).
//
// Scenarios covered:
// - Two profiles of one creator match a campaign: Anna on "Morning workout shake",
//   Elena on "Weekend city breaks".
// - Suggested price capped at the budget: Davide on "Morning workout shake" (1,200 -> 500),
//   Elena on "Weekend city breaks" (525 -> 300), Marco on "Quick dinner kits" (570 -> 400).
// - "Summer protein launch" (closed by the worker on its first run): Davide (700 for 150,000
//   views) and Anna (480 for 40,000 views) win with 1,180 of 1,200 euros. Anna asks 12 euros
//   per 1,000 views, above the target of 10; together they are at 6.2105, shown as 6.22
//   (rounded up, decision 93). Sara loses, because all three bids (1,380) exceed the budget.
import { count } from 'drizzle-orm';
import type { Db } from './client.ts';
import { advertisers, bids, campaigns, creators, socialMedia } from './schema.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Profile = Omit<typeof socialMedia.$inferInsert, 'creatorId' | 'profileLink'>;
type Campaign = Omit<typeof campaigns.$inferInsert, 'advertiserId' | 'biddingDeadline'>;

function profileLink({ platform, handle }: Profile): string {
  return platform === 'tiktok'
    ? `https://www.tiktok.com/${handle}`
    : `https://www.instagram.com/${handle.slice(1)}`;
}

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
        .values(profiles.map((p) => ({ ...p, creatorId: creator!.id, profileLink: profileLink(p) })))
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

    const [annaTiktok] = await addCreator(
      'Anna',
      { platform: 'tiktok', handle: '@anna.fit', genre: 'fitness', followers: 85_000, engagementRate: 6.4, averageViews: 40_000 },
      { platform: 'instagram', handle: '@anna.fit', genre: 'fitness', followers: 32_000, engagementRate: 4.1, averageViews: 15_000 },
    );
    const [marcoTiktok, marcoInstagram] = await addCreator(
      'Marco',
      { platform: 'tiktok', handle: '@marco.cooks', genre: 'food', followers: 120_000, engagementRate: 5.2, averageViews: 60_000 },
      { platform: 'instagram', handle: '@marco.travels', genre: 'travel', followers: 18_000, engagementRate: 3.8, averageViews: 7_000 },
    );
    const [giuliaInstagram] = await addCreator(
      'Giulia',
      { platform: 'instagram', handle: '@giulia.glow', genre: 'beauty', followers: 64_000, engagementRate: 4.75, averageViews: 25_000 },
      { platform: 'tiktok', handle: '@giulia.glow', genre: 'beauty', followers: 150_000, engagementRate: 7.1, averageViews: 80_000 },
    );
    const [lucaTiktok] = await addCreator('Luca', {
      platform: 'tiktok', handle: '@luca.bytes', genre: 'tech', followers: 45_000, engagementRate: 5.9, averageViews: 22_000,
    });
    const [saraInstagram] = await addCreator('Sara', {
      platform: 'instagram', handle: '@sara.moves', genre: 'fitness', followers: 22_000, engagementRate: 8.3, averageViews: 12_000,
    });
    const [davideTiktok] = await addCreator('Davide', {
      platform: 'tiktok', handle: '@davide.lifts', genre: 'fitness', followers: 300_000, engagementRate: 3.2, averageViews: 150_000,
    });
    await addCreator(
      'Elena',
      { platform: 'instagram', handle: '@elena.wanders', genre: 'travel', followers: 95_000, engagementRate: 4.4, averageViews: 35_000 },
      { platform: 'tiktok', handle: '@elena.wanders', genre: 'travel', followers: 40_000, engagementRate: 6.0, averageViews: 18_000 },
    );
    const [paoloInstagram] = await addCreator('Paolo', {
      platform: 'instagram', handle: '@paolo.eats', genre: 'food', followers: 9_000, engagementRate: 9.5, averageViews: 4_000,
    });

    // Already past its deadline but still open: the worker closes it with the real logic.
    const summer = await addCampaign(peak, -HOUR, {
      title: 'Summer protein launch',
      description: 'One short video showing our new protein bar during a workout.',
      budgetEuros: 1_200, targetCpmCents: 1_000, platform: 'both', genre: 'fitness',
      minFollowers: 10_000,
    });
    await addBid(summer, davideTiktok, 700, 2 * DAY);
    await addBid(summer, annaTiktok, 480, DAY);
    await addBid(summer, saraInstagram, 200, 5 * HOUR);

    const shake = await addCampaign(peak, 10 * MINUTE, {
      title: 'Morning workout shake',
      description: 'Show how you prepare our shake before training.',
      budgetEuros: 500, targetCpmCents: 800, platform: 'both', genre: 'fitness',
      minFollowers: 10_000,
    });
    await addBid(shake, annaTiktok, 300, 3 * HOUR);
    await addBid(shake, saraInstagram, 100, 2 * HOUR);

    const skincare = await addCampaign(bright, 2 * DAY, {
      title: 'Skincare routine',
      description: 'Include our face cream in your evening routine.',
      budgetEuros: 800, targetCpmCents: 1_200, platform: 'instagram', genre: 'beauty',
      minFollowers: 20_000, minEngagementRate: 4,
    });
    await addBid(skincare, giuliaInstagram, 300, 4 * HOUR);

    const cityBreaks = await addCampaign(bright, 3 * DAY, {
      title: 'Weekend city breaks',
      description: 'A weekend in a city of your choice, planned with our app.',
      budgetEuros: 300, targetCpmCents: 1_500, platform: 'both', genre: 'travel',
      minFollowers: 5_000,
    });
    await addBid(cityBreaks, marcoInstagram, 100, 6 * HOUR);

    const gadget = await addCampaign(bright, 5 * DAY, {
      title: 'Desk gadget review',
      description: null,
      budgetEuros: 600, targetCpmCents: 2_000, platform: 'tiktok', genre: 'tech',
      minFollowers: 10_000, minEngagementRate: 5,
    });
    await addBid(gadget, lucaTiktok, 450, HOUR);

    const dinner = await addCampaign(peak, 7 * DAY, {
      title: 'Quick dinner kits',
      description: 'Cook one of our dinner kits in under a minute of video.',
      budgetEuros: 400, targetCpmCents: 950, platform: 'both', genre: 'food',
      minFollowers: 1_000,
    });
    await addBid(dinner, marcoTiktok, 380, 8 * HOUR);
    await addBid(dinner, paoloInstagram, 40, 7 * HOUR);

    return true;
  });
}
