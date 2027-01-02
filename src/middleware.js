import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { isNativeRequest, isNativeBlockedApi, nativeRedirectFor } from '@/lib/native';
import { getClientIp } from '@/lib/client-ip';
import {
  matchesRoutePrefix,
  PARTNER_DASHBOARD_ROUTES,
  USER_DASHBOARD_ROUTES,
  PUBLIC_ROUTE_EXCEPTIONS,
} from '@/lib/auth/protected-routes';
import { withTimeout } from '@/lib/with-timeout';
import { sessionIdFromAccessToken } from '@/lib/auth/session-signing';
import { logger } from '@/lib/logger';
import { assurance, hasSecondFactor, mfaEnforced } from '@/lib/auth/assurance';
import { withoutShareToken } from '@/lib/security/share-links';
import {
  ACCOUNT_HEADER,
  LOCK_REFUSAL,
  isPublicRead,
  lockState,
  readLock,
  readLockSeen,
} from '@/lib/auth/account-lock';
import {
  CONTEXT_COOKIE,
  CONTEXT_HEADER,
  PAGE_CONTEXT_HEADER,
  DEFAULT_CONTEXT,
  contextForPath,
  isContext,
  pageDecision,
  resolveContext,
} from '@/lib/app-context/core';
import { contextCookieOptions, readContext, signContext } from '@/lib/app-context/token';
import { isActivePartner } from '@/lib/partner-access';
import {
  COMPETITION_FULL_ACCESS_PAGE,
  competitionApiAllowed,
  competitionPageAllowed,
  isCompetitionScoped,
} from '@/lib/auth/competition-scope';
import {
  DEMO_CLOSED_PAGE,
  DEMO_ENDED_PAGE,
  DEMO_LIMITS,
  demoApiAllowed,
  demoEnded,
  demoPageAllowed,
  isDemoScoped,
  isPaidQuestion,
} from '@/lib/auth/demo-scope';

const ALLOWED_ORIGINS = ['https://ezana.world', 'http://localhost:3000', 'http://127.0.0.1:3000'];

// MFA is enforced on every login for every user across all app versions.
// Emergency global off-switch (operational only — NOT a per-user/device bypass):
// set env MFA_ENFORCED=false to disable if a rollout issue locks users out.
const MFA_ENFORCED = mfaEnforced();
// Optional enrollment: when 'false' (the default), users without a factor are NOT forced to
// enroll — MFA is available but not mandatory. Set MFA_REQUIRE_ENROLLMENT=true to make
// enrollment mandatory again (production hardening). Step-up challenge for users who HAVE a
// factor is unaffected and still governed by MFA_ENFORCED above.
const MFA_REQUIRE_ENROLLMENT = process.env.MFA_REQUIRE_ENROLLMENT === 'true';

/* QA PLAT-1: every awaited network call here is bounded. Production saw the
   platform kill this middleware 58 times for not answering within 25s when
   the database was saturated; a hung call must never hang the request.
   Per call: rate limit fails open, a session lookup that times out treats
   protected pages as signed out, and the account-lock and MFA checks fail closed: a private
   page or API answers 503 "try again" (src/lib/auth/account-lock.js). Public market data and
   editorial reads go on. */
const T_RATE_LIMIT_MS = 800;
const T_AUTH_MS = 1500;
/* API routes re-authenticate in withApiGuard; here the session only feeds
   the account-lock check, so it gets less time (rate limit + this < 2s). */
const T_AUTH_API_MS = 1000;
const T_DB_MS = 1200;

function warnTimeout(res, pathname, requestId) {
  logger.warn('[middleware] timeout', {
    label: res.label,
    timedOut: Boolean(res.timedOut),
    error: res.error?.message,
    pathname: withoutShareToken(pathname),
    requestId,
  });
}

/** Sign out on a redirect response, bounded so it can never hang. */
async function signOutOn(request, target, pathname, requestId) {
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            target.cookies.set(name, value, options);
          });
        },
      },
    },
  );
  const res = await withTimeout(client.auth.signOut(), T_DB_MS, 'auth.signOut');
  if (!res.ok) warnTimeout(res, pathname, requestId);
}

/* Request IDs (reliability audit P3): reuse a well-formed incoming
   x-request-id, else Vercel's x-vercel-id, else a fresh UUID. Forwarded to
   the route (request header) and returned to the client (response header);
   api-guard tags the Sentry scope and logger lines with it. */
const REQUEST_ID_RE = /^[A-Za-z0-9:_-]{8,128}$/;
function requestIdFor(request) {
  const incoming = request.headers.get('x-request-id');
  if (incoming && REQUEST_ID_RE.test(incoming)) return incoming;
  const vercel = request.headers.get('x-vercel-id');
  if (vercel && REQUEST_ID_RE.test(vercel)) return vercel;
  return crypto.randomUUID();
}

