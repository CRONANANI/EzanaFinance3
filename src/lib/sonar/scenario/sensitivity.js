/**
 * How a share price has moved with interest rates, the dollar, oil and expected inflation (Phase VI,
 * Dec 28 2026).
 *
 * Daily changes against daily changes, never one level against another: two rising lines always look
 * related. Each factor is measured beside the market, so the market's own day is not credited to it, and
 * again beside every other factor. Days that a series misses are left out and not filled.
 *
 *   clear      at least two standard errors from zero, and the same sign in both halves of the window
 *   unsteady   clear over the whole window, and not the same in both halves
 *   unclear    smaller than its own error allows to say
 *
 * It describes one past window. It is not a cause, and not what the next move will do. Pure.
 */
import { fit, vif } from './regression.js';
import { figure, ok, pct, signed } from './figures.js';
import { MACRO_SERIES } from '../portfolio/regress.js';

export const SENSITIVITY_VERSION = 'factor-sensitivity-v1';
export const MIN_DAYS = 120;
const CROWDED = 5;
const FLAT = 2;

const byDate = (rows, key = 'value') =>
  new Map(
    (rows || []).filter((r) => ok(r?.[key])).map((r) => [String(r.date).slice(0, 10), r[key]]),
  );
const step = (m, a, b) =>
  m.kind === 'pct' ? (a > 0 && b > 0 ? b / a - 1 : null) : ok(a) && ok(b) ? b - a : null;

/**
 * @param {{ closes, market, series: Record<string, Array<{date, value}>>, sector?: { label, closes } }} q
 * @returns {{ status, rows?, market?, together?, ... }}
 */
export function factorSensitivity({ closes, market, series, sector = null }) {
  const own = byDate(closes, 'close');
  const mk = byDate(market, 'close');
  const sec = sector ? byDate(sector.closes, 'close') : null;
  const dates = [...own.keys()].filter((d) => mk.has(d) && (!sec || sec.has(d))).sort();
  const used = MACRO_SERIES.map((m) => ({ ...m, at: byDate(series?.[m.id]) })).filter(
    (m) => m.at.size,
  );
  const days = [];
  for (let i = 1; i < dates.length; i += 1) {
    const [a, b] = [dates[i - 1], dates[i]];
    /* A gap of more than a long weekend is not one day's move. */
    if (new Date(b) - new Date(a) > 5 * 864e5) continue;
    days.push({
      date: b,
      y: own.get(b) / own.get(a) - 1,
      market: mk.get(b) / mk.get(a) - 1,
      sector: sec ? sec.get(b) / sec.get(a) - 1 : null,
      ...Object.fromEntries(used.map((m) => [m.id, step(m, m.at.get(a), m.at.get(b))])),
    });
  }
  if (days.length < MIN_DAYS)
    return {
      status: 'none',
      why: `${days.length} days are shared with the market, and ${MIN_DAYS} are needed.`,
    };
  const est = (rows, id) => {
    const f = fit(
      rows.map((r) => r.y),
      [rows.map((r) => r.market), rows.map((r) => r[id])],
    );
    return f?.coef[2] || null;
  };
  const beta = fit(
    days.map((r) => r.y),
    [days.map((r) => r.market)],
  );
  const missing = MACRO_SERIES.filter((m) => !used.some((u) => u.id === m.id)).map((m) => m.label);
  const rows = [];
  for (const m of used) {
    const have = days.filter((r) => ok(r[m.id]));
    const all = have.length >= MIN_DAYS ? est(have, m.id) : null;
    if (!all) {
      missing.push(m.label);
      continue;
    }
    const half = Math.floor(have.length / 2);
    const halves = [est(have.slice(0, half), m.id), est(have.slice(half), m.id)];
    const same = halves.every((h) => h && Math.sign(h.value) === Math.sign(all.value));
    const strong = ok(all.t) && Math.abs(all.t) >= FLAT;
    rows.push({
      id: m.id,
      key: m.key,
      label: m.label,
      says: m.says,
      step: m.step,
      kind: m.kind,
      perUnit: all.value,
      effect: all.value * m.step,
      error: all.se * m.step,
      t: all.t,
      state: strong ? (same ? 'clear' : 'unsteady') : 'unclear',
      halves: halves.map((h) => (h ? h.value * m.step : null)),
      observations: have.length,
      from: have[0].date,
      to: have.at(-1).date,
    });
  }
  /* All together, on the days every series has. */
  const ids = rows.map((r) => r.id);
  const full = days.filter((r) => ids.every((i) => ok(r[i])));
  let together = null;
  if (ids.length > 1 && full.length >= MIN_DAYS) {
    const cols = [full.map((r) => r.market), ...ids.map((i) => full.map((r) => r[i]))];
    const f = fit(
      full.map((r) => r.y),
      cols,
    );
    const v = vif(cols);
    if (f)
      together = {
        observations: full.length,
        r2: f.r2,
        crowded: v.some((x) => x == null || x > CROWDED),
        rows: ids.map((i, k) => ({
          id: i,
          effect: f.coef[k + 2].value * rows[k].step,
          error: f.coef[k + 2].se * rows[k].step,
          t: f.coef[k + 2].t,
          vif: v[k + 1],
        })),
      };
  }
  return {
    status: rows.length ? 'ok' : 'none',
    why: rows.length ? null : 'None of the economic series covers enough of these days.',
    beta: beta && {
      value: beta.coef[1].value,
      error: beta.coef[1].se,
      r2: beta.r2,
      observations: beta.n,
    },
    rows,
    together,
    missing,
    from: days[0].date,
    to: days.at(-1).date,
  };
}

