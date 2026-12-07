/**
 * First Value + the 3-visit activation loop ("red napkin").
 * Visit 1 is First Value: the moment the customer says "oh, I get it".
 */
import type { Tier } from './catalog.js';

export interface Visit {
  n: 1 | 2 | 3;
  key: string;
  title: string;
  action: string;
  reward: string;
  to: string;
  done: boolean;
  doneAt: string | null;
}

export interface Activation {
  visits: Visit[];
  current: 1 | 2 | 3 | null;
  firstValueAt: string | null;
  fully: boolean;
  /** Next-visit "coupon" shown after a win. */
  nextCoupon: string | null;
}

export interface OwnerActivationFacts {
  firstReportAt: string | null;
  legalPacketAt: string | null;
  augustaAt: string | null;
  syncAt: string | null;
  matchAt: string | null;
  payrollDoneAt: string | null;
}

const first = (...d: Array<string | null | undefined>) => d.filter(Boolean).sort()[0] ?? null;

export function ownerActivation(tier: Tier | null, f: OwnerActivationFacts): Activation {
  const third =
    tier === 'vip'
      ? { key: 'cpa', title: 'Meet your CPA', action: 'Choose your matched CPA so your 48-hour kickoff starts.', reward: 'A licensed CPA on your side, and your $500 filing voucher locked in.', to: '/app/cpa', doneAt: f.matchAt }
      : tier === 'steady'
        ? { key: 'lock-in', title: 'Lock in your final shield', action: 'Run the Augusta Rule calculator, or connect your bank so drift alerts can watch your split.', reward: 'Your $350 tax-free rent resolution, or hands-free drift alerts.', to: '/app/playbooks', doneAt: first(f.augustaAt, f.syncAt) }
        : { key: 'payroll', title: 'Put it into payroll', action: 'Follow the payroll setup blueprint and mark your salary as set up in Gusto or ADP.', reward: 'Your salary is actually running, not just planned.', to: '/app/playbooks', doneAt: f.payrollDoneAt };
  const visits: Visit[] = [
    { n: 1, key: 'shield', title: 'See your tax savings', action: 'Confirm your state, slide your work split, and download your Audit Shield.', reward: 'Your exact annual tax savings and dated proof.', to: '/app', done: !!f.firstReportAt, doneAt: f.firstReportAt },
    { n: 2, key: 'legal', title: 'Grab your tax-free cash', action: 'Type your company name and tick home office, phone and mileage.', reward: 'Your $997 Corporate Minutes & Accountable Plan packet.', to: '/app/playbooks', done: !!f.legalPacketAt, doneAt: f.legalPacketAt },
    { n: 3, key: third.key, title: third.title, action: third.action, reward: third.reward, to: third.to, done: !!third.doneAt, doneAt: third.doneAt },
  ];
  const current = (visits.find((v) => !v.done)?.n ?? null) as Activation['current'];
  const nextCoupon =
    current === 2 ? 'Win #1 complete. Come back for 2 minutes to unlock your $997 tax-free expense & legal packet.' : current === 3 ? `Win #2 complete. One quick step left: ${visits[2].title.toLowerCase()}.` : null;
  return { visits, current, firstValueAt: f.firstReportAt, fully: current === null, nextCoupon };
}

export interface FirmActivationFacts {
  firstReportAt: string | null;
  firstProposalAt: string | null;
  brandAt: string | null;
  importAt: string | null;
  hasAgent: boolean;
}

export function firmActivation(f: FirmActivationFacts): Activation {
  const visits: Visit[] = [
    { n: 1, key: 'report', title: 'Run your first client report', action: 'Open the sample client (or add a real one) and generate a white-label Audit Shield.', reward: 'A branded comp study in about 8 minutes.', to: '/firm/clients', done: !!f.firstReportAt, doneAt: f.firstReportAt },
    f.hasAgent
      ? { n: 2, key: 'proposal', title: 'Write your first proposal', action: 'Run the Offer & Bonus Agent on that client.', reward: 'A three-option advisory proposal and call script, ready to send.', to: '/firm/agent', done: !!f.firstProposalAt, doneAt: f.firstProposalAt }
      : { n: 2, key: 'brand', title: 'Brand your reports', action: 'Upload your logo and colours in the Brand Studio.', reward: 'Every report and portal page in your firm\'s brand.', to: '/firm/brand', done: !!f.brandAt, doneAt: f.brandAt },
    { n: 3, key: 'import', title: 'Bring your book in', action: 'Import your S-Corp client list from a CSV.', reward: 'Your whole book ranked by advisory opportunity.', to: '/firm/clients', done: !!f.importAt, doneAt: f.importAt },
  ];
  const current = (visits.find((v) => !v.done)?.n ?? null) as Activation['current'];
  return { visits, current, firstValueAt: f.hasAgent ? (f.firstReportAt && f.firstProposalAt ? [f.firstReportAt, f.firstProposalAt].sort()[1] : null) : f.firstReportAt, fully: current === null, nextCoupon: null };
}
