/**
 * What a Sonar answer looks like in the widget, as data (Dec 27 2026).
 *
 * A finished answer (a portfolio payload, or the normalized research view) becomes an ordered
 * list of components: { id, type, title, ... }. The renderer (components/sonar/answer) draws
 * only the types in COMPONENT_TYPES and skips anything else, so a stored answer from an older
 * version, or a field that is not there, costs one component and never the answer.
 *
 * Nothing here calculates a financial figure. The two things worked out are about drawing: the
 * rest of a whole already stated (100% less the largest sector), and where a shared axis ends.
 * A component whose figures are missing is left out; a missing figure is never drawn as zero.
 *
 * Works on stored answers, needs no request, and is pure. Tested in
 * scripts/check-sonar-answer-dashboard.mjs.
 */
import { readPeriod } from '../portfolio/period.js';
import { MEASURES } from '../finance/interpretation.js';
import { axisEnd, barsOf, domainOf, ok, pct } from './answer-primitives.js';
import { formatFigure } from './contracts.js';
import {
  distinctFindings,
  figuresIn,
  findingOf,
  mainFigure,
  orderCharts,
  PRESENTATION_LEVELS,
  presentationLevel,
  toneOf,
  withoutRepeats,
  sameStatement,
} from './emphasis.js';
import { conciseHeadline } from '../answer-extras.js';
import { placeRanking } from '../dot-map.js';
import { basisOf } from './value-text.js';
import { COMPONENT_CONTRACTS } from './component-contracts.js';
import { panelComponents } from './panel-components.js';
import { saidAlready } from './identity.js';
import { LEFT_OUT, saysOf, withTiers } from './select.js';

export { axisEnd, barsOf };

export const DASHBOARD_VERSION = 'answer-dashboard-v1';
export const COMPONENT_TYPES = [
  'share',
  'kpis',
  'bars',
  'pairs',
  'columns',
  'series',
  'lines',
  'technical',
  'visual',
  'records',
  'matrix',
  'links',
];

/** How much of an answer opens at once. Depth only: every figure and limit is the same. */
export function depthFor(level) {
  return level === 'foundational'
    ? { kpis: 3, rows: 5, explain: true }
    : level === 'advanced'
      ? { kpis: 6, rows: 8, explain: false }
      : { kpis: 3, rows: 6, explain: false };
}

/* ── portfolio ─────────────────────────────────────────────────────────── */

const PORTFOLIO_TITLE = {
  diversification: 'Portfolio diversification',
  construction: 'Portfolio construction',
  sector_concentration: 'Portfolio concentration',
  position_concentration: 'Portfolio concentration',
  sector_index: 'Sectors against the index',
  benchmark: 'Portfolio performance',
  benchmark_why: 'Why it moves with the market',
  benchmark_suitability: 'Choosing a benchmark',
  attribution: 'What drove the return',
  risk_contribution: 'Where the risk comes from',
  correlation: 'Holdings correlation',
  drawdown: 'Largest falls',
  stress_test: 'Stress scenario',
  rebalancing: 'Rebalancing scenario',
  strategy_history: 'Strategies compared',
  factor: 'Factor exposure',
  macro: 'Economic sensitivity',
  risk_adjusted: 'Return for the risk taken',
  addition: 'Effect of an addition',
  optimization: 'Portfolio optimization',
  geography: 'Geographic exposure',
  asset_class: 'Asset classes',
  etf_overlap: 'Inside your funds',
  income: 'Dividend income',
  liquidity: 'Time to sell',
  thesis: 'Against your thesis',
  contracts: 'Government spending exposure',
  congress: 'Congressional trading in your holdings',
  insiders: 'Trades by insiders of your companies',
  overview: 'Portfolio overview',
};
/* Questions whose first picture is how much of the money sits in one place. */
const SHARE_OF_SECTOR = ['diversification', 'construction', 'sector_concentration', 'overview'];
const SHARE_OF_HOLDING = ['position_concentration'];
const ABOUT_RISK = [...SHARE_OF_SECTOR.filter((x) => x !== 'overview'), ...SHARE_OF_HOLDING];

