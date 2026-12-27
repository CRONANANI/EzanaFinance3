/**
 * Sonar questions: research signals (Dec 27 2026).
 *
 * A signal is a finding the page already shows that is worth researching: one holding is a third
 * of the portfolio, operating margin is below its own five-year average, federal rules for a
 * sector doubled in a month. Pages register the figures they have loaded (page-findings.js);
 * this file decides which of them amount to a finding, by a written rule, and names the
 * questions it opens. Nothing is fetched or computed twice and no model is called.
 *
 * Every rule compares an observed value with a stated reference. A figure that is missing,
 * stale or covers too little of the portfolio gives no signal: it is never read as a finding.
 * No signal claims a cause, and none describes a single observation as a trend: each has a kind,
 * and the engine refuses a question that says more than the kind supports (question-claims.js).
 *
 * Thresholds decide what is worth asking about. They are not risk limits or advice, and they
 * can be changed here without touching the questions.
 *
 * Pure and client-safe. Findings stay in the browser: they are never sent or logged.
 */
import { SONAR_SECTORS } from './sector-names.js';

export const SIGNALS_VERSION = 'research-signals-v2';

/** Registered figures: id -> [lowest, highest] accepted value. Anything else is dropped. */
export const METRICS = {
  /* portfolio (shares are 0 to 1) */
  topWeight: [0, 1],
  sectorWeight: [0, 1],
  cashShare: [0, 1],
  assetClasses: [1, 20],
  beta: [-5, 10],
  correlation: [-1, 1],
  relativeReturn: [-10, 10],
  volatilityRatio: [0, 50],
  drawdown: [-1, 0],
  riskShare: [0, 5],
  funds: [0, 1000],
  topFive: [0, 1],
  trackingError: [0, 5],
  /* company (growth and margins in percent) */
  revenueGrowth: [-100, 10000],
  operatingMargin: [-1000, 100],
  earningsGrowth: [-10000, 100000],
  peRatio: [0, 10000],
  debtToEquity: [0, 1000],
  dayMove: [-100, 1000],
  /* datasets */
  ruleCount: [0, 100000],
  attentionChange: [-1, 1000],
  retailGrowth: [-100, 1000],
  riskIndexChange: [-1000, 10000],
  deathsChange: [-1, 10000],
  opposeSpending: [0, 1e12],
  holders: [0, 1e6],
};

const DAY = 86400000;
/* What each finding is: it decides what a question about it may say. */
const KIND = {
  'pf-single-name': 'observed',
  'pf-sector': 'observed',
  'pf-high-beta': 'statistical',
  'pf-tracks-benchmark': 'statistical',
  'pf-behind': 'cross_sectional',
  'pf-ahead': 'cross_sectional',
  'pf-volatile': 'statistical',
  'pf-drawdown': 'observed',
  'pf-risk-share': 'statistical',
  'pf-fund-overlap': 'observed',
  'pf-cash': 'observed',
  'pf-one-class': 'observed',
  'co-growth-faster': 'historical',
  'co-growth-slower': 'historical',
  'co-margin-down': 'historical',
  'co-margin-up': 'historical',
  'co-earnings-down': 'period_change',
  'co-earnings-up': 'period_change',
  'co-premium': 'cross_sectional',
  'co-discount': 'cross_sectional',
  'co-debt': 'observed',
  'co-move': 'period_change',
  'rg-more-rules': 'period_change',
  'at-shift': 'period_change',
  'cs-slower': 'period_change',
  'gr-rise': 'period_change',
  'gr-conflict': 'period_change',
  'cf-opposed': 'cross_sectional',
  'pf-top-five': 'observed',
  'pf-strays': 'statistical',
  'in-more-holders': 'period_change',
};
const BASES = new Set(['actual', 'replay']);
const TICKER = /^[A-Z]{1,5}(?:[.-][A-Z]{1,2})?$/;
const pp = (f, k) => f[k]?.value - f[k]?.compare;

