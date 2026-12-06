/**
 * CSV importers shared by the browser (preview) and server (validation).
 * Handles QuickBooks / Xero transaction exports, bank exports and Gusto payroll registers.
 */

export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const money = (v: string | undefined) => {
  if (!v) return 0;
  const neg = /^\(.*\)$/.test(v.trim()) || v.trim().startsWith('-');
  const n = Number(v.replace(/[^0-9.]/g, '')) || 0;
  return neg ? -n : n;
};

function rows(text: string) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('That file looks empty.');
  // Some exports have title rows above the header — find the first row that looks like a header.
  let h = 0;
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const cells = splitCsvLine(lines[i]).map((c) => c.toLowerCase());
    if (cells.some((c) => /date|amount|gross|company|name/.test(c)) && cells.length >= 2) {
      h = i;
      break;
    }
  }
  return { head: splitCsvLine(lines[h]).map((c) => c.toLowerCase()), body: lines.slice(h + 1).map(splitCsvLine) };
}

export interface LedgerSummary {
  ytdSalary: number;
  ytdDistributions: number;
  quarters: Array<{ label: string; revenue: number }>;
  detected: string;
  rowsUsed: number;
}

export function parseLedgerCsv(text: string, year = new Date().getFullYear()): LedgerSummary {
  const { head, body } = rows(text);
  const col = (re: RegExp) => head.findIndex((c) => re.test(c));
  const di = col(/date/);

  // Gusto / ADP payroll register: one row per paycheck, a gross pay column.
  const gross = col(/^gross( pay| earnings| wages)?$|gross pay|gross earnings/);
  if (gross >= 0) {
    let ytdSalary = 0;
    let used = 0;
    for (const c of body) {
      const d = di >= 0 ? new Date(c[di]) : null;
      if (d && !Number.isNaN(d.getTime()) && d.getFullYear() !== year) continue;
      ytdSalary += Math.abs(money(c[gross]));
      used++;
    }
    return { ytdSalary: Math.round(ytdSalary), ytdDistributions: 0, quarters: [], detected: 'Payroll register (Gusto / ADP)', rowsUsed: used };
  }

  const ai = col(/^amount$|amount|^total$|debit|credit/);
  const ci = col(/category|account|split|type|memo|description|name|payee/);
  if (ai < 0 || ci < 0) throw new Error('We need an amount column and a category, account or description column.');
  const credit = col(/credit/);
  const debit = col(/debit/);
  let ytdSalary = 0;
  let ytdDistributions = 0;
  let used = 0;
  const q: Record<number, number> = {};
  for (const c of body) {
    const amt = debit >= 0 && credit >= 0 ? Math.abs(money(c[credit])) || Math.abs(money(c[debit])) : Math.abs(money(c[ai]));
    const cat = head
      .map((h, i) => (/category|account|split|type|memo|description|name|payee/.test(h) ? c[i] : ''))
      .join(' ')
      .toLowerCase();
    const d = di >= 0 ? new Date(c[di]) : null;
    if (d && !Number.isNaN(d.getTime()) && d.getFullYear() !== year) continue;
    if (/(officer|wage|salary|payroll|w-?2)/.test(cat)) ytdSalary += amt;
    else if (/(distribution|draw|owner pay|shareholder)/.test(cat)) ytdDistributions += amt;
    else if (/(income|revenue|sales|deposit)/.test(cat) && d && !Number.isNaN(d.getTime())) {
      const qq = Math.floor(d.getMonth() / 3) + 1;
      q[qq] = (q[qq] ?? 0) + amt;
    } else continue;
    used++;
  }
  const quarters = Object.keys(q)
    .sort()
    .map((k) => ({ label: `Q${k}`, revenue: Math.round(q[Number(k)]) }));
  return { ytdSalary: Math.round(ytdSalary), ytdDistributions: Math.round(ytdDistributions), quarters, detected: 'Transactions (QuickBooks / Xero / bank)', rowsUsed: used };
}

export interface RosterRow {
  company: string;
  ownerName: string;
  email: string;
  state: string;
  industry: string;
  revenue: number;
  expenses: number;
  currentSalary: number | null;
  weeklyHours: number;
}

export const ROSTER_TEMPLATE = 'company,owner_name,email,state,industry,revenue,expenses,current_salary,weekly_hours\nBrightwater Studio LLC,Sam Rivera,sam@example.com,TX,creator,340000,95000,48000,45\n';

const INDUSTRY_WORDS: Array<[RegExp, string]> = [
  [/creat|media|youtube|influenc/, 'creator'],
  [/consult|agency/, 'consulting'],
  [/tech|saas|software|dev/, 'tech'],
  [/design|studio|creative/, 'design'],
  [/medic|dental|health|clinic/, 'medical'],
  [/law|legal/, 'legal'],
  [/account|bookkeep|financ/, 'accounting'],
  [/trade|construct|plumb|electric|contract/, 'trades'],
  [/commerce|retail|shop|store/, 'ecommerce'],
  [/real ?estate|realtor|property/, 'realestate'],
];

export function parseRosterCsv(text: string): { rows: RosterRow[]; errors: string[] } {
  const { head, body } = rows(text);
  const col = (re: RegExp) => head.findIndex((c) => re.test(c));
  const idx = {
    company: col(/company|business|client|entity/),
    owner: col(/owner|contact|first|name/),
    email: col(/e-?mail/),
    state: col(/^state|state$/),
    industry: col(/industry|niche|type/),
    revenue: col(/revenue|sales|gross receipts/),
    expenses: col(/expense|cost/),
    salary: col(/salary|w-?2|officer/),
    hours: col(/hour/),
  };
  if (idx.company < 0) throw new Error('We need at least a company column. Download the template to see the layout.');
  const errors: string[] = [];
  const out: RosterRow[] = [];
  body.forEach((c, i) => {
    const company = c[idx.company]?.trim();
    if (!company) return;
    const state = (c[idx.state] ?? 'TX').trim().toUpperCase().slice(0, 2) || 'TX';
    const ind = (c[idx.industry] ?? '').toLowerCase();
    const industry = INDUSTRY_WORDS.find(([re]) => re.test(ind))?.[1] ?? (ind && /^[a-z]+$/.test(ind) ? ind : 'consulting');
    const revenue = Math.abs(money(c[idx.revenue]));
    const expenses = Math.abs(money(c[idx.expenses]));
    if (!revenue) errors.push(`Row ${i + 2} (${company}): no revenue — added with $0, edit it later.`);
    out.push({
      company: company.slice(0, 120),
      ownerName: (idx.owner >= 0 && idx.owner !== idx.company ? c[idx.owner] : '')?.slice(0, 80) ?? '',
      email: (c[idx.email] ?? '').slice(0, 160),
      state,
      industry,
      revenue,
      expenses,
      currentSalary: idx.salary >= 0 && c[idx.salary] ? Math.abs(money(c[idx.salary])) : null,
      weeklyHours: idx.hours >= 0 ? Math.min(80, Math.max(1, Math.abs(money(c[idx.hours])) || 40)) : 40,
    });
  });
  return { rows: out.slice(0, 1000), errors };
}
