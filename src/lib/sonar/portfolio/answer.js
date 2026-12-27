/**
 * The portfolio answer (Dec 27 2026): authorized inputs in, one validated payload out.
 *
 * Every sentence is assembled from calculated figures; there is no model call, so no number,
 * correlation or conclusion can be invented. The same payload draws the widget and the full
 * workspace. Pure: run-server.js loads the inputs, the tests pass synthetic ones.
 */
import { UNCLASSIFIED, allocation, snapshot } from '../../portfolio-research/model.js';
import {
  METHODS,
  MIN_OBS,
  attribution,
  benchmarkFits,
  benchmarkStudy,
  candidateStats,
  replayAllocations,
  riskStudy,
  thin,
} from './analytics.js';
import { PORTFOLIO_SOURCES, benchmarkLabel, contextLabel } from './context.js';
import { readParams } from './intent.js';
import { rebalance, shock } from './rebalance.js';
import { SCENARIO, analysesFor } from './scenarios.js';
import {
  attachCandidates,
  candidatePool,
  diagnose,
  pickStrategies,
  starterLimits,
} from './strategies.js';
import { selectComponents } from './components.js';

export const PORTFOLIO_VERSION = 'portfolio-v1';
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
/* Rounded from the decimal value, so 0.285 never prints as 28%. */
const fix = (x, d) => (Math.round(x * 100 * 10 ** d + 1e-7) / 10 ** d).toFixed(d);
const pct = (x, d = 1) => (isNum(x) ? `${fix(x, d)}%` : 'N/A');
const sgn = (x, d = 1) => (isNum(x) ? `${x > 0 ? '+' : ''}${(x * 100).toFixed(d)}%` : 'N/A');
const points = (x) => (isNum(x) ? `${Math.abs(x * 100).toFixed(1)} percentage points` : 'N/A');
const day = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'an unknown date';
const list = (xs) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
const PERIOD_WORDS = {
  '1M': 'one month',
  '3M': 'three months',
  '6M': 'six months',
  YTD: 'this year',
  '1Y': 'one year',
  ALL: 'the full history',
};

/* ── one valuation date ────────────────────────────────────────────────── */

/**
 * Value every holding at its last close on or before one shared date. The saved price is used
 * only where no close exists, and then the snapshot is marked mixed: dollar amounts are
 * withheld, because stale prices give wrong trade sizes.
 */
export function valueHoldings(positions, closes, benchmarkCloses = []) {
  const lastOf = (t) => closes[t]?.at(-1)?.date || null;
  const dates = positions
    .map((p) => lastOf(p.ticker))
    .filter(Boolean)
    .sort();
  const asOf = dates[0] || null;
  const stale = [];
  const out = positions.map((p) => {
    const c = asOf ? (closes[p.ticker] || []).filter((x) => x.date <= asOf).at(-1) : null;
    if (c && p.quantity > 0)
      return {
        ...p,
        savedPrice: p.price,
        savedAt: p.asOf,
        price: c.close,
        value: p.quantity * c.close,
        asOf: c.date,
        repriced: true,
      };
    stale.push(p.ticker || p.name);
    return { ...p, savedPrice: p.price, savedAt: p.asOf, repriced: false };
  });
  const saved =
    positions
      .map((p) => p.asOf)
      .filter(Boolean)
      .sort()[0] || null;
  /* A benchmark that runs well past the shared date means a holding stopped trading or its
     feed is behind. */
  const benchTo = benchmarkCloses.at(-1)?.date || null;
  const lagDays =
    asOf && benchTo ? Math.round((Date.parse(benchTo) - Date.parse(asOf)) / 86400000) : 0;
  const behind =
    lagDays > 7 ? positions.filter((p) => lastOf(p.ticker) === asOf).map((p) => p.ticker) : [];
  return {
    positions: out.sort((a, b) => b.value - a.value),
    asOf,
    saved,
    stale,
    behind,
    aligned: Boolean(asOf) && !stale.length && !behind.length,
  };
}

const classOf = (p) => {
  const t = `${p.type || ''} ${p.sector || ''}`.toLowerCase();
  if (/bond|fixed|debt/.test(t)) return ['bond', 'Bonds'];
  if (/etf|fund/.test(t)) return ['fund', 'Funds'];
  if (/crypto/.test(t)) return ['crypto', 'Crypto'];
  if (/option|derivative/.test(t)) return ['option', 'Options'];
  return ['stock', 'Stocks'];
};
const BOND_FUND = /^(AGG|BND|IEF|TLT|SHY|LQD|HYG|MUB|BIL|SGOV|VCIT|VCSH|BNDX|TIP|GOVT)$/;

/* ── the answer ────────────────────────────────────────────────────────── */

/**
 * @param {object} input
 *   question, intent (portfolioIntent), readAt
 *   book: { source, positions, cash, points: [{day,value}]|null, trades|null, pointsNote }
 *   closes: { TICKER: [{date, close}] } for holdings, benchmarks and any candidate funds
 *   access: { risk: boolean } whether the plan includes holdings-level risk (Quant Lab)
 *   fundHoldings: { FUND: { reportDate, rows: [{ticker, pct}] } }, loaded for overlap
 *   previousFocus: ticker the last answer was about
 *   previousStrategies: ids of the strategies the last answer showed
 */
