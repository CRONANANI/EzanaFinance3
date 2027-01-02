/**
 * The order every full Sonar answer is read in (Jan 1 2027).
 *
 *   answer          the conclusion, in words
 *   metrics         the few figures it rests on
 *   primary         the one chart or table that shows it
 *   supporting      the other charts and tables
 *   interpretation  what the figures mean and what speaks against them
 *   evidence        method, limits, gaps and sources
 *   followup        what to ask next
 *
 * The composer chooses the cards and this says where each goes, so a question about a country and one about a
 * share price are read the same way. A part with nothing in it is left out, with its heading and its link: the
 * list beside the answer is built from the parts on the page and from nothing else. Pure and client-safe.
 */
export const REGIONS = [
  { id: 'answer', label: 'Desk summary' },
  { id: 'metrics', label: 'Key figures' },
  { id: 'primary', label: 'Primary analysis' },
  { id: 'supporting', label: 'Supporting analysis' },
  { id: 'interpretation', label: 'Interpretation and risks' },
  { id: 'evidence', label: 'Evidence and methodology' },
  { id: 'followup', label: 'Follow-up' },
];
const RANK = Object.fromEntries(REGIONS.map((r, i) => [r.id, i]));
export const regionId = (id) => `sa-part-${id}`;

/* Cards that are not analysis. Every other card is. */
const BY_TYPE = {
  desk_summary: 'answer',
  lead: 'answer',
  kpi_strip: 'metrics',
  findings: 'interpretation',
  valuation_gap: 'interpretation',
  research_team: 'evidence',
  unavailable: 'evidence',
  methodology: 'evidence',
  sources: 'evidence',
  gaps: 'evidence',
};
const BY_SECTION = {
  answer: 'answer',
  metrics: 'metrics',
  findings: 'interpretation',
  risks: 'interpretation',
  team: 'evidence',
  methodology: 'evidence',
  sources: 'evidence',
};
/* At a glance beside an answer: analysis, but never the chart that leads. */
const NEVER_LEADS = new Set(['ranking_snapshot', 'valuation_snapshot', 'snapshot', 'vsnapshot']);

/**
 * The part each card belongs to. Cards come in reading order; the first analysis card leads.
 * @param {{ id, type?: string, section?: string, supporting?: boolean }[]} cards
 * @returns {Map<string, string>} card id to part id
 */
export function regionsOf(cards) {
  const out = new Map();
  let led = false;
  for (const c of cards || []) {
    /* A note about the research itself stands with the evidence when something else owns the answer. */
    const note = c.type === 'lead' && c.group >= 8 ? 'evidence' : null;
    const fixed = note || (c.type ? BY_TYPE[c.type] : BY_SECTION[c.section]);
    if (fixed) out.set(c.id, fixed);
    else if (!led && !c.supporting && !NEVER_LEADS.has(c.type || c.id)) {
      led = true;
      out.set(c.id, 'primary');
    } else out.set(c.id, 'supporting');
  }
  return out;
}
export const regionRank = (id) => RANK[id] ?? RANK.supporting;

/** Cards in the order of the parts. Inside a part they keep the order they came in. */
export function inReadingOrder(cards) {
  const of = regionsOf(cards);
  return (cards || [])
    .map((c, i) => ({ c, i, r: regionRank(of.get(c.id)) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c);
}

/* Parts packed on one grid. The chart, what supports it and what it means are read together. */
const TOGETHER = new Set(['primary', 'supporting', 'interpretation']);
/**
 * Cards cut into the grids they are packed on, in reading order.
 * @param {{ id }[]} cards
 * @param {Map<string, string>} regions  regionsOf()
 */
export function bandsOf(cards, regions = regionsOf(cards)) {
  const out = [];
  let of = null;
  for (const c of cards) {
    const r = regions.get(c.id);
    const band = TOGETHER.has(r) ? 'analysis' : r;
    if (band !== of) out.push([]);
    of = band;
    out.at(-1).push(c);
  }
  return out;
}

/**
 * The parts of a page that have something in them.
 * @param {{ cells: { id, region }[], metrics?: boolean, followup?: boolean }} page
 * @returns {{ id, label, anchor, cells }[]}
 */
export function pageRegions({ cells = [], metrics = false, followup = false }) {
  return REGIONS.map((r) => ({
    ...r,
    anchor: regionId(r.id),
    cells: cells.filter((c) => c.region === r.id),
  })).filter(
    (r) => r.cells.length || (r.id === 'metrics' && metrics) || (r.id === 'followup' && followup),
  );
}
