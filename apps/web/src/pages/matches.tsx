import type { Match } from '@wepush/api/contract';
import { useState } from 'react';
import { useParams } from 'react-router';
import { BidCard } from '@/components/bid-card.tsx';
import { Loaded } from '@/components/loaded.tsx';
import { Button } from '@/components/ui/button';
import { useLoad } from '@/lib/use-load.ts';

// The filter of decision 21, applied here to the loaded list.
const FILTERS = {
  all: { label: 'All', keep: () => true },
  bid: { label: 'Bid on', keep: (match: Match) => match.bid !== null },
  notBid: { label: 'Not bid on', keep: (match: Match) => match.bid === null },
};
type Filter = keyof typeof FILTERS;

export function MatchesPage() {
  const { creatorId } = useParams();
  const { data, error, reload } = useLoad<Match[]>(`/api/creators/${creatorId}/matches`);
  const [filter, setFilter] = useState<Filter>('all');
  return (
    <>
      <div className="flex gap-2">
        {(Object.keys(FILTERS) as Filter[]).map((key) => (
          <Button key={key} variant={key === filter ? 'default' : 'outline'} aria-pressed={key === filter} onClick={() => setFilter(key)}>
            {FILTERS[key].label}
          </Button>
        ))}
      </div>
      <Loaded data={data} error={error}>
        {(matches) => (
          <>
            {!matches.some(FILTERS[filter].keep) && <p className="text-muted-foreground">No campaigns to show.</p>}
            {/* Filtered out cards are hidden, not removed, so what was typed is kept. */}
            {matches.map((match) => (
              <div key={match.campaignId} hidden={!FILTERS[filter].keep(match)}>
                <BidCard match={match} creatorId={creatorId!} onChanged={reload} />
              </div>
            ))}
          </>
        )}
      </Loaded>
    </>
  );
}
