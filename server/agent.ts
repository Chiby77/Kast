/**
 * KAST Offer & Bonus Agent.
 *
 * Pricing, tiers and bonus values are set deterministically here. When
 * GROQ_API_KEY is configured, openai/gpt-oss-120b writes the proposal copy around
 * those fixed numbers; any dollar figure in its output that we did not supply
 * is rejected and the deterministic copy is used instead.
 */
import { fmt } from '../shared/engine.js';
import { aiEnabled, groqJson, checkNumbers, containsBanned, BANNED_WORDS } from './ai.js';

export interface AgentPayload {
  client_math: {
    client_name: string;
    annual_revenue: number;
    net_profit: number;
    current_w2_salary: number;
    optimal_w2_salary: number;
    annual_tax_savings: number;
    entity_state: string;
    industry_niche: string;
    family_flags: { married: boolean; spouse_in_business: boolean; kids_7_to_17: number; solo_401k_eligible: boolean };
  };
  client_pain_and_dream: { biggest_bottleneck: string; dream_goal: string };
  cpa_firm_profile: { firm_name: string; partner_name: string; brand_tone: string; past_won_offers: Array<{ tier: string; price: number }> };
  market_benchmarks: { retainer_low: number; retainer_high: number };
  /** The firm's own Bronze/Silver/Gold packages from the CAS Package Builder, if set up. */
  firm_packages?: Array<{ name: string; price: number; promise: string; deliverables: string[]; paymentLink?: string }>;
}

export interface OfferTier {
  name: string;
  price: number;
  cadence: 'year';
  promise: string;
  deliverables: string[];
  paymentLink?: string;
}

export interface AgentOutput {
  headline: string;
  anchor: string;
  tiers: OfferTier[];
  recommendedTier: number;
  bonuses: Array<{ title: string; value: number }>;
  guarantee: string;
  trimmed: string[];
  proposal: string;
  script: string[];
  followUp: string;
  engine: 'deterministic' | 'groq';
  model?: string;
  warnings: string[];
}

const round250 = (n: number) => Math.max(250, Math.round(n / 250) * 250);

export function firmPackagesUsable(p: AgentPayload) {
  const pk = p.firm_packages ?? [];
  return pk.length === 3 && pk.every((x) => x.name && x.price > 0) ? pk : null;
}

export function priceOffer(p: AgentPayload) {
  const s = Math.max(0, p.client_math.annual_tax_savings);
  const own = firmPackagesUsable(p);
  if (own) return { good: own[0].price, better: own[1].price, best: own[2].price, selfFunding: s >= own[1].price * 2 };
  const { retainer_low: lo, retainer_high: hi } = p.market_benchmarks;
  const clamp = (n: number) => Math.min(hi * 2, Math.max(lo, n));
  let best = clamp(round250(s / 2));
  let better = clamp(round250(s / 3));
  let good = clamp(round250(s / 5));
  const won = p.cpa_firm_profile.past_won_offers.filter((o) => o.price > 0);
  if (won.length) {
    const avg = won.reduce((a, b) => a + b.price, 0) / won.length;
    // Lean the middle tier toward what has closed before, while keeping fee ≤ half the savings.
    better = clamp(round250(Math.min(s / 2 || avg, (better + avg) / 2)));
  }
  better = Math.max(better, good + 500);
  best = Math.max(best, better + 1000);
  const selfFunding = s >= better * 2;
  return { good, better, best, selfFunding };
}

