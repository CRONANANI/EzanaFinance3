/**
 * What is still missing after the first round of research, and one bounded way to look for it
 * (Phase V, Dec 28 2026).
 *
 * After the planned sources have answered, the evidence is compared with what the question needs:
 * the objectives, the relationships that bear on them (relationships.js) and the explanations it
 * calls for (hypotheses.js). Each gap is named by kind. A gap may be closed by one more source,
 * and only by a source that addresses it, that the reader's plan includes and that has not
 * already been read. Everything already retrieved is kept.
 *
 *   standard   one more round, two sources, six seconds
 *   deep       two more rounds, three sources each, twelve seconds each
 *   quick      none
 *
 *   SONAR_RESEARCH_ROUNDS   fewer rounds than the depth allows; 0 turns the step off
 *   SONAR_ROUND_SOURCES     fewer sources a round
 *   SONAR_ROUND_MS          less time a round
 *
 * The settings can only lower a limit. The writer's time is never spent on this.
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
export const GAPS_VERSION = 'evidence-gaps-v1';

export const GAP_KINDS = {
  missing_denominator: 'Nothing to measure a figure against',
  missing_history: 'No earlier period to compare with',
  missing_benchmark: 'No market comparison',
  missing_peer_comparison: 'No comparison with peers',
  inconsistent_periods: 'Periods that cannot be compared',
  unexplained_divergence: 'Two figures disagree and nothing read explains it',
  contradictory_evidence: 'Findings that point in different directions',
  premise_not_established: 'Something the question assumes is not in the evidence',
  entity_coverage: 'A company in the question has no evidence',
  missing_event_context: 'No company events for the period',
  missing_materiality: 'A figure without its size beside the whole',
};
const BUDGET = {
  quick: { rounds: 0, sources: 0, ms: 0 },
  standard: { rounds: 1, sources: 2, ms: 6_000 },
  deep: { rounds: 2, sources: 3, ms: 12_000 },
};
const lower = (raw, max) => {
  const n = Number(raw);
  return raw != null && raw !== '' && Number.isFinite(n) && n >= 0
    ? Math.min(max, Math.floor(n))
    : max;
};
export function roundBudget(depth, env = process.env) {
  const b = BUDGET[depth] || BUDGET.standard;
  return {
    rounds: lower(env.SONAR_RESEARCH_ROUNDS, b.rounds),
    sources: lower(env.SONAR_ROUND_SOURCES, b.sources),
    ms: lower(env.SONAR_ROUND_MS, b.ms),
  };
}

/* The kind of gap an uncalculated relationship leaves. */
const LEAVES = {
  obligations_vs_revenue: 'missing_denominator',
  agency_concentration: 'missing_materiality',
  segment_vs_total: 'missing_materiality',
  export_rules_vs_region: 'missing_materiality',
  holder_concentration: 'missing_materiality',
  multiple_vs_peer_profitability: 'missing_peer_comparison',
  growth_vs_price: 'missing_history',
  ownership_matched: 'missing_history',
  free_cash_yield: 'missing_denominator',
  government_revenue_reported: 'missing_denominator',
  debt_vs_operating_cash: 'missing_denominator',
};
const list = (x) => (Array.isArray(x) ? x : []);

/**
 * @param {{ objectives, capabilities, relations, hypotheses, panels, companies, premises, pending }} q
 *   companies   tickers the question names
 *   pending     sources whose result is on its way (the price panels)
 * @returns {Array<{ kind, label, detail, about, sources: string[], weight }>} the most useful first
 */
