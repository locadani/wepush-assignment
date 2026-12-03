import type { CampaignPlatform, Genre, NewCampaignRequest, NewCampaignResponse } from '@wepush/api/contract';
import { CAMPAIGN_PLATFORMS, GENRES, MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from '@wepush/core';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ErrorMessage } from '@/components/error-message.tsx';
import { FormField } from '@/components/form-field.tsx';
import { Panel } from '@/components/panel.tsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { post, toFailure, type ApiFailure } from '@/lib/api.ts';
import { CAMPAIGN_PLATFORM_NAMES, GENRE_NAMES } from '@/lib/format.ts';
import { localToUtc, parseCents, parseWholeNumber } from '@/lib/input.ts';

const EMPTY = {
  title: '',
  description: '',
  budgetEuros: '',
  targetCpm: '',
  biddingDeadline: '',
  platform: CAMPAIGN_PLATFORMS[0] as CampaignPlatform,
  genre: GENRES[0] as Genre,
  minFollowers: '0',
  minEngagementRate: '',
};
type Form = typeof EMPTY;

/** What is sent. Text that is not a number is sent as it is, for the server to reject. */
function toRequest(form: Form) {
  const engagement = form.minEngagementRate.trim();
  return {
    title: form.title,
    description: form.description || null,
    budgetEuros: parseWholeNumber(form.budgetEuros) ?? form.budgetEuros,
    targetCpmCents: parseCents(form.targetCpm) ?? form.targetCpm,
    biddingDeadline: localToUtc(form.biddingDeadline),
    platform: form.platform,
    genre: form.genre,
    minFollowers: parseWholeNumber(form.minFollowers) ?? form.minFollowers,
    minEngagementRate: engagement === '' ? null : /^\d+(\.\d+)?$/.test(engagement) ? Number(engagement) : engagement,
  } satisfies Record<keyof NewCampaignRequest, unknown>;
}

export function NewCampaignPage() {
  const { advertiserId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [failure, setFailure] = useState<ApiFailure>();
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setFailure(undefined);
    try {
      const { id } = await post<NewCampaignResponse>(`/api/advertisers/${advertiserId}/campaigns`, toRequest(form));
      navigate(`/advertisers/${advertiserId}/campaigns/${id}`);
    } catch (error) {
      setFailure(toFailure(error));
      setSending(false);
    }
  }

  /** The common properties of the input of one form value. */
  const field = (name: keyof Form) => ({
    id: name,
    value: form[name],
    onChange: (event: { target: { value: string } }) => setForm((old) => ({ ...old, [name]: event.target.value })),
  });
  const errors = failure?.fields ?? {};

  return (
    <>
      <h1 className="text-xl font-semibold">New campaign</h1>
      <Panel>
        <form onSubmit={submit} noValidate className="space-y-3">
          <FormField id="title" label="Title" error={errors.title}>
            <Input {...field('title')} maxLength={MAX_TITLE_LENGTH} />
          </FormField>
          <FormField id="description" label="Description (optional)" error={errors.description}>
            <Textarea {...field('description')} maxLength={MAX_DESCRIPTION_LENGTH} />
          </FormField>
          <FormField id="budgetEuros" label="Budget (€, whole euros)" error={errors.budgetEuros}>
            <Input {...field('budgetEuros')} inputMode="numeric" />
          </FormField>
          <FormField id="targetCpm" label="Target CPM (€ per 1,000 views)" error={errors.targetCpmCents}>
            <Input {...field('targetCpm')} inputMode="decimal" />
          </FormField>
          <FormField id="biddingDeadline" label="Bidding deadline" error={errors.biddingDeadline}>
            <Input {...field('biddingDeadline')} type="datetime-local" />
          </FormField>
          <FormField id="platform" label="Platform" error={errors.platform}>
            <NativeSelect {...field('platform')}>
              {CAMPAIGN_PLATFORMS.map((p) => <NativeSelectOption key={p} value={p}>{CAMPAIGN_PLATFORM_NAMES[p]}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
          <FormField id="genre" label="Genre" error={errors.genre}>
            <NativeSelect {...field('genre')}>
              {GENRES.map((g) => <NativeSelectOption key={g} value={g}>{GENRE_NAMES[g]}</NativeSelectOption>)}
            </NativeSelect>
          </FormField>
          <FormField id="minFollowers" label="Minimum followers" error={errors.minFollowers}>
            <Input {...field('minFollowers')} inputMode="numeric" />
          </FormField>
          <FormField id="minEngagementRate" label="Minimum engagement rate (%, optional)" error={errors.minEngagementRate}>
            <Input {...field('minEngagementRate')} inputMode="decimal" />
          </FormField>
          {failure && <ErrorMessage message={failure.message} />}
          <Button type="submit" disabled={sending}>Create campaign</Button>
        </form>
      </Panel>
    </>
  );
}