/** The recorded, replayed or supposed nature of an answer, named beside its title. */
const NATURE = {
  stress_test: 'Hypothetical',
  rebalancing: 'Hypothetical',
  strategy_history: 'Replayed over past prices',
  addition: 'Replayed over past prices',
  optimization: 'Replayed over past prices',
};

const ACTION = {
  mover: ['bi-search', 'Look at the holding that moved it'],
  longer: ['bi-clock-history', 'See the longer period'],
  compare: ['bi-graph-up', 'Compare strategies'],
  trim: ['bi-sliders', 'Adjust the largest position'],
  through: ['bi-layers', 'Look inside the funds'],
  corr: ['bi-grid-3x3', 'Holdings correlation'],
  stress: ['bi-lightning', 'Sector stress scenario'],
  why: ['bi-search', 'Explain the gap'],
  div: ['bi-pie-chart', 'Ways to diversify'],
  add: ['bi-plus-circle', 'Different additions'],
  classes: ['bi-collection', 'Asset classes'],
  sectors: ['bi-pie-chart', 'Sector exposure'],
  size: ['bi-bar-chart', 'Position sizes'],
  beta: ['bi-graph-up', 'Benchmark comparison'],
};

/** The eligible follow-ups an answer carries, as rows. The question sent is never changed. */
export const portfolioActions = (list = []) =>
  list
    .filter((a) => a?.question)
    .map((a) => {
      const [icon, title] = ACTION[a.id] || ['bi-arrow-right-circle', null];
      return {
        id: a.id || a.question,
        icon,
        title: title || a.label,
        text: title && title !== a.label ? a.label : null,
        question: a.question,
      };
    });

/* The four largest parts of the whole for the allocation bar; what is left is one last part. */
function partsOf(rows = [], key) {
  const top = rows
    .filter((r) => r.weight > 0)
    .slice(0, 4)
    .map((r) => ({ label: r[key], value: r.weight, text: pct(r.weight) }));
  const rest = 1 - top.reduce((s, r) => s + r.value, 0);
  return rest > 0.005
    ? [...top, { label: 'Other', value: rest, text: pct(rest), rest: true }]
    : top;
}

/* An answer kept from before periods were read says which one it used, and how to get the other. */
function olderCoverage(p) {
  if (p.coverage === null || !p.study || p.context?.asked) return null;
  const asked = readPeriod(p.question, Date.parse(p.context?.readAt) || undefined);
  if (!asked?.code || asked.code === p.context?.period) return null;
  return {
    asked: asked.words,
    covers: `${dayText(p.study.from)} to ${dayText(p.study.to)}`,
    exact: false,
    why: 'Ask again to have that period measured.',
  };
}

/* The figure that answers each kind of question by itself. */
const MAIN = {
  attribution: 'return',
  benchmark: 'return',
  drawdown: 'drawdown',
  risk_adjusted: 'return',
  income: 'yield',
  correlation: 'correlation',
  risk_contribution: 'volatility',
};

/** The return with the benchmark and the gap beside it, or another scenario's own figure. */
function portfolioMain(p) {
  const id = MAIN[p.scenario?.primary];
  const m = (p.metrics || []).find((x) => x.id === id);
  if (!m) return null;
  const s = p.study;
  if (id !== 'return' || !s) return { ...kpi(m), tone: null };
  const gap = s.activeReturn;
  return {
    ...kpi(m),
    label: 'Portfolio return',
    tone: toneOf(m),
    sub: null,
    beside: [
      { label: p.context.benchmark, text: signed(s.benchmarkReturn) },
      ok(gap) && Math.abs(gap) >= 0.0005
        ? { label: gap < 0 ? 'Behind' : 'Ahead', text: `${(Math.abs(gap) * 100).toFixed(1)} pts` }
        : null,
    ].filter(Boolean),
    period: `${dayText(s.from)} to ${dayText(s.to)}`,
  };
}
const signed = (x) => (ok(x) ? `${x > 0 ? '+' : ''}${pct(x)}` : 'N/A');
const dayText = (iso) =>
  new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * The words under the charts. A paragraph a model wrote keeps its words, with its first sentence
 * as the headline. The calculated lines of a return question become findings that say what a
 * figure means, because the chart above already lists every contribution.
 */
