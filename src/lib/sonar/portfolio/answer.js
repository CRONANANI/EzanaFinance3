/**
 * The portfolio answer (Dec 27 2026): authorized inputs in, one validated payload out.
 *
 * prepare() values the holdings, measures them and works out which instruments are worth
 * pricing; run-core.js loads those and calls buildPortfolioAnswer() with everything. Every
 * figure is calculated here or in the modules this calls. The narrative is assembled from
 * those figures (words.js); a model may later rewrite it, and only if every number it states
 * is one of them (synthesis.js). The same payload draws the widget and the full workspace.
 * Pure: no I/O.
 */
import { sensitivityAssumptions } from '../finance/interpretation.js';
import { UNCLASSIFIED, allocation, snapshot } from '../../portfolio-research/model.js';
import {
  METHODS,
  MIN_OBS,
  attribution,
  benchmarkFits,
  benchmarkStudy,
  riskStudy,
  thin,
} from './analytics.js';
import { selectComponents } from './components.js';
import { PORTFOLIO_SOURCES, benchmarkLabel, contextLabel } from './context.js';
import { factSheet } from './facts.js';
import { cap1, day, list, num, pct, usd } from './format.js';
import { delta, replayStats, returnsPanel, screenCandidates } from './impact.js';
import { incomeStudy } from './income.js';
import { readParams, shocksIn } from './intent.js';
import { factorSensitivity } from '../scenario/sensitivity.js';
import { canAdd, factorStress, saysOnTop } from '../scenario/factor-stress.js';
import { shockText, stressTest } from '../scenario/stress.js';
import { liquidityStudy, volumeStats } from './liquidity.js';
import { INDEX_FUND, fundMatrix, lookThrough, sectorsBesideIndex } from './lookthrough.js';
import { objectivesText, readObjectives } from './objectives.js';
import { optimizeHoldings } from './optimize.js';
import { OBJECTIVE_OF } from './reading.js';
import { rebalance, shock } from './rebalance.js';
import { factorExposure, macroSensitivity } from './regress.js';
import { SCENARIO, analysesFor, asksForChange } from './scenarios.js';
import { sharedExposures } from './exposures.js';
import { congressActivity, contractExposure, insiderActivity } from './shared.js';
import {
  attachCandidates,
  destinationOf,
  didTheOpposite,
  diagnose,
  pickStrategies,
  restoreStrategies,
  starterLimits,
} from './strategies.js';
import { thesisStudy } from './thesis.js';
import { FUND, fundKind, fundPool } from './universe.js';
import { insideSector, metricsFor, words } from './words.js';

export const PORTFOLIO_VERSION = 'portfolio-v2';

/* ── one valuation date ────────────────────────────────────────────────── */

const STALE_DAYS = 7;
/**
 * Value every holding at its last close on or before one shared date.
 *
 * A holding whose closes stop more than a week before the benchmark's (delisted, halted or a
 * feed that is behind) must not drag every other price back to that day, and must not pass as
 * current. It keeps its own last close, is named in `behind`, and the others are valued at the
 * latest date they share. The saved price is used only where no close exists. In both cases
 * the snapshot is marked mixed: dollar amounts are withheld and weights are qualified.
 */
export function valueHoldings(positions, closes, benchmarkCloses = []) {
  const lastOf = (t) => closes[t]?.at(-1)?.date || null;
  const benchTo = benchmarkCloses.at(-1)?.date || null;
  const newest = [benchTo, ...positions.map((p) => lastOf(p.ticker))].filter(Boolean).sort().at(-1);
  const late = (t) =>
    lastOf(t) && newest && (Date.parse(newest) - Date.parse(lastOf(t))) / 86400000 > STALE_DAYS;
  const behind = positions.filter((p) => late(p.ticker)).map((p) => p.ticker);
  const current = positions
    .filter((p) => !behind.includes(p.ticker))
    .map((p) => lastOf(p.ticker))
    .filter(Boolean)
    .sort();
  const asOf =
    current[0] ||
    positions
      .map((p) => lastOf(p.ticker))
      .filter(Boolean)
      .sort()
      .at(-1) ||
    null;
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
  return {
    positions: out.sort((a, b) => b.value - a.value),
    asOf,
    saved,
    stale,
    behind,
    behindFrom: behind.map((t) => lastOf(t)).sort()[0] || null,
    aligned: Boolean(asOf) && !stale.length && !behind.length,
  };
}

const CLASS = {
  bond: ['bond', 'Bond funds'],
  cash: ['cashlike', 'Treasury bill funds'],
  commodity: ['commodity', 'Commodity funds'],
};
const classOf = (p) => {
  const k = fundKind(p);
  if (k) return CLASS[k.kind] || ['fund', 'Share funds'];
  const t = `${p.type || ''} ${p.sector || ''}`.toLowerCase();
  if (/bond|fixed|debt/.test(t)) return ['bond', 'Bonds'];
  if (/crypto/.test(t)) return ['crypto', 'Crypto'];
  if (/option|derivative/.test(t)) return ['option', 'Options'];
  return ['stock', 'Stocks'];
};
/** Funds that hold many companies or bonds. A sector, thematic, leveraged or single-stock
 *  fund is a concentrated bet and is treated as one. */
const BROAD = new Set(['broad', 'bond', 'cash', 'commodity']);

