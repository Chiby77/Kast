/**
 * Optional PostHog product analytics + session recordings.
 * Loads only when VITE_POSTHOG_KEY is set at build time. Inputs are masked
 * so typed numbers, emails and phone numbers never leave the browser.
 */
declare global {
  interface Window {
    posthog?: any;
  }
}

export function initAnalytics() {
  const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
  if (!key || typeof window === 'undefined' || window.posthog) return;
  const host = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) || 'https://us.i.posthog.com';
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://us-assets.i.posthog.com/static/array.js';
  s.onload = () => {
    window.posthog?.init(key, {
      api_host: host,
      person_profiles: 'identified_only',
      capture_pageview: 'history_change',
      session_recording: { maskAllInputs: true },
    });
  };
  document.head.appendChild(s);
}

export function identify(user: { id: string; email: string; role: string | null } | null | undefined, tier?: string | null) {
  if (!user || !window.posthog?.identify) return;
  window.posthog.identify(user.id, { role: user.role, tier: tier ?? null });
}