const sig = (id, families, category, metric, rule, more) => ({
  id,
  /* what the comparison can support (question-claims.js); the full account of each finding is
     in signal-semantics.js */
  kind: KIND[id],
  families,
  category,
  metrics: [metric],
  /* (figure) => materiality above 0 when it is a finding, else 0 */
  rule,
  /* how the comparison is made, for diagnostics and the documentation */
  method: '',
  /* figures older than this give no signal; null: the page's figure is current by nature */
  freshDays: null,
  /* least share of the portfolio or of the expected observations the figure must cover */
  coverage: 0.8,
  levels: ['foundational', 'intermediate', 'advanced'],
  priority: 1,
  ...more,
});
/* 0 at the threshold, 1 at `full` and beyond. */
const scale = (v, from, full) => Math.max(0, Math.min(1, (v - from) / (full - from)));
const over = (v, from, full) => (v >= from ? 0.2 + 0.8 * scale(v, from, full) : 0);

const PF = ['portfolio', 'mock', 'quant'];
const CO = ['company'];

export const SIGNALS = [
  sig('pf-single-name', PF, 'concentration', 'topWeight', (m) => over(m.value, 0.25, 0.55), {
    method: 'Largest holding as a share of invested value, 25% or more.',
  }),
  sig('pf-sector', PF, 'concentration', 'sectorWeight', (m) => over(m.value, 0.4, 0.8), {
    method: 'Largest sector as a share of invested value, 40% or more, with 80% classified.',
  }),
  sig('pf-high-beta', PF, 'benchmark', 'beta', (m) => over(m.value, 1.2, 1.8), {
    method: 'Beta of daily returns to the selected benchmark, 1.2 or more.',
  }),
  sig('pf-tracks-benchmark', PF, 'benchmark', 'correlation', (m) => over(m.value, 0.85, 0.98), {
    method: 'Correlation of daily returns with the selected benchmark, 0.85 or more.',
  }),
  sig('pf-behind', PF, 'performance', 'relativeReturn', (m) => over(-m.value, 0.05, 0.25), {
    method: 'Return less the benchmark over the selected period, 5 points or more behind.',
  }),
  sig('pf-ahead', PF, 'performance', 'relativeReturn', (m) => over(m.value, 0.05, 0.25), {
    method: 'Return less the benchmark over the selected period, 5 points or more ahead.',
  }),
  sig('pf-volatile', PF, 'risk', 'volatilityRatio', (m) => over(m.value, 1.3, 2.5), {
    method: 'Volatility divided by the benchmark volatility over the same days, 1.3 or more.',
  }),
  sig('pf-drawdown', PF, 'risk', 'drawdown', (m) => over(-m.value, 0.1, 0.35), {
    method: 'Deepest fall from a peak in the period, 10% or more.',
  }),
  sig(
    'pf-risk-share',
    PF,
    'risk',
    'riskShare',
    (m, f) => (pp(f, 'riskShare') >= 0.08 ? over(m.value, 0.25, 0.6) : 0),
    {
      method: 'One holding is 25% or more of variance and 8 points above its weight.',
      levels: ['intermediate', 'advanced'],
    },
  ),
  sig(
    'pf-top-five',
    PF,
    'concentration',
    'topFive',
    /* Only where no single holding already says it, and with enough holdings to mean something. */
    (m, f) => (!(f.topWeight?.value >= 0.25) ? over(m.value, 0.7, 0.95) : 0),
    {
      method: 'Five largest of ten or more holdings, 70% or more of invested value.',
      levels: ['intermediate', 'advanced'],
    },
  ),
  sig('pf-strays', PF, 'benchmark', 'trackingError', (m) => over(m.value, 0.1, 0.25), {
    method: 'Annualized standard deviation of daily return less the benchmark’s, 10% or more.',
    levels: ['intermediate', 'advanced'],
  }),
  sig('pf-fund-overlap', PF, 'overlap', 'funds', (m) => (m.value >= 2 ? 0.4 : 0), {
    method: 'Two or more funds are held, so they may own the same shares. Overlap is not known.',
    coverage: 0,
  }),
  sig('pf-cash', PF, 'allocation', 'cashShare', (m) => over(m.value, 0.2, 0.6), {
    method: 'Cash as a share of the account, 20% or more.',
    levels: ['foundational', 'intermediate'],
  }),
  sig('pf-one-class', PF, 'allocation', 'assetClasses', (m) => (m.value === 1 ? 0.5 : 0), {
    method: 'Every holding is in one asset class.',
  }),

  sig(
    'co-growth-faster',
    CO,
    'growth',
    'revenueGrowth',
    (m, f) => over(pp(f, 'revenueGrowth'), 5, 30),
    { method: 'Latest revenue growth, 5 points or more above the five-year average rate.' },
  ),
  sig(
    'co-growth-slower',
    CO,
    'growth',
    'revenueGrowth',
    (m, f) => over(-pp(f, 'revenueGrowth'), 5, 30),
    { method: 'Latest revenue growth, 5 points or more below the five-year average rate.' },
  ),
  sig(
    'co-margin-down',
    CO,
    'profitability',
    'operatingMargin',
    (m, f) => over(-pp(f, 'operatingMargin'), 3, 15),
    { method: 'Trailing operating margin, 3 points or more below its five-year average.' },
  ),
  sig(
    'co-margin-up',
    CO,
    'profitability',
    'operatingMargin',
    (m, f) => over(pp(f, 'operatingMargin'), 3, 15),
    { method: 'Trailing operating margin, 3 points or more above its five-year average.' },
  ),
  sig('co-earnings-down', CO, 'growth', 'earningsGrowth', (m) => over(-m.value, 10, 60), {
    method: 'Trailing earnings per share, 10% or more below a year earlier.',
  }),
  sig('co-earnings-up', CO, 'growth', 'earningsGrowth', (m) => over(m.value, 20, 100), {
    method: 'Trailing earnings per share, 20% or more above a year earlier.',
  }),
  sig(
    'co-premium',
    CO,
    'valuation',
    'peRatio',
    (m) => (m.compare > 0 ? over(m.value / m.compare, 1.25, 2.5) : 0),
    { method: 'P/E at least 1.25 times the median of three or more peers.', coverage: 0.75 },
  ),
  sig(
    'co-discount',
    CO,
    'valuation',
    'peRatio',
    (m) => (m.compare > 0 && m.value > 0 ? over(m.compare / m.value, 1.25, 2.5) : 0),
    { method: 'P/E no more than 0.8 times the median of three or more peers.', coverage: 0.75 },
  ),
  sig('co-debt', CO, 'balance-sheet', 'debtToEquity', (m) => over(m.value, 1.5, 4), {
    method: 'Total debt at least 1.5 times shareholder equity in the latest quarter.',
  }),
  sig(
    'co-move',
    CO,
    'market-move',
    'dayMove',
    (m) => (m.compare > 0 ? over(Math.abs(m.value) / m.compare, 2, 4) : 0),
    {
      method: 'Today’s change is at least twice the stock’s own typical day (three months).',
      freshDays: 1,
      priority: 1.2,
    },
  ),

  sig(
    'rg-more-rules',
    ['regulation'],
    'activity',
    'ruleCount',
    (m) => (m.compare >= 10 ? over(m.value / m.compare, 1.25, 2) : 0),
    {
      method: 'Rules and proposed rules for a sector in 28 days, 25% or more above the 28 before.',
      freshDays: 14,
      coverage: 1,
    },
  ),
  sig(
    'at-shift',
    ['attention'],
    'activity',
    'attentionChange',
    (m) => over(Math.abs(m.value), 0.1, 0.5),
    {
      method: 'Article views in 28 complete days, 10% or more from the 28 before.',
      freshDays: 14,
      coverage: 1,
    },
  ),
  sig(
    'cs-slower',
    ['consumer'],
    'demand',
    'retailGrowth',
    (m) => over(m.compare - m.value, 0.5, 3),
    {
      method: 'Annual retail sales growth, 0.5 points or more below the month before.',
      freshDays: 90,
    },
  ),
  sig(
    'gr-rise',
    ['georisk', 'country'],
    'activity',
    'riskIndexChange',
    (m) => (m.value > 0 ? 0.6 : 0),
    {
      method: 'The largest monthly rise in the index on the page, or the open country’s.',
      freshDays: 75,
    },
  ),
  sig('gr-conflict', ['georisk'], 'activity', 'deathsChange', (m) => over(m.value, 0.25, 2), {
    method: 'Recorded deaths over 12 months, 25% or more above the 12 before (100 or more).',
    freshDays: 180,
  }),
  sig(
    'cf-opposed',
    ['campaign'],
    'activity',
    'opposeSpending',
    (m) => (m.compare > 0 ? over(m.value / m.compare, 1.1, 2) : 0),
    {
      method: 'Outside spending against members exceeds spending for them by 10% or more.',
      levels: ['intermediate', 'advanced'],
    },
  ),
  sig(
    'in-more-holders',
    ['institutions'],
    'activity',
    'holders',
    (m) => (m.compare >= 20 ? over(m.value / m.compare, 1.1, 1.5) : 0),
    {
      method: 'Managers reporting a holding, 10% or more above the quarter before (20 or more).',
      freshDays: 200,
      coverage: 1,
    },
  ),
];
export const SIGNAL = Object.fromEntries(SIGNALS.map((s) => [s.id, s]));

