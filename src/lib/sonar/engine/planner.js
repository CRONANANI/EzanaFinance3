/**
 * Sonar research engine: the research planner (engine v3, Section 4).
 *
 * Turns a research spec plus its resolution into an EXECUTABLE plan: which
 * evidence sources run, with what parameters, priority, capacity and time
 * budget, and which sources are excluded and why. Retrieval capacity follows
 * the question: a source scores max over active domains of
 * (domain score x config weight). Below the config threshold a source is
 * excluded, so an AI lobbying question never spends capacity on OECD
 * figures just because they exist.
 *
 * Pure. Unit-tested in scripts/check-sonar-engine.mjs.
 */
import { asKnownAsk } from '@/lib/macro/as-known';
import { SOURCES, DEFAULT_CONFIG, weightOf } from './domains';
import { topicForText } from '@/lib/lobbying/topics';
import { routeMacro, findCountries, frameworksForRoute } from '@/lib/sonar/macro/route';
import { FRAMEWORKS } from '@/lib/sonar/macro/playbook';
import { methodologiesFor, needsOf, researchBrief, sourcePreferences } from './methodologies';
import { readResearchIntent } from '@/lib/sonar/semantic/research-intent';
import { intentFrame, namedDatasets } from '@/lib/sonar/semantic/intent-frame';
import { checkPlan } from './plan-check';
import { composeCapabilities, evidenceRoles } from './compose-plan';
import { capabilitiesFor } from '@/lib/sonar/semantic/resolve-intent';
import { withoutCompanyMeasures } from '@/lib/sonar/semantic/compositional';

/* Dataset entitlement each gated source needs (entitlements.js ids). */
export const SOURCE_DATASET = {
  congress_sector: 'congress',
  congress_company: 'congress',
  politician_dossier: 'congress',
  congress_activity: 'congress',
  contracts_history: 'gov-contracts',
  institutional_13f: '13f',
  sec_filings: 'sec-filings',
  lobbying_leaders: 'lobbying',
  lobbying_company: 'lobbying',
  sanctions: 'sanctions',
  prediction_markets: 'prediction-markets',
  echo: 'echo',
  /* Campaign finance is part of the congressional dataset family (free). Federal rules and
     article page views are public statistics, like the macro series: no gate. */
  campaign_finance: 'congress',
  ipo_filings: 'ipo-filings',
  /* Dec 31 2026: company filings and forecasts carry the gate of the dataset beside them. Ship
     traffic, conflict records, country rankings, property series and
     consumer spending are public statistics. */
  crowd_forecasts: 'prediction-markets',
  fund_holdings: 'sec-filings',
  executive_pay: 'sec-filings',
  activist_stakes: 'sec-filings',
  insider_trades: 'insider-buys',
  /* Bills and hearings belong to the congressional family, as campaign finance does. */
  legislation: 'congress',
  /* Dec 27 2026: the richer readers of an investment memo read the same datasets, so they carry
     the same gate. Without it a memo showed what a report on the same plan did not. */
  contracts_profile: 'gov-contracts',
  lobbying_profile: 'lobbying',
  lobbying_associations: 'lobbying',
  holder_positioning: '13f',
  corporate_events: 'sec-filings',
  contractor_exposure: 'gov-contracts',
  /* Phase VI-B: read for a scenario and not planned as sources, but the same dataset. */
  company_guidance: 'sec-filings',
  filing_facts: 'sec-filings',
};

/**
 * Whether a reader's plan includes a source. A source with no dataset of its own is a public statistic and is open to
 * everyone. Every check goes through here: one written by hand once took "no dataset" for "not on the plan", and
 * councils got no past prices at all (Jan 2 2027).
 * @param {string} source
 * @param {string[]|null} entitled  the plan's datasets, or null for no limit
 */
export const onPlan = (source, entitled) =>
  !entitled || !SOURCE_DATASET[source] || entitled.includes(SOURCE_DATASET[source]);

/* Sources that read more than one dataset leave out the parts a plan does not include. */
const PARTS = {
  leadership_records: { filings: 'sec-filings', markets: 'prediction-markets' },
};
export const withPlanParts = (source, params, entitled) =>
  PARTS[source] && params && entitled
    ? {
        ...params,
        ...Object.fromEntries(
          Object.entries(PARTS[source]).map(([part, ds]) => [part, entitled.has(ds)]),
        ),
      }
    : params;

