/** Step-by-step content shown inside the app (no PDFs needed). */

export const STAFF_SOP = [
  { title: 'Pull three numbers from QuickBooks or Xero', body: 'Profit & Loss for the last 12 months: total income, total expenses, and officer wages already paid this year.' },
  { title: 'Open the client in KAST', body: 'Clients → the client (or Add client). Enter the three numbers, the state and the industry.' },
  { title: 'Set the role split', body: 'Ask the client (or use last year\'s notes) how their week splits across delivery, growth and admin. Slide to match.' },
  { title: 'Generate the white-label Audit Shield', body: 'Click "Create report". Check the salary range and the status badge. If it says "Review", flag it for the partner.' },
  { title: 'Hand it to the partner', body: 'Mark the client "Report ready". The partner reviews in 2 minutes and, on Signature, runs the Offer & Bonus Agent for the proposal.' },
];

export const STAFF_SOP_TIME = 'About 8 minutes per client, done by a $25/hr bookkeeper.';

export const KID_ROLES: Record<string, { title: string; duties: string[] }> = {
  social: { title: 'Social media assistant', duties: ['Draft captions and schedule posts on the company\'s accounts', 'Organise photo and video files for marketing', 'Track comments and flag customer questions'] },
  office: { title: 'Office assistant', duties: ['File and scan receipts and paperwork', 'Tidy and restock the office', 'Prepare mailings and packages'] },
  model: { title: 'Brand model / content talent', duties: ['Appear in product or brand photos and videos', 'Attend scheduled shoots', 'Review final images with the owner'] },
  data: { title: 'Data entry assistant', duties: ['Enter receipts and mileage into the bookkeeping system', 'Update customer and supplier lists', 'Check spreadsheets for errors'] },
  cleaning: { title: 'Office & workshop cleaner', duties: ['Clean the business area weekly', 'Empty bins and recycling', 'Report damaged equipment'] },
};

export const PAYROLL_STEPS = [
  'Add yourself as an employee (not a contractor) in Gusto, ADP or your payroll tool.',
  'Mark yourself as an officer/owner with 2% or more of the company.',
  'Complete your own Form W-4 so federal income tax is withheld.',
  'Enter your annual salary from KAST and choose your pay frequency.',
  'Check that Social Security and Medicare are withheld and matched by the company.',
  'Confirm federal unemployment (FUTA) applies to you as an officer.',
  'Set up state withholding and state unemployment for your state (some states exempt corporate officers — your payroll tool will ask).',
  'If the company pays your health insurance, set it up as a taxable wage for income tax only (2% shareholder rule).',
  'Run a test or preview payroll and compare net pay to the KAST per-paycheck figure.',
  'Approve your first payroll and save the confirmation with your Audit Shield.',
];
