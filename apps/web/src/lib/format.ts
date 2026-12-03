// How values are shown. The interface is in English; times are local (practice 5).
import type { CampaignPlatform, Genre, Platform } from '@wepush/api/contract';
import { pricePer1000ViewsCents } from '@wepush/core';

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const formatNumber = (value: number) => whole.format(value);
export const formatEuros = (euros: number) => `€${whole.format(euros)}`;
/** Prices per 1,000 views are shown with cents (decision 51). */
export const formatCents = (cents: number) => `€${money.format(cents / 100)}`;
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatPercent = (value: number) => `${whole.format(value)}%`;

export function formatPer1000Views(amountEuros: number, views: number): string {
  const cents = pricePer1000ViewsCents(amountEuros, views);
  return cents === null ? '-' : formatCents(cents);
}

export const PLATFORM_NAMES: Record<Platform, string> = { tiktok: 'TikTok', instagram: 'Instagram' };
export const CAMPAIGN_PLATFORM_NAMES: Record<CampaignPlatform, string> = { ...PLATFORM_NAMES, both: 'TikTok or Instagram' };
export const GENRE_NAMES: Record<Genre, string> = {
  fitness: 'Fitness', beauty: 'Beauty', food: 'Food', tech: 'Tech', travel: 'Travel',
};
