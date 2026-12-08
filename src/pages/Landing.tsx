import { useEffect, useMemo, useState } from 'react';
import { Gift, ArrowRight, Clock, DollarSign, Star, ShieldCheck, CalendarCheck, Mail, CheckCircle2, Users, Pencil, FileCheck2, Bell, Sun, Heart, Headphones, UserCheck, BookOpen, PiggyBank } from 'lucide-react';
import { Scene, WalkScene, NightTableScene, DinnerScene, OnePageScene } from '../components/scenes';
import { SitePage } from '../components/Site';
import { PlanInputs, ResultCard, RoleSliders, usePaySplit } from '../components/PaySplit';
import { Pricing } from '../components/Pricing';
import { Button, Card, Eyebrow, Input, MoneyInput, Slider, cx, money, toast } from '../components/ui';
import { DEFAULT_PLAN, type OwnerPlan } from '../../shared/defaults';
import { GIFT_PASS, STORE_CREDIT_PCT, addonById, tierById, totalValue } from '../../shared/catalog';
import { prescribe } from '../../shared/prescribe';
import { api, ApiError } from '../lib/api';
import { Link, useRouter } from '../lib/router';
import { saveCheckup, loadCheckup } from '../lib/checkout';
import { useSession, storedPass } from '../lib/session';

const GOALS = [
  { id: 'family', label: 'Evenings and weekends back with my family', icon: Clock },
  { id: 'cash', label: 'Keep more of what the business already makes', icon: DollarSign },
  { id: 'scale', label: 'Grow without being in every decision', icon: Star },
];

