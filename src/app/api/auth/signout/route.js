import { NextResponse } from 'next/server';
import { CONTEXT_COOKIE } from '@/lib/app-context/core';
import { ORG_COOKIE } from '@/lib/org-trading-server';
import { createServerClient } from '@supabase/ssr';
import { safeInternalPath } from '@/lib/sanitize';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Authoritative sign-out. Clears the Supabase SSR session cookie ON the response
 * and redirects to the login chooser (/auth/login).
 *
 * Why server-side: the browser client's signOut() makes a network revocation
 * call that can hang or fail — leaving the httpOnly-style auth cookie in place,
 * so the user appears "logged out" but is still authenticated (and gets dropped
 * straight back in when they pick a portal). Doing it here, with the same
 * request.cookies → response.cookies pattern the middleware uses, guarantees the
 * cookie is expired before the browser reloads, so getUser() then returns null.
 *
 * Handles GET (navigation) and POST. The two forms on /auth/continue POST where to go next: `to`
 * (signin or signup), `next` and `ref`. They are plain forms on purpose: Next.js 14 has unpatched ways
 * to stall a server through Server Actions, which an app without any does not have. Do not add one
 * before the framework upgrade (npm run test:security-invariants). Works for every app version — regular
 * users, university orgs (both use the global Navbar) and partners.
 */
function handleSignOut(request, dest = '/auth/login') {
  const response = NextResponse.redirect(new URL(dest, request.url), { status: 303 });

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

  /* The next person to sign in on this browser starts with no environment or organization. */
  for (const name of [CONTEXT_COOKIE, 'ez_portal', ORG_COOKIE])
    response.cookies.set(name, '', { path: '/', maxAge: 0 });

  // `scope: 'local'` clears this browser's session without depending on a
  // network revocation round-trip, so the cookie is always cleared.
  return supabase.auth
    .signOut({ scope: 'local' })
    .catch(() => {})
    .then(() => response);
}

export async function GET(request) {
  return handleSignOut(request);
}

/** Where a form asks to go: our own sign-in or sign-up page, whatever it sent. */
function destination(form) {
  const to = form.get('to');
  if (to !== 'signin' && to !== 'signup') return undefined;
  const params = new URLSearchParams({
    redirect: safeInternalPath(form.get('next') || '', '/home'),
  });
  const ref = String(form.get('ref') || '').trim();
  if (to === 'signup' && /^[A-Za-z0-9]{1,16}$/.test(ref)) params.set('ref', ref.toUpperCase());
  return `/auth/${to}?${params}`;
}

export async function POST(request) {
  const isForm = /^application\/x-www-form-urlencoded/i.test(
    request.headers.get('content-type') || '',
  );
  const small = Number(request.headers.get('content-length') || 0) <= 4096;
  const body = isForm && small ? await request.text().catch(() => '') : '';
  return handleSignOut(request, destination(new URLSearchParams(body.slice(0, 4096))));
}
