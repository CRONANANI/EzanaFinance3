import { getAdminClient } from '@/lib/supabase';
import { getClientIp } from '@/lib/client-ip';

/** Sign-in and context events. Administrative ones go through src/lib/admin/audit.js. */
export async function logSecurityEvent(eventType, { actorId, targetId, ip, details } = {}) {
  try {
    const admin = getAdminClient();
    await admin.from('security_audit_log').insert({
      event_type: eventType,
      actor_id: actorId || null,
      target_id: targetId || null,
      ip_address: ip || null,
      details: details || {},
    });
  } catch (e) {
    console.error('[security-audit] failed to log', eventType, e?.message);
  }
}

/** Someone's access to a council changed: who, whose, which council. Ids and roles only; the
    council keeps its own fuller record in org_audit_log. */
export const logOrgAccess = (request, { action, actorId, targetId, orgId, details = {} }) =>
  logSecurityEvent('org_access_changed', {
    actorId,
    targetId,
    ip: getClientIp(request),
    details: {
      ...details,
      operation: `council.${action}`,
      organization_id: orgId,
      authorization: 'granted',
      outcome: 'succeeded',
      request_id: request.headers.get('x-request-id') || null,
    },
  });
