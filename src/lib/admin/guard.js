/**
 * The one way into an administrative operation. SERVER ONLY.
 *
 *   export const POST = withAdmin('waitlist.approve', async (request, { user, params, audit }) => …)
 *
 * In order: rate limit, caller (a person, or a named service where the operation allows one),
 * cross-site check, locked account, capability, second step, audit, then the handler. Refusals
 * look the same whatever is missing. The handler names what it touched with audit.target(); the
 * result is recorded after it finishes, from its real status.
 *
 * Failure rules: if the role table cannot be read, access is refused (503). If the start of a
 * sensitive operation cannot be recorded, it does not run (503). If the result cannot be
 * recorded afterwards, the work stands, the start row remains and the server log has the rest.
 */
import { NextResponse } from 'next/server';
import { getAdminClient, getAuthContext } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { isCrossSite } from '@/lib/security/same-origin';
import { assurance, mfaRequired } from '@/lib/auth/assurance';
import { ADMIN_OPERATIONS } from './operations';
import { adminIdentity, can } from './identity';
import { serviceCaller } from './service';
import { writeAudit } from './audit';

export const STEP_UP_MS = 60 * 60 * 1000;

const no = (status, error, code) =>
  NextResponse.json(
    { ok: false, error, code },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );

/** What the second step rules say about this caller, or null when they are met. */
async function secondStep(ctx, op) {
  if (await mfaRequired(ctx)) return { status: 401, error: 'mfa_required', code: 'mfa_required' };
  const enforced = process.env.ADMIN_MFA_ENFORCED === 'true' || op.mfa === 'always';
  if (!enforced) return null;
  const { aal, secondStepAt } = await assurance(ctx);
  if (aal !== 'aal2')
    return {
      status: 403,
      error: 'Set up two-step sign-in in Settings to use this admin tool.',
      code: 'mfa_enrollment_required',
    };
  if (op.kind === 'sensitive' && !(secondStepAt && Date.now() - secondStepAt < STEP_UP_MS))
    return { status: 401, error: 'mfa_required', code: 'mfa_step_up' };
  return null;
}

export function withAdmin(id, handler) {
  const op = ADMIN_OPERATIONS[id];
  if (!op) throw new Error(`Unknown admin operation: ${id}`);

  const run = async (request, _user, routeContext) => {
    const params = (await routeContext?.params) || {};
    const service = op.services ? serviceCaller(request, op.services) : null;
    let actor = service ? { service } : null;
    let user = null;
    let identity = null;
    let aal = null;

    if (!actor && op.servicesOnly) return no(401, 'Unauthorized', 'unauthorized');
    if (!actor) {
      const ctx = await getAuthContext(request);
      user = ctx.user;
      if (!user) return no(401, 'Unauthorized', 'unauthorized');
      actor = { userId: user.id };
      aal = (await assurance(ctx)).aal;
      const entry = { request, id, op, actor, aal };
      const refuse = async (reason, res) => {
        await writeAudit('admin_denied', { ...entry, identity, result: { reason } });
        return res;
      };

      if (isCrossSite(request)) return refuse('cross_site', no(403, 'Forbidden', 'forbidden'));
      const [who, profile] = await Promise.all([
        adminIdentity(user),
        getAdminClient().from('profiles').select('is_disabled').eq('id', user.id).maybeSingle(),
      ]);
      identity = who;
      if (identity.source === 'unavailable' || profile.error)
        return no(503, 'Admin access could not be checked. Please try again.', 'unavailable');
      if (profile.data?.is_disabled === true)
        return refuse('account_locked', no(403, 'Forbidden', 'forbidden'));
      if (!can(identity, op.capability)) {
        /* A page asking "may I show this?" is not an attempt. */
        const res = op.hide
          ? NextResponse.json({ error: 'Not found' }, { status: 404 })
          : no(403, 'Forbidden', 'forbidden');
        return op.method === 'OPTIONS' ? res : refuse('missing_capability', res);
      }
      const step = await secondStep(ctx, op);
      if (step) return refuse(step.code, no(step.status, step.error, step.code));
    }

    const target = { type: op.resource, id: params.id ?? null, organizationId: null, details: {} };
    const result = { reason: null };
    const audit = {
      /** What was acted on. `details` takes ids, numbers and short codes only. */
      target(tid, { type, organizationId, ...details } = {}) {
        if (tid != null) target.id = tid;
        if (type) target.type = type;
        if (organizationId) target.organizationId = organizationId;
        Object.assign(target.details, details);
      },
      /** A short code for why it did not succeed. */
      reason(code) {
        result.reason = code;
      },
    };
    const entry = { request, id, op, actor, identity, aal, target, result };

    if (op.kind === 'sensitive' && !(await writeAudit('admin_started', entry)))
      return no(503, 'This action could not be recorded, so it was not run.', 'audit_unavailable');

    let res;
    try {
      res = await handler(request, { user, actor, identity, params, audit });
    } catch (e) {
      console.error(`[admin] ${id} failed`, e?.message);
      result.reason ||= 'exception';
      res = no(500, 'Something went wrong. Please try again.', 'error');
    }
    result.status = res.status;
    const failed = res.status >= 400;
    if (failed) result.reason ||= `http_${res.status}`;
    if (op.kind !== 'read') await writeAudit(failed ? 'admin_failed' : 'admin_action', entry);
    else if (op.auditRead && !failed) await writeAudit('admin_read', entry);
    return res;
  };

  const guarded = withApiGuard(run, { requireAuth: false, strict: op.kind === 'sensitive' });
  guarded.adminOperation = id;
  return guarded;
}

/** Operator details on a health check: a person who may, or the uptime monitor. Never refuses
    the request itself, so nothing is recorded. */
export async function isOperator(request) {
  if (serviceCaller(request, ['cron', 'monitor'])) return true;
  const ctx = await getAuthContext(request);
  const { user } = ctx;
  if (!user || (await mfaRequired(ctx))) return false;
  if (process.env.ADMIN_MFA_ENFORCED === 'true' && (await assurance(ctx)).aal !== 'aal2')
    return false;
  return can(await adminIdentity(user), 'console.access');
}