/* Per research depth: tasks allowed, items per source, time per task. */
export const DEPTHS = {
  quick: { maxTasks: 5, items: 3, taskMs: 2_000, label: 'Quick research' },
  standard: { maxTasks: 8, items: 5, taskMs: 2_500, label: 'Standard research' },
  deep: { maxTasks: 30, items: 8, taskMs: 20_000, label: 'Deep research' },
};

/* What a chart needs, by source. A planned chart renders only if its data
   comes back (analysis.js decides). */
const VIS_BY_SOURCE = {
  lobbying_leaders: { id: 'lobbying_leaders', type: 'leaderboard', metric: 'lobbying_spend' },
  congress_sector: { id: 'congress_monthly', type: 'timeline', metric: 'trade_count' },
  contracts_history: {
    id: 'contracts_leaders',
    type: 'leaderboard',
    metric: 'contract_obligations',
  },
  price_performance: { id: 'performance_leaders', type: 'leaderboard', metric: 'price_change' },
  revenue_geo: { id: 'revenue_exposure', type: 'bars', metric: 'revenue_by_region' },
  commodity_series: { id: 'commodity_price', type: 'line', metric: 'price_change' },
  macro_series: { id: 'macro_series', type: 'line', metric: 'macro_series' },
  institutional_13f: { id: 'holders_leaders', type: 'leaderboard', metric: 'holdings_value' },
};

/* Above any single domain weight below its maximum, so a method's evidence is planned first. */
const METHOD_PRIORITY = 0.96;

export function paramsFor(source, resolution, spec) {
  const r = resolution || {};
  const tickers = r.universe?.tickers || [];
  const p = {};
  switch (source) {
    case 'market_snapshot':
    case 'analysts':
    case 'ipo_filings':
    case 'company_financials':
    case 'product_segments':
    case 'holder_positioning':
    case 'corporate_events':
    case 'leadership_records':
    case 'balance_sheet':
      if (!r.company?.ticker) return null;
      return { ticker: r.company.ticker, name: r.company.name };
    case 'peer_financials':
      if (!r.company?.ticker) return null;
      return { ticker: r.company.ticker, name: r.company.name, peers: r.peers || [] };
    case 'customer_capex':
      if (!r.company?.ticker || !r.customers?.length) return null;
      return { ticker: r.company.ticker, name: r.company.name, customers: r.customers };
    case 'export_controls': {
      const iso2 = (r.countries || []).map((c) => c.iso2).filter(Boolean);
      return {
        ticker: r.company?.ticker || null,
        name: r.company?.name || r.subject?.label || null,
        countries: iso2.length ? iso2 : ['CN', 'HK'],
      };
    }
    case 'capex_monetization':
    case 'hyperscaler_capex':
    case 'contracts_profile':
    case 'value_chain':
      if (!r.company?.ticker) return null;
      return { ticker: r.company.ticker, name: r.company.name };
    /* The market as a whole: one company has its own contract reader. */
    case 'contractor_exposure':
      return r.company?.ticker ? null : { tickers: tickers.slice(0, 60) };
    case 'lobbying_profile':
      if (!r.company?.ticker) return null;
      return { ticker: r.company.ticker, name: r.company.name, peers: (r.peers || []).slice(0, 6) };
    case 'competitive_products':
      if (!r.company?.ticker) return null;
      return { ticker: r.company.ticker, name: r.company.name, customers: r.customers || [] };
    case 'estimates':
    case 'disclosures':
    case 'lobbying_associations':
      if (!r.company?.ticker) return null;
      return { ticker: r.company.ticker, name: r.company.name };
    case 'politician_dossier':
      return r.politician ? { politician: r.politician } : null;
    /* Nov 7: chamber-wide activity runs only when no member or company is
       the subject; the runner re-checks the question itself. */
    case 'congress_activity':
      return r.politician || tickers.length || r.company?.ticker
        ? null
        : { rawQuery: spec.rawQuery || spec.question || '' };
    case 'commodity_series':
      return r.commodity ? { commodity: r.commodity, horizon: spec.timeHorizon } : null;
    case 'macro_country':
      return r.countries?.[0]?.iso3
        ? { country: r.countries[0], rawQuery: spec.rawQuery || spec.question || '' }
        : null;
    case 'macro_series':
      return macroSeriesParams(spec, r);
    case 'industry_registry':
      return r.industry?.registry ? { industry: r.industry } : null;
    case 'lobbying_leaders':
      return {
        issueBuckets: issueBucketsFor(spec, r),
        text: issueTextFor(spec),
        topic: topicForText(spec.rawQuery)?.key || null,
        years: yearsFor(spec),
      };
    case 'federal_rules':
    case 'public_attention':
    case 'campaign_finance':
      return { query: spec.rawQuery || spec.question || '' };
    case 'shipping_activity':
    case 'crowd_forecasts':
    case 'property_market':
    case 'consumer_spending':
    case 'legislation':
      return { query: spec.rawQuery || spec.question || '' };
    case 'armed_conflict':
    case 'country_rankings':
      return { query: spec.rawQuery || spec.question || '', countries: r.countries || [] };
    /* The companies the question names: never a sector's whole list. */
    case 'fund_holdings':
    case 'executive_pay':
    case 'activist_stakes':
    case 'insider_trades':
      return {
        query: spec.rawQuery || spec.question || '',
        tickers: r.company?.ticker
          ? [...new Set([r.company.ticker, ...tickers.slice(0, 5)])].slice(0, 6)
          : tickers.length <= 6
            ? tickers
            : [],
      };
    case 'sanctions':
      return { countries: r.countries || [], query: spec.rawQuery };
    case 'news':
    case 'echo':
    case 'prediction_markets': {
      const phrase = r.subject?.label || spec.question;
      return {
        phrase,
        /* An investment memo reads the news once per angle. */
        ...(source === 'news' && spec.format === 'investment_memo'
          ? { phrases: memoNewsPhrases(r, spec) }
          : {}),
        tickers: tickers.slice(0, 6),
        query: spec.rawQuery,
      };
    }
    default: {
      const need = SOURCES[source]?.needs || [];
      if (need.includes('tickers') && !tickers.length) return null;
      p.tickers = tickers.slice(
        0,
        source === 'revenue_geo' || source === 'institutional_13f' ? 10 : 30,
      );
      p.names = r.universe?.names || {};
      p.universeLabel = r.universe?.label || null;
      p.years = yearsFor(spec);
      if (source === 'price_performance') p.query = spec.rawQuery || spec.question || '';
      return p;
    }
  }
}