export function HeroScene({ className, align = 'xMidYMid' }: { className?: string; align?: string }) {
  return (
    <svg viewBox="0 0 800 520" preserveAspectRatio={`${align} slice`} className={className} aria-hidden>
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F8F6F0" />
          <stop offset="0.45" stopColor="#F6DDB0" />
          <stop offset="1" stopColor="#EBB36A" />
        </linearGradient>
        <radialGradient id="hs-sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF6DD" />
          <stop offset="0.4" stopColor="#FCE2A8" stopOpacity="0.9" />
          <stop offset="1" stopColor="#FCE2A8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hs-h1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7A9E7E" />
          <stop offset="1" stopColor="#4F7A5E" />
        </linearGradient>
        <linearGradient id="hs-h2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2E6F56" />
          <stop offset="1" stopColor="#1C4A39" />
        </linearGradient>
        <linearGradient id="hs-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F8F6F0" />
          <stop offset="0.35" stopColor="#F8F6F0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="800" height="520" fill="url(#hs-sky)" />
      <circle cx="560" cy="300" r="190" fill="url(#hs-sun)" />
      <circle cx="560" cy="300" r="54" fill="#FFF3D3" />
      <path d="M0 330 C140 280 260 300 380 320 C520 344 640 280 800 300 V520 H0 Z" fill="#B8C9A9" opacity="0.8" />
      <path d="M0 370 C160 330 300 350 430 365 C560 380 680 340 800 352 V520 H0 Z" fill="url(#hs-h1)" />
      <path d="M0 420 C150 392 320 404 470 420 C600 434 700 404 800 410 V520 H0 Z" fill="url(#hs-h2)" />
      {/* tree */}
      <g transform="translate(690 300)">
        <rect x="-3" y="30" width="6" height="58" fill="#1C3A30" />
        <ellipse cx="0" cy="24" rx="30" ry="36" fill="#2E5B46" />
        <ellipse cx="-12" cy="34" rx="20" ry="22" fill="#24503D" />
      </g>
      {/* family: parent with child on shoulders, partner, holding hands */}
      <g fill="#122620" transform="translate(470 330)">
        <circle cx="20" cy="6" r="7" />
        <path d="M12 14 h16 l4 34 h-6 l-2 30 h-6 l-1-24 h-1 l-1 24 h-6 l-2-30 h-6z" />
        <circle cx="20" cy="-14" r="5.5" />
        <path d="M14 -8 h12 l2 12 h-16z" />
        <path d="M14 -6 L4 -16 M26 -6 L36 -16" stroke="#122620" strokeWidth="3" strokeLinecap="round" />
        <circle cx="62" cy="9" r="6.5" />
        <path d="M55 16 h14 l7 34 h-7 l-2 28 h-5 l-1-24 h-1 l-1 24 h-5 l-2-28 h-7z" />
        <path d="M31 30 Q44 38 56 30" stroke="#122620" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <rect width="800" height="520" fill="url(#hs-fade)" />
    </svg>
  );
}

export default function Landing() {
  const { me } = useSession();
  const { navigate } = useRouter();
  const [plan, setPlan] = useState<OwnerPlan>(() => ({ ...DEFAULT_PLAN, ...(loadCheckup<OwnerPlan>() ?? {}) }));
  const [goal, setGoal] = useState('family');
  const [hoursBack, setHoursBack] = useState(10);
  const r = usePaySplit(plan);
  useEffect(() => saveCheckup(plan), [plan]);

  const profit = plan.revenue - plan.expenses;
  const familyDays = Math.round((hoursBack * plan.weeksWorked) / 8);
  const workspace = me?.user ? (me.user.role === 'cpa' ? '/firm' : '/app') : '/signup';

  return (
    <SitePage>
      {!me?.user ? <PassBanner /> : null}

      {/* ---------------- Hero ---------------- */}
      <section className="relative overflow-hidden">
        <div className="absolute top-0 right-0 h-[640px] w-full md:h-[760px] md:w-[60%]">
          <Scene photo="/img/hero.jpg" alt="A father and son laughing together at the breakfast table" className="h-full w-full" eager position="40% 30%">
            <HeroScene className="h-full w-full" align="xMidYMax" />
          </Scene>
          <div className="absolute inset-0 bg-cream/85 md:bg-transparent md:bg-gradient-to-r md:from-cream md:via-cream/35 md:to-cream/0" />
          <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-cream" />
        </div>
        <div className="relative mx-auto max-w-7xl px-5 pt-12 pb-10 md:pt-20 lg:px-8">
          <div className="max-w-[600px]">
            <Eyebrow>For S-Corp owners, creators and consultants who are done guessing</Eyebrow>
            <h1 className="mt-5 text-[40px] leading-[1.04] font-semibold sm:text-[56px] lg:text-[62px]">
              You didn't go out on your own to spend Sunday nights{' '}
              <em className="relative font-medium text-emerald italic">
                defending your own salary.
                <svg viewBox="0 0 200 12" className="absolute -bottom-1.5 left-0 w-full" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 8 C60 2 140 2 198 6" stroke="#D99B26" strokeWidth="3" fill="none" strokeLinecap="round" />
                </svg>
              </em>
            </h1>
            <p className="mt-7 max-w-lg text-[17px] leading-relaxed text-ink/80">
              KAST sets the W-2 salary a CPA would sign, writes down exactly why, and keeps watch while your numbers move. Ten questions. About four minutes. Then the evenings go back to the people they were always for.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
              <ProofChip icon={<Clock className="size-4" />}>+{hoursBack} hrs / week back</ProofChip>
              <ProofChip icon={<ShieldCheck className="size-4" />}>A split a CPA would sign</ProofChip>
              <ProofChip icon={<DollarSign className="size-4" />}>{money(r.annualSavings)} kept / yr</ProofChip>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" variant="gold" to="/#shield" icon={<ArrowRight className="size-4" />}>
                Run my free checkup
              </Button>
              <Button size="lg" variant="ghost" to={workspace}>
                Owner workspace →
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted">No card. No login. Nothing saved until you ask.</p>
          </div>
        </div>

        {/* Workspace panel */}
        <div className="relative mx-auto max-w-7xl px-5 pb-16 lg:px-8">
          <div className="grid items-stretch gap-0 overflow-hidden rounded-[28px] shadow-lift lg:grid-cols-[1fr_1.25fr]">
            <div className="relative bg-ink p-7 text-cream sm:p-9">
              <span className="kicker inline-flex items-center gap-2 rounded-full bg-emerald/40 px-3 py-1 !text-[11px] text-[#BFE3CF]">
                <span className="size-1.5 rounded-full bg-[#7DD3A8]" /> Your owner shield
              </span>
              <h2 className="mt-5 text-3xl leading-tight font-semibold sm:text-[34px]">Start with what the money is for.</h2>
              <p className="mt-2 text-sm text-cream/70">Pick one. The rest of this page bends around it.</p>
              <div className="mt-6 space-y-2.5">
                {GOALS.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setGoal(g.id)}
                    className={cx('flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] transition', goal === g.id ? 'border-gold/70 bg-white/10 text-cream' : 'border-white/10 text-cream/75 hover:border-white/25')}
                  >
                    <g.icon className={cx('size-5', goal === g.id ? 'text-gold' : 'text-cream/60')} /> {g.label}
                  </button>
                ))}
              </div>
              <div className="mt-7">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="text-cream/80">Hours a week you want back</span>
                  <span className="num font-bold text-gold">{hoursBack} hrs</span>
                </div>
                <Slider label="Hours a week you want back" min={1} max={30} value={hoursBack} color="#D99B26" onChange={setHoursBack} />
              </div>
              <div className="mt-6">
                <p className="mb-2 text-sm text-cream/80">What the business clears this year, before you pay yourself</p>
                <div className="[&_input]:border-white/15 [&_input]:bg-white/5 [&_input]:text-cream [&_span]:text-cream/60">
                  <MoneyInput value={profit} onChange={(v) => setPlan({ ...plan, expenses: Math.max(0, plan.revenue - (v ?? 0)), revenue: Math.max(plan.revenue, v ?? 0) })} aria-label="Profit before your pay" />
                </div>
              </div>
            </div>

            <div className="bg-white p-7 sm:p-9">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-2xl font-semibold">Your split, live</h2>
                <span className="flex items-center gap-1.5 rounded-full bg-sage px-3 py-1 text-xs font-semibold text-emerald">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald" /> Live
                </span>
              </div>
              <RoleSliders plan={plan} onChange={setPlan} showRoles={false} compact />
              <div className="mt-7 grid grid-cols-3 divide-x divide-line border-t border-line pt-5">
                <MiniStat icon={<CalendarCheck className="size-5 text-emerald" />} value={`${hoursBack} hrs/wk`} label={`≈ ${familyDays} full days a year`} />
                <MiniStat icon={<DollarSign className="size-5 text-gold" />} value={money(r.annualSavings)} label="tax kept / year" />
                <MiniStat icon={<ShieldCheck className="size-5 text-emerald" />} value={money(r.recommendedSalary, true)} label="salary a CPA would sign" />
              </div>
              <Button className="mt-7 w-full" size="lg" to="/#shield" icon={<ArrowRight className="size-4" />}>
                See the full plan and the reasons
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Why it matters ---------------- */}
      <section id="why" className="ledger-grid-dark scroll-mt-20 bg-ink py-20 text-cream sm:py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-end">
            <div>
              <Eyebrow className="text-gold">Why any of this matters</Eyebrow>
              <h2 className="mt-4 text-4xl leading-[1.06] font-semibold sm:text-5xl">Nobody started a business to get better at payroll.</h2>
            </div>
            <p className="text-[17px] leading-relaxed text-cream/75">
              You started it for a slower morning. For the school run you could actually do. For a bigger yes when someone you love asked for something. Somewhere along the way the business started setting the hours. So decide first what the hours are <b className="text-cream">for</b>. The arithmetic is our job.
            </p>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-[1.55fr_1fr]">
            <div className="grid overflow-hidden border border-white/10 bg-ink-2/60 sm:grid-cols-[1.1fr_1fr]">
              <Scene photo="/img/why-walk.jpg" alt="A family walking a woodland path in autumn" className="min-h-[280px]">
                <WalkScene />
              </Scene>
              <SceneCopy kicker="What the hours buy" title="The six o'clock walk">
                Ten hours a week is not a productivity number. It is being out of the door when the light turns gold and someone small asks if you're coming too. Nobody remembers the quarter they filed on time. Everyone remembers whether you came.
              </SceneCopy>
            </div>
            <div className="flex flex-col overflow-hidden border border-white/10 bg-ink-2/60">
              <Scene photo="/img/why-dinner.jpg" alt="A family laughing together over lunch" className="h-[200px]" position="50% 22%">
                <DinnerScene />
              </Scene>
              <SceneCopy kicker="What the Shield protects" title="A dinner nobody interrupts">
                An envelope from the IRS should never be the reason your kid asks why you look worried. Your benchmark, your role split and the reasoning are already on file: dated, current, and ready to hand over in about nine minutes.
              </SceneCopy>
            </div>
            <div className="flex flex-col overflow-hidden border border-white/10 bg-ink-2/60 lg:col-span-1">
              <Scene photo="/img/why-page.jpg" alt="A coffee and a closed laptop in morning light" className="h-[200px]" position="50% 68%">
                <OnePageScene align="xMidYMax" />
              </Scene>
              <SceneCopy kicker="What you stop doing" title="One page. Then the laptop closes.">
                No shoebox of receipts in April. Each quarter you get one page: what you've already paid yourself, what's left to run, and the date it has to move. That is the whole job.
              </SceneCopy>
            </div>
            <div className="flex flex-col justify-between gap-6 border border-gold/30 bg-gold/10 p-7 sm:p-8">
              <div>
                <Heart className="size-6 text-gold" />
                <p className="serif mt-4 text-2xl leading-snug font-semibold sm:text-[28px]">
                  <span className="num text-gold">{familyDays}</span> full days a year.
                </p>
                <p className="mt-3 text-[15px] leading-relaxed text-cream/75">
                  That's {hoursBack} hours a week, added up, once you stop losing them to catch-up math. Enough to be at the school gate on a Tuesday. Enough for dinner with the person who believed in the business before anyone paid for it.
                </p>
              </div>
              <Button variant="gold" size="lg" to="/#shield" icon={<ArrowRight className="size-4" />} className="self-start">
                Take the hours back
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Kitchen table ---------------- */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-[1fr_1.15fr] lg:px-8">
          <div>
            <Scene photo="/img/kitchen-night.jpg" alt="A woman working on her laptop late at night" className="aspect-[4/3] rounded-[22px] shadow-lift">
              <NightTableScene />
            </Scene>
          </div>
          <div>
            <Eyebrow>A Sunday you might recognise</Eyebrow>
            <h2 className="mt-3 text-4xl leading-tight font-semibold">It's 9:40 at night and you're still at the kitchen table.</h2>
            <div className="mt-6 space-y-5 text-[17px] leading-relaxed text-ink/85">
              <p>The kids went down an hour ago. You said twenty minutes. There's a spreadsheet open, the payroll app in another tab, and an article telling you the IRS is "looking harder at S-Corps".</p>
              <p>You picked your salary last year because it felt about right. Maybe it was. Maybe it was too low, and that's a problem sitting quietly in a drawer. Or too high, and you've handed over thousands that were meant for the house fund.</p>
              <p>You didn't build this to feel like that. You built it so your time would be yours.</p>
              <p className="serif border-l-2 border-gold pl-5 text-2xl leading-snug font-medium text-emerald">KAST is for closing the laptop at four on a Friday and knowing, not hoping, that it's handled.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Voids → Virtues → Visions ---------------- */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <Eyebrow>Then, now, next</Eyebrow>
            <h2 className="mt-3 text-4xl leading-tight font-semibold">What you put down, what you pick up, and what it turns into.</h2>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            <StoryCol
              tone="past"
              eyebrow="What you've been carrying"
              title="The quiet tax on your evenings"
              items={[
                ['Overpaying without knowing it', 'Thousands a year in payroll tax, only because nobody showed you the defensible way to split your pay.'],
                ['Catch-up math on Sundays', 'Hours lost to spreadsheets, and still no idea whether one big month broke the ratio.'],
                ['The letter you keep imagining', 'A low hum of worry that one wrong number brings an envelope to the door.'],
                ['A calendar the business owns', 'Income that stops the moment you step away to be with the people you love.'],
              ]}
            />
            <StoryCol
              tone="now"
              eyebrow="What KAST hands you"
              title="One calm place to look"
              items={[
                ['A number with reasons attached', 'A W-2 salary built from the work you really do, priced with BLS wage data for your state.'],
                ['A week that adds up', 'Slide your time across delivery, growth and admin and watch the split follow.'],
                ['A tap on the shoulder', 'Drift alerts arrive before a launch or a slow season throws the ratio, not after.'],
                ['A professional when you want one', 'One click puts your file in front of a vetted, state-licensed S-Corp CPA.'],
              ]}
            />
            <StoryCol
              tone="next"
              eyebrow="What it turns into"
              title="The life the business was for"
              items={[
                ['Unhurried mornings', 'Coffee with nothing to catch up on, because payroll and pacing are already set.'],
                ['Money that stays home', 'Savings pointed at the things you named: the house, the kids, a real cushion.'],
                ['Growth that doesn\'t scare you', 'New offers and bigger clients, with the paperwork already holding the weight.'],
                ['All of you, at dinner', 'In the room with your family, not half there doing tax math in your head.'],
              ]}
            />
          </div>
        </div>
      </section>

      {/* ---------------- Relationship niche ---------------- */}
      <RelationshipSection />

      {/* ---------------- Calculator ---------------- */}
      <section id="shield" className="scroll-mt-20 border-y border-line bg-sand/50 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <Eyebrow>Your paycheck & tax split</Eyebrow>
            <h2 className="mt-3 text-4xl font-semibold sm:text-5xl">Run your real numbers. Keep the answer.</h2>
            <p className="mt-3 text-[17px] leading-relaxed text-muted">Three short blocks. No popups, no sales call, nothing saved until you say so. Every figure comes from 2026 IRS limits and Bureau of Labor Statistics wage data, not from a guess or a chatbot.</p>
          </div>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_1fr] [&>*]:min-w-0">
            <Card className="p-6 sm:p-8">
              <PlanInputs plan={plan} onChange={setPlan} />
            </Card>
            <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
              <ResultCard
                r={r}
                plan={plan}
                footer={
                  <Button className="w-full" size="lg" onClick={() => navigate(me?.user ? (me.user.role === 'cpa' ? '/firm' : '/app') : '/signup?role=owner')} icon={<ArrowRight className="size-4" />}>
                    Lock this in and get my Audit Shield
                  </Button>
                }
              />
              <EmailMe plan={plan} result={{ recommendedSalary: r.recommendedSalary, annualSavings: r.annualSavings, status: r.statusLabel }} />
              {r.notes.length ? (
                <ul className="space-y-2 px-1 text-[13px] leading-relaxed text-muted">
                  {r.notes.map((n) => (
                    <li key={n}>• {n}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
          <Prescribe revenue={plan.revenue} profit={profit} savings={r.annualSavings} salary={r.recommendedSalary} state={plan.state} />
        </div>
      </section>

      {/* ---------------- How it works + rhythm ---------------- */}
      <section id="how" className="ledger-grid scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mb-12 max-w-2xl">
            <Eyebrow>How it works</Eyebrow>
            <h2 className="mt-3 text-4xl font-semibold">Four minutes to set. Then it mostly leaves you alone.</h2>
          </div>
          <div className="grid gap-5 md:grid-cols-4">
            {[
              [Pencil, 'Answer ten questions', 'Your state, your work, your family, and the one thing you are building toward.'],
              [FileCheck2, 'Get your Audit Shield', 'A dated, fingerprinted report: your salary and, in plain words, why it is reasonable.'],
              [Bell, 'Let it keep watch', 'Connect your bank or books, or drop in a CSV. KAST flags drift before it becomes a letter.'],
              [Sun, 'Close the laptop', 'A clear "done for today": what is set, what is watched, what moves next quarter.'],
            ].map(([Icon, t, b], i) => {
              const I = Icon as typeof Pencil;
              return (
                <Card key={t as string} className="p-6">
                  <div className="flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-2xl bg-sage text-emerald">
                      <I className="size-5" />
                    </span>
                    <span className="kicker text-muted/60">0{i + 1}</span>
                  </div>
                  <h3 className="mt-5 text-xl font-semibold">{t as string}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{b as string}</p>
                </Card>
              );
            })}
          </div>

          <div className="mt-14 flex flex-wrap items-end justify-between gap-3">
            <h3 className="text-2xl font-semibold">Six touches a year. That is the entire system.</h3>
            <p className="kicker text-muted">No drip campaign. No newsletter funnel.</p>
          </div>
          <div className="mt-5 grid border border-line bg-white sm:grid-cols-2 lg:grid-cols-6">
            {[
              ['January', 'Salary benchmark refreshed', 'Before the first payroll of the year, not after it.'],
              ['April', 'First pacing page', 'Paid so far, left to run, and the date it moves.'],
              ['June', 'Mid-year drift check', 'Big spring? The split catches up before summer.'],
              ['September', 'The forward-looking talk', 'On Own Your Time, a CPA call about the next three years.'],
              ['January', 'Year closes clean', 'Last estimate paid, last payroll matched to plan.'],
              ['March', 'The packet, filed and dated', 'So a letter costs you nine minutes, not a season.'],
            ].map(([m, t, b], i) => (
              <div key={`${m}-${i}`} className="border-line p-5 not-last:border-b sm:[&:nth-child(odd)]:border-r lg:border-b-0 lg:not-last:border-r">
                <p className="kicker text-gold">{m}</p>
                <p className="mt-2 font-semibold">{t}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Services ---------------- */}
      <ServicesSection />

      {/* ---------------- Choose your path ---------------- */}
      <section className="mx-auto max-w-7xl px-5 pb-4 lg:px-8">
        <div className="grid gap-5 md:grid-cols-2">
          <PathCard tag="S-Corp owner" title="KAST for owners" body="The salary you can stop second-guessing, the paperwork that backs it, and someone watching the numbers while you're at dinner." price={tierById('solo')!.annual} anchor={totalValue(tierById('solo')!)} bullets={['Pay split with reasons attached', 'Audit Shield report every quarter', 'Drift alerts and quarterly pacing']} to="/#plans" />
          <PathCard tag="CPA firm" title="KAST for CPAs" body="Stop giving reasonable-comp advice away at tax time. Turn it into the advisory work your clients already wish you offered." price={tierById('scale')!.annual} anchor={totalValue(tierById('scale')!)} bullets={['Comp study in eight minutes', 'Proposals written from client data', 'White-label everything']} to="/cpa" dark />
        </div>
      </section>

      {/* ---------------- Pricing ---------------- */}
      <section id="plans" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <Eyebrow>Plans</Eyebrow>
            <h2 className="mt-3 text-4xl font-semibold sm:text-5xl">Pick the problem you're tired of.</h2>
            <p className="mt-3 text-[17px] text-muted">Each plan solves one thing completely. You only move up when the next problem actually shows up, and we'll tell you when it has.</p>
          </div>
          <Pricing />
          <div className="mx-auto mt-14 grid max-w-4xl gap-6 border border-line bg-cream p-7 sm:grid-cols-[auto_1fr]">
            <p className="kicker text-gold">Why not a one-off report?</p>
            <p className="text-[15px] leading-relaxed text-ink/80">A single salary report is a photograph of one day. The month revenue jumps or you hire your first person, it's out of date and you're paying again. Solo Paycheck refreshes four times a year, tells you the exact split to run in payroll, and keeps the paperwork that proves it.</p>
          </div>
        </div>
      </section>

      {/* ---------------- 60-day challenge ---------------- */}
      <ChallengeSection />

      {/* ---------------- FAQ ---------------- */}
      <section className="py-20">
        <div className="mx-auto max-w-3xl px-5">
          <Eyebrow className="text-center">Straight answers</Eyebrow>
          <h2 className="mt-3 mb-8 text-center text-4xl font-semibold">The questions owners ask before they trust us.</h2>
          {[
            ['Can I get a cash refund?', 'No. The 60-Day Challenge pays out as a rollover toward Own Your Time or as store credit worth 125% of what you paid, never as cash. That keeps the reward for people who actually use KAST.'],
            ['Is this tax advice?', 'No. KAST is planning software that applies published IRS limits and wage data to the numbers you give it. On Own Your Time, a licensed CPA reviews and signs off. For anything unusual, talk to your CPA.'],
            ['Will this stop me being audited?', 'Nothing honest can promise that. What KAST gives you is a reasonable, documented position: the file you want to be able to hand over if anyone ever asks.'],
            ['Where does the salary number come from?', 'Your time split across delivery, growth and admin, priced at Bureau of Labor Statistics median wages for those roles, adjusted for your state, and capped at what your profit can actually support.'],
            ['Does AI decide my numbers?', 'No. Every figure comes from a fixed calculation you can read in our methodology. AI only helps word a few emails, and anything it writes with a number we didn\'t give it is thrown away.'],
            ['Can KAST touch my bank or books?', 'No. Connections are read-only. KAST can see transactions and reports. It can never move money, change your books or run payroll.'],
            ['Can I cancel?', 'Monthly plans cancel any time. Annual plans run for the year you paid for, with the 60-day Win Your Money Back on Steady Cashflow.'],
          ].map(([q, a]) => (
            <details key={q} className="group border-b border-line py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between text-lg font-semibold">
                {q}
                <span className="text-2xl text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="ledger-grid-dark bg-ink py-20 text-cream sm:py-24">
        <div className="mx-auto max-w-4xl px-5 text-center">
          <Eyebrow className="text-gold">One last thing</Eyebrow>
          <h2 className="mt-4 text-4xl leading-tight font-semibold sm:text-5xl">The business will always ask for one more evening. Decide now which ones it doesn't get.</h2>
          <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-cream/70">Four minutes for the checkup. A year of not wondering.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="gold" to="/#shield" icon={<ArrowRight className="size-4" />}>
              Run my free checkup
            </Button>
            <Button size="lg" variant="light" to="/cpa" icon={<Users className="size-4" />}>
              I'm a CPA
            </Button>
          </div>
        </div>
      </section>
    </SitePage>
  );
}

function ProofChip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="kicker inline-flex items-center gap-2 !text-[12px] text-ink/80">
      <span className="text-gold">{icon}</span>
      <span className="num">{children}</span>
    </span>
  );
}

function SceneCopy({ kicker, title, children }: { kicker: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex-1 p-6 sm:p-7">
      <p className="kicker text-gold">{kicker}</p>
      <h3 className="mt-2 text-xl font-semibold text-cream">{title}</h3>
      <p className="mt-3 text-[15px] leading-relaxed text-cream/70">{children}</p>
    </div>
  );
}

function RelationshipSection() {
  const [clients, setClients] = useState(12);
  const [perClient, setPerClient] = useState(14400);
  const [years, setYears] = useState(7);
  const total = clients * perClient * years;
  return (
    <section className="ledger-grid border-t border-line py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div>
            <Eyebrow className="text-gold">The niche nobody markets to</Eyebrow>
            <h2 className="mt-4 text-4xl leading-[1.08] font-semibold sm:text-[46px]">Your business doesn't run on followers. It runs on the dozen people who'd take your call tonight.</h2>
          </div>
          <p className="text-[17px] leading-relaxed text-muted">The internet taught a generation of owners to count reach. The ones still trading ten years later count something else: how many people trust them enough to say yes without a second quote. That number grows slowly, compounds quietly, and survives every algorithm change.</p>
        </div>

        <div className="mt-12 grid border border-line bg-cream/80 lg:grid-cols-3">
          <NicheCol tone="muted" kicker="The transaction niche" title="What the internet sells you" items={['You win on price, so someone cheaper can always replace you.', 'Every month starts at zero and ends with more strangers.', 'Growth means more traffic, more ads, more noise.', 'The work is forgettable, so the client forgets who did it.']} />
          <NicheCol tone="gold" kicker="The relationship niche" title="What actually pays the mortgage" items={['You are chosen for who you are to them, not what you charge.', 'Your best month is a referral from someone who never asked for a discount.', 'Growth means one more right relationship, looked after properly.', 'The work is remembered, so the phone rings with your name in it.']} />
          <div className="border-line p-7 lg:border-l">
            <p className="kicker flex items-center gap-2 text-emerald">
              <span className="size-1.5 rounded-full bg-emerald" /> What it compounds into
            </p>
            <h3 className="mt-2 text-lg font-semibold">The arithmetic, on your numbers</h3>
            <div className="mt-5 space-y-5">
              <LabeledSlider label="Relationships kept" value={clients} display={`${clients}`} min={3} max={40} onChange={setClients} />
              <LabeledSlider label="Worth per client per year" value={perClient} display={money(perClient)} min={2400} max={60000} step={600} onChange={setPerClient} />
              <LabeledSlider label="Years they stay" value={years} display={`${years} years`} min={1} max={15} onChange={setYears} />
            </div>
            <div className="mt-6 border-l-2 border-emerald pl-4">
              <p className="num text-3xl font-semibold">{money(total)}</p>
              <p className="mt-1 text-sm text-muted">from {clients} names you could call tonight. That sum doesn't live in 40,000 subscribers.</p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid overflow-hidden border border-line bg-white lg:grid-cols-[1.2fr_1fr]">
          <div className="p-7 sm:p-10">
            <p className="kicker flex items-center gap-2 text-emerald">
              <CheckCircle2 className="size-4" /> What scaling actually means here
            </p>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ink/85">Scaling isn't hiring faster or posting more. It's raising how much each relationship can carry: the same people buying more, referring better, staying longer. When your pay split is defensible, growth stops feeling risky. You take the bigger client, raise the rate, and still make the six o'clock walk, because the paperwork is already holding the weight.</p>
            <Button variant="gold" size="lg" className="mt-7" to="/#shield" icon={<ArrowRight className="size-4" />}>
              Build the base, then grow
            </Button>
          </div>
          <Scene photo="/img/scale-walk.jpg" alt="A father carrying his child on his shoulders through a forest" className="min-h-[260px]">
            <WalkScene />
          </Scene>
        </div>
      </div>
    </section>
  );
}

function NicheCol({ tone, kicker, title, items }: { tone: 'muted' | 'gold'; kicker: string; title: string; items: string[] }) {
  return (
    <div className={cx('border-line p-7 not-first:border-t lg:not-first:border-t-0 lg:not-first:border-l')}>
      <p className={cx('kicker flex items-center gap-2', tone === 'gold' ? 'text-gold' : 'text-muted')}>
        <span className={cx('size-1.5 rounded-full', tone === 'gold' ? 'bg-gold' : 'bg-muted/60')} /> {kicker}
      </p>
      <h3 className="mt-2 text-lg font-semibold">{title}</h3>
      <ul className="mt-5 space-y-4">
        {items.map((t) => (
          <li key={t} className={cx('border-l-2 pl-4 text-[15px] leading-relaxed text-ink/80', tone === 'gold' ? 'border-gold/70' : 'border-line')}>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function LabeledSlider({ label, value, display, min, max, step = 1, onChange }: { label: string; value: number; display: string; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className="num font-semibold">{display}</span>
      </div>
      <Slider label={label} min={min} max={max} step={step} value={value} onChange={onChange} />
    </div>
  );
}

function MiniStat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1 px-2 text-center first:pl-0 last:pr-0">
      {icon}
      <p className="num text-[15px] font-bold sm:text-base">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

function PathCard({ tag, title, body, price, anchor, bullets, to, dark }: { tag: string; title: string; body: string; price: number; anchor: number; bullets: string[]; to: string; dark?: boolean }) {
  return (
    <Link to={to} className={cx('group grid overflow-hidden rounded-3xl border shadow-card transition hover:-translate-y-0.5 hover:shadow-lift sm:grid-cols-[1.2fr_1fr]', dark ? 'border-ink bg-ink text-cream' : 'border-line bg-white')}>
      <div className="p-7">
        <span className={cx('kicker rounded-full px-2.5 py-1 !text-[11px]', dark ? 'bg-emerald/50 text-[#BFE3CF]' : 'bg-sage text-emerald')}>{tag}</span>
        <h3 className="mt-4 text-2xl font-semibold">{title}</h3>
        <p className={cx('mt-2 text-sm leading-relaxed', dark ? 'text-cream/70' : 'text-muted')}>{body}</p>
        <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold">
          See plans <ArrowRight className="size-4 transition group-hover:translate-x-1" />
        </span>
      </div>
      <div className={cx('border-t p-7 sm:border-t-0 sm:border-l', dark ? 'border-white/10' : 'border-line')}>
        <p className={cx('text-xs', dark ? 'text-cream/60' : 'text-muted')}>Starting at</p>
        <p className="num serif text-3xl font-semibold">
          {money(price)}
          <span className="text-sm font-normal"> /year</span>
        </p>
        <p className={cx('num text-xs line-through', dark ? 'text-cream/50' : 'text-muted')}>{money(anchor)} total value with bonuses</p>
        <ul className="mt-4 space-y-1.5 text-sm">
          {bullets.map((b) => (
            <li key={b} className="flex items-center gap-2">
              <CheckCircle2 className={cx('size-4', dark ? 'text-gold' : 'text-emerald')} /> {b}
            </li>
          ))}
        </ul>
      </div>
    </Link>
  );
}

function StoryCol({ tone, eyebrow, title, items }: { tone: 'past' | 'now' | 'next'; eyebrow: string; title: string; items: Array<[string, string]> }) {
  const styles = { past: 'bg-white border-line', now: 'bg-ink text-cream border-ink', next: 'bg-gold-soft/60 border-gold/30' }[tone];
  return (
    <div className={cx('rounded-3xl border p-7 sm:p-8', styles)}>
      <p className={cx('kicker', tone === 'now' ? 'text-gold' : tone === 'past' ? 'text-rust' : 'text-emerald')}>{eyebrow}</p>
      <h3 className="mt-2 text-2xl font-semibold">{title}</h3>
      <ul className="mt-6 space-y-5">
        {items.map(([t, b]) => (
          <li key={t}>
            <p className="font-semibold">{t}</p>
            <p className={cx('mt-1 text-sm leading-relaxed', tone === 'now' ? 'text-cream/70' : 'text-muted')}>{b}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmailMe({ plan, result }: { plan: OwnerPlan; result: Record<string, unknown> }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const data = useMemo(() => ({ plan: { state: plan.state, industry: plan.industry, revenue: plan.revenue, expenses: plan.expenses }, result }), [plan, result]);
  if (done)
    return (
      <Card className="flex items-center gap-3 p-4 text-sm">
        <Mail className="size-4 text-emerald" /> Sent. Check your inbox.
      </Card>
    );
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api.post('/leads', { email, source: 'checkup', data });
          setDone(true);
        } catch (err) {
          toast(err instanceof ApiError ? err.message : 'Could not send.', 'bad');
        } finally {
          setBusy(false);
        }
      }}
    >
      <Input type="email" required placeholder="Email me these numbers, no login" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email address" />
      <Button variant="outline" loading={busy} type="submit">
        Send
      </Button>
    </form>
  );
}

function useCountdown(iso: string | null) {
  const [nowMs, setNow] = useState(Date.now());
  useEffect(() => {
    if (!iso) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iso]);
  if (!iso) return null;
  const left = Math.max(0, new Date(iso).getTime() - nowMs);
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const sec = Math.floor((left % 60_000) / 1000);
  return { left, label: `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s` };
}

function PassBanner() {
  const code = storedPass();
  const [pass, setPass] = useState<{ from: string; state: string; expiresAt: string | null } | null>(null);
  useEffect(() => {
    if (code) api.get<{ from: string; state: string; expiresAt: string | null }>(`/pass/${encodeURIComponent(code)}`).then(setPass).catch(() => setPass(null));
  }, [code]);
  const cd = useCountdown(pass?.state === 'ticking' ? pass.expiresAt : null);
  if (!pass) return null;
  if (pass.state === 'expired' || pass.state === 'redeemed' || (cd && cd.left === 0))
    return <div className="bg-sand px-5 py-2.5 text-center text-[13px] text-muted">This VIP & Family Gift Pass has expired. Standard pricing applies.</div>;
  return (
    <div className="bg-gold-soft/80 px-5 py-2.5 text-center text-[13px] text-ink">
      <Gift className="mr-1.5 inline size-4 text-gold" />
      {pass.from} sent you a VIP & Family Gift Pass: <b>{money(GIFT_PASS.discount)} off</b> Steady Cashflow (annual) plus the <b>{money(GIFT_PASS.bonusValue)} Augusta Rule kit free</b>.{' '}
      {cd ? (
        <span className="num ml-1 rounded-full bg-ink px-2 py-0.5 text-[12px] font-semibold text-cream">
          <Clock className="mr-1 inline size-3" />
          {cd.label} left
        </span>
      ) : null}{' '}
      <Link to="/signup?role=owner&plan=steady" className="ml-1 font-semibold underline underline-offset-2">
        Claim it
      </Link>
    </div>
  );
}

function YesNo({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-0">
      <span className="text-sm">{label}</span>
      <div className="flex gap-1.5">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" onClick={() => onChange(v)} className={cx('rounded-full border px-3 py-1 text-xs font-semibold', value === v ? 'border-ink bg-ink text-cream' : 'border-line bg-white text-muted')}>
            {v ? 'Yes' : 'No'}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Menu upsell: unsell, prescribe (vet-style), anchor, A or B, then trades (never discounts) if money is tight. */
function Prescribe({ revenue, profit, savings, salary, state }: { revenue: number; profit: number; savings: number; salary: number; state: string }) {
  const { me } = useSession();
  const { navigate } = useRouter();
  const [volatile, setVolatile] = useState(false);
  const [kids, setKids] = useState(0);
  const [booksBehind, setBooks] = useState(false);
  const [notice, setNotice] = useState(false);
  const [shown, setShown] = useState(false);
  const [tight, setTight] = useState(false);
  const [agree, setAgree] = useState(false);
  const rx = prescribe({ revenue, profit, annualSavings: Math.max(0, savings), kids, volatile, booksBehind, priorIrsNotice: notice, salary, state });
  const pick = (tier: string) => navigate(me?.user ? '/plans' : `/signup?role=owner&plan=${tier}&billing=annual`);
  const startTrial = () => navigate(me?.user ? '/plans?trial=1' : '/signup?role=owner&plan=trial');
  return (
    <Card className="mt-8 p-6 sm:p-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <Eyebrow>Your prescription</Eyebrow>
          <h3 className="mt-2 text-2xl font-semibold">Four quick questions. First we tell you what you DON'T need.</h3>
          <div className="mt-4">
            <YesNo label="Does revenue swing more than 15% between quarters?" value={volatile} onChange={setVolatile} />
            <div className="flex items-center justify-between gap-3 border-b border-line py-2.5">
              <span className="text-sm">Children aged 7–17?</span>
              <div className="flex gap-1.5">
                {[0, 1, 2, 3].map((n) => (
                  <button key={n} type="button" onClick={() => setKids(n)} className={cx('num rounded-full border px-3 py-1 text-xs font-semibold', kids === n ? 'border-ink bg-ink text-cream' : 'border-line bg-white text-muted')}>
                    {n === 3 ? '3+' : n}
                  </button>
                ))}
              </div>
            </div>
            <YesNo label="Are your books more than a month behind?" value={booksBehind} onChange={setBooks} />
            <YesNo label="Ever received an IRS letter?" value={notice} onChange={setNotice} />
          </div>
          {!shown ? (
            <Button className="mt-5 w-full" onClick={() => setShown(true)} icon={<ArrowRight className="size-4" />}>
              Show my prescription
            </Button>
          ) : null}
        </div>
        {shown ? (
          <div className="min-w-0 space-y-6">
            <div>
              <p className="kicker !text-[11px] text-rust">Step 1 · Don't buy these</p>
              <ul className="mt-2 space-y-2">
                {rx.unsell.map((u) => (
                  <li key={u.title} className="rounded-xl bg-sand/60 px-3 py-2 text-sm">
                    <span className="font-semibold text-ink/60 line-through decoration-rust decoration-2">
                      {u.title} · {u.price}
                    </span>
                    <span className="block text-[13px] text-muted">{u.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border-l-2 border-emerald bg-sage/50 p-5">
              <p className="kicker !text-[11px] text-emerald">Step 2 · What you do need</p>
              <p className="mt-2 text-[15px] leading-relaxed font-medium">{rx.vet.need}</p>
              <p className="mt-3 text-sm font-semibold">How you use it</p>
              <ul className="mt-1 space-y-1 text-sm text-ink/80">
                {rx.vet.howToUse.map((h) => (
                  <li key={h} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald" /> {h}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm"><b>What changes:</b> {rx.vet.benefits}</p>
              <p className="mt-2 text-sm"><b>Why it fits you:</b> {rx.vet.whyFits}</p>
            </div>
          </div>
        ) : (
          <div className="grid place-items-center rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Answer honestly. We'd rather sell you less and keep you for years.</div>
        )}
      </div>
      {shown ? (
        <div className="mt-8 grid gap-6 border-t border-line pt-8 lg:grid-cols-2">
          <div>
            <p className="kicker !text-[11px] text-gold">Step 3 · What this costs the traditional way</p>
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
              {rx.anchor.items.map((a) => (
                <li key={a.label} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                  <span>{a.label}</span>
                  <span className="num shrink-0 text-muted">{a.range}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 px-4 py-3 text-sm font-semibold">
                <span>Every year</span>
                <span className="num">{rx.anchor.total}</span>
              </li>
            </ul>
            <p className="mt-3 text-sm leading-relaxed text-muted">{rx.anchor.rescue}</p>
            <p className="mt-2 text-sm leading-relaxed font-medium">{rx.anchor.offer}</p>
            <p className="mt-2 text-[11px] text-muted">Typical US market ranges; your local firm may charge more or less.</p>
          </div>
          <div>
            <p className="kicker !text-[11px] text-ink">Step 4 · Which would you prefer?</p>
            <div className="mt-3 grid gap-3">
              {[rx.optionA, rx.optionB].map((o, i) => (
                <button key={o.label} type="button" onClick={() => pick(o.tier)} className={cx('rounded-2xl border p-4 text-left transition hover:-translate-y-0.5', o.recommended ? 'border-ink bg-ink text-cream' : 'border-line bg-white')}>
                  <p className={cx('kicker flex items-center gap-2 !text-[11px]', o.recommended ? 'text-gold' : 'text-emerald')}>
                    Option {i === 0 ? 'A' : 'B'} · {o.label}
                    {o.recommended ? <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] text-ink">Our pick for you</span> : null}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed">{o.line}</p>
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted">{rx.recommendation} {rx.vet.bookNow}</p>
            <button type="button" onClick={() => setTight(!tight)} className="mt-4 text-sm font-semibold text-emerald underline underline-offset-4">
              Money's tight right now, or I owe the IRS
            </button>
          </div>
          {tight ? (
            <div className="grid gap-4 lg:col-span-2 lg:grid-cols-2">
              <div className="rounded-2xl border border-gold/60 bg-gold/5 p-5">
                <p className="kicker !text-[11px] text-gold">Trade 1 · Pay later, earn it free</p>
                <p className="mt-1 text-lg font-semibold">{rx.downsell.trial.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">{rx.downsell.trial.body}</p>
                <p className="mt-3 text-sm font-semibold">Keep the 90 days free by doing these:</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-ink/80">
                  {rx.downsell.trial.terms.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ol>
                <p className="mt-3 text-[13px] text-muted">Miss them (or cancel early) and a one-time {money(rx.downsell.trial.fee)} accountability fee is due on day 90. After 90 days, Steady Cashflow continues at {money(tierById('steady')!.monthly)}/month; cancel any time.</p>
                <label className="mt-3 flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#122620]" />
                  I understand the terms and the {money(rx.downsell.trial.fee)} fee if I don't complete them.
                </label>
                <Button className="mt-3" disabled={!agree} onClick={startTrial} icon={<ArrowRight className="size-4" />}>
                  Start my 90 days
                </Button>
              </div>
              {rx.downsell.scope ? (
                <div className="rounded-2xl border border-line bg-white p-5">
                  <p className="kicker !text-[11px] text-muted">Trade 2 · A smaller plan</p>
                  <p className="mt-1 text-lg font-semibold">{rx.downsell.scope.title}</p>
                  <p className="mt-3 text-sm font-semibold">You keep</p>
                  <ul className="mt-1 space-y-1 text-sm text-ink/80">
                    {rx.downsell.scope.keeps.map((k) => (
                      <li key={k} className="flex gap-2">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald" /> {k}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-sm font-semibold">You'd miss out on</p>
                  <ul className="mt-1 space-y-1 text-sm text-muted">
                    {rx.downsell.scope.loses.map((k) => (
                      <li key={k} className="flex gap-2">
                        <span className="font-bold text-rust">✕</span> {k}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => pick(rx.tier)}>
                      Keep {tierById(rx.tier)!.name} and every bonus
                    </Button>
                    <Button variant="ghost" onClick={() => pick(rx.downsell.scope!.tier)}>
                      Start with {tierById(rx.downsell.scope.tier)!.name}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function ServicesSection() {
  const a = (id: string) => addonById(id)!;
  const cards: Array<{ icon: typeof Users; title: string; price: string; body: string }> = [
    { icon: Headphones, title: '30-minute Gusto / ADP setup call', price: `${money(a('setup-call').price)} · free on ${tierById('vip')!.name}`, body: 'Never guess which payroll button to click. We set your salary and officer settings up with you, on screen.' },
    { icon: UserCheck, title: 'Verified CPA match & 24-hour emergency help', price: `${money(a('urgent-cpa').price)} urgent · included in ${tierById('vip')!.name}`, body: 'Four quarterly strategy reviews, a CPA-countersigned Audit Shield and a 24-hour IRS Envelope Panic Button.' },
    { icon: BookOpen, title: 'Hands-off bookkeeping & Form 1120-S filing', price: `${money(a('bookkeeping').price)}/mo · filing ${money(a('filing').vipPrice!)} on VIP`, body: 'Clean monthly books and your year-end corporate return, handled by a vetted S-Corp CPA.' },
    { icon: PiggyBank, title: 'Solo 401(k) shelter & IRS audit defense', price: `${money(a('solo401k').price)}/yr · defense ${money(a('audit-defense').price)}/yr`, body: 'Shelter up to $72,000 a year before tax, and $0 out-of-pocket representation if a letter ever comes.' },
  ];
  return (
    <section id="services" className="scroll-mt-20 border-y border-line bg-white py-20">
      <div className="mx-auto max-w-7xl px-5 lg:px-8">
        <div className="mb-10 max-w-2xl">
          <Eyebrow>Services</Eyebrow>
          <h2 className="mt-3 text-4xl font-semibold">Software when that's enough. Real people when it isn't.</h2>
          <p className="mt-3 text-[17px] leading-relaxed text-muted">You never have to buy these up front. KAST suggests one only when your numbers say you need it.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {cards.map((c) => (
            <Card key={c.title} className="flex gap-4 p-6">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage text-emerald">
                <c.icon className="size-5" />
              </span>
              <div>
                <h3 className="text-lg font-semibold">{c.title}</h3>
                <p className="num mt-0.5 text-xs font-semibold text-gold">{c.price}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">{c.body}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function ChallengeSection() {
  const steady = tierById('steady')!;
  const vip = tierById('vip')!;
  const steps: Array<[string, string, string]> = [
    ['Day 7', 'Get your win', 'Download your first Audit Shield and generate your $997 Corporate Veil & Accountable Plan packet.'],
    ['Day 21', 'Tell the story', 'Leave an honest review (we give you the prompt) and share your public link.'],
    ['Day 30', 'Show your result', 'Post your result on LinkedIn, Facebook or Instagram with your link. 3 unique visitors must click it.'],
    ['Day 60', 'Pass it on', `Send your 3 VIP & Family Gift Passes. 3 friends join (they get ${money(GIFT_PASS.discount)} off + the ${money(GIFT_PASS.bonusValue)} Augusta kit free).`],
  ];
  return (
    <section id="challenge" className="scroll-mt-20 border-y border-line bg-white py-20">
      <div className="mx-auto grid max-w-7xl items-start gap-10 px-5 lg:grid-cols-2 lg:px-8">
        <div>
          <Eyebrow>Win your VIP · the 60-day challenge</Eyebrow>
          <h2 className="mt-3 text-4xl leading-tight font-semibold">Use it properly for 60 days and your first year becomes your VIP upgrade.</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-muted">Buy {steady.name} with no fear of missing out on VIP. Hit four milestones inside 60 days and 100% of what you paid rolls into {vip.name}, so you get your own CPA and the $500 filing voucher for just the difference. Miss a milestone and you simply stay on {steady.name}. Pick your reward:</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Card className="p-5">
              <p className="kicker !text-[11px] text-emerald">Reward A · Rollover</p>
              <p className="mt-1 text-lg font-semibold">Your {money(steady.annual)} moves to {vip.name}</p>
              <p className="mt-1 text-sm text-muted">Pay just {money(vip.annual - steady.annual)} for a full year with your own CPA.</p>
            </Card>
            <Card className="p-5">
              <p className="kicker !text-[11px] text-gold">Reward B · Store credit</p>
              <p className="mt-1 text-lg font-semibold">{money(Math.round(steady.annual * STORE_CREDIT_PCT))} in KAST credit</p>
              <p className="mt-1 text-sm text-muted">{Math.round(STORE_CREDIT_PCT * 100)}% of what you paid, for add-ons like the Solo 401(k) or bookkeeping.</p>
            </Card>
          </div>
          <p className="mt-5 rounded-xl bg-sand/70 p-4 text-xs leading-relaxed text-muted">
            <b className="text-ink">No cash refunds.</b> Rewards are paid as a rollover or store credit only. Miss any milestone deadline and the challenge ends for that year. Friends must be new, paying customers (not you, your household, or a business you own); self-referrals, duplicate accounts, and refunded or charged-back payments disqualify the challenge. Full rules in the Terms.
          </p>
        </div>
        <Card className="p-7">
          {steps.map(([d, t, b], i) => (
            <div key={t} className="flex gap-4 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0">
              <span className="num grid size-9 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-cream">{i + 1}</span>
              <div>
                <p className="font-semibold">
                  {t} <span className="kicker ml-1 !text-[10px] text-gold">by {d}</span>
                </p>
                <p className="text-sm text-muted">{b}</p>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </section>
  );
}
