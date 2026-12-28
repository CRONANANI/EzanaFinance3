/**
 * What every widget chart shares: a rounded axis, bars on it, and the text of a share. They are
 * drawing arithmetic only. Pure. Used by answer-dashboard.js and panel-components.js.
 */
export const ok = (x) => typeof x === 'number' && Number.isFinite(x);
export const pct = (x, d = 1) =>
  ok(x) ? `${(x * 100).toFixed(d).replace(/^-(0(\.0+)?)$/, '$1')}%` : 'N/A';

/** The end of a shared axis: the next round number at or above the largest value. */
export function axisEnd(values) {
  const top = Math.max(0, ...values.filter(ok).map(Math.abs));
  if (!top) return null;
  const k = 10 ** Math.floor(Math.log10(top));
  return [1, 2, 2.5, 5, 10].map((m) => m * k).find((v) => v >= top * 0.999);
}

/**
 * An axis from the smallest value (when below zero) to the largest, each end rounded on its own,
 * so one small negative figure does not halve the length of every other bar. All losses share
 * one side and are drawn from the left like gains.
 * @returns {{ lo, end, diverging, below }|null}
 */
export function domainOf(values) {
  const v = values.filter(ok);
  const up = axisEnd(v.filter((x) => x > 0));
  const down = axisEnd(v.filter((x) => x < 0));
  if (!up && !down) return null;
  if (!down || !up) return { lo: 0, end: up || down, diverging: false, below: !up };
  /* The zero line needs room to be seen when one side is tiny. */
  return {
    lo: -Math.max(down, up * 0.05),
    end: Math.max(up, down * 0.05),
    diverging: true,
    below: false,
  };
}

/** Bars on one stated axis, the largest marked. `rows` keep the order they came in. */
export function barsOf({ id, title, unit, rows, total = null, shown = 6, noun = 'rows', note }) {
  const all = rows.filter((r) => ok(r.value));
  if (!all.length) return null;
  const axis = domainOf(all.map((r) => r.value));
  if (!axis) return null;
  /* One bar compares with nothing. The caller shows it as a figure. */
  if (all.length < 2 && !(total > 1)) return null;
  return {
    id,
    type: 'bars',
    title,
    unit,
    ...axis,
    rows: all,
    shown: Math.min(shown, all.length),
    /* A list that stops short of everything says so. */
    total: total ?? all.length,
    noun,
    note: note || null,
  };
}
