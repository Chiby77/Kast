import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { SlimHeader } from './Account';
import { Button, Card, Chip, Field, Input, MoneyInput, Select, cx, toast } from '../components/ui';
import { INDUSTRIES, US_STATES } from '../../shared/constants';
import { BOTTLENECKS, CPA_TECH, PLEDGE_ITEMS, PROFIT_BANDS, REVENUE_BANDS, TOOLS, type CpaIntake, type OwnerIntake, type PledgeKey } from '../../shared/catalog';
import { api, ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { useRouter } from '../lib/router';
import { loadCheckup } from '../lib/checkout';

interface Step {
  title: string;
  why: string;
  body: ReactNode;
  valid?: boolean;
}

function Wizard({ steps, onFinish, finishLabel }: { steps: Step[]; onFinish: () => Promise<void>; finishLabel: string }) {
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const s = steps[i];
  const last = i === steps.length - 1;
  return (
    <div className="min-h-screen">
      <SlimHeader />
      <main className="mx-auto max-w-2xl px-5 py-10 sm:py-16">
        <div className="mb-8">
          <div className="mb-2 flex justify-between text-xs font-semibold text-muted">
            <span>
              Question {i + 1} of {steps.length}
            </span>
            <span>About a minute</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-sand">
            <div className="h-full rounded-full bg-emerald transition-all duration-500" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
          </div>
        </div>
        <Card key={i} className="animate-rise p-6 sm:p-9">
          <h1 className="text-3xl leading-tight font-semibold">{s.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{s.why}</p>
          <div className="mt-7">{s.body}</div>
          <div className="mt-9 flex items-center justify-between">
            <Button variant="ghost" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} icon={null}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button
              disabled={s.valid === false}
              loading={busy}
              icon={last ? <Check className="size-4" /> : <ArrowRight className="size-4" />}
              onClick={async () => {
                if (!last) return setI(i + 1);
                setBusy(true);
                try {
                  await onFinish();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {last ? finishLabel : 'Next'}
            </Button>
          </div>
        </Card>
      </main>
    </div>
  );
}

function Options<T extends string>({ value, onChange, options, cols = 2 }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string; sub?: string }>; cols?: number }) {
  return (
    <div className={cx('grid gap-2.5', cols === 1 ? 'grid-cols-1' : 'sm:grid-cols-2')}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cx('rounded-2xl border p-4 text-left transition', value === o.value ? 'border-ink bg-white ring-1 ring-ink' : 'border-line bg-white hover:border-ink/30')}>
          <span className="flex items-center justify-between gap-2 text-[15px] font-semibold">
            {o.label}
            {value === o.value ? <Check className="size-4 text-emerald" /> : null}
          </span>
          {o.sub ? <span className="mt-0.5 block text-xs text-muted">{o.sub}</span> : null}
        </button>
      ))}
    </div>
  );
}

const StateSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Select value={value} onChange={(e) => onChange(e.target.value)}>
    {US_STATES.map(([c, n]) => (
      <option key={c} value={c}>
        {n}
      </option>
    ))}
  </Select>
);

const PHONE_OK = (p: string) => /^\+?[\d\s().-]{7,}$/.test(p.trim());

