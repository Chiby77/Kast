import { useMemo, type ReactNode } from 'react';
import { Briefcase, TrendingUp, ClipboardList, Info } from 'lucide-react';
import { INDUSTRIES, ROLE_BENCHMARKS, US_STATES, industryById } from '../../shared/constants';
import { calculatePaySplit, rebalance, SHARE_KEYS, SHARE_LABELS, type PaySplitResult, type ShareKey } from '../../shared/engine';
import type { OwnerPlan } from '../../shared/defaults';
import { Card, Field, MoneyInput, Select, Slider, Toggle, cx, money, Badge } from './ui';

const SHARE_ICON: Record<ShareKey, ReactNode> = {
  delivery: <Briefcase className="size-4" />,
  growth: <TrendingUp className="size-4" />,
  admin: <ClipboardList className="size-4" />,
};
const SHARE_COLOR: Record<ShareKey, string> = { delivery: '#2E6F56', growth: '#D99B26', admin: '#5B6660' };
const SHARE_HELP: Record<ShareKey, string> = {
  delivery: 'Doing the work clients pay for: filming, writing, coding, consulting, treating patients.',
  growth: 'Selling, brand deals, marketing, hiring and setting direction.',
  admin: 'Books, invoices, email, scheduling and payroll.',
};

export function RoleSliders({ plan, onChange, showRoles = true, compact = false }: { plan: OwnerPlan; onChange: (p: OwnerPlan) => void; showRoles?: boolean; compact?: boolean }) {
  const ind = industryById(plan.industry);
  return (
    <div className={cx('space-y-5', compact && 'space-y-4')}>
      {SHARE_KEYS.map((k) => {
        const roleId = plan.roles?.[k] ?? ind[k];
        return (
          <div key={k}>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[14px] font-semibold">
                <span className="grid size-7 place-items-center rounded-lg" style={{ background: SHARE_COLOR[k] + '1f', color: SHARE_COLOR[k] }}>
                  {SHARE_ICON[k]}
                </span>
                {SHARE_LABELS[k]}
                <span title={SHARE_HELP[k]} className="text-muted">
                  <Info className="size-3.5" />
                </span>
              </span>
              <span className="num min-w-[52px] rounded-lg bg-sand px-2 py-1 text-center text-sm font-bold">{plan.shares[k]}%</span>
            </div>
            <Slider label={SHARE_LABELS[k]} value={plan.shares[k]} color={SHARE_COLOR[k]} onChange={(v) => onChange({ ...plan, shares: rebalance(plan.shares, k, v) })} />
            {showRoles ? (
              <select
                aria-label={`Benchmark role for ${SHARE_LABELS[k]}`}
                value={roleId}
                onChange={(e) => onChange({ ...plan, roles: { ...(plan.roles ?? {}), [k]: e.target.value } })}
                className="mt-1 w-full truncate bg-transparent text-xs text-muted underline decoration-line underline-offset-4 hover:text-ink focus:outline-none"
              >
                {ROLE_BENCHMARKS.map((r) => (
                  <option key={r.id} value={r.id}>
                    Priced as: {r.title} (SOC {r.soc})
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        );
      })}
      <p className="text-xs text-muted">Move any slider — the other two rebalance so your week always adds up to 100%.</p>
    </div>
  );
}

export function PlanInputs({ plan, onChange }: { plan: OwnerPlan; onChange: (p: OwnerPlan) => void }) {
  const set = <K extends keyof OwnerPlan>(k: K, v: OwnerPlan[K]) => onChange({ ...plan, [k]: v });
  return (
    <div className="space-y-8">
      <section>
        <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-ink text-xs text-cream">1</span> Money in
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Revenue this year">
            <MoneyInput value={plan.revenue} onChange={(v) => set('revenue', v ?? 0)} />
          </Field>
          <Field label="Business expenses" hint="Everything except your own salary.">
            <MoneyInput value={plan.expenses} onChange={(v) => set('expenses', v ?? 0)} />
          </Field>
          <Field label="State you work from">
            <Select value={plan.state} onChange={(e) => set('state', e.target.value)}>
              {US_STATES.map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="What kind of business">
            <Select value={plan.industry} onChange={(e) => onChange({ ...plan, industry: e.target.value, roles: undefined })}>
              {INDUSTRIES.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </section>

      <section>
        <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-ink text-xs text-cream">2</span> Your working year
        </h3>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={<span className="flex justify-between">Hours a week <span className="num text-muted">{plan.weeklyHours}</span></span>}>
            <Slider label="Hours a week" min={5} max={70} value={plan.weeklyHours} onChange={(v) => set('weeklyHours', v)} />
          </Field>
          <Field label={<span className="flex justify-between">Weeks worked a year <span className="num text-muted">{plan.weeksWorked}</span></span>}>
            <Slider label="Weeks worked" min={20} max={52} value={plan.weeksWorked} onChange={(v) => set('weeksWorked', v)} />
          </Field>
          <Field label="W-2 salary you pay yourself now" hint="Leave blank if you haven't set one.">
            <MoneyInput allowEmpty value={plan.currentSalary ?? null} placeholder="Not set yet" onChange={(v) => set('currentSalary', v)} />
          </Field>
          <Field label="Tax filing">
            <Toggle
              value={plan.filingStatus}
              onChange={(v) => set('filingStatus', v)}
              options={[
                { value: 'single', label: 'Single' },
                { value: 'mfj', label: 'Married, joint' },
              ]}
            />
          </Field>
        </div>
      </section>

      <section>
        <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-ink text-xs text-cream">3</span> How your week splits
        </h3>
        <RoleSliders plan={plan} onChange={onChange} />
      </section>
    </div>
  );
}

export function usePaySplit(plan: OwnerPlan) {
  return useMemo(() => calculatePaySplit(plan), [plan]);
}

export function SplitBar({ r }: { r: PaySplitResult }) {
  const total = Math.max(1, r.salaryUsed + r.distributions);
  const sal = (r.salaryUsed / total) * 100;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-sand">
        <div className="bg-ink transition-all duration-500" style={{ width: `${sal}%` }} />
        <div className="bg-gold transition-all duration-500" style={{ width: `${100 - sal}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-ink" />W-2 salary <b className="num text-ink">{money(r.salaryUsed)}</b>
        </span>
        <span>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-gold" />Distributions <b className="num text-ink">{money(r.distributions)}</b>
        </span>
      </div>
    </div>
  );
}

export function StatusBadge({ r }: { r: PaySplitResult }) {
  const tone = r.status === 'aligned' || r.status === 'no-profit' ? 'good' : r.status === 'review' ? 'bad' : 'warn';
  return <Badge tone={tone}>{r.statusLabel}</Badge>;
}

export function ResultCard({ r, plan, footer }: { r: PaySplitResult; plan: OwnerPlan; footer?: ReactNode }) {
  const hoursAdmin = Math.round((plan.shares.admin / 100) * r.hours);
  return (
    <Card className="overflow-hidden">
      <div className="bg-ink p-6 text-cream">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[13px] text-cream/70">Estimated federal tax you keep each year</p>
          <StatusBadge r={r} />
        </div>
        <p className="num serif mt-2 text-5xl font-semibold text-gold">{money(r.annualSavings)}</p>
        <p className="mt-2 text-[13px] text-cream/70">Compared with running the same profit as a sole proprietor, at the recommended salary.</p>
      </div>
      <div className="space-y-5 p-6">
        <div className="grid grid-cols-2 gap-5">
          <div>
            <p className="text-xs font-medium text-muted">Recommended W-2 salary</p>
            <p className="num mt-1 text-2xl font-semibold">{money(r.recommendedSalary)}</p>
            <p className="num text-xs text-muted">
              Range {money(r.range.low, true)}–{money(r.range.high, true)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted">Profit before your pay</p>
            <p className="num mt-1 text-2xl font-semibold">{money(r.profit)}</p>
            <p className="text-xs text-muted">{r.hours.toLocaleString()} hours a year</p>
          </div>
        </div>
        <SplitBar r={r} />
        {r.sCorpCurrent && r.status !== 'aligned' ? (
          <div className={cx('rounded-xl p-3 text-[13px] leading-relaxed', r.status === 'overpaying' ? 'bg-gold-soft/60' : 'bg-rust-soft/60')}>
            {r.status === 'overpaying'
              ? `Your current salary costs about ${money(r.currentVsRecommended)} more in tax than it needs to.`
              : `Your current salary is ${Math.abs(r.gapPercent)}% under what your roles support. That's the gap the IRS looks for.`}
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3 border-t border-line pt-4 text-[13px]">
          <div>
            <p className="text-muted">Admin time on your plate</p>
            <p className="num font-semibold">{hoursAdmin.toLocaleString()} hrs/yr</p>
          </div>
          <div>
            <p className="text-muted">That's about</p>
            <p className="num font-semibold">{Math.round(hoursAdmin / 8)} working days</p>
          </div>
        </div>
        {footer}
      </div>
    </Card>
  );
}

export function RoleTable({ r }: { r: PaySplitResult }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="py-2 font-medium">Work</th>
            <th className="py-2 font-medium">Priced as</th>
            <th className="py-2 text-right font-medium">Share</th>
            <th className="py-2 text-right font-medium">Hourly</th>
            <th className="py-2 text-right font-medium">Annual</th>
          </tr>
        </thead>
        <tbody className="num">
          {r.lines.map((l) => (
            <tr key={l.key} className="border-b border-line/70">
              <td className="py-2.5">{l.label}</td>
              <td className="py-2.5 text-muted">
                {l.roleTitle} <span className="text-xs">({l.soc})</span>
              </td>
              <td className="py-2.5 text-right">{l.share}%</td>
              <td className="py-2.5 text-right">${l.hourly.toFixed(2)}</td>
              <td className="py-2.5 text-right font-semibold">{money(l.annual)}</td>
            </tr>
          ))}
          <tr>
            <td className="py-2.5 font-semibold" colSpan={4}>
              Market value of your roles
            </td>
            <td className="py-2.5 text-right font-semibold">{money(r.benchmarkSalary)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function TaxCompare({ r }: { r: PaySplitResult }) {
  const rows: Array<[string, number, number, number | null]> = [
    ['Payroll / self-employment tax', r.soleProp.payrollTax, r.sCorpRecommended.payrollTax, r.sCorpCurrent?.payrollTax ?? null],
    ['20% QBI deduction', r.soleProp.qbiDeduction, r.sCorpRecommended.qbiDeduction, r.sCorpCurrent?.qbiDeduction ?? null],
    ['Federal income tax', r.soleProp.incomeTax, r.sCorpRecommended.incomeTax, r.sCorpCurrent?.incomeTax ?? null],
    ['Total federal tax', r.soleProp.total, r.sCorpRecommended.total, r.sCorpCurrent?.total ?? null],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="py-2 font-medium"></th>
            <th className="py-2 text-right font-medium">Sole prop</th>
            <th className="py-2 text-right font-medium">S-Corp plan</th>
            {r.sCorpCurrent ? <th className="py-2 text-right font-medium">S-Corp today</th> : null}
          </tr>
        </thead>
        <tbody className="num">
          {rows.map(([k, a, b, c], i) => (
            <tr key={k} className={cx('border-b border-line/70', i === rows.length - 1 && 'font-semibold')}>
              <td className="py-2.5">{k}</td>
              <td className="py-2.5 text-right">{money(a)}</td>
              <td className="py-2.5 text-right">{money(b)}</td>
              {r.sCorpCurrent ? <td className="py-2.5 text-right">{money(c)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs leading-relaxed text-muted">Federal only, using 2026 brackets, the $184,500 Social Security wage base and the 2026 QBI thresholds. Excludes state tax and the cost of payroll and the 1120-S return.</p>
    </div>
  );
}
