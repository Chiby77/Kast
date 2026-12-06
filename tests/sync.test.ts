import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLedgerCsv, parseRosterCsv, splitCsvLine, ROSTER_TEMPLATE } from '../shared/csv';
import { checkNumbers, containsBanned, parseJsonLoose, clusterFeedback, driftEmailCopy } from '../server/ai';

test('splitCsvLine handles quotes and commas inside quotes', () => {
  assert.deepEqual(splitCsvLine('a,"b, c",d'), ['a', 'b, c', 'd']);
  assert.deepEqual(splitCsvLine('"say ""hi""",2'), ['say "hi"', '2']);
});

test('ledger CSV: Gusto payroll register sums gross pay for the year only', () => {
  const csv = 'Check date,Employee,Gross pay,Net pay\n2026-01-15,Sam,"$4,000.00",3100\n2026-02-15,Sam,4000,3100\n2025-12-15,Sam,4000,3100\n';
  const r = parseLedgerCsv(csv, 2026);
  assert.equal(r.ytdSalary, 8000);
  assert.equal(r.rowsUsed, 2);
  assert.match(r.detected, /Payroll/);
});

test('ledger CSV: transactions split into salary, distributions and quarterly revenue', () => {
  const csv = [
    'Date,Description,Category,Amount',
    '2026-01-10,Client A,Sales,10000',
    '2026-04-02,Client B,Income,5000',
    '2026-01-31,Payroll run,Officer wages,-4000',
    '2026-02-01,Owner draw,Shareholder distribution,-2500',
    '2026-02-03,Office rent,Rent,-1200',
  ].join('\n');
  const r = parseLedgerCsv(csv, 2026);
  assert.equal(r.ytdSalary, 4000);
  assert.equal(r.ytdDistributions, 2500);
  assert.deepEqual(r.quarters, [
    { label: 'Q1', revenue: 10000 },
    { label: 'Q2', revenue: 5000 },
  ]);
});

test('ledger CSV without an amount column explains what is missing', () => {
  assert.throws(() => parseLedgerCsv('Date,Notes\n2026-01-01,hello', 2026), /amount column/);
});

test('roster CSV: template parses into one valid client', () => {
  const r = parseRosterCsv(ROSTER_TEMPLATE);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].company, 'Brightwater Studio LLC');
  assert.equal(r.rows[0].state, 'TX');
  assert.equal(r.rows[0].industry, 'creator');
  assert.equal(r.rows[0].revenue, 340000);
});

test('roster CSV: missing revenue is flagged, blank rows skipped, company required', () => {
  const r = parseRosterCsv('Company,State,Industry\nAcme Plumbing,ca,Plumbing contractor\n,,\n');
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].state, 'CA');
  assert.equal(r.rows[0].industry, 'trades');
  assert.ok(r.errors.some((e) => /no revenue/.test(e)));
  assert.throws(() => parseRosterCsv('State,Revenue\nTX,1000'), /company column/);
});

test('number guardrail rejects any dollar figure the engine did not supply', () => {
  assert.deepEqual(checkNumbers('Your salary is $68,000 and you save $9,400.', [68000, 9400]), []);
  assert.deepEqual(checkNumbers('Save $12k this year', [12000]), []);
  assert.deepEqual(checkNumbers('Save up to $15,000!', [9400]), [15000]);
});

test('banned words are caught case-insensitively', () => {
  assert.deepEqual(containsBanned('A seamless way to Unlock savings'), ['unlock', 'seamless']);
  assert.deepEqual(containsBanned('Pay yourself on purpose.'), []);
});

test('parseJsonLoose reads fenced or chatty JSON', () => {
  assert.deepEqual(parseJsonLoose<{ a: number }>('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose<{ a: number }>('Here you go: {"a":2} thanks'), { a: 2 });
  assert.equal(parseJsonLoose('nope'), null);
});

test('without GROQ_API_KEY, drift copy and feedback themes fall back to built-in logic', async () => {
  delete process.env.GROQ_API_KEY;
  const d = await driftEmailCopy({ firstName: 'Sam', dream: 'a cabin', message: 'Your salary is behind pace by $3,000.', numbers: [3000] });
  assert.equal(d.ai, false);
  assert.ok(d.subject.length > 0 && d.paragraphs.length > 0);
  assert.deepEqual(checkNumbers(d.paragraphs.join(' '), [3000]), []);
  const c = await clusterFeedback([
    { id: '1', text: 'Please add QuickBooks sync', role: 'owner' },
    { id: '2', text: 'QuickBooks import would help a lot', role: 'cpa' },
    { id: '3', text: 'The PDF font is small', role: 'owner' },
  ]);
  assert.equal(c.ai, false);
  assert.ok(c.clusters.length >= 1);
});
