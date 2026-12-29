/**
 * The security watch: counts what happened since the last look and says what a person should look at.
 * Runs every three hours (/api/cron/security-watch). SERVER ONLY.
 *
 * An alert is a kind, a count and where to look. Never a person, an address, a council, a holding or
 * a word of anyone's research: alerts travel to Sentry and to a mailbox.
 * A question that gets no answer is an alert too, so silence means "looked, and found nothing".
 */
export const WINDOW_HOURS = 3;
/** The same alert is not repeated within a day. */
export const QUIET_HOURS = 24;

const LOG = 'Admin, Security log';
export const ALERTS = {
  admin_refused: {
    level: 'warning',
    at: 10,
    text: 'administrative requests were refused',
    look: LOG,
  },
  admin_roles: { level: 'error', at: 1, text: 'administrator role changes', look: LOG },
  admin_failed: { level: 'warning', at: 5, text: 'administrative operations failed', look: LOG },
  council_open: {
    level: 'warning',
    at: 1,
    text: 'councils closed, opened or put on hold',
    look: LOG,
  },
  council_access: { level: 'warning', at: 50, text: 'changes to who is in a council', look: LOG },
  sign_in_limit: {
    level: 'warning',
    at: 30,
    text: 'sign-ins stopped for too many tries',
    look: LOG,
  },
  record_decisions: {
    level: 'error',
    at: 1,
    text: 'decisions about a closed council’s records',
    look: 'Admin, Organizations',
  },
  database_open: {
    level: 'error',
    at: 1,
    text: 'database tables or functions open wider than decided',
    look: 'select * from second_step_gaps()',
  },
  database_unfinished: {
    level: 'warning',
    at: 1,
    text: 'private tables still without the second-step rule',
    look: 'select * from second_step_gaps()',
  },
  jobs_failed: {
    level: 'warning',
    at: 3,
    text: 'scheduled jobs or webhooks failed',
    look: 'failed_jobs',
  },
  watch_blind: {
    level: 'error',
    at: 1,
    text: 'questions of the security watch got no answer',
    look: 'the server log, security-watch',
  },
};

const NOT_THERE = new Set(['PGRST202', 'PGRST205', '42P01', '42883']);
const ROLE_OPERATIONS = ['roles.set', 'roles.revoke'];

/** What is worth an alert. counts: { kind: number }; recent: kinds already sent within a day. */
export function judge(counts, recent = []) {
  return Object.entries(ALERTS)
    .filter(([kind, a]) => (counts[kind] || 0) >= a.at && !recent.includes(kind))
    .map(([kind, a]) => ({
      kind,
      count: counts[kind],
      level: a.level,
      text: a.text,
      look: a.look,
    }));
}

export async function collect(admin, now = new Date()) {
  const since = new Date(now.getTime() - WINDOW_HOURS * 3600_000).toISOString();
  const log = () =>
    admin
      .from('security_audit_log')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since);
  const ask = {
    admin_refused: log().eq('event_type', 'admin_denied'),
    admin_roles: log().eq('event_type', 'admin_action').in('details->>operation', ROLE_OPERATIONS),
    admin_failed: log().eq('event_type', 'admin_failed'),
    council_open: log()
      .eq('event_type', 'admin_action')
      .eq('details->>capability', 'organizations.manage')
      .neq('details->>method', 'GET'),
    council_access: log().eq('event_type', 'org_access_changed'),
    sign_in_limit: log().eq('event_type', 'auth_rate_limit_hit'),
    record_decisions: admin
      .from('council_decisions')
      .select('id', { count: 'exact', head: true })
      .gte('decided_at', since),
    jobs_failed: admin
      .from('failed_jobs')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', since),
  };
  const counts = { watch_blind: 0 };
  const unanswered = [];
  const blind = (kind, error) => {
    if (NOT_THERE.has(error?.code)) return; // that part of the database is not in use yet
    counts.watch_blind += 1;
    unanswered.push(`${kind}:${error?.code || 'no-answer'}`);
  };
  await Promise.all([
    ...Object.entries(ask).map(async ([kind, q]) => {
      try {
        const { count, error } = await q;
        if (error || !Number.isFinite(count)) blind(kind, error);
        else counts[kind] = count;
      } catch (e) {
        blind(kind, e);
      }
    }),
    (async () => {
      try {
        const { data, error } = await admin.rpc('second_step_gaps');
        if (error || !Array.isArray(data)) return blind('database', error);
        counts.database_unfinished = data.filter((r) => r.problem === 'rule missing').length;
        counts.database_open = data.length - counts.database_unfinished;
      } catch (e) {
        blind('database', e);
      }
    })(),
  ]);
  return { counts, unanswered };
}

/** Kinds sent within a day. If that cannot be read, everything is sent again: better twice than never. */
async function sentLately(admin, now) {
  const { data, error } = await admin
    .from('security_audit_log')
    .select('details')
    .eq('event_type', 'security_alert')
    .gte('created_at', new Date(now.getTime() - QUIET_HOURS * 3600_000).toISOString())
    .limit(200);
  return error ? [] : (data || []).map((r) => r.details?.kind).filter(Boolean);
}

/** @param {{ admin, now?: Date, report: Function, mail?: Function }} deps */
export async function runWatch({ admin, now = new Date(), report, mail }) {
  const { counts, unanswered } = await collect(admin, now);
  const alerts = judge(counts, await sentLately(admin, now).catch(() => []));
  for (const a of alerts) report(a);
  let mailed = false;
  if (alerts.length && mail)
    mailed = await mail(alerts)
      .then(() => true)
      .catch(() => false);
  /* Written last and only for what was sent, so a failed run is tried again. */
  if (alerts.length)
    await admin.from('security_audit_log').insert(
      alerts.map((a) => ({
        event_type: 'security_alert',
        severity: a.level === 'error' ? 'critical' : 'warning',
        endpoint: '/api/cron/security-watch',
        details: { kind: a.kind, count: a.count },
      })),
    );
  return { counts, unanswered, alerts: alerts.map(({ kind, count }) => ({ kind, count })), mailed };
}
