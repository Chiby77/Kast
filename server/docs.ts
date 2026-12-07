/**
 * Bonus document generators: ready-to-sign PDFs built from the owner's own
 * numbers. Templates, not legal advice — every document says so.
 */
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { US_STATES, TAX_YEAR } from '../shared/constants.js';
import { fmt } from '../shared/engine.js';
import { KID_ROLES, PAYROLL_STEPS } from '../shared/playbooks.js';
export { KID_ROLES, PAYROLL_STEPS };

const INK = '#122620';
const MUTED = '#5B6660';
const LINE = '#E5E0D5';
const GOLD = '#D99B26';
const CREAM = '#F8F6F0';

const FONT_FILES: Record<string, string> = {
  Sans: 'inter-latin-400-normal.woff',
  'Sans-Bold': 'inter-latin-600-normal.woff',
  Serif: 'source-serif-4-latin-400-normal.woff',
  'Serif-Bold': 'source-serif-4-latin-600-normal.woff',
};
const FALLBACK: Record<string, string> = { Sans: 'Helvetica', 'Sans-Bold': 'Helvetica-Bold', Serif: 'Times-Roman', 'Serif-Bold': 'Times-Bold' };
const fontCache: Record<string, Buffer | null> = {};
function fontBuf(name: string) {
  if (!(name in fontCache)) {
    try {
      fontCache[name] = fs.readFileSync(path.resolve('server/assets/fonts', FONT_FILES[name]));
    } catch {
      fontCache[name] = null;
    }
  }
  return fontCache[name];
}

export type Block =
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'small'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'table'; cols: Array<{ label: string; w: number; align?: 'left' | 'right' }>; rows: string[][] }
  | { kind: 'sign'; lines: string[] }
  | { kind: 'pagebreak' };