export function OwnerOnboarding() {
  const { me, refresh } = useSession();
  const { navigate } = useRouter();
  const checkup = loadCheckup<any>();
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [d, setD] = useState<OwnerIntake>({
    entityStatus: 'active',
    registrationState: checkup?.state ?? 'TX',
    residenceState: checkup?.state ?? 'TX',
    industry: checkup?.industry ?? 'consulting',
    revenueBand: '$250k–$500k',
    profitBand: '$120k–$250k',
    payrollTool: 'Gusto',
    booksTool: 'QuickBooks Online',
    booksStatus: 'current',
    married: false,
    spouseInBusiness: false,
    spouseHasW2: false,
    kids7to17: 0,
    entities: 1,
    bottleneck: BOTTLENECKS[3],
    priorIrsNotice: false,
    zeroSalaryBefore: false,
    dreamGoal: '',
    dreamAmount: 12000,
  });
  const set = <K extends keyof OwnerIntake>(k: K, v: OwnerIntake[K]) => setD({ ...d, [k]: v });
  const opts = (arr: string[]) => arr.map((x) => ({ value: x, label: x }));

  const steps: Step[] = [
    {
      title: 'First, your business.',
      why: 'Your company name goes on your Audit Shield. Your S-Corp status decides whether we plan this year\'s salary or your first one.',
      valid: company.trim().length > 1,
      body: (
        <div className="space-y-5">
          <Field label="Company name">
            <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Brightwater Studio LLC" />
          </Field>
          <Options
            cols={1}
            value={d.entityStatus}
            onChange={(v) => set('entityStatus', v)}
            options={[
              { value: 'active', label: 'Already an S-Corp', sub: 'Form 2553 approved' },
              { value: 'electing', label: 'Electing S-Corp status this year', sub: 'LLC or C-Corp making the election' },
              { value: 'planning', label: 'Still deciding', sub: 'Show me whether it\'s worth it' },
            ]}
          />
        </div>
      ),
    },
    {
      title: 'Where are you based?',
      why: 'Wages vary a lot by state, so this sets your salary benchmark. It also means any CPA we match you with is licensed where you are.',
      body: (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="State the S-Corp is registered in">
            <StateSelect value={d.registrationState} onChange={(v) => set('registrationState', v)} />
          </Field>
          <Field label="State you live and work in">
            <StateSelect value={d.residenceState} onChange={(v) => set('residenceState', v)} />
          </Field>
        </div>
      ),
    },
    {
      title: 'What kind of S-Corp owner are you?',
      why: 'We use this to choose the right wage benchmarks for your roles and to match you with a CPA who knows your industry.',
      body: <Options value={d.industry} onChange={(v) => set('industry', v)} options={INDUSTRIES.map((i) => ({ value: i.id, label: i.label }))} />,
    },
    {
      title: 'Roughly what does the business make?',
      why: 'A band is fine — you can enter exact numbers later. Profit above $120k is where a Solo 401(k) starts saving real money, so we\'ll flag it.',
      body: (
        <div className="space-y-6">
          <Field label="Revenue this year">
            <Options value={d.revenueBand} onChange={(v) => set('revenueBand', v)} options={opts(REVENUE_BANDS)} />
          </Field>
          <Field label="Profit before paying yourself">
            <Options value={d.profitBand} onChange={(v) => set('profitBand', v)} options={opts(PROFIT_BANDS)} />
          </Field>
        </div>
      ),
    },
    {
      title: 'How do you run payroll and books today?',
      why: 'So your payroll setup video shows the right buttons, and your CPA match supports the tools you already use.',
      body: (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payroll">
            <Select value={d.payrollTool} onChange={(e) => set('payrollTool', e.target.value)}>
              {TOOLS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="Bookkeeping">
            <Select value={d.booksTool} onChange={(e) => set('booksTool', e.target.value)}>
              {TOOLS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
        </div>
      ),
    },
    {
      title: 'How up to date are your books?',
      why: 'No judgement. If they\'re behind, we\'ll point you to done-for-you clean-up and filing before tax season — and give your CPA a heads-up.',
      body: (
        <Options
          cols={1}
          value={d.booksStatus}
          onChange={(v) => set('booksStatus', v)}
          options={[
            { value: 'current', label: 'Up to date every month' },
            { value: 'behind', label: 'One to three months behind' },
            { value: 'shoebox', label: 'Haven\'t touched them this year', sub: 'Shoebox mode' },
          ]}
        />
      ),
    },
    {
      title: 'Is there a spouse in the picture?',
      why: 'Married couples file jointly, which changes your tax brackets. A spouse working in the business can double what you shelter in a Solo 401(k).',
      body: (
        <div className="space-y-4">
          <Options
            value={d.married ? 'yes' : 'no'}
            onChange={(v) => setD({ ...d, married: v === 'yes', spouseInBusiness: v === 'yes' && d.spouseInBusiness, spouseHasW2: v === 'yes' && d.spouseHasW2 })}
            options={[
              { value: 'no', label: 'Single' },
              { value: 'yes', label: 'Married' },
            ]}
          />
          {d.married ? (
            <div className="flex flex-wrap gap-2">
              <Chip selected={d.spouseInBusiness} onClick={() => set('spouseInBusiness', !d.spouseInBusiness)}>
                Spouse works in the business
              </Chip>
              <Chip selected={d.spouseHasW2} onClick={() => set('spouseHasW2', !d.spouseHasW2)}>
                Spouse has a W-2 job elsewhere
              </Chip>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: 'Where should we text you?',
      why: 'We text your Audit Shield link and only the alerts that cost you money if missed: a salary drift or an estimated-tax deadline. No marketing texts.',
      valid: PHONE_OK(phone),
      body: (
        <div className="space-y-5">
          <Field label="Mobile number (WhatsApp is fine)">
            <Input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 123 4567" />
          </Field>
          <div>
            <p className="mb-2 text-sm font-semibold">How many business entities do you run?</p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3].map((n) => (
                <Chip key={n} selected={(d.entities ?? 1) === n} onClick={() => set('entities', n)}>
                  {n === 3 ? '3 or more' : n}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      title: 'Any children aged 7 to 17?',
      why: 'Kids who do real, age-appropriate work for the business can be paid a fair wage. In an S-Corp that wage still carries payroll tax, so we\'ll show you the honest net benefit.',
      body: (
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((n) => (
            <Chip key={n} selected={d.kids7to17 === n} onClick={() => set('kids7to17', n)}>
              {n === 0 ? 'None' : n === 4 ? '4 or more' : n}
            </Chip>
          ))}
        </div>
      ),
    },
    {
      title: 'Where does it hurt most right now?',
      why: 'Your first five minutes in KAST start with this. Your IRS history tells us whether audit defense should be front and centre.',
      body: (
        <div className="space-y-5">
          <Options cols={1} value={d.bottleneck} onChange={(v) => set('bottleneck', v)} options={opts(BOTTLENECKS)} />
          <div className="flex flex-wrap gap-2">
            <Chip selected={d.priorIrsNotice} onClick={() => set('priorIrsNotice', !d.priorIrsNotice)}>
              I've had an IRS notice before
            </Chip>
            <Chip selected={d.zeroSalaryBefore} onClick={() => set('zeroSalaryBefore', !d.zeroSalaryBefore)}>
              I paid myself $0 salary in a past year
            </Chip>
          </div>
        </div>
      ),
    },
    {
      title: 'Last one. What are you building for?',
      why: 'If KAST helps you keep $10,000 more and gives you back ten hours a month, what does that pay for? It sits at the top of your dashboard as a reminder.',
      valid: d.dreamGoal.trim().length > 2,
      body: (
        <div className="space-y-5">
          <Field label="In your words">
            <Input value={d.dreamGoal} onChange={(e) => set('dreamGoal', e.target.value)} placeholder="Fridays off with the kids · a lake house deposit · zero debt" maxLength={160} />
          </Field>
          <div className="flex flex-wrap gap-2">
            {['Fridays off with the kids', 'A family home', 'Debt-free by next year', 'A real three-week holiday'].map((g) => (
              <Chip key={g} selected={d.dreamGoal === g} onClick={() => set('dreamGoal', g)}>
                {g}
              </Chip>
            ))}
          </div>
          <Field label="What would it cost? (optional)">
            <MoneyInput value={d.dreamAmount} onChange={(v) => set('dreamAmount', v ?? 0)} />
          </Field>
        </div>
      ),
    },
  ];

  return (
    <Wizard
      steps={steps}
      finishLabel="Build my dashboard"
      onFinish={async () => {
        try {
          await api.post('/onboarding/owner', { intake: d, company, phone, plan: checkup ?? undefined });
          await refresh();
          navigate('/app', true);
        } catch (e) {
          toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
        }
      }}
      key={me?.user?.id}
    />
  );
}

export function CpaOnboarding() {
  const { refresh } = useSession();
  const { navigate } = useRouter();
  const [d, setD] = useState<CpaIntake>({
    firmName: '',
    licenseNumber: '',
    credential: 'CPA',
    licensedStates: [],
    returnsVolume: '15-50',
    niches: [],
    techStack: [],
    monthlyCapacity: 3,
    dream: '',
    pledge: Object.fromEntries(PLEDGE_ITEMS.map((p) => [p.id, false])) as Record<PledgeKey, boolean>,
    signatureName: '',
  });
  const [phone, setPhone] = useState('');
  const set = <K extends keyof CpaIntake>(k: K, v: CpaIntake[K]) => setD({ ...d, [k]: v });
  const toggle = (k: 'licensedStates' | 'niches' | 'techStack', v: string) => set(k, d[k].includes(v) ? d[k].filter((x) => x !== v) : [...d[k], v]);
  const allPledged = PLEDGE_ITEMS.every((p) => d.pledge[p.id]);

  const steps: Step[] = [
    {
      title: 'Tell us about your firm.',
      why: 'Your license number goes on every report you countersign. We check it before your Verified badge goes live — unlicensed preparers aren\'t admitted to the marketplace.',
      valid: d.firmName.trim().length > 1 && d.licenseNumber.trim().length > 2 && PHONE_OK(phone),
      body: (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Firm name" className="sm:col-span-2">
            <Input value={d.firmName} onChange={(e) => set('firmName', e.target.value)} />
          </Field>
          <Field label="Mobile number for new-lead alerts" hint="VIP leads go to the first firm that responds." className="sm:col-span-2">
            <Input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 123 4567" />
          </Field>
          <Field label="Credential">
            <Select value={d.credential} onChange={(e) => set('credential', e.target.value as 'CPA' | 'EA')}>
              <option value="CPA">CPA</option>
              <option value="EA">Enrolled Agent</option>
            </Select>
          </Field>
          <Field label="License / EA number">
            <Input value={d.licenseNumber} onChange={(e) => set('licenseNumber', e.target.value)} />
          </Field>
        </div>
      ),
    },
    {
      title: 'Where are you licensed?',
      why: 'VIP owners are only ever matched to firms licensed in their state.',
      valid: d.licensedStates.length > 0,
      body: (
        <div className="flex max-h-72 flex-wrap gap-2 overflow-y-auto pr-1">
          {US_STATES.map(([c, n]) => (
            <Chip key={c} selected={d.licensedStates.includes(c)} onClick={() => toggle('licensedStates', c)}>
              <span title={n}>{c}</span>
            </Chip>
          ))}
        </div>
      ),
    },
    {
      title: 'How many Form 1120-S returns did you file last year?',
      why: 'Larger owners are matched with firms that file more S-Corp returns.',
      body: <Options value={d.returnsVolume} onChange={(v) => set('returnsVolume', v)} options={['<15', '15-50', '50-150', '150+'].map((v) => ({ value: v as CpaIntake['returnsVolume'], label: v.replace('<', 'Under ') }))} />,
    },
    {
      title: 'Which industries do you know best?',
      why: 'Industry fit is the biggest single factor in matching (40 of 100 points).',
      body: (
        <div className="flex flex-wrap gap-2">
          {INDUSTRIES.map((i) => (
            <Chip key={i.id} selected={d.niches.includes(i.id)} onClick={() => toggle('niches', i.id)}>
              {i.label}
            </Chip>
          ))}
        </div>
      ),
    },
    {
      title: 'Which tools do you support?',
      why: 'Owners are happier when their CPA already uses their payroll and books software.',
      body: (
        <div className="flex flex-wrap gap-2">
          {CPA_TECH.map((t) => (
            <Chip key={t} selected={d.techStack.includes(t)} onClick={() => toggle('techStack', t)}>
              {t}
            </Chip>
          ))}
        </div>
      ),
    },
    {
      title: 'How many new VIP clients can you take each month?',
      why: 'We never send more than this. Matches are paused automatically when you\'re full.',
      body: (
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 5, 8, 12].map((n) => (
            <Chip key={n} selected={d.monthlyCapacity === n} onClick={() => set('monthlyCapacity', n)}>
              {n === 0 ? 'None for now' : `${n} a month`}
            </Chip>
          ))}
        </div>
      ),
    },
    {
      title: 'What do you want the next 12 months to look like?',
      why: 'The Offer & Bonus Agent uses this to shape the packages it suggests for your firm.',
      body: <Input value={d.dream} onChange={(e) => set('dream', e.target.value)} placeholder="Swap 100 small returns for 30 advisory clients and take Fridays off" maxLength={200} />,
    },
    {
      title: 'The KAST partner pledge',
      why: 'KAST sends you paying S-Corp owners at no marketing cost. In return, you deliver the VIP promises they bought — that\'s where the trust for your own advisory, bookkeeping and audit-defense work comes from. You can use KAST without signing; you just won\'t receive marketplace leads.',
      body: (
        <div className="space-y-3">
          {PLEDGE_ITEMS.map((p) => (
            <label key={p.id} className={cx('flex cursor-pointer gap-3 rounded-2xl border p-4 transition', d.pledge[p.id] ? 'border-emerald/40 bg-sage/60' : 'border-line bg-white')}>
              <input type="checkbox" className="mt-1 size-4 accent-[#2E6F56]" checked={d.pledge[p.id]} onChange={(e) => set('pledge', { ...d.pledge, [p.id]: e.target.checked })} />
              <span>
                <span className="block text-sm font-semibold">{p.title}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{p.body}</span>
              </span>
            </label>
          ))}
          <Field label="Sign with your full legal name" hint={allPledged ? 'Typing your name is your electronic signature.' : 'Tick every box to sign — or skip and sign later.'}>
            <Input value={d.signatureName} onChange={(e) => set('signatureName', e.target.value)} disabled={!allPledged} className="serif text-lg italic" />
          </Field>
        </div>
      ),
    },
  ];

  return (
    <Wizard
      steps={steps}
      finishLabel={allPledged && d.signatureName.trim().length > 2 ? 'Sign & open my firm workspace' : 'Open my firm workspace'}
      onFinish={async () => {
        try {
          const r = await api.post<{ pledgeSigned: boolean }>('/onboarding/cpa', { intake: d, phone });
          await refresh();
          toast(r.pledgeSigned ? 'Pledge signed. We\'ll verify your license shortly.' : 'Saved. You can sign the pledge any time in Settings.');
          navigate('/firm', true);
        } catch (e) {
          toast(e instanceof ApiError ? e.message : 'Could not save.', 'bad');
        }
      }}
    />
  );
}