function portfolioFindings(p, texts) {
  const a = p.attribution;
  if (p.synthesis?.by === 'model' || p.scenario?.primary !== 'attribution' || !a?.rows?.length)
    return texts.map(findingOf);
  const out = [];
  const big = a.rows.reduce((x, y) =>
    Math.abs(y.contribution) > Math.abs(x.contribution) ? y : x,
  );
  out.push({
    title: `${big.ticker} mattered most`,
    text: `It ${big.contribution < 0 ? 'took' : 'added'} ${(Math.abs(big.contribution) * 100).toFixed(1)} percentage points ${big.contribution < 0 ? 'from' : 'to'} the return, ${big.contribution < 0 ? 'more than any other holding' : 'the largest effect of any holding'}.`,
  });
  const top = p.concentration?.sectors?.[0];
  if (top?.weight >= 0.4)
    out.push({
      title: `${top.sector} sets the direction`,
      text: `It is ${pct(top.weight)} of invested value, so one piece of news for that sector moves most of the account at once.`,
    });
  for (const t of texts.filter((x) => !/^Largest (?:detractors|helpers):/.test(x)))
    out.push(findingOf(t));
  return out;
}

/** "TKB and TKC added the most. FNA took the most." The amounts are in the chart. */
function movedBy(p) {
  const rows = p.scenario?.primary === 'attribution' ? p.attribution?.rows || [] : [];
  const up = rows
    .filter((r) => r.contribution > 0.0005)
    .sort((a, b) => b.contribution - a.contribution);
  const down = rows
    .filter((r) => r.contribution < -0.0005)
    .sort((a, b) => a.contribution - b.contribution);
  const say = (list, verb) =>
    list.length
      ? `${list
          .slice(0, 2)
          .map((r) => r.ticker)
          .join(' and ')} ${verb} the most.`
      : null;
  const both = [say(up, 'added'), say(down, 'took')];
  /* What explains the direction of the return comes first. */
  return (
    ((p.study?.portfolioReturn ?? 0) < 0 ? both.reverse() : both).filter(Boolean).join(' ') || null
  );
}

function sectorShare(p) {
  const top = p.concentration?.sectors?.find((s) => s.sector === p.book?.topSector);
  if (!top || !(top.weight > 0) || top.weight > 1) return null;
  return {
    id: 'share',
    type: 'share',
    title: 'Largest sector exposure',
    label: top.sector,
    value: top.weight,
    text: pct(top.weight),
    restLabel: 'Other sectors',
    restText: pct(1 - top.weight),
    basis: p.concentration.basis,
    parts: partsOf(p.concentration.sectors, 'sector'),
  };
}
function holdingShare(p) {
  const h = p.concentration?.holdings?.[0];
  if (!h || !(h.weight > 0)) return null;
  return {
    id: 'share',
    type: 'share',
    title: h.fund ? 'Largest holding, a fund' : 'Largest holding',
    label: h.name ? `${h.ticker}, ${h.name}` : h.ticker,
    short: h.ticker,
    value: h.weight,
    text: pct(h.weight),
    restLabel: 'Other holdings',
    restText: pct(1 - h.weight),
    basis: p.concentration.basis,
    parts: partsOf(p.concentration.holdings, 'ticker'),
  };
}

function holdingBars(p, depth) {
  const h = p.concentration?.holdings || [];
  return barsOf({
    id: 'holdings',
    title: 'Holdings by weight',
    unit: '% of invested value',
    noun: 'holdings',
    total: p.context?.holdings || h.length,
    shown: depth.rows,
    rows: h.map((x) => ({
      key: x.ticker,
      label: x.ticker,
      title: x.name || x.ticker,
      value: x.weight,
      text: pct(x.weight),
    })),
  });
}