export function renderDoc(meta: { title: string; subtitle: string; footer: string }, blocks: Block[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margins: { top: 64, bottom: 64, left: 64, right: 64 }, info: { Title: meta.title, Author: 'KAST' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    for (const name of Object.keys(FONT_FILES)) {
      const b = fontBuf(name);
      try {
        if (b) doc.registerFont(name, b);
        else throw new Error('missing');
      } catch {
        doc.registerFont(name, FALLBACK[name]);
      }
    }
    const W = doc.page.width - 128;
    let pageNo = 0;
    const footer = () => {
      pageNo += 1;
      const keepY = doc.y;
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font('Sans').fontSize(7.5).fillColor(MUTED);
      doc.text(meta.footer, 64, doc.page.height - 44, { width: W - 60, lineBreak: false });
      doc.text(`Page ${pageNo}`, 64, doc.page.height - 44, { width: W, align: 'right', lineBreak: false });
      doc.page.margins.bottom = bottom;
      doc.x = 64;
      doc.y = keepY;
    };
    const bar = () => doc.rect(0, 0, doc.page.width, 6).fill(INK).rect(0, 6, doc.page.width, 2).fill(GOLD).fillColor(INK);
    const ensure = (h: number) => {
      if (doc.y + h > doc.page.height - 84) {
        footer();
        doc.addPage();
      }
    };
    doc.on('pageAdded', bar);
    bar();
    doc.font('Sans-Bold').fontSize(9).fillColor(GOLD).text(meta.subtitle.toUpperCase(), { characterSpacing: 1.2 }).moveDown(0.3);
    doc.font('Serif-Bold').fontSize(22).fillColor(INK).text(meta.title).moveDown(0.6);

    for (const b of blocks) {
      switch (b.kind) {
        case 'pagebreak':
          footer();
          doc.addPage();
          break;
        case 'h1':
          ensure(70);
          doc.moveDown(0.4).font('Serif-Bold').fontSize(17).fillColor(INK).text(b.text).moveDown(0.4);
          break;
        case 'h2':
          ensure(50);
          doc.moveDown(0.5).font('Serif-Bold').fontSize(12.5).fillColor(INK).text(b.text).moveDown(0.25);
          doc.moveTo(64, doc.y).lineTo(64 + W, doc.y).lineWidth(0.6).strokeColor(LINE).stroke().moveDown(0.45);
          break;
        case 'p':
          ensure(30);
          doc.font('Sans').fontSize(10).fillColor(INK).text(b.text, { lineGap: 2.5, align: 'left' }).moveDown(0.5);
          break;
        case 'small':
          ensure(24);
          doc.font('Sans').fontSize(8.5).fillColor(MUTED).text(b.text, { lineGap: 2 }).moveDown(0.45);
          break;
        case 'bullets':
          for (const it of b.items) {
            ensure(22);
            const y = doc.y;
            doc.font('Sans-Bold').fontSize(10).fillColor(GOLD).text('•', 64, y, { width: 12 });
            doc.font('Sans').fontSize(10).fillColor(INK).text(it, 78, y, { width: W - 14, lineGap: 2.5 }).moveDown(0.25);
          }
          doc.x = 64;
          doc.moveDown(0.3);
          break;
        case 'table': {
          ensure(24 + Math.min(b.rows.length, 6) * 20);
          let y = doc.y;
          doc.rect(64, y, W, 20).fill(CREAM);
          let x = 64;
          doc.font('Sans-Bold').fontSize(8).fillColor(MUTED);
          b.cols.forEach((c) => {
            doc.text(c.label.toUpperCase(), x + 6, y + 6, { width: c.w - 12, align: c.align ?? 'left', lineBreak: false });
            x += c.w;
          });
          y += 20;
          for (const row of b.rows) {
            doc.font('Sans').fontSize(9.5).fillColor(INK);
            const rowH = Math.max(20, ...row.map((cell, j) => doc.heightOfString(cell || ' ', { width: b.cols[j].w - 12 }) + 11));
            if (y + rowH > doc.page.height - 84) {
              footer();
              doc.addPage();
              y = doc.y;
              doc.font('Sans').fontSize(9.5).fillColor(INK);
            }
            x = 64;
            row.forEach((cell, j) => {
              doc.text(cell, x + 6, y + 6, { width: b.cols[j].w - 12, align: b.cols[j].align ?? 'left' });
              x += b.cols[j].w;
            });
            doc.moveTo(64, y + rowH).lineTo(64 + W, y + rowH).lineWidth(0.5).strokeColor(LINE).stroke();
            y += rowH;
          }
          doc.x = 64;
          doc.y = y + 10;
          break;
        }
        case 'sign':
          ensure(40 + b.lines.length * 44);
          doc.moveDown(0.6);
          for (const l of b.lines) {
            const y = doc.y + 24;
            doc.moveTo(64, y).lineTo(64 + 240, y).lineWidth(0.7).strokeColor(INK).stroke();
            doc.moveTo(64 + 290, y).lineTo(64 + W, y).stroke();
            doc.font('Sans').fontSize(8.5).fillColor(MUTED).text(l, 64, y + 4, { width: 240 });
            doc.text('Date', 64 + 290, y + 4, { width: W - 290 });
            doc.x = 64;
            doc.y = y + 20;
          }
          doc.moveDown(0.4);
          break;
      }
    }
    footer();
    doc.end();
  });
}

const stateName = (c: string) => US_STATES.find(([code]) => code === c)?.[1] ?? c;
const LEGAL =
  'This document is a template generated by KAST from the information you entered. It is not legal or tax advice and does not create an attorney–client or CPA–client relationship. Review it with your attorney or CPA, adapt it to your state\'s requirements and your company\'s bylaws, and keep the signed copy with your corporate records.';

/* ------------------------------------------------------------------ */
/* $997 Corporate Minutes & Accountable Plan packet                    */
/* ------------------------------------------------------------------ */

export interface LegalPacketInput {
  company: string;
  state: string;
  owner: string;
  title: string;
  salary: number;
  year: number;
  meetingDate: string;
  homeOffice?: { officeSqft: number; homeSqft: number; monthlyCosts: number } | null;
  phone?: { monthly: number; businessPct: number } | null;
  internet?: { monthly: number; businessPct: number } | null;
  mileage?: { milesPerMonth: number; ratePerMile: number } | null;
}

