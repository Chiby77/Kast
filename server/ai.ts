/**
 * Groq AI layer (OpenAI-compatible Chat Completions).
 *
 *   GROQ_API_KEY            required to switch AI on
 *   GROQ_MODEL_FLAGSHIP     default openai/gpt-oss-120b  — Offer & Bonus Agent proposals and pitch scripts
 *   GROQ_MODEL_FAST         default openai/gpt-oss-20b   — drift-alert email copy, feedback clustering
 *
 * AI never produces a dollar figure on its own. Every caller passes the
 * numbers it is allowed to use, and `checkNumbers` rejects output containing
 * any other figure — the caller then falls back to deterministic copy.
 */

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

export const MODELS = {
  flagship: () => process.env.GROQ_MODEL_FLAGSHIP || 'openai/gpt-oss-120b',
  fast: () => process.env.GROQ_MODEL_FAST || 'openai/gpt-oss-20b',
};

export const aiEnabled = () => !!process.env.GROQ_API_KEY;

export interface AiResult<T> {
  ok: boolean;
  data?: T;
  model?: string;
  error?: string;
}

/** Ask a Groq model for a JSON object. Retries once without response_format if the model rejects it. */
export async function groqJson<T = any>(opts: {
  tier: 'flagship' | 'fast';
  system: string;
  user: string;
  maxTokens?: number;
  effort?: 'low' | 'medium' | 'high';
  timeoutMs?: number;
}): Promise<AiResult<T>> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { ok: false, error: 'GROQ_API_KEY not set' };
  const model = MODELS[opts.tier]();
  const base = {
    model,
    messages: [
      { role: 'system', content: opts.system },
      { role: 'user', content: opts.user },
    ],
    max_completion_tokens: opts.maxTokens ?? 2000,
    reasoning_effort: opts.effort ?? (opts.tier === 'fast' ? 'low' : 'medium'),
    temperature: 0.6,
  };
  const attempts = [{ ...base, response_format: { type: 'json_object' } }, base];
  let lastError = '';
  for (const body of attempts) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 45_000);
    try {
      const r = await fetch(GROQ_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await r.text();
      if (!r.ok) {
        lastError = `${r.status} ${text.slice(0, 200)}`;
        if (r.status === 400) continue; // try again without response_format
        break;
      }
      const content: string = JSON.parse(text)?.choices?.[0]?.message?.content ?? '';
      const parsed = parseJsonLoose<T>(content);
      if (parsed) return { ok: true, data: parsed, model };
      lastError = 'Model did not return JSON';
    } catch (e) {
      lastError = (e as Error).name === 'AbortError' ? 'timeout' : String(e);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: lastError, model };
}

