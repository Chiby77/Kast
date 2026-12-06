import PDFDocument from 'pdfkit';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CONSTANTS_VERSION, TAX_YEAR, US_STATES, industryById, PAYROLL } from '../shared/constants.js';
import { fmt, type PaySplitResult, type QuarterlyPlan } from '../shared/engine.js';

export interface ReportBrand {
  name: string;
  color: string;
  color2?: string | null;
  logoDataUrl?: string | null;
  disclaimer?: string | null;
  preparedBy?: string | null;
}

export interface ReportInput {
  reportId: string;
  company: string;
  ownerName: string;
  state: string;
  industry: string;
  filingStatus: 'single' | 'mfj';
  result: PaySplitResult;
  quarterly: QuarterlyPlan;
  brand: ReportBrand;
  countersign?: { name: string; firm: string; license: string; date: string } | null;
  createdAt: string;
}

/** Embed Inter + Source Serif 4 (same as the app); fall back to built-in PDF fonts if missing. */
const FONT_FILES: Record<string, string> = {
  Sans: 'inter-latin-400-normal.woff',
  'Sans-Bold': 'inter-latin-600-normal.woff',
  Serif: 'source-serif-4-latin-400-normal.woff',
  'Serif-Bold': 'source-serif-4-latin-600-normal.woff',
};
const FALLBACK: Record<string, string> = { Sans: 'Helvetica', 'Sans-Bold': 'Helvetica-Bold', Serif: 'Times-Roman', 'Serif-Bold': 'Times-Bold' };
const fontBuffers: Record<string, Buffer | null> = {};
for (const [name, rel] of Object.entries(FONT_FILES)) {
  try {
    fontBuffers[name] = fs.readFileSync(path.resolve('server/assets/fonts', rel));
  } catch {
    fontBuffers[name] = null;
  }
}

const INK = '#122620';
const MUTED = '#5B6660';
const LINE = '#E5E0D5';
const GOLD = '#D99B26';
const EMERALD = '#2E6F56';
const CREAM = '#F8F6F0';

