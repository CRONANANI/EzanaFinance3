/**
 * Sonar adaptive research: industry supply-chain intelligence (Dec 13 2026, components
 * extended Dec 14 2026).
 *
 * A broad industry question ("What are the major bottlenecks the fashion supply industry is
 * facing?", "What is limiting global EV production?", "Which industries are most exposed to
 * rising freight costs?") needs no ticker. The router recognises the industry and the intent
 * (industry-registry.js) and hands the plan to C10 with `plan.industry` set; this executor
 * then runs, inside the request's budget and concurrently:
 *
 *   1. Ezana datasets: the industry's input prices (World Bank Pink Sheet, monthly; a
 *      commodity the question names comes first) and the global economic policy uncertainty
 *      index (an aggregate proxy, labelled as such);
 *   2. one bounded live research call (industry-research.js) returning structured data that
 *      is kept only where a page the search returned supports it;
 *   3. the news cache, for dated context.
 *
 * Each retrieved record is read once and feeds every component that needs it (an input
 * series feeds the key figures, the input trend and the monitor list). Arithmetic is in
 * industry-math.js. Severity and trend are the research step's qualitative assessment and
 * say so; no numeric risk score exists. Components link to each other by id (bottleneck,
 * stage, company, country), never by matching display text. Nothing here forecasts.
 */
import { hostOf } from './news-intelligence';
import { day, step, sourceBook, newsItems, tooSimilar } from './kit';
import { INDUSTRY_BY_KEY, inputsFor } from './industry-registry';
import {
  monthLabel,
  yearOnYear,
  monthOnMonth,
  rebaseMonthly,
  concentration,
  compareChange,
  toneOf,
  mean,
} from './industry-math';
import { researchIndustry, SEVERITY } from './industry-research';
import { planRows } from './layout-planner';
import { countryByIso3 } from '@/lib/sonar/landing-country';
import { MARGIN_DEFAULTS } from './industry-margin';

export {
  INDUSTRIES,
  INDUSTRY_BY_KEY,
  COMMODITIES,
  industryIntent,
  inputsFor,
} from './industry-registry';
export {
  monthLabel,
  yearOnYear,
  monthOnMonth,
  rebaseMonthly,
  concentration,
  compareChange,
  toneOf,
} from './industry-math';
export { validateIndustryReply, researchIndustry, SEVERITY, TREND } from './industry-research';
export { marginModel, MARGIN_DEFAULTS } from './industry-margin';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const monthsBack = (now, years) =>
  `${now.getUTCFullYear() - years}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
const money = (v, unit) => {
  if (num(v) == null) return 'N/A';
  const d = Math.abs(v) >= 100 ? 0 : 2;
  const n = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const per = String(unit || '').replace(/^\$\//, '');
  return `$${n}${per ? `/${per}` : ''}`;
};
const signedPct = (v) =>
  num(v) == null ? null : `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(1)}%`;
const dirOf = (v) => (num(v) == null ? null : v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
const PINK_URL = 'https://www.worldbank.org/en/research/commodity-markets';
const EPU_URL = 'https://www.policyuncertainty.com/';
const SEVERITY_TONE = {
  'Very high': 'critical',
  High: 'high',
  Elevated: 'elevated',
  Moderate: 'moderate',
  Low: 'low',
  'Region dependent': 'regional',
  'Insufficient evidence': 'unrated',
};
const RISK_ICONS = [
  [/trade|tariff|policy|duty|duties/i, 'bi-shield'],
  [/concentrat|supplier|sourcing|dependen/i, 'bi-layers'],
  [/complian|regulat|traceab|forced|audit/i, 'bi-clipboard-check'],
  [/manufactur|capacity|flexib|production|fab/i, 'bi-building-gear'],
  [/freight|logistic|shipping|transport|port/i, 'bi-truck'],
  [/labou?r|workforce|skills?|wage/i, 'bi-people'],
  [/material|input|fib(re|er)|cotton|metal|mineral/i, 'bi-box-seam'],
  [/energy|power|electric/i, 'bi-lightning'],
  [/export control|sanction|geopolit/i, 'bi-globe2'],
];
const riskIcon = (t) => RISK_ICONS.find(([re]) => re.test(t))?.[1] || 'bi-exclamation-diamond';
const countryName = (iso) => countryByIso3(iso)?.name || iso;

/* The layout the planner composes for this report: rows of two or three components when the
   evidence fills them, full width otherwise (layout-planner.js planRows). */
const ROW_RULES = [
  { types: ['ranked_bars', 'risk_matrix'], weights: [54, 46] },
  { types: ['input_trend', 'risk_matrix'], weights: [56, 44] },
  { types: ['change_compare', 'indicator_chart', 'input_trend'], weights: [1, 1, 1] },
  { types: ['company_exposure', 'monitor_list'], weights: [67, 33] },
];
const ORDER = [
  'lead',
  'key_metrics',
  'ranked_bars',
  'input_trend',
  'risk_matrix',
  'change_compare',
  'indicator_chart',
  'relationship_flow',
  'company_exposure',
  'monitor_list',
  'analysis',
  'key_findings',
  'margin_model',
  'news_timeline',
  'sources',
  'limitations',
  'followups',
];
const KIND_LABEL = {
  cause: 'Causes',
  relationship: 'How the constraints connect',
  geography: 'Regional differences',
  financial: 'Financial consequences',
  counter: 'Counterevidence',
  limit: 'Limits',
  change: 'What would change this view',
};

function followupsFor(ind, intent, plan, firstInput) {
  const list =
    ind.key === 'cross'
      ? [
          'Which listed companies have the most pricing power against higher freight costs?',
          'How have container freight rates changed this year?',
          'How do fuel prices feed into shipping costs?',
        ]
      : [
          `How dependent is the ${ind.short} industry on China?`,
          `Which listed companies are most exposed to ${ind.short} supply constraints?`,
          firstInput
            ? `How could higher ${firstInput.name.split(',')[0].toLowerCase()} prices affect ${ind.short} margins?`
            : `How are ${ind.short} lead times changing?`,
          `What would ease the ${ind.short} industry's bottlenecks?`,
        ].filter((q) => !(intent === 'dependence' && /dependent/.test(q)));
  return list
    .filter((f) => !tooSimilar(f, plan.resolvedQuestion) && !tooSimilar(f, plan.originalQuestion))
    .slice(0, 3);
}

