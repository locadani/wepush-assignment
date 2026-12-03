import type { StartResponse } from '@wepush/api/contract';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Loaded } from '@/components/loaded.tsx';
import { Facts, Panel } from '@/components/panel.tsx';
import { Button } from '@/components/ui/button';
import { GENRE_NAMES, PLATFORM_NAMES } from '@/lib/format.ts';
import { useLoad } from '@/lib/use-load.ts';

/** A heading and one clickable row for each user (decision 129). */
function UserPicker<T extends { id: number; name: string }>({ title, users, newUser, path, details }: {
  title: string;
  users: T[];
  newUser: { to: string; label: string };
  path: (id: number) => string;
  details: (user: T) => ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <Button asChild variant="outline">
          <Link to={newUser.to}>{newUser.label}</Link>
        </Button>
      </div>
      {users.length === 0 && <p className="text-muted-foreground">Nobody yet.</p>}
      {users.map((user) => (
        <Link key={user.id} to={path(user.id)} className="block">
          <Panel className="hover:bg-accent">
            <h3 className="font-semibold text-primary">{user.name}</h3>
            {details(user)}
          </Panel>
        </Link>
      ))}
    </section>
  );
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function StartPage() {
  const { data, error } = useLoad<StartResponse>('/api/start');
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-5">
      <h1 className="text-xl font-semibold">Campaign bidding</h1>
      <Loaded data={data} error={error}>
        {({ advertisers, creators }) => (
          <div className="space-y-6">
            <UserPicker
              title="Act as an advertiser"
              users={advertisers}
              newUser={{ to: '/advertisers/new', label: 'New advertiser' }}
              path={(id) => `/advertisers/${id}/campaigns`}
              details={(advertiser) => (
                <Facts className="text-muted-foreground">
                  <span>{count(advertiser.campaignCount, 'campaign')}</span>
                  <span>{advertiser.openCampaignCount} open</span>
                  {advertiser.genres.length > 0 && <span>{advertiser.genres.map((g) => GENRE_NAMES[g]).join(', ')}</span>}
                </Facts>
              )}
            />
            <UserPicker
              title="Act as a creator"
              users={creators}
              newUser={{ to: '/creators/new', label: 'New creator' }}
              path={(id) => `/creators/${id}/matches`}
              details={(creator) => (
                <Facts className="text-muted-foreground">
                  <span>{count(creator.openBidCount, 'open bid')}</span>
                  {creator.profiles.map((p) => (
                    <span key={`${p.platform} ${p.handle}`}>
                      {PLATFORM_NAMES[p.platform]} {p.handle} · {GENRE_NAMES[p.genre]}
                    </span>
                  ))}
                </Facts>
              )}
            />
          </div>
        )}
      </Loaded>
    </main>
  );
}
