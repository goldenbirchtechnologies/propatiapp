import { PORTAL_ORIGIN } from '@/lib/portal-registry';

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'http://localhost:3000';
}

/** Keep Clerk returns inside this app, including the original search and hash. */
export function safeAuthDestination(value: string | null, fallback: '/dashboard' | '/onboarding') {
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\') ||
    Array.from(value).some(c => c.charCodeAt(0) < 32)) return fallback;
  try {
    const url = new URL(value, PORTAL_ORIGIN);
    if (url.origin !== PORTAL_ORIGIN || url.pathname.startsWith('//') ||
      /%(?:2f|5c)/i.test(url.pathname) || /^\/sign-(?:in|up)(?:\/|$)/.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
