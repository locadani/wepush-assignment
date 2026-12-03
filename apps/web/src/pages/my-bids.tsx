import type { MyBid } from '@wepush/api/contract';
import { useParams } from 'react-router';
import { DataTable } from '@/components/data-table.tsx';
import { Loaded } from '@/components/loaded.tsx';
import { StateBadge } from '@/components/state-badge.tsx';
import { formatEuros, PLATFORM_NAMES } from '@/lib/format.ts';
import { useLoad } from '@/lib/use-load.ts';

export function MyBidsPage() {
  const { creatorId } = useParams();
  const { data, error } = useLoad<MyBid[]>(`/api/creators/${creatorId}/bids`);
  return (
    <Loaded data={data} error={error}>
      {(bids) => (
        <DataTable
          rows={bids}
          rowKey={(bid) => bid.campaignId}
          empty="No bids yet."
          columns={[
            { title: 'Campaign', cell: (bid) => bid.campaignTitle },
            { title: 'Profile', cell: (bid) => `${PLATFORM_NAMES[bid.platform]} ${bid.handle}` },
            { title: 'Amount', cell: (bid) => formatEuros(bid.amountEuros) },
            { title: 'State', cell: (bid) => <StateBadge state={bid.state} /> },
          ]}
        />
      )}
    </Loaded>
  );
}
