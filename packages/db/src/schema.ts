// The database design of decisions 63, 64, 67-69 and 71.
import { CAMPAIGN_PLATFORMS, GENRES, MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, PLATFORMS } from '@wepush/core';
import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

export const platformEnum = pgEnum('platform', PLATFORMS);
export const campaignPlatformEnum = pgEnum('campaign_platform', CAMPAIGN_PLATFORMS);
export const genreEnum = pgEnum('genre', GENRES);
export const campaignStatusEnum = pgEnum('campaign_status', ['open', 'closed', 'closing_failed']);
export const bidResultEnum = pgEnum('bid_result', ['won', 'lost']);

const id = () => integer('id').primaryKey().generatedAlwaysAsIdentity();
// A percentage with two decimals, read as a number.
const percentage = (name: string) => numeric(name, { precision: 5, scale: 2, mode: 'number' });
const time = (name: string) => timestamp(name, { withTimezone: true });

export const advertisers = pgTable('advertisers', {
  id: id(),
  name: text('name').notNull(),
});

export const creators = pgTable('creators', {
  id: id(),
  name: text('name').notNull(),
});

export const socialMedia = pgTable(
  'social_media',
  {
    id: id(),
    creatorId: integer('creator_id').notNull().references(() => creators.id),
    platform: platformEnum('platform').notNull(),
    handle: text('handle').notNull(),
    profileLink: text('profile_link').notNull(),
    genre: genreEnum('genre').notNull(),
    followers: integer('followers').notNull(),
    engagementRate: percentage('engagement_rate').notNull(),
    averageViews: integer('average_views').notNull(),
  },
  (t) => [
    unique('social_media_platform_handle_unique').on(t.platform, t.handle),
    // Needed by the two-column foreign key of bids.
    unique('social_media_id_creator_id_unique').on(t.id, t.creatorId),
    check('social_media_followers_check', sql`${t.followers} >= 0`),
    check('social_media_engagement_rate_check', sql`${t.engagementRate} between 0 and 100`),
    check('social_media_average_views_check', sql`${t.averageViews} > 0`),
  ],
);

export const campaigns = pgTable(
  'campaigns',
  {
    id: id(),
    advertiserId: integer('advertiser_id').notNull().references(() => advertisers.id),
    title: text('title').notNull(),
    description: text('description'),
    budgetEuros: integer('budget_euros').notNull(),
    targetCpmCents: integer('target_cpm_cents').notNull(),
    biddingDeadline: time('bidding_deadline').notNull(),
    platform: campaignPlatformEnum('platform').notNull(),
    genre: genreEnum('genre').notNull(),
    minFollowers: integer('min_followers').notNull(),
    minEngagementRate: percentage('min_engagement_rate'),
    status: campaignStatusEnum('status').notNull().default('open'),
    failedAttempts: integer('failed_attempts').notNull().default(0),
  },
  (t) => [
    check('campaigns_title_check', sql`char_length(${t.title}) <= ${sql.raw(String(MAX_TITLE_LENGTH))}`),
    check('campaigns_description_check', sql`char_length(${t.description}) <= ${sql.raw(String(MAX_DESCRIPTION_LENGTH))}`),
    check('campaigns_budget_euros_check', sql`${t.budgetEuros} >= 1`),
    check('campaigns_target_cpm_cents_check', sql`${t.targetCpmCents} > 0`),
    check('campaigns_min_followers_check', sql`${t.minFollowers} >= 0`),
    check('campaigns_min_engagement_rate_check', sql`${t.minEngagementRate} between 0 and 100`),
    check('campaigns_failed_attempts_check', sql`${t.failedAttempts} >= 0`),
  ],
);

export const bids = pgTable(
  'bids',
  {
    id: id(),
    campaignId: integer('campaign_id').notNull().references(() => campaigns.id),
    socialMediaId: integer('social_media_id').notNull(),
    // Repeats the profile's owner on purpose (decision 62).
    creatorId: integer('creator_id').notNull(),
    amountEuros: integer('amount_euros').notNull(),
    result: bidResultEnum('result'),
    updatedAt: time('updated_at').notNull(),
  },
  (t) => [
    unique('bids_campaign_id_creator_id_unique').on(t.campaignId, t.creatorId),
    foreignKey({
      name: 'bids_social_media_creator_fk',
      columns: [t.socialMediaId, t.creatorId],
      foreignColumns: [socialMedia.id, socialMedia.creatorId],
    }),
    check('bids_amount_euros_check', sql`${t.amountEuros} >= 1`),
  ],
);
