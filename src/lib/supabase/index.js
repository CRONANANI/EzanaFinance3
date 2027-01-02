/**
 * Canonical Supabase client surface for API routes.
 *
 * This module replaced the five legacy entry points that grew up over time
 * (auth-helpers.js, supabase-server.js, supabase-service-role.js,
 * plaid.js's supabaseAdmin export). Those modules are gone; every server-side
 * consumer imports from '@/lib/supabase'.
 *
 * The surface is three primitives plus two compatibility helpers:
 *
 *   getAdminClient()      — singleton service-role client (bypasses RLS)
 *   getUserClient()       — cookie-scoped client for the current request
 *   requireUser(request)  — authenticate or throw 401; returns { user, client }
 *   getCurrentUser(req)   — user or null, never throws (alias: getAuthUser)
 *   getAuthContext(req)   — { user, supabase } or { null, null }, never throws
 *
 * Usage in a route:
 *
 *   import { requireUser, getAdminClient } from '@/lib/supabase';
 *
 *   export async function GET(request) {
 *     const { user, client } = await requireUser(request);
 *     // user-scoped query with RLS:
 *     const { data } = await client.from('foo').select('*');
 *     // service-role query (bypasses RLS):
 *     const admin = getAdminClient();
 *     ...
 *   }
 */

import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';
import { mfaRequired } from '../auth/assurance.js';
import { accountState, LOCK_REFUSAL } from '../auth/account-lock.js';
import { getServerSupabase as _getServerSupabase } from './server';

/**
 * True when the service-role client can be created (URL + service key set).
 * Use in API routes to return a clear 503 instead of an opaque error when
 * the deployment is missing configuration.
 */
export function isServerSupabaseConfigured() {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Returns the singleton service-role Supabase client (bypasses RLS).
 * Throws if NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY are missing.
 */
export function getAdminClient() {
  return _getServerSupabase();
}

/**
 * Module-scope stand-in for getAdminClient(): the service-role client is
 * created on first use, not at import. A route module that keeps
 * `const admin = getLazyAdminClient()` at the top level still loads when
 * SUPABASE_SERVICE_ROLE_KEY is missing, and the error surfaces inside the
 * handler (its try/catch → JSON 500/503) instead of failing the module load.
 * Same authorization rules as getAdminClient(): it bypasses RLS.
 */
export function getLazyAdminClient() {
  let client = null;
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (!client) client = getAdminClient();
        const value = client[prop];
        return typeof value === 'function' ? value.bind(client) : value;
      },
    },
  );
}

/**
 * Returns a cookie-scoped Supabase client bound to the current request's
 * auth context (App Router API routes / server components). Use for
 * user-scoped CRUD where RLS enforces ownership.
 */
export function getUserClient() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            try {
              cookieStore.set(name, value, options);
            } catch {
              /* ignore — read-only context (e.g. server component render) */
            }
          });
        },
      },
    },
  );
}

// ── request-scoped auth helpers ────────────────────────────────────────────

function extractBearerToken(request) {
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length);
  }
  return null;
}

function buildBearerClient(token) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
}

function buildCookieClient(request) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        get: (name) => request.cookies.get(name)?.value,
        set: () => {},
        remove: () => {},
      },
    },
  );
}

/**
 * Return `{ user, supabase }` where `supabase` is a Supabase client bound to
 * the caller's auth context (bearer token first, then cookie session). RLS
 * policies on the target tables enforce ownership; no service-role key is
 * required. Returns `{ user: null, supabase: null }` if unauthenticated.
 */
export async function getAuthContext(request) {
  try {
    const token = extractBearerToken(request);
    if (token) {
      const supabase = buildBearerClient(token);
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (!error && user) return { user, supabase, accessToken: token };
    }

    const supabase = buildCookieClient(request);
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (!error && user) return { user, supabase };

    return { user: null, supabase: null };
  } catch {
    return { user: null, supabase: null };
  }
}

/* A session that still owes its second step is not signed in yet: the account's data stays
   closed until the code is entered, on every route. The few routes that run before the code
   (finishing sign-in) say so with { beforeSecondStep: true }.
   A locked account, or one whose lock could not be checked, is refused too: `blocked` says which
   ('locked' or 'unknown'), so a caller can tell "no" from "not now". */
export async function getSignedInContext(request, { beforeSecondStep = false } = {}) {
  const ctx = await getAuthContext(request);
  if (ctx.user && !beforeSecondStep && (await mfaRequired(ctx)))
    return { user: null, supabase: null };
  if (ctx.user) {
    const state = await accountState(request, ctx.user.id, getAdminClient);
    if (state !== 'active') return { user: null, supabase: null, blocked: state };
  }
  return ctx;
}

/**
 * Returns the Supabase auth user for the request (bearer token or cookie
 * session), or null. Never throws. Use when the handler only needs the user
 * id and talks to the DB via getAdminClient().
 */
export async function getAuthUser(request, options) {
  const { user } = await getSignedInContext(request, options);
  return user;
}

/**
 * Authenticate the request via bearer token or cookie session. Returns
 * `{ user, client }` where `client` is bound to that user's JWT.
 * Throws `Error('Unauthorized')` (with `.status = 401`) if the request is
 * not authenticated — callers should let this bubble to a 401 handler or
 * catch it explicitly.
 */
export async function requireUser(request, options) {
  const { user, supabase, blocked } = await getSignedInContext(request, options);
  if (blocked) {
    const { status, body } = LOCK_REFUSAL[blocked];
    throw Object.assign(new Error(body.error), { status, code: body.code });
  }
  if (!user || !supabase) {
    const err = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return { user, client: supabase };
}

/**
 * Lower-level helper for handlers that only need the user id (and will
 * talk to the DB via getAdminClient). Returns the Supabase auth user or
 * null — does NOT throw on missing auth.
 */
export async function getCurrentUser(request, options) {
  return getAuthUser(request, options);
}

/**
 * The signed-in user of a page (a server component has no request of its own), by the same rules
 * as a route: second step, locked account. Null for a visitor. `getCurrentUser()` without a
 * request is always null.
 */
export async function getPageUser() {
  return getAuthUser({ headers: headers(), cookies: cookies() });
}

export { _getServerSupabase as getServerSupabase };