export function findGaps({
  objectives = [],
  capabilities = [],
  relations = [],
  hypotheses = [],
  panels = {},
  companies = [],
  premises = [],
  pending = [],
} = {}) {
  const out = [];
  const add = (kind, about, detail, sources = [], weight = 1) =>
    out.push({ kind, label: GAP_KINDS[kind], about, detail, sources, weight });
  const needed = new Set(hypotheses.flatMap((h) => h.required || []));
  relations.forEach((r, i) => {
    /* A relationship an explanation rests on comes before one that adds colour. */
    const w = (needed.has(r.id) ? 3 : 2) - i * 0.05;
    if (r.status === 'incompatible') add('inconsistent_periods', r.title, r.why, [], w - 1);
    else if (r.status === 'missing')
      add(LEAVES[r.id] || 'missing_history', r.title, `Not read: ${r.why}.`, list(r.needs), w);
  });
  const diverging = relations.find((r) => r.id === 'growth_vs_price' && r.reading === 'diverging');
  if (diverging && !hypotheses.some((h) => h.supporting.length))
    add(
      'unexplained_divergence',
      diverging.title,
      diverging.says,
      ['capex_monetization', 'estimates', 'corporate_events'],
      4,
    );
  for (const h of hypotheses)
    if (h.supporting.length && h.against.length)
      add(
        'contradictory_evidence',
        h.hypothesis,
        `For it: ${h.supporting[0].text} Against it: ${h.against[0].text}`,
        [],
        1,
      );
  if (objectives.includes('price_move')) {
    if (!list(panels.corporateEvents?.events).length && !panels.catalysts)
      add(
        'missing_event_context',
        'Company events',
        'No dated filings were read.',
        ['corporate_events'],
        3,
      );
    if (panels.catalysts?.status === 'ok' && !panels.catalysts.benchmark)
      add(
        'missing_benchmark',
        'Market comparison',
        'The market’s move over the same days was not read.',
      );
  }
  if (capabilities.includes('leadership') && !panels.leadership)
    add(
      'missing_event_context',
      'Leadership',
      'No dated record of who holds the post.',
      ['leadership_records'],
      3,
    );
  if (
    objectives.includes('valuation') &&
    !panels.peers &&
    !relations.some((r) => r.id === 'multiple_vs_peer_profitability')
  )
    add('missing_peer_comparison', 'Peers', 'Peers were not read.', ['peer_financials'], 2);
  if (companies.length > 1) {
    const rows = [
      ...list(panels.peers?.rows),
      ...list(panels.performance?.rows),
      ...list(panels.revenueGeo),
      ...list(panels.contractorExposure?.rows),
      panels.financials,
    ].filter(Boolean);
    const seen = new Set(rows.map((r) => r.ticker));
    const none = companies.filter((t) => !seen.has(t));
    if (none.length)
      add(
        'entity_coverage',
        none.join(', '),
        `No figures were read for ${none.join(', ')}.`,
        ['price_performance', 'peer_financials'],
        3,
      );
  }
  for (const p of premises) add('premise_not_established', 'The question', p, [], 3);
  const coming = new Set(pending);
  return out
    .map((g) => ({ ...g, sources: g.sources.filter((s) => !coming.has(s)) }))
    .sort((a, b) => b.weight - a.weight);
}

/**
 * The sources of one more round. A source runs for the first gap that asks for it, and says so.
 * @param {Array} gaps
 * @param {{ planned: Set<string>, usable: (source: string) => string|null, max: number }} opts
 *   usable   why a source may not run (engine.js: plan, reader's choice, subject), or null
 * @returns {{ run: Array<{ source, gap }>, blocked: Array<{ source, gap, reason }> }}
 */
export function nextSources(gaps, { planned, usable, max }) {
  const run = [];
  const blocked = [];
  const seen = new Set(planned);
  for (const g of gaps)
    for (const source of g.sources) {
      if (seen.has(source)) continue;
      const reason = usable(source);
      if (reason) {
        if (!blocked.some((b) => b.source === source))
          blocked.push({ source, gap: g.kind, reason });
        continue;
      }
      if (run.length >= max) return { run, blocked };
      seen.add(source);
      run.push({ source, gap: g.kind, about: g.about });
      /* One source for one gap; the next round asks again if it was not enough. */
      if (g.kind !== 'unexplained_divergence') break;
    }
  return { run, blocked };
}
