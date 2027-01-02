/**
 * What a map in a Sonar answer knows (Jan 2 2027): each country's own figure by its ISO code, never by its name on
 * screen, with its place, its share of the published world total and its change on the year where those are on
 * record. A country without a figure is "no figure on record" and a measured zero is a zero; the two never look the
 * same and neither is filled in. It serves output, exports, indicators, risk and a portfolio's countries alike:
 * whatever a ranking of countries measures. Pure. Tested in scripts/check-sonar-refinement.mjs.
 */
import { isoOf, placeRanking, worldDots } from './dot-map.js';
import { WORLD_NAMES } from './world-dots.js';
import { valueParts, valueText } from './presentation/value-text.js';
import { formatFigure } from './presentation/contracts.js';
import { periodText } from './time-series.js';

const ok = (v) => typeof v === 'number' && Number.isFinite(v);
/* A share of a total says something for an amount. For a rate, an index or a rank it says nothing. */
const AMOUNT = (unit) =>
  !/%|percent|index|rate|ratio|score|rank|per capita|per person/i.test(unit || '');
const say = (v, unit) => valueText(v, unit) ?? formatFigure(v, unit);

export const MAP_ROWS = 5;

/**
 * @param {object} vis  a ranking: { id, title, unit, period, source, method, rows, countries?, world? }
 * @returns {object|null} null when its rows are not countries
 */
export function geographyOf(vis, shown = MAP_ROWS) {
  const rows = (vis?.rows || [])
    .map((r) => ({ ...r, value: r.value == null ? null : Number(r.value) }))
    .filter((r) => r.label && ok(r.value));
  const at = placeRanking(rows);
  if (!at.isCountries) return null;
  const unit = vis.unit && vis.unit !== 'value' ? vis.unit : null;
  const world =
    ok(Number(vis.world?.value)) && vis.world.value > 0 && AMOUNT(unit) ? vis.world : null;
  const known = new Map();
  const add = (iso3, x) => iso3 && !known.has(iso3) && known.set(iso3, { iso3, ...x });
  for (const c of vis.countries || [])
    add(isoOf(c.iso3) || c.iso3, {
      name: c.name,
      value: ok(Number(c.value)) && c.value != null ? Number(c.value) : null,
      rank: c.rank || null,
      period: c.period || null,
      change: ok(c.change) ? c.change : null,
      changeKind: c.changeKind || null,
    });
  for (const r of at.rows)
    add(r.iso3, { name: r.label, value: r.value, rank: r.rank, period: r.note || null });
  const full = (x) => {
    const p = ok(x.value) ? valueParts(x.value, unit) : null;
    return {
      ...x,
      text: ok(x.value) ? say(x.value, unit) : null,
      short: ok(x.value) ? p?.text || formatFigure(x.value, unit) : null,
      share: world && ok(x.value) && x.period === world.period ? x.value / world.value : null,
      when: x.period ? periodText(x.period) : null,
    };
  };
  const of = new Map([...known].map(([k, v]) => [k, full(v)]));
  const list = at.rows.slice(0, shown).map((r, i) => {
    const own =
      (r.iso3 && of.get(r.iso3)) || full({ name: r.label, value: r.value, period: r.note });
    return { ...own, key: r.iso3 || r.label, rank: own.rank || i + 1, name: r.label };
  });
  const top = Math.max(...list.map((r) => Math.abs(r.value)), 1e-9);
  return {
    id: vis.id,
    title: vis.title,
    unit,
    per: valueParts(list[0].value, unit)?.per || unit,
    period: vis.period?.label || null,
    source: vis.source || null,
    method: vis.method || null,
    rows: list.map((r) => ({ ...r, width: (Math.abs(r.value) / top) * 100 })),
    total: of.size,
    hasShare: list.some((r) => r.share != null),
    of,
  };
}

/** What the map says about one country: its figure, or plainly that there is none. */
export function countryFacts(geo, iso3) {
  const x = geo.of.get(iso3);
  if (!x || x.value == null)
    return { iso3, name: x?.name || nameFor(iso3), none: 'No figure on record', facts: [] };
  const facts = [
    [
      geo.title
        .replace(/^(?:highest|lowest|largest|most)\s+/i, '')
        .replace(/^./, (c) => c.toUpperCase()),
      x.text,
    ],
  ];
  if (x.rank && geo.total > geo.rows.length) facts.push(['Rank', `#${x.rank} of ${geo.total}`]);
  if (x.share != null) facts.push(['Share of the world', `${(x.share * 100).toFixed(1)}%`]);
  if (x.change != null)
    facts.push([
      'Change on the year',
      `${x.change > 0 ? '+' : ''}${x.change.toFixed(1)}${x.changeKind === 'pp' ? ' pp' : '%'}`,
    ]);
  if (x.when) facts.push(['As of', x.when]);
  return { iso3, name: x.name, none: null, zero: x.value === 0, facts };
}

/* A country the ranking does not hold still has a name on the map. */
let spelled = null;
const nameFor = (iso3) => {
  spelled ||= Object.entries(WORLD_NAMES).reduce((m, [name, code]) => {
    if (!m.has(code) || name.length > m.get(code).length) m.set(code, name);
    return m;
  }, new Map());
  return (spelled.get(iso3) || iso3).replace(
    /(^|[\s-])(?!(?:and|of|the)\b)([a-z])/g,
    (_, gap, c) => gap + c.toUpperCase(),
  );
};

const seg = (d) => `M${d.x} ${d.y}h0`;
let byCountry = null;
/** Each country's dots as one path, and the dots themselves for the pointer. */
export function countryDots() {
  if (byCountry) return byCountry;
  const m = new Map();
  for (const d of worldDots().dots) m.set(d.iso3, (m.get(d.iso3) || '') + seg(d));
  byCountry = m;
  return m;
}
/** The country whose dot is nearest to a place on the grid, or null over open water. */
export function countryAt(x, y, reach = 1.6) {
  let best = null;
  let near = reach;
  for (const d of worldDots().dots) {
    const far = Math.hypot(d.x - x, d.y - y);
    if (far < near) {
      near = far;
      best = d.iso3;
    }
  }
  return best;
}