/* The same request with one more verified header. NextResponse.next() copies the request headers
   when it is made, so it is made again, keeping the session cookies and response headers. */
function nextWith(response, requestHeaders) {
  const fresh = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.forEach((value, key) => {
    if (key === 'set-cookie' || key.startsWith('x-middleware-')) return;
    fresh.headers.set(key, value);
  });
  response.cookies.getAll().forEach((c) => fresh.cookies.set(c));
  return fresh;
}

/* The headers for an answer given here instead of by the route. A response made with
   NextResponse.next() carries x-middleware-* headers that tell Next.js to run the route anyway,
   whatever the status and body say. Copying them made the locked-account and rate-limit
   refusals do nothing (found Dec 27 2026), so no refusal may copy headers any other way. */
function refusalHeaders(response, extra = {}) {
  const headers = new Headers(response.headers);
  for (const key of [...headers.keys()]) if (key.startsWith('x-middleware-')) headers.delete(key);
  for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  return headers;
}

/* What a private page says while accounts cannot be checked. No script and nothing personal. */
function unavailablePage(response) {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="10"><title>One moment | Ezana Finance</title><body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:20vh auto 0;padding:0 1.25rem;text-align:center"><main><h1 style="font-size:1.375rem">One moment</h1><p>We could not check your account just now, so this page is not open yet. You are still signed in. It will try again by itself in a few seconds.</p><p><a href="">Try again now</a></p></main></body></html>`;
  return new NextResponse(html, {
    status: 503,
    headers: refusalHeaders(response, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '10',
    }),
  });
}

/* A session with no choice yet (an email link, for example): opening an environment's own page
   chooses it, if the account is allowed there now. Anything else is Personal. The unsigned
   cookie from before Dec 27 2026 is not read at all: nothing shows who wrote it.
   null = could not check; nothing is recorded. */
async function firstContext(supabase, user, pathname) {
  const requested = contextForPath(pathname);
  if (requested !== 'partner' && requested !== 'org') return resolveContext({ requested });
  const res = await withTimeout(
    requested === 'partner'
      ? isActivePartner(supabase, user)
      : supabase
          .from('org_members')
          .select('id, organizations (is_active)')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .then((r) =>
            r.error
              ? Promise.reject(r.error)
              : (r.data || []).some((m) => m.organizations?.is_active === true),
          ),
    T_DB_MS,
    'app-context.first',
  );
  if (!res.ok) return null;
  return resolveContext({ requested, allowed: { [requested]: res.value === true } });
}

/* A demo account ends on its date, and every one of them when demo access is switched off. */
const demoOver = (meta) => process.env.DEMO_ACCESS === 'off' || demoEnded(meta);
const closedToDemo = (error, code, status = 403) =>
  NextResponse.json({ error, code }, { status, headers: { 'Cache-Control': 'no-store' } });

/* What a demo account may ask of an API (src/lib/auth/demo-scope.js), or the refusal. Questions
   that run a model are counted for the account and for all demo accounts together; when they
   cannot be counted they are not asked. */
async function demoRefusal(request, pathname, meta, userId) {
  /* Opening a link is how an ended demo is replaced, and leaving is always possible. */
  const door = pathname.startsWith('/api/demo/') || pathname === '/api/auth/signout';
  if (demoOver(meta) && !door) return closedToDemo('This demo has ended.', 'DEMO_ENDED');
  if (!demoApiAllowed(request.method, pathname, userId))
    return closedToDemo('This is switched off in the demo.', 'DEMO_SCOPE');
  if (!isPaidQuestion(request.method, pathname)) return null;
  const { checkRateLimit } = await import('@/lib/persistent-rate-limit');
  const day = 24 * 60 * 60 * 1000;
  for (const [key, limit] of [
    [`demo:questions:${userId || 'unknown'}`, DEMO_LIMITS.questionsPerDay],
    ['demo:questions:all', DEMO_LIMITS.questionsPerDayAll],
  ]) {
    // eslint-disable-next-line no-await-in-loop
    const res = await withTimeout(
      checkRateLimit(key, limit, day, { failClosed: true }),
      T_DB_MS,
      'demo.questions',
    );
    if (!res.ok || !res.value?.allowed)
      return closedToDemo(
        'This demo has used its research questions for today. They come back tomorrow.',
        'DEMO_LIMIT',
        429,
      );
  }
  return null;
}

export async function middleware(request) {
  const requestId = requestIdFor(request);
  const response = await handle(request, requestId);
  try {
    response?.headers?.set('x-request-id', requestId);
  } catch {
    /* immutable redirect headers: nothing to add */
  }
  return response;
}

