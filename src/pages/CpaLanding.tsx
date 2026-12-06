import { Scene } from '../components/scenes';
import { ArrowRight, Clock3, FileSignature, Handshake, Palette, Send, Users, CheckCircle2 } from 'lucide-react';
import { SitePage } from '../components/Site';
import { Pricing } from '../components/Pricing';
import { Button, Card, Eyebrow } from '../components/ui';
import { PLEDGE_ITEMS } from '../../shared/catalog';

export default function CpaLanding() {
  return (
    <SitePage>
      <section className="relative overflow-hidden bg-ink text-cream">
        <div className="grain absolute inset-0 opacity-30" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-20 lg:grid-cols-[1.2fr_1fr] lg:px-8">
          <div>
            <Eyebrow className="text-gold">For CPA firms with S-Corp clients</Eyebrow>
            <h1 className="mt-4 text-5xl leading-[1.04] font-semibold sm:text-6xl">The most valuable advice in your firm is the advice you bill at zero.</h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-cream/75">Every S-Corp client asks "what should I pay myself?" at the worst possible moment: in March, at the end of a return, when nobody is billing for the answer. KAST turns that question into an eight-minute white-label study, a three-option proposal written from the client's own numbers, and a retainer they're relieved to sign.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="gold" to="/signup?role=cpa" icon={<ArrowRight className="size-4" />}>
                Open my firm account
              </Button>
              <Button size="lg" variant="light" to="/cpa#plans">
                See firm plans
              </Button>
            </div>
            <p className="mt-3 text-xs text-cream/50">A sample client is waiting when you sign in. Run a report before you add anyone real.</p>
          </div>
          <div className="space-y-5 self-center">
          <Scene photo="/img/cpa.jpg" alt="An advisor and a business owner reviewing numbers together" className="hidden h-56 rounded-[20px] border border-white/10 lg:block" position="50% 40%">
            <div className="h-full w-full bg-white/5" />
          </Scene>
          <Card className="border-white/10 bg-white/5 p-7 text-cream shadow-none">
            <p className="kicker text-gold">How a tax client becomes an advisory client</p>
            <ol className="mt-4 space-y-5">
              {[
                ['Five short emails', 'bring the S-Corp clients you already have onto a 15-minute call.'],
                ['Eight minutes of junior time', 'produces their Audit Shield before the call starts.'],
                ['The Offer & Bonus Agent', 'turns the savings into three priced options you can read straight from.'],
                ['The partner marketplace', 'sends new VIP owners in your licensed states straight to you.'],
              ].map(([t, b], i) => (
                <li key={t} className="flex gap-4">
                  <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-gold text-sm font-bold text-ink">{i + 1}</span>
                  <p className="text-[15px] leading-relaxed">
                    <b>{t}</b> <span className="text-cream/70">{b}</span>
                  </p>
                </li>
              ))}
            </ol>
          </Card>
          </div>
        </div>
      </section>

      <section className="ledger-grid border-b border-line py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
            <div>
              <Eyebrow className="text-gold">The work hiding in your client list</Eyebrow>
              <h2 className="mt-4 text-4xl leading-[1.08] font-semibold sm:text-[46px]">Your best clients don't want a cheaper return. They want someone who calls in September.</h2>
            </div>
            <p className="text-[17px] leading-relaxed text-muted">Compliance work is priced against the firm down the road. Advisory is priced against the problem it removes. The S-Corp owners already on your books are the shortest route from one to the other, and most firms never ask.</p>
          </div>
          <div className="mt-12 grid border border-line bg-cream/80 lg:grid-cols-3">
            {[
              ['muted', 'Compliance only', 'What the busy season sells', ['Priced per return, so someone cheaper is always a click away.', 'You hear from clients once a year, usually in a panic.', 'Reasonable comp is a sentence in an email, given away free.', 'Growth means more returns, more hours, the same margin.']],
              ['gold', 'Advisory', 'What actually grows the firm', ['Priced on what the client keeps, not what the form costs.', 'Four planned conversations a year, each one booked ahead.', 'Reasonable comp is a signed, branded study with your name on it.', 'Growth means each client is worth more, not more clients.']],
            ].map(([tone, k, t, items]) => (
              <div key={k as string} className="border-line p-7 not-first:border-t lg:not-first:border-t-0 lg:not-first:border-l">
                <p className={'kicker flex items-center gap-2 ' + (tone === 'gold' ? 'text-gold' : 'text-muted')}>
                  <span className={'size-1.5 rounded-full ' + (tone === 'gold' ? 'bg-gold' : 'bg-muted/60')} /> {k as string}
                </p>
                <h3 className="mt-2 text-lg font-semibold">{t as string}</h3>
                <ul className="mt-5 space-y-4">
                  {(items as string[]).map((i) => (
                    <li key={i} className={'border-l-2 pl-4 text-[15px] leading-relaxed text-ink/80 ' + (tone === 'gold' ? 'border-gold/70' : 'border-line')}>
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="border-t border-line p-7 lg:border-t-0 lg:border-l">
              <p className="kicker flex items-center gap-2 text-emerald">
                <span className="size-1.5 rounded-full bg-emerald" /> What your book compounds into
              </p>
              <h3 className="mt-2 text-lg font-semibold">The arithmetic, conservatively</h3>
              <ul className="mt-5 space-y-4">
                {['40 S-Corp clients already on your books.', 'One in four says yes to a $6,000 advisory retainer.', '$60,000 a year in new fees, without one new client.', 'Every one of them was already asking the question.'].map((i) => (
                  <li key={i} className="num border-l-2 border-emerald/60 pl-4 text-[15px] leading-relaxed text-ink/80">
                    {i}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto mb-10 max-w-7xl px-5 lg:px-8">
          <Eyebrow>What's in the box</Eyebrow>
          <h2 className="mt-3 max-w-2xl text-4xl leading-tight font-semibold">Everything between "what should I pay myself?" and a signed retainer.</h2>
        </div>
        <div className="mx-auto grid max-w-7xl gap-5 px-5 sm:grid-cols-2 lg:grid-cols-3 lg:px-8">
          {[
            [Clock3, 'Eight minutes, not two hours', 'Import the client list or connect QuickBooks and Xero. A role split later, the study is done: priced with BLS wage data and capped at what the client can afford.'],
            [Palette, 'Your name on every page', 'Logo, colours, disclaimer and license number on every report. Clients see your firm. They never see ours.'],
            [Send, 'Proposals that sound like you', 'The agent prices three options from the client\'s own savings and your Bronze, Silver and Gold packages, then writes the pitch. It never invents a number.'],
            [Users, 'Seats that grow with the book', '25 clients on Practice Scale, 75 on Signature, unlimited on Advisory Partner.'],
            [FileSignature, 'Countersign in one click', 'Review a matched owner\'s Audit Shield against the salary they actually ran, then add your signature and license.'],
            [Handshake, 'Clients who arrive convinced', 'Verified partner firms receive paying VIP owners in their licensed states, matched on niche and tools, and keep 80% of every add-on they deliver.'],
          ].map(([I, t, b]) => {
            const Icon = I as typeof Clock3;
            return (
              <Card key={t as string} className="p-6">
                <Icon className="size-6 text-emerald" />
                <h3 className="mt-4 text-xl font-semibold">{t as string}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{b as string}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section id="partner" className="scroll-mt-20 border-y border-line bg-white py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 lg:grid-cols-[1fr_1.3fr] lg:px-8">
          <div>
            <Eyebrow>The Win-Win partner pledge</Eyebrow>
            <h2 className="mt-3 text-4xl leading-tight font-semibold">Warm, paying clients, in exchange for the service you'd want for your own family.</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-muted">KAST finds S-Corp owners who have already paid for help and sends them to you at no ad cost. In return, you look after them the way the VIP plan promises. Six commitments, no fine print. The quarterly check-ins are where trust becomes filing, bookkeeping and audit-defense work.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {PLEDGE_ITEMS.map((p) => (
              <div key={p.id} className="rounded-2xl border border-line bg-cream p-5">
                <p className="font-semibold">{p.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="plans" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <Eyebrow>Firm plans</Eyebrow>
            <h2 className="mt-3 text-4xl font-semibold">Start where the bottleneck is.</h2>
            <p className="mt-3 text-[17px] text-muted">Too slow to produce the study? Practice Scale. Good at the work but tired of selling it? Signature. Book converted and ready for new owners? Advisory Partner.</p>
          </div>
          <Pricing initialRole="cpa" lockRole />
        </div>
      </section>
      <section className="ledger-grid-dark bg-ink py-20 text-cream">
        <div className="mx-auto max-w-4xl px-5 text-center">
          <CheckCircle2 className="mx-auto size-7 text-gold" />
          <h2 className="mt-4 text-4xl leading-tight font-semibold sm:text-5xl">Next March, bill for the answer.</h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] leading-relaxed text-cream/70">Open the firm account, run the sample client, and see what one study and one proposal look like with your name on them.</p>
          <Button size="lg" variant="gold" className="mt-8" to="/signup?role=cpa" icon={<ArrowRight className="size-4" />}>
            Open my firm account
          </Button>
        </div>
      </section>
    </SitePage>
  );
}