export function deterministicOffer(p: AgentPayload): AgentOutput {
  const m = p.client_math;
  const firm = p.cpa_firm_profile.firm_name || 'our firm';
  const { good, better, best, selfFunding } = priceOffer(p);
  const dream = p.client_pain_and_dream.dream_goal?.trim();
  const pain = p.client_pain_and_dream.biggest_bottleneck?.trim();
  const net = m.annual_tax_savings - better;

  const bonuses: Array<{ title: string; value: number }> = [{ title: 'Accountable Plan & corporate minutes set up for you', value: 497 }];
  if (m.family_flags.kids_7_to_17 > 0) bonuses.push({ title: 'Family payroll set-up for your children\'s legitimate work', value: 597 });
  else bonuses.push({ title: '14-day Augusta Rule resolution and rent calculation', value: 397 });
  if (m.family_flags.solo_401k_eligible) bonuses.push({ title: 'Solo 401(k) contribution plan sized to your salary', value: 497 });
  else bonuses.push({ title: 'First-response handling of any IRS notice this year', value: 297 });

  const own = firmPackagesUsable(p);
  const tiers: OfferTier[] = own
    ? own.map((x) => ({ name: x.name, price: x.price, cadence: 'year' as const, promise: x.promise, deliverables: x.deliverables.filter(Boolean), paymentLink: x.paymentLink || undefined }))
    : [
    { name: 'Pay Split Essentials', price: good, cadence: 'year', promise: 'Your salary set right and documented.', deliverables: ['Annual reasonable compensation study, countersigned', 'Payroll set to the right W-2 amount', 'Year-end salary true-up before December payroll'] },
    { name: 'Quarterly Advisory', price: better, cadence: 'year', promise: 'Your split kept right all year, with a call every quarter.', deliverables: ['Everything in Essentials', 'Four quarterly reviews (20 minutes each)', 'Drift monitoring when revenue or draws move', 'Estimated tax amounts before each due date'] },
    { name: 'Fractional CFO', price: best, cadence: 'year', promise: 'Books, returns and strategy handled.', deliverables: ['Everything in Quarterly Advisory', 'Monthly books closed by the 10th', 'Form 1120-S and K-1 prepared and filed', 'IRS notices handled for the year'] },
      ];

  const anchor = selfFunding
    ? `Keep ${fmt(m.annual_tax_savings)} a year in tax for a ${fmt(better)} retainer — about ${fmt(net)} ahead before you count the hours back.`
    : `Your projected tax saving is ${fmt(m.annual_tax_savings)}. The case here is less about paying for itself and more about getting this right and off your plate.`;

  const guarantee = `Implement our quarterly recommendations, and if we haven't documented at least ${fmt(Math.min(m.annual_tax_savings, better))} in tax kept by the end of the second quarter, we refund that quarter's fee.`;

  const proposal = [
    `${m.client_name},`,
    dream ? `You told us what this is really for: ${dream}. That's the point of everything below.` : 'Everything below is about keeping more of what you earn and getting time back.',
    `Right now your W-2 salary is ${fmt(m.current_w2_salary)}. Based on the work you do in ${m.entity_state}, a defensible salary is ${fmt(m.optimal_w2_salary)}, which keeps an estimated ${fmt(m.annual_tax_savings)} a year in federal tax compared with running as a sole proprietor.`,
    pain ? `You said the hardest part is "${pain}". Each option takes that off your desk.` : '',
    anchor,
  ]
    .filter(Boolean)
    .join('\n\n');

  const script = [
    `Open with their goal: "${dream || 'You want more of what you earn to stay with your family'} — let's see how close the numbers get you."`,
    `Show the split: current salary ${fmt(m.current_w2_salary)}, recommended ${fmt(m.optimal_w2_salary)}, and why the roles support it.`,
    `Name the number: about ${fmt(m.annual_tax_savings)} a year kept, and what it costs to leave it alone.`,
    `Walk the three options and recommend Quarterly Advisory at ${fmt(better)} — "this is the one most owners at your size pick."`,
    'Close on the guarantee and ask: "Shall we set up your first quarterly review this week?"',
  ];

  const followUp = `Thanks for the time today, ${m.client_name.split(' ')[0] || 'there'} — attached is the proposal with your Audit Shield numbers. The Quarterly Advisory plan at ${fmt(better)} keeps your salary right all year and puts an estimated ${fmt(m.annual_tax_savings)} back in your pocket. Reply "yes" and we'll book your first review before the next payroll run.`;

  return {
    headline: `${firm}: a plan to keep ${fmt(m.annual_tax_savings)} a year`,
    anchor,
    tiers,
    recommendedTier: 1,
    bonuses,
    guarantee,
    trimmed: ['Hourly billing for phone calls', 'Manual data entry (your bookkeeper or KAST sync handles it)', 'Unscheduled ad-hoc check-ins'],
    proposal,
    script,
    followUp,
    engine: 'deterministic',
    warnings: selfFunding ? [] : ['Projected savings are less than twice the middle-tier fee. Lead with compliance and time back rather than ROI.'],
  };
}

