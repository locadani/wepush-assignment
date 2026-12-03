import type { CampaignBid } from '@wepush/api/contract';
import { resultTotals } from '@wepush/core';
import { formatCents, formatEuros, formatNumber, formatPer1000Views, PLATFORM_NAMES } from '@/lib/format.ts';
import { DataTable } from './data-table.tsx';
import { Facts, Panel } from './panel.tsx';
import { StateBadge } from './state-badge.tsx';

/**
 * Every bid on the advertiser's campaign (decision 124). A closed campaign also has the results
 * and the summary line (decisions 26, 59).
 */
export function CampaignBids({ bids, closed, budgetEuros }: {
  bids: CampaignBid[];
  closed: boolean;
  budgetEuros: number;
}) {
  const totals = resultTotals(bids.filter((bid) => bid.result === 'won'));
  return (
    <>
      {closed && (
        <Panel>
          <Facts>
            <span>Spent <b>{formatEuros(totals.spentEuros)}</b> of {formatEuros(budgetEuros)}</span>
            <span><b>{formatNumber(totals.expectedViews)}</b> expected views</span>
            <span>
              {totals.pricePer1000ViewsCents === null
                ? 'No winners'
                : <><b>{formatCents(totals.pricePer1000ViewsCents)}</b> per 1,000 views</>}
            </span>
          </Facts>
        </Panel>
      )}
      <DataTable
        rows={bids}
        rowKey={(bid) => bid.bidId}
        empty={closed ? 'No bids were received.' : 'No bids yet.'}
        columns={[
          { title: 'Creator', cell: (bid) => bid.creatorName },
          { title: 'Platform', cell: (bid) => PLATFORM_NAMES[bid.platform] },
          { title: 'Handle', cell: (bid) => bid.handle },
          { title: 'Amount', cell: (bid) => formatEuros(bid.amountEuros) },
          { title: 'Expected views', cell: (bid) => formatNumber(bid.averageViews) },
          { title: 'Per 1,000', cell: (bid) => formatPer1000Views(bid.amountEuros, bid.averageViews) },
          ...(closed
            ? [{ title: 'Result', cell: (bid: CampaignBid) => bid.result && <StateBadge state={bid.result} /> }]
            : []),
        ]}
      />
    </>
  );
}