export function buildPortfolioAnswer(input) {
  const {
    question,
    intent,
    book,
    closes,
    access = { risk: false },
    fundHoldings = {},
    readAt = null,
  } = input;
  const src = PORTFOLIO_SOURCES[book.source];
  const context = {
    source: book.source,
    label: src.label,
    simulated: src.simulated,
    benchmark: intent.benchmark,
    benchmarkLabel: benchmarkLabel(intent.benchmark),
    period: intent.period,
    readAt,
  };
  const val = valueHoldings(book.positions, closes, closes[intent.benchmark]);
  const positions = val.positions;
  const snap = snapshot(positions, book.cash);
  const sectorsAll = allocation(positions, 'sector').rows.map((g) => ({
    sector: g.key,
    weight: g.weight,
    count: g.count,
    holdings: g.holdings,
  }));
  const classMap = new Map();
  for (const p of positions) {
    const [id, label] = BOND_FUND.test(p.ticker || '') ? ['bond', 'Bond funds'] : classOf(p);
    const c = classMap.get(id) || { id, label, value: 0 };
    c.value += p.value;
    classMap.set(id, c);
  }
  if (snap.cash > 0) classMap.set('cash', { id: 'cash', label: 'Cash', value: snap.cash });
  const classes = [...classMap.values()]
    .map((c) => ({ ...c, weight: c.value / snap.total }))
    .sort((a, b) => b.value - a.value);

  const names = Object.fromEntries(positions.map((p) => [p.ticker, p.name || '']));
  const tickers = positions.map((p) => p.ticker).filter(Boolean);
  const params = readParams(question, { tickers, names });
  const focus =
    params.ticker ||
    (params.thisPosition ? input.previousFocus || snap.largest?.ticker : null) ||
    null;
  const needs = new Set(analysesFor(intent.scenarios));
  const lead = SCENARIO[intent.primary];

  /* Benchmark: the account's own series when it has no hidden cash flows (mock); otherwise
     today's weights replayed, which is labelled as such everywhere. */
  const flows = book.source !== 'mock';
  const accountStudy =
    !flows && book.points
      ? benchmarkStudy(book.points, closes[intent.benchmark], intent.period)
      : null;
  const holdings = positions
    .filter((p) => p.ticker && p.quantity > 0)
    .map((p) => ({ ticker: p.ticker, quantity: p.quantity }));
  const series = Object.fromEntries(holdings.map((h) => [h.ticker, closes[h.ticker] || []]));
  const bench = closes[intent.benchmark] || [];
  const risk = !access.risk
    ? { status: 'plan' }
    : holdings.length <= 30
      ? riskStudy({ holdings, cash: snap.cash, series, benchmark: bench })
      : { status: 'none', reason: 'more than 30 holdings' };
  const study =
    accountStudy?.status && accountStudy.status !== 'none'
      ? { ...accountStudy, basis: 'account' }
      : null;
  const ok = study?.status === 'ok' ? study : null;

  const isFund = (p) => BOND_FUND.test(p.ticker || '') || ['fund', 'bond'].includes(classOf(p)[0]);
  const d = diagnose({
    snap,
    sectors: sectorsAll,
    risk,
    study: ok,
    classes,
    companies: positions
      .filter((p) => !isFund(p))
      .map((p) => ({ ticker: p.ticker || p.name, weight: p.value / snap.invested })),
    funds: positions.filter(isFund).map((p) => p.ticker),
  });
  const limits = starterLimits(d);
  const wantsStrategies =
    needs.has('candidates') ||
    intent.scenarios.some((s) =>
      [
        'rebalancing',
        'sector_concentration',
        'position_concentration',
        'geography',
        'income',
        'asset_class',
      ].includes(s),
    );
  let strategies = wantsStrategies
    ? pickStrategies(d, {
        objective: intent.objective,
        held: tickers,
        only: intent.primary === 'strategy_history' ? input.previousStrategies || [] : [],
      })
    : [];
  const measured =
    access.risk && strategies.length
      ? candidatePool(strategies, d, tickers)
          .filter((t) => closes[t]?.length)
          .map((t) =>
            candidateStats({
              candidate: t,
              holdings,
              cash: snap.cash,
              series: { ...series, [t]: closes[t] },
              benchmark: bench,
            }),
          )
          .filter(Boolean)
          .map((m) => ({
            ...m,
            overlap: fundOverlap(fundHoldings[m.ticker], positions, snap.invested),
          }))
      : [];
  strategies = attachCandidates(strategies, measured);

  /* The book the scenario builder works on: weights of invested value. */
  const betas =
    risk.status === 'ok' ? Object.fromEntries(risk.holdings.map((h) => [h.ticker, h.beta])) : {};
  const cashShare = snap.invested > 0 ? snap.cash / snap.invested : 0;
  const bookRows = positions.map((p) => ({
    ticker: p.ticker || p.name,
    sector: p.sector || UNCLASSIFIED,
    weight: p.value / snap.invested,
  }));
  const wBook = { holdings: bookRows, cash: cashShare };

  /* What the question itself asks to change. */
  const asked = {};
  if (params.target != null && focus) asked.targets = { [focus]: params.target };
  else if (params.target != null && params.sector)
    asked.sectorCaps = { [params.sector]: params.target };
  else if (params.target != null) asked.maxPosition = params.target;
  const scenarioRules =
    Object.keys(asked).length > 0
      ? { ...asked, to: 'cash' }
      : {
          ...(d.topSectorWeight >= 0.35 ? { sectorCaps: { [d.topSector]: limits.sector } } : {}),
          ...(limits.position && d.largest?.weight > limits.position
            ? { maxPosition: limits.position }
            : {}),
          to: 'cash',
        };
  const scenario = intent.scenarios.includes('rebalancing')
    ? {
        asked: Object.keys(asked).length > 0,
        rules: scenarioRules,
        result: rebalance(wBook, scenarioRules),
      }
    : null;

  /* Current weights against each strategy's illustrative weights, on the same days. */
  let comparison = null;
  if (needs.has('compare'))
    comparison = !access.risk
      ? { status: 'plan' }
      : compareStrategies({ strategies, wBook, series, closes, benchmark: bench });

  const wantsStress = intent.scenarios.some((s) => s === 'stress_test' || s === 'macro');
  const shockSector =
    params.sector && sectorsAll.some((s) => s.sector === params.sector) ? params.sector : null;
  const size = params.shock ?? 0.2;
  const marketShock =
    !shockSector && Object.keys(betas).length > 0 && !(params.sector && !shockSector);
  const stress = wantsStress
    ? shockSector || (!marketShock && d.topSector)
      ? {
          ...shock({ ...wBook, kind: 'sector', sector: shockSector || d.topSector, size }),
          assumed: params.shock == null,
        }
      : marketShock
        ? { ...shock({ ...wBook, kind: 'market', size, betas }), assumed: params.shock == null }
        : null
    : null;

  const attr =
    needs.has('attribution') && book.source === 'mock' && study
      ? attribution({
          trades: book.trades,
          closes,
          from: study.from,
          to: study.to,
          startValue: book.points?.find((p) => p.day === study.from)?.value,
        })
      : null;
  const fits =
    needs.has('fits') && !flows && book.points
      ? benchmarkFits(
          book.points,
          Object.fromEntries(
            ['SPY', 'QQQ', 'IWM', 'DIA']
              .filter((b) => closes[b]?.length)
              .map((b) => [b, closes[b]]),
          ),
          intent.period,
        )
      : null;
  const overlap = needs.has('overlap')
    ? holdingOverlap(positions, fundHoldings, snap.invested)
    : null;

  const payload = {
    version: PORTFOLIO_VERSION,
    status: 'ok',
    question,
    scenario: {
      primary: intent.primary,
      label: lead.label,
      also: intent.scenarios.filter((s) => s !== intent.primary).map((s) => SCENARIO[s].label),
      support: lead.support,
    },
    context: { ...context, holdings: snap.count, text: contextLabel(context) },
    focus: focus || d.largest?.ticker || snap.largest?.ticker || null,
    totals: {
      invested: snap.invested,
      cash: snap.cash,
      total: snap.total,
      gainOnCostPct: snap.gainOnCostPct,
    },
    concentration: {
      basis: 'Share of invested value',
      holdings: bookRows.map((x, i) => ({ ...x, name: positions[i].name || null })).slice(0, 12),
      sectors: sectorsAll,
      classes,
      top3:
        snap.invested > 0
          ? positions.slice(0, 3).reduce((s, p) => s + p.value, 0) / snap.invested
          : null,
      top5: snap.top5,
      effective: snap.effectiveHoldings,
      hhi: snap.effectiveHoldings ? 1 / snap.effectiveHoldings : null,
    },
    study: study
      ? { ...study, series: thin(study.series), rolling: thin(study.rolling || []) }
      : null,
    risk,
    strategies,
    comparison,
    scenarioResult: scenario,
    stress,
    attribution: attr,
    fits,
    overlap,
    book: {
      ...wBook,
      invested: val.aligned ? snap.invested : null,
      limits,
      topSector: d.topSector,
    },
    freshness: freshness({ val, study, risk, book, readAt }),
    upgrade: access.risk
      ? null
      : {
          text: 'Holding-level risk, correlations between holdings and historical scenario tests are part of the Advanced plan.',
          href: '/pricing#plans',
        },
  };
  const { shown, omitted } = selectComponents(payload, [
    ...intent.scenarios.flatMap((s) => SCENARIO[s].components),
    ...(strategies.length ? ['strategies'] : []),
    'candidates',
    'freshness',
  ]);
  payload.components = shown;
  payload.omitted = omitted;
  payload.metrics = metricsFor(payload, d);
  Object.assign(payload, words(payload, d, params, focus, intent));
  payload.limitations = limitationsFor(payload, lead, intent, flows);
  payload.actions = actionsFor(payload, d, intent);
  payload.evidence = evidenceFor(payload, val);
  return payload;
}