/**
 * macro_series params from the spec: the macro router's reading of the question (countries,
 * themes, commodity, ranking) plus the resolver's countries, max 4. Null when the question
 * names none of these, so the planner records the unmet need instead of running it.
 */
export function macroSeriesParams(spec, resolution) {
  /* Sonar 6.4 hardening: company measures are not macro themes (a live comparison of AMD,
     Intel and Qualcomm on revenue growth read a world GDP growth ranking). */
  const route = routeMacro(withoutCompanyMeasures(spec?.rawQuery || spec?.question || ''));
  const isos = [...route.countries];
  for (const c of resolution?.countries || []) {
    if (c?.iso3 && /^[A-Z]{3}$/.test(c.iso3) && !isos.includes(c.iso3)) isos.push(c.iso3);
  }
  const countries = route.ranking ? [] : isos.slice(0, 4);
  if (!countries.length && !route.themes.length && !route.commodity && !route.ranking) return null;
  /* Nov 6: the frameworks the question needs shape the plan. Their families become
     required evidence, read first; a currency question also reads the structural
     vulnerabilities (external debt, credit gap, debt service). */
  const frameworks = route.ranking ? [] : frameworksForRoute({ ...route, countries });
  const required = [
    ...new Set([
      ...frameworks.flatMap((id) => FRAMEWORKS[id]?.families || []),
      ...(frameworks.includes('currency') ? ['external_debt', 'credit_gap', 'debt_service'] : []),
    ]),
  ].filter((f) => f !== 'sanctions');
  return {
    countries,
    themes: route.themes,
    families: [...new Set([...required, ...route.families])],
    required,
    frameworks,
    currency: route.currency || null,
    commodity: route.commodity,
    ranking: route.ranking,
    region: route.region,
    /* The figure as it was public on a past day (macro/as-known.js). */
    asKnown: asKnownAsk(spec?.rawQuery || spec?.question || ''),
  };
}

