import { lazy, Suspense, useEffect } from 'react';
import { RouterProvider, useRouter } from './lib/router';
import { SessionProvider, useSession } from './lib/session';
import { Spinner, Toaster } from './components/ui';
import Landing from './pages/Landing';
import Auth, { nextPathFor } from './pages/Auth';

const CpaLanding = lazy(() => import('./pages/CpaLanding'));
const OwnerApp = lazy(() => import('./pages/owner/OwnerApp'));
const FirmApp = lazy(() => import('./pages/firm/FirmApp'));
const Admin = lazy(() => import('./pages/Admin'));
const Account = lazy(() => import('./pages/Account').then((m) => ({ default: () => <m.PlansPage /> })));
const Welcome = lazy(() => import('./pages/Account').then((m) => ({ default: () => <m.WelcomePage /> })));
const Onboarding = lazy(() => import('./pages/Onboarding').then((m) => ({ default: () => <OnboardingSwitch m={m} /> })));
const Legal = lazy(() => import('./pages/Legal').then((m) => ({ default: ({ doc }: { doc: string }) => <m.LegalPage doc={doc} /> })));
const Verify = lazy(() => import('./pages/Legal').then((m) => ({ default: () => <m.VerifyPage /> })));

function OnboardingSwitch({ m }: { m: typeof import('./pages/Onboarding') }) {
  const { me } = useSession();
  return me?.user?.role === 'cpa' ? <m.CpaOnboarding /> : <m.OwnerOnboarding />;
}

function Redirect({ to }: { to: string }) {
  const { navigate } = useRouter();
  useEffect(() => navigate(to, true), [to, navigate]);
  return <Spinner />;
}

function Routes() {
  const { path } = useRouter();
  const { me } = useSession();

  useEffect(() => {
    const titles: Array<[RegExp, string]> = [
      [/^\/app/, 'My workspace'],
      [/^\/firm/, 'Firm workspace'],
      [/^\/admin/, 'Admin'],
      [/^\/cpa/, 'For CPA firms'],
      [/^\/login/, 'Sign in'],
      [/^\/signup/, 'Create account'],
    ];
    const t = titles.find(([re]) => re.test(path))?.[1];
    document.title = t ? `${t} · KAST` : 'KAST — Keep. Accelerate. Save Time.';
  }, [path]);

  const needsAuth = /^\/(app|firm|admin|onboarding|plans|welcome)/.test(path);
  if (needsAuth && me === null) return <Spinner />;
  if (needsAuth && !me?.user) return <Redirect to={`/login`} />;

  if (path === '/' || path === '') return <Landing />;
  if (path === '/login') return me?.user ? <Redirect to={nextPathFor(me)} /> : <Auth mode="login" />;
  if (path === '/signup') return me?.user ? <Redirect to={nextPathFor(me)} /> : <Auth mode="signup" />;
  if (path.startsWith('/cpa')) return <CpaLanding />;
  if (path.startsWith('/legal/')) return <Legal doc={path.split('/')[2]} />;
  if (path.startsWith('/verify')) return <Verify />;
  if (path === '/plans') return <Account />;
  if (path === '/welcome') return <Welcome />;
  if (path === '/onboarding') return <Onboarding />;
  if (path.startsWith('/app')) {
    if (me?.user?.role === 'cpa') return <Redirect to="/firm" />;
    if (me?.entitlement?.status !== 'active') return <Redirect to="/plans" />;
    return <OwnerApp />;
  }
  if (path.startsWith('/firm')) {
    if (me?.user?.role !== 'cpa') return <Redirect to="/app" />;
    return <FirmApp />;
  }
  if (path.startsWith('/admin')) return me?.isAdmin ? <Admin /> : <Redirect to="/" />;
  return <Landing />;
}

export default function App() {
  return (
    <RouterProvider>
      <SessionProvider>
        <Suspense fallback={<Spinner />}>
          <Routes />
        </Suspense>
        <Toaster />
      </SessionProvider>
    </RouterProvider>
  );
}
