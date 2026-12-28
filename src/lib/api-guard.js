import { NextResponse } from 'next/server';
import { checkRateLimit } from './persistent-rate-limit';
import { getAdminClient, getAuthContext } from './supabase';
import * as Sentry from '@sentry/nextjs';
import { logger, requestIdOf } from './logger';
import { logSecurityEvent } from './security-audit';
import { getClientIp } from './client-ip';
import { routePattern } from './route-pattern';
import { mfaRequired } from './auth/assurance';
import { accountState, LOCK_REFUSAL } from './auth/account-lock';

export { routePattern };

/* Routes whose limiter must fail CLOSED when the limiter itself is down:
   auth, AI, Sonar and the public API (reliability audit P2-12). */
const FAIL_CLOSED = [
  /^\/api\/auth\//,
  /^\/api\/v1\//,
  /^\/api\/sonar\//,
  /^\/api\/(ai-|research\/|centaur\/|ezanaql\/generate|help-center\/ask|market-opportunities\/analyze|market-data\/analyze-event|market-data\/event-context|gov-contracts\/award-analysis)/,
];
/* Never rate limited per IP: uptime monitors must always get an answer, and
   judge routes are limited per judge token inside the route instead (QA
   ORG-5: a room of judges on one Wi-Fi shares one IP). */
const EXEMPT = [/^\/api\/(health|healthz|readyz)(\/|$)/, /^\/api\/competitions\/judge\//];

/**
 * Build an error response without leaking internal details to the client.
 * The real error is logged server-side; the client receives a generic message
 * (the raw message is only included when NODE_ENV !== 'production', to aid
 * local debugging). Use this instead of `NextResponse.json({ error: e.message })`.
 *
 * @param {unknown} error
 * @param {object} [opts]
 * @param {number} [opts.status=500]
 * @param {string} [opts.message='Internal server error']
 * @param {string} [opts.context]
 */
export function safeErrorResponse(error, opts = {}) {
  const { status = 500, message = 'Internal server error', context } = opts;
  const detail = error instanceof Error ? error.message : String(error ?? '');
  logger.error(context || 'API Error', { error: detail, stack: error?.stack });
  const body = { error: message };
  if (process.env.NODE_ENV !== 'production' && detail) body.detail = detail;
  return NextResponse.json(body, { status });
}

export function withApiGuard(handler, options = {}) {
  const { requireAuth = true, strict = false } = options;

  return async (request, ctx) => {
    /* params is a promise since Next 15; every handler gets the resolved values. */
    const context = ctx?.params ? { ...ctx, params: await ctx.params } : ctx;
    const requestId = requestIdOf(request);
    if (requestId) {
      try {
        Sentry.getIsolationScope().setTag('request_id', requestId);
      } catch {
        /* Sentry not initialised */
      }
    }
    try {
      const ip = getClientIp(request) || 'unknown';

      let path = '';
      try {
        path = new URL(request.url).pathname;
      } catch {
        /* ignore */
      }

      let remaining = null;
      if (!EXEMPT.some((re) => re.test(path))) {
        const windowMs = 60000;
        const pattern = routePattern(path, context?.params);
        const failClosed = options.failClosed ?? FAIL_CLOSED.some((re) => re.test(path));
        /* x-ezana-uid is set only by middleware after getUser() verified the
           session (client copies are stripped there). Signed-in callers get
           their own per-route bucket; anonymous callers stay per IP. */
        const uid = request.headers.get('x-ezana-uid') || '';
        const limit = uid ? (strict ? 30 : 120) : strict ? 10 : 30;
        const bucket = uid ? `api:u:${uid}:${pattern}` : `api:${ip}:${pattern}`;
        const rl = await checkRateLimit(bucket, limit, windowMs, {
          failClosed,
          timeoutMs: options.rateLimitTimeoutMs,
        });
        remaining = rl.remaining;
        if (!rl.allowed) {
          if (rl.degraded) {
            return NextResponse.json(
              { error: 'Service temporarily unavailable. Please try again shortly.' },
              { status: 503, headers: { 'Retry-After': '30' } },
            );
          }
          const { resetAt } = rl;
          void logSecurityEvent('rate_limit_hit', { ip, details: { path } });
          const retryAfterSec = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
          return NextResponse.json(
            { error: 'Too many requests. Please try again later.' },
            {
              status: 429,
              headers: {
                'Retry-After': String(retryAfterSec),
                'X-RateLimit-Remaining': '0',
                'X-RateLimit-Reset': resetAt.toISOString(),
              },
            },
          );
        }
      }

      let user = null;
      if (requireAuth) {
        const ctx = await getAuthContext(request);
        user = ctx.user;
        if (!user) {
          return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (await mfaRequired(ctx)) {
          return NextResponse.json({ error: 'mfa_required' }, { status: 401 });
        }
        const lock = await accountState(request, user.id, getAdminClient);
        if (lock !== 'active') {
          const { status, body } = LOCK_REFUSAL[lock];
          return NextResponse.json(body, {
            status,
            headers: status === 503 ? { 'Retry-After': '10' } : {},
          });
        }
      }

      const response = await handler(request, user, context);
      /* Any Response passes through as it is (Nov 2026). Only a plain value
         is wrapped as JSON: wrapping a streamed `new Response(stream)` turned
         Sonar's research stream into "{}", so deep research never reached
         the browser while the run went on server side. */
      const res = response instanceof Response ? response : NextResponse.json(response);
      if (remaining != null) {
        try {
          res.headers.set('X-RateLimit-Remaining', String(remaining));
        } catch {
          /* immutable headers (a proxied fetch Response): leave them */
        }
      }
      return res;
    } catch (error) {
      logger.error('API Error', { requestId, error: error?.message, stack: error?.stack });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  };
}
