/**
 * The pitch archive as tables: what was decided, what happened since, and pitches side by side (January 2, 2027).
 *
 * The gap to the benchmark is the pitch's own return less the market's over the same days (lib/org-hindsight.js). It
 * is a difference between two returns, in percentage points, and not alpha: nothing is adjusted for risk. The stored
 * field keeps its name, `alpha_pct`, because saved reports and imports use it. Pure.
 */
import { NA, count, finite, money, percent, points, signedPercent } from './format/financial.js';

/** At most this many pitches stand side by side, as the route allows. */
export const COMPARE_MAX = 5;
export const COMPARE_MIN = 2;

const day = (v) => {
  const t = Date.parse(v || '');
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : NA;
};
export const decidedOn = (p) => day(p?.decision_at);

export const DECISIONS = {
  accepted: { label: 'Accepted', icon: 'bi-check-circle', tone: 'pos' },
  rejected: { label: 'Rejected', icon: 'bi-x-circle', tone: 'neg' },
  watchlist: { label: 'Watchlist', icon: 'bi-binoculars', tone: 'default' },
  deferred: { label: 'Deferred', icon: 'bi-clock', tone: 'default' },
};
export const decisionOf = (p) =>
  DECISIONS[p?.decision] || { label: p?.status_label || NA, icon: null, tone: 'na' };

/** The return since the decision, the market's over the same days, and the gap between them. */
export function outcomeOf(p) {
  const h = p?.hindsight || {};
  const gap = finite(h.alpha_pct);
  return {
    return: signedPercent(h.return_pct, 1),
    market: signedPercent(h.benchmark_return_pct, 1),
    gap: points(h.alpha_pct, 1),
    gapValue: gap,
    /* What a rejection cost is said only when the shares clearly beat the market afterwards (over five points). */
    missed: p?.decision === 'rejected' && gap != null && gap > 5,
  };
}
export const votesOf = (p) =>
  [p?.vote_yes_count, p?.vote_no_count, p?.vote_abstain_count].every((v) => finite(v) == null)
    ? NA
    : `${count(p.vote_yes_count ?? 0)} yes, ${count(p.vote_no_count ?? 0)} no, ${count(p.vote_abstain_count ?? 0)} abstain`;

/** A share of nothing is missing, not zero. */
export function archiveFigures(a) {
  if (!a) return null;
  return {
    decided: count(a.total_decided),
    accepted: count(a.accepted_count),
    rejected: count(a.rejected_count),
    hitRate: a.accepted_count > 0 ? percent(a.hit_rate_pct, 1) : null,
    missRate: a.rejected_count > 0 ? percent(a.miss_rate_pct, 1) : null,
  };
}

/** The ids in a compare address: whole ones only, once each, no more than fit. */
export function idsFrom(text) {
  const ids = String(text || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[\w-]{1,64}$/.test(s));
  return [...new Set(ids)].slice(0, COMPARE_MAX);
}
export const compareHref = (ids) =>
  `/org-team-hub/pitch-archive/compare?ids=${[...new Set(ids)].slice(0, COMPARE_MAX).map(encodeURIComponent).join(',')}`;

/** One line a question, one column a pitch. A line no pitch can fill is left out. */
export function compareRows(pitches = []) {
  const line = (label, of, x = {}) => ({ label, cells: pitches.map(of), ...x });
  const has = (v) => v != null && v !== '' && v !== NA;
  return [
    line('Decision', (p) => decisionOf(p).label),
    line('Decided on', decidedOn),
    line('Desk', (p) => p.team_name || NA),
    line('Analyst', (p) => p.analyst_name || NA),
    line('Type and horizon', (p) =>
      [p.pitch_type_label, p.horizon_label ? `${p.horizon_label} horizon` : null]
        .filter(Boolean)
        .join(', '),
    ),
    line('Committee vote', votesOf),
    line('Price at decision', (p) => money(p.hindsight?.price_at_decision), { number: true }),
    line('Return since the decision', (p) => outcomeOf(p).return, {
      number: true,
      tone: (p) => finite(p.hindsight?.return_pct),
    }),
    line('Market, same days', (p) => outcomeOf(p).market, { number: true }),
    line('Excess return', (p) => outcomeOf(p).gap, {
      number: true,
      tone: (p) => outcomeOf(p).gapValue,
    }),
    line('Thesis', (p) => p.thesis_short || '', { prose: true }),
    line('Reason given', (p) => p.decision_rationale || '', { prose: true }),
  ].filter((r) => r.cells.some(has));
}
export const PERIODS = [
  ['semester', 'This semester'],
  ['year', 'This year'],
  ['inception', 'Since inception'],
];
