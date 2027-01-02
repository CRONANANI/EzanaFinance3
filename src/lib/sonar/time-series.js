/**
 * The geometry behind every Sonar chart of something over time (Jan 2 2027). Dates sit where they fall in time and
 * not at equal steps, a period without an observation breaks the line, and a reader's pointer always lands on an
 * observation that exists: nothing between two of them is ever read out as a figure. Pure and client-safe.
 * Tested in scripts/check-sonar-refinement.mjs.
 */
const DAY = 864e5;
const ok = (v) => typeof v === 'number' && Number.isFinite(v);

/** A period as the moment it stands for: a day, or the first day of a month, quarter or year. NaN when unreadable. */
export function timeOf(x) {
  const s = String(x ?? '');
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return Date.UTC(+m[1], +m[2] - 1, 1);
  m = /^(\d{4})-?\s?Q([1-4])$/i.exec(s) || null;
  if (m) return Date.UTC(+m[1], (+m[2] - 1) * 3, 1);
  m = /^(?:FY\s?)?(\d{4})$/i.exec(s);
  return m ? Date.UTC(+m[1], 0, 1) : NaN;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The observation's own date, no finer than it was published: "Nov 2026", "Nov 3, 2026", "Q3 2026", "2026". */
export function periodText(x) {
  const s = String(x ?? '');
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${MONTHS[+m[2] - 1]} ${+m[3]}, ${m[1]}`;
  m = /^(\d{4})-(\d{2})$/.exec(s);
  if (m) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
  m = /^(\d{4})-?\s?Q([1-4])$/i.exec(s);
  return m ? `Q${m[2]} ${m[1]}` : s;
}

/** Points in order of time, each with its moment. Ones without a readable date are left out. */
export const placed = (points) =>
  (points || [])
    .map((p) => ({
      x: p.x,
      y: ok(p.y) ? p.y : p.y == null ? null : ok(+p.y) ? +p.y : null,
      t: timeOf(p.x),
    }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);

/* The usual step between observations. Well over it with nothing recorded is a gap. */
export function stepOf(points) {
  const d = points
    .slice(1)
    .map((p, i) => p.t - points[i].t)
    .sort((a, b) => a - b);
  return d.length ? d[Math.floor(d.length / 2)] : DAY;
}

/** The stretches of a line that have an observation in every step. */
export function stretches(points) {
  const room = Math.max(stepOf(points) * 1.9, 11 * DAY);
  const out = [];
  let run = [];
  for (const p of points) {
    if (!ok(p.y)) {
      if (run.length) out.push(run);
      run = [];
      continue;
    }
    if (run.length && p.t - run.at(-1).t > room) {
      out.push(run);
      run = [];
    }
    run.push(p);
  }
  if (run.length) out.push(run);
  return out;
}

/** The observation nearest to a moment, or null when there is none. Never a value in between. */
export function nearest(points, t) {
  let best = null;
  for (const p of points)
    if (ok(p.y) && (!best || Math.abs(p.t - t) < Math.abs(best.t - t))) best = p;
  return best;
}

const YEAR = 365.25 * DAY;
const SPANS = [
  ['1Y', 1],
  ['3Y', 3],
  ['5Y', 5],
  ['10Y', 10],
  ['20Y', 20],
];
/** The periods a history is long enough to choose between, the whole of it last. None when there is one only. */
export function rangesOf(points) {
  if (points.length < 24) return [];
  const last = points.at(-1).t;
  const years = (last - points[0].t) / YEAR;
  const fit = SPANS.filter(
    ([, y]) => years > y * 1.15 && points.filter((p) => p.t >= last - y * YEAR).length >= 8,
  ).slice(-3);
  return fit.length
    ? [
        ...fit.map(([id, y]) => ({ id, from: last - y * YEAR - 2 * DAY })),
        { id: 'All', from: -Infinity },
      ]
    : [];
}

/** Round values for the axis, and a range that holds every point. */
export function axisOf(values, { zero = false, count = 4 } = {}) {
  const vs = values.filter(ok);
  if (!vs.length) return null;
  let lo = Math.min(...vs, ...(zero ? [0] : []));
  let hi = Math.max(...vs, ...(zero ? [0] : []));
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.1 || 1;
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw) || 10 * pow;
  const from = Math.floor(lo / step + 1e-9) * step;
  const to = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let v = from; v <= to + step / 2; v += step) ticks.push(+v.toPrecision(12));
  return { lo: from, hi: to, ticks, step };
}

/** Up to `count` dates along the axis, far enough apart to read. */
export function datesOf(from, to, count = 5) {
  const years = (to - from) / YEAR;
  const out = [];
  if (years >= 3) {
    const step = [1, 2, 5, 10, 20].find((s) => years / s <= count) || 20;
    const first = Math.ceil((new Date(from).getUTCFullYear() + 0.01) / step) * step;
    for (let y = first; Date.UTC(y, 0, 1) <= to; y += step)
      out.push({ t: Date.UTC(y, 0, 1), text: String(y) });
    return out;
  }
  const months = years * 12;
  const step = [1, 2, 3, 6, 12].find((s) => months / s <= count) || 12;
  if (months < 2) {
    const n = Math.max(2, Math.min(count, 4));
    for (let i = 0; i < n; i += 1) {
      const t = from + ((to - from) * i) / (n - 1);
      const d = new Date(t);
      out.push({ t, text: `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` });
    }
    return out;
  }
  const d = new Date(from);
  let k = d.getUTCFullYear() * 12 + d.getUTCMonth() + 1;
  k = Math.ceil(k / step) * step;
  for (; Date.UTC(Math.floor(k / 12), k % 12, 1) <= to; k += step)
    out.push({
      t: Date.UTC(Math.floor(k / 12), k % 12, 1),
      text: `${MONTHS[k % 12]} ${Math.floor(k / 12)}`,
    });
  return out;
}

/**
 * Events along the axis, with those too close together on the screen gathered behind one mark.
 * @param {{ t: number }[]} events  in order of time
 * @param {(t: number) => number} at  where a moment falls, in pixels
 */
export function gathered(events, at, room = 22) {
  const out = [];
  for (const e of events) {
    const x = at(e.t);
    const last = out.at(-1);
    if (last && x - last.last < room) {
      last.events.push(e);
      last.last = x;
      last.x = (last.first + x) / 2;
    } else out.push({ x, first: x, last: x, events: [e] });
  }
  return out.map(({ x, events: es }) => ({ x, events: es }));
}
