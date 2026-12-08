import { useState, type ReactNode } from 'react';
import { Menu, X, ArrowRight } from 'lucide-react';
import { Logo } from './brand';
import { Button, cx } from './ui';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';

const NAV = [
  { to: '/#why', label: 'Why it matters' },
  { to: '/#shield', label: 'Your paycheck split' },
  { to: '/#services', label: 'Services' },
  { to: '/#plans', label: 'Plans' },
  { to: '/#challenge', label: 'Win your VIP' },
  { to: '/cpa', label: 'For CPAs' },
];

export function homeFor(me: ReturnType<typeof useSession>['me']) {
  if (!me?.user) return '/login';
  if (me.user.role === 'cpa') return '/firm';
  return '/app';
}

export function SiteHeader() {
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/85 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-5 lg:px-8">
        <Logo />
        <nav className="hidden items-center gap-6 text-ink/75 lg:flex xl:gap-7">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className="kicker !text-[11.5px] !tracking-[0.12em] hover:text-ink">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {me?.user ? (
            <>
              {me.isAdmin ? (
                <Button variant="outline" to="/admin">
                  Admin
                </Button>
              ) : null}
              <Button to={homeFor(me)} icon={<ArrowRight className="size-4" />}>
                My dashboard
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" to="/login">
                Sign in
              </Button>
              <Button variant="gold" to="/#shield" icon={<ArrowRight className="size-4" />}>
                Get the Shield
              </Button>
            </>
          )}
        </div>
        <button className="rounded-full p-2 lg:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <div className={cx('border-t border-line bg-cream px-5 pb-6 lg:hidden', open ? 'block' : 'hidden')}>
        <nav className="flex flex-col py-2" onClick={() => setOpen(false)}>
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className="border-b border-line/60 py-3.5 text-[15px] font-medium">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-4 flex gap-2" onClick={() => setOpen(false)}>
          {me?.user ? (
            <>
              {me.isAdmin ? (
                <Button className="flex-1" variant="outline" to="/admin">
                  Admin
                </Button>
              ) : null}
              <Button className="flex-1" to={homeFor(me)}>
                My dashboard
              </Button>
            </>
          ) : (
            <>
              <Button className="flex-1" variant="outline" to="/login">
                Sign in
              </Button>
              <Button className="flex-1" variant="gold" to="/#shield">
                Get the Shield
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-ink text-cream/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="space-y-4">
          <Logo light />
          <p className="max-w-xs text-sm leading-relaxed text-cream/60">The salary a CPA would sign, the reasons written down, and your evenings handed back to the people they were always for.</p>
        </div>
        <FooterCol title="Owners" links={[['/#shield', 'Free checkup'], ['/#plans', 'Plans'], ['/#services', 'Services'], ['/#challenge', 'Win your VIP'], ['/login', 'Sign in']]} />
        <FooterCol title="CPA firms" links={[['/cpa', 'KAST for CPAs'], ['/signup?role=cpa', 'Create a firm account'], ['/cpa#partner', 'Partner marketplace']]} />
        <FooterCol title="Trust" links={[['/legal/methodology', 'Methodology'], ['/legal/privacy', 'Privacy'], ['/legal/terms', 'Terms'], ['/verify', 'Verify a report']]} />
      </div>
      <div className="border-t border-cream/10">
        <p className="mx-auto max-w-7xl px-5 py-6 text-xs leading-relaxed text-cream/50 lg:px-8">
          KAST is software for planning and documentation. It is not a CPA firm and does not give tax, legal or investment advice. Matched CPAs are independent practitioners. © {new Date().getFullYear()} KAST.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: Array<[string, string]> }) {
  return (
    <div>
      <p className="kicker mb-3 !text-[11px] text-cream/50">{title}</p>
      <ul className="space-y-2 text-sm">
        {links.map(([to, l]) => (
          <li key={to}>
            <Link to={to} className="hover:text-gold">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SitePage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