const STATE = {
  clear: 'Clear in both halves',
  unsteady: 'Changed between halves',
  unclear: 'Not clear',
};

/** @param {object} panel  { ticker, name, ...factorSensitivity() } */
export function sensitivityStudy(panel, { ticker, asked = [] } = {}) {
  const id = 'factor_sensitivity';
  const title = 'How the shares have moved with rates, the dollar and oil';
  if (panel?.status !== 'ok')
    return {
      id,
      title,
      status: 'none',
      why: panel?.why || 'Daily prices and economic series were not both read.',
      entity: ticker || null,
    };
  const lead = (r) => (asked.includes(r.key) ? 0 : 1);
  const rows = [...panel.rows].sort((a, b) => lead(a) - lead(b) || Math.abs(b.t) - Math.abs(a.t));
  const line = (r) =>
    r.state === 'unclear'
      ? `${r.label}: ${signed(r.effect, 2)} on a day with ${r.says}, with an error of ${pct(r.error, 2)}. That is too small beside its error to say anything.`
      : `${r.label}: ${signed(r.effect, 2)} on a day with ${r.says}, give or take ${pct(r.error, 2)}.${r.state === 'unsteady' ? ` In the two halves of the window it was ${r.halves.map((h) => signed(h, 2)).join(' and ')}.` : ''}`;
  const clear = rows.filter((r) => r.state === 'clear');
  const top = rows[0];
  const both = panel.together?.rows.find((r) => r.id === top.id);
  return {
    id,
    title,
    status: 'ok',
    entity: ticker,
    says: `${line(top)}${both && top.state !== 'unclear' && Math.abs(both.t ?? 0) < FLAT ? ' Beside the other series the link is no longer clear.' : ''}`,
    horizon: 'one day',
    assumptions: [],
    inputs: [],
    outputs: [
      figure('beta', panel.beta?.value ?? null, 'estimated', {
        label: 'Move for each 1% of the market',
        text: panel.beta ? `${panel.beta.value.toFixed(2)}%` : 'N/A',
        unit: 'ratio',
        date: panel.to,
        panels: ['factorSensitivity'],
      }),
      ...rows.map((r) =>
        figure(r.key, r.effect, 'estimated', {
          label: r.label,
          text: signed(r.effect, 2),
          unit: 'share',
          date: panel.to,
          panels: ['factorSensitivity'],
        }),
      ),
    ],
    bars: {
      unit: '% change in the shares on such a day, beside the market',
      rows: rows.map((r) => ({
        key: r.key,
        label: r.says.replace(/^an? /, ''),
        value: r.effect,
        text: `${signed(r.effect, 2)} ± ${pct(r.error, 2)}`,
        title: `${r.label}: ${STATE[r.state].toLowerCase()}, ${r.observations} days`,
        on: r.state === 'clear',
      })),
    },
    records: rows.map((r) => ({
      id: r.key,
      label: r.label,
      text: line(r),
      status: STATE[r.state],
      state: r.state,
    })),
    method: `Least squares on daily changes, ${panel.from} to ${panel.to}, each series beside the market, with errors that allow for uneven days (Newey-West). Then all series together.`,
    version: SENSITIVITY_VERSION,
    limits: [
      'One past window. It does not show a cause, and the link can change or reverse.',
      ...(clear.length ? [] : ['No link here is clear in both halves of the window.']),
      ...(panel.together?.crowded
        ? ['The series move together too much to tell their effects apart.']
        : []),
      ...(panel.missing?.length ? [`Not enough days: ${panel.missing.join(', ')}.`] : []),
      'Inflation is the rate the bond market expects, because reported inflation comes once a month and weeks late.',
    ],
    panels: ['factorSensitivity'],
  };
}
