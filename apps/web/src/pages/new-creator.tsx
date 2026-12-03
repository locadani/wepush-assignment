import type { Genre, NewCreatorRequest, NewProfile, NewUserResponse, Platform } from '@wepush/api/contract';
import { GENRES, MAX_HANDLE_LENGTH, MAX_NAME_LENGTH, PLATFORMS } from '@wepush/core';
import { useState } from 'react';
import { FieldError, FormField } from '@/components/form-field.tsx';
import { NewUserForm } from '@/components/new-user-form.tsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { GENRE_NAMES, PLATFORM_NAMES } from '@/lib/format.ts';
import { parseDecimal, parseWholeNumber } from '@/lib/input.ts';

const emptyProfile = (key: number, platform: Platform) => ({
  /** Keeps a profile's inputs together when one above it is removed. */
  key,
  platform,
  handle: '',
  genre: GENRES[0] as Genre,
  followers: '',
  engagementRate: '',
  averageViews: '',
});
type ProfileForm = ReturnType<typeof emptyProfile>;

/** What is sent. Text that is not a number is sent as it is, for the server to reject. */
function toProfile({ platform, handle, genre, followers, engagementRate, averageViews }: ProfileForm) {
  return {
    platform,
    handle,
    genre,
    followers: parseWholeNumber(followers) ?? followers,
    engagementRate: parseDecimal(engagementRate) ?? engagementRate,
    averageViews: parseWholeNumber(averageViews) ?? averageViews,
  } satisfies Record<keyof NewProfile, unknown>;
}

export function NewCreatorPage() {
  const [name, setName] = useState('');
  const [profiles, setProfiles] = useState(() => [emptyProfile(0, PLATFORMS[0])]);
  // One profile per platform (decision 135).
  const unused = PLATFORMS.filter((platform) => !profiles.some((p) => p.platform === platform));
  return (
    <NewUserForm
      title="New creator"
      path="/api/creators"
      request={{ name, profiles: profiles.map(toProfile) } satisfies Record<keyof NewCreatorRequest, unknown>}
      next={({ id }: NewUserResponse) => `/creators/${id}/matches`}
      submitLabel="Create creator"
    >
      {(errors, clearErrors) => (
        <>
          <FormField id="name" label="Name" error={errors.name}>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME_LENGTH} />
          </FormField>
          {profiles.map((profile, index) => {
            /** The common properties of the input of one value of this profile. */
            const field = (key: keyof NewProfile) => ({
              id: `profiles.${profile.key}.${key}`,
              value: profile[key],
              onChange: (event: { target: { value: string } }) =>
                setProfiles((old) => old.map((p) => (p.key === profile.key ? { ...p, [key]: event.target.value } : p))),
            });
            const row = (key: keyof NewProfile, label: string) => ({
              id: field(key).id,
              label,
              error: errors[`profiles.${index}.${key}`],
            });
            return (
              <fieldset key={profile.key} className="space-y-3 border-t pt-3">
                <legend className="font-semibold">Profile {index + 1}</legend>
                <FormField {...row('platform', 'Platform')}>
                  <NativeSelect {...field('platform')}>
                    {PLATFORMS.filter((p) => p === profile.platform || unused.includes(p)).map((p) => (
                      <NativeSelectOption key={p} value={p}>{PLATFORM_NAMES[p]}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField {...row('handle', 'Handle')}>
                  {/* One more than the limit, for the "@". */}
                  <Input {...field('handle')} maxLength={MAX_HANDLE_LENGTH + 1} />
                </FormField>
                <FormField {...row('genre', 'Genre')}>
                  <NativeSelect {...field('genre')}>
                    {GENRES.map((g) => <NativeSelectOption key={g} value={g}>{GENRE_NAMES[g]}</NativeSelectOption>)}
                  </NativeSelect>
                </FormField>
                <FormField {...row('followers', 'Followers')}>
                  <Input {...field('followers')} inputMode="numeric" />
                </FormField>
                <FormField {...row('engagementRate', 'Engagement rate (%)')}>
                  <Input {...field('engagementRate')} inputMode="decimal" />
                </FormField>
                <FormField {...row('averageViews', 'Average views per video')}>
                  <Input {...field('averageViews')} inputMode="numeric" />
                </FormField>
                {profiles.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setProfiles((old) => old.filter((p) => p.key !== profile.key));
                      // Messages are by position, which has changed.
                      clearErrors();
                    }}
                  >
                    Remove profile {index + 1}
                  </Button>
                )}
              </fieldset>
            );
          })}
          {errors.profiles && <FieldError message={errors.profiles} />}
          {unused.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setProfiles((old) => [...old, emptyProfile(old.at(-1)!.key + 1, unused[0]!)])}
            >
              Add another profile
            </Button>
          )}
        </>
      )}
    </NewUserForm>
  );
}
