import type { User, UsersResponse } from '@wepush/api/contract';
import { Link } from 'react-router';
import { Loaded } from '@/components/loaded.tsx';
import { Panel } from '@/components/panel.tsx';
import { Button } from '@/components/ui/button';
import { useLoad } from '@/lib/use-load.ts';

function UserPicker({ title, users, path }: { title: string; users: User[]; path: (id: number) => string }) {
  return (
    <Panel>
      <h2 className="font-semibold">{title}</h2>
      {users.length === 0 && <p className="text-muted-foreground">Nobody yet: the sample data is not loaded.</p>}
      <div className="flex flex-wrap gap-2">
        {users.map((user) => (
          <Button key={user.id} asChild variant="outline">
            <Link to={path(user.id)}>{user.name}</Link>
          </Button>
        ))}
      </div>
    </Panel>
  );
}

export function StartPage() {
  const { data, error } = useLoad<UsersResponse>('/api/users');
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-5">
      <h1 className="text-xl font-semibold">Campaign bidding</h1>
      <Loaded data={data} error={error}>
        {({ advertisers, creators }) => (
          <div className="grid grid-cols-2 items-start gap-4">
            <UserPicker title="Act as an advertiser" users={advertisers} path={(id) => `/advertisers/${id}/campaigns`} />
            <UserPicker title="Act as a creator" users={creators} path={(id) => `/creators/${id}/matches`} />
          </div>
        )}
      </Loaded>
    </main>
  );
}
