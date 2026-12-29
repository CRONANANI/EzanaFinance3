/**
 * Reported figures as they were first published and as they were changed (Phase VII, Dec 29 2026).
 *
 * The SEC's company file lists every value a company has filed for a tag and period, with the filing and the day it
 * was filed. The figures Ezana shows are the newest of them. This keeps the others, so a study can use what a
 * reader could know on a day and not what was corrected later. Pure.
 */
import { METRICS } from './concept-map.js';

/* 2 (Dec 29 2026): a later value is called restated only by a person. See change(). */
export const FACT_VERSIONS = 2;
const FORMS = /^(?:10-K|10-Q|20-F|40-F)(?:\/A|T)?$/;
const DAY = 864e5;
const fresh = (f) => (Date.parse(f.filed) - Date.parse(f.end)) / DAY <= 130;
const span = (f) => {
  if (!f.start) return 'instant';
  const d = Math.round((Date.parse(f.end) - Date.parse(f.start)) / DAY);
  return d >= 350 && d <= 380 ? 'annual' : d >= 80 && d <= 100 ? 'quarter' : null;
};

/* 1,235,000 in a later report is 1,234,567 rounded, and not another figure. */
function onlyRounded(value, last) {
  const zeros = /0*$/.exec(String(Math.abs(Math.trunc(value))))[0].length;
  const unit = 10 ** zeros;
  return zeros >= 3 && Math.round(last / unit) * unit === value;
}
const SPLITS = [1.5, 2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30, 40, 50, 100];
const whole = (x) => SPLITS.some((n) => Math.abs(x / n - 1) < 0.005);
/**
 * What a later value is, as far as the filing shows it. A changed comparison has many reasons (a business that was
 * sold, a new accounting rule, a correction), and the file names none. It is `revised`, and never `restated`: that
 * word is left for a person who has read why.
 */
function change({ form, unit, value, last }) {
  if (/\/A$/.test(form)) return 'amended';
  if (
    /shares?/i.test(unit) &&
    last > 0 &&
    value > 0 &&
    (whole(value / last) || whole(last / value))
  )
    return 'split';
  return 'revised';
}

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
          if (last !== null && (value === last || onlyRounded(value, last))) continue;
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
            change:
              version === 1 ? 'original' : change({ form: f.form, unit: m.unit, value, last }),
            /* The file gives the fiscal year of the report, which is the period's own only in its first one. */
            fiscal_year: version === 1 && fresh(f) ? Number(f.fy) || null : null,
            fiscal_period: version === 1 && fresh(f) ? f.fp || null : null,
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
