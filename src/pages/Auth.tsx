import { useState } from 'react';
import { ArrowRight, Building2, User } from 'lucide-react';
import { Logo } from '../components/brand';
import { Button, Card, Field, Input, cx, toast } from '../components/ui';
import { HeroScene } from './Landing';
import { api, ApiError } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import { storedPass, storedRef, useSession, type Me } from '../lib/session';
import { startCheckout } from '../lib/checkout';
import type { Billing } from '../../shared/catalog';

export function nextPathFor(me: Me): string {
  if (!me.user) return '/login';
  const active = me.entitlement?.status === 'active';
  // Admins land in Admin unless they also run an active owner or firm workspace.
  if (me.isAdmin && (!me.user.role || (!active && me.user.role !== 'cpa'))) return '/admin';
  if (me.user.role === 'cpa') return me.onboarded ? '/firm' : '/onboarding';
  if (!active) return '/plans';
  return me.onboarded ? '/app' : '/onboarding';
}

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const { setMe } = useSession();
  const { navigate } = useRouter();
  const q = new URLSearchParams(window.location.search);
  const [role, setRole] = useState<'owner' | 'cpa'>(q.get('role') === 'cpa' ? 'cpa' : 'owner');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const me = await api.post<Me>(mode === 'login' ? '/auth/login' : '/auth/signup', { ...form, role, ref: storedRef(), pass: storedPass() });
      setMe(me);
      const plan = q.get('plan');
      if (mode === 'signup' && plan === 'trial') return navigate('/plans?trial=1', true);
      if (mode === 'signup' && plan) {
        const ok = await startCheckout('tier', plan, (q.get('billing') as Billing) || 'annual');
        if (ok) return;
      }
      navigate(nextPathFor(me), true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
      toast(err instanceof ApiError ? err.message : 'Something went wrong.', 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <h1 className="text-4xl font-semibold">{mode === 'login' ? 'Welcome back.' : 'Let\'s set up your shield.'}</h1>
          <p className="mt-2 text-muted">{mode === 'login' ? 'Sign in to pick up where you left off.' : 'Two minutes now saves you a lot of Sunday nights.'}</p>
          {mode === 'signup' ? (
            <div className="mt-8 grid grid-cols-2 gap-3">
              {(
                [
                  ['owner', User, 'I own an S-Corp', 'Or I\'m a creator electing one'],
                  ['cpa', Building2, 'I run a CPA firm', 'Or I\'m an Enrolled Agent'],
                ] as const
              ).map(([v, I, t, s]) => (
                <button key={v} type="button" onClick={() => setRole(v)} className={cx('rounded-2xl border p-4 text-left transition', role === v ? 'border-ink bg-white ring-1 ring-ink' : 'border-line bg-white/60 hover:border-ink/30')}>
                  <I className={cx('size-5', role === v ? 'text-emerald' : 'text-muted')} />
                  <p className="mt-3 text-sm font-semibold">{t}</p>
                  <p className="text-xs text-muted">{s}</p>
                </button>
              ))}
            </div>
          ) : null}
          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === 'signup' ? (
              <Field label="Your name">
                <Input autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
            ) : null}
            <Field label="Email">
              <Input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
            <Field label="Password" hint={mode === 'signup' ? 'At least 10 characters.' : undefined}>
              <Input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'signup' ? 10 : 1} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </Field>
            {error ? <p className="text-sm font-medium text-rust">{error}</p> : null}
            <Button type="submit" size="lg" className="w-full" loading={busy} icon={<ArrowRight className="size-4" />}>
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted">
            {mode === 'login' ? (
              <>
                New to KAST? <Link to="/signup" className="font-semibold text-ink underline underline-offset-4">Create an account</Link>
              </>
            ) : (
              <>
                Already have an account? <Link to="/login" className="font-semibold text-ink underline underline-offset-4">Sign in</Link>
              </>
            )}
          </p>
          {mode === 'signup' ? <p className="mt-4 text-center text-xs text-muted">By creating an account you agree to the <Link to="/legal/terms" className="underline">Terms</Link> and <Link to="/legal/privacy" className="underline">Privacy policy</Link>.</p> : null}
        </div>
      </div>
      <div className="relative hidden overflow-hidden lg:block">
        <HeroScene className="absolute inset-0 h-full w-full" />
        <Card className="absolute right-10 bottom-10 left-10 max-w-md bg-white/90 p-6 backdrop-blur">
          <p className="serif text-xl leading-snug">"Close the laptop at four on a Friday, knowing your payroll, taxes and paperwork are handled."</p>
          <p className="mt-3 text-sm text-muted">That's the whole point of KAST.</p>
        </Card>
      </div>
    </div>
  );
}