export function legalPacketNumbers(i: LegalPacketInput) {
  const rows: Array<{ item: string; basis: string; monthly: number }> = [];
  if (i.homeOffice && i.homeOffice.homeSqft > 0) {
    const pct = Math.min(1, i.homeOffice.officeSqft / i.homeOffice.homeSqft);
    rows.push({ item: 'Home office', basis: `${i.homeOffice.officeSqft} of ${i.homeOffice.homeSqft} sq ft (${Math.round(pct * 1000) / 10}%) of ${fmt(i.homeOffice.monthlyCosts)}/mo rent or mortgage interest, utilities, insurance`, monthly: Math.round(i.homeOffice.monthlyCosts * pct) });
  }
  if (i.phone && i.phone.monthly > 0) rows.push({ item: 'Mobile phone', basis: `${i.phone.businessPct}% business use of ${fmt(i.phone.monthly)}/mo`, monthly: Math.round(i.phone.monthly * (i.phone.businessPct / 100)) });
  if (i.internet && i.internet.monthly > 0) rows.push({ item: 'Home internet', basis: `${i.internet.businessPct}% business use of ${fmt(i.internet.monthly)}/mo`, monthly: Math.round(i.internet.monthly * (i.internet.businessPct / 100)) });
  if (i.mileage && i.mileage.milesPerMonth > 0) rows.push({ item: 'Business mileage', basis: `${i.mileage.milesPerMonth} business miles/mo × $${i.mileage.ratePerMile.toFixed(3)} (IRS standard rate you entered)`, monthly: Math.round(i.mileage.milesPerMonth * i.mileage.ratePerMile) });
  const monthly = rows.reduce((s, r) => s + r.monthly, 0);
  return { rows, monthly, annual: monthly * 12 };
}

export function legalPacketPdf(i: LegalPacketInput) {
  const n = legalPacketNumbers(i);
  const st = stateName(i.state);
  const blocks: Block[] = [
    { kind: 'p', text: `Prepared for ${i.company}, an S corporation organized in ${st}, for tax year ${i.year}. Part 1 records the annual decisions that keep the company legally separate from you (corporate veil protection). Part 2 adopts an IRS-compliant Accountable Plan so the company can reimburse business costs you pay personally without them counting as wages.` },
    { kind: 'table', cols: [{ label: 'What this packet does', w: 300 }, { label: 'Known value', w: 184, align: 'right' }], rows: [['Corporate veil protection: annual minutes & resolutions', '$500'], ['Tax-free reimbursement compliance: Accountable Plan', '$497']] },
    { kind: 'small', text: LEGAL },

    { kind: 'h1', text: 'Part 1 — Minutes of the Annual Meeting of Shareholders and Directors' },
    { kind: 'p', text: `Company: ${i.company}\nState of organization: ${st}\nDate of meeting: ${i.meetingDate}\nPlace: principal office of the company (in person or by video)\nPresent: ${i.owner}, sole shareholder and director, acting as ${i.title}` },
    { kind: 'p', text: 'The meeting was called to order. The shareholder and director waived formal notice of the meeting and confirmed that a quorum was present.' },
    { kind: 'h2', text: '1. Election of directors and officers' },
    { kind: 'p', text: `RESOLVED, that ${i.owner} is elected to serve as director, and as ${i.title}, Secretary and Treasurer, until the next annual meeting or until a successor is elected.` },
    { kind: 'h2', text: '2. Officer compensation (reasonable compensation)' },
    { kind: 'p', text: `RESOLVED, that the company will pay ${i.owner} a W-2 salary of ${fmt(i.salary)} for ${i.year}, paid through payroll with income tax, Social Security and Medicare withheld. The board finds this amount reasonable for the services performed, based on the role-by-role wage benchmark recorded in the company's KAST Audit Shield report, and will review it at least quarterly.` },
    { kind: 'h2', text: '3. Distributions' },
    { kind: 'p', text: 'RESOLVED, that distributions to the shareholder may be paid from available profits after officer salary, payroll taxes and operating needs are covered, in proportion to share ownership, and that each distribution will be recorded in the company\'s books.' },
    { kind: 'h2', text: '4. Separateness of the company' },
    { kind: 'bullets', items: ['The company keeps its own bank account; personal expenses are not paid from it except under the Accountable Plan below.', 'Contracts and invoices are signed in the company\'s name by an officer.', 'The company maintains its S-election (IRS Form 2553), files Form 1120-S each year, and keeps its state registration in good standing.', 'Loans between the company and the shareholder, if any, are documented in writing.'] },
    { kind: 'h2', text: '5. Ratification' },
    { kind: 'p', text: `RESOLVED, that all lawful acts taken by the officers on behalf of the company during ${i.year - 1} and to date in ${i.year} are ratified and approved.` },
    { kind: 'p', text: 'There being no further business, the meeting was adjourned.' },
    { kind: 'sign', lines: [`${i.owner}, Director and Shareholder`, `${i.owner}, Secretary`] },

    { kind: 'pagebreak' },
    { kind: 'h1', text: 'Part 2 — Accountable Plan (Treas. Reg. §1.62-2)' },
    { kind: 'p', text: `RESOLVED, that ${i.company} adopts the following Accountable Plan effective ${i.meetingDate}. Reimbursements paid under this plan are not wages, are not reported on Form W-2, and are deductible by the company.` },
    { kind: 'h2', text: 'Rules every reimbursement must follow' },
    { kind: 'bullets', items: ['Business connection: the expense was paid or incurred while performing services for the company.', 'Substantiation: the employee submits receipts or a log showing amount, date, place and business purpose within 60 days of paying the expense.', 'Return of excess: any advance or reimbursement above the substantiated amount is returned within 120 days.', 'Reimbursements are paid from the company account, separately from payroll, and recorded as company expenses.'] },
    { kind: 'h2', text: 'Covered expenses and your estimated reimbursements' },
    n.rows.length
      ? { kind: 'table', cols: [{ label: 'Expense', w: 110 }, { label: 'How it\'s calculated', w: 290 }, { label: 'Per month', w: 84, align: 'right' }], rows: [...n.rows.map((r) => [r.item, r.basis, fmt(r.monthly)]), ['Total', `About ${fmt(n.annual)} a year reimbursed tax-free`, fmt(n.monthly)]] }
      : { kind: 'p', text: 'No recurring expenses were selected. You can still reimburse individual business expenses that meet the rules above.' },
    { kind: 'small', text: 'Home office: the space must be used regularly and exclusively for business. Phone and internet: reimburse only the business-use percentage. Mileage: use the IRS standard mileage rate in effect for the year and keep a log of date, destination, purpose and miles.' },
    { kind: 'h2', text: 'Monthly expense report' },
    { kind: 'table', cols: [{ label: 'Date', w: 70 }, { label: 'Expense', w: 110 }, { label: 'Business purpose', w: 200 }, { label: 'Amount', w: 104, align: 'right' }], rows: Array.from({ length: 8 }, () => ['', '', '', '']) },
    { kind: 'sign', lines: [`${i.owner}, Employee (submitted)`, `${i.owner}, ${i.title} (approved)`] },
    { kind: 'small', text: LEGAL },
  ];
  return renderDoc({ title: 'Corporate Minutes & Accountable Plan', subtitle: `${i.company} · ${i.year}`, footer: `${i.company} · Corporate Minutes & Accountable Plan · Template generated by KAST — review with your attorney or CPA` }, blocks);
}

