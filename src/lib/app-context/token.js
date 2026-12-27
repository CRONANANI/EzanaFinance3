/**
 * The signed record of the active application context. SERVER ONLY (edge or node).
 *
 * `v1.<context>.<exp>.<sig>`, HMAC over the context, user id and Supabase session id:
 *   - edited in the browser: the signature fails, so there is no context;
 *   - copied to, or left behind for, another account: the user id differs;
 *   - a new sign-in: the session id differs, so an old choice never survives it.
 * It holds no role or permission. Verifying needs no database read.
 */
import { hmacHex, loginOtpSecret, safeEqual } from '@/lib/auth/login-otp';
import { isContext } from './core';

export const CONTEXT_MAX_AGE = 60 * 60 * 24 * 30;

const secretOf = () => process.env.APP_CONTEXT_SECRET || loginOtpSecret();
const message = (c, user, session, exp) => `app-context|${c}|${user}|${session}|${exp}`;

export async function signContext({
  context,
  userId,
  sessionId,
  now = Date.now(),
  secret = secretOf(),
}) {
  if (!secret || !userId || !sessionId || !isContext(context)) return null;
  const exp = Math.floor(now / 1000) + CONTEXT_MAX_AGE;
  return `v1.${context}.${exp}.${await hmacHex(secret, message(context, userId, sessionId, exp))}`;
}

/** The context, or null when missing, expired, forged, or another user's or session's. */
export async function readContext(
  value,
  { userId, sessionId, now = Date.now(), secret = secretOf() },
) {
  if (!value || !secret || !userId || !sessionId) return null;
  const [v, context, expS, sig] = String(value).split('.');
  const exp = Number(expS);
  if (v !== 'v1' || !isContext(context) || !Number.isFinite(exp) || exp * 1000 < now) return null;
  const want = await hmacHex(secret, message(context, userId, sessionId, exp));
  return safeEqual(want, sig) ? context : null;
}

export const contextCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: CONTEXT_MAX_AGE,
};