/** Holdings and cash as one short key, so a follow-up can tell that they changed. */
export function bookKey(positions, cash) {
  const text = [...positions]
    .map((p) => `${p.ticker}:${Number(p.quantity || 0).toPrecision(8)}`)
    .sort()
    .concat(`cash:${Math.round(cash || 0)}`)
    .join('|');
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

import { coverageOf, overPeriod, periodWords, reaches } from './period.js';

/* More are tried than offered: some do the opposite of their aim for this portfolio, and some
   come to the same trades. */
const CONSIDERED = 5;
const OFFERED = 3;

/* Scenarios where proposing strategies answers the question that was asked. */
const STRATEGY_SCENARIOS = ['diversification', 'construction', 'strategy_history'];

/* ── stage one ─────────────────────────────────────────────────────────── */

/**
 * @param {object} input
 *   question, intent (portfolioIntent), readAt
 *   book: { source, positions, cash, points: [{day,value}]|null, trades|null, pointsNote }
 *   closes: { TICKER: [{date, close, volume?}] }
 *   access: { risk: boolean } whether the plan includes holdings-level risk (Quant Lab)
 *   previous: { focus, strategies, objectives, bookKey } from the caller's last portfolio answer
 *   extra: what run-core loaded for this question: { funds, sectorOf, homeOf, dividends,
 *     riskFree, macro, thesis, contracts, congress, insiders, stocks, consolidated }
 */
export function prepare(input) {
  const { question, book, closes, access = { risk: false }, extra = {} } = input;
  /* An account younger than the period is described from its first day, not as "over a year". */
  const recorded = (book.source === 'mock' && book.points ? book.points : []).map((p) => p.day);
  const intent =
    recorded.length > 1 && !reaches(recorded, input.intent.period)
      ? { ...input.intent, period: `FROM:${recorded[0]}` }
      : input.intent;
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
    const [id, label] = classOf(p);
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
    (params.thisPosition ? input.previous?.focus || snap.largest?.ticker : null) ||
    null;
  const objectives = readObjectives(question, {
    tickers,
    names,
    previous: input.previous?.objectives,
    change: asksForChange(intent.primary),
  });
  const needs = new Set(analysesFor(intent.scenarios));

  /* Benchmark: the account's own series when it has no hidden cash flows (mock); otherwise
     today's weights replayed, which is labelled as such everywhere. */
  const flows = book.source !== 'mock';
  const bench = closes[intent.benchmark] || [];
  const rf = needs.has('riskfree') ? extra.riskFree : null;
  const accountStudy =
    !flows && book.points ? benchmarkStudy(book.points, bench, intent.period, rf) : null;
  /* A week has too few days for a beta. Those figures keep the page's longer period, and say so. */
  const longer =
    accountStudy?.status === 'short' && intent.period !== intent.basePeriod
      ? benchmarkStudy(book.points, bench, intent.basePeriod, null)
      : null;
  /* A holding without current prices would end every shared window on its last day. */
  const priced = positions.filter(
    (p) => p.ticker && p.quantity > 0 && !val.behind.includes(p.ticker),
  );
  const holdings = priced.map((p) => ({ ticker: p.ticker, quantity: p.quantity }));
  const series = Object.fromEntries(holdings.map((h) => [h.ticker, closes[h.ticker] || []]));
  const risk = !access.risk
    ? { status: 'plan' }
    : holdings.length > 30
      ? { status: 'none', reason: 'more than 30 holdings' }
      : riskStudy({ holdings, cash: snap.cash, series, benchmark: bench });
  if (risk.status === 'ok' && val.behind.length)
    risk.skipped = [...new Set([...(risk.skipped || []), ...val.behind])];
  const study =
    accountStudy?.status && accountStudy.status !== 'none'
      ? { ...accountStudy, basis: 'account' }
      : null;
  const okStudy = study?.status === 'ok' ? study : longer?.status === 'ok' ? longer : null;

  const kinds = new Map(positions.map((p) => [p.ticker || p.name, fundKind(p)]));
  const isBroad = (p) => BROAD.has(kinds.get(p.ticker || p.name)?.kind);
  const d = diagnose({
    snap,
    sectors: sectorsAll,
    risk,
    study: okStudy,
    classes,
    companies: positions
      .filter((p) => !isBroad(p))
      .map((p) => ({ ticker: p.ticker || p.name, weight: p.value / snap.invested })),
    funds: positions.filter(isBroad).map((p) => p.ticker),
  });
  const assets = new Set(positions.map((p) => FUND.get(p.ticker)?.asset || null));
  d.oneAsset = assets.size === 1 && !assets.has(null) ? [...assets][0] : null;
  d.fundShare = positions.filter(isBroad).reduce((s, p) => s + p.value, 0) / (snap.total || 1);

  /* Weights of the whole account, for every replay. */
  const weights = Object.fromEntries(
    positions.filter((p) => p.ticker).map((p) => [p.ticker, p.value / snap.total]),
  );
  const sectorOf = Object.fromEntries(
    positions.map((p) => [p.ticker, kinds.get(p.ticker) ? 'Funds' : p.sector || UNCLASSIFIED]),
  );
  const frozen = positions
    .filter((p) =>
      objectives.keep.some(
        (k) =>
          (k.kind === 'ticker' && k.value === p.ticker) ||
          (k.kind === 'sector' && k.value === p.sector),
      ),
    )
    .map((p) => p.ticker);

  /* A follow-up about "these strategies" uses the ones the reader was shown, unchanged. */
  const carried =
    intent.refersBack || (intent.primary === 'strategy_history' && !objectives.stated)
      ? restoreStrategies(input.previous?.strategies)
      : [];
  const wants =
    intent.scenarios.some((s) => STRATEGY_SCENARIOS.includes(s)) ||
    (intent.primary === 'rebalancing' && objectives.keep.length > 0);
  const draft = carried.length
    ? carried
    : wants
      ? pickStrategies(d, { objectives, held: tickers, frozen, max: CONSIDERED })
      : [];
  const diversified = d.fundShare > 0.9;
  const pool =
    access.risk && !carried.length && (needs.has('screen') || needs.has('candidates') || wants)
      ? [
          ...fundPool({
            roles: [
              ...draft.flatMap((s) => s.roles),
              ...(diversified ? ['commodities', 'realestate', 'international'] : []),
            ],
            goals:
              objectives.goals.length || !intent.scenarios.includes('addition')
                ? objectives.goals
                : ['distinct'],
            avoid: objectives.avoid,
            held: tickers,
            topSector: d.topSector,
          }),
          ...(extra.stocks || []).filter((s) => !tickers.includes(s.ticker)),
        ]
      : [];
  return {
    ...input,
    intent,
    access,
    extra,
    val,
    positions,
    snap,
    sectorsAll,
    classes,
    tickers,
    params,
    focus,
    objectives,
    needs,
    flows,
    bench,
    holdings,
    series,
    risk,
    study,
    okStudy,
    longer: longer?.status === 'ok' ? longer : null,
    kinds,
    d,
    weights,
    sectorOf,
    frozen,
    carried,
    draft,
    pool,
    diversified,
    /* Prices this answer still needs. */
    wanted: [
      ...new Set([
        ...pool.map((f) => f.ticker),
        ...draft.flatMap((s) => (s.candidates || []).map((c) => c.ticker)),
      ]),
    ],
  };
}

/* ── stage two ─────────────────────────────────────────────────────────── */

export function buildPortfolioAnswer(input) {
  const c = prepare(input);
  const {
    question,
    intent,
    book,
    closes,
    access,
    extra,
    readAt = null,
    val,
    positions,
    snap,
    sectorsAll,
    classes,
    params,
    focus,
    objectives,
    needs,
    flows,
    bench,
    risk,
    study,
    d,
    weights,
    sectorOf,
  } = c;
  const src = PORTFOLIO_SOURCES[book.source];
  const context = {
    source: book.source,
    label: src.label,
    simulated: src.simulated,
    benchmark: intent.benchmark,
    benchmarkLabel: benchmarkLabel(intent.benchmark),
    period: intent.period,
    ...(intent.asked ? { asked: intent.asked.words } : {}),
    readAt,
  };
  const lead = SCENARIO[intent.primary];
  const limits = starterLimits(d);

  /* One panel of daily returns for everything replayed at today's weights. */
  const heldPanel = access.risk
    ? returnsPanel({ tickers: c.holdings.map((h) => h.ticker), closes, benchmark: bench })
    : null;
  const live = Object.fromEntries(Object.entries(weights).filter(([t]) => heldPanel?.at.has(t)));
  const today = heldPanel ? replayStats(live, heldPanel) : null;

  /* The staged screen. */
  const funds = extra.funds || {};
  const inside = Object.fromEntries(
    c.pool.map((f) => [f.ticker, fundOverlap(funds[f.ticker], positions, snap.invested)]),
  );
  const volumes = Object.fromEntries(
    c.pool
      .filter((f) => extra.consolidated?.[f.ticker])
      .map((f) => [f.ticker, volumeStats(closes[f.ticker])?.dollars]),
  );
  const screen = c.pool.length
    ? screenCandidates({
        pool: c.pool,
        weights: live,
        keep: c.frozen,
        closes,
        volumes,
        benchmark: bench,
        sectorOf,
        inside,
        goals: objectives.goals.length
          ? objectives.goals
          : intent.scenarios.includes('addition')
            ? ['distinct']
            : [],
      })
    : null;

  let strategies;
  if (c.carried.length) strategies = c.carried;
  else {
    if (c.diversified && screen?.status === 'ok' && c.draft) {
      /* Only a benefit large enough to notice becomes a suggestion. */
      const best = screen.rows.find((x) => ['commodities', 'realestate'].includes(x.role));
      const v = best?.impact.volatility;
      if (v && -v.change / v.from >= 0.04)
        d.gap = { ticker: best.ticker, from: pct(v.from), to: pct(v.to) };
    }
    const picked =
      c.draft.length || d.gap
        ? pickStrategies(d, { objectives, held: c.tickers, frozen: c.frozen, max: CONSIDERED })
        : [];
    strategies = attachCandidates(picked, screen);
  }

  /* The book the scenario builder works on: weights of invested value. */
  const betas =
    risk.status === 'ok' ? Object.fromEntries(risk.holdings.map((h) => [h.ticker, h.beta])) : {};
  const cashShare = snap.invested > 0 ? snap.cash / snap.invested : 0;
  const bookRows = positions.map((p) => ({
    ticker: p.ticker || p.name,
    sector: p.sector || UNCLASSIFIED,
    weight: p.value / snap.invested,
    ...(BROAD.has(c.kinds.get(p.ticker || p.name)?.kind) ? { broad: true } : {}),
  }));
  const wBook = {
    holdings: bookRows,
    cash: cashShare,
    ...(risk.status === 'ok'
      ? { vols: Object.fromEntries(risk.holdings.map((h) => [h.ticker, h.volatility])) }
      : {}),
  };

  /* Each strategy as an exact allocation, measured on the same days as today's weights. */
  const measured = measureStrategies({
    strategies,
    wBook,
    closes,
    benchmark: bench,
    weights: live,
    access,
  });
  if (c.carried.length) strategies = measured.strategies;
  else {
    /* Two ideas that come to the same trades are one option. */
    const seen = new Set();
    const keep = (s) => {
      if (didTheOpposite(s)) return false;
      const k = JSON.stringify(
        s.allocation?.rows
          .map((x) => [x.ticker, x.proposed])
          .sort((a, b) => (a[0] < b[0] ? -1 : 1)) || s.id,
      );
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    };
    strategies = measured.strategies.filter(keep).slice(0, OFFERED);
    const left = new Set(strategies.map((s) => s.id));
    measured.usable = measured.usable?.filter((s) => left.has(s.id));
  }
  const first = objectives.goals.map((g) => EFFECT_OF[g]).find(Boolean);
  if (first && !c.carried.length)
    strategies = [...strategies].sort((a, b) => gain(b.effect, first) - gain(a.effect, first) || 0);

  /* What the question itself asks to change. */
  const asked = {};
  if (params.target != null && focus) asked.targets = { [focus]: params.target };
  else if (params.target != null && params.sector)
    asked.sectorCaps = { [params.sector]: params.target };
  else if (params.target != null) asked.maxPosition = params.target;
  else if (focus && intent.primary === 'rebalancing') {
    const now = bookRows.find((x) => x.ticker === focus)?.weight;
    if (now) asked.targets = { [focus]: Math.max(0.01, Math.round(now * 50) / 100) };
  }
  const invented = params.target == null && Boolean(asked.targets);
  const to = !objectives.avoid.includes('cash') ? 'cash' : 'holdings';
  const scenarioRules =
    Object.keys(asked).length > 0
      ? { ...asked, to }
      : {
          ...(d.topSectorWeight >= 0.35 ? { sectorCaps: { [d.topSector]: limits.sector } } : {}),
          ...(limits.position && d.largest?.weight > limits.position
            ? { maxPosition: limits.position, companiesOnly: true }
            : {}),
          to,
        };
  if (c.frozen.length) scenarioRules.keep = c.frozen.filter((t) => !asked.targets?.[t]);
  const scenario = intent.scenarios.includes('rebalancing')
    ? {
        asked: Object.keys(asked).length > 0,
        invented,
        rules: scenarioRules,
        result: rebalance(wBook, scenarioRules),
      }
    : null;

  /* Current weights against each strategy's illustrative weights, on the same days. */
  const comparison = needs.has('compare')
    ? !access.risk
      ? { status: 'plan' }
      : compareStrategies(measured, intent.benchmark)
    : null;

  const wantsStress = intent.scenarios.includes('stress_test');
  const shockSector =
    params.sector && sectorsAll.some((s) => s.sector === params.sector) ? params.sector : null;
  const size = params.shock ?? 0.2;
  const marketShock =
    !shockSector && Object.keys(betas).length > 0 && !(params.sector && !shockSector);
  /* Several shocks, one to a holding, or a move in rates, the dollar or oil: each holding is moved
     once by the most specific of them (scenario/stress.js). One sector or one market fall keeps the
     simpler arithmetic below. */
  const shocks = wantsStress
    ? shocksIn(question, {
        tickers: bookRows.map((x) => x.ticker),
        names: Object.fromEntries(positions.map((p) => [p.ticker, p.name || ''])),
      })
    : [];
  const several =
    shocks.length > 1 || shocks.some((s) => ['security', 'factor'].includes(s.kind))
      ? severalShocks({
          shocks,
          bookRows,
          cash: cashShare,
          betas,
          closes,
          bench,
          macro: extra.macro,
          allowed: access.risk,
          asOf: snap.asOf,
          question,
        })
      : null;
  const stress = several
    ? several
    : wantsStress
      ? shockSector || (!marketShock && d.topSector)
        ? {
            ...shock({ ...wBook, kind: 'sector', sector: shockSector || d.topSector, size }),
            assumed: params.shock == null,
          }
        : marketShock
          ? {
              ...shock({ ...wBook, kind: 'market', size, betas }),
              assumed: params.shock == null,
              assumptions: sensitivityAssumptions({
                size,
                benchmark: intent.benchmark,
                observations: risk.observations,
                from: risk.from,
                to: risk.to,
              }),
            }
          : null
      : null;

  let attr = null;
  if (needs.has('attribution') && book.source === 'mock' && study) {
    attr = attribution({
      trades: book.trades,
      closes,
      from: study.from,
      to: study.to,
      startValue: book.points?.find((p) => p.day === study.from)?.value,
    });
    /* The parts must add up to the return that is shown. What does not is stated. */
    if (attr) attr.unexplained = Number((study.portfolioReturn - attr.total).toFixed(6));
  }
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

  const look =
    needs.has('lookthrough') || needs.has('home')
      ? lookThrough({
          positions: positions.map((p) => ({ ...p, ticker: p.ticker || p.name })),
          funds,
          sectorOf: extra.sectorOf || {},
          homeOf: extra.homeOf || {},
        })
      : null;
  const proxy = INDEX_FUND[intent.benchmark] || null;
  const sectorIndex = needs.has('indexsectors')
    ? sectorsBesideIndex({
        look,
        fund: extra.indexFund || null,
        sectorOf: extra.sectorOf || {},
        proxy,
        positions: positions.map((p) => ({ ...p, ticker: p.ticker || p.name })),
        funds,
      })
    : null;
  const matrixOf = needs.has('lookthrough') ? fundMatrix(positions, funds) : null;
  const income = needs.has('income')
    ? incomeStudy({
        positions,
        dividends: extra.dividends || {},
        asOf: val.asOf || String(readAt).slice(0, 10),
        trades: book.source === 'mock' ? book.trades : null,
      })
    : null;
  const liquidity = needs.has('liquidity')
    ? liquidityStudy({ positions, bars: closes, consolidated: extra.consolidated || {} })
    : null;
  const reg =
    today && heldPanel
      ? { dates: heldPanel.dates, returns: today.daily, bench: heldPanel.bench }
      : null;
  const factors = needs.has('factors')
    ? !access.risk
      ? { status: 'plan' }
      : reg
        ? factorExposure({ ...reg, closes })
        : { status: 'none', reason: 'too little shared price history' }
    : null;
  const macro = needs.has('macro')
    ? !access.risk
      ? { status: 'plan' }
      : reg
        ? macroSensitivity({ ...reg, series: extra.macro || {} })
        : { status: 'none', reason: 'too little shared price history' }
    : null;
  const optimum = needs.has('optimize')
    ? !access.risk
      ? { status: 'plan' }
      : optimizeHoldings({
          panel: heldPanel,
          weights: live,
          sectorOf: Object.fromEntries(
            Object.entries(sectorOf).filter(([, s]) => s !== UNCLASSIFIED && s !== 'Funds'),
          ),
          maxPosition: limits.position ? Math.max(limits.position, 0.15) : null,
          sectorCap: d.topSectorWeight >= 0.35 ? limits.sector : null,
          keep: c.frozen,
        })
    : null;
  const thesis =
    needs.has('thesis') || (extra.thesis && strategies.length)
      ? thesisStudy({
          thesis: extra.thesis,
          holdings: bookRows.map((x) => ({ ...x, fund: Boolean(c.kinds.get(x.ticker)) })),
          beta: d.beta,
          proposals: strategies
            .filter((s) => s.allocation)
            .map((s) => ({
              id: s.id,
              name: s.name,
              beta: s.effect?.beta?.to,
              holdings: s.allocation.rows.map((x) => ({
                ticker: x.ticker,
                sector: x.sector,
                weight: x.after,
                fund: Boolean(FUND.get(x.ticker) || c.kinds.get(x.ticker)),
              })),
            })),
          notes: extra.thesisNotes || [],
        })
      : null;
  const contracts = needs.has('contracts')
    ? extra.contracts
      ? contractExposure({ positions, ...extra.contracts })
      : { status: 'none', failed: true, reason: 'the contract records could not be read' }
    : null;
  const exposures = needs.has('exposures')
    ? extra.disclosures
      ? sharedExposures({
          positions: positions.map((x) => ({
            ticker: x.ticker,
            value: x.value,
            name: x.name,
            fund: Boolean(c.kinds.get(x.ticker)),
          })),
          contracts: extra.allContracts || extra.contracts,
          disclosures: extra.disclosures,
          macro,
          closed: extra.closed || [],
          funds,
          inside: extra.inside || [],
          now: new Date(input.readAt),
        })
      : { status: 'none', failed: true, reason: 'the filings could not be read' }
    : null;
  const congress = needs.has('congress')
    ? extra.congress
      ? congressActivity({ positions, ...extra.congress })
      : { status: 'none', failed: true, reason: 'the disclosures could not be read' }
    : null;
  const insiders = needs.has('insiders')
    ? extra.insiders?.closed
      ? { status: 'none', closed: true, reason: 'trades by insiders are not in your plan' }
      : extra.insiders
        ? insiderActivity({ positions, ...extra.insiders })
        : { status: 'none', failed: true, reason: 'the insider forms could not be read' }
    : null;

  /* Past betas times one market fall, for today's weights and each option. Arithmetic on the
     replay above, not a second simulation; asked for only by questions about diversifying. */
  const replayed = strategies.filter((s) => s.effect?.beta && s.effect.beta.to > 0);
  const FALL = 0.2;
  const marketFall =
    intent.scenarios.includes('diversification') && replayed.length
      ? {
          size: FALL,
          now: Math.max(-1, -FALL * replayed[0].effect.beta.from),
          rows: replayed.map((s) => ({
            id: s.id,
            name: s.name,
            move: Math.max(-1, -FALL * s.effect.beta.to),
          })),
          assumptions: sensitivityAssumptions({
            size: FALL,
            benchmark: intent.benchmark,
            observations: measured.panel?.n,
            from: measured.panel?.dates[0],
            to: measured.panel?.dates.at(-1),
          }),
        }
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
    objectives: { ...objectives, text: objectivesText(objectives) },
    bookKey: bookKey(positions, snap.cash),
    changed: Boolean(
      c.carried.length &&
      input.previous?.bookKey &&
      input.previous.bookKey !== bookKey(positions, snap.cash),
    ),
    carried: c.carried.length > 0,
    focus: focus || d.largest?.ticker || snap.largest?.ticker || null,
    totals: {
      invested: snap.invested,
      cash: snap.cash,
      total: snap.total,
      gainOnCostPct: snap.gainOnCostPct,
    },
    concentration: {
      basis: 'Share of invested value',
      holdings: bookRows
        .map((x, i) => ({
          ...x,
          name: positions[i].name || null,
          ...(c.kinds.get(x.ticker) ? { fund: c.kinds.get(x.ticker).label } : {}),
        }))
        .slice(0, 12),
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
    /* The figures a short period has too few days for, measured over the page's period. */
    longer: c.longer
      ? {
          period: intent.basePeriod,
          from: c.longer.from,
          to: c.longer.to,
          observations: c.longer.observations,
          beta: c.longer.beta,
          correlation: c.longer.correlation,
          volatility: c.longer.volatility,
          benchmarkVolatility: c.longer.benchmarkVolatility,
        }
      : null,
    coverage: coverageOf({
      asked: intent.asked || null,
      used: periodWords(intent.period),
      study,
      days: (book.points || []).map((x) => x.day),
      readAt,
    }),
    risk,
    screen: screen ? { ...screen, rows: screen.rows.slice(0, 8) } : null,
    strategies,
    comparison,
    scenarioResult: scenario,
    stress,
    marketFall,
    attribution: attr,
    fits,
    look,
    sectorIndex,
    fundMatrix: matrixOf,
    income,
    liquidity,
    factors,
    macro,
    optimum,
    thesis,
    contracts,
    exposures,
    congress,
    insiders,
    book: {
      ...wBook,
      invested: val.aligned ? snap.invested : null,
      limits,
      topSector: d.topSector,
      destinations: destinationsFor(screen, objectives, d),
    },
    freshness: freshness({ val, study, risk, book, readAt, snap, d }),
    upgrade: access.risk
      ? null
      : {
          text: 'Holding-level risk, candidate screening and historical scenario tests are part of the Advanced plan.',
          href: '/pricing#plans',
        },
  };
  payload.answers = answersIt(payload, intent.primary);
  payload.inside = d.topSector ? insideSector(payload, d.topSector) : null;
  payload.riskLead = d.riskLead;
  const { shown, omitted } = selectComponents(payload, [
    ...lead.components,
    ...(payload.answers
      ? intent.scenarios.filter((s) => s !== intent.primary).flatMap((s) => SCENARIO[s].components)
      : []),
    ...(strategies.length ? ['strategies'] : []),
    ...(c.diversified && look && STRATEGY_SCENARIOS.includes(intent.primary)
      ? ['lookthrough']
      : []),
    ...(screen && (strategies.length || c.diversified) ? ['screen'] : []),
    ...(thesis?.status === 'ok' ? ['thesis'] : []),
    'freshness',
  ]);
  payload.components = shown;
  payload.omitted = omitted;
  payload.metrics = payload.answers ? metricsFor(payload, d) : [];
  Object.assign(payload, words(payload, d, params, focus, intent));
  addSecondParts(payload, d, params, focus, intent);
  payload.limitations = [...payload.unsupported, ...limitationsFor(payload, intent, flows, book)];
  payload.actions = actionsFor(payload, d, intent);
  payload.evidence = evidenceFor(payload, val, extra);
  payload.facts = factSheet(payload);
  payload.synthesis = { by: 'rules' };
  return payload;
}

/**
 * A question with several parts gets a line for each, in the order asked (Phase IV-B). The first
 * part's headline and findings lead as before. Every other part is worded by the same code that
 * would answer it alone, from the same figures; a part whose data did not arrive says so.
 */
function addSecondParts(p, d, params, focus, intent) {
  const r = intent.reading;
  p.scenario.objective = r?.primary || null;
  const lost = (r?.limits || []).map(
    (l) =>
      `Ezana has no ${l.label}.${l.nearest ? ` The nearest evidence here is ${l.nearest}.` : ''}`,
  );
  const asked = new Set(r?.secondary || []);
  const parts = r?.compound
    ? intent.scenarios.filter((s) => s !== intent.primary && asked.has(OBJECTIVE_OF[s]))
    : [];
  p.parts = parts.slice(0, 2).map((id) => {
    const answers = answersIt(p, id);
    const w = words({ ...p, answers }, d, params, focus, { ...intent, primary: id });
    return { id, label: SCENARIO[id].label, answers, headline: w.headline, text: w.summary[0] };
  });
  p.unsupported = lost;
  p.summary = [
    ...lost,
    ...p.summary,
    ...p.parts.map((x) =>
      x.answers
        ? `${x.label}: ${x.headline}.${x.text ? ` ${x.text}` : ''}`
        : `${x.label} could not be answered here: ${x.headline}.`,
    ),
  ];
}

/** Whether the data the question needs arrived. If not, the answer says so and stops there. */
function answersIt(p, primary) {
  const of = {
    sector_index: p.sectorIndex,
    benchmark_why: p.study || { status: 'none' },
    income: p.income,
    liquidity: p.liquidity,
    factor: p.factors,
    macro: p.macro,
    optimization: p.optimum,
    thesis: p.thesis,
    contracts: p.contracts,
    shared_exposure: p.exposures,
    congress: p.congress,
    insiders: p.insiders,
    addition: p.screen || { status: p.upgrade ? 'plan' : 'none' },
    strategy_history: p.comparison,
    risk_adjusted: p.study?.adjusted || { status: 'none' },
    geography: p.look?.countries?.length ? p.look : { status: 'none' },
    etf_overlap: p.look?.kinds.length
      ? p.look.funds.length
        ? p.look
        : { status: 'none' }
      : p.look,
  }[primary];
  return of === undefined || of?.status === 'ok';
}

const EFFECT_OF = {
  correlation: 'correlation',
  volatility: 'volatility',
  beta: 'beta',
  drawdown: 'maxDrawdown',
  preservation: 'maxDrawdown',
};
/** How much a change helped, signed so that more is better. */
const gain = (effect, key) =>
  effect?.[key] ? (key === 'maxDrawdown' ? 1 : -1) * effect[key].change : -Infinity;

/** Every strategy turned into weights once, then replayed on one shared set of days. */
/** Several shocks at once, in the shape one shock has: `size`, `loss` and `rows` with a loss each. */
function severalShocks({
  shocks,
  bookRows,
  cash,
  betas,
  closes,
  bench,
  macro,
  allowed,
  asOf,
  question = '',
}) {
  const total = bookRows.reduce((s, x) => s + x.weight, 0) + cash;
  const factors = [...new Set(shocks.filter((s) => s.kind === 'factor').map((s) => s.target))];
  const links = {};
  const joint = {};
  const adds = allowed && canAdd(shocks);
  if (allowed && (factors.length || adds))
    for (const x of bookRows) {
      const f = factorSensitivity({ closes: closes[x.ticker], market: bench, series: macro || {} });
      links[x.ticker] = Object.fromEntries((f.rows || []).map((r) => [r.key, r]));
      if (f.together) joint[x.ticker] = f.together;
    }
  const out = stressTest({
    holdings: bookRows.map((x) => ({ ...x, weight: x.weight / total })),
    cash: cash / total,
    shocks,
    betas,
    links,
    asOf: asOf || null,
  });
  /* The same shocks with every factor added up: a second method, never mixed into the first. */
  const additive =
    adds && Object.keys(joint).length
      ? factorStress({
          holdings: bookRows.map((x) => ({ ...x, weight: x.weight / total })),
          cash: cash / total,
          shocks,
          joint,
          onTop: saysOnTop(question),
        })
      : null;
  return {
    ...out,
    additive,
    kind: 'several',
    text: out.shocks.map(shockText).join(', '),
    size: Math.abs(out.shocks[0].size),
    loss: out.impact,
    rows: out.rows.map((r) => ({ ...r, loss: r.impact })),
    missing: out.unmodelled,
    assumed: false,
  };
}

function measureStrategies({ strategies, wBook, closes, benchmark, weights, access }) {
  const scale = 1 + wBook.cash;
  const out = strategies.map((s) => {
    /* Without an instrument that could be priced there is no allocation to measure, and
       putting the money back into the same holdings would misstate the idea. */
    if (s.roles?.length && !s.candidates?.length && !s.rules.to)
      return { ...s, allocation: null, effect: null };
    const res = rebalance(wBook, { ...s.rules, to: destinationOf(s) });
    if (!res.ok) return { ...s, allocation: null, effect: null };
    const change = (f) => res.rows.filter(f).map((x) => x.ticker);
    return {
      ...s,
      allocation: {
        rows: res.rows,
        cash: res.cash,
        turnover: res.turnover,
        largest: res.largest,
        effective: res.effective,
        warnings: res.warnings,
        retained: change((x) => x.current > 0 && Math.abs(x.change) <= 0.0005),
        reduced: change((x) => x.change < -0.0005),
        raised: change((x) => x.current > 0 && x.change > 0.0005),
        added: change((x) => x.current === 0 && x.proposed > 0),
      },
      effect: null,
    };
  });
  const usable = out.filter((s) => s.allocation);
  if (!access.risk || !usable.length) return { strategies: out, panel: null };
  const live = new Set(Object.keys(weights));
  const w = usable.map((s) =>
    Object.fromEntries(
      s.allocation.rows
        .filter((x) => x.proposed > 0 && (live.has(x.ticker) || x.current === 0))
        .map((x) => [x.ticker, x.proposed / scale]),
    ),
  );
  const panel = returnsPanel({
    tickers: [...new Set([...live, ...w.flatMap((x) => Object.keys(x))])],
    closes,
    benchmark,
  });
  if (!panel || panel.n < 60) return { strategies: out, panel: null };
  const now = replayStats(weights, panel);
  usable.forEach((s, i) => {
    const after = replayStats(w[i], panel);
    s.effect = delta(now, after);
    s.replay = after;
  });
  return { strategies: out.map(({ replay, ...s }) => s), panel, now, usable };
}

function compareStrategies({ panel, now, usable }, benchmark) {
  if (!panel) return { status: 'none', reason: 'too little shared price history' };
  const row = (id, label, s, turnover, funds = []) => {
    let v = 1;
    const path = [0, ...s.daily.map((x) => (v *= 1 + x) - 1)];
    const { daily, ...stats } = s;
    return {
      id,
      label,
      ...stats,
      turnover,
      funds,
      path: thin(path.map((y, i) => ({ day: panel.dates[i], v: Number(y.toFixed(4)) }))),
    };
  };
  const all = usable.filter((s) => s.replay);
  if (!all.length) return { status: 'none', reason: 'no strategy could be replayed' };
  const bench = replayStats({ B: 1 }, { ...panel, at: new Map([['B', panel.bench]]) });
  return {
    status: 'ok',
    from: panel.dates[0],
    to: panel.dates.at(-1),
    observations: panel.n,
    rows: [
      row('current', 'Your weights today', now, 0),
      ...all.map((s) => row(s.id, s.name, s.replay, s.allocation.turnover, s.allocation.added)),
    ],
    benchmark: { ...row('benchmark', benchmark, bench, null), label: 'Benchmark' },
    method: METHODS.replay,
  };
}

/** Where the builder can send freed money: cash, rules, and the best screened instruments. */
function destinationsFor(screen, objectives, d) {
  const best = (roles, n = 1) =>
    (screen?.status === 'ok' ? screen.rows : [])
      .filter((x) => roles.includes(x.role))
      .slice(0, n)
      .map((x) => ({ ticker: x.ticker, label: x.name, sector: x.sector || 'Funds', share: 1 }));
  const out = [
    { id: 'cash', label: 'Cash' },
    { id: 'holdings', label: 'Other holdings, by size' },
  ];
  if (d.topSector && d.count > 2)
    out.push({ id: 'sectors', label: `Holdings outside ${d.topSector}` });
  out.push({ id: 'risk', label: 'Other holdings, by lowest risk' });
  for (const [id, label, roles] of [
    ['international', 'International shares', ['international']],
    ['bonds', 'Bonds', ['bonds', 'cashlike']],
    ['alternatives', 'Commodities or property', ['commodities', 'realestate']],
  ]) {
    const funds = best(roles);
    if (funds.length) out.push({ id, label: `${label} (${funds[0].ticker})`, funds });
  }
  return out;
}

/** Share of a fund already held directly, and of the portfolio it duplicates. */
function fundOverlap(fund, positions, invested) {
  if (!fund?.rows?.length) return null;
  const w = new Map();
  for (const x of fund.rows) if (x.ticker) w.set(x.ticker, (w.get(x.ticker) || 0) + x.pct / 100);
  if (!w.size) return null;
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
  return { inFund, shared, names: names.slice(0, 5), reportDate: fund.reportDate };
}

function limitationsFor(p, intent, flows, book) {
  const out = [];
  for (const id of intent.scenarios) if (SCENARIO[id].missing) out.push(SCENARIO[id].missing);
  if (p.changed)
    out.push(
      'Your holdings have changed since those strategies were shown. The limits and funds are the same; the results are for what you hold now.',
    );
  if (flows)
    out.push(
      'This account’s value includes deposits and withdrawals, so its return is not compared with the benchmark. Risk figures replay today’s weights instead.',
    );
  if (p.study?.status === 'short' && p.longer)
    out.push(
      `Beta and correlation use ${p.longer.observations} trading days, because ${p.study.observations} ${p.study.observations === 1 ? 'is' : 'are'} too few for either.`,
    );
  else if (p.study?.status === 'short')
    out.push(
      `Correlation and beta need at least ${MIN_OBS} shared trading days; ${p.study.observations} are recorded.`,
    );
  if (p.risk.status === 'none' && !p.upgrade)
    out.push(`Holding-level risk was not calculated: ${p.risk.reason}.`);
  if (p.risk.status === 'ok' && p.risk.skipped?.length)
    out.push(`Left out of risk figures for lack of prices: ${p.risk.skipped.join(', ')}.`);
  if (p.look?.missing.length)
    out.push(
      `No public holdings are stored for ${list(p.look.missing)}, so what they hold is not counted.`,
    );
  if (book.boundary === 'inferred')
    out.push(
      'This account was reset before resets were dated, so its start is worked out from the trades that explain today’s holdings and cash.',
    );
  if (p.strategies.length) {
    out.push(
      p.objectives.goals.length
        ? 'Strategies are illustrative. Sonar does not know your time horizon or tax position.'
        : 'Strategies are illustrative. Sonar does not know your goals, time horizon or tax position.',
    );
    if (p.strategies.some((s) => s.effect))
      out.push(
        'Effects are replays of fixed weights over past prices, without dividends, costs or tax. They are not forecasts.',
      );
  }
  /* Stated where the estimate itself is. */
  const fall =
    (['diversification', 'construction'].includes(intent.primary) && p.marketFall?.assumptions) ||
    p.stress?.assumptions;
  if (fall) out.push(fall.note);
  if (p.context.simulated)
    out.push('This is a mock portfolio: simulated money, not an invested account.');
  out.push('Past correlations, betas and volatility change. Research only, not financial advice.');
  return [...new Set(out)];
}

function actionsFor(p, d, intent) {
  const done = new Set(intent.scenarios);
  const a = [];
  const add = (id, scenario, label, question) =>
    !done.has(scenario) && a.push({ id, label, question: question || label });
  const risky = p.risk.status === 'ok';
  /* An answer that could not be given leads with the nearest research that can be. */
  if (!p.answers) {
    const near = {
      income: [
        'classes',
        'asset_class',
        'Show what kinds of assets I hold',
        'What is my portfolio’s asset-class allocation?',
      ],
      sector_index: [
        'sectors',
        'sector_concentration',
        'Show my sectors',
        'How concentrated is my portfolio by sector?',
      ],
      geography: [
        'sectors',
        'sector_concentration',
        'Show my sectors instead',
        'How concentrated is my portfolio by sector?',
      ],
      liquidity: [
        'size',
        'position_concentration',
        'Show my largest positions',
        'What is my largest position?',
      ],
      macro: [
        'stress',
        'stress_test',
        'Test a 20% market fall',
        'Stress test my portfolio: what if the market falls 20%?',
      ],
      factor: [
        'beta',
        'benchmark',
        'Compare with the benchmark',
        `How does my portfolio compare with ${p.context.benchmark}?`,
      ],
      shared_exposure: [
        'stress',
        'stress_test',
        'Test a 20% market fall',
        'Stress test my portfolio: what if the market falls 20%?',
      ],
      contracts: [
        'sectors',
        'sector_concentration',
        'Show my sectors',
        'How concentrated is my portfolio by sector?',
      ],
      thesis: [
        'div',
        'diversification',
        'How could I diversify?',
        'How could I diversify my portfolio?',
      ],
    }[intent.primary];
    if (near) add(...near);
    else
      add(
        'div',
        'diversification',
        'How could I diversify?',
        'How could I diversify my portfolio?',
      );
    return a;
  }
  /* The holding that moved the return most, over the same days, and the longer view of a short one. */
  const moved = intent.primary === 'attribution' ? p.attribution?.rows || [] : [];
  if (moved.length) {
    const top = moved.reduce((x, y) =>
      Math.abs(y.contribution) > Math.abs(x.contribution) ? y : x,
    );
    a.push({
      id: 'mover',
      label: `What happened to ${top.ticker} ${overPeriod(p.context.period)}`,
      question: `Why did ${top.ticker} move ${overPeriod(p.context.period)}?`,
    });
  }
  if (moved.length && p.longer)
    a.push({
      id: 'longer',
      label: `The same question over ${periodWords(p.longer.period)}`,
      question: `What drove my portfolio’s return over ${periodWords(p.longer.period)}?`,
    });
  if (p.strategies.some((s) => s.effect))
    add(
      'compare',
      'strategy_history',
      'Compare these strategies over past prices',
      'Compare these strategies for my portfolio over past prices.',
    );
  if (d.largest?.weight >= 0.15)
    add(
      'trim',
      'rebalancing',
      `Simulate reducing ${d.largest.ticker} to ${pct(starterLimits(d).position, 0)}`,
      `What happens to my portfolio if I reduce ${d.largest.ticker} to ${pct(starterLimits(d).position, 0)}?`,
    );
  if (p.look?.kinds.length && !done.has('etf_overlap') && p.look.funds.length)
    add(
      'through',
      'etf_overlap',
      'See what my funds really hold',
      'What do the funds in my portfolio overlap in?',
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
      `Why did my mock portfolio underperform ${p.context.benchmark} ${overPeriod(p.context.period)}?`,
    );
  if (!p.strategies.length)
    add('div', 'diversification', 'How could I diversify?', 'How could I diversify my portfolio?');
  if (risky)
    add(
      'add',
      'addition',
      'Which additions would be genuinely different?',
      'Which investments would add genuinely different economic exposures to my portfolio?',
    );
  return a.slice(0, 4);
}

function freshness({ val, study, risk, book, readAt, snap, d }) {
  const savedDay = val.saved ? String(val.saved).slice(0, 10) : null;
  let note = null;
  if (!val.asOf)
    note =
      'No daily closes were found for these holdings, so the last saved prices are used. Dollar amounts are withheld.';
  else if (val.stale.length)
    note = `${list(val.stale)} had no daily close, so a saved price is used. Prices are from different dates and dollar amounts are withheld.`;
  else if (val.behind.length) {
    const w = val.positions
      .filter((p) => val.behind.includes(p.ticker))
      .reduce((s, p) => s + p.value, 0);
    const one = val.behind.length === 1;
    note = `${list(val.behind)} ${one ? 'has' : 'have'} not traded since ${day(val.behindFrom)}. ${one ? 'Its' : 'Their'} last price still counts for ${pct(w / snap.invested)} of invested value here, which may be far too high, so every weight below depends on it and dollar amounts are withheld.`;
  }
  return {
    aligned: val.aligned,
    valuedAt: val.asOf,
    savedAt: savedDay,
    behind: val.behind,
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

function evidenceFor(p, val, extra) {
  const e = [
    {
      id: 'P1',
      title: `${p.context.label} holdings and cash, read ${day(p.context.readAt)}`,
      kind: 'Your account',
    },
  ];
  const add = (id, title, kind) => e.push({ id, title, kind });
  if (val.asOf)
    add(
      'P2',
      `Daily closes to ${day(val.asOf)}, adjusted for splits, dividends not included`,
      'Market data',
    );
  if (p.study)
    add(
      'P3',
      `Account value and ${p.context.benchmark} closes, ${day(p.study.from)} to ${day(p.study.to)}`,
      'Calculation',
    );
  if (p.risk.status === 'ok')
    add(
      'P4',
      `Holding returns, ${p.risk.observations} shared sessions to ${day(p.risk.to)}`,
      'Calculation',
    );
  if (p.concentration.sectors.some((s) => s.sector !== UNCLASSIFIED))
    add('P5', 'Sector reference table', 'Ezana dataset');
  if (p.look?.funds.length)
    add(
      'P6',
      `Fund holdings from SEC Form N-PORT, filings dated ${list(p.look.dates.slice(-2).map(day))}`,
      'Ezana dataset',
    );
  if (p.screen?.status === 'ok')
    add(
      'P7',
      `Screen of ${p.screen.stages[0].left + p.screen.stages[0].out.length} instruments, ${p.screen.observations} shared sessions`,
      'Calculation',
    );
  if (p.sectorIndex?.status === 'ok')
    add(
      'P16',
      `${p.sectorIndex.proxy} holdings from SEC Form N-PORT, ${day(p.sectorIndex.reportDate)}`,
      'Ezana dataset',
    );
  if (p.income?.status === 'ok')
    add('P8', `Cash dividends to ${day(p.income.asOf)}`, 'Market data');
  if (p.study?.adjusted?.status === 'ok')
    add(
      'P9',
      'Risk-free rate: 3-month Treasury yield (DGS3MO), Federal Reserve via FRED',
      'Public data',
    );
  if (p.macro?.status === 'ok')
    add(
      'P10',
      'Treasury yield, expected inflation, dollar index and oil price, via FRED',
      'Public data',
    );
  if (p.factors?.status === 'ok') add('P11', 'Factor returns from liquid funds', 'Calculation');
  if (p.look?.countries.length && extra.homeOf && Object.keys(extra.homeOf).length)
    add('P12', 'Company business addresses from SEC registration data', 'Ezana dataset');
  if (p.thesis?.status === 'ok')
    add('P13', `${p.thesis.thesis.name}, as you recorded it`, 'Your account');
  if (p.contracts?.status === 'ok')
    add(
      'P14',
      `Federal contract awards by company, fiscal ${p.contracts.year}, USAspending`,
      'Ezana dataset',
    );
  if (p.exposures?.status === 'ok')
    add('P17', 'Customer and export statements in the companies’ own filings', 'Ezana dataset');
  if (p.congress?.status === 'ok')
    add('P15', `Disclosed congressional trades since ${day(p.congress.since)}`, 'Ezana dataset');
  if (p.insiders?.status === 'ok')
    add(
      'P18',
      `Open-market trades by insiders filed since ${day(p.insiders.since)}`,
      'Ezana dataset',
    );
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