/**
 * @returns {null | { built, sources, thread }}  null only when nothing at all could be read
 */
export async function runIndustrySupply(plan, deps, now, telemetry, deadlineAt) {
  const intent = plan.industry;
  const ind = intent ? INDUSTRY_BY_KEY[intent.industry] : null;
  if (!ind) return null;
  const wanted = inputsFor(
    ind.key,
    `${plan.resolvedQuestion || ''} ${plan.originalQuestion || ''}`,
  );
  const reserve = 2500;
  const researchMs = Math.max(6000, (deadlineAt || Date.now() + 40000) - Date.now() - reserve);

  const [inputs, epu, research, clusters] = await Promise.all([
    deps.seriesHistory && wanted.length
      ? Promise.all(
          wanted.map((inp) =>
            step(telemetry, `input_${inp.name}`, 6000, () =>
              deps.seriesHistory('pinksheet', inp.key, {
                since: monthsBack(now, 5),
                timeoutMs: 5000,
              }),
            ).then((points) => ({ ...inp, points: points || [] })),
          ),
        )
      : [],
    deps.seriesHistory
      ? step(telemetry, 'policy_uncertainty', 6000, () =>
          deps.seriesHistory('epu', 'EPU.GEPU_current:WLD', { since: '1997-01', timeoutMs: 5000 }),
        )
      : null,
    deps.synthesize
      ? step(telemetry, 'live_research', researchMs, () =>
          researchIndustry(
            { synthesize: deps.synthesize },
            {
              industry: ind.key,
              intent: intent.intent,
              question: plan.resolvedQuestion,
              country: intent.country,
              /* The reviewed SCLE checklist and guards for this plan (src/lib/sonar/learning):
                 method only, never facts to repeat. */
              context: plan.learning?.context || null,
              now,
              deadlineAt: deadlineAt ? deadlineAt - reserve : undefined,
            },
          ),
        )
      : null,
    newsItems(deps, telemetry, {
      tickers: [],
      phrase: `${ind.short} supply chain`,
      entityTerms: ind.terms,
      eventTerms: ['supply', 'shortage', 'tariff', 'bottleneck', 'capacity', 'freight'],
      now,
      limit: 6,
    }),
  ]);
  if (deps.synthesize && !research && !telemetry.degraded.includes('live_research'))
    telemetry.degraded.push('live_research');

  const measured = (inputs || []).filter((s) => s.points.length >= 2);
  const epuPts = (epu || []).filter((p) => num(p.value) != null);
  if (!measured.length && !epuPts.length && !research && !clusters.length) return null;

  const sources = sourceBook();
  const cite = (urls) =>
    (urls || []).map((u) =>
      sources.add({ url: u, title: research?.titles?.[u] || hostOf(u), publisher: hostOf(u) }),
    );
  const built = {};

  /* ── datasets, read once ─────────────────────────────────────────────────────────── */
  const inputRows = measured.map((s) => {
    const first = s.points[0];
    const last = s.points.at(-1);
    const id = sources.add({
      key: `pink:${s.name}`,
      title: `World Bank commodity prices (Pink Sheet): ${s.name}`,
      publisher: 'World Bank, via Ezana datasets',
      url: PINK_URL,
      date: String(last.period).slice(0, 7),
      detail: `Monthly average, ${s.unit}, ${monthLabel(first.period)} to ${monthLabel(last.period)}, ${s.points.length} observations.`,
      kind: 'dataset',
    });
    return { ...s, yoy: yearOnYear(s.points), mom: monthOnMonth(s.points), last, id };
  });
  let epuRow = null;
  if (epuPts.length >= 13) {
    const last = epuPts.at(-1);
    epuRow = {
      points: epuPts,
      last,
      yoy: yearOnYear(epuPts),
      baseline: mean(epuPts.map((p) => p.value)),
      id: sources.add({
        key: 'epu:global',
        title: 'Global Economic Policy Uncertainty Index (current-price GDP weights)',
        publisher: 'Baker, Bloom and Davis, via Ezana datasets',
        url: EPU_URL,
        date: String(last.period).slice(0, 7),
        detail: `Monthly, index, ${monthLabel(epuPts[0].period)} to ${monthLabel(last.period)}. An aggregate measure across policy areas, not specific to this industry.`,
        kind: 'dataset',
      }),
    };
  }

  const stagesList = (research?.valueChain || ind.stages).map((s) => {
    const def = ind.stages.find((d) => d.key === s.key);
    return {
      key: s.key,
      label: s.label,
      icon: def?.icon || 'bi-circle',
      description: s.description || def?.description || '',
    };
  });
  const stageLabel = Object.fromEntries(stagesList.map((s) => [s.key, s.label]));
  const bnById = new Map((research?.bottlenecks || []).map((b) => [b.id, b]));
  const companiesFor = (pred) =>
    (research?.companies || [])
      .filter(pred)
      .map((c) => ({ id: c.id, name: c.name, ticker: c.ticker }));
  const ri = research?.indicator || null;

  /* ── A. key metrics: as many as the evidence supports, at most four ─────────────────── */
  const metrics = [];
  const [fig1, fig2] = research?.figures || [];
  const figureMetric = (f, i) => ({
    id: `m-fig-${i}`,
    icon: 'bi-clipboard-data',
    label: f.label,
    value: f.value,
    kind: 'Reported',
    date: f.period,
    tone: 'neutral',
    cites: cite([f.sourceUrl]),
  });
  if (fig1) metrics.push(figureMetric(fig1, 1));
  if (ri) {
    const last = ri.observations.at(-1);
    const prev = ri.observations.at(-2);
    const ch = compareChange(prev.value, last.value, ri.unit);
    metrics.push({
      id: 'm-indicator',
      icon: 'bi-activity',
      label: ri.name,
      value: `${last.value > 0 ? '+' : ''}${Math.abs(last.value) < 10 ? last.value.toFixed(2) : last.value}`,
      unit: ri.unit,
      kind: 'Reported',
      date: last.period,
      change: ch
        ? {
            text: `${ch.absolute > 0 ? '+' : ''}${Number(ch.absolute.toFixed(2))} vs ${prev.period}`,
            dir: ch.direction,
          }
        : null,
      /* Higher supply or policy pressure is adverse for the industry. */
      tone: toneOf(ch?.direction, 'up'),
      href: '#sar-indicator_chart',
      cites: cite([ri.sourceUrl]),
    });
  } else if (epuRow) {
    const ch = epuRow.yoy?.changePct;
    metrics.push({
      id: 'm-epu',
      icon: 'bi-globe2',
      label: 'Global policy uncertainty',
      value: Math.round(epuRow.last.value).toLocaleString('en-US'),
      unit: 'index',
      kind: 'Proxy',
      date: monthLabel(epuRow.last.period),
      change: ch != null ? { text: `${signedPct(ch)} y/y`, dir: dirOf(ch) } : null,
      tone: toneOf(dirOf(ch), 'up'),
      tip: 'An aggregate index across policy areas and countries, not specific to this industry.',
      href: '#sar-indicator_chart',
      cites: [epuRow.id],
    });
  }
  for (const r of inputRows.slice(0, fig2 ? 1 : 2)) {
    const m = r.mom?.changePct;
    metrics.push({
      id: `m-${r.key}`,
      icon: r.icon,
      label: r.name.replace(/ \*\*$/, ''),
      value: money(r.last.value, r.unit),
      kind: 'Measured',
      date: monthLabel(r.last.period),
      change: m != null ? { text: `${signedPct(m)} m/m`, dir: dirOf(m) } : null,
      secondary: r.yoy?.changePct != null ? `${signedPct(r.yoy.changePct)} y/y` : null,
      /* An input price rising is adverse for the industry that buys it. */
      tone: toneOf(dirOf(m), 'up'),
      tip: r.role,
      href: '#sar-input_trend',
      cites: [r.id],
    });
  }
  if (fig2) metrics.push(figureMetric(fig2, 2));
  if (metrics.length >= 2)
    built.key_metrics = { title: 'Key intelligence', items: metrics.slice(0, 4) };

  /* ── B. ranked concentration chart ─────────────────────────────────────────────────── */
  if (research?.ranking) {
    const rk = research.ranking;
    const conc = concentration(rk.rows, rk.total);
    const related = {};
    for (const row of rk.rows) {
      const items = [
        ...research.bottlenecks
          .filter((b) => b.regions.includes(row.id))
          .map((b) => ({
            kind: 'Constraint',
            title: b.constraint,
            text: b.evidence,
            cites: cite(b.sourceUrls),
          })),
        ...research.findings
          .filter((f) => f.regions.includes(row.id))
          .map((f) => ({
            kind: 'Finding',
            title: f.title,
            text: f.text,
            cites: cite(f.sourceUrls),
          })),
      ].slice(0, 4);
      if (items.length) related[row.id] = items;
    }
    built.ranked_bars = {
      title: rk.title,
      measure: rk.measure,
      classification: rk.classification,
      period: rk.period,
      unit: rk.unit,
      rows: rk.rows.map((r, i) => ({ ...r, share: conc?.shares?.[i] ?? null })),
      concentration: conc,
      related,
      cites: cite([rk.sourceUrl]),
    };
  }

  /* ── C. risk matrix ────────────────────────────────────────────────────────────────── */
  if (research?.bottlenecks?.length)
    built.risk_matrix = {
      title: ind.key === 'cross' ? 'Exposure assessment' : 'Bottleneck assessment',
      note: 'Severity and trend are analytical assessments from the sources cited, not measured scores.',
      columns: ['Constraint', 'Severity', 'Trend', 'Stage'],
      rows: research.bottlenecks.map((b) => ({
        id: b.id,
        icon: riskIcon(b.constraint),
        constraint: b.constraint,
        severity: b.severity,
        tone: SEVERITY_TONE[b.severity] || 'unrated',
        trend: b.trend,
        stage: b.stage ? stageLabel[b.stage] || null : null,
        stageKey: b.stage,
        evidence: b.evidence,
        why: b.why,
        transmission: b.transmission,
        regions: b.regions.map(countryName),
        companies: companiesFor((c) => c.bottlenecks.includes(b.id)),
        sufficiency:
          b.sourceUrls.length >= 2
            ? 'Two or more sources'
            : b.sourceUrls.length === 1
              ? 'One source'
              : 'Interpretation, not sourced',
        interpretation: b.interpretation,
        cites: cite(b.sourceUrls),
      })),
    };

  /* ── D. comparative change ─────────────────────────────────────────────────────────── */
  if (research?.comparisons?.length)
    built.change_compare = {
      title: research.comparisons[0].title,
      items: research.comparisons.map((c) => ({
        title: c.title,
        measure: c.measure,
        basis: c.basis,
        unit: c.unit,
        previous: c.previous,
        latest: c.latest,
        change: compareChange(c.previous.value, c.latest.value, c.unit),
        cites: cite([c.sourceUrl]),
      })),
    };

  /* ── E. economic indicator: the research's published observations, else the stored
     policy uncertainty series (a full monthly series, drawn as one). ─────────────────── */
  if (ri) {
    const last = ri.observations.at(-1);
    const prev = ri.observations.at(-2);
    built.indicator_chart = {
      title: ri.name,
      unit: ri.unit,
      note: ri.note,
      mode: ri.selected ? 'selected' : 'series',
      points: ri.observations,
      baseline: ri.baseline,
      baselineLabel: ri.baseline != null ? 'Historical average' : null,
      latest: last,
      previous: prev,
      change: compareChange(prev.value, last.value, ri.unit),
      cites: cite([ri.sourceUrl]),
    };
  } else if (epuRow) {
    const pts = epuRow.points.slice(-36).map((p) => ({
      period: monthLabel(p.period),
      value: Number(p.value.toFixed(1)),
    }));
    built.indicator_chart = {
      title: 'Global economic policy uncertainty',
      unit: 'index',
      note: 'An aggregate macroeconomic indicator across policy areas and countries, not a measure of this industry.',
      mode: 'series',
      points: pts,
      baseline: Number(epuRow.baseline.toFixed(1)),
      baselineLabel: `Average since ${monthLabel(epuRow.points[0].period)}`,
      latest: pts.at(-1),
      previous: pts.at(-2),
      change: compareChange(pts.at(-2).value, pts.at(-1).value, 'index'),
      cites: [epuRow.id],
    };
  }

  /* ── F. input cost trend ───────────────────────────────────────────────────────────── */
  const usableInputs = inputRows.filter((r) => r.points.length >= 12);
  const rebased = rebaseMonthly(usableInputs);
  if (usableInputs.length)
    built.input_trend = {
      title: `${usableInputs[0].name.replace(/ \*\*$/, '')} price trend`,
      inputs: usableInputs.map((r) => ({
        id: r.key,
        name: r.name.replace(/ \*\*$/, ''),
        unit: r.unit,
        role: r.role,
        points: r.points.map((p) => ({ period: String(p.period).slice(0, 7), value: p.value })),
        cites: [r.id],
      })),
      indexed:
        rebased && rebased.series.length > 1
          ? { base: monthLabel(rebased.base), months: rebased.months, series: rebased.series }
          : null,
      ranges: ['1Y', '3Y', '5Y'],
      defaultRange: '1Y',
      note: 'World Bank Pink Sheet monthly averages. A company pays contract prices that can differ and lag, so a benchmark change is not the same change in its costs.',
    };

  /* ── G. the value chain ────────────────────────────────────────────────────────────── */
  if (stagesList.length >= 3 && research?.bottlenecks?.some((b) => b.stage)) {
    const sevRank = (s) => SEVERITY.indexOf(s);
    built.relationship_flow = {
      title: 'Supply chain flow: where bottlenecks occur',
      basis: research.valueChain ? 'research' : 'conceptual',
      note: research.valueChain
        ? 'Stages proposed by the research step for this question. Arrows show the order goods move, not a measured flow.'
        : 'Conceptual stages, in the order goods move. Constraints are placed where the cited research ties them; nothing here is a measured flow.',
      stages: stagesList.map((s) => {
        const bns = research.bottlenecks.filter((b) => b.stage === s.key);
        const top = bns.map((b) => b.severity).sort((a, b) => sevRank(a) - sevRank(b))[0] || null;
        return {
          ...s,
          severity: top,
          tone: top ? SEVERITY_TONE[top] : null,
          constraints: bns.map((b) => ({ id: b.id, name: b.constraint, severity: b.severity })),
          companies: companiesFor((c) => c.stages.includes(s.key)),
          findings: research.findings
            .filter((f) => f.stage === s.key)
            .map((f) => ({ id: f.id, title: f.title, cites: cite(f.sourceUrls) })),
          cites: cite(bns.flatMap((b) => b.sourceUrls).slice(0, 3)),
        };
      }),
    };
  }

  /* ── H. company exposure ───────────────────────────────────────────────────────────── */
  if (research?.companies?.length)
    built.company_exposure = {
      title: 'Public market implications',
      note: 'Disclosed: the company or a source states the exposure. Inferred: an industry-level reading, not company data. Not a recommendation.',
      rows: research.companies.map((c) => ({
        id: c.id,
        name: c.name,
        ticker: c.ticker,
        exchange: c.exchange,
        channel: c.channel,
        basis: c.basis,
        detail: c.detail,
        stages: c.stages.map((k) => stageLabel[k]).filter(Boolean),
        bottlenecks: c.bottlenecks.map((id) => bnById.get(id)?.constraint).filter(Boolean),
        /* Ezana's company research page takes a US listing symbol. */
        href:
          c.ticker && /^[A-Z.]{1,6}$/.test(c.ticker)
            ? `/company-research?ticker=${c.ticker}`
            : null,
        cites: cite(c.sourceUrls),
      })),
    };

  /* ── I. what to monitor: stored series first (with their latest reading), then what the
     research named. No alert is offered: no background monitoring exists for these. ───── */
  const monitor = [];
  for (const r of inputRows.slice(0, 2))
    monitor.push({
      id: `w-${r.key}`,
      name: r.name.replace(/ \*\*$/, ''),
      source: 'World Bank Pink Sheet',
      why: r.role,
      latest: `${money(r.last.value, r.unit)}, ${monthLabel(r.last.period)}`,
      frequency: 'Monthly',
      href: '#sar-input_trend',
      cites: [r.id],
    });
  if (epuRow && !ri)
    monitor.push({
      id: 'w-epu',
      name: 'Global economic policy uncertainty',
      source: 'Baker, Bloom and Davis',
      why: 'Policy shocks, including trade policy, move sourcing and pricing decisions.',
      latest: `${Math.round(epuRow.last.value)}, ${monthLabel(epuRow.last.period)}`,
      frequency: 'Monthly',
      href: '#sar-indicator_chart',
      cites: [epuRow.id],
    });
  for (const w of research?.watch || [])
    if (monitor.length < 6)
      monitor.push({ id: `w-${monitor.length}`, name: w.name, source: w.source, why: w.why });
  if (monitor.length) built.monitor_list = { title: 'What to monitor', items: monitor };

  /* ── J. analysis and findings ──────────────────────────────────────────────────────── */
  if (research?.analysis?.length)
    built.analysis = {
      title: 'Analysis',
      items: research.analysis.map((a) => ({
        kind: a.kind,
        kindLabel: KIND_LABEL[a.kind],
        heading: a.heading,
        text: a.text,
        interpretation: a.interpretation,
        cites: cite(a.sourceUrls),
      })),
    };
  if (research?.findings?.length)
    built.key_findings = {
      title: 'What the evidence shows',
      label: 'Items without a source are marked as interpretation.',
      items: research.findings.map((f) => ({
        kicker: f.label,
        title: f.title,
        text: f.text,
        note: f.interpretation ? 'Analyst interpretation' : null,
        cites: cite(f.sourceUrls),
      })),
    };

  /* ── optional: margin sensitivity, where costs are the question's channel ──────────── */
  if (intent.intent !== 'dependence' && (inputRows.length || research?.sourced))
    built.margin_model = {
      title: 'Gross margin sensitivity',
      note: 'A hypothetical model. Change the assumptions; nothing here is a company’s reported figure or a forecast.',
      defaults: MARGIN_DEFAULTS,
      industry: ind.short,
    };

  const timeline = clusters
    .map((c) => {
      const date = c.lead.publishedAt ? String(c.lead.publishedAt).slice(0, 10) : null;
      return {
        date,
        title: c.lead.title,
        publisher: c.lead.publisher,
        url: c.lead.url,
        sourceClass: c.lead.sourceClass,
        corroboration: c.corroboration,
        cites: [
          sources.add({ url: c.lead.url, title: c.lead.title, publisher: c.lead.publisher, date }),
        ],
      };
    })
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  if (timeline.length)
    built.news_timeline = {
      title: 'Recent coverage',
      note: 'Context from the news cache, in date order.',
      items: timeline.slice(-6),
    };

  /* ── the lead: the research's conclusion when sourced; otherwise what was measured, with
     the gap stated, never an answer from memory ─────────────────────────────────────── */
  const kicker = `Industry research · ${ind.category}`;
  const measuredLine = inputRows.length
    ? inputRows
        .slice(0, 2)
        .map(
          (r) =>
            `${r.name.replace(/ \*\*$/, '')} averaged ${money(r.last.value, r.unit)} in ${monthLabel(r.last.period)}${r.yoy?.changePct != null ? ` (${signedPct(r.yoy.changePct)} on a year)` : ''}`,
        )
        .join('; ')
    : '';
  if (research?.sourced && research.headline && research.answer) {
    built.lead = {
      kicker,
      headline: research.headline,
      text: research.answer,
      takeaway: research.takeaway || null,
      cites: cite(
        [...research.bottlenecks, ...research.findings].flatMap((x) => x.sourceUrls).slice(0, 3),
      ),
      asOf: `Current conditions, ${day(now.toISOString())}`,
    };
  } else {
    const why = !deps.synthesize
      ? 'Live research is not available for this request'
      : research
        ? 'The research step returned no finding it could tie to a source it retrieved'
        : 'The search for current industry evidence did not complete';
    built.lead = {
      kicker,
      headline: measuredLine
        ? `What Ezana's data shows on ${ind.short} input costs; current bottleneck evidence could not be verified`
        : `Current evidence on ${ind.short} supply bottlenecks could not be verified`,
      text: `${measuredLine ? `${measuredLine}. ` : ''}${why}, so no bottleneck is asserted from memory. ${research?.bottlenecks?.length ? 'The assessment below is marked as interpretation.' : 'Ask again shortly, or run deep research.'}`,
      cites: inputRows.slice(0, 2).map((r) => r.id),
      asOf: `As of ${day(now.toISOString())}`,
    };
  }

  built.followups = {
    placeholder:
      ind.key === 'cross'
        ? 'Ask a follow-up…'
        : `Ask a follow-up about the ${ind.short} supply chain…`,
    related: followupsFor(ind, intent.intent, plan, inputRows[0]),
  };
  const limits = [
    'Severity and trend ratings are analytical assessments from the sources cited, not measured scores.',
  ];
  if (inputRows.length)
    limits.push(
      'Input prices are monthly benchmark averages; a company pays contract prices that can differ and lag.',
    );
  if (built.indicator_chart && !ri)
    limits.push(
      'The policy uncertainty index is an aggregate macroeconomic indicator, not a measure of this industry.',
    );
  if (!wanted.length)
    limits.push(`Ezana holds no benchmark input price series specific to ${ind.short} production.`);
  if (!research)
    limits.push(
      deps.synthesize
        ? 'The live research step did not complete, so only Ezana datasets and the news cache are used.'
        : 'Live web research is not enabled for this request, so only Ezana datasets and the news cache are used.',
    );
  else if (!research.sourced)
    limits.push(
      'No research finding could be tied to a retrieved source; points shown are interpretation.',
    );
  if (built.ranked_bars?.concentration?.reason) limits.push(built.ranked_bars.concentration.reason);
  if (!research?.companies?.length)
    limits.push('No listed company exposure was established from sources, so none is shown.');
  if (!built.ranked_bars)
    limits.push(
      'No supplier ranking from a single source and classification was retrieved, so none is drawn. Country trade data is not yet held as an Ezana dataset.',
    );
  built.limitations = { items: limits };

  /* The planner's layout: which present components share a row, and their widths. */
  const { order, rows } = planRows(
    ORDER.filter((t) => built[t] || t === 'sources'),
    ROW_RULES,
  );
  for (const [type, layout] of Object.entries(rows)) if (built[type]) built[type].layout = layout;
  built._order = order;
  return {
    built,
    sources: sources.list,
    thread: {
      subject: ind.label,
      headline: built.lead.headline,
      summary: built.lead.text,
      industry: ind.key,
    },
  };
}