export function parseJsonLoose<T>(s: string): T | null {
  const cleaned = s.replace(/<\|[^|]+\|>/g, '').replace(/^```(?:json)?/gm, '').replace(/```$/gm, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

/** Returns the dollar figures in `text` that aren't in `allowed` (rounded to whole dollars). */
export function checkNumbers(text: string, allowed: number[]): number[] {
  const ok = new Set(allowed.filter(Number.isFinite).map((n) => Math.round(Math.abs(n))));
  const found = [...text.matchAll(/\$\s?([\d,]+(?:\.\d+)?)\s?(k|K)?/g)].map((m) => Math.round(Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1)));
  return found.filter((n) => !ok.has(n));
}

export const BANNED_WORDS = ['AI-powered', 'revolutionize', 'delve', 'synergy', 'supercharge', 'game-changer', 'navigate', 'landscape', 'unlock', 'elevate', 'seamless', 'leverage'];

export function containsBanned(text: string): string[] {
  const lower = text.toLowerCase();
  return BANNED_WORDS.filter((w) => lower.includes(w.toLowerCase()));
}

/* ------------------------------------------------------------------ */
/* Drift-alert email copy (fast model)                                 */
/* ------------------------------------------------------------------ */

export async function driftEmailCopy(p: { firstName: string; dream: string; message: string; numbers: number[] }): Promise<{ subject: string; paragraphs: string[]; ai: boolean }> {
  const fallback = { subject: 'KAST drift alert', paragraphs: [`Hi ${p.firstName},`, p.message, 'It takes about a minute to re-check your split in KAST.'], ai: false };
  if (!aiEnabled()) return fallback;
  const res = await groqJson<{ subject: string; paragraphs: string[] }>({
    tier: 'fast',
    system: `You write short, calm, human emails for KAST, an S-Corp pay-split app. Plain words, no hype, no emojis, no exclamation marks. Never use these words: ${BANNED_WORDS.join(', ')}. Use ONLY the dollar figures and percentages that appear in the facts. Return JSON: {"subject": string (under 60 chars), "paragraphs": array of 2-3 short strings}.`,
    user: JSON.stringify({ first_name: p.firstName, what_they_are_building_for: p.dream || null, facts: p.message, call_to_action: 'Re-check your pay split in KAST (about one minute).' }),
    maxTokens: 600,
    timeoutMs: 15_000,
  });
  const d = res.data;
  if (!res.ok || !d || typeof d.subject !== 'string' || !Array.isArray(d.paragraphs) || !d.paragraphs.length) return fallback;
  const blob = [d.subject, ...d.paragraphs].join(' ');
  if (checkNumbers(blob, p.numbers).length || containsBanned(blob).length) return fallback;
  return { subject: d.subject.slice(0, 80), paragraphs: d.paragraphs.slice(0, 3).map((x) => String(x).slice(0, 600)), ai: true };
}

/* ------------------------------------------------------------------ */
/* Feedback clustering (fast model)                                    */
/* ------------------------------------------------------------------ */

export interface FeedbackCluster {
  theme: string;
  count: number;
  summary: string;
  examples: string[];
}

export async function clusterFeedback(items: Array<{ id: string; text: string; role: string | null }>): Promise<{ clusters: FeedbackCluster[]; ai: boolean }> {
  const usable = items.filter((i) => i.text && i.text.trim().length > 3).slice(0, 300);
  if (!usable.length) return { clusters: [], ai: false };
  if (aiEnabled()) {
    const res = await groqJson<{ clusters: Array<{ theme: string; summary: string; ids: string[] }> }>({
      tier: 'fast',
      system: 'Group user feedback about a SaaS product into at most 5 themes, most requested first. Each theme: a short plain-English name (under 8 words), a one-sentence summary of what users want, and the ids of the items in it. Return JSON {"clusters":[{"theme":string,"summary":string,"ids":string[]}]}.',
      user: JSON.stringify(usable.map((u) => ({ id: u.id, role: u.role, text: u.text.slice(0, 300) }))),
      maxTokens: 1500,
      timeoutMs: 30_000,
    });
    if (res.ok && Array.isArray(res.data?.clusters)) {
      const byId = new Map(usable.map((u) => [u.id, u.text]));
      const clusters = res.data!.clusters
        .map((c) => {
          const ids = (c.ids ?? []).filter((x) => byId.has(x));
          return { theme: String(c.theme ?? '').slice(0, 80), summary: String(c.summary ?? '').slice(0, 300), count: ids.length, examples: ids.slice(0, 3).map((x) => byId.get(x)!.slice(0, 160)) };
        })
        .filter((c) => c.theme && c.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      if (clusters.length) return { clusters, ai: true };
    }
  }
  return { clusters: keywordClusters(usable), ai: false };
}

/** Deterministic fallback: bucket by keywords. */
function keywordClusters(items: Array<{ text: string }>): FeedbackCluster[] {
  const buckets: Array<[string, RegExp]> = [
    ['Payroll & salary', /payroll|salary|gusto|adp|paycheck|w-?2/i],
    ['Bookkeeping & bank sync', /book|quickbooks|xero|bank|plaid|receipt|expense|categor/i],
    ['Quarterly taxes', /quarter|estimated|1040|due date|set aside/i],
    ['CPA & filing', /cpa|accountant|1120|filing|return|k-?1/i],
    ['Ease of use', /confus|hard|slow|understand|simpler|clear/i],
  ];
  const out = buckets.map(([theme, re]) => {
    const hits = items.filter((i) => re.test(i.text));
    return { theme, count: hits.length, summary: `${hits.length} mention${hits.length === 1 ? '' : 's'} of ${theme.toLowerCase()}.`, examples: hits.slice(0, 3).map((h) => h.text.slice(0, 160)) };
  });
  return out.filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
}
