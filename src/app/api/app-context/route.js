/**
 * The active application context (src/lib/app-context/core.js).
 *
 * GET  -> { context, environments: [{ id, label, icon }], organizations, organizationId }
 *         Checked against partner status and membership now. If the account can no longer open
 *         the environment it was using, the session falls back to Personal and says so.
 * POST { context, organizationId? } -> { ok, context, home } | 403 | 409 choose_organization
 *         Used by every sign-in door and by the switcher. The account must be allowed there;
 *         the choice grants nothing. Roles are never written.
 *
 * It answers before a second factor on purpose: a door is chosen at sign-in, before the code
 * is entered, and the reply holds nothing but the choice. GET, which lists organizations,
 * waits for the second factor.
 */
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getAdminClient, getAuthContext } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { mfaRequired } from '@/lib/auth/assurance';
import { isCrossSite } from '@/lib/security/same-origin';
import { sessionIdFromAccessToken } from '@/lib/auth/session-signing';
import { ORG_COOKIE, readPreferredOrgId } from '@/lib/org-trading-server';
import { logSecurityEvent } from '@/lib/security-audit';
import { getClientIp } from '@/lib/client-ip';
import { isValidUuid } from '@/lib/uuid';
import {
  CONTEXT_COOKIE,
  CONTEXT_META,
  CONTEXTS,
  homeFor,
  isContext,
  resolveContext,
} from '@/lib/app-context/core';
import { contextCookieOptions, readContext, signContext } from '@/lib/app-context/token';
import { environmentsFor } from '@/lib/app-context/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const json = (body, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

async function caller(request) {
  const ctx = await getAuthContext(request);
  if (!ctx?.user) return null;
  const token =
    ctx.accessToken || (await ctx.supabase.auth.getSession()).data?.session?.access_token;
  return { ctx, user: ctx.user, sessionId: sessionIdFromAccessToken(token) };
}

async function remember(res, context, { user, sessionId }) {
  const value = await signContext({ context, userId: user.id, sessionId });
  if (!value) return false;
  res.cookies.set(CONTEXT_COOKIE, value, contextCookieOptions);
  return true;
}

const currentOrg = async (organizations) => {
  const preferred = await readPreferredOrgId();
  return (organizations.find((o) => o.id === preferred) || organizations[0])?.id || null;
};

export const GET = withApiGuard(
  async (request) => {
    const me = await caller(request);
    if (!me) return json({ error: 'Unauthorized' }, 401);
    if (await mfaRequired(me.ctx)) return json({ error: 'mfa_required' }, 401);
    const { allowed, organizations } = await environmentsFor(getAdminClient(), me.user);
    const requested = await readContext((await cookies()).get(CONTEXT_COOKIE)?.value, {
      userId: me.user.id,
      sessionId: me.sessionId,
    });
    const context = resolveContext({ requested, allowed });
    const res = json({
      context,
      environments: CONTEXTS.filter((c) => allowed[c]).map((id) => ({
        id,
        label: CONTEXT_META[id].label,
        icon: CONTEXT_META[id].icon,
      })),
      organizations,
      organizationId: context === 'org' ? await currentOrg(organizations) : null,
    });
    if (requested && requested !== context) await remember(res, context, me);
    return res;
  },
  { requireAuth: false },
);

export const POST = withApiGuard(
  async (request) => {
    /* Another site must not be able to change which version a reader is using. */
    if (isCrossSite(request)) return json({ error: 'Forbidden' }, 403);
    const me = await caller(request);
    if (!me) return json({ error: 'Unauthorized' }, 401);
    const body = await request.json().catch(() => ({}));
    const context = body?.context;
    if (!isContext(context)) return json({ error: 'Unknown environment.' }, 400);

    let organizationId = null;
    if (context !== 'member') {
      const { allowed, organizations } = await environmentsFor(getAdminClient(), me.user);
      const asked = body?.organizationId;
      const known = !asked || (isValidUuid(asked) && organizations.some((o) => o.id === asked));
      if (!allowed[context] || (context === 'org' && !known)) {
        await logSecurityEvent('app_context_denied', {
          actorId: me.user.id,
          ip: getClientIp(request),
          details: { context, organization: isValidUuid(asked) ? asked : null },
        });
        return json(
          {
            error:
              context === 'partner'
                ? 'This account is not registered as a partner.'
                : 'This account is not a member of that organization.',
            code: 'not_allowed',
          },
          403,
        );
      }
      if (context === 'org') {
        const preferred = await readPreferredOrgId();
        organizationId =
          asked ||
          organizations.find((o) => o.id === preferred)?.id ||
          (organizations.length === 1 ? organizations[0].id : null);
        /* Several organizations and none chosen: the reader picks, never the server. */
        if (!organizationId) return json({ code: 'choose_organization', organizations }, 409);
      }
    }
    const res = json({ ok: true, context, home: homeFor(context) });
    if (!(await remember(res, context, me)))
      return json({ error: 'Could not start this session. Please sign in again.' }, 503);
    if (organizationId)
      res.cookies.set(ORG_COOKIE, organizationId, {
        ...contextCookieOptions,
        maxAge: 60 * 60 * 24 * 365,
      });
    return res;
  },
  { requireAuth: false },
);