/* ------------------------------------------------------------------ */
/* Augusta Rule kit                                                    */
/* ------------------------------------------------------------------ */

export function augustaPdf(i: { company: string; owner: string; state: string; days: number; dailyRate: number; year: number; taxSaved: number; resolution: string }) {
  const total = i.days * i.dailyRate;
  return renderDoc({ title: '14-day Augusta Rule kit', subtitle: `${i.company} · ${i.year}`, footer: `${i.company} · Augusta Rule (IRC §280A(g)) · Template generated by KAST` }, [
    { kind: 'table', cols: [{ label: 'Your numbers', w: 300 }, { label: '', w: 184, align: 'right' }], rows: [['Meeting days (max 14)', String(i.days)], ['Fair daily rate (from local quotes)', fmt(i.dailyRate)], ['Rent paid to you, tax-free', fmt(total)], ['Estimated income tax saved', fmt(i.taxSaved)]] },
    { kind: 'small', text: 'Under IRC §280A(g), if you rent your home for 14 days or fewer in a year, you don\'t report the rent as income. The company deducts it as a business expense. The meetings must be real and the rate must match comparable local venues.' },
    { kind: 'h1', text: 'Board resolution' },
    ...i.resolution.split('\n\n').map((t) => ({ kind: 'p', text: t }) as Block),
    { kind: 'pagebreak' },
    { kind: 'h1', text: 'Meeting log' },
    { kind: 'p', text: 'Fill in one row per meeting. Keep the agenda and minutes for each date with this log.' },
    { kind: 'table', cols: [{ label: 'Date', w: 70 }, { label: 'Purpose / agenda', w: 190 }, { label: 'Attendees', w: 130 }, { label: 'Rent', w: 94, align: 'right' }], rows: Array.from({ length: Math.max(1, i.days) }, () => ['', '', '', fmt(i.dailyRate)]) },
    { kind: 'h2', text: 'Rental invoice' },
    { kind: 'p', text: `From: ${i.owner}\nTo: ${i.company}\nFor: use of residence for business meetings on the dates in the meeting log, ${i.year}\nRate: ${fmt(i.dailyRate)} per day × ${i.days} days = ${fmt(total)}\nPayment: by check or bank transfer from the company account.` },
    { kind: 'sign', lines: [`${i.owner}, Owner of residence`, `${i.owner}, for ${i.company}`] },
    { kind: 'small', text: LEGAL },
  ]);
}

