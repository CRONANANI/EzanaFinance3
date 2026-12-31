/**
 * The words of a portfolio answer (Dec 27 2026): every sentence is built from calculated
 * figures and says something about THIS portfolio. Findings are ranked by how much they
 * matter to the question, and what does not bear on it is left out. This is also what a reader
 * sees when no model is available, so it has to stand on its own.
 */
import { METHODS } from './analytics.js';
import { SENSITIVITY_LABEL, explainedVariation } from '../finance/interpretation.js';
import { benchmarkLabel } from './context.js';
import { cap1, day, isNum, list, num, pct, points, sgn, usd } from './format.js';
import { overPeriod, periodReturnLabel, periodWords } from './period.js';
import { GOALS } from './objectives.js';
import { MACRO_SERIES } from './regress.js';
import { SCENARIO } from './scenarios.js';
import { SECTOR_WORDS } from './vocabulary.js';

const THING = {
  rates: 'the 10-year Treasury yield',
  inflation: 'expected inflation',
  dollar: 'the US dollar',
  oil: 'the oil price',
};
const FACTOR_WORDS = {
  size: 'smaller companies',
  value: 'value over growth',
  momentum: 'recent winners',
  quality: 'quality companies',
  lowvol: 'low-volatility shares',
};

export function metricsFor(p, d) {
  /* These answers carry their own figures; portfolio risk metrics would be beside the point. */
  if (
    [
      'income',
      'liquidity',
      'geography',
      'contracts',
      'congress',
      'insiders',
      'thesis',
      'macro',
      'etf_overlap',
      'asset_class',
    ].includes(p.scenario.primary)
  )
    return ownMetrics(p);
  const s = p.study?.status === 'ok' ? p.study : null;
  const long = s ? null : p.longer || null;
  const m = [];
  const add = (id, label, value, text, sub, basis) =>
    value != null && m.push({ id, label, value, text, sub, basis });
  if (p.study)
    add(
      'return',
      periodReturnLabel(p.context.period),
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
  } else if (long) {
    const over = `${p.context.benchmark}, ${periodWords(long.period)}`;
    add(
      'correlation',
      'Correlation',
      long.correlation,
      num(long.correlation),
      `with ${over}`,
      METHODS.correlation,
    );
    add('beta', 'Beta', long.beta, num(long.beta), `to ${over}`, METHODS.beta);
    add(
      'volatility',
      'Volatility',
      long.volatility,
      pct(long.volatility),
      `${p.context.benchmark} ${pct(long.benchmarkVolatility)}, ${periodWords(long.period)}`,
      METHODS.volatility,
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
  if (d.count > 5)
    add(
      'top5',
      'Top five holdings',
      p.concentration.top5,
      pct(p.concentration.top5),
      'combined weight',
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
    benchmark_suitability: ['correlation', 'beta', 'trackingError', 'return'],
    risk_adjusted: ['return', 'volatility', 'beta', 'drawdown'],
    factor: ['beta', 'correlation', 'volatility', 'sector'],
    strategy_history: ['volatility', 'correlation', 'drawdown', 'beta'],
    addition: ['volatility', 'correlation', 'beta', 'drawdown'],
    optimization: ['volatility', 'largest', 'effective', 'beta'],
    income: [],
    sector_concentration: ['sector', 'largest', 'top5', 'effective', 'beta'],
    position_concentration: ['largest', 'top5', 'effective', 'sector', 'beta'],
  }[p.scenario.primary] || ['largest', 'sector', 'effective', 'beta'];
  return [...m].sort((a, b) => (first.indexOf(a.id) + 1 || 99) - (first.indexOf(b.id) + 1 || 99));
}

function ownMetrics(p) {
  const m = [];
  const add = (id, label, value, text, sub, basis) =>
    value != null && m.push({ id, label, value, text, sub, basis });
  const c = p.income;
  if (p.scenario.primary === 'income' && c?.status === 'ok') {
    const basis =
      'Regular cash dividends of the last twelve months at today’s share count and prices.';
    add('yield', 'Dividend yield', c.yield, pct(c.yield), 'trailing twelve months', basis);
    if (p.book.invested)
      add('income', 'Yearly income', c.annual, usd(c.annual), 'at that rate', basis);
    add(
      'payers',
      'Holdings that pay',
      c.payers,
      String(c.payers),
      `of ${c.rows.length} read`,
      basis,
    );
    add('topPayer', 'Largest payer', c.topShare, pct(c.topShare), c.rows[0].ticker, basis);
  }
  const l = p.liquidity;
  if (p.scenario.primary === 'liquidity' && l?.status === 'ok') {
    const basis = `Average volume of the last ${l.window} sessions, selling ${pct(l.participation, 0)} of it a day.`;
    add(
      'days',
      'Slowest position',
      l.longest.days,
      l.longest.days < 0.1 ? 'Under 0.1 days' : `${num(l.longest.days, 1)} days`,
      l.longest.ticker,
      basis,
    );
    add('slow', 'Over one day', l.slow, pct(l.slow), 'of invested value', basis);
    add('covered', 'Covered', l.coverage, pct(l.coverage, 0), 'of invested value', basis);
  }
  const g = p.look;
  if (p.scenario.primary === 'geography' && g?.countries?.length) {
    const us = g.countries.find((x) => x.code === 'US')?.weight || 0;
    const basis = 'Company business address, or the issuer country a fund filed.';
    add('us', 'United States', us, pct(us), 'of invested value', basis);
    add(
      'covered',
      'Country known',
      g.coverage.country,
      pct(g.coverage.country),
      'of invested value',
      basis,
    );
  }
  if (p.scenario.primary === 'etf_overlap' && g?.funds?.length) {
    const basis = 'Newest public N-PORT filing of each fund, largest holdings first.';
    add(
      'top',
      'Largest company',
      g.companies[0]?.weight,
      pct(g.companies[0]?.weight),
      g.companies[0]?.ticker,
      basis,
    );
    add(
      'sector',
      'Largest sector',
      g.sectors[0]?.weight,
      pct(g.sectors[0]?.weight),
      g.sectors[0]?.sector,
      basis,
    );
  }
  const x = p.exposures;
  if (p.scenario.primary === 'shared_exposure' && x?.status === 'ok' && x.rows.length) {
    const basis = 'Records matched to each ticker, and the companies’ own filings.';
    add(
      'together',
      'In at least one',
      x.together.held,
      pct(x.together.held),
      'of invested value, each company once',
      basis,
    );
    add('unread', 'Nothing on file', x.unread.held, pct(x.unread.held), 'of invested value', basis);
  }
  const k = p.contracts;
  if (p.scenario.primary === 'contracts' && k?.status === 'ok') {
    const basis = `Federal obligations in fiscal ${k.year} set against reported annual revenue. From 5% a company is listed here. That is a screening rule and not proof of dependence.`;
    add(
      'dependent',
      'Large commitments for their size',
      k.dependent,
      pct(k.dependent),
      'of invested value',
      basis,
    );
    add(
      'names',
      'With contracts',
      k.rows.length,
      String(k.rows.length),
      `of ${p.context.holdings} holdings`,
      basis,
    );
  }
  return m;
}

function similarity(p) {
  const s = p.study;
  if (!s) return null;
  const B = p.context.benchmark;
  /* A short period was asked for. Its few days are not a gap in the record. */
  if (s.status !== 'ok' && p.longer) return null;
  if (s.status !== 'ok')
    return `Only ${s.observations} shared trading days are recorded, too few to measure how closely the portfolio follows ${B}.`;
  const how =
    s.correlation >= 0.85
      ? `closely follows ${B} day to day`
      : s.correlation >= 0.6
        ? `tends to move the same way as ${B}`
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

/* ── findings for a diversification question ───────────────────────────── */

/** Average correlation of the holdings in one sector with each other. */
export function insideSector(p, sector) {
  const m = p.risk.status === 'ok' ? p.risk.matrix : null;
  if (!m) return null;
  const own = new Set(p.concentration.sectors.find((s) => s.sector === sector)?.holdings || []);
  const at = m.tickers.map((t, i) => (own.has(t) ? i : -1)).filter((i) => i >= 0);
  const xs = [];
  at.forEach((i, a) =>
    at.slice(a + 1).forEach((j) => isNum(m.corr[i][j]) && xs.push(m.corr[i][j])),
  );
  if (!xs.length) return null;
  const average = xs.reduce((a, b) => a + b, 0) / xs.length;
  /* n equally correlated positions carry the variance of this many independent ones. */
  return {
    sector,
    n: at.length,
    average,
    bets: at.length / (1 + (at.length - 1) * Math.max(0, average)),
  };
}

/** What the reader said about the index, tested. */
function claim(p) {
  const s = p.study?.status === 'ok' ? p.study : null;
  const B = p.context.benchmark;
  if (!s) return p.study ? similarity(p) : null;
  const asked = [...p.objectives.goals, ...p.objectives.observed].includes('correlation');
  const near = Math.abs(s.activeReturn) < 0.03;
  const fit = `correlation ${num(s.correlation)}. ${cap1(explainedVariation(s.r2, B))}`;
  const line =
    s.correlation >= 0.85
      ? `It does track ${B}: ${fit}`
      : s.correlation >= 0.6
        ? `It leans the same way as ${B} without mirroring it: ${fit}`
        : `It does not mirror ${B}: ${fit}`;
  const size =
    s.beta >= 1.15
      ? `. Its beta of ${num(s.beta)} makes its moves larger`
      : s.beta <= 0.85
        ? `. Its beta of ${num(s.beta)} makes its moves smaller`
        : '';
  const ret =
    asked && near
      ? ` The returns look alike (${sgn(s.portfolioReturn)} against ${sgn(s.benchmarkReturn)}), which can make two different portfolios look the same on a chart.`
      : ` It returned ${sgn(s.portfolioReturn)} against ${sgn(s.benchmarkReturn)}.`;
  /* Asked in those words, the four ideas are easy to run together, so they are told apart. */
  const apart = asked
    ? ` Correlation says how consistently the two move the same way, beta by how much, and tracking error how far apart their daily returns run${s.trackingError == null ? '' : `, ${pct(s.trackingError)} a year here`}. Diversification is a separate question: how many different risks you hold.`
    : '';
  return `${line}${size}.${ret}${apart}`;
}

/** What past betas imply for the same market fall, today and under the calmest option. */
function marketFall(p) {
  const f = p.marketFall;
  if (!f?.rows.length) return null;
  const best = [...f.rows].sort((a, b) => b.move - a.move)[0];
  return `As a ${SENSITIVITY_LABEL}, a hypothetical ${pct(f.size, 0)} fall in ${p.context.benchmark} implies about ${sgn(f.now)} for today’s weights and ${sgn(best.move)} with ${best.name.toLowerCase()}, if past betas held. They often do not in a sell-off, and company-specific losses come on top.`;
}

/** What drives the portfolio, in one or two sentences. */
function driver(p, d) {
  const bits = [];
  const { inside } = p;
  const lone = d.topSectorCount === 1 && Math.abs(d.largest?.weight - d.topSectorWeight) < 1e-9;
  if (d.topSectorWeight >= 0.35 && !lone) {
    let s = `${d.topSector} is ${pct(d.topSectorWeight)} of invested value`;
    if (inside && inside.n > 2) {
      s += `. Its ${inside.n} holdings average ${num(inside.average)} correlation with each other, so they behave like about ${num(inside.bets, 1)} separate bets, not ${inside.n}`;
    }
    bits.push(`${s}.`);
  }
  const r = d.riskLead;
  if (r && r.share - r.weight >= 0.05)
    bits.push(
      `${r.ticker} is ${pct(r.weight)} of ${r.base} but ${pct(r.share)} of its measured risk.`,
    );
  else if (d.largest?.weight >= 0.15)
    bits.push(
      `${d.largest.ticker} alone is ${pct(d.largest.weight)} of invested value${lone ? `, and your only ${d.topSector} holding` : ''}.`,
    );
  if (d.cash >= 0.4)
    bits.push(`Cash is ${pct(d.cash)} of the account, which already limits its swings.`);
  const hid = p.look?.hidden[0];
  if (hid && hid.viaFunds >= 0.01)
    bits.push(`Your funds also hold ${hid.ticker}, which brings it to ${pct(hid.weight)}.`);
  return bits.join(' ') || null;
}

const METRIC = {
  volatility: { word: 'volatility', text: (x) => pct(x), good: (c) => c < 0 },
  correlation: { word: 'correlation with', text: (x) => num(x), good: (c) => c < 0 },
  maxDrawdown: { word: 'the largest fall', text: (x) => pct(Math.abs(x)), good: (c) => c > 0 },
  beta: { word: 'beta', text: (x) => num(x), good: (c) => c < 0 },
};
const NOTICE = { volatility: 0.004, correlation: 0.015, maxDrawdown: 0.005, beta: 0.03 };

/**
 * How the strategies differ in what they did, measured on the same days. The point is the
 * trade-off: the change that calms a portfolio most is often not the one that makes it less
 * like the index.
 */
export function tradeoffs(p) {
  const list0 = p.strategies.filter((s) => s.effect);
  if (!list0.length) return { headline: null, text: null };
  const B = p.context.benchmark;
  const goal = p.objectives.goals.find((g) =>
    ['volatility', 'correlation', 'drawdown', 'beta', 'preservation'].includes(g),
  );
  const key =
    { drawdown: 'maxDrawdown', preservation: 'maxDrawdown' }[goal] || goal || 'volatility';
  const M = METRIC[key];
  const score = (s, k) => (k === 'maxDrawdown' ? 1 : -1) * s.effect[k].change;
  const by = (k) => [...list0].sort((a, b) => score(b, k) - score(a, k));
  const best = by(key)[0];
  const e = best.effect[key];
  const name = key === 'correlation' ? `correlation with ${B}` : M.word;
  const helped = M.good(e.change) && Math.abs(e.change) >= NOTICE[key];
  const parts = [];
  parts.push(
    helped
      ? `Replayed on the same days, ${best.name.toLowerCase()} did the most for ${name}: ${M.text(e.from)} to ${M.text(e.to)}.`
      : `Replayed on the same days, none of these moved ${name} much; the best, ${best.name.toLowerCase()}, ${M.text(e.from) === M.text(e.to) ? `left it at ${M.text(e.to)}` : `took it from ${M.text(e.from)} to ${M.text(e.to)}`}.`,
  );
  const other = key === 'correlation' ? 'volatility' : 'correlation';
  if (!helped && key === 'correlation') {
    /* What the reader asked for barely moved. Say what did, because it is a different result. */
    const calm = by('volatility')[0];
    const v = calm.effect.volatility;
    if (v.change <= -0.01)
      parts.push(
        `What they did change is size: ${calm.name.toLowerCase()} cut volatility from ${pct(v.from)} to ${pct(v.to)}, so the account would have moved the same way as ${B} but by less.`,
      );
  }
  const O = METRIC[other];
  const oname = other === 'correlation' ? `correlation with ${B}` : O.word;
  const worse = list0
    .filter(
      (s) => !O.good(s.effect[other].change) && Math.abs(s.effect[other].change) >= NOTICE[other],
    )
    .sort((a, b) => score(a, other) - score(b, other))[0];
  if (worse)
    parts.push(
      `${worse === best ? 'It also' : worse.name} raised ${oname}, ${O.text(worse.effect[other].from)} to ${O.text(worse.effect[other].to)}${other === 'correlation' ? ', which makes the account more like the index, not less' : ''}.`,
    );
  else if (helped) {
    const o = by(other)[0];
    if (
      o !== best &&
      O.good(o.effect[other].change) &&
      Math.abs(o.effect[other].change) >= NOTICE[other]
    )
      parts.push(
        `${o.name} did more for ${oname}: ${O.text(o.effect[other].from)} to ${O.text(o.effect[other].to)}.`,
      );
  }
  return {
    headline: helped
      ? `${best.name} did the most for ${name}`
      : `None of these changed ${name} much`,
    text: parts.join(' '),
    best,
    helped,
  };
}

/** A portfolio already built from broad funds: say so, then what is still measurable. */
function alreadyBroad(p, d) {
  const out = [];
  const L = p.look;
  const eq = L?.assets.find((x) => x.asset === 'Equity');
  const us = L?.countries.find((x) => x.code === 'US');
  const top = L?.companies[0];
  const sec = L?.sectors[0];
  const known = [];
  if (L?.funds.length) {
    if (eq && L.coverage.asset >= 0.5)
      known.push(`shares are ${pct(eq.weight, 0)} of invested value`);
    if (sec) known.push(`the largest sector inside them is ${sec.sector} at ${pct(sec.weight, 0)}`);
    if (top) known.push(`the largest company is ${top.ticker} at ${pct(top.weight)}`);
    if (us) known.push(`${pct(us.weight, 0)} is based in the United States`);
  }
  out.push(
    known.length
      ? `${d.count === 1 ? 'This fund already holds' : 'These funds already hold'} many companies. Opened up, ${list(known)}.`
      : `${d.count === 1 ? 'This fund holds' : 'These funds hold'} many companies or bonds, so no single one dominates. What each holds is not on file for ${L?.missing.length ? list(L.missing) : 'them'}, so the sectors inside are not shown.`,
  );
  const m = p.fundMatrix;
  if (m) {
    let hi = null;
    m.tickers.forEach((a, i) =>
      m.tickers.forEach((b, j) => {
        if (j > i && (!hi || m.share[i][j] > hi.v)) hi = { a, b, v: m.share[i][j] };
      }),
    );
    if (hi?.v >= 0.4)
      out.push(
        `${hi.a} and ${hi.b} share ${pct(hi.v, 0)} of their holdings, so one of them adds little.`,
      );
  }
  const x = p.screen?.status === 'ok' ? p.screen.rows[0] : null;
  if (x) {
    const v = x.impact.volatility;
    const small = -v.change / v.from < 0.04;
    out.push(
      `Of ${p.screen.stages[0].left + p.screen.stages[0].out.length} further funds screened at ${pct(p.screen.share, 0)} of the account, ${x.ticker} helped most when replayed over past prices, taking volatility from ${pct(v.from)} to ${pct(v.to)}. ${small ? 'That is a small gain for one more holding to follow; the split between shares, bonds and cash matters more than another fund.' : 'That is large enough to be worth a look.'}`,
    );
  }
  return out;
}

function findings(p, d) {
  const B = p.context.benchmark;
  const s = p.study?.status === 'ok' ? p.study : null;
  const o = p.objectives;
  const text = [];
  const says = claim(p);
  if (d.fundShare > 0.9) {
    text.push(...alreadyBroad(p, d));
    if (says && [...o.goals, ...o.observed].includes('correlation')) text.unshift(says);
    if (o.goals.length && p.strategies.length) {
      const t = tradeoffs(p);
      if (t.text) text.push(t.text);
    }
    return {
      headline: d.oneAsset
        ? `Many holdings inside, but one kind of asset: ${d.oneAsset.toLowerCase()}`
        : 'Already built from broad funds; the asset mix is what is left to decide',
      text,
    };
  }
  const bySector = d.topSectorWeight >= 0.4;
  const heavy = bySector || d.largest?.weight >= 0.2;
  if (says && (s || o.goals.includes('correlation'))) text.push(says);
  const why = driver(p, d);
  if (why) text.push(why);
  const t = tradeoffs(p);
  if (t.text) text.push(t.text);
  const fall = marketFall(p);
  if (fall) text.push(fall);
  if (!text.length || (!why && !t.text))
    text.push(
      `No company is above ${pct(d.largest?.weight || 0, 0)} of invested value and no sector above ${pct(d.topSectorWeight || 0, 0)}.`,
    );
  /* What the reader asked to keep, and what that costs. */
  for (const k of o.keep.slice(0, 1)) {
    if (k.kind === 'sector')
      text.push(
        `Keeping ${k.value} means its sector risk stays: these options change which companies carry it and what sits beside it.`,
      );
    else if (k.kind === 'ticker')
      text.push(
        `${k.value} is left untouched in every option, so its share of risk stays the largest single lever.`,
      );
    else if (k.kind === 'growth')
      text.push('Options that would drop the growth tilt are left out, as you asked.');
    else if (k.kind === 'income')
      text.push(
        p.income?.status === 'ok' && p.income.payers
          ? `Your holdings yield about ${pct(p.income.yield)} on the last twelve months’ dividends, and ${p.income.rows[0].ticker} supplies ${pct(p.income.rows[0].share, 0)} of that, so cutting it costs the most income.`
          : 'What each option does to your income is not calculated, because dividend history could not be read.',
      );
  }
  if (!p.strategies.length && !p.upgrade)
    text.push(
      p.screen?.reason
        ? `No option is offered: ${p.screen.reason}.`
        : 'No option is offered, because no single exposure stands out enough to act on.',
    );

  const goalWord = o.goals.length ? GOALS[o.goals[0]].label : null;
  const alone = d.topSectorCount === 1;
  const what = bySector && !alone ? d.topSector : d.largest?.ticker || d.topSector;
  const headline = heavy
    ? s && s.correlation >= 0.6
      ? `It leans with ${B}, but concentration in ${what} is the bigger risk`
      : `${what} is what drives this portfolio`
    : goalWord && t.helped
      ? `${t.best.name} fits best if you want to ${goalWord}`
      : 'Spread fairly evenly across companies and sectors';
  return {
    headline,
    text,
    /* Asked once, in its own place, only when the options really differ by goal. */
    wouldChange:
      p.strategies.length > 1 && !o.goals.length
        ? 'which matters most to you: smaller swings, a smaller worst fall, or less resemblance to the index. Say which and the options are ranked by it.'
        : null,
  };
}

/* ── when the figure asked for cannot be given ─────────────────────────── */

/** Answer the question that was asked: it cannot be calculated, exactly why, what part can. */
function missing(p, d, id) {
  const of = {
    benchmark_why: [
      `How it moves beside ${p.context.benchmark} cannot be measured yet`,
      p.study?.status === 'short' ? 'too few shared trading days are recorded' : null,
      null,
    ],
    sector_index: [
      `Sector weights of ${benchmarkLabel(p.context.benchmark)} cannot be shown`,
      p.sectorIndex?.reason,
      d.topSector ? `${d.topSector} is ${pct(d.topSectorWeight)} of your invested value.` : null,
    ],
    income: [
      'Portfolio income cannot be calculated right now',
      p.income?.reason,
      'It needs each holding’s dividend history.',
    ],
    liquidity: [
      'Time to sell cannot be estimated',
      p.liquidity?.reason,
      'It needs full-market trading volume for each holding.',
    ],
    factor: [
      'Factor exposure cannot be measured',
      p.factors?.reason,
      p.study?.status === 'ok' ? `Market beta alone is ${num(p.study.beta)}.` : null,
    ],
    macro: [
      'Sensitivity to the economy cannot be measured',
      p.macro?.reason,
      'A market fall is a different question, so it is not used as a stand-in.',
    ],
    optimization: ['These holdings cannot be optimized', p.optimum?.reason, null],
    thesis: [
      'No thesis is recorded for this portfolio',
      null,
      p.context.source === 'fund'
        ? 'Add a mandate in the fund settings and Sonar can check the holdings against it.'
        : 'Write one in Mock Trading and Sonar can check the holdings against it.',
    ],
    shared_exposure: [
      p.exposures?.failed
        ? 'Shared exposures could not be checked'
        : 'Nothing that several holdings share is on record',
      p.exposures?.failed ? p.exposures.reason : null,
      'Federal awards and customer and export statements were looked at. Suppliers, subcontracts and unnamed customers are not known, so this does not rule them out.',
    ],
    contracts: [
      p.contracts?.failed
        ? 'Federal contracts could not be checked'
        : 'No federal contracts are on record for these holdings',
      p.contracts?.failed ? p.contracts.reason : null,
      'That covers direct federal awards matched to a ticker. It does not rule out subcontracts or state and foreign work.',
    ],
    congress: [
      p.congress?.failed
        ? 'Congressional trades could not be checked'
        : 'No disclosed congressional trades in these holdings',
      p.congress?.failed ? p.congress.reason : null,
      p.congress?.since
        ? `Checked from ${day(p.congress.since)}. Trades can be disclosed up to 45 days late.`
        : null,
    ],
    insiders: [
      p.insiders?.closed
        ? 'Trades by insiders are not in your plan'
        : p.insiders?.failed
          ? 'Trades by insiders could not be checked'
          : 'No open-market trade by an insider of these companies',
      p.insiders?.failed ? p.insiders.reason : null,
      p.insiders?.since
        ? `Checked in the forms filed since ${day(p.insiders.since)}. Awards and tax payments are left out.`
        : null,
    ],
    addition: ['No addition could be tested', p.screen?.reason, null],
    strategy_history: ['The strategies were not replayed', p.comparison?.reason, null],
    risk_adjusted: [
      'A Sharpe ratio cannot be calculated',
      p.study?.adjusted?.reason || (p.study ? null : 'there is no account history to use'),
      null,
    ],
    geography: [
      'Geographic exposure cannot be shown',
      'no country is on record for these holdings',
      null,
    ],
    etf_overlap: [
      'What these funds hold is not on file',
      p.look?.missing.length ? `no public filing is stored for ${list(p.look.missing)}` : null,
      null,
    ],
  }[id] || [`${SCENARIO[id].label} cannot be calculated`, null, null];
  const plan =
    p.upgrade && ['factor', 'macro', 'optimization', 'addition', 'strategy_history'].includes(id);
  return {
    headline: plan ? `${SCENARIO[id].label} is part of the Advanced plan` : of[0],
    summary: [plan ? p.upgrade.text : of[1] ? `${cap1(of[1])}.` : null, of[2]].filter(Boolean),
  };
}

/* ── one answer per kind of question ───────────────────────────────────── */

/* "How has my portfolio performed?" asks for the return; "does it move like the market?" does not. */
/* The account's own return is the answer to these, so the calculated sentence stays the headline. */
export const answersWithReturn = (p) =>
  Boolean(p.study) &&
  (p.scenario?.primary === 'attribution' ||
    (p.scenario?.primary === 'benchmark' &&
      (Boolean(p.context.asked) || ASKS_RETURN.test(p.question || ''))));

/** "Your portfolio rose 2.1% over the past week, 0.8 percentage points ahead of SPY". */
export function returnLine(p) {
  const s = p.study;
  const B = p.context.benchmark;
  const flat = Math.abs(s.portfolioReturn) < 0.0005;
  const gap = Math.abs(s.activeReturn) < 0.0005;
  return `Your portfolio ${flat ? 'was flat' : `${s.portfolioReturn < 0 ? 'fell' : 'rose'} ${pct(Math.abs(s.portfolioReturn))}`} ${overPeriod(p.context.period)}, ${gap ? `level with ${B}` : `${points(s.activeReturn)} ${s.activeReturn < 0 ? 'behind' : 'ahead of'} ${B}`}`;
}

/* "Why is it up so much?" when it fell. What the question takes for granted is checked first. */
const SAYS_UP =
  /\b(?:up|gain\w*|rose|risen|rising|rall(?:y|ied)|jump\w*|climb\w*|soar\w*|surg\w+|so (?:strong|well|good))\b/i;
const SAYS_DOWN =
  /\b(?:down|fell|fallen|falling|drop\w*|declin\w+|lost|losing|loss\w*|sank|slid|plung\w+|so (?:bad|badly|poorly|weak))\b/i;
export function premiseOf(p) {
  const s = p.study;
  const q = String(p.question || '');
  if (!s || /\bup or down\b/i.test(q)) return null;
  const up = SAYS_UP.test(q) && !SAYS_DOWN.test(q);
  const down = SAYS_DOWN.test(q) && !SAYS_UP.test(q);
  if (up && s.portfolioReturn < -0.0005) return `It was not up ${overPeriod(p.context.period)}.`;
  if (down && s.portfolioReturn > 0.0005) return `It was not down ${overPeriod(p.context.period)}.`;
  return null;
}

const ASKS_RETURN =
  /\b(?:perform\w*|returns?|beat\w*|(?:out|under)-?perform\w*|ahead|behind|lag\w*|trail\w*|keep(?:ing)? (?:up|pace)|do(?:ing|ne)? (?:well|badly|better|worse)|gain\w*|up or down|made|lost|losing)\b/i;

export function words(p, d, params, focus, intent) {
  const sim = similarity(p);
  const conc = cap1(concentrationLine(d));
  const s = p.study?.status === 'ok' ? p.study : null;
  const B = p.context.benchmark;
  if (!p.answers) return missing(p, d, intent.primary);
  let headline;
  let wouldChange = null;
  const out = [];
  switch (intent.primary) {
    case 'diversification':
    case 'construction': {
      const f = findings(p, d);
      headline = f.headline;
      out.push(...f.text);
      wouldChange = f.wouldChange || null;
      break;
    }
    case 'benchmark':
      headline = !p.study
        ? `No comparable history against ${B}`
        : answersWithReturn(p)
          ? returnLine(p)
          : s
            ? s.correlation >= 0.85
              ? `Close to ${B} in direction${s.beta >= 1.15 ? ', larger in size' : ''}`
              : s.correlation >= 0.6
                ? `Similar direction to ${B}, not a mirror`
                : `Not very similar to ${B}`
            : `Too little history to compare with ${B}`;
      if (answersWithReturn(p) && premiseOf(p)) out.push(premiseOf(p));
      if (sim) out.push(sim);
      if (s)
        out.push(
          `Correlation says how consistently they move the same way, beta how far. As a statistical fit, ${explainedVariation(s.r2, B)}. Tracking error, the spread of daily returns around ${B}’s, is ${pct(s.trackingError)} a year.`,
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
          `A straight-line model on it explains ${pct(f[0].r2, 0)} of past daily variation, against ${pct(f[1].r2, 0)} for ${f[1].symbol}${f[0].r2 - f[1].r2 < 0.03 ? ', too close to call a clear winner' : ''}.`,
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
      headline = p.study ? returnLine(p) : 'Contribution by holding is not available';
      const premise = /under-?perform|\btrail|\blag|behind/i.test(p.question) && gap > 0.0005;
      if (premise) out.push(`It did not trail ${B} ${overPeriod(p.context.period)}.`);
      else if (premiseOf(p)) out.push(premiseOf(p));
      if (p.study && !a?.rows?.length)
        out.push(
          'Which holdings moved it is not available: the trades behind them are not on record.',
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
        const beta = (s || p.longer)?.beta;
        if (beta && Math.abs(p.study.benchmarkReturn) >= 0.02)
          out.push(
            `A beta of ${beta.toFixed(2)} alone would put the portfolio near ${sgn(beta * p.study.benchmarkReturn)} for this ${B} move; the rest came from which companies you hold.`,
          );
        if (Math.abs(a.unexplained) >= 0.005)
          out.push(
            `These parts add up to ${sgn(a.total)}; the other ${pct(Math.abs(a.unexplained))} comes from trades priced within the day${a.missing.length ? ` and from ${list(a.missing)}, which has no prices` : ''}.`,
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
      /* Holdings with no prices are in neither share, so the shares are not the account's. */
      const left = p.risk.skipped || [];
      headline = top.length
        ? top.length === 1 && left.length
          ? `Risk could be measured for ${top[0].ticker} only`
          : `${top[0].ticker} carries ${pct(top[0].riskShare, 0)} of measured risk`
        : 'Risk by holding is not available';
      if (left.length)
        out.push(
          `${list(left)} ${left.length > 1 ? 'have' : 'has'} no usable prices, so ${left.length > 1 ? 'their' : 'its'} risk is unknown and every share here leaves ${left.length > 1 ? 'them' : 'it'} out.`,
        );
      if (top.length > 1) {
        const heavier = top[0].riskShare > top[0].weight;
        out.push(
          `${top[0].ticker} is ${pct(top[0].weight, 0)} of ${left.length ? 'what could be measured' : 'the account'} ${heavier ? 'but' : 'and'} ${pct(top[0].riskShare, 0)} of its variance. ${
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
        ? t.kind === 'several'
          ? t.rows.length
            ? `With ${t.text}, the account would ${t.loss <= 0 ? 'lose' : 'gain'} about ${pct(Math.abs(t.loss))}`
            : `Nothing here can be moved by ${t.text} on what was read`
          : t.kind === 'sector'
            ? `A ${pct(t.size, 0)} fall in ${t.sector} would cost about ${pct(Math.abs(t.loss))} of the account`
            : `If past betas held, a ${pct(t.size, 0)} market fall implies a loss of about ${pct(Math.abs(t.loss))}`
        : 'This shock cannot be calculated';
      if (t) {
        out.push(
          `${t.rows[0] ? `${t.rows[0].ticker} is the largest part, at ${pct(Math.abs(t.rows[0].loss))}.` : ''} ${t.assumption}`.trim(),
        );
        /* The second method is named as one, and never averaged with the first. */
        if (t.additive)
          out.push(
            `${t.additive.assumption} The figure in the heading uses the other method, where only the most specific shock moves each holding.`,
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
          ])}. ${x.rules.to === 'cash' ? 'The money goes to cash until you choose otherwise.' : 'The money goes to your other holdings, since you do not want more cash.'}`,
        );
        const one = cuts.find((r) => x.rules.targets?.[r.ticker] != null) || cuts[0];
        if (x.result.cash.change > 0.0005)
          out.push(
            `Those are shares of today’s invested value. Counting cash, ${one.ticker} ends at ${pct(one.account.proposed)} of the account; of what stays invested it is ${pct(one.after)}. Cash goes from ${pct(x.result.cash.account.current)} to ${pct(x.result.cash.account.proposed)} of the account.`,
          );
        if (x.invented) out.push('You gave no size, so half the position is used as an example.');
        const sec = x.result.sectors.filter((g) => g.current - g.proposed > 0.005)[0];
        if (sec)
          out.push(
            `${sec.sector} moves from ${pct(sec.current, 0)} to ${pct(sec.proposed, 0)} in total.`,
          );
        const alt = tradeoffs(p).text;
        if (alt)
          out.push(`If the money went elsewhere instead: ${alt[0].toLowerCase()}${alt.slice(1)}`);
        if (!x.asked)
          out.push('The limits are illustrations, set from your own weights. Change them below.');
      }
      break;
    }
    case 'strategy_history': {
      const c = p.comparison;
      const f = tradeoffs(p);
      headline = f.headline || 'Those strategies compared on the same days';
      const cur = c.rows[0];
      const best = [...c.rows].sort((a, b) => b.cumulative - a.cumulative)[0];
      if (f.text) out.push(f.text);
      out.push(
        `${best.label === cur.label ? 'Today’s weights returned the most' : `${best.label} returned the most`}, ${sgn(best.cumulative)}${best.label === cur.label ? '' : ` against ${sgn(cur.cumulative)} for today’s weights`}; ${B} returned ${sgn(c.benchmark.cumulative)}. One window does not rank strategies by return.`,
      );
      out.push(
        p.carried
          ? 'These are the same strategies, limits and funds as in the last answer, replayed at fixed weights. Today’s holdings were picked with hindsight, which flatters every row.'
          : 'These replay fixed weights, not your account’s history. Today’s holdings were picked with hindsight, which flatters every row.',
      );
      break;
    }
    case 'optimization': {
      const o = p.optimum;
      const best = [...o.rows].sort((a, b) => a.tested - b.tested)[0];
      headline = o.better.length
        ? `${best.label} held up best on days it had not seen`
        : 'No optimized mix beat your current weights on unseen days';
      out.push(
        `Fitted on the first part of the window and tested on the rest, ${best.label.toLowerCase()} had ${pct(best.tested)} volatility against ${pct(o.current.tested)} for today’s weights. `,
      );
      out.push(
        `Reaching it would sell ${pct(best.turnover, 0)} of invested value, and refitting with the newer days moved ${pct(best.drift, 0)} of the weights. Fitted weights shift like this, so treat them as a comparison and not a target.`,
      );
      if (o.limits.relaxed.length)
        out.push(
          `${list(o.limits.relaxed)} could not get under the sector limit with only the companies you hold.`,
        );
      break;
    }
    case 'addition': {
      const s = p.screen;
      const [a, b] = s.rows;
      const v = a.impact;
      headline = `${a.ticker} would have changed this portfolio the most`;
      out.push(
        `At ${pct(s.share, 0)} of the account, ${a.ticker} (${a.name}) would have moved volatility from ${pct(v.volatility.from)} to ${pct(v.volatility.to)} and ${num(v.correlation.from) === num(v.correlation.to) ? `left correlation with ${B} at ${num(v.correlation.to)}` : `correlation with ${B} from ${num(v.correlation.from)} to ${num(v.correlation.to)}`}. ${a.independence >= 0.95 ? 'Almost none' : `Only ${pct(1 - a.independence, 0)}`} of its own movement was shared with your portfolio or ${B}.`,
      );
      if (b)
        out.push(
          `Next was ${b.ticker}, to ${pct(b.impact.volatility.to)} volatility and ${num(b.impact.correlation.to)} correlation.`,
        );
      const asked = p.objectives.goals.includes('geography')
        ? s.rows.find((x) => x.role === 'international')
        : null;
      if (asked) {
        const z = asked.impact;
        const small =
          Math.abs(z.volatility.change) < 0.005 && Math.abs(z.correlation.change) < 0.02;
        headline = small
          ? 'International shares would have changed little'
          : `International shares would have ${z.volatility.change < 0 ? 'lowered' : 'raised'} volatility`;
        out.length = 0;
        out.push(
          `At ${pct(s.share, 0)} of the account, ${asked.ticker} would have moved volatility from ${pct(z.volatility.from)} to ${pct(z.volatility.to)}, correlation with ${B} from ${num(z.correlation.from)} to ${num(z.correlation.to)} and the largest fall from ${pct(z.maxDrawdown.from)} to ${pct(z.maxDrawdown.to)}.`,
        );
        out.push(
          `It has its own currency and economy risk: ${pct(asked.independence, 0)} of its movement was not explained by your portfolio or ${B}. What it adds is exposure to other economies, which is a different aim from smaller swings.`,
        );
      }
      out.push(
        `${s.stages[0].left + s.stages[0].out.length} instruments were screened for history, trading volume, overlap with what you own and their effect at that size. This is one window, not a forecast.`,
      );
      break;
    }
    case 'risk_adjusted': {
      const a = p.study.adjusted;
      const gap = a.sharpe - a.benchmarkSharpe;
      headline = `Sharpe ratio ${num(a.sharpe)}, against ${num(a.benchmarkSharpe)} for ${B}`;
      out.push(
        `Over ${a.observations} trading days the account earned ${sgn(a.excessAnnual)} a year more than Treasury bills, which averaged ${pct(a.averageRate)}. ${Math.abs(gap) < a.sharpeError ? `With an error of about ${num(a.sharpeError)} on a window this short, the two ratios cannot be told apart.` : ''}`.trim(),
      );
      if (a.alpha)
        out.push(
          a.alpha.clear
            ? `After allowing for its beta, the account did ${sgn(a.alpha.value)} a year against what that beta alone would give, more than two standard errors from zero.`
            : `After allowing for its beta, alpha is ${sgn(a.alpha.value)} a year with an error of ${pct(a.alpha.se)}: no evidence of skill or of its absence.`,
        );
      break;
    }
    case 'etf_overlap': {
      const o = p.look;
      if (!o.kinds.length) {
        headline = 'No funds in this portfolio, so nothing is hidden inside one';
        out.push('Every holding is a single company, so its weight is all of your exposure to it.');
        break;
      }
      const [top] = o.companies;
      const hid = o.hidden[0];
      headline = hid
        ? `You own more ${hid.ticker} than it looks: ${pct(hid.weight)}, not ${pct(hid.direct)}`
        : `Inside the funds, your largest company is ${top.ticker} at ${pct(top.weight)}`;
      const s = o.sectors[0];
      if (s)
        out.push(
          `Opened up, ${s.sector} is ${pct(s.weight)} of invested value${d.topSector === s.sector && d.topSectorWeight ? `, against ${pct(d.topSectorWeight)} from direct holdings alone` : ''}. Sectors are known for ${pct(o.coverage.sector, 0)} of the portfolio.`,
        );
      const m = p.fundMatrix;
      if (m) {
        let hi = null;
        m.tickers.forEach((a, i) =>
          m.tickers.forEach((b, j) => {
            if (j > i && (!hi || m.share[i][j] > hi.v)) hi = { a, b, v: m.share[i][j] };
          }),
        );
        out.push(
          hi.v >= 0.5
            ? `${hi.a} and ${hi.b} share ${pct(hi.v, 0)} of their holdings by weight, so owning both adds little.`
            : `The closest pair, ${hi.a} and ${hi.b}, shares ${pct(hi.v, 0)} of holdings by weight.`,
        );
      }
      break;
    }
    case 'drawdown':
      headline = s
        ? `Largest fall ${pct(Math.abs(s.maxDrawdown))}, against ${pct(Math.abs(s.benchmarkMaxDrawdown))} for ${B}`
        : 'Too little history to measure a drawdown';
      if (sim) out.push(sim);
      break;
    case 'factor': {
      const f = p.factors;
      const clear = f.rows.filter((x) => x.clear && x.id !== 'market');
      const big = [...clear].sort((a, b) => Math.abs(b.t) - Math.abs(a.t))[0];
      headline = big
        ? `Beyond the market, the clearest tilt is ${big.value > 0 ? 'toward' : 'away from'} ${FACTOR_WORDS[big.id]}`
        : 'Mostly market exposure, with no other clear tilt';
      const mk = f.rows.find((x) => x.id === 'market');
      out.push(
        `The market loading is ${num(mk.value)}. ${clear.length ? `The loading${clear.length > 1 ? 's' : ''} on ${list(clear.map((x) => `${FACTOR_WORDS[x.id]} (${num(x.value)})`))} ${clear.length > 1 ? 'are' : 'is'} also at least two standard errors from zero.` : 'No other loading is two standard errors from zero.'}`,
      );
      out.push(
        `Together the factors explain ${pct(f.r2, 0)} of daily movement over ${f.observations} days. The other ${pct(1 - f.r2, 0)} is movement these factors do not capture.`,
      );
      break;
    }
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
    case 'benchmark_why': {
      /* The outcome first, then what is measured beside it. None of it is called a cause. */
      const near = s.correlation >= 0.6;
      headline = near
        ? `It tends to move the way ${B} does; what goes with that is measured below`
        : `It has not moved much like ${B}`;
      out.push(
        `Correlation is ${num(s.correlation)}: ${explainedVariation(s.r2, B)}. That measures the similarity, it does not explain it.`,
      );
      const x = p.sectorIndex?.status === 'ok' ? p.sectorIndex : null;
      const why = [];
      if (x?.inIndex != null)
        why.push(
          x.inIndex >= 0.5
            ? `${pct(x.inIndex, 0)} of invested value is in companies ${B} also holds`
            : `${x.inIndex < 0.005 ? 'no' : `only ${pct(x.inIndex, 0)} of`} invested value is in companies ${B} also holds, so shared names are not the likely reason`,
        );
      const lean = x?.rows.filter((r) => r.own >= 0.1 && r.index >= 0.1)[0];
      if (lean)
        why.push(`${lean.sector} is large in both (${pct(lean.own)} against ${pct(lean.index)})`);
      if (p.risk.status === 'ok' && p.risk.averageCorrelation != null)
        why.push(
          `your holdings average ${num(p.risk.averageCorrelation)} correlation with each other${p.risk.averageCorrelation >= 0.4 ? ', which leaves a common movement that holdings do not cancel out' : ''}`,
        );
      if (why.length) out.push(`Measured features beside it: ${why.join('; ')}.`);
      if (!x)
        out.push(
          `What ${B} holds could not be read, so shared companies and sectors were not compared.`,
        );
      out.push(
        'To test an explanation, compare the same account without its largest sector over the same days: if the correlation barely changes, that sector is not the reason.',
      );
      break;
    }
    case 'sector_index': {
      const x = p.sectorIndex;
      const name = SECTOR_WORDS.find(([re]) => re.test(p.question))?.[1];
      const a = x.rows.find((r) => r.sector === name) || x.rows[0];
      const side = (r) =>
        Math.abs(r.gap) < 0.005
          ? 'about the same as'
          : `${points(Math.abs(r.gap))} ${r.gap > 0 ? 'more' : 'less'} than`;
      headline = `${a.sector} is ${pct(a.own)} of invested value, ${side(a)} ${B}`;
      out.push(`${B} holds ${pct(a.index)} in it.`);
      const rest = x.rows.filter((r) => r !== a && Math.abs(r.gap) >= 0.02).slice(0, 3);
      if (rest.length)
        out.push(
          `The other large gaps: ${list(rest.map((r) => `${r.sector} (${pct(r.own)} against ${pct(r.index)})`))}.`,
        );
      out.push(
        `${B} weights are those ${x.proxy} reported on ${day(x.reportDate)}; a recorded sector covers ${pct(x.coverage.index, 0)} of it and ${pct(x.coverage.own, 0)} of your holdings.`,
      );
      out.push(
        'A larger weight is more exposure to that sector. How much risk it adds depends on which companies carry it.',
      );
      break;
    }
    case 'asset_class': {
      const [a] = p.concentration.classes;
      headline = `${a.label} are ${pct(a.weight, 0)} of the account`;
      out.push(`${list(p.concentration.classes.map((c) => `${c.label} ${pct(c.weight, 0)}`))}.`);
      if (p.look?.funds.length && p.look.assets.length)
        out.push(
          `Opening the funds, ${list(p.look.assets.slice(0, 3).map((x) => `${x.asset.toLowerCase()} ${pct(x.weight, 0)}`))} of invested value, with ${pct(p.look.coverage.asset, 0)} covered by public filings.`,
        );
      break;
    }
    case 'macro': {
      const q = p.question;
      const rows = [...p.macro.rows].sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
      const named = MACRO_SERIES.filter((m) => m.re.test(q)).map((m) => m.key);
      const x = rows.find((r) => named.includes(r.key)) || rows[0];
      headline = x.clear
        ? `It has tended to ${x.effect < 0 ? 'fall' : 'rise'} when ${THING[x.key]} rises`
        : `No clear link with ${THING[x.key]}`;
      out.push(
        `Beside the market’s own move, ${x.says} went with ${sgn(x.effect, 2)} on the portfolio that day, with an error of ${pct(x.error, 2)}, over ${x.observations} days. ${x.clear ? 'That is more than two standard errors from zero.' : 'That is too close to zero to rely on.'}`,
      );
      const other = rows.filter((r) => r !== x && r.clear);
      if (other.length)
        out.push(
          `${cap1(list(other.map((r) => `${r.label} (${sgn(r.effect, 2)} for ${r.says})`)))} also show${other.length > 1 ? '' : 's'} a clear link.`,
        );
      out.push(
        'Rates also act through the market itself, which is held constant here, so the full effect can be larger.',
      );
      break;
    }
    case 'income': {
      const c = p.income;
      const [a] = c.rows;
      headline = c.payers
        ? `Yields about ${pct(c.yield)}, or ${usd(c.annual)} a year at the last twelve months’ rate`
        : 'These holdings paid no regular dividends in the last twelve months';
      if (c.payers) {
        out.push(
          `${c.payers} of ${c.rows.length} holdings pay. ${a.ticker} supplies ${pct(a.share, 0)} of the income${c.sectors[0] ? `, and ${c.sectors[0].sector} ${pct(c.sectors[0].share, 0)}` : ''}.`,
        );
        const cut = c.rows.filter((x) => x.status === 'stopped');
        const up = c.rows.filter((x) => x.growth > 0.005).length;
        const down = c.rows.filter((x) => x.growth < -0.005);
        if (cut.length)
          out.push(
            `${list(cut.map((x) => x.ticker))} paid before but nothing on its usual schedule lately.`,
          );
        if (up || down.length)
          out.push(
            `Compared with the twelve months before, ${up} raised the total paid per share${down.length ? ` and ${list(down.map((x) => x.ticker))} paid less` : ''}.`,
          );
      }
      if (c.special > 0)
        out.push(
          `Special dividends worth ${usd(c.special)} are left out of the yield because they are one-offs.`,
        );
      if (c.unread.length)
        out.push(
          `No dividend history could be read for ${list(c.unread.slice(0, 5))}, so the figures cover ${pct(c.coverage, 0)} of invested value.`,
        );
      if (p.context.simulated && c.sinceStart?.amount > 0)
        out.push(
          `Your mock account does not credit dividends: the shares held since ${day(c.sinceStart.from)} would have been paid about ${usd(c.sinceStart.amount)}.`,
        );
      break;
    }
    case 'geography': {
      const g = p.look;
      const [a, b] = g.countries;
      const non = g.countries.filter((x) => x.code !== 'US').reduce((s, x) => s + x.weight, 0);
      headline = `${pct(a.weight, 0)} of invested value is based in ${a.name === 'United States' ? 'the United States' : a.name}`;
      out.push(
        `Country is known for ${pct(g.coverage.country, 0)} of the portfolio; ${pct(non)} is outside the United States${b ? `, led by ${b.name} at ${pct(b.weight)}` : ''}.`,
      );
      if (g.unknownHome.length)
        out.push(`No country is on record for ${list(g.unknownHome.slice(0, 5))}.`);
      out.push(
        'A company based in the United States can earn much of its revenue abroad, so this understates foreign exposure.',
      );
      break;
    }
    case 'liquidity': {
      const l = p.liquidity;
      headline =
        l.slow > 0
          ? `${pct(l.slow, 0)} of invested value would take more than a day to sell`
          : 'Every position could be sold within a day at normal volume';
      const x = l.longest;
      out.push(
        `The slowest is ${x.ticker}: your shares are ${x.ofDailyVolume < 0.0005 ? 'under 0.1%' : pct(x.ofDailyVolume)} of an average day’s volume, ${x.days < 0.1 ? 'a small part of a day' : `about ${num(x.days, 1)} days`} at ${pct(l.participation, 0)} of trading.`,
      );
      if (l.withheld.length)
        out.push(
          `Not estimated for ${list(l.withheld.slice(0, 6))}: full-market volume is not available.`,
        );
      break;
    }
    case 'thesis': {
      const x = p.thesis;
      const bad = x.checks.filter((c) => !c.pass);
      headline = bad.length
        ? `The portfolio departs from ${x.thesis.name === 'Your thesis' ? 'your thesis' : `“${x.thesis.name}”`} on ${list(bad.map((c) => c.label.toLowerCase()))}`
        : `The portfolio fits ${x.thesis.name === 'Your thesis' ? 'your thesis' : `“${x.thesis.name}”`}`;
      if (x.thesis.objective) out.push(`You wrote: “${x.thesis.objective}”`);
      out.push(`${x.checks.map((c) => `${c.label}: ${c.text}`).join('. ')}.`);
      out.push('What would end the thesis is not recorded, so it cannot be checked.');
      break;
    }
    case 'shared_exposure': {
      const x = p.exposures;
      const common = x.rows.filter((row) => row.shared);
      const [a] = common.length ? common : x.rows;
      headline = !a
        ? 'No shared customer or rule is on record, but the portfolio has moved with the economy'
        : common.length
          ? `${list(a.tickers.slice(0, 4))} share one exposure: ${a.label}`
          : `One holding is tied to ${a.label}, and no exposure is shared`;
      if (a)
        out.push(
          `${pct(a.held)} of invested value is in companies tied to it${a.viaFunds ? `, ${pct(a.viaFunds)} of it inside funds` : ''}${a.ofRevenue == null ? '' : `. By weight, the companies report ${pct(a.ofRevenue)} of revenue from it`}${a.scale == null ? '' : `. By weight, the commitments equal ${pct(a.scale)} of a year’s revenue, which compares sizes and is not revenue earned`}. The invested figure is what you hold and not what you could lose.`,
        );
      if (a?.whatIf)
        out.push(
          `If those customers bought a tenth less, the holdings’ revenue would be ${pct(Math.abs(a.whatIf), 2)} lower by weight. That is a what-if about sales, not about prices.`,
        );
      if (x.twice.length)
        out.push(
          `${list(x.twice.slice(0, 5))} ${x.twice.length === 1 ? 'is' : 'are'} in more than one, so the shares overlap and are not added up.`,
        );
      if (x.unread.tickers.length)
        out.push(
          `Nothing is on file for ${list(x.unread.tickers.slice(0, 5))} (${pct(x.unread.held)} of invested value)${x.funds.length ? '. Funds without a filed holdings list are not opened' : ''}.`,
        );
      if (x.opened?.length)
        out.push(
          `Inside ${list(x.opened.slice(0, 4).map((f) => `${f.ticker} (holdings of ${day(f.date)}, ${pct(f.covered, 0)} of the fund checked)`))}, only the largest companies are counted.`,
        );
      if (x.shorts.length)
        out.push(`Short positions count against the total: ${list(x.shorts.slice(0, 5))}.`);
      if (x.closed.length)
        out.push('Federal contracts are not in your plan, so they are left out.');
      break;
    }
    case 'contracts': {
      const c = p.contracts;
      const [a] = c.rows;
      headline = c.dependentNames.length
        ? `${pct(c.dependent, 0)} of invested value is in companies with large federal commitments for their size`
        : 'No holding has large federal commitments for its size';
      out.push(
        `${a.ticker} has the most relative to its size: ${usd(a.amount)} in fiscal ${c.year}${a.ofRevenue ? `, equal to ${pct(a.ofRevenue)} of a year’s revenue` : ''}${a.agency ? `, mainly from ${a.agency}` : ''}.`,
      );
      out.push(
        'A commitment is not revenue the company has earned, and only its own filing can say how much it depends on the work.',
      );
      if (c.common)
        out.push(
          `${list(c.common.tickers.slice(0, 5))} share the same customer, ${c.common.agency}, whatever their sector labels say.`,
        );
      break;
    }
    case 'congress': {
      const c = p.congress;
      const buys = c.rows.reduce((s, x) => s + x.buys, 0);
      const sells = c.rows.reduce((s, x) => s + x.sells, 0);
      headline = `${buys} purchase${buys === 1 ? '' : 's'} and ${sells} sale${sells === 1 ? '' : 's'} disclosed in your holdings since ${day(c.since)}`;
      out.push(
        `Most active: ${list(c.rows.slice(0, 3).map((x) => `${x.ticker} (${x.buys} bought, ${x.sells} sold, ${x.members} members)`))}.`,
      );
      if (c.none.length) out.push(`Nothing was disclosed in ${list(c.none.slice(0, 5))}.`);
      out.push(
        'Members often use advisers and index-like accounts, so a trade is not a view on the company.',
      );
      break;
    }
    case 'insiders': {
      const c = p.insiders;
      const bought = c.rows.filter((x) => x.buyers);
      const sold = c.rows.filter((x) => x.sellers);
      headline = bought.length
        ? `Insiders bought shares in ${bought.length} of your holdings since ${day(c.since)}`
        : `No insider bought shares in your holdings since ${day(c.since)}`;
      if (bought.length)
        out.push(
          `${list(bought.slice(0, 3).map((x) => `${x.ticker}, ${usd(x.bought)} by ${x.buyers} ${x.buyers === 1 ? 'person' : 'people'}${x.weight != null ? ` (${pct(x.weight, 1)} of your holdings)` : ''}`))}.`,
        );
      if (sold.length)
        out.push(
          `Insiders sold in ${sold.length}: ${list(sold.slice(0, 3).map((x) => `${x.ticker}, ${usd(x.sold)}`))}. Many sales follow a plan set months before, so a sale alone says little.`,
        );
      if (c.none.length) out.push(`Nothing was reported for ${list(c.none.slice(0, 5))}.`);
      break;
    }
    default:
      headline = `${d.count} holding${d.count === 1 ? '' : 's'}${d.topSector ? `, with ${pct(d.topSectorWeight, 0)} in ${d.topSector}` : ''}`;
      if (conc) out.push(conc);
      if (sim) out.push(sim);
  }
  return { headline, summary: out.filter(Boolean), wouldChange };
}
