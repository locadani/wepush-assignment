export const PLATFORMS = ['tiktok', 'instagram'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const CAMPAIGN_PLATFORMS = [...PLATFORMS, 'both'] as const;
export type CampaignPlatform = (typeof CAMPAIGN_PLATFORMS)[number];

// To add a genre, extend this list and generate a migration (decision 69).
export const GENRES = ['fitness', 'beauty', 'food', 'tech', 'travel'] as const;
export type Genre = (typeof GENRES)[number];

// The longest campaign title and description, checked by the API, the database and the form
// (decisions 54 and 109).
export const MAX_TITLE_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 500;

// Names of advertisers and creators, and the handle of a profile without its "@".
export const MAX_NAME_LENGTH = 100;
export const MAX_HANDLE_LENGTH = 30;

/** The sample link of a profile; it leads to no real page (decision 126). */
export const sampleProfileLink = (platform: Platform, handle: string) =>
  `https://${platform}.example.com/${handle.slice(1)}`;
