import type { CampaignListItem } from '@wepush/api/contract';
import { Link, useParams } from 'react-router';
import { DataTable } from '@/components/data-table.tsx';
import { Loaded } from '@/components/loaded.tsx';
import { StateBadge } from '@/components/state-badge.tsx';
import { Button } from '@/components/ui/button';
import { formatEuros, formatTime } from '@/lib/format.ts';
import { useLoad } from '@/lib/use-load.ts';

export function CampaignListPage() {
  const { advertiserId } = useParams();
  const { data, error } = useLoad<CampaignListItem[]>(`/api/advertisers/${advertiserId}/campaigns`);
  return (
    <>
      <Button asChild>
        <Link to="new">New campaign</Link>
      </Button>
      <Loaded data={data} error={error}>
        {(campaigns) => (
          <DataTable
            rows={campaigns}
            rowKey={(c) => c.id}
            empty="No campaigns yet."
            columns={[
              { title: 'Title', cell: (c) => <Link to={String(c.id)} className="text-primary underline">{c.title}</Link> },
              { title: 'Status', cell: (c) => <StateBadge state={c.state} /> },
              { title: 'Deadline', cell: (c) => formatTime(c.biddingDeadline) },
              { title: 'Budget', cell: (c) => formatEuros(c.budgetEuros) },
              { title: 'Bids', cell: (c) => c.bidCount },
            ]}
          />
        )}
      </Loaded>
    </>
  );
}