/** Money beside measured risk. Both are shares of 100%, so one axis serves both. */
function riskPairs(p, depth) {
  const r = p.risk;
  if (r?.status !== 'ok') return null;
  /* The money is measured as everywhere else in the answer: of invested value where the payload
     has it for every holding shown, else of the account. The two are never mixed. */
  const invested = new Map((p.concentration?.holdings || []).map((h) => [h.ticker, h.weight]));
  const all = (r.holdings || []).filter((h) => ok(h.weight) && ok(h.riskShare));
  const same = all.length > 0 && all.every((h) => ok(invested.get(h.ticker)));
  const rows = all
    .map((h) => ({ ...h, weight: same ? invested.get(h.ticker) : h.weight }))
    .sort((a, b) => b.riskShare - a.riskShare);
  if (!rows.length) return null;
  const least = Math.min(0, ...rows.map((h) => h.riskShare));
  const most = Math.max(...rows.flatMap((h) => [h.weight, h.riskShare]));
  return {
    id: 'risk',
    type: 'pairs',
    title: 'Capital exposure and risk',
    unit: 'share of measured variance',
    basis: same ? 'invested value' : 'the account',
    a: 'Capital',
    b: 'Risk',
    /* Both are parts of a whole, so the axis is the whole. */
    ...(least < 0 ? domainOf([least, Math.max(1, most)]) : { lo: 0, end: Math.max(1, most) }),
    diverging: least < 0,
    rows: rows.map((h) => ({
      key: h.ticker,
      label: h.ticker,
      a: h.weight,
      aText: pct(h.weight),
      b: h.riskShare,
      bText: pct(h.riskShare),
    })),
    shown: Math.min(depth.explain ? 1 : 3, rows.length),
    total: rows.length,
    noun: 'holdings',
    note: `Measured over ${r.observations} trading days at today’s weights.${
      rows.some((h) => h.riskShare < 0) ? ' A share below zero lowered the measured variance.' : ''
    }${p.riskLead?.base && p.riskLead.base !== 'the account' ? ` Shares are of ${p.riskLead.base}.` : ''}`,
  };
}

/**
 * Why a finding matters, in words that repeat none of its figures. Each line follows from a
 * comparison already in the payload and claims no more than it; with none, there is no insight.
 */
export function portfolioInsight(p) {
  if (!p?.answers || !ABOUT_RISK.includes(p.scenario?.primary)) return null;
  const lead = p.riskLead;
  const bets = p.inside;
  if (lead && lead.share > lead.weight * 1.15)
    return `${lead.ticker} accounts for more of the measured variance than of the money, so its size understates how much it moved the account. Holding several companies does not by itself remove risks they share.`;
  if (bets && ok(bets.bets) && bets.n > 1 && bets.bets < bets.n * 0.6)
    return `The ${bets.sector} holdings have tended to move together, so owning more of them adds names faster than it adds variety.`;
  return null;
}

/**
 * @param {object} p      a portfolio answer with status 'ok' (portfolio/answer.js)
 * @param {{ level?: string }} opts
 */
export function portfolioDashboard(p, { level = null } = {}) {
  const depth = depthFor(level);
  const id = p.scenario?.primary;
  const share = SHARE_OF_SECTOR.includes(id)
    ? sectorShare(p)
    : SHARE_OF_HOLDING.includes(id)
      ? holdingShare(p)
      : null;
  /* A figure the first picture already shows is not repeated under it. */
  const inShare = share ? (SHARE_OF_HOLDING.includes(id) ? 'largest' : 'sector') : null;
  const kpis = (p.metrics || []).filter((m) => m.id !== inShare).map(kpi);
  const has = new Set(p.components || []);
  const repeats =
    share && !p.unsupported?.length && /_concentration$/.test(id) && !p.synthesis?.model;
  /* A short first sentence opens the answer. A long one is a finding under the charts. */
  const onScreen = figuresIn([
    ...(p.metrics || []).slice(0, depth.kpis + 1).flatMap((m) => [m.text, m.sub]),
    ...(share?.parts || []).map((x) => x.text),
  ]);
  const byModel = p.synthesis?.by === 'model';
  const lines = (p.summary || [])
    .map((t) => (byModel || !share ? t : withoutRepeats(t, onScreen)))
    .filter(Boolean);
  const opens =
    !repeats && lines[0] && (lines[0].length <= 160 || lines.length === 1 || !p.metrics?.length);
  const said = {
    lead: opens && !/^Largest (?:detractors|helpers):/.test(lines[0]) ? lines[0] : null,
    by: byModel ? null : movedBy(p),
    rest: [],
  };
  said.rest = said.lead ? lines.slice(1) : lines;
  const add = [];
  if (share && !has.has('holdings')) add.push('holdings');
  if (ABOUT_RISK.includes(id) && !has.has('risk')) add.push('risk');
  return {
    version: DASHBOARD_VERSION,
    category: 'Portfolio intelligence',
    nature: NATURE[id] || null,
    title: PORTFOLIO_TITLE[id] || p.scenario?.label || 'Portfolio research',
    conclusion: p.headline,
    /* On a concentration question the first sentence repeats the figures drawn right below it, so
       it is read after them. */
    lead: [said.lead, said.by].filter(Boolean).join(' ') || null,
    findings: portfolioFindings(p, said.rest),
    main: share ? null : portfolioMain(p),
    coverage: p.coverage || olderCoverage(p),
    primary: share,
    kpis: kpis.length ? { id: 'kpis', type: 'kpis', items: kpis, shown: depth.kpis } : null,
    explain: depth.explain,
    drawn: {
      holdings: has.has('holdings') || add.includes('holdings') ? holdingBars(p, depth) : null,
      risk: has.has('risk') || add.includes('risk') ? riskPairs(p, depth) : null,
    },
    extra: add,
    insight: portfolioInsight(p),
    actions: portfolioActions(p.actions),
  };
}