/* The sources an investment risk assessment always reads when its subject
   allows, whatever the weights say: the memo has a section for each. */
export const MEMO_SOURCES = [
  'company_financials',
  'product_segments',
  'holder_positioning',
  'peer_financials',
  'customer_capex',
  'estimates',
  'disclosures',
  'export_controls',
  'competitive_products',
  'lobbying_associations',
  'capex_monetization',
  'hyperscaler_capex',
  'contracts_profile',
  'lobbying_profile',
  'value_chain',
  'market_snapshot',
  'analysts',
  'revenue_geo',
  'contracts_history',
  'lobbying_company',
  'sec_filings',
  'news',
  'echo',
];

/* Sources a memo reads through a richer reader instead. */
const MEMO_REPLACED = {
  institutional_13f: 'holder_positioning',
  contracts_history: 'contracts_profile',
  lobbying_company: 'lobbying_profile',
};
const MEMO_REPLACES = Object.fromEntries(Object.entries(MEMO_REPLACED).map(([a, b]) => [b, a]));

const SHORT_NAME = (s) =>
  String(s || '')
    .replace(/,?\s+(Corporation|Corp\.?|Incorporated|Inc\.?|Ltd\.?|plc|Holdings?)$/i, '')
    .trim();

/** One news search per memo angle: "NVIDIA export controls", "NVIDIA competition". */
export function memoNewsPhrases(resolution, spec) {
  const name = SHORT_NAME(resolution?.subject?.label || resolution?.company?.name) || spec.question;
  const byAngle = {
    geopolitics: `${name} export controls`,
    competition: `${name} competition`,
    customers: `${name} customers`,
    contracts: `${name} government contract`,
    financials: `${name} earnings`,
    valuation: `${name} analysts`,
    industry: `${name} supply chain`,
    lobbying: `${name} lobbying`,
  };
  const out = [name];
  for (const a of spec.angles || []) if (byAngle[a.id]) out.push(byAngle[a.id]);
  if (!out.some((p) => /export controls/.test(p))) out.push(byAngle.geopolitics);
  return [...new Set(out)].slice(0, 6);
}

/* LDA issue buckets a lobbying question maps to (lobbying_filings.issue_buckets:
   defense, energy, health, tax, tech, trade, other). */
export function issueBucketsFor(spec, resolution) {
  const t = `${spec.rawQuery} ${resolution?.industry?.label || ''}`.toLowerCase();
  const out = [];
  if (
    /\b(ai|artificial intelligence|tech\w*|semiconductor|chips?|software|data|privacy|cyber|internet|telecom)\b/.test(
      t,
    )
  )
    out.push('tech');
  if (/\b(defen[cs]e|military|weapons?|pentagon)\b/.test(t)) out.push('defense');
  if (/\b(energy|oil|gas|nuclear|climate|power)\b/.test(t)) out.push('energy');
  if (/\b(health|drug|pharma\w*|medicare|medicaid)\b/.test(t)) out.push('health');
  if (/\b(tax\w*)\b/.test(t)) out.push('tax');
  if (/\b(trade|tariffs?|export)\b/.test(t)) out.push('trade');
  return out;
}

/* A topic narrower than an LDA issue area (src/lib/lobbying/topics.js),
   searched in the filings' specific issue text once its ingest is complete. */
export function issueTextFor(spec) {
  return topicForText(spec.rawQuery)?.tsquery || null;
}

function yearsFor(spec) {
  const now = new Date(spec?.timeHorizon?.asOf || Date.now());
  const y = now.getUTCFullYear();
  return { from: y - 2, to: y };
}

/**
 * Build the plan.
 * @param {object} spec        buildResearchSpec() output
 * @param {object} resolution  resolveResearch() output
 * @param {{ config?: object, depth?: 'quick'|'standard'|'deep', entitledDatasets?: string[]|null }} opts
 * @returns {{ version: string, configVersion: string, depth: string, tasks: Array, excluded: Array, visualizations: Array }}
 */