/**
 * The figures a page registered, checked. One figure is
 *   { value, compare?, entity?: { type, id, name }, period?, asOf?, coverage? }
 */
export function cleanMetrics(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, [lo, hi]] of Object.entries(METRICS)) {
    const m = raw[id];
    if (!m || typeof m !== 'object' || m.value == null) continue;
    const value = Number(m.value);
    if (!Number.isFinite(value) || value < lo || value > hi) continue;
    const compare = m.compare == null ? null : Number(m.compare);
    const cover = m.coverage == null ? 1 : Number(m.coverage);
    out[id] = {
      value,
      compare: Number.isFinite(compare) ? compare : null,
      coverage: Number.isFinite(cover) ? Math.max(0, Math.min(1, cover)) : 0,
      period: m.period ? String(m.period).slice(0, 40) : null,
      /* 'actual': the account's own recorded values. 'replay': today's holdings over past prices. */
      basis: BASES.has(m.basis) ? m.basis : null,
      asOf: /^\d{4}-\d{2}(-\d{2})?/.test(String(m.asOf || '')) ? String(m.asOf).slice(0, 10) : null,
      entity:
        m.entity && m.entity.name
          ? {
              type: String(m.entity.type || ''),
              id: String(m.entity.id || ''),
              name: m.entity.name,
              ...(TICKER.test(m.entity.ticker || '') ? { ticker: m.entity.ticker } : {}),
            }
          : null,
    };
  }
  return out;
}

