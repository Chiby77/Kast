import { useState } from 'react';
import { CheckCircle2, Search } from 'lucide-react';
import { SitePage } from '../components/Site';
import { Button, Card, Eyebrow, Input, Notice } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { CONSTANTS_VERSION, PAYROLL, RETIREMENT, STANDARD_DEDUCTION, QBI } from '../../shared/constants';
import { money } from '../components/ui';

const DOCS: Record<string, { title: string; body: Array<[string, string]> }> = {
  methodology: {
    title: 'How KAST calculates your numbers',
    body: [
      ['The salary', 'We use the cost approach, sometimes called the "many hats" method. You tell us how your working time splits between client delivery, growth and leadership, and admin. Each part is priced at the national median hourly wage for a matching occupation from the Bureau of Labor Statistics Occupational Employment and Wage Statistics (May 2024), adjusted by a state wage index. The total is capped at what your profit can actually pay after employer payroll tax, because ability to pay is one of the factors the IRS and courts weigh.'],
      ['The range', 'We show a range 10% either side of the recommendation. Salaries inside it are marked "steady & aligned". More than 10% below is "watch", more than 25% below is "needs review", and more than 10% above is flagged as paying more payroll tax than necessary.'],
      ['The tax comparison', `We compare total federal tax (income tax plus payroll or self-employment tax) as a sole proprietor and as an S-Corp at your salary, using 2026 figures: Social Security wage base ${money(PAYROLL.socialSecurityWageBase)}, standard deduction ${money(STANDARD_DEDUCTION.single)} single / ${money(STANDARD_DEDUCTION.mfj)} joint, Rev. Proc. 2025-32 brackets, and the §199A QBI deduction with its ${money(QBI.threshold.single)} / ${money(QBI.threshold.mfj)} thresholds and widened 2026 phase-in. State tax and the cost of running payroll are not included.`],
      ['Retirement limits', `Solo 401(k) figures use the 2026 limits: ${money(RETIREMENT.employeeDeferral)} employee deferral, 25% of W-2 wages as the company contribution, ${money(RETIREMENT.annualAdditions)} total, plus ${money(RETIREMENT.catchUp50)} catch-up from age 50 (${money(RETIREMENT.catchUp60to63)} at 60–63).`],
      ['What we don\'t do', 'KAST doesn\'t use AI to calculate any dollar figure. The writing assistant for CPA proposals only words the numbers our calculator produced, and its output is rejected if it contains a figure we didn\'t supply.'],
      ['Versions', `Tax constants version ${CONSTANTS_VERSION}. We update IRS limits each January and wage data each May.`],
    ],
  },
  privacy: {
    title: 'Privacy policy',
    body: [
      ['What we collect', 'Your name, email and password (stored as a one-way hash); the business numbers and answers you enter; reports you generate; and basic usage events such as when a report is created. Payments are handled by Whop — we never see or store card numbers.'],
      ['How we use it', 'To calculate your pay split, generate your reports, send you alerts you\'ve switched on, match you with a CPA when you ask, and improve the product. We don\'t sell personal information.'],
      ['Who sees it', 'Only you, unless you choose a CPA match — then the firm you choose sees your dossier. CPA firms see only their own clients. KAST staff access data only to support you or keep the service secure.'],
      ['Cookies', 'One essential sign-in cookie. No advertising trackers.'],
      ['Your choices', 'Ask us at any time for a copy of your data or to delete your account.'],
    ],
  },
  terms: {
    title: 'Terms of service',
    body: [
      ['Not tax advice', 'KAST is planning and documentation software. It is not a CPA firm, law firm or investment adviser, and nothing in it is tax, legal or investment advice. Matched CPAs are independent practitioners responsible for their own advice and work.'],
      ['No guarantee of IRS outcome', 'A documented, reasonable position lowers risk but cannot guarantee you won\'t be audited or that the IRS will agree.'],
      ['Plans and billing', 'Monthly plans renew monthly and can be cancelled any time. Annual plans are paid for 12 months up front. Bonuses marked "annual" are only included with annual plans. Billing is processed by Whop.'],
      ['Win Your Money Back', 'Available on Steady Cashflow annual plans. Complete all three steps within 60 days of starting: (1) finish setup and generate an Audit Shield, (2) import your ledger, and (3) refer two people who become paying KAST customers whose payments clear and aren\'t refunded. Self-referrals, duplicate accounts and comped accounts don\'t count. On completion you may choose a refund of your Steady Cashflow annual fee or apply it toward Own Your Time. One reward per customer.'],
      ['Referral guest pass', 'People who join through a referral link receive $100 off a Steady Cashflow annual plan and the Augusta Rule calculator, while the offer is shown at checkout.'],
      ['Add-ons delivered by CPAs', 'Audit defense, filing and bookkeeping add-ons are performed by your matched, licensed CPA firm under its own engagement terms. Audit defense covers professional representation for IRS notices about the covered tax year; it is not insurance and does not pay taxes, penalties or interest.'],
    ],
  },
};

export function LegalPage({ doc }: { doc: string }) {
  const d = DOCS[doc] ?? DOCS.terms;
  return (
    <SitePage>
      <article className="mx-auto max-w-3xl px-5 py-16">
        <Eyebrow>KAST</Eyebrow>
        <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">{d.title}</h1>
        <p className="mt-3 text-sm text-muted">Last updated {new Date().getFullYear()}</p>
        <div className="mt-10 space-y-8">
          {d.body.map(([h, p]) => (
            <section key={h}>
              <h2 className="text-2xl font-semibold">{h}</h2>
              <p className="mt-2 leading-relaxed text-ink/80">{p}</p>
            </section>
          ))}
        </div>
      </article>
    </SitePage>
  );
}

export function VerifyPage() {
  const [id, setId] = useState(new URLSearchParams(window.location.search).get('id') ?? '');
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <SitePage>
      <div className="mx-auto max-w-xl px-5 py-20">
        <Eyebrow>Verify a report</Eyebrow>
        <h1 className="mt-3 text-4xl font-semibold">Is this Audit Shield genuine?</h1>
        <p className="mt-3 text-muted">Enter the report ID printed on the cover. If the SHA-256 fingerprint of the file you hold matches ours, it hasn't been changed.</p>
        <form
          className="mt-8 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            setRes(null);
            try {
              setRes(await api.get(`/verify/${encodeURIComponent(id.trim())}`));
            } catch (x) {
              setErr(x instanceof ApiError ? x.message : 'Not found.');
            }
          }}
        >
          <Input placeholder="AS-2026-XXXXXXXX" value={id} onChange={(e) => setId(e.target.value)} />
          <Button type="submit" icon={<Search className="size-4" />}>
            Check
          </Button>
        </form>
        {err ? <div className="mt-6"><Notice tone="bad">{err}</Notice></div> : null}
        {res ? (
          <Card className="mt-6 p-6">
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-5 text-emerald" /> Report {res.id} exists
            </p>
            <p className="mt-2 text-sm text-muted">Created {new Date(res.createdAt).toLocaleString()} · {res.countersigned ? 'CPA countersigned' : 'Not countersigned'}</p>
            <p className="mt-3 font-mono text-xs break-all">{res.sha256}</p>
          </Card>
        ) : null}
      </div>
    </SitePage>
  );
}