const kpi = (m) => ({
  id: m.id,
  label: m.label,
  text: m.text,
  sub: m.sub || null,
  basis: m.basis || null,
  says: MEASURES[m.id]?.says || null,
});

/* ── company, market and policy research ───────────────────────────────── */

const METHOD_TITLE = {
  fundamentals: ['Company research', 'Company fundamentals'],
  valuation: ['Company research', 'Valuation'],
  technical: ['Market research', 'Technical analysis'],
  price_move: ['Market research', 'Price move'],
  government_dependency: ['Government spending', 'Government contract dependency'],
  ownership: ['Ownership', 'Institutional ownership'],
  political_regulatory: ['Politics and regulation', 'Political and regulatory activity'],
  geopolitical_exposure: ['Geographic exposure', 'Geographic exposure'],
  leadership_succession: ['Company research', 'Leadership and succession'],
  leadership: ['Company research', 'Leadership and succession'],
  macro: ['Macroeconomics', 'Economic research'],
  quant_strategy: ['Strategy research', 'Strategy evaluation'],
  scenario_analysis: ['Scenario analysis', 'What-if analysis'],
  company_risk: ['Risk analysis', 'What could go wrong'],
  definition: ['Explained', 'What the term means'],
};
/* A caveat that belongs beside the figures, not only in the folded section. */
const BESIDE = {
  government_dependency: 'Contract obligations are commitments to pay, not recognized revenue.',
  ownership:
    '13F filings show positions at the quarter’s end and arrive up to 45 days later. They are not current trading.',
  political_regulatory:
    'Trades are disclosed late and as ranges. They show activity, not influence or intent.',
};

const isShare = (u) => u === 'ratio' || u === 'share' || /share/i.test(u || '');
const figure = (v, unit) => (isShare(unit) ? pct(v) : formatFigure(v, unit));

/** One retrieved series or ranking as a compact component, or null when this cannot draw it. */
export function compactVisual(v, rows = 6) {
  if (!v?.id) return null;
  const period = v.period?.label || (typeof v.period === 'string' ? v.period : null);
  const base = { title: v.title, source: v.source || null, period };
  if ((v.type === 'leaderboard' || v.type === 'bars') && Array.isArray(v.rows)) {
    const c = barsOf({
      id: v.id,
      title: v.title,
      unit: v.unit === 'USD' ? 'US dollars' : v.unit,
      shown: rows,
      noun: 'rows',
      rows: v.rows
        .filter((r) => r?.label)
        .map((r, i) => ({
          key: `${r.label}-${i}`,
          label: r.label,
          title: r.sub ? `${r.label} (${r.sub})` : r.label,
          value: r.value,
          text: figure(r.value, v.unit),
        })),
    });
    return (
      c && {
        ...c,
        ...base,
        /* Of countries: the same table with its map behind a control (charts/SonarGeography.jsx). */
        ...(placeRanking(v.rows).isCountries
          ? {
              geo: {
                id: v.id,
                title: v.title,
                unit: v.unit,
                period: { label: period },
                source: v.source || null,
                rows: v.rows,
                ...(v.countries ? { countries: v.countries, world: v.world || null } : {}),
              },
            }
          : {}),
      }
    );
  }
  if (v.type === 'line' && Array.isArray(v.series)) {
    const points = v.series.filter((s) => s?.x && ok(s.y)).map((s) => ({ x: s.x, y: s.y }));
    if (points.length < 2) return null;
    return {
      id: v.id,
      type: 'series',
      ...base,
      unit: v.unit === 'USD' ? 'US dollars' : v.unit,
      points,
      basis: basisOf({ title: v.title, source: v.source, method: v.method, points }),
      firstText: figure(points[0].y, v.unit),
      lastText: figure(points.at(-1).y, v.unit),
    };
  }
  if (v.type === 'timeline' && Array.isArray(v.series) && v.series.length > 1) {
    const keys = Object.keys(v.series[0]).filter((k) => k !== 'x' && k !== 'label');
    if (!keys.length || keys.length > 2) return null;
    const cols = v.series.slice(-12);
    const end = axisEnd(cols.flatMap((c) => keys.map((k) => c[k])));
    if (!end) return null;
    return {
      id: v.id,
      type: 'columns',
      ...base,
      unit: v.unit,
      keys,
      end,
      columns: cols.map((c) => ({
        x: String(c.x ?? c.label ?? ''),
        values: keys.map((k) => (ok(c[k]) ? c[k] : null)),
      })),
      note:
        cols.length < v.series.length
          ? `Latest ${cols.length} of ${v.series.length} periods`
          : null,
    };
  }
  return null;
}

