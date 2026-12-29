/**
 * The state of a dataset for one question (Phase VI-B, Dec 28 2026). Pure: the facts are read elsewhere
 * (readiness/server.js).
 *
 * Nine states. The first that applies is the one given, from what stops a reader to what only slows one. A
 * check that could not be made is none of them: it is `not_checked`, and is never taken for current.
 */
import { DATASET, HISTORY_NEEDS, READINESS_VERSION, datasetsOf } from './contracts.js';

export const STATES = {
  not_licensed: 'Not in your plan',
  not_collected: 'Not collected',
  provider_unavailable: 'Source not answering',
  unsupported_period: 'Not available for that period',
  backfill_underway: 'Earlier periods still being loaded',
  partially_ingested: 'Partly loaded',
  incomplete_reporting: 'Not everyone has reported yet',
  delayed: 'Available, and late',
  current: 'Available and current',
};
export const NOT_CHECKED = 'not_checked';
/* A relationship over time needs both of its ends. */
const NOT_FOR_HISTORY = new Set([
  'not_licensed',
  'not_collected',
  'provider_unavailable',
  'unsupported_period',
  'backfill_underway',
  'partially_ingested',
  'incomplete_reporting',
]);
const DAY = 864e5;
const age = (d, now) => (d ? Math.floor((now - new Date(d)) / DAY) : null);
const day = (d) => (d ? String(d).slice(0, 10) : null);

/**
 * @param {object} c  a contract (contracts.js)
 * @param {{
 *   checked: boolean, exists?: boolean, latest?: string, earliest?: string, stored?: string,
 *   runs?: Array<{ status, started_at, finished_at }>, progress?: Record<string, { status, detail }>,
 *   quarters?: Array<{ period, status, completeness }>
 * }} f  what was read; `checked` false when it could not be
 * @param {{ now?: Date, entitled?: string[]|null, from?: string|null }} q  `from`: the earliest day asked about
 */
export function readinessOf(c, f, { now = new Date(), entitled = null, from = null } = {}) {
  const runs = f?.runs || [];
  const good = runs.find((r) => ['ok', 'partial'].includes(r.status));
  const base = {
    id: c.id,
    label: c.label,
    version: READINESS_VERSION,
    latest: day(f?.latest),
    earliest: day(f?.earliest),
    /* A run that ended is not a dataset that is whole. Both are kept, and only one is the state. */
    lastSuccess: good?.finished_at || good?.started_at || f?.stored || null,
    delay: c.delay,
    gaps: [],
    coverage: null,
    /* The two newest periods, which a change from one to the next needs. */
    recent: true,
  };
  const as = (state, why = null, x = {}) => ({
    ...base,
    ...x,
    state,
    says: STATES[state] || 'Not checked',
    why,
  });
  if (c.gate && Array.isArray(entitled) && !entitled.includes(c.gate)) return as('not_licensed');
  if (!f?.checked) return as(NOT_CHECKED, 'Its state could not be read just now.');
  if (f.exists === false)
    return as(
      'not_collected',
      c.optional ? 'Nothing is stored yet, so it is read from the filing when asked.' : null,
    );
  if (c.table && !f.latest) return as('not_collected');

  const late = ok(c.lag) ? age(f.latest, now) > c.lag : false;
  const failed = runs.length >= 3 && runs.slice(0, 3).every((r) => r.status === 'failed');
  const silent =
    c.runLag && !good
      ? runs.length > 0
      : c.runLag
        ? age(good.finished_at || good.started_at, now) > c.runLag
        : false;
  if (failed && (late || c.lag == null))
    return as(
      'provider_unavailable',
      `The last three runs failed.${f.latest ? ` The newest record is from ${day(f.latest)}.` : ''}`,
    );
  if (from && f.earliest && day(from) < day(f.earliest))
    return as('unsupported_period', `Records start on ${day(f.earliest)}.`);

  const open = (c.backfills || []).filter((k) => f.progress?.[k]?.status !== 'done');
  if (open.length) {
    const parts = open.map((k) => f.progress?.[k]?.detail).filter(Boolean);
    const [done, all] = [
      parts.reduce((s, d) => s + (d.finished || 0), 0),
      parts.reduce((s, d) => s + (d.requested || 0), 0),
    ];
    return as(
      'backfill_underway',
      all
        ? `${done} of ${all} parts of the history are loaded.`
        : 'The history has not started to load.',
      {
        gaps: open.length === (c.backfills || []).length && !all ? ['all earlier periods'] : [],
        coverage: all ? done / all : 0,
      },
    );
  }
  if (c.quarters) {
    const q = quarterState(f.quarters || [], now);
    if (q) return as(q.state, q.why, { gaps: q.gaps, coverage: q.coverage, recent: q.recent });
  }
  if (runs[0]?.status === 'partial' && late)
    return as('partially_ingested', 'The last run did not finish.');
  if (late || silent)
    return as('delayed', f.latest ? `The newest record is from ${day(f.latest)}.` : null);
  return as('current');
}
const ok = (x) => typeof x === 'number' && Number.isFinite(x);

/* Managers missing now that held more than this share of last quarter's reported value: not whole, however many
   filings were read. */
