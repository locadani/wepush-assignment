import type { CampaignDetail } from '@wepush/api/contract';
import { useParams } from 'react-router';
import { CampaignBids } from '@/components/campaign-bids.tsx';
import { CloseNow } from '@/components/close-now.tsx';
import { Loaded } from '@/components/loaded.tsx';
import { Facts, Panel } from '@/components/panel.tsx';
import { StateBadge } from '@/components/state-badge.tsx';
import { Button } from '@/components/ui/button';
import {
  CAMPAIGN_PLATFORM_NAMES,
  formatCents,
  formatEuros,
  formatNumber,
  formatPercent,
  formatTime,
  GENRE_NAMES,
} from '@/lib/format.ts';
import { useLoad } from '@/lib/use-load.ts';

export function CampaignDetailPage() {
  const { advertiserId, campaignId } = useParams();
  const path = `/api/advertisers/${advertiserId}/campaigns/${campaignId}`;
  const { data, error, reload } = useLoad<CampaignDetail>(path);
  return (
    <Loaded data={data} error={error}>
      {(campaign) => (
        <>
          <Panel>
            <h1 className="flex items-center gap-2 text-xl font-semibold">
              {campaign.title} <StateBadge state={campaign.state} />
            </h1>
            {campaign.description && <p className="whitespace-pre-line">{campaign.description}</p>}
            <Facts>
              <span>Budget {formatEuros(campaign.budgetEuros)}</span>
              <span>Target CPM {formatCents(campaign.targetCpmCents)}</span>
              <span>{campaign.state === 'open' ? 'Closes' : 'Deadline'} {formatTime(campaign.biddingDeadline)}</span>
            </Facts>
            <Facts className="text-muted-foreground">
              <span>{CAMPAIGN_PLATFORM_NAMES[campaign.platform]}</span>
              <span>{GENRE_NAMES[campaign.genre]}</span>
              <span>At least {formatNumber(campaign.minFollowers)} followers</span>
              {campaign.minEngagementRate !== null && (
                <span>At least {formatPercent(campaign.minEngagementRate)} engagement rate</span>
              )}
            </Facts>
            <p>
              <b>{campaign.bidCount} {campaign.bidCount === 1 ? 'bid' : 'bids'} received.</b>
            </p>
            {campaign.state === 'closing' && (
              <div className="flex flex-wrap items-center gap-3">
                <p>The deadline has passed. Refresh to see the results once the campaign is closed.</p>
                <Button variant="outline" onClick={reload}>Refresh</Button>
              </div>
            )}
            {campaign.state === 'closing_failed' && <p>Closing failed: there are no winners or losers.</p>}
            {campaign.state === 'open' && <CloseNow path={`${path}/close-now`} onClosed={reload} />}
          </Panel>
          <CampaignBids
            bids={campaign.bids}
            closed={campaign.state === 'closed'}
            budgetEuros={campaign.budgetEuros}
          />
        </>
      )}
    </Loaded>
  );
}
