/**
 * Which move a question means when it states no period (Dec 28 2026).
 *
 * "Why has Oracle's rally weakened?" was measured over the last three months whatever the price
 * had done, so a true premise could be denied. Here the recent daily closes are cut into legs
 * (rises and falls large enough for that stock's own volatility), several fixed windows are
 * measured beside them, and the leg the wording points to becomes the window. Catalysts are then
 * looked for on that leg's dates.
 *
 * A stated period is never replaced. When the closes hold no such move the result says which
 * windows were checked. When two readings differ materially the other is offered, not hidden.
 *
 * Daily closes only: a move inside one session is not visible here. Pure. Tested in
 * scripts/check-sonar-time-windows.mjs.
 */
export const WINDOWS_VERSION = 'price-windows-v1';

const UP =
  /\b(?:up|ris(?:e|es|en|ing)|rose|rall(?:y|ied|ies|ying)|jump\w*|surg\w*|soar\w*|climb\w*|gain(?:ed|s|ing)?|higher|rebound\w*|recover\w*|comeback|bounc\w*|advance[ds]?|run[- ]?up|strength|strong)\b/i;
const DOWN =
  /\b(?:down|f[ae]ll(?:s|en|ing)?|drop\w*|declin\w*|slid(?:e|es|ing)?|sank|sink\w*|plung\w*|tumbl\w*|slump\w*|sell-?off|lower|weak\w*|losing|lost|los(?:s|ses)|fad(?:e|ed|es|ing)|stall\w*|revers\w*|pull(?:ed|ing)?[- ]?back|crash\w*|cool\w*|slow\w*|slipp\w*|hit|hurt|shook)\b/i;

/** @returns {{ dir: 1|-1|0, mixed: boolean }} mixed: weakness inside a rise, or the reverse */
export function directionAsked(question) {
  const q = String(question || '').replace(/\[Page:[^\]]*\]/g, '');
  const up = UP.test(q);
  const down = DOWN.test(q);
  if (up && down) {
    /* "rally weakened": the rise is the setting and the weakness is what is asked. */
    const rise = /\b(?:rally|run|recovery|rebound|advance|gains?|strength|momentum)\b/i.test(q);
    return { dir: rise ? -1 : 1, mixed: true };
  }
  return { dir: up ? 1 : down ? -1 : 0, mixed: false };
}

const clean = (bars) =>
  (Array.isArray(bars) ? bars : [])
    .map((b) => ({
      date: String(b.date || '').slice(0, 10),
      close: Number(b.close),
      volume: Number.isFinite(Number(b.volume)) && Number(b.volume) > 0 ? Number(b.volume) : null,
    }))
    .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date) && b.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter((b, i, a) => i === 0 || a[i - 1].date !== b.date);

/** Standard deviation of daily returns over the last `n` sessions. */
function dailyVol(bars, n = 120) {
  const r = [];
  for (let i = Math.max(1, bars.length - n); i < bars.length; i += 1)
    r.push(bars[i].close / bars[i - 1].close - 1);
  if (r.length < 10) return null;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
}

/** The closes as alternating rises and falls, each at least `size` from turn to turn. */
export function legsOf(input, size) {
  const b = clean(input);
  if (b.length < 3 || !(size > 0)) return [];
  const turns = [0];
  let dir = 0;
  let ext = 0;
  for (let i = 1; i < b.length; i += 1) {
    const from = b[turns.at(-1)].close;
    if (dir === 0) {
      if (Math.abs(b[i].close / from - 1) >= size) {
        dir = b[i].close > from ? 1 : -1;
        ext = i;
      }
      continue;
    }
    if ((b[i].close - b[ext].close) * dir > 0) ext = i;
    else if ((b[i].close / b[ext].close - 1) * -dir >= size) {
      turns.push(ext);
      dir = -dir;
      ext = i;
    }
  }
  if (dir === 0) return [];
  turns.push(ext);
  const legs = [];
  for (let k = 1; k < turns.length; k += 1) {
    const [i, j] = [turns[k - 1], turns[k]];
    if (j <= i) continue;
    legs.push({
      from: b[i].date,
      to: b[j].date,
      start: b[i].close,
      end: b[j].close,
      dir: b[j].close > b[i].close ? 1 : -1,
      return: b[j].close / b[i].close - 1,
      sessions: j - i,
      endedAgo: b.length - 1 - j,
      i,
      j,
    });
  }
  return legs;
}

