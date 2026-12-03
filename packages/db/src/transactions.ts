// Transaction rules shared by the closing job and the API (decisions 16, 32, 57, 79).
import { isBeforeDeadline } from '@wepush/core';
import { eq, sql } from 'drizzle-orm';
import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import type { Db } from './client.ts';
import { campaigns } from './schema.ts';

/**
 * Every transaction of bidding and closing runs at READ COMMITTED (PostgreSQL's default, set
 * explicitly). Closing relies on it: after waiting for a bid transaction, its next statement
 * must see the bid that was just saved. See DECISIONS.md, "Transactions".
 */
export const transactionConfig: PgTransactionConfig = { isolationLevel: 'read committed' };

export type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * The first statement of a transaction that places, changes or withdraws a bid. Locks the
 * campaign row with FOR SHARE until the transaction ends, so closing (which updates the row)
 * waits for the bid, or the bid waits for closing and is then rejected. Returns undefined for
 * an unknown campaign.
 *
 * `now` is the database clock at the start of the transaction; use it for every time check
 * of the transaction (deadline, matching) and as the bid time.
 */
export async function lockCampaignForBids(tx: Transaction, campaignId: number) {
  const [row] = await tx
    .select({ campaign: campaigns, now: sql`now()`.mapWith(campaigns.biddingDeadline) })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .for('share');
  if (row === undefined) return undefined;
  const { campaign, now } = row;
  const acceptsBids = campaign.status === 'open' && isBeforeDeadline(campaign.biddingDeadline, now);
  return { campaign, now, acceptsBids };
}
