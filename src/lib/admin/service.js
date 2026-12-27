/**
 * Machine callers of admin operations. SERVER ONLY.
 *
 * Each credential has a name, its own secret and the few operations it may run; it is recorded
 * by that name and can never act as a person. A credential opens nothing else: the shared
 * ADMIN_LOCK_SECRET used to stand in for an administrator on many routes and no longer does.
 */
import { safeEqual } from '@/lib/cron/auth';

export const SERVICES = {
  /** Vercel Cron and maintenance scripts. */
  cron: { secret: 'CRON_SECRET' },
  /** The uptime monitor: operator health details only. */
  monitor: { secret: 'ADMIN_LOCK_SECRET' },
  /** Starts and scores platform competitions; cannot create or cancel one. */
  competitions: {
    secret: 'COMPETITIONS_SERVICE_SECRET',
    expires: 'COMPETITIONS_SERVICE_SECRET_EXPIRES',
  },
};

const MIN_LENGTH = 16;

/** The named service whose current credential this request carries, among `allowed`. */
export function serviceCaller(request, allowed = [], env = process.env) {
  const token = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return null;
  for (const name of allowed) {
    const spec = SERVICES[name];
    const secret = spec && env[spec.secret];
    if (!secret || secret.length < MIN_LENGTH || !safeEqual(token, secret)) continue;
    const until = spec.expires && env[spec.expires];
    /* An unreadable date counts as expired. */
    if (until && !(Date.parse(until) > Date.now())) return null;
    return name;
  }
  return null;
}