const HEAVY = 0.03;
function heavyGap(r) {
  const s = r.completeness?.significance;
  if (!s || s.matched_value_share == null) return null;
  /* The quarter before must itself be loaded. Against a small part of it, the share says nothing. */
  const now = Number(r.completeness.filers_indexed ?? r.completeness.eligible);
  if (now > 0 && Number(s.prior_managers) < now / 2) return null;
  const missing = 1 - Number(s.matched_value_share);
  const big = (s.largest_missing || []).length;
  return missing > HEAVY
    ? `managers that held about ${(missing * 100).toFixed(0)}% of last quarter’s value are not read${big ? `, ${big} of them among the largest ${s.largest}` : ''}`
    : null;
}

/** What the quarters say of themselves: the newest one while managers still report, and the open ones. */
function quarterState(rows, now) {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => String(b.period).localeCompare(String(a.period)));
  const say = (r) => {
    const k = r.completeness || {};
    return k.eligible != null
      ? `${k.processed} of ${k.eligible} filings read${k.pending ? `, ${k.pending} waiting` : ''}${k.failed ? `, ${k.failed} could not be read` : ''}`
      : k.indexed != null
        ? `${k.parsed} of ${k.indexed} filings read`
        : 'not counted yet';
  };
  const done = (r) =>
    (['complete', 'done'].includes(r.status) || r.completeness?.complete === true) && !heavyGap(r);
  const newest = sorted[0];
  const gaps = sorted
    .filter((r) => !done(r))
    .map((r) => `${day(r.period)}: ${say(r)}${heavyGap(r) ? `, ${heavyGap(r)}` : ''}`);
  if (!gaps.length) return null;
  const cov = newest.completeness?.coverage;
  const recent = sorted.slice(0, 2).every(done);
  /* Filing is due 45 days after the quarter. Before that, missing managers are not missing data. */
  if (!done(newest) && age(newest.period, now) <= 47)
    return {
      state: 'incomplete_reporting',
      why: `Managers have until 45 days after ${day(newest.period)} to report.`,
      gaps,
      recent,
      coverage: ok(cov) ? cov : null,
    };
  return done(newest)
    ? {
        state: 'backfill_underway',
        why: `${gaps.length} earlier ${gaps.length === 1 ? 'quarter is' : 'quarters are'} not complete.`,
        gaps,
        recent,
        coverage: ok(cov) ? cov : null,
      }
    : {
        state: 'partially_ingested',
        why: `${day(newest.period)}: ${say(newest)}${heavyGap(newest) ? `, ${heavyGap(newest)}` : ''}.`,
        gaps,
        recent,
        coverage: ok(cov) ? Number(cov) : null,
      };
}

/** The states for a run, worst first, and only for datasets it reads. */
export function readinessFor(ids, facts, q = {}) {
  const order = Object.keys(STATES);
  return ids
    .map((id) => readinessOf(DATASET[id], facts?.[id], q))
    .sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
}

/**
 * Relationships over time that rest on a dataset which is not whole. Each becomes "not calculated" with the
 * reason. What can still be said from one period is untouched.
 */
export function holdBack(relations, readiness) {
  const by = new Map((readiness || []).map((r) => [r.id, r]));
  return (relations || []).map((r) => {
    if (r.status !== 'measured') return r;
    const bad = (HISTORY_NEEDS[r.id] || [])
      .map((id) => by.get(id))
      .find(
        (x) => x && NOT_FOR_HISTORY.has(x.state) && !(x.state === 'backfill_underway' && x.recent),
      );
    if (!bad) return r;
    const { left, right, reading, says, limitation, material, ...rest } = r;
    return {
      ...rest,
      status: 'missing',
      why: `${bad.label.toLowerCase()} for every period compared: ${bad.says.toLowerCase()}`,
      needs: [],
      held: bad.id,
    };
  });
}

/** One line for each dataset that a reader should know about. Current ones need none. */
export const readinessLines = (rows) =>
  (rows || [])
    .filter((r) => !['current', 'not_licensed', NOT_CHECKED].includes(r.state))
    .map(
      (r) =>
        `${r.label}: ${r.says.toLowerCase()}.${r.why ? ` ${r.why}` : ''}${r.delay && r.state === 'delayed' ? ` ${r.delay}` : ''}`,
    );

/** For the stored plan: ids and states, no counts and no text. */
export const readinessOutcome = (rows) =>
  (rows || []).map((r) => ({ id: r.id, state: r.state, latest: r.latest }));
/**
 * What a dataset can be used for now. Three different questions: a dataset can be fine for one and not another.
 *   descriptive  what the records show today
 *   history      how things moved together in the past
 *   predictive   what somebody could have known on a past day
 * @returns {{ descriptive, history, predictive }} each { ok, why }
 */
export function suitability(row) {
  const c = DATASET[row.id];
  const yes = { ok: true, why: null };
  const no = (why) => ({ ok: false, why });
  const shut = ['not_licensed', 'not_collected', 'provider_unavailable'].includes(row.state);
  const t = c?.pointInTime;
  return {
    descriptive:
      row.state === NOT_CHECKED ? no('Its state is not known.') : shut ? no(row.says) : yes,
    history:
      row.state === NOT_CHECKED
        ? no('Its state is not known.')
        : NOT_FOR_HISTORY.has(row.state) && !(row.state === 'backfill_underway' && row.recent)
          ? no(row.why || row.says)
          : yes,
    predictive:
      t?.ready !== 'yes'
        ? no(`Not stored: ${(t?.lacks || ['when each record became public']).join(', ')}.`)
        : NOT_FOR_HISTORY.has(row.state)
          ? no(row.why || row.says)
          : yes,
  };
}
export { datasetsOf };
