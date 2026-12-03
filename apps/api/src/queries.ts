// Small database helpers shared by the routes.
import { advertisers, creators, type Db } from '@wepush/db';
import { eq, sql } from 'drizzle-orm';
import { notFound } from './errors.ts';

/** The database clock, used for every time check (DECISIONS.md, assumption 97). */
export async function databaseNow(db: Db): Promise<Date> {
  // Read as epoch milliseconds, so no time format has to be parsed.
  const { rows } = await db.execute<{ ms: string }>(sql`select floor(extract(epoch from now()) * 1000)::bigint as ms`);
  return new Date(Number(rows[0]!.ms));
}

/**
 * The number of bids of the campaign in the same row, for a select from `campaigns`. Names are
 * written out: Drizzle leaves out the table name of columns in a select from one table, so
 * `id` would mean the bid's ID inside this subquery.
 */
export const bidCount = sql<number>`(select count(*) from bids where bids.campaign_id = campaigns.id)`.mapWith(Number);

/** Throws `not_found` unless the advertiser exists. */
export async function requireAdvertiser(db: Db, id: number) {
  const [row] = await db.select({ id: advertisers.id }).from(advertisers).where(eq(advertisers.id, id));
  if (row === undefined) throw notFound();
}

/** Throws `not_found` unless the creator exists. */
export async function requireCreator(db: Db, id: number) {
  const [row] = await db.select({ id: creators.id }).from(creators).where(eq(creators.id, id));
  if (row === undefined) throw notFound();
}
