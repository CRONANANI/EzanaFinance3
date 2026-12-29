/**
 * Economic figures as they stood on a past day (Phase VII-B, Dec 29 2026).
 *
 * A figure for a month is published once and changed later. The archive of the same source (ALFRED) keeps each
 * value with the days it was the current one, and is read with the key Ezana already has. A study of the past
 * may use a value only from the day it came out. Pure: eyes/fred.js reads the rows.
 */
export const VINTAGE_VERSION = 'vintage-v1';
const day = (x) => String(x || '').slice(0, 10);

/** The newest value of each period a reader could see on a day. A later correction is not seen. */
export function knownOn(rows, on) {
  const best = new Map();
  for (const r of rows || []) {
    if (r.value == null || !day(r.from) || day(r.from) > day(on)) continue;
    const had = best.get(r.date);
    if (!had || day(r.from) > day(had.from)) best.set(r.date, r);
  }
  return [...best.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** For each period: when it first came out, how late that was, and how far it has moved since. */
export function revisions(rows) {
  const by = new Map();
  for (const r of rows || [])
    if (r.value != null && day(r.from)) by.set(r.date, [...(by.get(r.date) || []), r]);
  return [...by.entries()]
    .map(([date, list]) => {
      const s = [...list].sort((a, b) => day(a.from).localeCompare(day(b.from)));
      return {
        date,
        published: day(s[0].from),
        lagDays: Math.round((Date.parse(day(s[0].from)) - Date.parse(date)) / 864e5),
        first: s[0].value,
        latest: s.at(-1).value,
        versions: s.length,
        change: s.at(-1).value - s[0].value,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
/** The archive starts later than the series. Periods first seen on its first day have no true release date. */
export function releaseDatesKnown(rows) {
  const start = (rows || [])
    .map((r) => day(r.from))
    .filter(Boolean)
    .sort()[0];
  return revisions(rows).filter((r) => r.published !== start);
}
