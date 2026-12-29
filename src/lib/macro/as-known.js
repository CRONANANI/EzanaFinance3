/**
 * US economic figures as they stood on a past day (Phase VIII, Dec 29 2026).
 *
 * "What did payrolls show in March 2020, before the revisions?" cannot be answered with today's figure. This reads
 * the archive of the source (vintages.js) for a few series whose first release and later changes are kept, and
 * says for each when it came out, what it said then and what it says now.
 *
 * A figure is used only with the day it became public. A period that is older than the archive has no true release
 * day, so it is left out and that is said. A current value never stands in for a missing old one. Pure, apart from
 * the reader passed in.
 */
import { knownOn, releaseDatesKnown, revisions } from './vintages.js';

export const AS_KNOWN_VERSION = 'as-known-v1';
const S = (id, label, unit, re) => ({ id, label, unit, re });
export const ARCHIVED = [
  S('UNRATE', 'US unemployment rate', '%', /\bunemployment\b|\bjobless rate\b/i),
  S(
    'PAYEMS',
    'US payroll employment',
    'thousand people',
    /\b(?:non-?farm |payrolls?\b|jobs (?:report|numbers?))/i,
  ),
  S('CPIAUCSL', 'US consumer price index', 'index', /\b(?:cpi|consumer prices?|inflation)\b/i),
  S('GDPC1', 'US real GDP', 'billion 2017 dollars', /\bgdp\b|\beconomic growth\b/i),
  S('INDPRO', 'US industrial production', 'index', /\bindustrial production\b/i),
  S('RSAFS', 'US retail sales', 'million dollars', /\bretail sales\b/i),
];
const MONTH = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const THEN =
  /\b(?:first (?:reported|released|published|print)|initial(?:ly)? (?:reported|released|print|estimate)|before (?:the |any |later )?revisions?|revis(?:ed|ions?)|as (?:it was )?known|at the time|vintage|in real time|originally (?:reported|published))\b/i;
const DAY = 864e5;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

/**
 * @returns {null | { series: object, on: string|null }}  `on`: the end of the month, quarter or year asked about, or
 *   null when the question is about revisions in general
 */
export function asKnownAsk(question, now = new Date()) {
  const q = String(question || '');
  if (!THEN.test(q)) return null;
  const series = ARCHIVED.find((s) => s.re.test(q));
  if (!series) return null;
  /* Another country's figure is not in this archive. */
  if (
    /\b(?:euro ?(?:area|zone)|uk|british|canad\w+|chin\w+|japan\w*|german\w*|french|india\w*|mexic\w*|brazil\w*)\b/i.test(
      q,
    )
  )
    return null;
  const m = new RegExp(
    `\\b(${MONTH.map((x) => `${x}|${x.slice(0, 3)}`).join('|')})\\.?,? (\\d{4})\\b`,
    'i',
  ).exec(q);
  const y = /\b(?:19|20)\d{2}\b/.exec(q);
  const at = m
    ? Date.UTC(
        Number(m[2]),
        MONTH.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3))) + 1,
        0,
      )
    : y
      ? Date.UTC(Number(y[0]) + 1, 0, 0)
      : null;
  return { series, on: at == null ? null : iso(Math.min(at, now.getTime())) };
}

const say = (v, u) =>
  `${Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 })}${u === '%' ? '%' : ` ${u}`}`;
/**
 * @param {{ series, on }} ask
 * @param {(id: string, start: string) => Promise<Array<{ date, value, from, to }>>} read  eyes/fred.js fredVintages
 * @returns {Promise<{ status: 'ok'|'none', rows: object[], why?: string, text?: string }>}
 */
export async function asKnown(ask, read, { now = new Date() } = {}) {
  const on = ask.on || iso(now);
  const start = iso(Date.parse(on) - 500 * DAY);
  const all = await read(ask.series.id, start);
  const dated = new Set(releaseDatesKnown(all).map((r) => r.date));
  const then = knownOn(all, on)
    .filter((r) => dated.has(r.date))
    .slice(-3);
  if (!then.length)
    return {
      status: 'none',
      rows: [],
      why: `The archive has no dated release of ${ask.series.label} by ${on}.`,
    };
  const history = new Map(revisions(all).map((r) => [r.date, r]));
  const rows = then.map((r) => {
    const h = history.get(r.date);
    return {
      series: ask.series.id,
      observed: r.date,
      published: h.published,
      vintage: String(r.from).slice(0, 10),
      then: r.value,
      first: h.first,
      now: h.latest,
      versions: h.versions,
    };
  });
  const last = rows.at(-1);
  const u = ask.series.unit;
  return {
    status: 'ok',
    version: AS_KNOWN_VERSION,
    label: ask.series.label,
    unit: u,
    on,
    rows,
    text: `${ask.series.label}, as public on ${on}: ${rows.map((r) => `${say(r.then, u)} for the period from ${r.observed}`).join('; ')}. The newest of these was first published on ${last.published} as ${say(last.first, u)}${last.now === last.first ? ' and has not changed since' : ` and reads ${say(last.now, u)} today`}.${u === 'index' || /dollars/.test(u) ? ' Index and dollar levels also move when the source changes its base year, so compare growth and not levels.' : ''}`,
  };
}
