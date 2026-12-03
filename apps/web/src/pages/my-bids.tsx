import type { Match, MyBid } from '@wepush/api/contract';
import { useState } from 'react';
import { useParams } from 'react-router';
import { BidCard } from '@/components/bid-card.tsx';
import { DataTable } from '@/components/data-table.tsx';
import { Loaded } from '@/components/loaded.tsx';
import { MovedNotice } from '@/components/moved-notice.tsx';
import { StateBadge } from '@/components/state-badge.tsx';
import { formatEuros, PLATFORM_NAMES } from '@/lib/format.ts';
import { useLoad } from '@/lib/use-load.ts';

/** Soonest deadline first, so a card does not move when its bid is changed. */
const byDeadline = (a: Match, b: Match) => a.biddingDeadline.localeCompare(b.biddingDeadline) || a.campaignId - b.campaignId;

/** Open bids as cards, to change or withdraw; the others below, read only (decision 128). */
export function MyBidsPage() {
  const { creatorId } = useParams();
  const { data, error, reload } = useLoad<MyBid[]>(`/api/creators/${creatorId}/bids`);
  const [withdrawn, setWithdrawn] = useState<string>();
  return (
    <>
      {withdrawn && (
        <MovedNotice
          message={`Bid on "${withdrawn}" withdrawn.`}
          to={`/creators/${creatorId}/matches`}
          link="The campaign is back in Matched campaigns"
        />
      )}
      <Loaded data={data} error={error}>
        {(bids) => {
          const cards = bids.flatMap((bid) => bid.card ?? []).sort(byDeadline);
          return (
            <>
              <h2 className="font-semibold">Open</h2>
              {cards.length === 0 && <p className="text-muted-foreground">No open bids.</p>}
              {cards.map((card) => (
                <BidCard
                  key={card.campaignId}
                  match={card}
                  creatorId={creatorId!}
                  onChanged={(action) => {
                    setWithdrawn(action === 'withdrawn' ? card.title : undefined);
                    reload();
                  }}
                />
              ))}
              <h2 className="font-semibold">Past</h2>
              <DataTable
                rows={bids.filter((bid) => bid.card === null)}
                rowKey={(bid) => bid.campaignId}
                empty="No past bids."
                columns={[
                  { title: 'Campaign', cell: (bid) => bid.campaignTitle },
                  { title: 'Profile', cell: (bid) => `${PLATFORM_NAMES[bid.platform]} ${bid.handle}` },
                  { title: 'Amount', cell: (bid) => formatEuros(bid.amountEuros) },
                  { title: 'State', cell: (bid) => <StateBadge state={bid.state} /> },
                ]}
              />
            </>
          );
        }}
      </Loaded>
    </>
  );
}
