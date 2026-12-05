import { cacheCoachCode } from '../features/auth/presentation/screens/coachCodeCache';

/**
 * Coach-code deep links: `?coachCode=X`.
 *
 * Extract + cache the code so the post-sign-in `register-with-code` call can
 * use it transparently — no re-ask. Best-effort; never throws.
 */

/** Read `?coachCode=` from a URL (query param, any path). */
export function extractCoachCodeFromUrl(url: string): string | null {
  try {
    const normalizedUrl = url.replace('/--/', '/');
    const urlObj = new URL(normalizedUrl);
    return urlObj.searchParams.get('coachCode');
  } catch {
    const match = url.match(/[?&]coachCode=([^&]+)/);
    return match ? safeDecode(match[1]) : null;
  }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Cache `?coachCode=` from a deep-link path. Returns the trimmed code, or
 * null when absent/blank. Never throws.
 */
export function cacheCoachCodeFromUrl(url: string): string | null {
  try {
    const coachCode = extractCoachCodeFromUrl(url);
    const trimmed = coachCode?.trim();
    if (!trimmed) return null;
    cacheCoachCode(trimmed);
    return trimmed;
  } catch {
    return null;
  }
}
