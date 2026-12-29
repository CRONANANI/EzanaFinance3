/**
 * Is this account allowed to use Ezana right now? Three answers, never blurred:
 *   'active'   checked, not locked
 *   'locked'   an administrator locked it: 403 ACCOUNT_DISABLED
 *   'unknown'  the check could not be made: 503 ACCOUNT_CHECK_UNAVAILABLE, try again. Nothing is
 *              recorded and nobody is signed out, so a slow minute never becomes a lockout.
 *
 * Until December 28 2026 a slow check let the request through. Now nothing private is answered
 * without it (docs/security/README.md, "When a check cannot be made"). Public market data and
 * editorial reads do not depend on it.
 *
 * The middleware checks every request with a cookie session and passes the verified user id on
 * in ACCOUNT_HEADER (it strips any copy a caller sends). Where that is missing (a Bearer token, or
 * a session the middleware could not read), the route checks for itself here.
 */
import { withTimeout } from '../with-timeout.js';

export const ACCOUNT_HEADER = 'x-ezana-account-ok';
const CHECK_MS = 1500;

/** What a profile read says. A reply that is not a clear yes or no is 'unknown'. */
export function lockState(res) {
  if (!res?.ok) return 'unknown';
  const r = res.value;
  if (!r || typeof r !== 'object' || r.error || r.data === undefined) return 'unknown';
  /* No profile row yet (a sign-up still finishing): there is nothing that could be locked. */
  if (r.data === null) return 'active';
  if (r.data.is_disabled === true) return 'locked';
  return r.data.is_disabled === false || r.data.is_disabled === null ? 'active' : 'unknown';
}

export async function readLock(db, userId, ms = CHECK_MS) {
  return (await readLockSeen(db, userId, ms)).state;
}

/** The same, and whether a profile was found. A session that still owes its second step cannot read
    its own profile, so for the caller's own client "none found" is not an answer about the lock:
    the middleware vouches for an account only when it saw one. */
export async function readLockSeen(db, userId, ms = CHECK_MS) {
  try {
    const res = await withTimeout(
      db.from('profiles').select('is_disabled').eq('id', userId).maybeSingle(),
      ms,
      'profiles.is_disabled',
    );
    return { state: lockState(res), seen: Boolean(res.ok && res.value?.data) };
  } catch {
    return { state: 'unknown', seen: false };
  }
}

const seen = new WeakMap();
/** The state for a request's verified user. One read per request at most; never kept longer. */
export function accountState(request, userId, client) {
  if (request.headers.get(ACCOUNT_HEADER) === userId) return Promise.resolve('active');
  const kept = seen.get(request);
  if (kept?.userId === userId) return kept.state;
  const state = Promise.resolve()
    .then(client)
    .then((db) => readLock(db, userId))
    .catch(() => 'unknown');
  seen.set(request, { userId, state });
  return state;
}

export const LOCK_REFUSAL = {
  locked: { status: 403, body: { error: 'Account locked', code: 'ACCOUNT_DISABLED' } },
  unknown: {
    status: 503,
    body: {
      error: 'We could not check your account just now. Please try again in a moment.',
      code: 'ACCOUNT_CHECK_UNAVAILABLE',
    },
  },
};

/* Reads that hold nothing of anyone's: they are answered even when accounts cannot be checked.
   Only GET, and only these. A route here that also knows the reader (a personal ranking, say)
   gets no user, exactly as if they were signed out. */
const PUBLIC_READS = [
  '/api/health',
  '/api/healthz',
  '/api/readyz',
  '/api/market/',
  '/api/market-data',
  '/api/fmp/',
  '/api/finnhub',
  '/api/polygon',
  '/api/isr/',
  '/api/news',
  '/api/landing/',
  '/api/polymarket',
  '/api/changelog',
];
export const isPublicRead = (method, pathname) =>
  (method === 'GET' || method === 'HEAD') &&
  PUBLIC_READS.some((p) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`));