/** Share of a fund already held directly, and of the portfolio it duplicates. */
function fundOverlap(fund, positions, invested) {
  if (!fund?.rows?.length) return null;
  const w = new Map();
  for (const r of fund.rows) if (r.ticker) w.set(r.ticker, (w.get(r.ticker) || 0) + r.pct / 100);
  let inFund = 0;
  let shared = 0;
  const names = [];
  for (const p of positions) {
    const f = w.get(p.ticker);
    if (!f) continue;
    inFund += f;
    shared += Math.min(f, p.value / invested);
    names.push(p.ticker);
  }
  return { inFund, shared, names, reportDate: fund.reportDate };
}

function holdingOverlap(positions, fundHoldings, invested) {
  const funds = positions.filter((p) => classOf(p)[0] === 'fund' || fundHoldings[p.ticker]);
  if (!funds.length) return { funds: 0, rows: [], missing: [] };
  const rows = [];
  const missing = [];
  const maps = new Map();
  for (const f of funds) {
    const h = fundHoldings[f.ticker];
    if (!h?.rows?.length) missing.push(f.ticker);
    else
      maps.set(
        f.ticker,
        new Map(h.rows.filter((r) => r.ticker).map((r) => [r.ticker, r.pct / 100])),
      );
  }
  const ids = [...maps.keys()];
  for (let i = 0; i < ids.length; i += 1) {
    const a = maps.get(ids[i]);
    for (let j = i + 1; j < ids.length; j += 1) {
      const b = maps.get(ids[j]);
      let s = 0;
      for (const [t, w] of a) if (b.has(t)) s += Math.min(w, b.get(t));
      rows.push({
        a: ids[i],
        b: ids[j],
        kind: 'fund',
        share: s,
        reportDate: fundHoldings[ids[i]].reportDate,
      });
    }
    const direct = positions.filter((p) => a.has(p.ticker));
    if (direct.length)
      rows.push({
        a: ids[i],
        b: list(direct.slice(0, 4).map((p) => p.ticker)),
        kind: 'stock',
        share: direct.reduce((s, p) => s + a.get(p.ticker), 0),
        reportDate: fundHoldings[ids[i]].reportDate,
      });
  }
  /* Look-through: each stock's direct weight plus its weight inside the funds. */
  const through = new Map();
  for (const p of positions) {
    const w = p.value / invested;
    if (maps.has(p.ticker))
      for (const [t, x] of maps.get(p.ticker)) through.set(t, (through.get(t) || 0) + w * x);
    else if (!funds.includes(p)) through.set(p.ticker, (through.get(p.ticker) || 0) + w);
  }
  return {
    funds: funds.length,
    rows: rows.sort((x, y) => y.share - x.share).slice(0, 10),
    missing,
    lookThrough: [...through]
      .map(([ticker, weight]) => ({ ticker, weight }))
      .sort((x, y) => y.weight - x.weight)
      .slice(0, 8),
  };
}

