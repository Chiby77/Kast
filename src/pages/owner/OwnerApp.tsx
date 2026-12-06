import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Home, SlidersHorizontal, FileCheck2, CalendarClock, Gift, PackagePlus, UserCheck, Trophy, Settings as Cog } from 'lucide-react';
import { AppShell, type NavItem } from '../../components/AppShell';
import { Spinner, Notice, Button } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useRouter } from '../../lib/router';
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
  const nav: NavItem[] = [
    { to: '/app', label: 'Home', icon: Home },
    { to: '/app/plan', label: 'Pay split', icon: SlidersHorizontal },
    { to: '/app/reports', label: 'Audit Shield', icon: FileCheck2 },
    { to: '/app/quarterly', label: 'Quarterly & drift', icon: CalendarClock, locked: !hasFeature(e, 'quarterly'), dot: !!ws?.drift?.alerts.length },
    { to: '/app/playbooks', label: 'Tax-Savings Playbooks', icon: Gift },
    { to: '/app/addons', label: 'Add-ons', icon: PackagePlus },
    { to: '/app/cpa', label: 'My CPA', icon: UserCheck, locked: !hasFeature(e, 'cpaMatch') },
    { to: '/app/rewards', label: 'Win your money back', icon: Trophy },
    { to: '/app/settings', label: 'Settings', icon: Cog },
  ];

  let view;
  if (error) view = <Notice tone="bad" action={<Button onClick={() => location.reload()}>Retry</Button>}>{error}</Notice>;
  else if (!ws) view = <Spinner label="Loading your workspace" />;
  else {
    const sub = path.replace(/^\/app\/?/, '').split('/')[0];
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
    <AppShell nav={nav} home="/app">
      {ws ? <Ctx.Provider value={{ ws, setWs, reload }}>{view}</Ctx.Provider> : view}
    </AppShell>
  );
}
