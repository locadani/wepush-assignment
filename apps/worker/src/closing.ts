// The closing job (decisions 31, 32, 34, 35, 38, 79). Transactions are explained in
// DECISIONS.md, "Transactions".
import { selectWinners } from '@wepush/core';
import { bids, campaigns, socialMedia, transactionConfig, type Db } from '@wepush/db';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';

/** After more failures than this, the campaign is no longer tried (decision 35). */
export const MAX_FAILED_ATTEMPTS = 3;

/** Open campaigns whose deadline has passed, by the database clock. */
const isOverdue = and(eq(campaigns.status, 'open'), lte(campaigns.biddingDeadline, sql`now()`));

/**
 * Closes one campaign in one transaction: claims it (open -> closed), picks the winners and
 * saves won or lost on every bid. Returns false, changing nothing, if the campaign is not
 * open or its deadline has not passed (for example, another run closed it already).
 */
export async function closeCampaign(db: Db, campaignId: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Waits for any bid transaction holding the campaign row (FOR SHARE), then checks again.
    const [campaign] = await tx
      .update(campaigns)
      .set({ status: 'closed' })
      .where(and(eq(campaigns.id, campaignId), isOverdue))
      .returning({ budgetEuros: campaigns.budgetEuros, targetCpmCents: campaigns.targetCpmCents });
    if (campaign === undefined) return false;

    // Ordered by bid ID for repeatable results (assumption 95).
    const competing = await tx
      .select({
        id: bids.id,
        amountEuros: bids.amountEuros,
        averageViews: socialMedia.averageViews,
        updatedAt: bids.updatedAt,
      })
      .from(bids)
      .innerJoin(socialMedia, eq(bids.socialMediaId, socialMedia.id))
      .where(eq(bids.campaignId, campaignId))
      .orderBy(asc(bids.id));
    const winners = selectWinners(competing, campaign.budgetEuros, campaign.targetCpmCents);

    await tx.update(bids).set({ result: 'lost' }).where(eq(bids.campaignId, campaignId));
    if (winners.length > 0) {
      await tx.update(bids).set({ result: 'won' }).where(inArray(bids.id, winners.map((b) => b.id)));
    }
    return true;
  }, transactionConfig);
}

/**
 * Counts a failed closing, after its transaction was undone. After more than
 * MAX_FAILED_ATTEMPTS failures the status becomes `closing_failed` (decision 35).
 */
async function recordFailure(db: Db, campaignId: number) {
  // In SET, `failed_attempts` is the value before this update.
  const [row] = await db
    .update(campaigns)
    .set({
      failedAttempts: sql`${campaigns.failedAttempts} + 1`,
      status: sql`case when ${campaigns.failedAttempts} + 1 > ${MAX_FAILED_ATTEMPTS}
        then 'closing_failed'::campaign_status else ${campaigns.status} end`,
    })
    .where(and(eq(campaigns.id, campaignId), eq(campaigns.status, 'open')))
    .returning({ failedAttempts: campaigns.failedAttempts, status: campaigns.status });
  return row;
}

/**
 * One run of the job: closes every overdue campaign, one at a time, oldest deadline first
 * (decision 38). A failure is logged and counted, and the run goes on with the others
 * (decision 34).
 */
export async function closeOverdueCampaigns(db: Db): Promise<{ closed: number; failed: number }> {
  const overdue = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(isOverdue)
    .orderBy(asc(campaigns.biddingDeadline), asc(campaigns.id));

  const summary = { closed: 0, failed: 0 };
  for (const { id } of overdue) {
    try {
      if (await closeCampaign(db, id)) {
        summary.closed++;
        console.log(`Campaign ${id} closed.`);
      }
    } catch (error) {
      summary.failed++;
      console.error(`Closing campaign ${id} failed.`, error);
      try {
        const row = await recordFailure(db, id);
        if (row) console.error(`Campaign ${id}: ${row.failedAttempts} failed attempts, status ${row.status}.`);
      } catch (recordError) {
        // Known limit of decision 35: if the database cannot be reached, the failure is not counted.
        console.error(`Could not count the failure of campaign ${id}.`, recordError);
      }
    }
  }
  return summary;
}