function compareStrategies({ strategies, wBook, series, closes, benchmark }) {
  const scale = 1 + wBook.cash; // weights of invested value to weights of the account
  const sets = [
    {
      id: 'current',
      label: 'Your weights today',
      weights: Object.fromEntries(wBook.holdings.map((h) => [h.ticker, h.weight / scale])),
    },
  ];
  const rows = [];
  for (const s of strategies) {
    const to = s.candidates.length
      ? s.candidates.map((c) => ({ ticker: c.ticker, label: c.name, sector: 'Funds', share: 1 }))
      : 'holdings';
    const res = rebalance(wBook, { ...s.rules, to });
    if (!res.ok) continue;
    const w = Object.fromEntries(
      res.rows.filter((x) => x.proposed > 0).map((x) => [x.ticker, x.proposed / scale]),
    );
    sets.push({ id: s.id, label: s.name, weights: w });
    rows.push({ id: s.id, turnover: res.turnover, funds: s.candidates.map((c) => c.ticker) });
  }
  if (sets.length < 2) return { status: 'none', reason: 'no scenario to compare' };
  const all = { ...series };
  for (const s of sets) for (const t of Object.keys(s.weights)) all[t] = all[t] || closes[t] || [];
  const out = replayAllocations({ sets, series: all, benchmark });
  if (out.status !== 'ok') return out;
  return {
    ...out,
    rows: out.rows.map((x) => ({ ...x, ...(rows.find((y) => y.id === x.id) || { turnover: 0 }) })),
    method: METHODS.replay,
  };
}

/* ── words ─────────────────────────────────────────────────────────────── */

function metricsFor(p, d) {
  const s = p.study?.status === 'ok' ? p.study : null;
  const m = [];
  const add = (id, label, value, text, sub, basis) =>
    value != null && m.push({ id, label, value, text, sub, basis });
  if (p.study)
    add(
      'return',
      `${p.context.period} return`,
      p.study.portfolioReturn,
      sgn(p.study.portfolioReturn),
      `${p.context.benchmark} ${sgn(p.study.benchmarkReturn)}`,
      METHODS.return,
    );
  if (s) {
    add(
      'correlation',
      'Correlation',
      s.correlation,
      s.correlation.toFixed(2),
      `with ${p.context.benchmark}, ${s.observations} days`,
      METHODS.correlation,
    );
    add('beta', 'Beta', s.beta, s.beta.toFixed(2), `to ${p.context.benchmark}`, METHODS.beta);
    add(
      'volatility',
      'Volatility',
      s.volatility,
      pct(s.volatility),
      `${p.context.benchmark} ${pct(s.benchmarkVolatility)}`,
      METHODS.volatility,
    );
    add(
      'trackingError',
      'Tracking error',
      s.trackingError,
      pct(s.trackingError),
      'annualized',
      METHODS.trackingError,
    );
    add(
      'drawdown',
      'Largest fall',
      s.maxDrawdown,
      pct(s.maxDrawdown),
      `${p.context.benchmark} ${pct(s.benchmarkMaxDrawdown)}`,
      METHODS.drawdown,
    );
  } else if (p.risk.status === 'ok') {
    add(
      'correlation',
      'Correlation',
      p.risk.correlation,
      p.risk.correlation?.toFixed(2),
      `today’s weights, ${p.risk.observations} days`,
      METHODS.correlation,
    );
    add('beta', 'Beta', p.risk.beta, p.risk.beta?.toFixed(2), 'today’s weights', METHODS.beta);
    add(
      'volatility',
      'Volatility',
      p.risk.volatility,
      pct(p.risk.volatility),
      'today’s weights',
      METHODS.volatility,
    );
  }
  add(
    'largest',
    d.largest ? 'Largest company' : 'Largest fund',
    (d.largest || d.largestHolding)?.weight,
    pct((d.largest || d.largestHolding)?.weight),
    (d.largest || d.largestHolding)?.ticker,
    p.concentration.basis,
  );
  if (d.topSector)
    add(
      'sector',
      'Top sector',
      d.topSectorWeight,
      pct(d.topSectorWeight),
      d.topSector,
      p.concentration.basis,
    );
  add(
    'effective',
    'Effective holdings',
    d.effective,
    d.effective?.toFixed(1),
    `of ${d.count} held`,
    METHODS.effective,
  );
  if (p.risk.status === 'ok')
    add(
      'var95',
      'One-day 95% VaR',
      p.risk.valueAtRisk95,
      pct(p.risk.valueAtRisk95),
      'history only',
      METHODS.var95,
    );
  /* The four that matter most to this question first. */
  const first = {
    diversification: ['correlation', 'beta', 'sector', 'largest'],
    benchmark: ['return', 'correlation', 'beta', 'trackingError'],
    attribution: ['return', 'beta', 'largest', 'sector'],
    drawdown: ['drawdown', 'volatility', 'return', 'beta'],
    risk_contribution: ['volatility', 'beta', 'var95', 'effective'],
    correlation: ['correlation', 'beta', 'volatility', 'effective'],
    factor: ['beta', 'correlation', 'volatility', 'sector'],
    benchmark_suitability: ['correlation', 'beta', 'trackingError', 'return'],
  }[p.scenario.primary] || ['largest', 'sector', 'effective', 'beta'];
  return [...m].sort((a, b) => (first.indexOf(a.id) + 1 || 99) - (first.indexOf(b.id) + 1 || 99));
}

