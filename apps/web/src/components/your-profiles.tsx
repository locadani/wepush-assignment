import type { CreatorProfile } from '@wepush/api/contract';
import { formatNumber, formatPercent, GENRE_NAMES, PLATFORM_NAMES } from '@/lib/format.ts';
import { useLoad } from '@/lib/use-load.ts';
import { Loaded } from './loaded.tsx';
import { Facts, Panel } from './panel.tsx';

/** All of the creator's profiles, read only, narrow enough for the side of a page (decisions 126, 134). */
export function YourProfiles({ creatorId }: { creatorId: string }) {
  const { data, error } = useLoad<CreatorProfile[]>(`/api/creators/${creatorId}/profiles`);
  return (
    <section className="space-y-2 text-sm">
      <h2 className="font-semibold">Your profiles</h2>
      <Loaded data={data} error={error}>
        {(profiles) => (
          <>
            {profiles.length === 0 && <p className="text-muted-foreground">No profiles.</p>}
            {profiles.map((p) => (
              <Panel key={p.profileId}>
                <h3 className="font-semibold break-all">{p.handle}</h3>
                <Facts className="text-muted-foreground">
                  <span>{PLATFORM_NAMES[p.platform]}</span>
                  <span>{GENRE_NAMES[p.genre]}</span>
                  <span>{formatNumber(p.followers)} followers</span>
                  <span>{formatPercent(p.engagementRate)} engagement</span>
                  <span>{formatNumber(p.averageViews)} average views</span>
                </Facts>
              </Panel>
            ))}
          </>
        )}
      </Loaded>
    </section>
  );
}
