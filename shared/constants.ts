/**
 * KAST tax & wage constants.
 *
 * Every dollar limit the app uses lives here (and is mirrored into the
 * `tax_constants` table on the server so an admin can review the active
 * version). Update this file every January (IRS) and every May (BLS OEWS).
 *
 * Sources for tax year 2026:
 *  - SSA, 2026 COLA notice: OASDI wage base $184,500
 *  - IRS IR-2025-111 / Notice 2025-67: 402(g) $24,500, catch-up $8,000,
 *    age 60–63 catch-up $11,250, 415(c) $72,000, 401(a)(17) $360,000
 *  - IRS Rev. Proc. 2025-32: brackets, standard deduction, §199A thresholds
 */

export const TAX_YEAR = 2026;
export const CONSTANTS_VERSION = '2026.1';

export type FilingStatus = 'single' | 'mfj';

export const PAYROLL = {
  socialSecurityRate: 0.062, // each side
  medicareRate: 0.0145, // each side
  additionalMedicareRate: 0.009, // employee only, above threshold
  additionalMedicareThreshold: { single: 200_000, mfj: 250_000 } as Record<FilingStatus, number>,
  socialSecurityWageBase: 184_500,
  selfEmploymentFactor: 0.9235,
} as const;

export const STANDARD_DEDUCTION: Record<FilingStatus, number> = {
  single: 16_100,
  mfj: 32_200,
};

/** [upper bound of bracket, rate]. Last bracket uses Infinity. */
export const BRACKETS: Record<FilingStatus, Array<[number, number]>> = {
  single: [
    [12_400, 0.1],
    [50_400, 0.12],
    [105_700, 0.22],
    [201_775, 0.24],
    [256_225, 0.32],
    [640_600, 0.35],
    [Infinity, 0.37],
  ],
  mfj: [
    [24_800, 0.1],
    [100_800, 0.12],
    [211_400, 0.22],
    [403_550, 0.24],
    [512_450, 0.32],
    [768_700, 0.35],
    [Infinity, 0.37],
  ],
};

export const QBI = {
  rate: 0.2,
  threshold: { single: 201_750, mfj: 403_500 } as Record<FilingStatus, number>,
  phaseInRange: { single: 75_000, mfj: 150_000 } as Record<FilingStatus, number>,
  wageLimitRate: 0.5,
} as const;

export const RETIREMENT = {
  employeeDeferral: 24_500,
  catchUp50: 8_000,
  catchUp60to63: 11_250,
  annualAdditions: 72_000,
  compensationCap: 360_000,
  employerRate: 0.25,
} as const;

/** IRS 1040-ES due dates for the tax year (adjusted for weekends). */
export const ESTIMATED_TAX_DUE_DATES = ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15'];

/**
 * Occupational wage benchmarks — national median hourly wage, BLS OEWS
 * (May 2024 release, rounded). These are the reference points the "many
 * hats" cost approach multiplies by time share. Replace each May.
 */
export interface RoleBenchmark {
  id: string;
  title: string;
  soc: string;
  medianHourly: number;
  group: 'leadership' | 'delivery' | 'growth' | 'admin';
}

export const ROLE_BENCHMARKS: RoleBenchmark[] = [
  { id: 'ceo', title: 'Chief Executive', soc: '11-1011', medianHourly: 99.25, group: 'leadership' },
  { id: 'gm', title: 'General & Operations Manager', soc: '11-1021', medianHourly: 49.5, group: 'leadership' },
  { id: 'fin-mgr', title: 'Financial Manager', soc: '11-3031', medianHourly: 77.75, group: 'leadership' },
  { id: 'mkt-mgr', title: 'Marketing Manager', soc: '11-2021', medianHourly: 77.4, group: 'growth' },
  { id: 'sales-mgr', title: 'Sales Manager', soc: '11-2022', medianHourly: 65.0, group: 'growth' },
  { id: 'mkt-spec', title: 'Marketing Specialist', soc: '13-1161', medianHourly: 37.0, group: 'growth' },
  { id: 'sales-rep', title: 'Sales Representative (Services)', soc: '41-3091', medianHourly: 32.3, group: 'growth' },
  { id: 'consultant', title: 'Management Consultant', soc: '13-1111', medianHourly: 48.65, group: 'delivery' },
  { id: 'software', title: 'Software Developer', soc: '15-1252', medianHourly: 63.95, group: 'delivery' },
  { id: 'web-design', title: 'Web & Digital Interface Designer', soc: '15-1255', medianHourly: 47.35, group: 'delivery' },
  { id: 'graphic', title: 'Graphic Designer', soc: '27-1024', medianHourly: 29.5, group: 'delivery' },
  { id: 'writer', title: 'Writer / Author', soc: '27-3043', medianHourly: 35.4, group: 'delivery' },
  { id: 'producer', title: 'Producer & Director (Content)', soc: '27-2012', medianHourly: 41.0, group: 'delivery' },
  { id: 'photo', title: 'Photographer / Videographer', soc: '27-4021', medianHourly: 19.5, group: 'delivery' },
  { id: 'accountant', title: 'Accountant', soc: '13-2011', medianHourly: 39.25, group: 'delivery' },
  { id: 'lawyer', title: 'Lawyer', soc: '23-1011', medianHourly: 72.65, group: 'delivery' },
  { id: 'dentist', title: 'Dentist', soc: '29-1021', medianHourly: 83.05, group: 'delivery' },
  { id: 'nurse', title: 'Registered Nurse', soc: '29-1141', medianHourly: 45.0, group: 'delivery' },
  { id: 'construction-sup', title: 'Construction Supervisor', soc: '47-1011', medianHourly: 37.85, group: 'delivery' },
  { id: 'realtor', title: 'Real Estate Agent', soc: '41-9022', medianHourly: 27.1, group: 'delivery' },
  { id: 'bookkeeper', title: 'Bookkeeper', soc: '43-3031', medianHourly: 23.65, group: 'admin' },
  { id: 'admin-asst', title: 'Administrative Assistant', soc: '43-6014', medianHourly: 22.1, group: 'admin' },
];

