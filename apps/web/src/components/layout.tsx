import type { UsersResponse } from '@wepush/api/contract';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { useLoad } from '@/lib/use-load.ts';
import { YourProfiles } from './your-profiles.tsx';

/** The header of the advertiser's or creator's screens: links, who is acting, "switch" (decision 52). */
export function Layout({ role }: { role: 'advertiser' | 'creator' }) {
  const params = useParams();
  const id = role === 'advertiser' ? params.advertiserId : params.creatorId;
  // A failed load only leaves out the name: it is logged by `get`, and the page's own load shows
  // the error, so it is not shown twice.
  const { data } = useLoad<UsersResponse>('/api/users');
  const user = (role === 'advertiser' ? data?.advertisers : data?.creators)?.find((u) => String(u.id) === id);
  const links = role === 'advertiser'
    ? [{ to: `/advertisers/${id}/campaigns`, label: 'Campaigns' }]
    : [{ to: `/creators/${id}/matches`, label: 'Matched campaigns' }, { to: `/creators/${id}/bids`, label: 'My bids' }];

  // The creator's pages are wider, to make room for the profiles.
  const width = role === 'creator' ? 'max-w-6xl' : 'max-w-4xl';

  return (
    <>
      <header className="border-b bg-card">
        <nav className={`mx-auto flex gap-5 px-5 py-3 ${width}`}>
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} className={({ isActive }) => (isActive ? 'font-bold text-primary' : '')}>
              {link.label}
            </NavLink>
          ))}
          <span className="ml-auto">
            {user && <>Acting as {user.name} · </>}
            <Link to="/" className="text-primary underline">switch</Link>
          </span>
        </nav>
      </header>
      {/* A new user starts with fresh screens. */}
      <div key={id} className={`mx-auto flex flex-col items-start gap-5 p-5 md:flex-row ${width}`}>
        {/* Beside every creator page (decision 134); above it on a narrow screen. */}
        {role === 'creator' && (
          <aside className="w-full shrink-0 md:sticky md:top-5 md:max-h-[calc(100vh-2.5rem)] md:w-56 md:overflow-y-auto">
            <YourProfiles creatorId={id!} />
          </aside>
        )}
        <main className="w-full min-w-0 flex-1 space-y-4">
          <Outlet />
        </main>
      </div>
    </>
  );
}
