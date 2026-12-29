/**
 * What happened when, from the records a run has already read (Phase V, Dec 28 2026).
 *
 * One entry can carry several dates and they are kept apart, because they answer different
 * questions: when a thing occurred, when it was published, when it was filed, when it takes
 * effect and which period a figure describes. Entries near each other in time are only that.
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
export const TIMELINE_VERSION = 'timeline-v1';
export const DATE_MEANING = {
  occurred: 'happened',
  effective: 'takes effect',
  filed: 'filed',
  published: 'reported',
  period: 'period ended',
};
const list = (x) => (Array.isArray(x) ? x : []);
const day = (x) => (/^\d{4}-\d{2}-\d{2}/.test(String(x || '')) ? String(x).slice(0, 10) : null);

/** The date an entry is placed at: when it happened, before when it was written about. */
export const placedAt = (e) =>
  ['occurred', 'effective', 'filed', 'published', 'period']
    .map((k) => (e[k] ? { date: e[k], kind: k } : null))
    .find(Boolean) || null;

const entry = (x) => ({
  type: 'event',
  label: null,
  detail: null,
  occurred: null,
  published: null,
  filed: null,
  effective: null,
  period: null,
  url: null,
  sources: [],
  ...x,
});

/** @returns {Array} entries, newest first */
export function timelineOf(panels = {}, { max = 12 } = {}) {
  const out = [];
  for (const e of list(panels.corporateEvents?.events)) {
    const f = list(e.facts);
    out.push(
      entry({
        type: e.type || 'filing',
        label: e.label,
        detail: f[0]?.text || null,
        occurred: day(e.eventDate) || day(e.filedAt),
        filed: day(e.filedAt),
        effective: day(f.find((x) => x.effective)?.effective),
        url: e.url || null,
        sources: ['corporate_events'],
      }),
    );
  }
  for (const c of list(panels.catalysts?.catalysts)) {
    const news = c.kind === 'news';
    /* A filing already listed from the filing list is not listed twice. */
    if (
      c.kind === 'filing' &&
      out.some((e) => e.filed === day(c.date) || e.occurred === day(c.date))
    )
      continue;
    out.push(
      entry({
        type: c.kind,
        label: c.title,
        detail: c.marketReaction ? `Share price ${c.marketReaction}` : null,
        occurred: news ? null : day(c.date),
        published: news ? day(c.date) : null,
        sources: [c.kind === 'filing' ? 'corporate_events' : 'price_performance'],
      }),
    );
  }
  for (const r of list(panels.leadership?.records)) {
    if (r.evidenceType !== 'form_8k' || !r.person || r.status === 'superseded') continue;
    if (out.some((e) => e.filed === day(r.announced) && e.type === 'leadership')) {
      const e = out.find((x) => x.filed === day(r.announced) && x.type === 'leadership');
      e.effective = e.effective || day(r.effective);
      e.sources = [...new Set([...e.sources, 'leadership_records'])];
      continue;
    }
    out.push(
      entry({
        type: 'leadership',
        label: `${r.person}, ${r.interim ? 'interim ' : ''}${String(r.roleLabel || 'officer').toLowerCase()}`,
        filed: day(r.announced),
        effective: day(r.effective),
        url: r.url || null,
        sources: ['leadership_records'],
      }),
    );
  }
  const q = list(panels.financials?.quarters)[0];
  if (q?.periodEnd)
    out.push(
      entry({
        type: 'reporting_period',
        label: 'Latest reported quarter',
        period: day(q.periodEnd),
        sources: ['company_financials'],
      }),
    );
  const pos = panels.positioning;
  if (pos?.period)
    out.push(
      entry({
        type: 'reporting_period',
        label: 'Institutional holdings',
        detail: 'Filed up to 45 days after the quarter ended',
        period: day(pos.period),
        sources: ['holder_positioning'],
      }),
    );
  return out
    .map((e) => ({ ...e, at: placedAt(e) }))
    .filter((e) => e.at && e.label)
    .sort((a, b) => b.at.date.localeCompare(a.at.date))
    .slice(0, max);
}

/** Whether a timeline helps: a question about events, with three dated events to show. */
export function wantsTimeline({ question = '', objectives = [], entries = [] }) {
  const events = entries.filter((e) => e.type !== 'reporting_period');
  if (events.length < 3) return false;
  return (
    ['price_move', 'leadership'].includes(objectives[0]) ||
    /\b(?:timeline|chronolog\w*|sequence|when did|what (?:has )?happened|events?|announce\w*|recently|lately)\b/i.test(
      question,
    )
  );
}