export const roleById = (id: string) => ROLE_BENCHMARKS.find((r) => r.id === id);

/**
 * State wage index relative to the national all-occupation mean (OEWS state
 * estimates, rounded to 2dp). Applied to the national median for each role.
 */
export const STATE_WAGE_INDEX: Record<string, number> = {
  AL: 0.85, AK: 1.08, AZ: 0.96, AR: 0.83, CA: 1.17, CO: 1.08, CT: 1.1, DE: 1.0, DC: 1.4, FL: 0.92,
  GA: 0.94, HI: 1.03, ID: 0.87, IL: 1.04, IN: 0.88, IA: 0.88, KS: 0.88, KY: 0.86, LA: 0.85, ME: 0.94,
  MD: 1.1, MA: 1.2, MI: 0.94, MN: 1.03, MS: 0.79, MO: 0.9, MT: 0.88, NE: 0.9, NV: 0.93, NH: 1.0,
  NJ: 1.12, NM: 0.88, NY: 1.18, NC: 0.92, ND: 0.92, OH: 0.92, OK: 0.85, OR: 1.03, PA: 0.97, RI: 1.03,
  SC: 0.86, SD: 0.84, TN: 0.88, TX: 0.95, UT: 0.94, VT: 0.96, VA: 1.04, WA: 1.15, WV: 0.83, WI: 0.92,
  WY: 0.9,
};

export const US_STATES: Array<[string, string]> = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
];

export interface IndustryProfile {
  id: string;
  label: string;
  /** Specified service trade or business for §199A purposes (default; user can override). */
  sstb: boolean;
  /** Default role mix [roleId, share%] for the three buckets. */
  delivery: string;
  growth: string;
  admin: string;
}

export const INDUSTRIES: IndustryProfile[] = [
  { id: 'creator', label: 'Content creator / media', sstb: false, delivery: 'producer', growth: 'mkt-mgr', admin: 'admin-asst' },
  { id: 'consulting', label: 'Agency / consulting', sstb: true, delivery: 'consultant', growth: 'sales-mgr', admin: 'admin-asst' },
  { id: 'tech', label: 'Tech / SaaS / software', sstb: false, delivery: 'software', growth: 'mkt-mgr', admin: 'admin-asst' },
  { id: 'design', label: 'Design / creative studio', sstb: false, delivery: 'web-design', growth: 'mkt-spec', admin: 'admin-asst' },
  { id: 'medical', label: 'Medical / dental practice', sstb: true, delivery: 'dentist', growth: 'gm', admin: 'admin-asst' },
  { id: 'legal', label: 'Legal practice', sstb: true, delivery: 'lawyer', growth: 'sales-mgr', admin: 'admin-asst' },
  { id: 'accounting', label: 'Accounting / finance', sstb: true, delivery: 'accountant', growth: 'sales-mgr', admin: 'bookkeeper' },
  { id: 'trades', label: 'Trades / construction', sstb: false, delivery: 'construction-sup', growth: 'sales-rep', admin: 'bookkeeper' },
  { id: 'ecommerce', label: 'E-commerce / retail', sstb: false, delivery: 'gm', growth: 'mkt-mgr', admin: 'bookkeeper' },
  { id: 'realestate', label: 'Real estate', sstb: false, delivery: 'realtor', growth: 'sales-mgr', admin: 'admin-asst' },
];

export const industryById = (id: string) => INDUSTRIES.find((i) => i.id === id) ?? INDUSTRIES[1];