/* ------------------------------------------------------------------ */
/* "Hire Your Kids" family payroll kit                                 */
/* ------------------------------------------------------------------ */

export interface ChildInput {
  name: string;
  age: number;
  role: string;
  hourlyRate: number;
  hoursPerWeek: number;
}


export function kidsKitPdf(i: { company: string; owner: string; state: string; year: number; children: ChildInput[]; standardDeduction: number }) {
  const blocks: Block[] = [
    { kind: 'p', text: `This kit documents real, paid work by your children for ${i.company}. Each child gets an employment agreement, a job description and a monthly timesheet. In an S corporation, children's wages are subject to Social Security and Medicare tax, and the company must run them through payroll and issue a W-2. The benefit is that up to ${fmt(i.standardDeduction)} of a child's wages a year is usually free of federal income tax, while the company deducts the wages at your rate.` },
    { kind: 'bullets', items: ['The work must be real, age-appropriate and actually done.', 'Pay a reasonable rate: what you would pay an unrelated person for the same task.', 'Keep timesheets and pay by bank transfer into an account in the child\'s name.', `Check ${stateName(i.state)}'s child labor rules and any work-permit requirement for minors.`] },
    { kind: 'small', text: LEGAL },
  ];
  for (const c of i.children) {
    const role = KID_ROLES[c.role] ?? { title: c.role || 'Assistant', duties: ['Tasks assigned by the owner and recorded on the timesheet'] };
    const annual = Math.round(c.hourlyRate * c.hoursPerWeek * 50);
    blocks.push(
      { kind: 'pagebreak' },
      { kind: 'h1', text: `Employment agreement — ${c.name}` },
      { kind: 'p', text: `This agreement is between ${i.company} ("the Company") and ${c.name}, age ${c.age} ("the Employee"), with the consent of the Employee's parent or guardian, ${i.owner}.` },
      { kind: 'bullets', items: [`Position: ${role.title}.`, `Pay: ${fmt(c.hourlyRate)} per hour, paid through the Company's payroll with all required withholding. Expected hours: about ${c.hoursPerWeek} per week (about ${fmt(annual)} a year).`, 'Hours are recorded on the monthly timesheet and approved by the owner before payroll runs.', 'Work is scheduled around school, and follows state child labor rules.', 'Either party may end this arrangement at any time with notice.'] },
      { kind: 'sign', lines: [`${c.name}, Employee`, `${i.owner}, Parent/guardian`, `${i.owner}, for ${i.company}`] },
      { kind: 'h2', text: `Job description — ${role.title}` },
      { kind: 'bullets', items: role.duties },
      { kind: 'h2', text: `Monthly timesheet — ${c.name}` },
      { kind: 'table', cols: [{ label: 'Date', w: 80 }, { label: 'Task', w: 230 }, { label: 'Hours', w: 70, align: 'right' }, { label: 'Approved', w: 104 }], rows: Array.from({ length: 10 }, () => ['', '', '', '']) }
    );
  }
  return renderDoc({ title: '"Hire Your Kids" family payroll kit', subtitle: `${i.company} · ${i.year}`, footer: `${i.company} · Family payroll kit · Template generated by KAST — review with your CPA` }, blocks);
}

/* ------------------------------------------------------------------ */
/* Payroll setup blueprint card                                        */
/* ------------------------------------------------------------------ */


