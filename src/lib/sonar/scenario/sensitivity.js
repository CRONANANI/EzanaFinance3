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
import { rolling, shifted } from '../cross/stats.js';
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

/** Each shared day as one row: the share, the market and every series, as changes. */
export function dailyChanges({ closes, market, series, sector = null }) {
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
  return { days, used };
}

/**
 * @param {{ closes, market, series: Record<string, Array<{date, value}>>, sector?: { label, closes } }} q
 * @returns {{ status, rows?, market?, together?, ... }}
 */
export function factorSensitivity({ closes, market, series, sector = null, least = MIN_DAYS }) {
  const { days, used } = dailyChanges({ closes, market, series, sector });
  if (days.length < least)
    return {
      status: 'none',
      why: `${days.length} days are shared with the market, and ${least} are needed.`,
    };
  const est = (rows, id) => {
    const f = fit(
      rows.map((r) => r.y),
      [rows.map((r) => r.market), rows.map((r) => r[id])],
    );
    return f ? { ...f.coef[2], r2: f.r2 } : null;
  };
  const beta = fit(
    days.map((r) => r.y),
    [days.map((r) => r.market)],
  );
  const missing = MACRO_SERIES.filter((m) => !used.some((u) => u.id === m.id)).map((m) => m.label);
  const rows = [];
  for (const m of used) {
    const have = days.filter((r) => ok(r[m.id]));
    const all = have.length >= least ? est(have, m.id) : null;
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
      r2: all.r2,
      observations: have.length,
      covered: have.length / days.length,
      from: have[0].date,
      to: have.at(-1).date,
    });
  }
  /* All together, on the days every series has. */
  const ids = rows.map((r) => r.id);
  const full = days.filter((r) => ids.every((i) => ok(r[i])));
  let together = null;
  if (ids.length > 1 && full.length >= least) {
    const cols = [full.map((r) => r.market), ...ids.map((i) => full.map((r) => r[i]))];
    const f = fit(
      full.map((r) => r.y),
      cols,
    );
    const v = vif(cols);
    /* A joint link that has another sign in one half of the window is not one to add up. */
    const mid = Math.floor(full.length / 2);
    const halves = [full.slice(0, mid), full.slice(mid)].map((part) =>
      fit(
        part.map((r) => r.y),
        [part.map((r) => r.market), ...ids.map((i) => part.map((r) => r[i]))],
      ),
    );
    const same = (k) =>
      halves.every((h) => h && Math.sign(h.coef[k].value) === Math.sign(f?.coef[k].value));
    if (f)
      together = {
        observations: full.length,
        r2: f.r2,
        market: { stable: same(1), value: f.coef[1].value, error: f.coef[1].se, t: f.coef[1].t },
        crowded: v.some((x) => x == null || x > CROWDED),
        rows: ids.map((i, k) => ({
          id: i,
          key: rows[k].key,
          stable: same(k + 2),
          perUnit: f.coef[k + 2].value,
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

/** Windows a question can be read over, longest first. */
export const WINDOWS = [
  { id: 'y5', label: '5 years', years: 5 },
  { id: 'y3', label: '3 years', years: 3 },
  { id: 'y2', label: '2 years', years: 2 },
  { id: 'y1', label: '1 year', years: 1 },
  { id: 'm6', label: '6 months', years: 0.5 },
];
const Z95 = 1.96;
/* Fewer days than this and a window of six months is not reported. */
const WINDOW_DAYS = { m6: 100 };

/**
 * The same links over several windows ending on the same day.
 *
 *   steady     the last year does not differ from the years before it by more than their errors allow
 *   shifting   it does
 *   reversed   it does, both are clear of zero, and their signs differ
 *   unclear    no window is clear of zero
 *
 * @returns {{ windows: object[], missing: string[], factors: Record<string, string> }|null}
 */
export function stabilityOf({ closes, market, series, now = null }) {
  const last = now || closes?.at(-1)?.date;
  if (!last) return null;
  const windows = [];
  const missing = [];
  const first = closes[0].date;
  for (const w of WINDOWS) {
    const from = new Date(Date.parse(last) - w.years * 365.25 * 864e5).toISOString().slice(0, 10);
    /* A window that the prices do not reach back to is named, not filled with a shorter one. */
    if (Date.parse(first) - Date.parse(from) > 20 * 864e5) {
      missing.push(w.label);
      continue;
    }
    const cut = (rows) => (rows || []).filter((r) => String(r.date).slice(0, 10) >= from);
    const r = factorSensitivity({
      closes: cut(closes),
      market: cut(market),
      series: Object.fromEntries(Object.entries(series || {}).map(([k, v]) => [k, cut(v)])),
      least: WINDOW_DAYS[w.id] || MIN_DAYS,
    });
    if (r.status !== 'ok') {
      missing.push(w.label);
      continue;
    }
    windows.push({
      id: w.id,
      label: w.label,
      from: r.from,
      to: r.to,
      crowded: r.together?.crowded || false,
      rows: r.rows.map((x) => ({
        key: x.key,
        effect: x.effect,
        error: x.error,
        low: x.effect - Z95 * x.error,
        high: x.effect + Z95 * x.error,
        t: x.t,
        r2: x.r2,
        observations: x.observations,
        covered: x.covered,
      })),
    });
  }
  if (!windows.length) return null;
  /* Windows that end on one day share most of their days, so they cannot be tested against each other. The last
     year and the years before it share none, and those two are. */
  const split = new Date(Date.parse(last) - 365.25 * 864e5).toISOString().slice(0, 10);
  const part = (keep) =>
    factorSensitivity({
      closes: closes.filter((r) => keep(String(r.date).slice(0, 10))),
      market: market.filter((r) => keep(String(r.date).slice(0, 10))),
      series: Object.fromEntries(
        Object.entries(series || {}).map(([k, v]) => [
          k,
          (v || []).filter((r) => keep(String(r.date).slice(0, 10))),
        ]),
      ),
    });
  const [late, early] = [part((d) => d >= split), part((d) => d < split)];
  const factors = {};
  const changes = {};
  for (const key of new Set(windows.flatMap((w) => w.rows.map((r) => r.key)))) {
    const rows = windows.map((w) => w.rows.find((r) => r.key === key)).filter(Boolean);
    const clear = rows.some((r) => r.low > 0 || r.high < 0);
    const [a, b] = [late, early].map((x) => x.rows?.find((r) => r.key === key));
    const test =
      a && b ? shifted({ value: a.effect, se: a.error }, { value: b.effect, se: b.error }) : null;
    if (test) changes[key] = { recent: a.effect, before: b.effect, ...test };
    factors[key] = !clear
      ? 'unclear'
      : !test
        ? 'one_window'
        : !test.clear
          ? 'steady'
          : Math.abs(a.t ?? 0) >= FLAT &&
              Math.abs(b.t ?? 0) >= FLAT &&
              Math.sign(a.effect) !== Math.sign(b.effect)
            ? 'reversed'
            : 'shifting';
  }
  /* The path of the link: the share beside the market, against each series, over a moving window. */
  const { days, used } = dailyChanges({ closes, market, series });
  const beta = fit(
    days.map((r) => r.y),
    [days.map((r) => r.market)],
  )?.coef[1].value;
  const paths = {};
  if (ok(beta))
    for (const m of used) {
      const r = rolling(
        days.map((d) => ({ date: d.date, x: d[m.id], y: d.y - beta * d.market })),
        { window: 126, step: 21 },
      );
      if (r.status === 'ok') paths[m.key] = r;
    }
  return { windows, missing, factors, changes, paths };
}
export const STABLE = {
  steady: 'No clear change',
  shifting: 'Changed in the last year',
  reversed: 'Reversed in the last year',
  unclear: 'Not clear in any window',
  one_window: 'One window only',
};

/** The windows beside one another, as a study of its own. */
export function stabilityStudy(panel, { ticker, asked = [] } = {}) {
  const st = panel?.stability;
  const id = 'sensitivity_windows';
  const title = 'Whether the link holds over different periods';
  if (panel?.status !== 'ok' || !st || st.windows.length < 2)
    return {
      id,
      title,
      status: 'none',
      why: 'Daily prices and economic series do not cover two different periods.',
      entity: ticker || null,
    };
  const order = [...asked, ...Object.keys(st.factors)].filter(
    (k, i, a) => st.factors[k] && a.indexOf(k) === i,
  );
  const name = (k) => MACRO_SERIES.find((m) => m.key === k)?.label || k;
  const cell = (w, k) => w.rows.find((r) => r.key === k);
  const outputs = st.windows.flatMap((w) =>
    order
      .map((k) => cell(w, k))
      .filter(Boolean)
      .map((r) =>
        figure(`${r.key}_${w.id}`, r.effect, 'estimated', {
          label: `${name(r.key)}, ${w.label}`,
          text: signed(r.effect, 2),
          unit: 'share',
          date: w.to,
          panels: ['factorSensitivity'],
        }),
      ),
  );
  const k0 = order[0];
  return {
    id,
    title,
    status: st.missing.length ? 'partial' : 'ok',
    entity: ticker,
    says: `${name(k0)}: ${STABLE[st.factors[k0]].toLowerCase()}. ${st.windows
      .filter((w) => cell(w, k0))
      .map((w) => `${w.label} ${signed(cell(w, k0).effect, 2)}`)
      .join(', ')}.`,
    horizon: 'one day',
    assumptions: [],
    inputs: [],
    outputs,
    table: {
      corner: 'Window',
      unit: 'Estimated from past days',
      columns: order.map((k) => ({ id: k, label: name(k), kind: 'estimated' })),
      rows: [
        ...st.windows.map((w) => ({
          id: w.id,
          label: `${w.label}, ${Math.max(...w.rows.map((r) => r.observations))} days`,
          cells: order.map((k) => {
            const r = cell(w, k);
            return r
              ? {
                  text: signed(r.effect, 2),
                  value: r.effect,
                  sub: `${signed(r.low, 2)} to ${signed(r.high, 2)}, error ${pct(r.error, 2)}, R² ${r.r2 == null ? 'n/a' : r.r2.toFixed(2)}`,
                }
              : { text: 'n/a', why: 'Too few shared days' };
          }),
        })),
        {
          id: 'verdict',
          label: 'Across windows',
          cells: order.map((k) => ({ text: STABLE[st.factors[k]] })),
        },
      ],
    },
    method:
      'The same daily regression beside the market, run on windows that end on the same day. The second line of a cell is the 95% confidence interval, the standard error and the share of the daily moves explained together with the market.',
    version: SENSITIVITY_VERSION,
    limits: [
      'The windows overlap, so only the last year against the years before it, which share no day, is tested for a change.',
      'A link that held over every window can still end. None of them shows a cause.',
      ...(st.missing.length ? [`Not enough days for: ${st.missing.join(', ')}.`] : []),
    ],
    panels: ['factorSensitivity'],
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

/** The path of the leading link. Drawn, and not a test: its windows share days. */
export function rollingStudy(panel, { ticker, asked = [] } = {}) {
  const paths = panel?.stability?.paths || {};
  const key = asked.find((k) => paths[k]) || Object.keys(paths)[0];
  const p = paths[key];
  if (!p || p.points.length < 4) return null;
  const label = MACRO_SERIES.find((m) => m.key === key)?.label || key;
  return {
    id: 'rolling_link',
    title: `How the link with ${label.replace(/^US /, 'the US ')} has moved over time`,
    status: 'ok',
    entity: ticker,
    says: `Over moving windows of six months the correlation ran from ${p.low.toFixed(2)} to ${p.high.toFixed(2)}, against ${p.whole.toFixed(2)} for all days together.${p.changesSign ? ' It has had both signs.' : ''}`,
    horizon: 'one day',
    assumptions: [],
    inputs: [],
    outputs: p.points.map((x) =>
      figure(`r_${x.date}`, x.value, 'estimated', {
        label: `Correlation to ${x.date}`,
        text: x.value.toFixed(2),
        unit: 'ratio',
        date: x.date,
        panels: ['factorSensitivity'],
      }),
    ),
    series: { unit: 'correlation', points: p.points.map((x) => ({ x: x.date, y: x.value })) },
    method: `Correlation between the daily change in ${label.toLowerCase()} and the part of the share’s return the market does not explain, over ${p.window} sessions, moved forward 21 at a time. ${p.observations} days.`,
    version: SENSITIVITY_VERSION,
    limits: [
      'Neighbouring points share most of their days, so a smooth path is expected and proves nothing.',
      'Correlation is not cause.',
    ],
    panels: ['factorSensitivity'],
  };
}
