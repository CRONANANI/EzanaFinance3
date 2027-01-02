/**
 * References inside a written answer, as a reader should see them (Jan 2 2027).
 *
 * The writer cites a record as [S3] and a calculated figure as [M:some_id]. The second is Sonar's own name for a
 * figure and means nothing to a reader, but it used to reach the page, the assistant and saved answers as it was.
 * Here each one becomes the source its figure was worked out from, when the sentence states that figure, and is
 * taken out when it does not or is not known. Real citations and every word of the sentence are left alone.
 *
 * A stored answer goes through the same function when it is opened, so old answers read the same as new ones. Pure.
 * Tested in scripts/check-sonar-refinement.mjs.
 */

/* [M:id], and lists such as [S5, M:id] or [M:a; M:b]. Any bracket with at least one figure reference. */
const MIXED = /\s*\[(?=[^\]]*\bM:)([^\]\n]{1,400})\]/g;
/* A reference the writer left without its brackets, or cut off at the end of a text. */
const BARE = /\s*\(?\[?\bM:[a-z][a-z0-9_:.-]{2,}\]?\)?/gi;
const SOURCE = /^S\d+$/;

const num = (v) => (Number.isFinite(Number(v)) && v != null && v !== '' ? Number(v) : null);
/* The figures a sentence states, without signs: "fell 6.5%" and -6.5 are one figure. */
const figures = (s) =>
  [...String(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => ({
    value: Number(m[0].replace(/,/g, '')),
    places: (m[0].split('.')[1] || '').length,
  }));
function states(sentence, metric) {
  const v = num(metric?.value);
  if (v == null) return false;
  const forms = metric.unit === 'ratio' ? [v, v * 100] : [v];
  return figures(sentence).some((f) =>
    forms.some((x) => Math.abs(Math.abs(x) - f.value) <= 0.5 * 10 ** -f.places + 1e-9),
  );
}
const sentenceBefore = (text, at) => {
  const head = text.slice(0, at);
  const cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('\n'));
  return head.slice(cut + 1);
};

/**
 * @param {string} text
 * @param {{ metrics?: object[], evidence?: object[] }} known  the run's calculated figures and its cited records
 * @returns {string}
 */
export function resolveReferences(text, { metrics = [], evidence = [] } = {}) {
  const s = String(text ?? '');
  if (!/\bM:[a-z]/i.test(s)) return s;
  const figure = new Map();
  for (const m of metrics || []) {
    if (!m?.id) continue;
    figure.set(m.id, [...(figure.get(m.id) || []), m]);
  }
  const marker = new Map((evidence || []).filter((e) => e?.marker).map((e) => [e.id, e.marker]));
  const out = s.replace(MIXED, (whole, inside, at) => {
    const said = sentenceBefore(s, at);
    const near = new Set([...said.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]));
    const marks = [];
    for (const part of inside.split(/[,;]\s*/)) {
      const ref = part.trim();
      if (SOURCE.test(ref)) marks.push(ref);
      else if (/^M:/.test(ref))
        /* Two figures can have shared an id in an older answer. Only the one the sentence states is meant. */
        for (const m of (figure.get(ref.slice(2)) || []).filter((x) => states(said, x)))
          for (const id of m.inputs || []) {
            const k = marker.get(id);
            if (k && !near.has(k)) marks.push(k);
          }
    }
    return [...new Set(marks)].map((k) => `[${k}]`).join('');
  });
  return out
    .replace(BARE, '')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** A heading is read whole: it carries no marks at all. */
const bare = (t, known) =>
  typeof t === 'string'
    ? resolveReferences(t, known)
        .replace(/\s*\[S?\d+(?:,\s*S?\d+)*\]/g, '')
        .trim()
    : t;
const WRITTEN = ['explanation', 'implication', 'caveat', 'comparison', 'text', 'assessment'];
const each = (o, keys, f) => {
  let out = o;
  for (const k of keys)
    if (typeof o?.[k] === 'string') {
      const v = f(o[k]);
      if (v !== o[k]) out = out === o ? { ...o, [k]: v } : Object.assign(out, { [k]: v });
    }
  return out;
};

/**
 * A report with every written part resolved. What it does not recognise is returned as it was.
 * @param {object} report
 * @param {{ metrics?: object[], evidence?: object[] }} known
 */
export function resolveReport(report, known = {}) {
  if (!report || typeof report !== 'object') return report;
  const ctx = {
    metrics: known.metrics?.length ? known.metrics : report.metrics || [],
    evidence: known.evidence?.length ? known.evidence : report.evidence || [],
  };
  const text = (t) => resolveReferences(t, ctx);
  const line = (x) => (typeof x === 'string' ? text(x) : each(x, WRITTEN, text));
  const item = (x) =>
    x && typeof x === 'object' ? each(each(x, WRITTEN, text), ['title'], (t) => bare(t, ctx)) : x;
  const out = each({ ...report }, ['summary', 'conclusionLimits'], text);
  if (typeof out.headline === 'string') out.headline = bare(out.headline, ctx);
  if (out.executiveConclusion) out.executiveConclusion = line(out.executiveConclusion);
  for (const k of ['keyFindings', 'analysis', 'supportingFacts', 'risks', 'scenarios'])
    if (Array.isArray(out[k])) out[k] = out[k].map(item);
  for (const k of ['takeaways', 'limitations', 'related', 'dataGaps', 'followOnResearch'])
    if (Array.isArray(out[k])) out[k] = out[k].map(line);
  return out;
}
