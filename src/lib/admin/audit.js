/**
 * The administrative audit trail. SERVER ONLY.
 *
 * Two different facts, never mixed: whether the caller was allowed (authorization), and what
 * then happened (outcome). Rows go to `security_audit_log`:
 *   admin_denied    refused; nothing ran
 *   admin_started   a sensitive operation is about to run (it does not run if this row fails)
 *   admin_read      personal information was shown
 *   admin_action    it succeeded
 *   admin_failed    it was allowed and did not succeed
 *
 * Only ids, names and short codes are written. No request body, no message text, no email
 * address, no token, no key, no research and no holding ever reaches this file's output.
 */
import { getAdminClient } from '@/lib/supabase';
import { getClientIp } from '@/lib/client-ip';
import { isValidUuid } from '@/lib/uuid';
import { requestContext } from '@/lib/app-context/server';

const SAFE_VALUE = /^[A-Za-z0-9][A-Za-z0-9 ._:/-]{0,79}$/;
const NEVER = /token|secret|password|cookie|email|authorization|key$|note|body|content|message/i;

/** Short codes and ids only; anything else is dropped rather than trimmed. */
export function safeDetails(details = {}) {
  const out = {};
  for (const [k, v] of Object.entries(details || {}).slice(0, 12)) {
    if (NEVER.test(k)) continue;
    if (typeof v === 'boolean' || Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'string' && SAFE_VALUE.test(v)) out[k] = v;
  }
  return out;
}

async function row(event, { request, id, op, actor, identity, aal, target, result }) {
  const targetId = target?.id == null ? null : String(target.id);
  return {
    event_type: event,
    severity: event === 'admin_denied' || op.kind === 'sensitive' ? 'warning' : 'info',
    actor_id: actor?.userId || null,
    target_id: isValidUuid(targetId) ? targetId : null,
    ip_address: getClientIp(request) || null,
    endpoint: op.route,
    details: {
      ...safeDetails(target?.details),
      operation: id,
      capability: op.capability,
      method: op.method,
      actor_type: actor?.service ? 'service' : 'user',
      ...(actor?.service ? { service: actor.service } : {}),
      role: identity?.role || null,
      authority: identity?.source || null,
      session_level: aal || null,
      resource_type: target?.type || op.resource,
      resource_id: targetId && SAFE_VALUE.test(targetId) ? targetId : null,
      organization_id: isValidUuid(target?.organizationId) ? target.organizationId : null,
      context: await requestContext(),
      request_id: request.headers.get('x-request-id') || null,
      authorization: event === 'admin_denied' ? 'denied' : 'granted',
      outcome: {
        admin_denied: 'not_run',
        admin_started: 'started',
        admin_read: 'succeeded',
        admin_action: 'succeeded',
        admin_failed: 'failed',
      }[event],
      reason: result?.reason && SAFE_VALUE.test(result.reason) ? result.reason : null,
      status: result?.status ?? null,
    },
  };
}

/** @returns {Promise<boolean>} whether the row was stored */
export async function writeAudit(event, entry) {
  try {
    const { error } = await getAdminClient()
      .from('security_audit_log')
      .insert(await row(event, entry));
    if (error) throw new Error(error.code || error.message);
    return true;
  } catch (e) {
    /* The server log is the second copy when the table cannot be written. */
    console.error('[admin-audit] not stored', event, entry.id, entry.actor?.userId, e?.message);
    return false;
  }
}