export function payrollCardPdf(i: { company: string; owner: string; state: string; salary: number; frequency: string; periods: number; tool: string; year: number }) {
  const per = i.periods > 0 ? i.salary / i.periods : i.salary;
  return renderDoc({ title: 'Officer payroll setup card', subtitle: `${i.company} · ${i.tool || 'Payroll'} · ${i.year}`, footer: `${i.company} · Payroll setup card · Generated by KAST` }, [
    { kind: 'table', cols: [{ label: 'Set this in payroll', w: 300 }, { label: '', w: 184, align: 'right' }], rows: [['Annual officer salary', fmt(i.salary)], ['Pay frequency', i.frequency], ['Gross pay per paycheck', fmt(per)], ['Employee type', 'W-2 employee, officer, 2%+ shareholder'], ['State', stateName(i.state)]] },
    { kind: 'h2', text: '10-step setup checklist' },
    { kind: 'table', cols: [{ label: '#', w: 30 }, { label: 'Step', w: 404 }, { label: 'Done', w: 50 }], rows: PAYROLL_STEPS.map((s, n) => [String(n + 1), s, '☐']) },
    { kind: 'h2', text: 'Tax-code verification' },
    { kind: 'table', cols: [{ label: 'Tax', w: 200 }, { label: 'Should be', w: 284 }], rows: [['Federal income tax', 'Withheld from your pay (per your W-4)'], ['Social Security (6.2% + 6.2%)', 'Withheld and matched by the company'], ['Medicare (1.45% + 1.45%)', 'Withheld and matched by the company'], ['FUTA', 'Paid by the company'], ['State income tax', `Withheld if ${stateName(i.state)} has one`], ['State unemployment', 'Check: some states exempt corporate officers']] },
    { kind: 'small', text: 'Payroll rules vary by state and provider. If anything on your payroll preview doesn\'t match this card, stop and ask your CPA or book the 30-minute setup call in KAST before approving.' },
  ]);
}

/* ------------------------------------------------------------------ */
/* 30-minute setup call: 1-page prep sheet                             */
/* ------------------------------------------------------------------ */

export const PRECALL_QUESTIONS = [
  { id: 'payroll', label: 'Which payroll platform are you using right now?', options: ['Gusto', 'ADP Run', 'Rippling', 'QuickBooks Payroll', 'None yet — help me pick one'] },
  { id: 'frequency', label: 'How often do you want to pay yourself, and when should your next paycheck run?', options: ['Bi-weekly', 'Twice a month (15th & last day)', 'Monthly', 'Quarterly'] },
  { id: 'history', label: 'Have you already paid yourself W-2 salary or taken owner distributions this year?', options: ['No, starting fresh', 'Yes — I\'ll have my year-to-date payroll summary open'] },
  { id: 'election', label: 'Do you have your IRS Form 2553 S-Corp acceptance letter and EIN handy?', options: ['Yes, both ready', 'Have EIN, waiting on Form 2553', 'Need help verifying'] },
  { id: 'goal', label: 'What\'s the one thing you want to walk away from our 30 minutes knowing or having fixed?', options: [] },
] as const;

export function callPrepPdf(i: { name: string; email: string; phone: string | null; company: string; state: string; tier: string; answers: Record<string, string>; nextPayDate: string; salary: number; savings: number; distributions: number; ytdSalary: number | null }) {
  return renderDoc({ title: `Call prep — ${i.name}`, subtitle: `30-minute payroll & shield setup · ${i.company}`, footer: `KAST · Call prep · ${i.name}` }, [
    { kind: 'table', cols: [{ label: 'Client', w: 160 }, { label: '', w: 324 }], rows: [['Name', i.name], ['Email', i.email], ['Phone / WhatsApp', i.phone || '—'], ['Company · state', `${i.company} · ${stateName(i.state)}`], ['Plan', i.tier]] },
    { kind: 'h2', text: 'Their KAST numbers' },
    { kind: 'table', cols: [{ label: 'Figure', w: 300 }, { label: '', w: 184, align: 'right' }], rows: [['Recommended W-2 salary', fmt(i.salary)], ['Annual tax kept vs. sole proprietor', fmt(i.savings)], ['Planned distributions', fmt(i.distributions)], ['Salary paid so far this year', i.ytdSalary === null ? 'not entered' : fmt(i.ytdSalary)]] },
    { kind: 'h2', text: 'Their 5 answers' },
    { kind: 'table', cols: [{ label: 'Question', w: 250 }, { label: 'Answer', w: 234 }], rows: PRECALL_QUESTIONS.map((q) => [q.label, i.answers[q.id] || '—']).concat([['Next paycheck date', i.nextPayDate || '—']]) },
    { kind: 'small', text: 'Run the call from the officer payroll setup card. Do not give tax advice beyond KAST\'s documented numbers; refer anything else to their CPA.' },
  ]);
}

export const TAX_YEAR_NOW = TAX_YEAR;
