import type { BidRequest, Match } from '@wepush/api/contract';
import { isAboveBudget, isAboveTargetCpm } from '@wepush/core';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { put, remove, toFailure, type ApiFailure } from '@/lib/api.ts';
import {
  formatCents,
  formatEuros,
  formatNumber,
  formatPer1000Views,
  formatTime,
  GENRE_NAMES,
  PLATFORM_NAMES,
} from '@/lib/format.ts';
import { parseWholeNumber } from '@/lib/input.ts';
import { ErrorMessage } from './error-message.tsx';
import { FieldError } from './form-field.tsx';
import { Facts, Notice, Panel } from './panel.tsx';

export type BidAction = 'saved' | 'withdrawn';

/** One matched campaign, where the creator places, changes or withdraws the bid (decisions 14, 17, 29, 57, 128). */
export function BidCard({ match, creatorId, onChanged }: { match: Match; creatorId: string; onChanged: (action: BidAction) => void }) {
  const [profileId, setProfileId] = useState(match.defaultProfileId);
  // `null` until the creator types: the field then shows the bid, or else the suggested price.
  const [typed, setTyped] = useState<string | null>(null);
  const [failure, setFailure] = useState<ApiFailure>();
  const [message, setMessage] = useState<string>();
  const [sending, setSending] = useState(false);

  const { bid, budgetEuros, targetCpmCents } = match;
  // The selected profile may no longer be in the list after a reload.
  const profile = match.profiles.find((p) => p.profileId === profileId) ?? match.profiles[0]!;
  const bidProfile = bid && match.profiles.find((p) => p.profileId === bid.profileId);
  // A suggestion of €0 leaves the field empty (decision 55).
  const suggested = profile.suggestedPriceEuros > 0 ? String(profile.suggestedPriceEuros) : '';
  const text = typed ?? (bid ? String(bid.amountEuros) : suggested);
  const amount = parseWholeNumber(text);
  const path = `/api/creators/${creatorId}/campaigns/${match.campaignId}/bid`;
  // The server rejects it too; this only says so before sending (decision 136).
  const overBudget = amount !== null && isAboveBudget(amount, budgetEuros);
  const id = (name: string) => `${name}-${match.campaignId}`;

  /** The outcome of the last action no longer applies once the creator changes something. */
  function clearOutcome() {
    setFailure(undefined);
    setMessage(undefined);
  }

  async function run(action: () => Promise<void>, done: BidAction) {
    setSending(true);
    clearOutcome();
    try {
      await action();
      setTyped(null);
      setMessage(done === 'saved' ? 'Bid saved.' : 'Bid withdrawn.');
      onChanged(done);
    } catch (error) {
      setFailure(toFailure(error));
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (overBudget) return;
    // Text that is not a whole number is sent as it is, for the server to reject.
    const body = { profileId: profile.profileId, amountEuros: amount ?? (text as unknown as number) } satisfies BidRequest;
    void run(() => put(path, body), 'saved');
  }

  const fieldErrors = Object.values(failure?.fields ?? {});

  return (
    <Panel className={bid ? 'border-l-4 border-l-primary' : ''}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          {match.title}
          {bid && <Badge>You bid {formatEuros(bid.amountEuros)}</Badge>}
        </h2>
        <span>Closes {formatTime(match.biddingDeadline)}</span>
      </div>
      <Facts className="text-muted-foreground">
        <span>{match.advertiserName}</span>
        <span>{GENRE_NAMES[match.genre]}</span>
        <span>{match.bidCount} {match.bidCount === 1 ? 'bid' : 'bids'}</span>
        {bidProfile && <span>Your bid uses {PLATFORM_NAMES[bidProfile.platform]} {bidProfile.handle}</span>}
      </Facts>
      {match.description && <p className="whitespace-pre-line">{match.description}</p>}

      <div className="flex items-center gap-2">
        <Label htmlFor={id('profile')}>Profile</Label>
        {/* With one matching profile there is nothing to choose. */}
        <NativeSelect
          id={id('profile')}
          value={profile.profileId}
          disabled={match.profiles.length === 1}
          onChange={(event) => {
            setProfileId(Number(event.target.value));
            clearOutcome();
          }}
        >
          {match.profiles.map((p) => (
            <NativeSelectOption key={p.profileId} value={p.profileId}>
              {PLATFORM_NAMES[p.platform]} {p.handle}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <Facts>
        <span>Budget <b>{formatEuros(budgetEuros)}</b></span>
        <span>Target CPM <b>{formatCents(targetCpmCents)}</b></span>
        <span>Your average views <b>{formatNumber(profile.averageViews)}</b></span>
      </Facts>
      <p>Suggested price <b>{profile.suggestedPriceEuros === 0 ? 'below €1' : formatEuros(profile.suggestedPriceEuros)}</b></p>
      {isAboveBudget(profile.uncappedPriceEuros, budgetEuros) && (
        <Notice>
          Capped at the budget: your views at the target CPM would be {formatEuros(profile.uncappedPriceEuros)}, which is{' '}
          {formatEuros(profile.uncappedPriceEuros - budgetEuros)} more than the {formatEuros(budgetEuros)} budget.
        </Notice>
      )}

      <form onSubmit={submit} noValidate className="space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor={id('amount')}>Your bid (€)</Label>
          <Input
            id={id('amount')}
            className="w-32"
            inputMode="numeric"
            value={text}
            aria-invalid={overBudget}
            onChange={(event) => {
              setTyped(event.target.value);
              clearOutcome();
            }}
          />
          {amount !== null && amount > 0 && <span>= {formatPer1000Views(amount, profile.averageViews)} per 1,000 views</span>}
          <Button type="submit" disabled={sending || overBudget}>{bid ? 'Change bid' : 'Place bid'}</Button>
          {bid && (
            <Button type="button" variant="outline" disabled={sending} onClick={() => run(() => remove(path), 'withdrawn')}>
              Withdraw bid
            </Button>
          )}
        </div>
        {overBudget && <FieldError message={`Your bid is above the ${formatEuros(budgetEuros)} budget.`} />}
        {fieldErrors.map((error) => <FieldError key={error} message={error} />)}
      </form>
      {!overBudget && amount !== null && amount > 0 && isAboveTargetCpm(amount, profile.averageViews, targetCpmCents) && (
        <Notice>Your price per 1,000 views is above the target, so you can win only if other bids bring the average down.</Notice>
      )}
      {failure && <ErrorMessage message={failure.message} />}
      {message && <p role="status" className="text-green-800">{message}</p>}
      <p className="text-muted-foreground">
        The advertiser gets the most views possible within the budget and an average of {formatCents(targetCpmCents)} per
        1,000 views. Asking less improves your chances.
      </p>
    </Panel>
  );
}
