/**
 * Pure shaping for the redesigned Global Empire Lighthouse page: reporting
 * years, coverage, momentum, dimension evidence and comparisons. Scores,
 * composites and ranks still come from the shared empire model; nothing here
 * scores anything. No React, no network: scripts/check-empire-lighthouse.mjs.
 */
import {
  buildEmpireModel,
  empireComposite,
  modelInScope,
  normScore,
} from '../oecd-macro/oecd-empire-model';
import { compositeTableRows, UNRANKED_LABEL } from './empire-rankings-model';

export const REASON_LABEL = {
  ...UNRANKED_LABEL,
  not_loaded: 'Indicators not loaded yet',
  coverage: 'Too few dimensions reported',
};

/* ── reporting year ────────────────────────────────────────────────────── */

/** Years the reader can choose: every set dimension live and at least half as
 *  many ranked countries as the snapshot year. Newest first. */
export function selectableYears(empire, history) {
  if (!history) return empire?.year ? [empire.year] : [];
  const need = empire.methodology?.minDimensions ?? 8;
  const eligible = history.years.map(
    (_, y) =>
      Object.values(history.scores).filter((s) => s[y].filter((v) => v != null).length >= need)
        .length,
  );
  const live = history.years.map((_, y) =>
    history.dims.every((__, d) => Object.values(history.scores).some((s) => s[y][d] != null)),
  );
  const base = eligible.at(-1) || 0;
  return history.years
    .filter((yr, y) => yr === empire.year || (live[y] && eligible[y] >= base / 2))
    .reverse();
}

/** The shared model for one reporting year of the same snapshot. */
export function modelForYear(empire, history, year) {
  if (!empire) return null;
  if (!history || year === empire.year) return buildEmpireModel(empire);
  const y = history.years.indexOf(year);
  if (y < 0) return buildEmpireModel(empire);
  const scores = [];
  for (const [iso3, byYear] of Object.entries(history.scores))
    byYear[y].forEach((score, d) => {
      if (score != null) scores.push({ iso3, dimensionId: history.dims[d], score });
    });
  return buildEmpireModel({ ...empire, year, scores });
}

/* ── coverage ──────────────────────────────────────────────────────────── */

/** Countries with at least one loaded observation behind the scores. */
export function observedSet(empire) {
  return new Set((empire?.metricValues || []).map((m) => m.iso3));
}

/** Composite rows with the true reason a country is unranked: an entity with
 *  no observation at all has not been loaded, which is not "no data exists". */
export function explorerRows(model, scope, observed) {
  return compositeTableRows(model, scope).map((r) => {
    const meta = model.metaByCode.get(r.iso);
    return {
      ...r,
      iso2: meta?.iso2 ?? null,
      region: meta?.region ?? null,
      unranked: r.unranked === 'no_data' && !observed.has(r.iso) ? 'not_loaded' : r.unranked,
    };
  });
}

/** Four different counts that must never be shown as one another. */
export function coverageCounts(model, observed) {
  const registered = model.countries.length;
  const ranked = empireComposite(model, model.liveDims, 'all').length;
  return {
    registered,
    observed: model.countries.filter((c) => observed.has(c.iso)).length,
    scored: model.scoredCountries.length,
    ranked,
    rankedPct: registered ? (ranked / registered) * 100 : null,
    observedPct: registered
      ? (model.countries.filter((c) => observed.has(c.iso)).length / registered) * 100
      : null,
  };
}

export function coverageByRegion(model, observed) {
  const ranked = new Set(empireComposite(model, model.liveDims, 'all').map((c) => c.iso));
  const by = new Map();
  for (const c of model.countries) {
    const region = model.metaByCode.get(c.iso)?.region || 'Unassigned';
    const r = by.get(region) || { region, registered: 0, observed: 0, ranked: 0 };
    r.registered += 1;
    if (observed.has(c.iso)) r.observed += 1;
    if (ranked.has(c.iso)) r.ranked += 1;
    by.set(region, r);
  }
  return [...by.values()].sort((a, b) => b.registered - a.registered);
}

/* ── history ───────────────────────────────────────────────────────────── */

/** composites[iso] = one composite (0-100) or null per history year. */
export function yearlyComposites(history, minDimensions = 8) {
  const out = {};
  for (const [iso, byYear] of Object.entries(history?.scores || {}))
    out[iso] = byYear.map((s) => {
      const have = s.filter((v) => v != null);
      return have.length >= minDimensions ? have.reduce((a, b) => a + b, 0) / have.length : null;
    });
  return out;
}

