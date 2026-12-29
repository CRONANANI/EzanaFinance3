/**
 * What every forward-looking figure has to say about itself (Phase VI, Dec 28 2026).
 *
 * A figure is one of four kinds, and the kind travels with it to the page and into the stored answer:
 *
 *   observed      reported by the company or seen in the market
 *   calculated    worked out from observed figures alone
 *   estimated     a statistic with an error, or somebody's dated forecast
 *   hypothetical  the result of at least one assumption. Never shown as a result the company reported
 *
 * A study is one method applied once: its inputs, assumptions, results, equation and limits. checkStudy()
 * refuses one that breaks the rules, so a mistake costs a study and not a wrong number on a page.
 *
 * Pure. Tested in scripts/check-sonar-scenario.mjs.
 */
export const SCENARIO_VERSION = 'scenario-v1';
export const FIGURE_KINDS = ['observed', 'calculated', 'estimated', 'hypothetical'];
export const KIND_LABEL = {
  observed: 'Reported or observed',
  calculated: 'Calculated from reported figures',
  estimated: 'Estimate',
  hypothetical: 'Hypothetical',
};

export const ok = (x) => typeof x === 'number' && Number.isFinite(x);
const trim = (s) => s.replace(/^-(0(\.0+)?)$/, '$1');
export const pct = (v, d = 1) => (ok(v) ? `${trim((v * 100).toFixed(d))}%` : 'N/A');
export const signed = (v, d = 1) => (ok(v) ? `${v > 0 ? '+' : ''}${pct(v, d)}` : 'N/A');
export const points = (v, d = 1) =>
  ok(v) ? `${v > 0 ? '+' : ''}${trim((v * 100).toFixed(d))} points` : 'N/A';
export const times = (v) => (ok(v) ? `${v.toFixed(1)}x` : 'N/A');
export function money(v, currency = 'USD') {
  if (!ok(v)) return 'N/A';
  const a = Math.abs(v);
  const [n, u] =
    a >= 1e12
      ? [a / 1e12, ' trillion']
      : a >= 1e9
        ? [a / 1e9, ' billion']
        : a >= 1e6
          ? [a / 1e6, ' million']
          : [a, ''];
  const t = u ? n.toFixed(n >= 100 ? 0 : 1) : n.toFixed(2);
  return `${v < 0 ? '-' : ''}${currency === 'USD' ? '$' : `${currency} `}${Number(t).toLocaleString('en-US', { minimumFractionDigits: u ? 0 : 2 })}${u}`;
}
export const share = (v, currency = 'USD') =>
  ok(v)
    ? `${v < 0 ? '-' : ''}${currency === 'USD' ? '$' : `${currency} `}${Math.abs(v).toFixed(2)}`
    : 'N/A';

/** One figure. `kind` has no default: whoever makes one has to say. */
export function figure(id, value, kind, x = {}) {
  return {
    id,
    value: ok(value) ? value : null,
    kind,
    text: x.text ?? null,
    label: x.label || id,
    unit: x.unit || null,
    currency: x.currency || null,
    date: x.date || null,
    horizon: x.horizon ?? null,
    scenario: x.scenario || null,
    assumptions: x.assumptions || [],
    panels: x.panels || [],
  };
}

const bad = (v, path = '$', out = []) => {
  if (typeof v === 'number' && !Number.isFinite(v)) out.push(path);
  else if (Array.isArray(v)) v.forEach((x, i) => bad(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) bad(x, `${path}.${k}`, out);
  return out;
};

/** @returns {string[]} what is wrong with a study; empty when it may be shown */
export function checkStudy(s) {
  const out = [];
  if (!s?.id || !s.title) out.push('no name');
  if (!['ok', 'partial', 'none'].includes(s?.status)) out.push('no status');
  if (s?.status === 'none') return s.why ? out : [...out, 'nothing calculated and no reason'];
  const known = new Set((s.assumptions || []).map((a) => a.id));
  if (!s.method) out.push('no method');
  if (!s.limits?.length) out.push('no limits');
  if (!s.panels?.length) out.push('no source');
  if (!s.entity) out.push('no subject');
  for (const a of s.assumptions || [])
    if (!a.origin || !a.text) out.push(`assumption ${a.id} has no origin or no value`);
  for (const f of [...(s.inputs || []), ...(s.outputs || [])]) {
    if (!FIGURE_KINDS.includes(f.kind)) out.push(`${f.id}: no kind`);
    if (f.value != null && !f.unit) out.push(`${f.id}: no unit`);
    if (f.kind === 'hypothetical' && !f.assumptions.length)
      out.push(`${f.id}: hypothetical, and rests on no assumption`);
    if (f.kind === 'hypothetical' && f.value != null && f.horizon == null && !f.date)
      out.push(`${f.id}: hypothetical, with no time`);
    for (const a of f.assumptions)
      if (!known.has(a)) out.push(`${f.id}: rests on ${a}, which is not stated`);
  }
  for (const f of s.inputs || [])
    if (f.kind === 'hypothetical') out.push(`${f.id}: an input cannot be hypothetical`);
  bad(s).forEach((p) => out.push(`not a number at ${p}`));
  return out;
}
