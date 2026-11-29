/**
 * Sonar 6.6: follow-up recalculation. Pure.
 *
 * Turns a follow-up such as "Recalculate the model using a 10% WACC" or "Keep everything
 * else the same, but reduce terminal growth to 2%" into explicit assumption changes on the
 * existing model. Only what the request names changes: the company, its facts, the model
 * type, the horizon and every other assumption are kept. Unrecognised requests change
 * nothing and say so. No language model is involved.
 */
import { ASSUMPTION_SOURCE, assumption, valueOf } from './contracts';
import { perYear } from './dcf';
import { withAssumptions } from './analysis';

const P = '(-?\\d+(?:\\.\\d+)?)\\s*%';
const RULES = [
  { key: 'wacc', re: new RegExp(`(?:wacc|discount rate)[^0-9%-]{0,25}${P}|${P}\\s*(?:wacc|discount rate)`, 'i'), make: (v) => ({ wacc: v }) },
  { key: 'terminalGrowth', re: new RegExp(`(?:terminal|perpetual|long[- ]term)\\s+growth[^0-9%-]{0,25}${P}`, 'i'), make: (v) => ({ terminal: { method: 'perpetuity', growth: v } }) },
  { key: 'exitMultiple', re: /exit multiple[^0-9]{0,20}(\d+(?:\.\d+)?)\s*x?/i, make: (v) => ({ terminal: { method: 'exit_multiple', metric: 'ebitda', multiple: v } }), raw: true },
  { key: 'ebitMargin', re: new RegExp(`(?:operating|ebit)\\s+margins?[^0-9%-]{0,25}${P}`, 'i'), make: (v, n) => ({ ebitMargin: Array.from({ length: n }, () => v) }) },
  { key: 'growth', re: new RegExp(`revenue growth[^0-9%-]{0,25}${P}`, 'i'), make: (v, n) => ({ growth: Array.from({ length: n }, () => v) }) },
  { key: 'taxRate', re: new RegExp(`tax rate[^0-9%-]{0,25}${P}`, 'i'), make: (v, n) => ({ taxRate: Array.from({ length: n }, () => v) }) },
  { key: 'capexPct', re: new RegExp(`capex[^0-9%-]{0,30}${P}(?:\\s*of revenue)?`, 'i'), make: (v, n) => ({ capexPct: Array.from({ length: n }, () => v) }) },
];

/* A direction without a magnitude ("increase capex", "lower the WACC"). No number is
   invented for it: the planner answers with the matching sensitivity instead (QA Nov 29). */
const DIRECTION = /\b(increas\w*|rais\w*|higher|more|lift\w*|boost\w*|cut\w*|lower\w*|reduc\w*|decreas\w*|less)\s+(?:the\s+|its\s+)?(capex|capital (?:expenditure|spending)|wacc|discount rate|(?:operating )?margins?|revenue growth|growth|terminal growth)\b/i;
const DIR_KEY = (w) => (/capex|capital/.test(w) ? 'capexPct' : /wacc|discount/.test(w) ? 'wacc' : /terminal/.test(w) ? 'terminalGrowth' : /margin/.test(w) ? 'ebitMargin' : 'growth');

const ELEVATED = /capex\b.{0,40}\b(?:stays?|remains?|kept|held)\s+(?:elevated|high)(?:.{0,30}?\bfor\s+(\w+)\s+years?)?/i;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const HORIZON = /(?:forecast|horizon|explicit period)[^0-9]{0,20}(\d{1,2})\s*years?|(\d{1,2})[- ]year (?:forecast|horizon)/i;

/** -> { ops: [{ key, patch|fn, text }], recognized: string[], unrecognized: boolean } */
export function parseAssumptionChanges(text) {
  const s = String(text || '').slice(0, 500);
  const ops = [];
  for (const r of RULES) {
    const m = s.match(r.re);
    if (!m) continue;
    const raw = Number(m.slice(1).find((x) => x != null));
    if (!Number.isFinite(raw)) continue;
    const v = r.raw ? raw : raw / 100;
    ops.push({ key: r.key, value: v, text: m[0].trim(), make: r.make });
  }
  const el = s.match(ELEVATED);
  if (el) {
    const yrs = el[1] ? Number(el[1]) || WORDS[String(el[1]).toLowerCase()] || null : null;
    ops.push({ key: 'capexElevated', value: yrs, text: el[0].trim() });
  }
  const h = s.match(HORIZON);
  if (h) ops.push({ key: 'horizon', value: Number(h[1] || h[2]), text: h[0].trim() });
  const directional = [];
  const d = s.match(DIRECTION);
  if (d) {
    const key = DIR_KEY(d[2].toLowerCase());
    if (!ops.some((o) => o.key === key || (key === 'capexPct' && o.key === 'capexElevated')))
      directional.push({ key, direction: /^(increas|rais|higher|more|lift|boost)/i.test(d[1]) ? 'up' : 'down', text: d[0].trim() });
  }
  return { ops, recognized: ops.map((o) => o.key), unrecognized: ops.length === 0, directional };
}

const extend = (arr, n) => (arr.length >= n ? arr.slice(0, n) : [...arr, ...Array.from({ length: n - arr.length }, () => arr[arr.length - 1])]);

/**
 * Apply parsed changes to a spec. Values the user gave are labelled user-provided; the
 * elevated-capex change holds the year-1 capex intensity for the named number of years
 * (all forecast years when none is named) and then follows the original path.
 */
export function applyAssumptionChanges(spec, parsed) {
  let out = spec;
  const applied = [];
  const hOp = parsed.ops.find((o) => o.key === 'horizon');
  if (hOp && hOp.value >= 1 && hOp.value <= 15) {
    const n = hOp.value;
    const A = { ...out.assumptions };
    for (const k of ['growth', 'ebitMargin', 'taxRate', 'daPct', 'capexPct', 'nwcPct']) {
      const cur = perYear(A[k], valueOf(out.horizon) ?? 5);
      if (cur) A[k] = assumption(extend(cur, n), A[k]?.source || ASSUMPTION_SOURCE.DEFAULT, A[k]?.note || null);
    }
    out = { ...out, horizon: n, assumptions: A };
    applied.push({ key: 'horizon', text: hOp.text, value: n });
  }
  const n = valueOf(out.horizon) ?? 5;
  for (const o of parsed.ops) {
    if (o.key === 'horizon') continue;
    if (o.key === 'capexElevated') {
      const cur = perYear(out.assumptions.capexPct, n);
      if (!cur) continue;
      const k = Math.min(n, o.value || n);
      const next = cur.map((v, i) => (i < k ? cur[0] : v));
      out = withAssumptions(out, { capexPct: assumption(next, ASSUMPTION_SOURCE.USER, `Capex held at the year-1 intensity for ${k} year(s), at the user's request.`) });
      applied.push({ key: 'capexPct', text: o.text, value: next });
      continue;
    }
    const patch = o.make(o.value, n);
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'terminal') out = withAssumptions(out, { terminal: { ...v, source: ASSUMPTION_SOURCE.USER } });
      else out = withAssumptions(out, { [k]: assumption(v, ASSUMPTION_SOURCE.USER, `Set by the user: "${o.text}".`) });
      applied.push({ key: k, text: o.text, value: v });
    }
  }
  return { spec: out, applied };
}