/**
 * Change between two years over a CONSTANT panel: only countries in scope that
 * qualify in both years are ranked, so nobody moves because someone else
 * entered or left. Returns { panel, rows: [{ iso, name, from, to, change,
 * rankFrom, rankTo, moved }] } sorted by score change, or null.
 */
export function momentum(model, history, composites, fromYear, toYear, scope = 'all') {
  const a = history?.years.indexOf(fromYear) ?? -1;
  const b = history?.years.indexOf(toYear) ?? -1;
  if (a < 0 || b < 0 || a === b) return null;
  const rows = Object.entries(composites)
    .filter(([iso, c]) => c[a] != null && c[b] != null && modelInScope(model, scope, iso))
    .map(([iso, c]) => ({
      iso,
      name: model.nameByCode.get(iso) || iso,
      from: c[a],
      to: c[b],
      change: c[b] - c[a],
    }));
  const rankBy = (k) =>
    new Map(
      [...rows]
        .sort((x, y) => y[k] - x[k] || x.name.localeCompare(y.name))
        .map((r, i) => [r.iso, i + 1]),
    );
  const rf = rankBy('from');
  const rt = rankBy('to');
  return {
    panel: rows.length,
    rows: rows
      .map((r) => ({
        ...r,
        rankFrom: rf.get(r.iso),
        rankTo: rt.get(r.iso),
        moved: rf.get(r.iso) - rt.get(r.iso),
      }))
      .sort((x, y) => y.change - x.change),
  };
}

/* ── dimensions ────────────────────────────────────────────────────────── */

/** Which indicators actually fed a dimension in the snapshot year. */
export function dimensionEvidence(empire, dimId) {
  const dim = (empire?.dimensions || []).find((d) => d.id === dimId);
  if (!dim) return [];
  const total = (dim.metricSpecs || []).reduce((s, m) => s + (m.weight || 0), 0);
  return (dim.metricSpecs || []).map((m) => {
    const vals = (empire.metricValues || []).filter((v) => v.metricId === m.metricId);
    const inYear = vals.filter((v) => v.year === empire.year).length;
    return {
      id: m.metricId,
      label: empire.metrics?.[m.metricId]?.label ?? m.metricId,
      unit: empire.metrics?.[m.metricId]?.unit ?? '',
      weight: m.weight,
      share: total ? (m.weight || 0) / total : null,
      invert: m.invert,
      series: empire.seriesIds?.[m.metricId] ?? null,
      inYear,
      latestYear: vals.reduce((x, v) => Math.max(x, v.year), 0) || null,
    };
  });
}

/** Raw observation lookup: iso|metric -> { value, year }. */
export function rawLookup(empire) {
  return new Map((empire?.metricValues || []).map((v) => [`${v.iso3}|${v.metricId}`, v]));
}

/* ── comparison ────────────────────────────────────────────────────────── */

/** Split pair rows into comparable (both scored) and not, with each side's
 *  largest lead. A missing score is never plotted or counted as zero. */
export function comparison(rows) {
  const both = rows.filter((r) => r.a != null && r.b != null);
  const lead = (sign) =>
    [...both]
      .filter((r) => (r.a - r.b) * sign > 0)
      .sort((x, y) => (y.a - y.b) * sign - (x.a - x.b) * sign)[0] || null;
  return {
    both,
    missing: rows.filter((r) => r.a == null || r.b == null),
    leadA: lead(1),
    leadB: lead(-1),
  };
}

/* ── raw-indicator scatters ────────────────────────────────────────────── */

/** Countries with every metric observed no earlier than `minYear`. */
export function scatterRows(empire, raw, xId, yId, { minYear = 0 } = {}) {
  const names = new Map((empire?.countries || []).map((c) => [c.code, c.name]));
  const isos = new Set(
    (empire?.metricValues || []).filter((v) => v.metricId === xId).map((v) => v.iso3),
  );
  return [...isos]
    .map((iso) => ({ iso, x: raw.get(`${iso}|${xId}`), y: raw.get(`${iso}|${yId}`) }))
    .filter((r) => r.x && r.y && r.x.year >= minYear && r.y.year >= minYear)
    .map((r) => ({
      iso: r.iso,
      name: names.get(r.iso) || r.iso,
      x: r.x.value,
      y: r.y.value,
      xYear: r.x.year,
      yYear: r.y.year,
    }));
}

/* ── strength matrix ───────────────────────────────────────────────────── */

export function matrixRows(model, rows) {
  return rows.map((r) => ({
    ...r,
    cells: model.liveDims.map((d) => {
      const n = normScore(d, model.scoreMap.get(r.iso)?.get(d.id));
      return n == null ? null : n * 100;
    }),
  }));
}