function similarity(p) {
  const s = p.study;
  if (!s) return null;
  const B = p.context.benchmark;
  if (s.status !== 'ok')
    return `Only ${s.observations} shared trading days are recorded, too few to measure how closely the portfolio follows ${B}.`;
  const how =
    s.correlation >= 0.85
      ? `closely follows ${B} day to day`
      : s.correlation >= 0.6
        ? `often moves the same way as ${B}`
        : s.correlation >= 0.3
          ? `follows ${B} only loosely`
          : `has little day-to-day link with ${B}`;
  const swing =
    s.beta >= 1.15
      ? `but its swings are larger (beta ${s.beta.toFixed(2)})`
      : s.beta <= 0.85
        ? `with smaller swings (beta ${s.beta.toFixed(2)})`
        : `with swings of about the same size (beta ${s.beta.toFixed(2)})`;
  const gap = s.activeReturn;
  const ret = `Over ${s.observations} trading days it returned ${sgn(s.portfolioReturn)} against ${sgn(s.benchmarkReturn)}${Math.abs(gap) >= 0.0005 ? `, ${points(gap)} ${gap < 0 ? 'behind' : 'ahead'}` : ''}.`;
  return `Your portfolio ${how} (correlation ${s.correlation.toFixed(2)}), ${swing}. ${ret}`;
}

