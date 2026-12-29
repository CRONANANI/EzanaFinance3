/**
 * Scores routing questions against their expectations. No model, no network, no database: the
 * company is resolved by the offline part of the resolver (names, tickers, the ticker list), so
 * the alias table of production is not exercised here.
 */
import { understandDeterministic } from '../../../understand/index.js';
import { getTickerMeta } from '../../../../tickerSearchData.js';
import { portfolioIntent } from '../../../portfolio/intent.js';
import { companiesNamed } from '../../../semantic/companies-named.js';
import { inConversation } from '../../../semantic/conversation.js';
import { groupIn } from '../../../universe/ask.js';
import { readResearchIntent } from '../../../semantic/research-intent.js';
import { planResearch } from '../../planner.js';
import { buildResearchSpec } from '../../research-spec.js';

const NOW = new Date('2026-12-27T12:00:00Z');
export function routeQuestion(k) {
  const t0 = performance.now();
  const page = k.page || {};
  const turn = inConversation(k.q, {
    companies: companiesNamed(k.q),
    previous: k.after || null,
    page: page.ticker ? { ticker: page.ticker, name: getTickerMeta(page.ticker)?.name } : null,
    portfolioPage: Boolean(page.portfolio),
  });
  const pf = portfolioIntent(turn.question, page.portfolio ? { portfolio: page.portfolio } : null);
  const company = pf ? null : turn.company;
  const u = understandDeterministic(turn.question);
  const industry = u.entities.find((e) => e.kind === 'industry') || null;
  /* As in production: a group of companies is a subject too (engine.js). */
  const group = company ? null : groupIn(turn.question);
  const reading = pf
    ? pf.reading
    : readResearchIntent(turn.question, {
        company,
        companies: turn.companies,
        sector: industry?.id || group?.kind || null,
        previous: turn.carry,
      });
  let plan = null;
  if (!pf && (company || industry)) {
    const tickers = company ? [company.ticker] : ['NVDA', 'AMD'];
    const resolution = {
      company,
      companies: turn.companies,
      subject: company
        ? { kind: 'company', id: company.ticker, label: company.name }
        : { kind: 'industry', id: industry.id, label: industry.label },
      industry: industry ? { id: industry.id, label: industry.label } : null,
      universe: { tickers, names: {} },
      peers: [],
    };
    const spec = buildResearchSpec(u, {
      query: turn.question,
      resolution,
      depth: 'standard',
      now: NOW,
    });
    plan = planResearch(spec, resolution, { depth: 'standard', reading });
  }
  const ms = performance.now() - t0;
  return {
    question: turn.question,
    entity: pf ? 'portfolio' : company?.ticker || (industry || group ? 'sector' : null),
    reading,
    analysis: pf?.primary || null,
    analyses: pf?.scenarios || [],
    sources: plan?.tasks.map((t) => t.source) || [],
    plan,
    ask: Boolean(reading.ambiguity),
    ms,
  };
}

const MEMO = {
  contracts_history: 'contracts_profile',
  lobbying_company: 'lobbying_profile',
  institutional_13f: 'holder_positioning',
};

/** @returns every measure of one question: true, false, or null where it does not apply */
export function gradeRoute(k, r) {
  const all = [r.reading.primary || 'general', ...r.reading.secondary];
  const primary = k.primary.includes(all[0]);
  const wantsMore = k.also.length > 0;
  const generalOk = k.primary.includes('general');
  return {
    primary,
    secondary: wantsMore ? k.also.every((a) => all.includes(a)) : null,
    entity:
      k.entity === null && k.ask
        ? r.entity === null
        : k.entity === null
          ? !r.entity || r.entity === 'sector'
          : r.entity === k.entity,
    /* The method is right when the leading objective is acceptable and nothing asked was lost. */
    method: primary && (!wantsMore || k.also.every((a) => all.includes(a))),
    sources: k.sources.length
      ? k.sources.every((s) => r.sources.includes(s) || r.sources.includes(MEMO[s]))
      : null,
    level: k.level.includes(r.reading.level),
    limit: k.limit ? r.reading.limits.some((l) => l.id === k.limit) : null,
    falseLimit: k.limit ? null : r.reading.limits.length > 0,
    needlessAsk: k.ask ? null : r.ask,
    asked: k.ask ? r.ask : null,
    fallback: generalOk ? null : !r.reading.primary,
  };
}

const rate = (rows, id, good = true) => {
  const v = rows.map((x) => x.grade[id]).filter((x) => x !== null);
  return { n: v.length, ok: v.filter((x) => x === good).length };
};

export function runSet(cases) {
  const rows = cases.map((k) => {
    const r = routeQuestion(k);
    return { case: k, route: r, grade: gradeRoute(k, r) };
  });
  const ms = rows.map((r) => r.route.ms).sort((a, b) => a - b);
  const cats = {};
  for (const r of rows) {
    const x = (cats[r.case.cat] ||= { n: 0, ok: 0 });
    x.n += 1;
    if (r.grade.method) x.ok += 1;
  }
  return {
    rows,
    summary: {
      questions: rows.length,
      primaryIntent: rate(rows, 'primary'),
      secondaryIntent: rate(rows, 'secondary'),
      entity: rate(rows, 'entity'),
      methodology: rate(rows, 'method'),
      requiredSources: rate(rows, 'sources'),
      level: rate(rows, 'level'),
      unsupportedDetected: rate(rows, 'limit'),
      falselyUnsupported: rate(rows, 'falseLimit'),
      clarifiedWhenNeeded: rate(rows, 'asked'),
      unnecessaryClarification: rate(rows, 'needlessAsk'),
      wrongGeneralFallback: rate(rows, 'fallback'),
      latencyMs: {
        median: Number(ms[Math.floor(ms.length / 2)].toFixed(2)),
        p95: Number(ms[Math.floor(ms.length * 0.95)].toFixed(2)),
      },
      byCategory: cats,
    },
  };
}
