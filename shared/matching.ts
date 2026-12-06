/**
 * VIP S-Corp owner ↔ CPA firm matching.
 * Step 1 hard filters, step 2 weighted capability score, step 3 top two.
 */

export interface FirmCandidate {
  firmId: string;
  firmName: string;
  licensedStates: string[];
  niches: string[];
  techStack: string[];
  returnsVolume: '<15' | '15-50' | '50-150' | '150+';
  monthlyCapacity: number;
  activeMatchesThisMonth: number;
  rating: number | null; // 1–5, null if no reviews yet
  verified: boolean;
  pledgeSigned: boolean;
  paused: boolean;
  priorityCredits: number;
}

export interface OwnerProfileForMatch {
  state: string;
  industry: string;
  tools: string[];
  profit: number;
}

export interface MatchResult {
  firmId: string;
  firmName: string;
  score: number;
  reasons: string[];
}

export const MIN_RATING = 4.3;

const VOLUME_SCORE: Record<FirmCandidate['returnsVolume'], number> = { '<15': 0.25, '15-50': 0.55, '50-150': 0.85, '150+': 1 };

export function eligibleFirm(f: FirmCandidate, state: string): boolean {
  return (
    f.verified &&
    f.pledgeSigned &&
    !f.paused &&
    f.licensedStates.includes(state) &&
    f.activeMatchesThisMonth < f.monthlyCapacity &&
    (f.rating === null || f.rating >= MIN_RATING)
  );
}

export function scoreFirm(f: FirmCandidate, o: OwnerProfileForMatch): MatchResult {
  const reasons: string[] = [`Licensed in ${o.state}`];
  let score = 0;
  if (f.niches.includes(o.industry)) {
    score += 40;
    reasons.push('Works with your industry');
  }
  const toolOverlap = o.tools.filter((t) => f.techStack.includes(t));
  if (toolOverlap.length) {
    score += Math.min(30, 15 + 15 * (toolOverlap.length - 1));
    reasons.push(`Supports ${toolOverlap.join(', ')}`);
  }
  // Bigger profits favour firms with more S-Corp return volume.
  const needed = o.profit >= 250_000 ? 0.85 : o.profit >= 120_000 ? 0.55 : 0.25;
  const vol = VOLUME_SCORE[f.returnsVolume];
  const volScore = vol >= needed ? 20 : Math.round(20 * (vol / needed));
  score += volScore;
  if (volScore >= 15) reasons.push('Files plenty of S-Corp returns at your size');
  const rating = f.rating ?? 4.6; // new verified firms start near the median
  score += Math.round(((rating - 1) / 4) * 10);
  if (f.rating !== null) reasons.push(`Rated ${f.rating.toFixed(1)} by KAST members`);
  if (f.priorityCredits > 0) score += 5;
  return { firmId: f.firmId, firmName: f.firmName, score: Math.min(100, score), reasons };
}

export function matchFirms(firms: FirmCandidate[], owner: OwnerProfileForMatch, limit = 2): MatchResult[] {
  return firms
    .filter((f) => eligibleFirm(f, owner.state))
    .map((f) => scoreFirm(f, owner))
    .sort((a, b) => b.score - a.score || a.firmName.localeCompare(b.firmName))
    .slice(0, limit);
}

/** Average rating; firms below the floor after 3+ ratings are paused from new matches. */
export function ratingStatus(ratings: number[]): { rating: number | null; paused: boolean } {
  if (!ratings.length) return { rating: null, paused: false };
  const avg = Math.round((ratings.reduce((s, r) => s + r, 0) / ratings.length) * 10) / 10;
  return { rating: avg, paused: ratings.length >= 3 && avg < MIN_RATING };
}