function concentrationLine(d) {
  if (d.fundShare > 0.9)
    return `${d.count === 1 ? 'One fund is' : `${d.count} funds are`} all of it. Each fund holds many companies, so a large fund weight is not single-company risk.`;
  const bits = [];
  if (d.topSector) bits.push([d.topSectorWeight, `${d.topSector} is ${pct(d.topSectorWeight)}`]);
  if (d.largest?.ticker)
    bits.push([d.largest.weight, `${d.largest.ticker} is ${pct(d.largest.weight)}`]);
  bits.sort((a, b) => b[0] - a[0]);
  if (d.count > 5) bits.push([0, `the top five holdings are ${pct(d.top5)}`]);
  const line = bits.length ? `${list(bits.map((b) => b[1]))} of invested value.` : '';
  const eff =
    d.fundShare < 0.2 && d.effective && d.effective < d.count * 0.8
      ? ` By weight, ${d.count} holdings are worth about ${d.effective.toFixed(1)} equal ones.`
      : '';
  const cash =
    d.cash >= 0.4 ? ` Cash is ${pct(d.cash)} of the account, which already limits its swings.` : '';
  return `${line}${eff}${cash}`.trim();
}
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function words(p, d, params, focus, intent) {
  const sim = similarity(p);
  const conc = cap1(concentrationLine(d));
  const concentrated = d.topSectorWeight >= 0.4 || d.largest?.weight >= 0.2;
  const s = p.study?.status === 'ok' ? p.study : null;
  const B = p.context.benchmark;
  const goals =
    'Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.';
  let headline;
  const out = [];
  switch (intent.primary) {
    case 'diversification':
    case 'construction': {
      const mirrored = /\bmirror|\btrack|\bfollow|\bsame as\b/i.test(p.question);
      headline = concentrated
        ? s && s.correlation >= 0.6 && s.beta >= 1.15
          ? `It moves with ${B}, but the bigger issue is concentration`
          : `The main risk here is concentration${d.topSector && d.topSectorWeight >= 0.4 ? ` in ${d.topSector}` : ` in ${d.largest.ticker}`}`
        : d.fundShare > 0.9
          ? 'Built from broad funds, so the asset mix matters more than any one holding'
          : 'Already spread fairly widely across holdings and sectors';
      if (sim && (mirrored || s)) out.push(sim);
      if (conc) out.push(conc);
      if (d.topSectorWeight >= 0.4 && d.topSectorCount > 1)
        out.push(
          'Owning several companies that depend on the same conditions adds names, not independent risks.',
        );
      out.push(goals);
      break;
    }
    case 'benchmark':
      headline = !p.study
        ? `No comparable history against ${B}`
        : s
          ? s.correlation >= 0.85
            ? `Close to ${B} in direction${s.beta >= 1.15 ? ', larger in size' : ''}`
            : s.correlation >= 0.6
              ? `Similar direction to ${B}, not a mirror`
              : `Not very similar to ${B}`
          : `Too little history to compare with ${B}`;
      if (sim) out.push(sim);
      if (s)
        out.push(
          `Correlation says how often they move together, beta how far. A straight line on ${B} explains ${pct(s.r2, 0)} of the daily variation; tracking error is ${pct(s.trackingError)} a year.`,
        );
      break;
    case 'benchmark_suitability': {
      const f = p.fits;
      headline =
        f?.length > 1
          ? `${benchmarkLabel(f[0].symbol)} fits this portfolio best`
          : 'Benchmarks cannot be compared yet';
      if (f?.length > 1) {
        out.push(
          `It explains ${pct(f[0].r2, 0)} of daily variation, against ${pct(f[1].r2, 0)} for ${f[1].symbol}${f[0].r2 - f[1].r2 < 0.03 ? ', too close to call a clear winner' : ''}.`,
        );
        out.push(
          'The best statistical fit is not always the right yardstick. If your goal is to beat the broad market, compare with the broad market.',
        );
      }
      break;
    }
    case 'attribution': {
      const a = p.attribution;
      const gap = p.study?.activeReturn;
      headline = a?.rows?.length
        ? `${a.rows[0].contribution < 0 ? a.rows[0].ticker : a.rows.at(-1).ticker} mattered most over ${PERIOD_WORDS[p.context.period]}`
        : 'Contribution by holding is not available';
      const premise = /under-?perform|\btrail|\blag|behind/i.test(p.question) && gap > 0.0005;
      if (premise) out.push(`It did not trail ${B} over ${PERIOD_WORDS[p.context.period]}.`);
      if (p.study)
        out.push(
          `The portfolio returned ${sgn(p.study.portfolioReturn)} against ${sgn(p.study.benchmarkReturn)} for ${B}${isNum(gap) ? `, ${points(gap)} ${gap < 0 ? 'behind' : 'ahead'}` : ''}.`,
        );
      if (a?.rows?.length) {
        const neg = a.rows.filter((x) => x.contribution < 0).slice(0, 3);
        const pos = [...a.rows]
          .reverse()
          .filter((x) => x.contribution > 0)
          .slice(0, 2);
        if (neg.length)
          out.push(
            `Largest detractors: ${list(neg.map((x) => `${x.ticker} (${sgn(x.contribution)})`))}.`,
          );
        if (pos.length)
          out.push(
            `Largest helpers: ${list(pos.map((x) => `${x.ticker} (${sgn(x.contribution)})`))}.`,
          );
        if (s?.beta && Math.abs(s.benchmarkReturn) >= 0.02)
          out.push(
            `A beta of ${s.beta.toFixed(2)} alone would put the portfolio near ${sgn(s.beta * s.benchmarkReturn)} for this ${B} move; the rest came from which companies you hold.`,
          );
        out.push('This shows where the gap came from, not why each share moved.');
      }
      break;
    }
    case 'risk_contribution': {
      const top =
        p.risk.status === 'ok'
          ? [...p.risk.holdings]
              .filter((h) => isNum(h.riskShare))
              .sort((a, b) => b.riskShare - a.riskShare)
          : [];
      headline = top.length
        ? `${top[0].ticker} carries ${pct(top[0].riskShare, 0)} of measured risk`
        : 'Risk by holding is not available';
      if (top.length) {
        out.push(
          `${top[0].ticker} is ${pct(top[0].weight, 0)} of the account but ${pct(top[0].riskShare, 0)} of its variance. ${
            top.length > 2
              ? `The top three holdings carry ${pct(
                  top.slice(0, 3).reduce((x, h) => x + h.riskShare, 0),
                  0,
                )}.`
              : ''
          }`,
        );
        const neg = top.filter((h) => h.riskShare < 0);
        if (neg.length) out.push(`${list(neg.map((h) => h.ticker))} offset risk over this window.`);
      }
      break;
    }
    case 'correlation':
      headline =
        p.risk.status === 'ok'
          ? `Your holdings average ${p.risk.averageCorrelation?.toFixed(2)} correlation with each other`
          : sim
            ? 'How the portfolio moves with its benchmark'
            : 'Correlations are not available';
      if (p.risk.status === 'ok' && p.risk.closest.length) {
        const [c] = p.risk.closest;
        const [l] = p.risk.least;
        out.push(
          `Closest pair: ${c.a} and ${c.b} (${c.c.toFixed(2)}). Least related: ${l.a} and ${l.b} (${l.c.toFixed(2)}).`,
        );
        out.push(
          'Pairs near 1 behave like one larger position. Correlations tend to rise in sell-offs.',
        );
      }
      if (sim) out.push(sim);
      break;
    case 'stress_test': {
      const t = p.stress;
      headline = t
        ? `${t.kind === 'sector' ? `A ${pct(t.size, 0)} fall in ${t.sector}` : `A ${pct(t.size, 0)} market fall`} would cost about ${pct(Math.abs(t.loss))} of the account`
        : 'This shock cannot be calculated';
      if (t) {
        out.push(
          `${t.rows[0] ? `${t.rows[0].ticker} is the largest part, at ${pct(Math.abs(t.rows[0].loss))}.` : ''} ${t.assumption}`.trim(),
        );
        if (t.assumed)
          out.push(
            `You did not give a size, so ${pct(t.size, 0)} is used as an illustration. It is not a forecast and has no probability attached.`,
          );
      }
      break;
    }
    case 'rebalancing': {
      const x = p.scenarioResult;
      if (!x?.result?.ok) {
        headline = 'That scenario does not add up';
        out.push(...(x?.result?.problems || []));
        break;
      }
      const cuts = x.result.rows.filter((r) => r.change < -0.0005);
      headline = cuts.length
        ? `${x.asked ? 'That change' : 'A starting scenario'} sells ${pct(x.result.turnover, 0)} of invested value`
        : 'Those limits are already met';
      if (cuts.length) {
        out.push(
          `${list([
            ...cuts
              .slice(0, 4)
              .map((r) => `${r.ticker} goes from ${pct(r.current)} to ${pct(r.proposed)}`),
            ...(cuts.length > 4 ? [`${cuts.length - 4} more are cut`] : []),
          ])}. The money goes to cash until you choose otherwise.`,
        );
        const sec = x.result.sectors.filter((g) => g.current - g.proposed > 0.005)[0];
        if (sec)
          out.push(
            `${sec.sector} moves from ${pct(sec.current, 0)} to ${pct(sec.proposed, 0)} in total.`,
          );
        if (!x.asked)
          out.push('The limits are illustrations, set from your own weights. Change them below.');
      }
      break;
    }
    case 'strategy_history':
    case 'optimization': {
      const c = p.comparison;
      headline =
        c?.status === 'ok'
          ? `${c.rows.length - 1} scenario${c.rows.length > 2 ? 's' : ''} replayed over ${c.observations} trading days`
          : 'The scenarios were not replayed';
      if (c?.status === 'ok') {
        const cur = c.rows[0];
        const calm = [...c.rows].sort((a, b) => a.volatility - b.volatility)[0];
        out.push(
          calm.id !== 'current'
            ? `${calm.label} had the lowest volatility, ${pct(calm.volatility)} against ${pct(cur.volatility)} for today’s weights, and returned ${sgn(calm.cumulative)} against ${sgn(cur.cumulative)}.`
            : `Today’s weights had the lowest volatility, ${pct(cur.volatility)}.`,
        );
        out.push(
          'These are hypothetical replays of fixed weights, not your account’s history. Today’s holdings were picked with hindsight, which flatters all of them.',
        );
      }
      break;
    }
    case 'etf_overlap': {
      const o = p.overlap;
      headline = o?.rows?.length
        ? `${o.rows[0].a} and ${o.rows[0].b} share ${pct(o.rows[0].share, 0)}`
        : o?.funds
          ? 'No public holdings to compare'
          : 'No funds in this portfolio, so no fund overlap';
      if (o?.lookThrough?.length && o.funds)
        out.push(
          `Counting what the funds hold, your largest company is ${o.lookThrough[0].ticker} at ${pct(o.lookThrough[0].weight)}.`,
        );
      if (o?.missing?.length) out.push(`No public holdings are stored for ${list(o.missing)}.`);
      if (!o?.funds && conc) out.push(conc);
      break;
    }
    case 'drawdown':
      headline = s
        ? `Largest fall ${pct(Math.abs(s.maxDrawdown))}, against ${pct(Math.abs(s.benchmarkMaxDrawdown))} for ${B}`
        : 'Too little history to measure a drawdown';
      if (sim) out.push(sim);
      break;
    case 'factor':
      headline =
        d.beta != null
          ? `Market beta is ${d.beta.toFixed(2)}; other factors are not measured`
          : 'Factor exposure is not available';
      if (sim) out.push(sim);
      break;
    case 'position_concentration': {
      const t = focus || d.largest?.ticker;
      const h = p.concentration.holdings.find((x) => x.ticker === t);
      headline = h ? `${t} is ${pct(h.weight)} of invested value` : conc;
      if (conc) out.push(conc);
      const rh = p.risk.status === 'ok' ? p.risk.holdings.find((x) => x.ticker === t) : null;
      if (rh && isNum(rh.riskShare))
        out.push(`It carries ${pct(rh.riskShare, 0)} of the account’s measured variance.`);
      if (h)
        out.push(
          `By arithmetic, a 10% fall in ${t} alone costs ${pct((h.weight * 0.1) / (1 + p.book.cash), 1)} of the account.`,
        );
      break;
    }
    case 'sector_concentration':
      headline = d.topSector
        ? `${d.topSector} is ${pct(d.topSectorWeight, 0)} of invested value`
        : 'No holding has a recorded sector';
      if (conc) out.push(conc);
      break;
    case 'asset_class':
      headline = `${p.concentration.classes[0].label} are ${pct(p.concentration.classes[0].weight, 0)} of the account`;
      out.push(`${list(p.concentration.classes.map((c) => `${c.label} ${pct(c.weight, 0)}`))}.`);
      break;
    case 'macro':
      headline = 'Macroeconomic sensitivity is not calculated yet';
      if (p.stress)
        out.push(
          `What can be calculated is a plain shock: if ${p.stress.kind === 'sector' ? p.stress.sector : 'the market'} fell ${pct(p.stress.size, 0)}, the account would lose about ${pct(Math.abs(p.stress.loss))}. ${p.stress.assumption}`,
        );
      break;
    default:
      headline =
        SCENARIO[intent.primary].support === 'none'
          ? `${SCENARIO[intent.primary].label} is not calculated yet`
          : `${d.count} holdings, ${conc.split(' of invested')[0].toLowerCase().includes('is') ? conc.split(',')[0] : 'summarized'}`;
      if (conc) out.push(conc);
      if (sim) out.push(sim);
  }
  return { headline, summary: out.filter(Boolean) };
}

