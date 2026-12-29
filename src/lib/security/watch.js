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

/** Unless there is this many times more of it than when it was last sent. */
export const ESCALATE = 3;

/* `level` error: look now. warning: look today. `at`: how many in three hours are worth it. */
const LOG = 'Admin, Security log';
const GAPS = 'select * from second_step_gaps()';
const FACTS = 'docs/security/sql/20';
export const ALERTS = {
  admin_roles: { level: 'error', at: 1, text: 'administrator role changes', look: LOG },
  record_decisions: {
    level: 'error',
    at: 1,
    text: 'decisions about a closed council’s records',
    look: 'Admin, Organizations',
  },
  legal_hold: {
    level: 'error',
    at: 1,
    text: 'legal holds set or ended',
    look: 'Admin, Organizations',
  },
  database_open: {
    level: 'error',
    at: 1,
    text: 'database tables or functions open wider than decided',
    look: GAPS,
  },
  watch_blind: {
    level: 'error',
    at: 1,
    text: 'questions of the security watch got no answer',
    look: 'the server log, security-watch',
  },
  gate_red: {
    level: 'error',
    at: 1,
    text: 'release gate not green on the newest main',
    look: 'GitHub, Actions, CI',
  },
  scan_red: {
    level: 'error',
    at: 1,
    text: 'scheduled dependency or code scans found something',
    look: 'GitHub, Actions',
  },
  admin_refused: {
    level: 'warning',
    at: 10,
    text: 'administrative requests were refused',
    look: LOG,
  },
  admin_failed: { level: 'warning', at: 5, text: 'administrative operations failed', look: LOG },
  council_open: { level: 'warning', at: 1, text: 'councils closed or opened', look: LOG },
  council_access: { level: 'warning', at: 50, text: 'changes to who is in a council', look: LOG },
  context_refused: {
    level: 'warning',
    at: 10,
    text: 'attempts to open a version the account does not have',
    look: LOG,
  },
  sign_in_limit: {
    level: 'warning',
    at: 30,
    text: 'sign-ins stopped for too many tries',
    look: LOG,
  },
  mfa_failed: { level: 'warning', at: 10, text: 'wrong authenticator codes', look: LOG },
  publication_failed: {
    level: 'warning',
    at: 3,
    text: 'research links the database refused or could not make',
    look: LOG,
  },
  database_unfinished: {
    level: 'warning',
    at: 1,
    text: 'private tables still without the second-step rule',
    look: GAPS,
  },
  jobs_failed: {
    level: 'warning',
    at: 3,
    text: 'scheduled jobs or webhooks failed',
    look: 'failed_jobs',
  },
  database_jobs_failed: {
    level: 'warning',
    at: 1,
    text: 'jobs inside the database failed',
    look: FACTS,
  },
  database_waiting: {
    level: 'warning',
    at: 3,
    text: 'database sessions waiting for a lock or left open',
    look: FACTS,
  },
};

const NOT_THERE = new Set(['PGRST202', 'PGRST205', '42P01', '42883']);
const ROLE_OPERATIONS = ['roles.set', 'roles.revoke'];

/** What is worth an alert. counts: { kind: number }; recent: { kind: the most sent within a day }. */
export function judge(counts, recent = {}) {
  return Object.entries(ALERTS)
    .filter(
      ([kind, a]) =>
        (counts[kind] || 0) >= a.at && (counts[kind] || 0) >= (recent[kind] || 0) * ESCALATE,
    )
    .map(([kind, a]) => ({
      kind,
      count: counts[kind],
      level: a.level,
      text: a.text,
      look: a.look,
    }));
}

/* The newest finished run of each on main, from GitHub's public list. No key, and nothing is sent. */
const RUNS = 'https://api.github.com/repos/CRONANANI/EzanaFinance3/actions/workflows';
const WORKFLOWS = {
  'ci.yml': 'gate_red',
  'security-audit.yml': 'scan_red',
  'codeql.yml': 'scan_red',
};

export async function readChecks(fetcher = fetch) {
  const counts = { gate_red: 0, scan_red: 0 };
  await Promise.all(
    Object.entries(WORKFLOWS).map(async ([file, kind]) => {
      const res = await fetcher(`${RUNS}/${file}/runs?branch=main&status=completed&per_page=5`, {
        headers: { accept: 'application/vnd.github+json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw Object.assign(new Error('github'), { code: `http-${res.status}` });
      /* A run stopped by a newer one says nothing. */
      const last = (await res.json()).workflow_runs?.find((r) => r.conclusion !== 'cancelled');
      if (last && last.conclusion !== 'success') counts[kind] += 1;
    }),
  );
  return counts;
}

export async function collect(admin, now = new Date(), checks = null) {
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
      .neq('details->>operation', 'organizations.hold')
      .neq('details->>method', 'GET'),
    legal_hold: log()
      .eq('event_type', 'admin_action')
      .eq('details->>operation', 'organizations.hold'),
    context_refused: log().eq('event_type', 'app_context_denied'),
    mfa_failed: log().eq('event_type', 'mfa_failed'),
    publication_failed: log().eq('event_type', 'sonar_publication_failed'),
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
    (async () => {
      try {
        const { data, error } = await admin.rpc('security_watch_facts');
        if (error || !data) return blind('database facts', error);
        counts.database_waiting = Number(data.waiting) || 0;
        counts.database_jobs_failed = Number(data.jobs_failed) || 0;
      } catch (e) {
        blind('database facts', e);
      }
    })(),
    (async () => {
      if (!checks) return;
      try {
        Object.assign(counts, await checks());
      } catch (e) {
        blind('checks', e);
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
  const most = {};
  for (const { details: d } of error ? [] : data || [])
    if (d?.kind) most[d.kind] = Math.max(most[d.kind] || 0, Number(d.count) || 1);
  return most;
}

/** @param {{ admin, now?: Date, report: Function, mail?: Function, checks?: Function }} deps */
export async function runWatch({ admin, now = new Date(), report, mail, checks }) {
  const { counts, unanswered } = await collect(admin, now, checks);
  const alerts = judge(counts, await sentLately(admin, now).catch(() => ({})));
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