/** The technical panel's own readings (engine/technical-panel.js), unchanged. */
export function technicalComponent(section) {
  const all = section?.series || [];
  if (all.length < 30) return null;
  const series = all.slice(-126).filter((b) => ok(b.close));
  const L = section.latest || {};
  const items = [];
  const add = (id, label, value, text, sub) =>
    ok(value) && items.push({ id, label, text, sub, basis: null, says: null });
  add('close', 'Last close', L.close, `$${Number(L.close).toFixed(2)}`, section.asOf);
  add(
    'rsi',
    'RSI, 14 days',
    section.rsi?.value,
    Number(section.rsi?.value).toFixed(1),
    section.rsi?.zone || null,
  );
  add(
    'macd',
    'MACD',
    ok(L.macdSignal) ? L.macd : null,
    Number(L.macd).toFixed(2),
    `signal line ${Number(L.macdSignal).toFixed(2)}`,
  );
  add(
    'vol',
    'Volatility, 30 days',
    L.realizedVol30Pct,
    `${Number(L.realizedVol30Pct).toFixed(1)}%`,
    'annualized',
  );
  const lines = [
    ['close', 'Close'],
    ['sma50', '50-day average'],
    ['sma200', '200-day average'],
  ].filter(([k]) => series.some((b) => ok(b[k])));
  return {
    chart: {
      id: 'technical',
      type: 'technical',
      title: 'Price and moving averages',
      unit: 'US dollars',
      period: `${series[0].date} to ${series.at(-1).date}`,
      lines: lines.map(([k, label]) => ({
        id: k,
        label,
        points: series.map((b) => ({ x: b.date, y: ok(b[k]) ? b[k] : null })),
      })),
      note: [section.adjustment, section.staleNote].filter(Boolean).join(' '),
    },
    kpis: items.length
      ? { id: 'kpis', type: 'kpis', items, shown: 4, panels: ['technical'] }
      : null,
  };
}

/**
 * @param {object} v  the normalized research view (companion/view.js), already limited to what
 *   is relevant to the question
 */
