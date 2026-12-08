import { useState, type ReactNode } from 'react';
import { Lock, LogOut, Menu, Settings as Cog, X, type LucideIcon } from 'lucide-react';
import { HelpButton } from './HelpButton';
import { Logo } from './brand';
import { Badge, cx, toast } from './ui';
import { Link, useRouter } from '../lib/router';
import { useSession } from '../lib/session';
import { api } from '../lib/api';
import { tierById } from '../../shared/catalog';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  locked?: boolean;
  dot?: boolean;
  /** Extra paths that also highlight this item. */
  match?: string[];
  /** Dimmed until the user reaches first value; clicking explains why. */
  dimmed?: string;
}

export function AppShell({ nav, children, home, settings, secondary = [], status }: { nav: NavItem[]; children: ReactNode; home: string; settings?: string; secondary?: NavItem[]; status?: ReactNode }) {
  const { me, setMe } = useSession();
  const { path, navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const tier = tierById(me?.entitlement?.status === 'active' ? me.entitlement.tier : null);
  const isActive = (n: NavItem): boolean => (n.match ?? []).some((m) => (m === home ? path === home : path.startsWith(m))) || (n.to === home ? path === home : path.startsWith(n.to));
  const signOut = async () => {
    await api.post('/auth/logout');
    setMe({ user: null });
    navigate('/');
  };
  const item = (n: NavItem, small = false) => (
    <Link
      key={n.to}
      to={n.dimmed ? home : n.to}
      onClick={() => {
        setOpen(false);
        if (n.dimmed) toast(n.dimmed);
      }}
      title={n.dimmed}
      className={cx('flex items-center gap-3 rounded-xl px-3 font-medium transition', small ? 'py-2 text-[13px]' : 'py-2.5 text-[14px]', isActive(n) ? 'bg-ink text-cream' : 'text-ink/75 hover:bg-sand hover:text-ink', n.dimmed && 'opacity-40')}
    >
      <n.icon className={cx(small ? 'size-4' : 'size-[18px]', isActive(n) ? 'text-gold' : 'text-muted')} />
      <span className="flex-1">{n.label}</span>
      {n.dot ? <span className="size-2 rounded-full bg-gold" /> : null}
      {n.dimmed ? <Lock className="size-3.5" /> : n.locked ? <span className="text-[10px] font-bold tracking-wide text-muted uppercase">Upgrade</span> : null}
    </Link>
  );
  const NavList = (
    <nav className="space-y-0.5">
      {nav.map((n) => item(n))}
      {secondary.length ? <div className="mt-4 space-y-0.5 border-t border-line pt-3">{secondary.map((n) => item(n, true))}</div> : null}
    </nav>
  );
  const Footer = (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="px-1">
        <p className="truncate text-sm font-semibold">{me?.user?.name}</p>
        <p className="truncate text-xs text-muted">{me?.user?.email}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {tier ? <Badge tone="good">{tier.name}</Badge> : <Badge>No plan</Badge>}
          {status}
        </div>
      </div>
      {settings ? (
        <Link to={settings} onClick={() => setOpen(false)} className={cx('flex items-center gap-2 px-1 text-sm hover:text-ink', path.startsWith(settings) ? 'font-semibold text-ink' : 'text-muted')}>
          <Cog className="size-4" /> Settings
        </Link>
      ) : null}
      {me?.isAdmin ? (
        <Link to="/admin" className="block px-1 text-xs font-semibold text-emerald hover:underline">
          Admin →
        </Link>
      ) : null}
      <button onClick={signOut} className="flex items-center gap-2 px-1 text-sm text-muted hover:text-ink">
        <LogOut className="size-4" /> Sign out
      </button>
    </div>
  );
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 border-r border-line bg-cream px-4 py-6 lg:flex">
        <div className="px-2">
          <Logo to={home} />
        </div>
        <div className="flex-1 overflow-y-auto">{NavList}</div>
        {Footer}
      </aside>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-cream/90 px-4 backdrop-blur lg:hidden">
        <Logo to={home} />
        <button aria-label="Menu" className="rounded-full p-2" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
      </header>
      {open ? (
        <div className="fixed inset-x-0 top-16 bottom-0 z-30 flex flex-col gap-6 overflow-y-auto bg-cream p-4 lg:hidden">
          {NavList}
          {Footer}
        </div>
      ) : null}
      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <HelpButton />
    </div>
  );
}
