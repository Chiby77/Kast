import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ShieldCheck, Gift, UserCheck, Trophy, Lock } from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { Spinner, Notice, Button, cx } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { Link, useRouter } from '../../lib/router';
import { useSession } from '../../lib/session';
import { hasFeature } from '../../../shared/catalog';
import type { ownerWorkspace } from '../../../server/services';
import { HomeView, PlanView, ReportsView, QuarterlyView, PlaybooksView, AddonsView, CpaView, RewardsView, SettingsView } from './views';

export type WS = Awaited<ReturnType<typeof ownerWorkspace>>;

const Ctx = createContext<{ ws: WS; setWs: (w: WS) => void; reload: () => Promise<void> }>(null as any);
export const useWS = () => useContext(Ctx);

export default function OwnerApp() {
  const { me } = useSession();
  const { path, navigate } = useRouter();
  const [ws, setWs] = useState<WS | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setWs(await api.get<WS>('/owner/workspace'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load your workspace.');
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    if (me?.user && me.entitlement?.status === 'active' && !me.onboarded) navigate('/onboarding', true);
  }, [me, navigate]);

  const e = me?.entitlement;
  const locked = ws && !ws.activation.firstValueAt ? 'Download your first Audit Shield to unlock this (about 90 seconds).' : undefined;
  const nav: NavItem[] = [
    { to: '/app', label: 'Pay & Freedom Shield', icon: ShieldCheck, match: ['/app/plan', '/app/reports', '/app/quarterly'], dot: !!ws?.drift?.alerts.length },
    { to: '/app/playbooks', label: 'Tax-Savings Playbooks', icon: Gift, dimmed: locked },
    { to: '/app/addons', label: 'My CPA & Services', icon: UserCheck, match: ['/app/cpa'], dimmed: locked },
    { to: '/app/rewards', label: 'Rewards', icon: Trophy, dimmed: locked, dot: ws?.rollover?.status === 'earned' && !ws.rollover.rewardChoice },
  ];
  const sub = path.replace(/^\/app\/?/, '').split('/')[0];
  const shieldTabs = [
    { to: '/app', label: 'Overview', key: '' },
    { to: '/app/plan', label: 'Pay split', key: 'plan' },
    { to: '/app/reports', label: 'Audit Shield reports', key: 'reports' },
    { to: '/app/quarterly', label: 'Quarterly & drift', key: 'quarterly', locked: !hasFeature(e, 'quarterly') },
  ];
  const cpaTabs = [
    { to: '/app/addons', label: 'Services & add-ons', key: 'addons' },
    { to: '/app/cpa', label: 'My CPA', key: 'cpa', locked: !hasFeature(e, 'cpaMatch') },
  ];
  const tabs = shieldTabs.some((t) => t.key === sub) ? shieldTabs : cpaTabs.some((t) => t.key === sub) ? cpaTabs : null;

  let view;
  if (error) view = <Notice tone="bad" action={<Button onClick={() => location.reload()}>Retry</Button>}>{error}</Notice>;
  else if (!ws) view = <Spinner label="Loading your workspace" />;
  else {
    view =
      {
        '': <HomeView />,
        plan: <PlanView />,
        reports: <ReportsView />,
        quarterly: <QuarterlyView />,
        playbooks: <PlaybooksView />,
        addons: <AddonsView />,
        cpa: <CpaView />,
        rewards: <RewardsView />,
        settings: <SettingsView />,
      }[sub] ?? <HomeView />;
  }
  return (
    <AppShell nav={nav} home="/app" settings="/app/settings">
      {tabs && ws?.activation.firstValueAt ? (
        <div className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-line">
          {tabs.map((t) => (
            <Link key={t.key} to={t.to} className={cx('shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium', sub === t.key ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink')}>
              {t.label}
              {t.locked ? <Lock className="ml-1 inline size-3" /> : null}
            </Link>
          ))}
        </div>
      ) : null}
      {ws ? <Ctx.Provider value={{ ws, setWs, reload }}>{view}</Ctx.Provider> : view}
    </AppShell>
  );
}