export function researchDashboard(v, { level = null } = {}) {
  const depth = depthFor(level);
  const [category, title] = METHOD_TITLE[v.method] || [
    v.kind === 'council' ? 'Council records' : 'Research',
    null,
  ];
  const tech = v.technical ? technicalComponent(v.technical) : null;
  const objectives = v.objectives?.length ? v.objectives : [v.method].filter(Boolean);
  const found = panelComponents(v.panels, objectives, {
    ticker: v.subject?.kind === 'company' ? v.subject.id : null,
    per: objectives.length > 1 ? 1 : 2,
    views: v.views || [],
    question: v.question || '',
  });
  /* A chart the panels already give is not drawn a second time. */
  const drawn = (v.visuals || [])
    .filter((x) => !found.draws.has(x?.id))
    .map((x) => ({ raw: x, c: compactVisual(x, depth.rows), one: oneFigure(x) }));
  /* One measure in one shape is said once: the panel's chart has the full history and its limits. The analysis
     step's own charts are compared only with the panels', because two of them can be about two companies. */
  const told = new Set(found.charts.map(saysOf));
  /* The same history of a market, or the same leaders of a ranking, is one finding whatever draws it (identity.js). */
  const studies = found.forward.filter((c) => c.type === 'series');
  const repeated = drawn.filter(
    (x) => x.c && (told.has(saysOf(x.c)) || saidAlready(x.raw || x.c, studies)),
  );
  const charts = [
    ...found.charts,
    ...drawn.filter((x) => x.c && !repeated.includes(x)).map((x) => x.c),
  ];
  const name = v.subject?.label || '';
  const own = [
    ...drawn.map((x) => x.one && { ...x.one, analysis: true }).filter(Boolean),
    ...(v.metrics || []).map((m) => ({
      id: m.id,
      label: shortLabel(m.label, [name, v.subject?.id]),
      text: m.text,
      sub: m.period || null,
      basis: m.method || null,
      says: null,
      /* From the analysis step, not from the panel beside it (stored-dashboard.js). */
      analysis: true,
    })),
  ];
  const [lead, ...others] = [tech?.kpis, ...found.facts].filter(Boolean);
  const said = new Set(
    [lead, ...others].filter(Boolean).flatMap((k) => k.items.map((i) => i.text)),
  );
  const rest = own.filter((m) => !said.has(m.text));
  const kpis = lead
    ? { ...lead, id: 'kpis', of: lead.id, shown: depth.kpis, items: [...lead.items, ...rest] }
    : rest.length
      ? { id: 'kpis', type: 'kpis', shown: depth.kpis, items: rest }
      : null;
  const ask = { question: v.question || '', objectives };
  const ordered = tech ? [tech.chart, ...charts] : orderCharts(charts, ask);
  /* A question for one figure gets the figure and at most two charts, as on the page (compose.js). */
  const scope = presentationLevel(ask.question);
  const drawnAll = ordered.slice(0, PRESENTATION_LEVELS[scope].charts);
  /* The reasoning follows the first chart, which it explains. */
  const all = withTiers(
    [
      ...partsInTurn(found.forward),
      ...drawnAll.slice(0, 1),
      ...found.reasoned,
      ...drawnAll.slice(1),
    ],
    { ...ask, planned: v.views || [], panels: v.panels || {} },
  );
  const findings = distinctFindings(v.findings || [], [v.headline]);
  const implications = findings.map((f) => f.implication).filter(Boolean);
  /* A caveat stands beside the figures it is about: the one for 13F filings needs figures from them. */
  const on = new Set([...all, lead, ...others].filter(Boolean).flatMap((c) => c.panels || []));
  const beside = objectives
    .filter(
      (o) =>
        o !== 'ownership' || !on.has('insiderTrades') || on.has('holders') || on.has('positioning'),
    )
    .map((o) => BESIDE[o])
    .filter(Boolean);
  const more = others.map((k) => ({ ...k, title: FACTS_TITLE[k.id] || 'More figures' }));
  const head = conciseHeadline(v.headline);
  const out = {
    version: DASHBOARD_VERSION,
    category,
    scope,
    /* A headline names the finding; the topic stands in when there is none. */
    title: head.headline || title || null,
    topic: v.headline ? title : null,
    /* What qualified a long headline opens the text, as on the page. */
    lead:
      head.rest && !(v.summary && sameStatement(head.rest, v.summary))
        ? [head.rest, v.summary].filter(Boolean).join(' ')
        : v.summary,
    primary: all[0] || null,
    kpis,
    /* A valuation question is answered by the multiples; its chart is context for them. */
    kpisFirst:
      Boolean(lead) &&
      (lead.id === 'shock_figures' || (objectives[0] === 'valuation' && !found.forward.length)),
    nature: found.hypothetical ? 'Includes hypothetical figures' : null,
    /* The second part of a question gets its own chart and figures, in the order asked. */
    secondary: [...all.slice(1), ...more],
    /* What only the research library can draw (heatmaps, tables, candles). */
    library: drawn.filter((x) => !x.c && !x.one && drawsAlone(x.raw)).map((x) => x.raw),
    findings,
    insight: implications[0] || null,
    /* Every other implication stays with the finding it belongs to. */
    analysis: v.analysis || [],
    beside: charts.length || kpis ? beside : [],
    notDrawn: found.notDrawn,
    /* What could have been drawn and is not, with the reason. For a check and the inspector, not for the reader. */
    left: [
      ...found.left,
      ...repeated.map((x) => ({
        id: x.c.id,
        title: x.c.title || null,
        why: 'repeats',
        label: LEFT_OUT.repeats,
      })),
      ...ordered.slice(drawnAll.length).map((c) => ({
        id: c.id,
        title: c.title || null,
        why: 'no_room',
        label: LEFT_OUT.no_room,
      })),
    ],
    actions: (v.related || []).map((q) => ({
      id: q,
      icon: 'bi-search',
      title: q,
      text: null,
      question: q,
    })),
    /* A short explanation with nothing to draw stays text. */
    plain: !all.length && !kpis && !findings.length,
  };
  /* A past answer shows the charts it was given, not charts drawn from data it did not have. */
  const whole = v.stored
    ? { ...out, ...v.stored.dashboard, title: out.title || v.stored.dashboard.title, plain: false }
    : out;
  /* Chosen from what is drawn, so an answer kept before this existed has one too. */
  /* Figures that only mean something side by side, a rise and a fall, have no one figure in front. */
  /* Nor do figures of a later part stand in front of the first one's answer. */
  const later =
    objectives.length > 1 &&
    COMPONENT_CONTRACTS[whole.kpis?.of] &&
    !COMPONENT_CONTRACTS[whole.kpis.of].answers.includes(objectives[0]);
  const one =
    whole.kpis?.of === 'shock_figures' || later ? null : mainFigure(whole.kpis?.items, ask);
  return { ...whole, main: one ? { ...one, tone: toneOf(one) } : null };
}

