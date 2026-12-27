import { getAdminClient } from '@/lib/supabase';
import { getClientIp } from '@/lib/client-ip';

/**
 * One row per administrative change or refused attempt: who, which operation, on whom. Reads
 * are not logged. Never awaited by callers' answers and never throws; no request body is kept.
 */
export function auditAdmin(request, user, { denied = false, targetId = null, details = {} } = {}) {
  if (!user?.id || (!denied && ['GET', 'HEAD', 'OPTIONS'].includes(request.method))) return;
  let path = null;
  try {
    path = new URL(request.url).pathname;
  } catch {
    /* ignore */
  }
  void logSecurityEvent(denied ? 'admin_denied' : 'admin_action', {
    actorId: user.id,
    targetId,
    ip: getClientIp(request),
    details: { ...details, method: request.method, path },
  });
}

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