function limitationsFor(p, lead, intent, flows) {
  const out = [];
  for (const id of intent.scenarios) if (SCENARIO[id].missing) out.push(SCENARIO[id].missing);
  if (p.freshness.note) out.push(p.freshness.note);
  if (flows)
    out.push(
      'This account’s value includes deposits and withdrawals, so its return is not compared with the benchmark. Risk figures replay today’s weights instead.',
    );
  if (p.study?.status === 'short')
    out.push(
      `Correlation and beta need at least ${MIN_OBS} shared trading days; ${p.study.observations} are recorded.`,
    );
  if (p.risk.status === 'none' && access(p))
    out.push(`Holding-level risk was not calculated: ${p.risk.reason}.`);
  if (p.risk.status === 'ok' && p.risk.skipped?.length)
    out.push(`Left out of risk figures for lack of prices: ${p.risk.skipped.join(', ')}.`);
  if (p.strategies.length)
    out.push(
      'Strategies are illustrative. Sonar does not know your goals, time horizon or tax position.',
    );
  if (p.context.simulated)
    out.push('This is a mock portfolio: simulated money, not an invested account.');
  out.push('Past correlations, betas and volatility change. Research only, not financial advice.');
  return [...new Set(out)];
}
const access = (p) => !p.upgrade;

