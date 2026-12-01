/**
 * Coach invite links.
 *
 * T-001.4: a coach shares `download?coachCode=<code>`. The athlete downloads
 * the mobile app and registers; `coachCode` is cached and used for the
 * transparent `register-with-code` call. The matching `pending_invites`
 * row (status 'pending', expiring) is stored server-side by the Go API
 * (`POST /api/v1/coach/pending-invites`) before sharing.
 */

/** Path of the app-download landing target (mobile reads `?coachCode` on any path). */
export const DOWNLOAD_PATH = 'download';

/** Query param carrying the coach code. */
export const COACH_CODE_QUERY_PARAM = 'coachCode';

/** Fallback public web origin when no env override is configured. */
export const DEFAULT_INVITE_BASE_URL = 'https://mr-training.vercel.app';

export interface CoachInviteLinkOptions {
  /** Public origin. Defaults to env `NEXT_PUBLIC_APP_URL`, then `NEXT_PUBLIC_WEB_INVITE_URL`, then `DEFAULT_INVITE_BASE_URL`. */
  baseUrl?: string;
}

function resolveBaseUrl(explicit?: string): string {
  const envBase =
    process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_WEB_INVITE_URL || DEFAULT_INVITE_BASE_URL;
  const raw = (explicit ?? envBase).trim();
  // Tolerate env values that already include a trailing slash or the target path.
  const withoutTrailingSlash = raw.replace(/\/+$/, '');
  const withoutTargetSuffix = withoutTrailingSlash.replace(/\/(download|invite)$/i, '');
  return withoutTargetSuffix;
}

/**
 * Build `<base>/download?coachCode=<code>`.
 * Returns empty string when `coachCode` is blank.
 */
export function buildCoachDownloadLink(coachCode: string, options: CoachInviteLinkOptions = {}): string {
  const code = coachCode.trim();
  if (!code) return '';
  const base = resolveBaseUrl(options.baseUrl);
  return `${base}/${DOWNLOAD_PATH}?${COACH_CODE_QUERY_PARAM}=${encodeURIComponent(code)}`;
}