/* A market's history and a group's results answer two parts of one question. The second part follows the charts
   that answer the first, ahead of that part's own detail. */
const FIRST_PART = 3;
export function partsInTurn(list = []) {
  const second = list.filter((c) => /^universe_/.test(c.id));
  const first = list.filter((c) => !second.includes(c));
  if (!second.length || !first.some((c) => /^shock_/.test(c.id))) return list;
  return [...first.slice(0, FIRST_PART), ...second, ...first.slice(FIRST_PART)];
}

const FACTS_TITLE = {
  results: 'Latest results',
  multiples: 'Valuation multiples',
  balance: 'Balance sheet',
  contractFacts: 'Contract figures',
  holderFacts: 'Who holds it',
  congressFacts: 'Congressional trades',
  returns: 'Share price change',
  correlations: 'Movement together',
};

/** "Costco Wholesale revenue, year on year" under a Costco answer is "Revenue, year on year". */
export function shortLabel(label, names = []) {
  let out = String(label || '');
  for (const n of names.filter((x) => x && String(x).length > 1)) {
    const first = String(n).split(/\s+/)[0];
    for (const x of [n, first]) {
      const re = new RegExp(
        `^${String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s|’s)?[ :,-]+`,
        'i',
      );
      if (re.test(out)) out = out.replace(re, '');
    }
  }
  return out ? out[0].toUpperCase() + out.slice(1) : String(label || '');
}

/** A ranking with one row is a figure and not a chart. Zero alone says nothing. */
function oneFigure(v) {
  if (!['leaderboard', 'bars'].includes(v?.type) || !Array.isArray(v.rows)) return null;
  const rows = v.rows.filter((r) => r?.label && ok(r.value));
  if (rows.length !== 1 || !rows[0].value) return null;
  return {
    id: v.id,
    label: v.title,
    text: figure(rows[0].value, v.unit),
    sub: v.period?.label || rows[0].label,
    basis: v.method || null,
    says: null,
  };
}
/* Those with a row or none are not handed to the library either. */
const drawsAlone = (v) =>
  !['leaderboard', 'bars'].includes(v?.type) || (Array.isArray(v.rows) && v.rows.length > 1);

/** Only declared types with an id reach the screen. */
export const drawable = (c) => Boolean(c?.id && COMPONENT_TYPES.includes(c.type));
