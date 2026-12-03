import type { UsersResponse } from '@wepush/api/contract';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { useLoad } from '@/lib/use-load.ts';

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

  return (
    <>
      <header className="border-b bg-card">
        <nav className="mx-auto flex max-w-4xl gap-5 px-5 py-3">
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
      <main className="mx-auto max-w-4xl space-y-4 p-5">
        {/* A new user starts with fresh screens. */}
        <Outlet key={id} />
      </main>
    </>
  );
}