export function planResearch(
  spec,
  resolution,
  {
    config = DEFAULT_CONFIG,
    depth = 'standard',
    entitledDatasets = null,
    reading: given = null,
    frame = {},
  } = {},
) {
  const D = DEPTHS[depth] || DEPTHS.standard;
  const threshold = Number(config.threshold) || 0.3;
  const entitled = entitledDatasets ? new Set(entitledDatasets) : null;
  const candidates = [];
  const excluded = [];
  const memo = spec.format === 'investment_memo';
  /* The method of the question: its evidence first, and nothing that says nothing about it. */
  const question = spec.rawQuery || spec.question || '';
  const subject = {
    company: resolution?.company || null,
    companies: resolution?.companies || (resolution?.company ? [resolution.company] : []),
    sector: resolution?.industry?.id || null,
  };
  const reading = given || readResearchIntent(question, subject);
  const methods = methodologiesFor(question, { ...subject, reading });
  const prefer = sourcePreferences(methods, question, subject);
  /* The capabilities the question needs, combined: their sources join the method's own, each read
     once, a memo's through its fuller readers. Without a company or a market-wide question there is
     nothing for a capability to be about. */
  const wantsParts = resolution?.company?.ticker || reading.scope === 'market';
  const composed = wantsParts
    ? composeCapabilities(
        reading.capabilities ||
          capabilitiesFor([reading.primary, ...(reading.secondary || [])].filter(Boolean), [], {
            market: reading.scope === 'market',
          }),
        { depth, market: !resolution?.company?.ticker },
      )
    : null;
  const roleOf = new Map(
    (composed?.sources || []).map((s, i) => [
      (memo && MEMO_REPLACED[s.source]) || s.source,
      { ...s, i },
    ]),
  );
  const wide = (composed?.capabilities.length || 0) >= 3 && depth === 'standard' ? 2 : 0;
  const named = new Set(namedDatasets(question).map((s) => (memo && MEMO_REPLACED[s]) || s));
  if (memo) {
    /* A memo keeps all its sources. The method only decides which come first: at the standard
       depth eight run, all at the same priority, and "How dependent is X on government
       contracts?" lost its contracts reader to that limit. */
    prefer.off = [];
    prefer.first = prefer.first.map((s) => MEMO_REPLACED[s] || s);
  }
  for (const source of Object.keys(SOURCES)) {
    /* The memo's positioning reader replaces the plain top-holders list. */
    if (memo && MEMO_REPLACED[source]) {
      excluded.push({ source, reason: `replaced:${MEMO_REPLACED[source]}` });
      continue;
    }
    const part = roleOf.get(source);
    if (part === undefined && composed?.replaces[source] && resolution?.company?.ticker) {
      excluded.push({ source, reason: `replaced:${composed.replaces[source]}` });
      continue;
    }
    if (prefer.off.includes(source) && !named.has(source) && part?.role !== 'direct') {
      excluded.push({ source, reason: `off_method:${methods[0].id}` });
      continue;
    }
    let priority = 0;
    const drivers = [];
    for (const d of spec.domains || []) {
      /* A memo's replacement source (contracts_profile for contracts_history) carries the
         weights of the source it replaces; it had none, so a contracts question could not
         raise it above the memo baseline. */
      const w =
        weightOf(config, d.id, source) ||
        (memo && MEMO_REPLACES[source] ? weightOf(config, d.id, MEMO_REPLACES[source]) : 0);
      const s = d.score * w;
      if (s > 0) drivers.push({ domain: d.id, contribution: Number(s.toFixed(3)) });
      if (s > priority) priority = s;
    }
    if (memo && MEMO_SOURCES.includes(source)) {
      priority = Math.max(priority, 0.85);
      drivers.push({ domain: 'investment_memo', contribution: 0.85 });
    }
    if (prefer.first.includes(source)) {
      /* The leading method's evidence before a second one's, so a cap cuts the second first. */
      const k = methods.findIndex((m) =>
        needsOf(m, subject).some((s) => s === source || (memo && MEMO_REPLACED[s] === source)),
      );
      const p = METHOD_PRIORITY - 0.005 * Math.max(0, k);
      priority = Math.max(priority, p);
      drivers.push({ domain: `method:${methods[Math.max(0, k)].id}`, contribution: p });
    }
    /* Direct evidence of a part ranks with the method's own; context comes after both. */
    if (part) {
      const p = Number(
        Math.max(0.3, (part.role === 'direct' ? 0.958 : 0.7) - 0.004 * part.i).toFixed(3),
      );
      if (p > priority) priority = p;
      drivers.push({ domain: `capability:${part.by[0]}`, contribution: p });
    }
    /* Asked for by name: read first, whatever the method. */
    if (named.has(source)) {
      priority = Math.max(priority, 0.97);
      drivers.push({ domain: 'asked_by_name', contribution: 0.97 });
    }
    if (priority < threshold) {
      if (priority > 0)
        excluded.push({ source, reason: 'below_threshold', priority: Number(priority.toFixed(3)) });
      continue;
    }
    const ds = SOURCE_DATASET[source];
    if (entitled && ds && !entitled.has(ds)) {
      excluded.push({ source, reason: 'not_entitled', dataset: ds });
      continue;
    }
    const params = withPlanParts(source, paramsFor(source, resolution, spec), entitled);
    if (!params) {
      excluded.push({
        source,
        reason: `unmet_needs:${(SOURCES[source].needs || []).join(',') || 'params'}`,
      });
      continue;
    }
    candidates.push({
      source,
      priority: Number(priority.toFixed(3)),
      drivers: drivers.sort((a, b) => b.contribution - a.contribution).slice(0, 3),
      params,
    });
  }
  candidates.sort((a, b) => b.priority - a.priority);
  /* Three or more parts get two more sources, so that a limit cuts no part out. */
  const most = D.maxTasks + wide;
  const kept = candidates.slice(0, most);
  for (const c of candidates.slice(most)) {
    excluded.push({ source: c.source, reason: 'depth_cap', priority: c.priority });
  }
  const tasks = kept.map((c, i) => ({
    id: `t${i + 1}_${c.source}`,
    source: c.source,
    params: c.params,
    priority: c.priority,
    maxItems: Math.max(1, Math.round(D.items * (0.5 + c.priority / 2))),
    budgetMs: D.taskMs,
    dependsOn: [],
    reason: c.drivers.map((d) => d.domain).join('+') || 'default',
    drivers: c.drivers,
  }));
  const visualizations = tasks
    .map((t) => VIS_BY_SOURCE[t.source])
    .filter(Boolean)
    .filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i);
  const plan = {
    version: 'plan-v1',
    configVersion: config.version,
    depth,
    tasks,
    excluded,
    visualizations,
  };
  plan.brief = researchBrief({
    spec,
    resolution,
    methods,
    plan,
    reading,
    composed,
    roles: evidenceRoles(composed, tasks, excluded, memo ? MEMO_REPLACED : {}),
    needs: (methods[0] ? needsOf(methods[0], subject) : []).map(
      (s) =>
        (memo && MEMO_REPLACED[s]) || (resolution?.company?.ticker && composed?.replaces[s]) || s,
    ),
  });
  plan.brief.frame = intentFrame(reading, {
    companies: subject.companies,
    sector: resolution?.industry || null,
    countries: (resolution?.countries || []).map((c) => c?.iso3 || c?.id || c).filter(Boolean),
    ...frame,
  });
  plan.brief.check = checkPlan(plan, plan.brief.frame, resolution);
  return plan;
}

/* Evidence a company memo reads its countries from: where revenue is reported, export
   rules, customers and disclosures. */
const MEMO_COUNTRY_SOURCES = new Set([
  'revenue_geo',
  'export_controls',
  'customer_capex',
  'disclosures',
  'product_segments',
]);

/**
 * The countries a company memo's macro context covers: any the question names first, then
 * those its revenue, export-control and customer evidence names most often. Max 3. Pure.
 */
export function memoContextCountries(evidence, resolution, { max = 3 } = {}) {
  const counts = new Map();
  for (const e of evidence || []) {
    if (!MEMO_COUNTRY_SOURCES.has(e.source)) continue;
    for (const iso3 of findCountries(`${e.title || ''}. ${e.text || ''}`)) {
      counts.set(iso3, (counts.get(iso3) || 0) + 1);
    }
  }
  const named = (resolution?.countries || [])
    .map((c) => c?.iso3)
    .filter((c) => c && /^[A-Z]{3}$/.test(c));
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([iso3]) => iso3);
  return [...new Set([...named, ...ranked])].slice(0, max);
}
