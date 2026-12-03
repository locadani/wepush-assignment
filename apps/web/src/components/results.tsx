import type { CampaignResult } from '@wepush/api/contract';
import { resultTotals } from '@wepush/core';
import { formatCents, formatEuros, formatNumber, formatPer1000Views, PLATFORM_NAMES } from '@/lib/format.ts';
import { DataTable } from './data-table.tsx';
import { Facts, Panel } from './panel.tsx';
import { StateBadge } from './state-badge.tsx';

/** The results of a closed campaign: the summary line and every bid (decisions 26, 59). */
export function Results({ results, budgetEuros, targetCpmCents }: {
  results: CampaignResult[];
  budgetEuros: number;
  targetCpmCents: number;
}) {
  const totals = resultTotals(results.filter((bid) => bid.result === 'won'));
  return (
    <>
      <Panel>
        <Facts>
          <span>Spent <b>{formatEuros(totals.spentEuros)}</b> of {formatEuros(budgetEuros)}</span>
          <span><b>{formatNumber(totals.expectedViews)}</b> expected views</span>
          <span>
            {totals.pricePer1000ViewsCents === null
              ? 'No winners'
              : <><b>{formatCents(totals.pricePer1000ViewsCents)}</b> per 1,000 views</>}
            {' '}(target {formatCents(targetCpmCents)})
          </span>
        </Facts>
      </Panel>
      <DataTable
        rows={results}
        rowKey={(bid) => bid.bidId}
        empty="No bids were received."
        columns={[
          { title: 'Creator', cell: (bid) => bid.creatorName },
          { title: 'Platform', cell: (bid) => PLATFORM_NAMES[bid.platform] },
          { title: 'Handle', cell: (bid) => bid.handle },
          { title: 'Amount', cell: (bid) => formatEuros(bid.amountEuros) },
          { title: 'Expected views', cell: (bid) => formatNumber(bid.averageViews) },
          { title: 'Per 1,000', cell: (bid) => formatPer1000Views(bid.amountEuros, bid.averageViews) },
          { title: 'Result', cell: (bid) => <StateBadge state={bid.result} /> },
        ]}
      />
    </>
  );
}
