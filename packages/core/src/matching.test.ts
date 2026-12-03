import { describe, expect, test } from 'vitest';
import { findMatches, matches, type MatchableCampaign, type MatchableProfile } from './matching.ts';

const now = new Date('2026-12-03T12:00:00Z');
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

const profile: MatchableProfile = {
  id: 1, platform: 'tiktok', genre: 'fitness', followers: 10_000, engagementRate: 4.1, averageViews: 40_000,
};
const campaign: MatchableCampaign = {
  id: 1, platform: 'both', genre: 'fitness', minFollowers: 10_000, minEngagementRate: 4.1,
  biddingDeadline: later(60), budgetEuros: 1_000, targetCpmCents: 1_000,
};

describe('matches', () => {
  test('when every requirement is met, minimums included', () => {
    expect(matches(profile, campaign, now)).toBe(true);
    expect(matches(profile, { ...campaign, platform: 'tiktok', minEngagementRate: null }, now)).toBe(true);
  });

  test.each([
    ['the deadline has passed', { biddingDeadline: later(-1) }],
    ['it is exactly the deadline', { biddingDeadline: now }],
    ['the platform differs', { platform: 'instagram' }],
    ['the genre differs', { genre: 'food' }],
    ['followers are below the minimum', { minFollowers: 10_001 }],
    ['the engagement rate is below the minimum', { minEngagementRate: 4.11 }],
  ] as const)('not when %s', (_, change) => {
    expect(matches(profile, { ...campaign, ...change }, now)).toBe(false);
  });
});

describe('findMatches', () => {
  const anna = { ...profile, id: 1 };
  const annaInstagram = { ...profile, id: 2, platform: 'instagram', averageViews: 15_000 } as const;

  test('lists a campaign once with its matching profiles, best first', () => {
    const [match, ...rest] = findMatches([campaign], [annaInstagram, anna], now);
    expect(rest).toEqual([]);
    expect(match!.profiles.map((p) => [p.profile.id, p.suggestedPriceEuros, p.uncappedPriceEuros])).toEqual([
      [1, 400, 400],
      [2, 150, 150],
    ]);
    expect(match!.possibleEarningsEuros).toBe(400);
  });

  test('profiles with equal suggested prices go by lowest ID', () => {
    const [match] = findMatches([campaign], [{ ...anna, id: 9 }, { ...annaInstagram, averageViews: 40_000 }], now);
    expect(match!.profiles.map((p) => p.profile.id)).toEqual([2, 9]);
  });

  test('leaves out campaigns with no matching profile', () => {
    expect(findMatches([{ ...campaign, genre: 'tech' }], [anna], now)).toEqual([]);
  });

  test('ranks by possible earnings capped at the budget, then deadline, then campaign ID', () => {
    const campaigns = [
      { ...campaign, id: 1, targetCpmCents: 2_000, budgetEuros: 300 }, // 800 capped to 300
      { ...campaign, id: 2, targetCpmCents: 500, biddingDeadline: later(30) }, // 200
      { ...campaign, id: 3, targetCpmCents: 1_000 }, // 400
      { ...campaign, id: 4, targetCpmCents: 500, biddingDeadline: later(20) }, // 200, earlier deadline
      { ...campaign, id: 5, targetCpmCents: 500, biddingDeadline: later(20) }, // 200, same deadline
    ];
    const ranked = findMatches(campaigns, [anna], now).map((m) => [m.campaign.id, m.possibleEarningsEuros]);
    expect(ranked).toEqual([[3, 400], [1, 300], [4, 200], [5, 200], [2, 200]]);
  });

  test('ranks by the best of the creator\'s profiles', () => {
    const tiktokOnly = { ...campaign, id: 1, platform: 'tiktok', targetCpmCents: 900 } as const; // anna: 360
    const both = { ...campaign, id: 2, targetCpmCents: 1_000 }; // anna: 400, instagram: 150
    expect(findMatches([tiktokOnly, both], [annaInstagram, anna], now).map((m) => m.campaign.id)).toEqual([2, 1]);
  });
});
