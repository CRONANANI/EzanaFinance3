/**
 * Email sign-in codes (Nov 30 2026): the edge-safe half, shared by the middleware and the API.
 *
 * A signed-in session must pass a six-digit emailed code when either
 *   - the account has never passed one (`profiles.login_otp_first_verified_at` is null; it is
 *     filled in by default, so nobody is asked for this reason unless the owner decides so), or
 *   - the member turned on "Email me a sign-in code every time I log in"
 *     (`profiles.login_otp_enabled`).
 *
 * This is not two-step sign-in: whoever reads the mailbox has the code, and it guards pages, not the
 * API or the database. That is the authenticator app (src/lib/auth/assurance.js).
 *
 * Passing (or not needing) the code is remembered in one httpOnly cookie, signed with HMAC and
 * bound to the user AND the Supabase session id, so a fresh sign-in is a fresh check and the
 * cookie cannot be moved to another account or session. Web Crypto only: runs on the edge.
 */

export const LOGIN_OTP_COOKIE = 'ez_lotp';
export const LOGIN_OTP_PAGE = '/auth/sign-in-code';
export const LOGIN_OTP_MAX_AGE = 60 * 60 * 24 * 30; // seconds: never outlives a long session
export const LOGIN_OTP_LENGTH = 6;
export const LOGIN_OTP_TTL_MIN = 10;
export const LOGIN_OTP_MAX_ATTEMPTS = 5;
export const LOGIN_OTP_RESEND_SECONDS = 30;

/** The signing secret: a dedicated one, else the service key (server-only either way). */
export function loginOtpSecret() {
  return process.env.LOGIN_OTP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

/** Whether this profile's session must pass an emailed code. Unknown columns => no. */
export function needsLoginOtp(profile) {
  if (!profile || typeof profile !== 'object') return false;
  if (!('login_otp_first_verified_at' in profile) && !('login_otp_enabled' in profile))
    return false;
  return profile.login_otp_enabled === true || !profile.login_otp_first_verified_at;
}

function b64urlDecode(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const b = (s + pad).replace(/-/g, '+').replace(/_/g, '/');
  if (typeof atob === 'function') return atob(b);
  return Buffer.from(b, 'base64').toString('binary');
}

/** The Supabase session id inside an access token (no verification: Supabase did that). */
export function sessionIdFromAccessToken(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return null;
    const json = JSON.parse(b64urlDecode(part));
    return typeof json.session_id === 'string' ? json.session_id : null;
  } catch {
    return null;
  }
}

/** HMAC-SHA256 as hex. Also signs the application context (src/lib/app-context/token.js). */
export async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  let out = '';
  for (const b of sig) out += b.toString(16).padStart(2, '0');
  return out;
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Cookie value for this user and session. kind 'ok' = the code was passed; 'na' = this session
 * did not need one (cached so the middleware asks the database once per session).
 */
export async function signLoginOtpCookie({
  userId,
  sessionId,
  kind = 'ok',
  now = Date.now(),
  secret = loginOtpSecret(),
}) {
  if (!secret || !userId || !sessionId) return null;
  const exp = Math.floor(now / 1000) + LOGIN_OTP_MAX_AGE;
  const sig = await hmacHex(secret, `${kind}|${userId}|${sessionId}|${exp}`);
  return `v1.${kind}.${exp}.${sig}`;
}

/** -> 'ok' | 'na' | null (missing, expired, forged, or another user's or session's). */
export async function readLoginOtpCookie(
  value,
  { userId, sessionId, now = Date.now(), secret = loginOtpSecret() },
) {
  if (!value || !secret || !userId || !sessionId) return null;
  const [v, kind, expS, sig] = String(value).split('.');
  if (v !== 'v1' || (kind !== 'ok' && kind !== 'na')) return null;
  const exp = Number(expS);
  if (!Number.isFinite(exp) || exp * 1000 < now) return null;
  const want = await hmacHex(secret, `${kind}|${userId}|${sessionId}|${exp}`);
  return safeEqual(want, sig) ? kind : null;
}

export const loginOtpCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: LOGIN_OTP_MAX_AGE,
};

/** "noah@ezana.world" -> "no••@ezana.world" for the verify screen. */
export function maskEmail(email) {
  const [name, domain] = String(email || '').split('@');
  if (!name || !domain) return '';
  const keep = name.length <= 2 ? name.slice(0, 1) : name.slice(0, 2);
  return `${keep}${'•'.repeat(Math.max(2, Math.min(6, name.length - keep.length)))}@${domain}`;
}
