/**
 * Reported figures as they were first published and as they were changed (Phase VII, Dec 29 2026).
 *
 * The SEC's company file lists every value a company has filed for a tag and period, with the filing and the day it
 * was filed. The figures Ezana shows are the newest of them. This keeps the others, so a study can use what a
 * reader could know on a day and not what was corrected later. Pure.
 */
import { METRICS } from './concept-map.js';

export const FACT_VERSIONS = 1;
const FORMS = /^(?:10-K|10-Q|20-F|40-F)(?:\/A|T)?$/;
const DAY = 864e5;
const span = (f) => {
  if (!f.start) return 'instant';
  const d = Math.round((Date.parse(f.end) - Date.parse(f.start)) / DAY);
  return d >= 350 && d <= 380 ? 'annual' : d >= 80 && d <= 100 ? 'quarter' : null;
};

/**
 * @param {object} facts  SEC companyfacts JSON
 * @param {{ metrics?: string[], since?: string }} [q]
 * @returns {Array} one row for each value that differs from the one before it, oldest first
 */
export function versionsOf(facts, { metrics = null, since = '2015-01-01' } = {}) {
  const out = [];
  for (const m of METRICS) {
    if (metrics && !metrics.includes(m.key)) continue;
    const taken = new Set();
    /* The first tag a company used for a period is the measure for it, as in the frames that are shown. */
    for (const qualified of m.concepts) {
      const [taxonomy, concept] = qualified.split(':');
      const rows = facts?.facts?.[taxonomy]?.[concept]?.units?.[m.unit] || [];
      const by = new Map();
      for (const f of rows) {
        const kind = span(f);
        if (!kind || (m.instant ? kind !== 'instant' : kind === 'instant')) continue;
        if (
          !FORMS.test(f.form || '') ||
          !f.filed ||
          !f.end ||
          f.end < since ||
          !Number.isFinite(Number(f.val))
        )
          continue;
        const k = `${f.start || ''}|${f.end}`;
        if (taken.has(k)) continue;
        by.set(k, [...(by.get(k) || []), { ...f, kind }]);
      }
      for (const [k, list] of by) {
        taken.add(k);
        const sorted = list.sort(
          (a, b) => a.filed.localeCompare(b.filed) || String(a.accn).localeCompare(String(b.accn)),
        );
        let version = 0;
        let last = null;
        for (const f of sorted) {
          const value = Number(f.val);
          /* The same figure repeated in a later report is not a new version of it. */
          if (last !== null && value === last) continue;
          version += 1;
          out.push({
            concept: m.key,
            taxonomy_concept: qualified,
            period_type: f.kind,
            period_start: f.start || '1900-01-01',
            period_end: f.end,
            unit: m.unit,
            version,
            value,
            form: f.form,
            accession_no: f.accn,
            filed_at: f.filed,
            change: version === 1 ? 'original' : /\/A$/.test(f.form) ? 'amended' : 'restated',
          });
          last = value;
        }
      }
    }
  }
  return out;
}

/** The value a reader could know on a day, for each period. Later corrections are not seen. */
export function asKnownOn(rows, date) {
  const best = new Map();
  for (const r of rows) {
    if (r.filed_at > date) continue;
    const k = [r.concept, r.period_type, r.period_start, r.period_end].join('|');
    const had = best.get(k);
    if (!had || r.version > had.version) best.set(k, r);
  }
  return [...best.values()];
}