const FIXED = [
  ['latest session', 1],
  ['past week', 5],
  ['past month', 21],
  ['past quarter', 63],
  ['past six months', 126],
  ['past year', 252],
];
export function fixedWindows(input) {
  const b = clean(input);
  const end = b.at(-1);
  if (!end) return [];
  const out = FIXED.filter(([, n]) => b.length > n).map(([label, n]) => {
    const s = b[b.length - 1 - n];
    return { label, from: s.date, to: end.date, return: end.close / s.close - 1 };
  });
  const jan = `${end.date.slice(0, 4)}-01-01`;
  const y = b.filter((x) => x.date < jan).at(-1);
  if (y)
    out.push({
      label: 'year to date',
      from: y.date,
      to: end.date,
      return: end.close / y.close - 1,
    });
  return out;
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function volumeIn(b, leg) {
  const during = b
    .slice(leg.i + 1, leg.j + 1)
    .map((x) => x.volume)
    .filter(Boolean);
  const before = b
    .slice(Math.max(0, leg.i - 60), leg.i + 1)
    .map((x) => x.volume)
    .filter(Boolean);
  if (during.length < 2 || before.length < 20) return null;
  return +(mean(during) / mean(before)).toFixed(2);
}

export const PATTERNS = {
  rally_in_decline: 'a rise inside a longer decline',
  recovery: 'a recovery from an earlier fall',
  uptrend: 'a rise that continues a longer advance',
  rise_from_flat: 'a rise after a flat period',
  pullback_in_advance: 'a fall inside a longer advance',
  advance_reversed: 'a fall that has undone most of an earlier advance',
  decline_continues: 'a fall that continues a longer decline',
  fall_from_flat: 'a fall after a flat period',
};
/** Where a leg sits in the longer record. */
function patternOf(b, leg) {
  const from = Math.max(0, leg.i - 126);
  if (leg.i - from < 40) return null;
  const past = b.slice(from, leg.i + 1);
  if (leg.dir > 0) {
    const high = Math.max(...past.map((x) => x.close));
    const fall = leg.start / high - 1;
    if (fall <= -0.12) {
      const regained = (leg.end - leg.start) / (high - leg.start);
      return regained >= 0.7 ? 'recovery' : 'rally_in_decline';
    }
    return leg.start / past[0].close - 1 >= 0.08 ? 'uptrend' : 'rise_from_flat';
  }
  const low = Math.min(...past.map((x) => x.close));
  const rise = leg.start / low - 1;
  if (rise >= 0.12) {
    const undone = (leg.start - leg.end) / (leg.start - low);
    return undone >= 0.7 ? 'advance_reversed' : 'pullback_in_advance';
  }
  return leg.start / past[0].close - 1 <= -0.08 ? 'decline_continues' : 'fall_from_flat';
}

const pct = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const strip = ({ i, j, start, end, ...l }) => ({ ...l, startClose: start, endClose: end });

/**
 * @param {Array<{ date, close, volume? }>} bars  about a year of daily closes
 * @param {{ question?: string, asked?: { dir, mixed } }} opts
 * @returns {null | { version, asked, chosen, pattern, volume, legs, windows, other, premise, note }}
 */
export function readMoves(bars, { question = '', asked = directionAsked(question) } = {}) {
  const b = clean(bars);
  if (b.length < 30) return null;
  const vol = dailyVol(b) || 0.02;
  /* Four ordinary days' movement times two, within 5% and 20%: the size of a move that stock
     makes for a reason and not by drift. Weakness inside a rise is looked for at a finer grain. */
  const size = Math.min(0.2, Math.max(0.05, vol * Math.sqrt(4) * 2));
  const fine = Math.max(0.03, size * 0.6);
  const legs = legsOf(b, size);
  const all = asked.mixed ? legsOf(b, fine) : legs;
  const windows = fixedWindows(b);
  const recent = (l) => l.endedAgo <= 63;
  const pick = (list, dir) =>
    list.filter((l) => (!dir || l.dir === dir) && recent(l)).at(-1) || null;
  let leg = pick(all, asked.dir);
  /* A fall too small for a leg of its own can still be what the reader saw this month. */
  let source = 'leg';
  if (!leg && asked.dir) {
    const w = windows
      .filter((x) => x.label !== 'latest session' && Math.sign(x.return) === asked.dir)
      .sort((a, c) => Math.abs(c.return) - Math.abs(a.return))
      .find((x) => Math.abs(x.return) >= Math.max(0.02, vol));
    if (w) {
      const i = b.findIndex((x) => x.date === w.from);
      leg = {
        ...w,
        start: b[i].close,
        end: b.at(-1).close,
        dir: asked.dir,
        sessions: b.length - 1 - i,
        endedAgo: 0,
        i,
        j: b.length - 1,
      };
      source = 'window';
    }
  }
  const checked = windows.map((w) => `${w.label} ${pct(w.return)}`).join(', ');
  if (!leg) {
    if (asked.dir)
      return {
        version: WINDOWS_VERSION,
        asked,
        chosen: null,
        pattern: null,
        volume: null,
        legs: legs.slice(-4).map(strip),
        windows,
        other: null,
        premise: 'not_seen',
        note: `No ${asked.dir > 0 ? 'rise' : 'fall'} of ordinary size shows in the daily closes of the last three months. Changes checked: ${checked}.`,
      };
    return null;
  }
  const pattern = patternOf(b, leg);
  const after = b.at(-1).close / leg.end - 1;
  /* The reading a careful person would also consider: the latest leg the other way, when it is
     nearly as large and as recent, or the one before in the same direction when it is larger. */
  const rival =
    legs
      .filter((l) => recent(l) && l.from !== leg.from)
      .sort((x, y) => Math.abs(y.return) - Math.abs(x.return))
      .find((l) =>
        asked.dir
          ? l.dir === leg.dir && Math.abs(l.return) > Math.abs(leg.return) * 1.5
          : Math.abs(l.return) >= Math.abs(leg.return) * 0.8,
      ) || null;
  const v = volumeIn(b, leg);
  return {
    version: WINDOWS_VERSION,
    asked,
    chosen: {
      ...strip(leg),
      source,
      label: `${leg.sessions} trading days`,
      reason:
        source === 'leg'
          ? `the latest ${leg.dir > 0 ? 'rise' : 'fall'} large enough to stand out from this stock’s ordinary daily movement`
          : `the ${leg.label}, the largest ${leg.dir > 0 ? 'rise' : 'fall'} among the periods checked`,
    },
    pattern,
    patternText: pattern ? PATTERNS[pattern] : null,
    since: leg.endedAgo ? { sessions: leg.endedAgo, return: after } : null,
    volume: v,
    legs: legs.slice(-4).map(strip),
    windows,
    other: rival ? strip(rival) : null,
    premise: 'seen',
    note: `No period was stated, so this reads ${leg.from} to ${leg.to} (${pct(leg.return)}): ${
      source === 'leg'
        ? 'the latest move of that kind that stands out'
        : 'the clearest change of that kind'
    }.${rival ? ` If you meant ${rival.from} to ${rival.to} (${pct(rival.return)}), ask about that period.` : ''}`,
  };
}