export function dataFingerprint(input: ReportInput) {
  const canonical = JSON.stringify({ id: input.reportId, c: input.company, s: input.state, r: input.result, q: input.quarterly, t: input.createdAt });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function renderReport(input: ReportInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margins: { top: 64, bottom: 64, left: 64, right: 64 }, info: { Title: `Audit Shield — ${input.company}`, Author: input.brand.name } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    for (const name of Object.keys(FONT_FILES)) {
      const buf = fontBuffers[name];
      try {
        if (buf) doc.registerFont(name, buf);
        else throw new Error('missing');
      } catch {
        doc.registerFont(name, FALLBACK[name]);
      }
    }

    const accent = /^#[0-9a-f]{6}$/i.test(input.brand.color) ? input.brand.color : INK;
    const accent2 = input.brand.color2 && /^#[0-9a-f]{6}$/i.test(input.brand.color2) ? input.brand.color2 : GOLD;
    const W = doc.page.width - 128;
    const r = input.result;
    const q = input.quarterly;
    const stateName = US_STATES.find(([c]) => c === input.state)?.[1] ?? input.state;
    const fp = dataFingerprint(input);
    let pageNo = 0;

    const footer = () => {
      pageNo += 1;
      const y = doc.page.height - 44;
      const keepY = doc.y;
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.fontSize(7.5).fillColor(MUTED).font('Sans');
      doc.text(`${input.brand.name} · Audit Shield ${input.reportId} · Fingerprint ${fp.slice(0, 16)}…`, 64, y, { width: W - 60, lineBreak: false });
      doc.text(`Page ${pageNo}`, 64, y, { width: W, align: 'right', lineBreak: false });
      doc.page.margins.bottom = bottom;
      doc.x = 64;
      doc.y = keepY;
    };
    doc.on('pageAdded', () => {
      doc.rect(0, 0, doc.page.width, 6).fill(accent);
      doc.fillColor(INK);
    });

    const h1 = (t: string) => doc.font('Serif-Bold').fontSize(22).fillColor(INK).text(t).moveDown(0.4);
    const h2 = (t: string) => {
      ensure(60);
      doc.moveDown(0.6).font('Serif-Bold').fontSize(14).fillColor(INK).text(t).moveDown(0.3);
      doc.moveTo(64, doc.y).lineTo(64 + W, doc.y).lineWidth(0.6).strokeColor(LINE).stroke().moveDown(0.5);
    };
    const p = (t: string, opts: PDFKit.Mixins.TextOptions = {}) => doc.font('Sans').fontSize(10).fillColor(INK).text(t, { lineGap: 2.5, ...opts }).moveDown(0.45);
    const small = (t: string) => doc.font('Sans').fontSize(8.5).fillColor(MUTED).text(t, { lineGap: 2 }).moveDown(0.4);
    const ensure = (h: number) => {
      if (doc.y + h > doc.page.height - 80) {
        footer();
        doc.addPage();
      }
    };
    const table = (cols: Array<{ label: string; w: number; align?: 'left' | 'right' }>, rows: string[][], boldLast = false) => {
      ensure(24 + rows.length * 20);
      let y = doc.y;
      doc.rect(64, y, W, 20).fill(CREAM);
      let x = 64;
      doc.font('Sans-Bold').fontSize(8.5).fillColor(MUTED);
      cols.forEach((c) => {
        doc.text(c.label.toUpperCase(), x + 6, y + 6, { width: c.w - 12, align: c.align ?? 'left', lineBreak: false });
        x += c.w;
      });
      y += 20;
      rows.forEach((row, i) => {
        x = 64;
        const bold = boldLast && i === rows.length - 1;
        doc.font(bold ? 'Sans-Bold' : 'Sans').fontSize(9.5).fillColor(INK);
        const rowH = Math.max(20, ...row.map((cell, j) => doc.heightOfString(cell, { width: cols[j].w - 12 }) + 11));
        if (y + rowH > doc.page.height - 80) {
          footer();
          doc.addPage();
          y = doc.y;
          doc.font(bold ? 'Sans-Bold' : 'Sans').fontSize(9.5).fillColor(INK);
        }
        row.forEach((cell, j) => {
          doc.text(cell, x + 6, y + 6, { width: cols[j].w - 12, align: cols[j].align ?? 'left' });
          x += cols[j].w;
        });
        y += rowH;
        doc.moveTo(64, y).lineTo(64 + W, y).lineWidth(0.4).strokeColor(LINE).stroke();
      });
      doc.y = y + 8;
      doc.x = 64;
    };

    /* ---------------- Cover ---------------- */
    doc.rect(0, 0, doc.page.width, doc.page.height).fill(CREAM);
    doc.rect(0, 0, doc.page.width, 6).fill(accent);
    if (input.brand.logoDataUrl?.startsWith('data:image/')) {
      try {
        const b64 = input.brand.logoDataUrl.split(',')[1];
        doc.image(Buffer.from(b64, 'base64'), 64, 64, { fit: [160, 48] });
      } catch {
        /* ignore bad logo */
      }
    } else {
      doc.font('Serif-Bold').fontSize(20).fillColor(accent).text(input.brand.name.toUpperCase(), 64, 72, { characterSpacing: 3 });
    }
    doc.font('Sans').fontSize(9).fillColor(MUTED).text('REASONABLE COMPENSATION STUDY', 64, 210, { characterSpacing: 2 });
    doc.font('Serif-Bold').fontSize(34).fillColor(INK).text(`Audit Shield`, 64, 228);
    doc.font('Serif').fontSize(18).fillColor(INK).text(`${input.company} · Tax year ${TAX_YEAR}`, 64, doc.y + 4);
    doc.moveDown(2);
    const kv: Array<[string, string]> = [
      ['Shareholder-employee', input.ownerName || '—'],
      ['State', stateName],
      ['Industry', industryById(input.industry).label],
      ['Prepared', new Date(input.createdAt).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC'],
      ['Report ID', input.reportId],
      ['Prepared by', input.brand.preparedBy || input.brand.name],
    ];
    kv.forEach(([k, v]) => {
      doc.font('Sans').fontSize(9).fillColor(MUTED).text(k.toUpperCase(), 64, doc.y, { characterSpacing: 1 });
      doc.font('Sans').fontSize(11.5).fillColor(INK).text(v).moveDown(0.6);
    });
    const boxY = 560;
    doc.roundedRect(64, boxY, W, 110, 10).fill('#FFFFFF').strokeColor(LINE).lineWidth(0.8).roundedRect(64, boxY, W, 110, 10).stroke();
    doc.rect(64, boxY + 18, 3, 74).fill(accent2);
    doc.font('Sans').fontSize(9).fillColor(MUTED).text('RECOMMENDED W-2 SALARY', 84, boxY + 20, { characterSpacing: 1 });
    doc.font('Sans-Bold').fontSize(28).fillColor(INK).text(fmt(r.recommendedSalary), 84, boxY + 38);
    doc.font('Sans').fontSize(9.5).fillColor(MUTED).text(`Defensible range ${fmt(r.range.low)} – ${fmt(r.range.high)}`, 84, boxY + 76);
    doc.font('Sans').fontSize(9).fillColor(MUTED).text('STATUS', 84 + W / 2, boxY + 20, { characterSpacing: 1 });
    doc.font('Sans-Bold').fontSize(14).fillColor(r.status === 'aligned' ? EMERALD : accent2).text(r.statusLabel, 84 + W / 2, boxY + 38, { width: W / 2 - 40 });
    doc.font('Sans').fontSize(9.5).fillColor(MUTED).text(`Shield score ${r.score}/100`, 84 + W / 2, boxY + 76);
    small(' ');
    doc.font('Sans').fontSize(8).fillColor(MUTED).text('This study documents a reasonable compensation position using published wage data. It is a planning document, not a tax return or legal opinion. Keep it with your corporate records.', 64, 700, { width: W });
    footer();

    /* ---------------- Summary ---------------- */
    doc.addPage();
    h1('1. Summary');
    p(`${input.company} is taxed as an S corporation. Shareholder-employees who perform services must receive reasonable W-2 compensation before taking distributions (IRS Fact Sheet 2008-25; Rev. Rul. 74-44). This study sets that number from the work the owner actually does, priced at market wages for ${stateName}.`);
    table(
      [
        { label: 'Item', w: W * 0.6 },
        { label: 'Amount', w: W * 0.4, align: 'right' },
      ],
      [
        ['Business profit before owner salary', fmt(r.profit)],
        ['Market value of owner\'s roles (cost approach)', fmt(r.benchmarkSalary)],
        ['Most the business can afford to pay (incl. employer payroll tax)', fmt(r.affordableMax)],
        ['Recommended W-2 salary', fmt(r.recommendedSalary)],
        ['Salary paid or planned', fmt(r.salaryUsed)],
        ['Estimated distributions after salary and employer tax', fmt(r.distributions)],
        ['Estimated federal tax kept vs. a sole proprietorship', fmt(r.annualSavings)],
      ]
    );
    if (r.notes.length) {
      h2('Points to note');
      r.notes.forEach((n) => p('•  ' + n, { indent: 4 }));
    }

    /* ---------------- Roles ---------------- */
    h2('2. How the owner\'s time is valued');
    p(`Annual hours in the business: ${r.hours.toLocaleString()} (capped at 2,600 for benchmarking). Each role is priced at the national median hourly wage for its Standard Occupational Classification, adjusted by the ${stateName} wage index (${r.stateIndex.toFixed(2)}).`);
    table(
      [
        { label: 'Work', w: W * 0.24 },
        { label: 'Benchmark role', w: W * 0.26 },
        { label: 'SOC', w: W * 0.12 },
        { label: 'Share', w: W * 0.09, align: 'right' },
        { label: 'Hourly', w: W * 0.13, align: 'right' },
        { label: 'Annual', w: W * 0.16, align: 'right' },
      ],
      [
        ...r.lines.map((l) => [l.label, l.roleTitle, l.soc, `${l.share}%`, `$${l.hourly.toFixed(2)}`, fmt(l.annual)]),
        ['Total', '', '', '100%', '', fmt(r.benchmarkSalary)],
      ],
      true
    );

    /* ---------------- Method ---------------- */
    h2('3. Method and factors considered');
    p('The cost ("many hats") approach replaces the owner with the people the business would otherwise hire for each role and sums what they would cost for the owner\'s hours. Courts and the IRS weigh these factors, each addressed below:');
    [
      ['Duties and responsibilities', 'Captured by the role mix and time shares above.'],
      ['Time devoted to the business', `${r.hours.toLocaleString()} hours a year.`],
      ['Comparable pay for similar services', 'BLS Occupational Employment and Wage Statistics medians by SOC code, adjusted for state.'],
      ['Ability of the business to pay', `Profit of ${fmt(r.profit)} supports up to ${fmt(r.affordableMax)} in salary after employer payroll tax.`],
      ['Training and experience', 'Not adjusted. Your CPA may move salary within the range for exceptional credentials.'],
      ['Compensation agreements and formula', 'Record the approved salary in board minutes (Accountable Plan & Corporate Minutes kit).'],
    ].forEach(([k, v]) => {
      ensure(30);
      doc.font('Sans-Bold').fontSize(9.5).fillColor(INK).text(k);
      p(v);
    });
    small(`Data versions: tax constants ${CONSTANTS_VERSION} (2026 Social Security wage base ${fmt(PAYROLL.socialSecurityWageBase)}; Rev. Proc. 2025-32 brackets); BLS OEWS May 2024 national medians.`);

    /* ---------------- Tax comparison ---------------- */
    h2('4. What the split is worth');
    p('Federal income tax plus payroll or self-employment tax, under each structure. Excludes state tax and the cost of running payroll and filing Form 1120-S.');
    const cols = [
      { label: '', w: W * 0.34 },
      { label: 'Sole prop', w: W * 0.22, align: 'right' as const },
      { label: 'S-Corp plan', w: W * 0.22, align: 'right' as const },
      { label: 'S-Corp today', w: W * 0.22, align: 'right' as const },
    ];
    const cur = r.sCorpCurrent ?? r.sCorpRecommended;
    table(
      cols,
      [
        ['Payroll / SE tax', fmt(r.soleProp.payrollTax), fmt(r.sCorpRecommended.payrollTax), fmt(cur.payrollTax)],
        ['QBI deduction', fmt(r.soleProp.qbiDeduction), fmt(r.sCorpRecommended.qbiDeduction), fmt(cur.qbiDeduction)],
        ['Federal income tax', fmt(r.soleProp.incomeTax), fmt(r.sCorpRecommended.incomeTax), fmt(cur.incomeTax)],
        ['Total federal tax', fmt(r.soleProp.total), fmt(r.sCorpRecommended.total), fmt(cur.total)],
      ],
      true
    );

    /* ---------------- Quarterly ---------------- */
    h2('5. Paycheck and tax pacing for the rest of the year');
    p(`Run ${fmt(q.salaryPerQuarter)} of W-2 salary per quarter (about ${fmt(q.salaryPerMonth)} a month) across the remaining ${q.quartersLeft} quarter${q.quartersLeft === 1 ? '' : 's'} to reach the recommended salary.`);
    table(
      [
        { label: 'Estimated tax due', w: W * 0.5 },
        { label: 'Set aside (federal)', w: W * 0.5, align: 'right' },
      ],
      q.schedule.map((s) => [new Date(s.due + 'T12:00:00').toLocaleDateString('en-US', { dateStyle: 'long' }) + (s.past ? ' (passed)' : ''), s.past ? '—' : fmt(s.amount)])
    );

    /* ---------------- Documentation ---------------- */
    h2('6. Keep these with this report');
    ['Board minutes approving the salary for the year', 'Payroll registers showing W-2 wages actually paid', 'A simple log or calendar showing how your time is spent', 'Job description for each role you perform', 'Next year\'s study, or an updated one if profit moves more than 15%'].forEach((t) => {
      ensure(20);
      const by = doc.y + 1;
      doc.rect(64, by, 8, 8).lineWidth(0.7).strokeColor(INK).stroke();
      doc.font('Sans').fontSize(10).fillColor(INK).text(t, 80, doc.y, { width: W - 16 }).moveDown(0.45);
      doc.x = 64;
    });

    /* ---------------- Sign-off ---------------- */
    h2('7. Review and sign-off');
    if (input.countersign) {
      p(`Reviewed and countersigned by ${input.countersign.name}, ${input.countersign.firm} (license ${input.countersign.license}) on ${new Date(input.countersign.date).toLocaleDateString('en-US', { dateStyle: 'long' })}.`);
    } else {
      p('This report has not been reviewed by a CPA. Own Your Time members can have their matched CPA review and countersign it.');
    }
    ensure(90);
    doc.moveDown(1);
    const sy = doc.y;
    doc.moveTo(64, sy + 30).lineTo(64 + W / 2 - 20, sy + 30).strokeColor(INK).lineWidth(0.6).stroke();
    doc.moveTo(64 + W / 2 + 20, sy + 30).lineTo(64 + W, sy + 30).stroke();
    doc.font('Sans').fontSize(8.5).fillColor(MUTED).text('Shareholder-employee', 64, sy + 36).text('Reviewing CPA (optional)', 64 + W / 2 + 20, sy + 36);
    doc.y = sy + 64;
    doc.x = 64;
    small(`Report data fingerprint (SHA-256): ${fp}`);
    small(input.brand.disclaimer || 'Prepared with KAST software from information supplied by the business owner. Figures are estimates for planning, not a tax return, audit opinion, or legal advice. KAST does not guarantee any IRS outcome. Review with a licensed tax professional before filing.');
    footer();
    doc.end();
  });
}