function actionsFor(p, d, intent) {
  const done = new Set(intent.scenarios);
  const a = [];
  const add = (id, scenario, label, question) =>
    !done.has(scenario) && a.push({ id, label, question: question || label });
  const risky = p.risk.status === 'ok';
  if (d.largest?.weight >= 0.15)
    add(
      'trim',
      'rebalancing',
      `See the effect of cutting ${d.largest.ticker} to ${pct(starterLimits(d).position, 0)}`,
      `What happens to my portfolio if I reduce ${d.largest.ticker} to ${pct(starterLimits(d).position, 0)}?`,
    );
  if (risky && p.strategies.length)
    add(
      'compare',
      'strategy_history',
      'Compare these strategies over past prices',
      'Compare the diversification strategies for my portfolio historically.',
    );
  if (risky && d.count > 2)
    add(
      'corr',
      'correlation',
      'Show correlations between my holdings',
      'Which of my holdings are most correlated with each other?',
    );
  if (d.topSectorWeight >= 0.3)
    add(
      'stress',
      'stress_test',
      `Test a 20% fall in ${d.topSector}`,
      `Stress test my portfolio: what if ${d.topSector} falls 20%?`,
    );
  if (p.study?.status === 'ok' && p.study.activeReturn < -0.01 && p.context.source === 'mock')
    add(
      'why',
      'attribution',
      `Why did I trail ${p.context.benchmark}?`,
      `Why did my mock portfolio underperform ${p.context.benchmark} over ${p.context.period === 'YTD' ? 'this year' : p.context.period}?`,
    );
  if (!p.strategies.length)
    add('div', 'diversification', 'How could I diversify?', 'How could I diversify my portfolio?');
  if (risky)
    add(
      'risk',
      'risk_contribution',
      'Which holdings carry the most risk?',
      'Which of my holdings contribute the most risk?',
    );
  return a.slice(0, 4);
}

function freshness({ val, study, risk, book, readAt }) {
  const savedDay = val.saved ? String(val.saved).slice(0, 10) : null;
  let note = null;
  if (!val.asOf)
    note =
      'No daily closes were found for these holdings, so the last saved prices are used. Dollar amounts are withheld.';
  else if (val.stale.length)
    note = `${list(val.stale)} had no daily close, so a saved price is used. Prices are from different dates and dollar amounts are withheld.`;
  else if (val.behind.length)
    note = `${list(val.behind)} last traded on ${day(val.asOf)}, well before the benchmark’s latest close. Every holding is valued on that date and dollar amounts are withheld.`;
  return {
    aligned: val.aligned,
    valuedAt: val.asOf,
    savedAt: savedDay,
    /* Why the page can show an older date: saved prices only change when a trade is made. */
    repriced: Boolean(val.asOf && savedDay && savedDay < val.asOf),
    explain:
      val.asOf && savedDay && savedDay < val.asOf
        ? `The page’s saved prices date from ${day(savedDay)}, the last time this portfolio was updated. Sonar revalued every holding at the ${day(val.asOf)} close, so weights and performance use the same dates.`
        : null,
    performance: study
      ? { from: study.from, to: study.to, observations: study.observations }
      : null,
    risk:
      risk.status === 'ok'
        ? { from: risk.from, to: risk.to, observations: risk.observations }
        : null,
    history: book.pointsNote || null,
    readAt,
    note,
  };
}

function evidenceFor(p, val) {
  const e = [
    {
      id: 'P1',
      title: `${p.context.label} holdings and cash, read ${day(p.context.readAt)}`,
      kind: 'Your account',
    },
  ];
  if (val.asOf)
    e.push({ id: 'P2', title: `Daily closes to ${day(val.asOf)}`, kind: 'Market data' });
  if (p.study)
    e.push({
      id: 'P3',
      title: `Account value and ${p.context.benchmark} closes, ${day(p.study.from)} to ${day(p.study.to)}`,
      kind: 'Calculation',
    });
  if (p.risk.status === 'ok')
    e.push({
      id: 'P4',
      title: `Holding returns, ${p.risk.observations} shared sessions to ${day(p.risk.to)}`,
      kind: 'Calculation',
    });
  if (p.concentration.sectors.some((s) => s.sector !== UNCLASSIFIED))
    e.push({ id: 'P5', title: 'Sector reference table', kind: 'Ezana dataset' });
  if (p.overlap?.rows?.length || p.strategies.some((s) => s.candidates.some((c) => c.overlap)))
    e.push({ id: 'P6', title: 'Fund holdings from SEC Form N-PORT', kind: 'Ezana dataset' });
  return e;
}

/** A question about a portfolio Sonar cannot resolve or read: one line and real choices. */
export function portfolioNotice({
  question,
  intent,
  status,
  headline,
  text,
  choices = [],
  href = null,
}) {
  return {
    version: PORTFOLIO_VERSION,
    status,
    question,
    scenario: {
      primary: intent.primary,
      label: SCENARIO[intent.primary].label,
      also: [],
      support: 'none',
    },
    headline,
    summary: [text],
    choices,
    href,
    components: [],
    metrics: [],
    strategies: [],
    limitations: [],
    actions: [],
    evidence: [],
    context: null,
  };
}
