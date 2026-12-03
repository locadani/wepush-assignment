import type { BidState, CampaignState } from '@wepush/api/contract';
import { Badge } from '@/components/ui/badge';

const STATES: Record<CampaignState | BidState, { label: string; className: string }> = {
  open: { label: 'Open', className: 'bg-blue-100 text-blue-900' },
  closing: { label: 'Closing', className: 'bg-amber-100 text-amber-900' },
  closed: { label: 'Closed', className: 'bg-secondary text-secondary-foreground' },
  closing_failed: { label: 'Closing failed', className: 'bg-red-100 text-red-900' },
  won: { label: 'Won', className: 'bg-green-100 text-green-900' },
  lost: { label: 'Lost', className: 'bg-secondary text-secondary-foreground' },
};

export function StateBadge({ state }: { state: CampaignState | BidState }) {
  return <Badge className={STATES[state].className}>{STATES[state].label}</Badge>;
}