async function handle(request, requestId) {
  const pathname = request.nextUrl.pathname;

  /* App and Android link verification files: Apple and Google fetch these
     directly and reject any redirect, so they pass through untouched. */
  if (pathname.startsWith('/.well-known/')) return NextResponse.next();

  /* Ezana has no Server Actions (src/app/api/auth/signout/route.js says why), so nobody has a
     reason to call one. Refused here, before Next.js reads the request. */
  if (request.headers.has('next-action'))
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  /* Ezana API v1 and its MCP server: keys authenticate and rate-limit per key
     in the route, so skip the session lookup, profile gates, CSP nonce and
     per-IP limit here (next.config.js still adds the security headers). */
  if (
    pathname === '/v1' ||
    pathname.startsWith('/v1/') ||
    pathname.startsWith('/api/v1/') ||
    pathname === '/api/mcp'
  ) {
    const h = new Headers(request.headers);
    h.delete('x-ezana-uid');
    h.delete(ACCOUNT_HEADER);
    h.delete(CONTEXT_HEADER);
    h.set('x-request-id', requestId);
    return NextResponse.next({ request: { headers: h } });
  }

  /* Inside the iOS and Android apps (user-agent suffix EzanaApp/): real-money
     trading, account linking and web checkout are web-only in v1, and the
     landing page gives way to Home. Browsers never match. */
  if (isNativeRequest(request.headers)) {
    if (pathname.startsWith('/api/')) {
      if (isNativeBlockedApi(pathname)) {
        return NextResponse.json(
          { error: 'This feature is available on ezana.world.' },
          { status: 403 },
        );
      }
    } else {
      const to = nativeRedirectFor(pathname);
      if (to) {
        const url = request.nextUrl.clone();
        url.pathname = to;
        url.search = '';
        return NextResponse.redirect(url);
      }
    }
  }

  /* Forward the resolved pathname as a request header so server components
     (e.g. the root layout) can pre-compute route-scoped body classes
     server-side. Eliminates the class-application race on first paint that
     was causing the split-theme flash on Home / Dashboard. */
  const forwardedHeaders = new Headers(request.headers);
  /* x-ezana-uid is set ONLY by this middleware, after getUser() verifies the
     session (see the /api branch). Strip any client-supplied copy. */
  forwardedHeaders.delete('x-ezana-uid');
  forwardedHeaders.delete(ACCOUNT_HEADER);
  /* The same for the active application context (src/lib/app-context). */
  forwardedHeaders.delete(CONTEXT_HEADER);
  forwardedHeaders.set('x-pathname', pathname);
  forwardedHeaders.set('x-request-id', requestId);

  /* Layer 3 — per-request CSP with a nonce so we can drop script-src
     'unsafe-inline'. Next.js reads the nonce from the request's
     Content-Security-Policy header and applies it to its own inline scripts;
     our two inline <script>s in layout.js read it from `x-nonce`. The nonce is
     set on the request headers (for Next + layout) and the CSP is also set on
     the page response below. 'unsafe-eval' is allowed in dev only (HMR needs
     it); production stays strict. style-src keeps 'unsafe-inline' — style
     injection is far lower risk than script injection and removing it breaks
     CSS-in-JS. All integration allowlists (Stripe, Plaid, Supabase, Alpaca,
     Finnhub, Vercel, Sentry, Anthropic, Polymarket…) are preserved verbatim. */
  const nonce = btoa(crypto.randomUUID());
  const isProd = process.env.NODE_ENV === 'production';
  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${isProd ? '' : " 'unsafe-eval'"} https://js.stripe.com https://cdn.vercel-insights.com https://vercel.live https://cdn.plaid.com https://connect.facebook.net`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "connect-src 'self' https://api.open-meteo.com https://archive-api.open-meteo.com https://www.alphavantage.co https://financialmodelingprep.com https://finnhub.io https://api.stripe.com https://gamma-api.polymarket.com https://clob.polymarket.com https://*.supabase.co wss://*.supabase.co https://auth.ezana.world wss://auth.ezana.world https://*.alpaca.markets https://*.vercel-insights.com https://*.finnhub.io wss://*.finnhub.io https://*.vercel.live https://api.anthropic.com https://*.sentry.io https://cdn.plaid.com https://production.plaid.com https://sandbox.plaid.com https://stream.mux.com https://*.mux.com https://connect.facebook.net https://www.facebook.com",
    // Learning videos: Mux HLS manifests and segments (hls.js fetches them; Safari plays them natively).
    "media-src 'self' blob: https://stream.mux.com https://*.mux.com",
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://vercel.live https://cdn.plaid.com",
    // Allow same-origin + blob web workers (e.g. Sentry replay compression).
    // Without this they fall through to default-src 'self', which blocks blob:.
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ');
  forwardedHeaders.set('x-nonce', nonce);
  forwardedHeaders.set('Content-Security-Policy', cspHeader);

  /** Stripe webhook must receive the raw body — skip session / CORS handling */
  if (pathname.startsWith('/api/stripe/webhook')) {
    return NextResponse.next({ request: { headers: forwardedHeaders } });
  }

  /** Alpaca Broker webhooks — no auth cookie; forward as-is */
  if (pathname.startsWith('/api/trading/webhook')) {
    return NextResponse.next({ request: { headers: forwardedHeaders } });
  }

  /* Next.js prefetches links on hover/viewport. Skip the auth + profile gating
     (a getUser() network round-trip plus profile queries) for prefetch
     requests: a prefetch must never redirect, and the real navigation re-runs
     this middleware and enforces everything. Without this, hovering the nav
     fires a burst of getUser()/DB calls — one per prefetched link — which makes
     page-to-page switching feel slow. Page routes only; /api handled above. */
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch' ||
    (request.headers.get('sec-purpose') || '').includes('prefetch');
  if (isPrefetch && !pathname.startsWith('/api/')) {
    return NextResponse.next({ request: { headers: forwardedHeaders } });
  }

  /* The Ezana Echo home is public reading and renders nothing per user on the
     server (the admin bits are client side). It needs the CSP nonce but not
     the getUser() round trip or the profile gates, which cost every visitor a
     network hop before the first byte. Article and author pages are NOT on
     this path: the article page reads the session server side (admin preview
     of drafts and archived pieces, personalised "more"), which needs the
     session refresh below. */
  if (request.method === 'GET' && pathname === '/ezana-echo') {
    const echoResponse = NextResponse.next({ request: { headers: forwardedHeaders } });
    echoResponse.headers.set('Content-Security-Policy', cspHeader);
    return echoResponse;
  }

  let response = NextResponse.next({ request: { headers: forwardedHeaders } });
  response.headers.set('Content-Security-Policy', cspHeader);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  /* Perf (Nov 2026). A page view fires many /api calls, and each one paid a
     getUser() round trip from the edge to the auth server here before the
     route ran. On /api the session only feeds the rate-limit key and the
     account-lock read, and withApiGuard / requireUser verify the session
     again inside the route, so the token is checked with getClaims():
     signature and expiry verified against the project's public signing key,
     no network hop. On a project still signing with the legacy shared
     secret, getClaims() falls back to getUser() by itself, so this is never
     weaker than before. Page requests keep getUser(): their gates below
     (profile, MFA) run once per navigation and want the live user. */
  const isApiRequest = pathname.startsWith('/api/');
  const authRes = isApiRequest
    ? await withTimeout(supabase.auth.getClaims(), T_AUTH_API_MS, 'auth.getClaims')
    : await withTimeout(supabase.auth.getUser(), T_AUTH_MS, 'auth.getUser');
  /* A timed-out or failed lookup is "unknown", treated as signed out below:
     protected pages send the visitor to sign in (reason=timeout), API routes
     pass through to withApiGuard, which authenticates on its own. */
  const authUnknown = !authRes.ok;
  const hasSession = request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  if (authUnknown) warnTimeout(authRes, pathname, requestId);
  let user = null;
  /* app_metadata of the verified session, for the competition-only and demo scopes. */
  let scopeMeta = null;
  let scopeUserId = null;
  let sessionId = null;
  if (authRes.ok) {
    if (isApiRequest) {
      const claims = authRes.value?.data?.claims;
      const sub = claims?.sub;
      user = typeof sub === 'string' && sub ? { id: sub } : null;
      scopeMeta = claims?.app_metadata || null;
      sessionId = typeof claims?.session_id === 'string' ? claims.session_id : null;
    } else {
      user = authRes.value?.data?.user ?? null;
      scopeMeta = user?.app_metadata || null;
    }
  }
  /* Routes also accept a Bearer token, so the scope is read from it too:
     a competition-only account can't step around the cookie check. */
  if (isApiRequest && !user) {
    const bearer = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
    if (bearer) {
      const bearerRes = await withTimeout(
        supabase.auth.getClaims(bearer),
        T_AUTH_API_MS,
        'auth.getClaims.bearer',
      );
      if (bearerRes.ok) {
        scopeMeta = bearerRes.value?.data?.claims?.app_metadata || null;
        scopeUserId = bearerRes.value?.data?.claims?.sub || null;
      }
    }
  }
  const competitionOnly = isCompetitionScoped(scopeMeta);
  const demo = isDemoScoped(scopeMeta);
  scopeUserId = user?.id || scopeUserId;

  /** OAuth / PKCE callback — session is established client-side; do not gate */
  if (pathname === '/auth/callback' || pathname.startsWith('/auth/callback/')) {
    return response;
  }

  if (pathname.startsWith('/api/')) {
    /* Competition-only accounts (access_scope === 'competition') reach only
       the APIs a player needs (src/lib/auth/competition-scope.js). */
    if (competitionOnly && !competitionApiAllowed(pathname)) {
      return NextResponse.json(
        {
          error: 'This account can use competitions only. Join the waitlist for full access.',
          code: 'COMPETITION_SCOPE',
        },
        { status: 403 },
      );
    }
    if (demo) {
      const refused = await demoRefusal(request, pathname, scopeMeta, scopeUserId);
      if (refused) return refused;
    }
    const origin = request.headers.get('origin') || '';
    if (ALLOWED_ORIGINS.some((o) => origin === o)) {
      response.headers.set('Access-Control-Allow-Origin', origin);
    }
    /* The allow-origin header depends on the request Origin, so a shared
       cache must key on it. */
    response.headers.append('Vary', 'Origin');
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.headers.set('Access-Control-Max-Age', '86400');
    if (request.method === 'OPTIONS') {
      return new NextResponse(null, { status: 200, headers: response.headers });
    }

    /* Global API rate limit. Signed-in callers are keyed by verified user id
       (300/min), so a campus or office NAT no longer pools a whole SMIF onto
       one IP bucket. Anonymous callers keep 100/min per IP. Runs after
       the session check, which every /api request already pays for. */
    /* Perf (Nov 2026): the account-lock read does not depend on the rate
       limit, so it starts now and the two run side by side (one wait, not
       two). It is awaited where it always was, below. withTimeout never
       rejects, so leaving it unawaited on a 429 is safe. */
    const apiProfilePromise =
      user && !pathname.startsWith('/api/auth/') ? readLockSeen(supabase, user.id, T_DB_MS) : null;
    const RL_SKIP = [
      '/api/auth/',
      '/api/webhooks/',
      '/api/stripe/webhook',
      '/api/revenuecat/webhook',
      '/api/alpaca/webhook',
      '/api/trading/webhook',
      '/api/mux/webhook',
      '/api/plaid/webhook',
      /* Monitors and Vercel Cron (Bearer-authenticated) are never limited. */
      '/api/health',
      '/api/healthz',
      '/api/readyz',
      '/api/cron/',
      /* Judges share venue Wi-Fi: limited per judge token in the routes. */
      '/api/competitions/judge/',
    ];
    if (!RL_SKIP.some((s) => pathname.startsWith(s))) {
      try {
        const { checkRateLimit, logSecurityEvent } = await import('@/lib/persistent-rate-limit');
        const ip = getClientIp(request) || 'unknown';
        const rlKey = user?.id ? `global:user:${user.id}` : `global:${ip}`;
        const rlLimit = demo ? DEMO_LIMITS.requestsPerMinute : user?.id ? 300 : 100;
        const limited = await withTimeout(
          checkRateLimit(rlKey, rlLimit, 60 * 1000),
          T_RATE_LIMIT_MS,
          'rate-limit',
        );
        /* Fail open: a slow limiter must not stall every API call. */
        if (!limited.ok) warnTimeout(limited, pathname, requestId);
        const result = limited.ok ? limited.value : { allowed: true };

        if (!result.allowed) {
          logSecurityEvent('global_rate_limit_hit', {
            severity: 'warning',
            ip,
            endpoint: pathname,
            details: { key: rlKey, resetAt: result.resetAt.toISOString() },
          }).catch(() => {});

          return NextResponse.json(
            { error: 'Too many requests. Please slow down.', code: 'RATE_LIMITED' },
            {
              status: 429,
              headers: refusalHeaders(response, {
                'Retry-After': String(
                  Math.max(1, Math.ceil((result.resetAt.getTime() - Date.now()) / 1000)),
                ),
                'X-RateLimit-Limit': String(rlLimit),
                'X-RateLimit-Remaining': '0',
              }),
            },
          );
        }
      } catch (err) {
        console.warn('[middleware-rate-limit] error:', err?.message);
      }
    }

    /* Forward the verified user id so withApiGuard can rate-limit per user.
       NextResponse.next() snapshots request headers at construction, so
       rebuild it and carry over the session cookies and CORS headers. */
    if (user?.id) {
      forwardedHeaders.set('x-ezana-uid', user.id);
      const context = await readContext(request.cookies.get(CONTEXT_COOKIE)?.value, {
        userId: user.id,
        sessionId,
      });
      if (context) forwardedHeaders.set(CONTEXT_HEADER, context);
      /* A page left open in another version asks to be reloaded instead of being answered with
         this version's data. Choosing a version and signing in or out are always answered. */
      const drawnIn = request.headers.get(PAGE_CONTEXT_HEADER);
      if (
        isContext(drawnIn) &&
        drawnIn !== (context || DEFAULT_CONTEXT) &&
        pathname !== '/api/app-context' &&
        !pathname.startsWith('/api/auth/')
      )
        return NextResponse.json(
          { error: 'You are now using another version of Ezana.', code: 'context_changed' },
          { status: 409, headers: refusalHeaders(response) },
        );
      response = nextWith(response, forwardedHeaders);
    }

    /* Nothing private is answered until the account is known not to be locked. "Locked" and
       "could not check" are different answers, and only the first signs anyone out. */
    const refuseLock = (state) => {
      const { status, body } = LOCK_REFUSAL[state];
      return NextResponse.json(body, {
        status,
        headers: refusalHeaders(response, status === 503 ? { 'Retry-After': '10' } : {}),
      });
    };
    if (apiProfilePromise) {
      const { state: lock, seen } = await apiProfilePromise;
      if (lock === 'locked') {
        const apiResponse = refuseLock('locked');
        await signOutOn(request, apiResponse, pathname, requestId);
        return apiResponse;
      }
      if (lock === 'active') {
        /* No profile seen: the route checks for itself (account-lock.js). */
        if (seen) {
          forwardedHeaders.set(ACCOUNT_HEADER, user.id);
          response = nextWith(response, forwardedHeaders);
        }
      } else {
        console.warn('[middleware] account lock not checked', requestId, pathname);
        if (!isPublicRead(request.method, pathname)) return refuseLock('unknown');
      }
    } else if (authUnknown && hasSession && !pathname.startsWith('/api/auth/')) {
      /* A session cookie that could not be read: the same rule. */
      if (!RL_SKIP.some((s) => pathname.startsWith(s)) && !isPublicRead(request.method, pathname))
        return refuseLock('unknown');
    }

    return response;
  }

  /* A demo account (src/lib/auth/demo-scope.js): it ends on its date, and a page that is not part
     of the demo says so. Its own pages (/demo/...) always open. */
  if (user && demo && pathname !== '/demo' && !pathname.startsWith('/demo/')) {
    const ended = demoOver(scopeMeta);
    if (ended || !demoPageAllowed(pathname, user.id)) {
      const url = request.nextUrl.clone();
      url.pathname = ended ? DEMO_ENDED_PAGE : DEMO_CLOSED_PAGE;
      url.search = '';
      const go = NextResponse.redirect(url);
      if (ended) await signOutOn(request, go, pathname, requestId);
      return go;
    }
  }

  /* The active application context (src/lib/app-context/core.js): what this session chose, never
     what the account is allowed to be. Until Dec 27 2026 an organization member was sent from
     /home to Team Hub whatever door they had used, and a session with no recorded choice was
     shown the Partner app. */
  let context = null;
  /* A session that still owes its second step goes to the code page before anything else is read:
     the database shows it nothing, its own profile and memberships included (docs/security/sql/7).
     The later gate stays as it was. */
  const owesSecondStep =
    MFA_ENFORCED &&
    Boolean(user) &&
    hasSecondFactor(user) &&
    (await assurance({ supabase }).catch(() => ({ aal: null }))).aal !== 'aal2';
  if (
    owesSecondStep &&
    !pathname.startsWith('/auth') &&
    pathname !== '/trading' &&
    pathname !== '/trading/mock' &&
    (contextForPath(pathname) ||
      matchesRoutePrefix(pathname, PARTNER_DASHBOARD_ROUTES) ||
      (matchesRoutePrefix(pathname, USER_DASHBOARD_ROUTES) &&
        !matchesRoutePrefix(pathname, PUBLIC_ROUTE_EXCEPTIONS)))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/mfa';
    url.search = '';
    url.searchParams.set('redirect', pathname + (request.nextUrl.search || ''));
    return NextResponse.redirect(url);
  }
  if (user) {
    const sess = await withTimeout(supabase.auth.getSession(), T_DB_MS, 'auth.getSession.context');
    const session = sess.ok ? sess.value?.data?.session : null;
    const ids = { userId: user.id, sessionId: sessionIdFromAccessToken(session?.access_token) };
    context = await readContext(request.cookies.get(CONTEXT_COOKIE)?.value, ids);
    const inApp =
      matchesRoutePrefix(pathname, USER_DASHBOARD_ROUTES) || Boolean(contextForPath(pathname));
    if (!context && inApp && !competitionOnly && !owesSecondStep) {
      context = await firstContext(supabase, user, pathname);
      const value = context ? await signContext({ context, ...ids }) : null;
      if (value) response.cookies.set(CONTEXT_COOKIE, value, contextCookieOptions);
    }
    if (context) {
      forwardedHeaders.set(CONTEXT_HEADER, context);
      response = nextWith(response, forwardedHeaders);
    }
  }

  /* Perf (Nov 2026): on /home the profile gate read below starts here, beside the context. */
  const homeProfileGatePromise =
    user && pathname === '/home'
      ? withTimeout(
          supabase
            .from('profiles')
            .select(
              'email_verified, deleted_at, deletion_scheduled_for, is_disabled, investor_questionnaire_completed',
            )
            .eq('id', user.id)
            .maybeSingle(),
          T_DB_MS,
          'profiles.gates',
        )
      : null;

  if (pathname === '/auth/verify-email' && !user) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/signin';
    url.searchParams.set('redirect', '/auth/verify-email');
    return NextResponse.redirect(url);
  }

  const onPartnerProtectedRoute = matchesRoutePrefix(pathname, PARTNER_DASHBOARD_ROUTES);
  const onUserProtectedRoute =
    matchesRoutePrefix(pathname, USER_DASHBOARD_ROUTES) &&
    !matchesRoutePrefix(pathname, PUBLIC_ROUTE_EXCEPTIONS);

  /** Trading landing + paper trading — public (no sign-in required to view CTA / mock) */
  const isTradingPublicPath = pathname === '/trading' || pathname === '/trading/mock';

  /* Competition-only accounts never enter the rest of the app: every
     protected page sends them to the full-access explainer. */
  if (
    user &&
    competitionOnly &&
    (onUserProtectedRoute || onPartnerProtectedRoute || isTradingPublicPath) &&
    !competitionPageAllowed(pathname)
  ) {
    const url = request.nextUrl.clone();
    url.pathname = COMPETITION_FULL_ACCESS_PAGE;
    url.search = '';
    return NextResponse.redirect(url);
  }

  /** Disabled users land here; may arrive logged out after middleware sign-out + redirect. */
  if (pathname === '/account-locked') {
    return response;
  }

  /** Marketing pricing + Stripe checkout — public */
  if (
    pathname === '/pricing' ||
    pathname.startsWith('/pricing/') ||
    pathname === '/subscribe' ||
    pathname.startsWith('/subscribe/')
  ) {
    return response;
  }

  /* QA PAR-9: the current partner sign-in card (lockout, ?redirect), not the
     legacy /auth/partner-login page. */
  if (onPartnerProtectedRoute && !user) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/partner/signin';
    url.search = '';
    url.searchParams.set('redirect', pathname);
    if (authUnknown) url.searchParams.set('reason', 'timeout');
    return NextResponse.redirect(url);
  }

  if (onUserProtectedRoute && !user && !isTradingPublicPath) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.startsWith('/org-') ? '/auth/org-login' : '/auth/signin';
    url.search = '';
    url.searchParams.set('redirect', pathname);
    if (authUnknown) url.searchParams.set('reason', 'timeout');
    return NextResponse.redirect(url);
  }

  /** Dashboard / partner / trading (under USER_DASHBOARD_ROUTES): account lock, then verification + deletion */
  let profileGate = null;
  if (user && (onPartnerProtectedRoute || onUserProtectedRoute)) {
    profileGate = homeProfileGatePromise
      ? await homeProfileGatePromise
      : await withTimeout(
          supabase
            .from('profiles')
            .select(
              'email_verified, deleted_at, deletion_scheduled_for, is_disabled, investor_questionnaire_completed',
            )
            .eq('id', user.id)
            .maybeSingle(),
          T_DB_MS,
          'profiles.gates',
        );
    /* A private page is not shown until the account is known not to be locked. One more try,
       then "try again" (503): not a redirect, a sign-out or a guess. */
    if (lockState(profileGate) === 'unknown') {
      warnTimeout(profileGate, pathname, requestId);
      const lock = await readLock(supabase, user.id, T_DB_MS);
      if (lock === 'unknown') return unavailablePage(response);
      profileGate =
        lock === 'locked' ? { ok: true, value: { data: { is_disabled: true } } } : { ok: false };
    }
  }
  if (profileGate?.ok) {
    const profile = profileGate.value?.data ?? null;

    if (profile?.is_disabled === true) {
      const url = request.nextUrl.clone();
      url.pathname = demo ? DEMO_ENDED_PAGE : '/account-locked';
      url.search = '';
      const redirectResponse = NextResponse.redirect(url);
      await signOutOn(request, redirectResponse, pathname, requestId);
      return redirectResponse;
    }

    // First-time users must complete the investor questionnaire before accessing the platform.
    const isOnboardingPage = pathname === '/onboarding' || pathname.startsWith('/onboarding');
    const isAuthPage = pathname.startsWith('/auth');
    const isApiRoute = pathname.startsWith('/api');
    const isPublicRoute =
      pathname === '/' ||
      pathname === '/waitlist' ||
      pathname.startsWith('/select-plan') ||
      matchesRoutePrefix(pathname, PUBLIC_ROUTE_EXCEPTIONS);

    // Org (university) routes are gated too: /onboarding detects org
    // membership and shows the role questionnaire (OrgQuestionnaire), not the
    // consumer one. Before, org routes were exempt, so members who signed in
    // through the org login (which lands on /org-team-hub) never saw it.
    // Reuses the `profile` already fetched above (no second query).

    if (
      user &&
      !isOnboardingPage &&
      !isAuthPage &&
      !isApiRoute &&
      !isPublicRoute &&
      !pathname.startsWith('/settings') &&
      profile &&
      profile.investor_questionnaire_completed !== true
    ) {
      return NextResponse.redirect(new URL('/onboarding', request.url));
    }

    if (!isTradingPublicPath) {
      if (profile?.email_verified !== true) {
        const url = request.nextUrl.clone();
        url.pathname = '/auth/verify-email';
        url.search = '';
        url.searchParams.set('redirect', pathname); // where the page goes once the address is confirmed
        return NextResponse.redirect(url);
      }

      if (profile?.deleted_at && profile?.deletion_scheduled_for) {
        const scheduledFor = new Date(profile.deletion_scheduled_for);
        if (scheduledFor < new Date()) {
          const url = request.nextUrl.clone();
          url.pathname = '/auth/signin';
          url.search = '';
          url.searchParams.set('reason', 'account_deleted');
          const redirectResponse = NextResponse.redirect(url);
          await signOutOn(request, redirectResponse, pathname, requestId);
          return redirectResponse;
        }
      }
    }
  }

  /* After the account gates, so a locked or unverified account never gets this far. The cookie
     goes with the redirect, or a first choice would be made again on the next page. */
  const decision = user ? pageDecision(pathname, context, request.nextUrl.search) : null;
  if (decision) {
    const go = NextResponse.redirect(new URL(decision.redirect, request.url));
    response.cookies.getAll().forEach((c) => go.cookies.set(c));
    return go;
  }

  // ── MFA gate — second factor across all app versions ──
  // Enrollment is OPTIONAL by default (MFA_REQUIRE_ENROLLMENT=false); users who have
  // enrolled are still challenged to aal2 when MFA_ENFORCED is on.
  // Runs after the disabled / onboarding / email-verified gates above. Covers
  // consumer + partner protected routes AND org routes (/org-trading is not in
  // the dashboard-route lists, so it is included explicitly here). The MFA
  // pages themselves are exempt so the user is never trapped.
  const isMfaPage = pathname === '/auth/mfa' || pathname === '/auth/mfa-setup';
  const onOrgRoute = pathname.startsWith('/org-team-hub') || pathname.startsWith('/org-trading');

  if (
    MFA_ENFORCED &&
    user &&
    (onUserProtectedRoute || onPartnerProtectedRoute || onOrgRoute) &&
    !isMfaPage &&
    !isTradingPublicPath &&
    !pathname.startsWith('/auth') &&
    !pathname.startsWith('/api')
  ) {
    const aalRes = await withTimeout(
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      T_DB_MS,
      'mfa.aal',
    );
    /* Fail closed: an unknown assurance level never skips the second
       factor. The MFA page itself is exempt above, so this cannot loop. */
    if (!aalRes.ok) {
      warnTimeout(aalRes, pathname, requestId);
      const url = request.nextUrl.clone();
      url.pathname = '/auth/mfa';
      url.search = '';
      url.searchParams.set('redirect', pathname);
      return NextResponse.redirect(url);
    }
    try {
      const aal = aalRes.value?.data;
      if (aal) {
        // Has a verified factor but hasn't stepped up this session → challenge.
        if (aal.currentLevel !== 'aal2' && aal.nextLevel === 'aal2') {
          const url = request.nextUrl.clone();
          url.pathname = '/auth/mfa';
          url.search = '';
          url.searchParams.set('redirect', pathname);
          return NextResponse.redirect(url);
        }
        // No verified factor → only force enrollment when explicitly required.
        // Default (MFA_REQUIRE_ENROLLMENT=false): MFA is optional, so skip the gate and
        // let the user proceed without a factor.
        if (MFA_REQUIRE_ENROLLMENT && aal.currentLevel === 'aal1' && aal.nextLevel === 'aal1') {
          const url = request.nextUrl.clone();
          url.pathname = '/auth/mfa-setup';
          url.search = '';
          url.searchParams.set('redirect', pathname);
          return NextResponse.redirect(url);
        }
      }
    } catch (e) {
      // Fail open on a transient AAL error so the app is never hard-locked.
      console.warn('[middleware-mfa] AAL check failed:', e?.message);
    }
  }

  return response;
}

export const config = {
  /* The first pattern skips static image files. The second makes every /api
     path run this middleware whatever its last segment looks like: without
     it, /api/<route>/<id>.png skipped the middleware, so the client could
     send its own x-ezana-uid (a fresh rate-limit bucket per request) and
     skip the global limit and the account-lock check. */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    '/api/:path*',
  ],
};