const SYSTEM_PROMPT = `You are an elite Client Advisory Services (CAS) offer architect and sales copywriter writing for a senior US CPA partner.

MISSION: Turn the client's verified KAST numbers and personal goals into a persuasive one-page advisory proposal, a five-bullet Zoom pitch script and a three-sentence follow-up email that make saying yes feel like an obvious financial win.

VOICE: A sharp, warm, plain-spoken human advisor. Lead with the client's dream goal and the real-life payoff (time, family, peace of mind) before tax mechanics. Match the firm's brand_tone.
NEVER use these words: ${BANNED_WORDS.join(', ')}. No emojis, no exclamation marks, no hype.

NUMBERS — CRITICAL: Use ONLY dollar figures that appear in client_math or fixed_offer. Never invent, round differently or recalculate a number. Never change tier names, prices or bonus values. Never promise an IRS outcome.

OUTPUT: Return ONLY a JSON object with keys:
"headline" (string, under 90 chars), "anchor" (string, one sentence), "proposal" (string, 3–5 short paragraphs separated by \\n\\n), "script" (array of exactly 5 strings), "followUp" (string, exactly 3 sentences), "guarantee" (string, conditional on the client acting on the advice).`;

/** Groq flagship model writes the copy around fixed numbers; falls back to deterministic copy on any problem. */
export async function groqOffer(p: AgentPayload, base: AgentOutput): Promise<AgentOutput> {
  if (!aiEnabled()) return base;
  const fixed_offer = { tiers: base.tiers.map(({ name, price, promise, deliverables }) => ({ name, price, promise, deliverables })), recommended: base.tiers[base.recommendedTier].name, bonuses: base.bonuses, guarantee_template: base.guarantee };
  const res = await groqJson<{ headline: string; anchor: string; proposal: string; script: string[]; followUp: string; guarantee: string }>({
    tier: 'flagship',
    system: SYSTEM_PROMPT,
    user: JSON.stringify({ ...p, fixed_offer }),
    maxTokens: 2500,
    effort: 'medium',
  });
  if (!res.ok || !res.data) return { ...base, warnings: [...base.warnings, 'The writing assistant was unavailable, so the standard copy is shown.'] };
  const out = res.data;
  if (!Array.isArray(out.script) || out.script.length < 5 || typeof out.proposal !== 'string' || typeof out.followUp !== 'string') return { ...base, warnings: [...base.warnings, 'The writing assistant returned an incomplete draft, so the standard copy is shown.'] };
  const allowed = [
    ...Object.values(p.client_math).filter((v): v is number => typeof v === 'number'),
    ...base.tiers.map((t) => t.price),
    ...base.bonuses.map((b) => b.value),
    p.client_math.annual_tax_savings - base.tiers[base.recommendedTier].price,
    Math.min(p.client_math.annual_tax_savings, base.tiers[base.recommendedTier].price),
    ...base.tiers.map((t) => p.client_math.annual_tax_savings - t.price),
  ];
  const blob = [out.headline, out.anchor, out.proposal, ...out.script, out.followUp, out.guarantee].join(' ');
  if (checkNumbers(blob, allowed).length) return { ...base, warnings: [...base.warnings, 'The writing assistant used a figure we could not verify, so the standard copy is shown.'] };
  if (containsBanned(blob).length) return { ...base, warnings: [...base.warnings, 'The draft used banned buzzwords, so the standard copy is shown.'] };
  return {
    ...base,
    headline: String(out.headline || base.headline).slice(0, 140),
    anchor: String(out.anchor || base.anchor),
    proposal: out.proposal,
    script: out.script.slice(0, 5).map(String),
    followUp: out.followUp,
    guarantee: out.guarantee || base.guarantee,
    engine: 'groq',
    model: res.model,
  };
}
