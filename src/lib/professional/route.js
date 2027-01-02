import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { Refused } from './server';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

/** A route of the professional profile: signed in, never cached, and only its own words in an error. */
export function professionalRoute(fn, options) {
  return withApiGuard(
    async (request, user, context) => {
      try {
        const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
          ? await request.json().catch(() => ({}))
          : null;
        if (body && (typeof body !== 'object' || Array.isArray(body)))
          throw new Refused('Bad request.');
        const out = await fn({ request, user, body, params: context?.params || {} });
        return NextResponse.json(out ?? { ok: true }, { headers: PRIVATE });
      } catch (e) {
        if (e instanceof Refused)
          return NextResponse.json({ error: e.message }, { status: e.status, headers: PRIVATE });
        console.error('professional route', e?.message);
        return NextResponse.json(
          { error: 'That did not work. Please try again.' },
          { status: 500, headers: PRIVATE },
        );
      }
    },
    { requireAuth: true, ...options },
  );
}
