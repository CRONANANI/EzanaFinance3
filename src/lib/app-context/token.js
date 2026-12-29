/**
 * The signed record of the active application context. SERVER ONLY (edge or node).
 *
 * `v1.<context>.<exp>.<sig>`, HMAC over the context, user id and Supabase session id:
 *   - edited in the browser: the signature fails, so there is no context;
 *   - copied to, or left behind for, another account: the user id differs;
 *   - a new sign-in: the session id differs, so an old choice never survives it.
 * It holds no role or permission. Verifying needs no database read.
 */
import { hmacHex, sharedSigningSecret, safeEqual } from '@/lib/auth/session-signing';
import { isContext } from './core';

export const CONTEXT_MAX_AGE = 60 * 60 * 24 * 30;

/** Shorter than this and the key is treated as not set. */
export const MIN_SECRET = 32;
const strong = (s) => (typeof s === 'string' && s.length >= MIN_SECRET ? s : null);

/**
 * The signing key first, then any key still accepted.
 *
 * Once APP_CONTEXT_SECRET is set it is the only key, and nothing signed with another server
 * secret is accepted again. To change it without interrupting anyone, move the old value to
 * APP_CONTEXT_SECRET_PREVIOUS for a day. Until it is set, another server key stands in, so a
 * deployment without it still works. A choice whose key is gone is simply no choice: the next
 * page is Personal, and nobody is signed out.
 */
export function contextSecrets(env = process.env) {
  const own = strong(env.APP_CONTEXT_SECRET);
  if (own) return [own, strong(env.APP_CONTEXT_SECRET_PREVIOUS)].filter(Boolean);
  return [sharedSigningSecret()].filter(Boolean);
}
/** 'dedicated' | 'shared' | 'missing', for the operator health check. Never the key. */
export const contextSecretState = (env = process.env) =>
  strong(env.APP_CONTEXT_SECRET) ? 'dedicated' : sharedSigningSecret() ? 'shared' : 'missing';

const message = (c, user, session, exp) => `app-context|${c}|${user}|${session}|${exp}`;

export async function signContext({
  context,
  userId,
  sessionId,
  now = Date.now(),
  secret = contextSecrets()[0],
}) {
  if (!secret || !userId || !sessionId || !isContext(context)) return null;
  const exp = Math.floor(now / 1000) + CONTEXT_MAX_AGE;
  return `v1.${context}.${exp}.${await hmacHex(secret, message(context, userId, sessionId, exp))}`;
}

/** The context, or null when missing, expired, forged, or another user's or session's. */
export async function readContext(
  value,
  { userId, sessionId, now = Date.now(), secrets = contextSecrets() },
) {
  if (!value || !secrets.length || !userId || !sessionId) return null;
  const [v, context, expS, sig] = String(value).split('.');
  const exp = Number(expS);
  if (v !== 'v1' || !isContext(context) || !Number.isFinite(exp) || exp * 1000 < now) return null;
  for (const secret of secrets) {
    // eslint-disable-next-line no-await-in-loop
    const want = await hmacHex(secret, message(context, userId, sessionId, exp));
    if (safeEqual(want, sig)) return context;
  }
  return null;
}

export const contextCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: CONTEXT_MAX_AGE,
};
