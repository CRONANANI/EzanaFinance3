/**
 * Runs planning-cases.js through the question reader and both planners. No model, no database.
 */
import { levelOf } from '../../capabilities/levels.js';
import { portfolioIntent } from '../../portfolio/intent.js';
import { understandDeterministic } from '../../understand/index.js';
import { planResearch } from '../planner.js';
import { buildResearchSpec } from '../research-spec.js';

const NOW = new Date('2026-12-27T12:00:00Z');

/** @returns {{ question, ok, got, want, extra }} */
export function checkPlanning(c) {
  const level = levelOf(c.question);
  if (c.analysis) {
    const got = portfolioIntent(c.question)?.primary || null;
    return {
      question: c.question,
      ok: got === c.analysis && level === c.level,
      got: `${got}, ${level}`,
      want: `${c.analysis}, ${c.level}`,
      extra: [],
    };
  }
  const resolution = {
    company: c.company,
    companies: [c.company],
    subject: { kind: 'company', id: c.company.ticker, label: c.company.name },
    universe: { tickers: [c.company.ticker], names: { [c.company.ticker]: c.company.name } },
  };
  const spec = buildResearchSpec(understandDeterministic(c.question), {
    query: c.question,
    resolution,
    depth: 'standard',
    now: NOW,
  });
  const plan = planResearch(spec, resolution, { depth: 'standard' });
  const ran = plan.tasks.map((t) => t.source);
  const memo = spec.format === 'investment_memo';
  const method = plan.brief.label ? plan.brief.intent : null;
  const extra = memo ? [] : c.never.filter((s) => ran.includes(s));
  return {
    question: c.question,
    ok:
      /* `null` was written when no method covered a plain question about the accounts. */
      (method === c.method || (c.method === null && method === 'fundamentals')) &&
      level === c.level &&
      !extra.length &&
      (!method || !plan.brief.missing.length),
    got: `${method}, ${level}`,
    want: `${c.method}, ${c.level}`,
    extra,
    missing: plan.brief.missing,
  };
}