const NEEDS_COMPARE = new Set([
  'pf-risk-share',
  'co-growth-faster',
  'co-growth-slower',
  'co-margin-down',
  'co-margin-up',
  'co-premium',
  'co-discount',
  'co-move',
  'rg-more-rules',
  'cs-slower',
  'cf-opposed',
  'in-more-holders',
]);

/**
 * The findings on this page, most material first.
 *
 * @param {{ family: string, metrics: object, level?: string, now?: number }} p
 * @returns {{ active: object[], rejected: { id, reason }[] }}  a signal is
 *   { id, family, entity, category, metricIds, observed, comparison, period, asOf, freshness,
 *     coverage, levels, materiality, priority, method }
 */
export function detectSignals({ family, metrics = {}, level = null, now = Date.now() }) {
  const active = [];
  const rejected = [];
  for (const s of SIGNALS) {
    if (!s.families.includes(family)) continue;
    const no = (reason) => rejected.push({ id: s.id, reason });
    const m = metrics[s.metrics[0]];
    if (!m) {
      no('no_data');
      continue;
    }
    if (NEEDS_COMPARE.has(s.id) && m.compare == null) {
      no('no_comparison');
      continue;
    }
    if (m.coverage < s.coverage) {
      no('low_coverage');
      continue;
    }
    const age = m.asOf ? (now - Date.parse(m.asOf)) / DAY : null;
    if (s.freshDays != null && (age == null || age > s.freshDays)) {
      no(age == null ? 'no_date' : 'stale');
      continue;
    }
    if (level && !s.levels.includes(level)) {
      no('level');
      continue;
    }
    const materiality = s.rule(m, metrics);
    if (!(materiality > 0)) {
      no('not_material');
      continue;
    }
    active.push({
      id: s.id,
      kind: s.kind,
      family,
      entity: m.entity,
      category: s.category,
      metricIds: s.metrics,
      observed: m.value,
      comparison: m.compare,
      period: m.period,
      basis: m.basis,
      asOf: m.asOf,
      freshness: s.freshDays && age != null ? 1 - Math.max(0, age) / s.freshDays : 1,
      coverage: m.coverage,
      levels: s.levels,
      materiality,
      priority: s.priority,
      method: s.method,
    });
  }
  active.sort((a, b) => b.materiality * b.priority - a.materiality * a.priority);
  return { active, rejected };
}

/** The word a question uses for a sector, or null when the portfolio reader has none for it. */
export const sectorWord = (name) => SONAR_SECTORS[String(name || '').trim()] || null;
