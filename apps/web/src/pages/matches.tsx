import type { Match } from '@wepush/api/contract';
import { useState } from 'react';
import { useParams } from 'react-router';
import { BidCard } from '@/components/bid-card.tsx';
import { Loaded } from '@/components/loaded.tsx';
import { MovedNotice } from '@/components/moved-notice.tsx';
import { useLoad } from '@/lib/use-load.ts';

/** The matched campaigns not bid on yet (decision 128). */
export function MatchesPage() {
  const { creatorId } = useParams();
  const { data, error, reload } = useLoad<Match[]>(`/api/creators/${creatorId}/matches`);
  const [placed, setPlaced] = useState<string>();
  return (
    <>
      <h2 className="font-semibold">Matched campaigns</h2>
      {placed && <MovedNotice message={`Bid on "${placed}" saved.`} to={`/creators/${creatorId}/bids`} link="See it in My bids" />}
      <Loaded data={data} error={error}>
        {(matches) => (
          <>
            {matches.length === 0 && <p className="text-muted-foreground">No campaigns to show.</p>}
            {matches.map((match) => (
              <BidCard
                key={match.campaignId}
                match={match}
                creatorId={creatorId!}
                onChanged={() => {
                  setPlaced(match.title);
                  reload();
                }}
              />
            ))}
          </>
        )}
      </Loaded>
    </>
  );
}
