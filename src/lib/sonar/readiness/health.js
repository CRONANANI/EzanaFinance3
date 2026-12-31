/**
 * How the collection of a dataset is doing, for the people who run it (Dec 31 2026). Pure.
 *
 * readiness/state.js answers a reader: can this question be researched now? This answers an operator: is the
 * job that fills it working, and if not, what kind of problem is it? Both read the same facts and the same
 * contract. An answer never quotes this; it is served to administrators only (/api/admin/sonar/readiness).
 *
 * The first state that applies is given. A missing key is not a fault in the code, and a source that publishes
 * months later is not stale, so each has its own state.
 */
export const HEALTH = {
  retired: 'Retired',
  preview: 'Preview data',
  not_checked: 'Not checked',
  credential_blocked: 'Waiting for a key',
  empty: 'Nothing stored',
  failing: 'Failing',
  partial: 'Partly read',
  stale: 'Stale',
  delayed_by_design: 'Late by design',
  healthy: 'Healthy',
};
/* Jobs that no longer run on purpose, and what took their place. They are not restored to make a list look whole. */
export const RETIRED_JOBS = { 'index-polymarket': 'index-prediction-markets' };

const DAY = 864e5;
const KEY = /not configured|is not set|no api key|bad credentials|\b401\b|invalid api key/i;
const days = (d, now) => (d ? Math.floor((now - new Date(d)) / DAY) : null);
const at = (r) => r?.finished_at || r?.started_at || null;

/** One job from its runs, newest first. `skipped` without a key as the reason says nothing about health. */
export function jobHealth(job, runs) {
  if (RETIRED_JOBS[job]) return { job, state: 'retired', replacedBy: RETIRED_JOBS[job] };
  const mine = (runs || []).filter((r) => r.source === job && r.status !== 'running');
  const blocked = (r) => ['skipped', 'failed'].includes(r.status) && KEY.test(r.note || '');
  const told = mine.filter((r) => r.status !== 'skipped' || blocked(r));
  const last = told[0];
  const good = mine.find((r) => ['ok', 'partial'].includes(r.status));
  const bad = mine.find((r) => r.status === 'failed');
  return {
    job,
    state: !last
      ? 'not_checked'
      : blocked(last)
        ? 'credential_blocked'
        : last.status === 'failed'
          ? 'failing'
          : last.status === 'partial'
            ? 'partial'
            : 'healthy',
    lastAttempt: at(mine[0]),
    lastSuccess: at(good),
    lastFailure: at(bad),
    note: last && last.status !== 'ok' ? String(last.note || '').slice(0, 300) || null : null,
  };
}

/**
 * @param {object} c  the dataset's contract
 * @param {object} f  its facts, with `attempts`: every recent run of its jobs, notes included
 */
export function healthOf(c, f, { now = new Date() } = {}) {
  const jobs = (c.jobs || []).map((j) => jobHealth(j, f?.attempts));
  const pick = (key) =>
    jobs
      .map((j) => j[key])
      .filter(Boolean)
      .sort()
      .at(-1) || null;
  const has = (s) => jobs.some((j) => j.state === s);
  const live = jobs.filter((j) => !['retired', 'not_checked'].includes(j.state));
  const old = days(f?.latest, now);
  /* A dataset with several jobs is failing only when none of them works. One that works makes it partly read. */
  const all = (s) => live.length > 0 && live.every((j) => j.state === s);
  const state = c.retired
    ? 'retired'
    : c.preview
      ? 'preview'
      : !f?.checked
        ? 'not_checked'
        : all('credential_blocked')
          ? 'credential_blocked'
          : f.exists === false || (c.table && !f.latest)
            ? has('failing')
              ? 'failing'
              : 'empty'
            : live.length > 0 &&
                live.every((j) => ['failing', 'credential_blocked'].includes(j.state))
              ? 'failing'
              : c.lag != null && old != null && old > c.lag
                ? 'stale'
                : has('failing') || has('partial') || has('credential_blocked')
                  ? 'partial'
                  : c.delay && c.lag > 30 && old > 30
                    ? 'delayed_by_design'
                    : 'healthy';
  return {
    state,
    says: HEALTH[state],
    lastAttempt: pick('lastAttempt'),
    lastSuccess: pick('lastSuccess'),
    lastFailure: pick('lastFailure'),
    /* Three different days. None of them stands in for another. */
    dates: {
      observed: f?.latest || null,
      stored: f?.stored || null,
      published: c.pointInTime?.known || 'not stored',
    },
    jobs: jobs.filter((j) => !['healthy', 'not_checked'].includes(j.state)),
  };
}
