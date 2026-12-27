/**
 * Page findings (Dec 27 2026): the figures a page has already loaded, in the form the research
 * signals read (research-signals.js). Each builder takes the page's own data and adds nothing:
 * no request and no new financial calculation, only shares and differences of values on screen.
 * A value that is missing stays missing. Rounded, so a ticking price is not a new finding.
 *
 * Pure and client-safe.
 */
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round = (v, step) => (v == null ? null : Number((Math.round(v / step) * step).toFixed(4)));
const isoDay = (v) => {
  const t = typeof v === 'number' ? v : Date.parse(v || '');
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
};
/* Drops the figures that have no value, so a page can list every one it might have. */
const figures = (o) => {
  const out = Object.fromEntries(Object.entries(o).filter(([, m]) => m && m.value != null));
  return Object.keys(out).length ? out : null;
};

const FUND = /\b(etf|fund)s?\b/i;
const UNKNOWN_SECTOR = /^(|unclassified|unknown|other|n\/a|etf|fund|diversified|cash)$/i;

/**
 * A list of holdings: { value, symbol|ticker, name?, type?, sector? } rows. `cash` is the
 * account's cash when the page shows it.
 */
export function holdingFacts(rows, { cash = null } = {}) {
  const list = (Array.isArray(rows) ? rows : []).map((r) => ({
    value: Math.max(0, num(r?.value) || 0),
    id: String(r?.symbol || r?.ticker || ''),
    name: r?.name || r?.symbol || r?.ticker || '',
    fund: FUND.test(`${r?.type || ''} ${r?.sector || ''}`),
    sector: String(r?.sector || '').trim(),
  }));
  const total = list.reduce((a, r) => a + r.value, 0);
  const funds = list.filter((r) => r.fund).length;
  const facts = { holdings: list.length, topWeight: null, funds };
  if (!(total > 0)) return facts;
  const top = list.reduce((a, r) => (r.value > a.value ? r : a));
  facts.topWeight = round(top.value / total, 0.05);
  const sectors = new Map();
  for (const r of list)
    if (!r.fund && !UNKNOWN_SECTOR.test(r.sector))
      sectors.set(r.sector, (sectors.get(r.sector) || 0) + r.value);
  const [sector, sectorValue] = [...sectors].sort((a, b) => b[1] - a[1])[0] || [];
  const classified = [...sectors.values()].reduce((a, b) => a + b, 0) / total;
  const c = num(cash);
  facts.metrics = figures({
    /* One fund as the largest holding is not one company. */
    topWeight:
      top.fund || !top.id
        ? null
        : {
            value: facts.topWeight,
            entity: { type: 'holding', id: top.id, name: top.name },
          },
    sectorWeight: sector
      ? {
          value: round(sectorValue / total, 0.05),
          coverage: classified,
          entity: { type: 'sector', id: sector, name: sector },
        }
      : null,
    funds: { value: funds },
    topFive:
      list.length >= 10
        ? {
            value: round(
              list
                .map((r) => r.value)
                .sort((a, b) => b - a)
                .slice(0, 5)
                .reduce((a, b) => a + b, 0) / total,
              0.05,
            ),
          }
        : null,
    cashShare: c != null && c >= 0 ? { value: round(c / (total + c), 0.05) } : null,
    /* Only when every holding is a plain stock: the page does not say what a fund holds. */
    assetClasses: !funds && classified >= 0.95 ? { value: 1 } : null,
  });
  return facts;
}

/**
 * Performance against the benchmark and the page's own risk figures, added to holdingFacts().
 * `basis` says what beta, correlation, volatility, tracking error and drawdown describe: 'actual'
 * (the account's recorded values) or 'replay' (today's holdings over past prices). One call
 * carries one basis, so the two are never compared with each other.
 */
export function withRiskFindings(
  facts,
  {
    relativeReturn = null,
    period = null,
    beta,
    correlation,
    volatilityRatio,
    trackingError,
    drawdown,
    basis = null,
    holdings,
  } = {},
) {
  const top = (Array.isArray(holdings) ? holdings : [])
    .filter((h) => num(h.riskShare) != null && num(h.weight) != null)
    .sort((a, b) => b.riskShare - a.riskShare)[0];
  const add = figures({
    relativeReturn: { value: round(num(relativeReturn), 0.01), period },
    beta: { value: round(num(beta), 0.05), period, basis },
    correlation: { value: round(num(correlation), 0.05), period, basis },
    volatilityRatio: { value: round(num(volatilityRatio), 0.1), period, basis },
    trackingError: { value: round(num(trackingError), 0.01), period, basis },
    drawdown: { value: round(num(drawdown), 0.01), period, basis },
    riskShare: top
      ? {
          value: round(top.riskShare, 0.05),
          compare: round(top.weight, 0.01),
          entity: { type: 'holding', id: top.ticker, name: top.name || top.ticker },
        }
      : null,
  });
  return add ? { ...facts, metrics: { ...facts.metrics, ...add } } : facts;
}

/** The Company view's snapshot (useCompanyResearch) and the metric set behind it. */
export function companyFacts(research) {
  if (!research) return null;
  const m = research.metrics || {};
  const q = research.quote || {};
  const rows = research.peers?.rows || [];
  const self = rows.find((r) => r.isSelf);
  const peers = rows.filter((r) => !r.isSelf);
  const priced = peers.filter((r) => num(r.pe) > 0);
  const day = num(m.dailyDeviation);
  const metrics = figures({
    revenueGrowth: { value: num(m.revGrowthYoY), compare: num(m.revGrowth5Y) },
    operatingMargin: { value: num(m.opMargin), compare: num(m.opMargin5Y) },
    earningsGrowth: { value: num(m.epsGrowthYoY) },
    debtToEquity: { value: num(m.debtToEquity) },
    /* A median of fewer than three peers is not a comparison. */
    peRatio:
      priced.length >= 3 && num(self?.pe) > 0
        ? {
            value: num(self.pe),
            compare: num(research.peers.medianPe),
            coverage: priced.length / peers.length,
          }
        : null,
    dayMove:
      day > 0
        ? { value: round(num(q.changePct), 0.5), compare: day, asOf: isoDay(toMs(q.asOf)) }
        : null,
  });
  return metrics ? { metrics } : null;
}
/* A quote's time comes in seconds or milliseconds. */
const toMs = (t) => (num(t) == null ? null : num(t) < 1e12 ? num(t) * 1000 : num(t));

/** Agency rulings: the sector whose rules grew most, from ruleActivity(). */
export function ruleFacts(activity) {
  const top = (activity || [])
    .filter((a) => a.prior >= 10)
    .sort((a, b) => b.recent / b.prior - a.recent / a.prior)[0];
  if (!top) return null;
  const name =
    { finance: 'Financials', industrials: 'Industrials' }[top.id] || SECTOR_LABEL[top.id];
  return {
    metrics: {
      ruleCount: {
        value: top.recent,
        compare: top.prior,
        asOf: top.to,
        period: `${top.from} to ${top.to}`,
        entity: { type: 'sector', id: top.id, name },
      },
    },
  };
}
const SECTOR_LABEL = { healthcare: 'Healthcare', technology: 'Technology', energy: 'Energy' };

/** Attention: the topic whose views moved most between two complete windows. */
export function attentionFacts(rows) {
  const top = (rows || [])
    .filter((r) => r.change != null)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  return top
    ? {
        metrics: {
          attentionChange: {
            value: round(top.change, 0.01),
            asOf: top.to,
            period: `${top.from} to ${top.to}`,
            entity: { type: 'topic', id: top.id, name: top.name, ticker: top.ticker || null },
          },
        },
      }
    : null;
}

/** Institutional ownership: the stock whose number of reporting managers grew most, from a
 *  complete quarter's overview. `quarter` is its last day. */
export function holderFacts(breadth, quarter) {
  const top = (breadth || [])
    .filter((b) => b.ticker && b.holdersPrior >= 20)
    .sort((a, b) => b.holdersNow / b.holdersPrior - a.holdersNow / a.holdersPrior)[0];
  return top && isoDay(quarter)
    ? {
        metrics: {
          holders: {
            value: top.holdersNow,
            compare: top.holdersPrior,
            asOf: isoDay(quarter),
            entity: { type: 'security', id: top.ticker, name: top.ticker },
          },
        },
      }
    : null;
}

/** A dataset page's one figure about one country. */
export function countryFigure(metric, { iso3, name, value, asOf }) {
  return iso3 && name && num(value) != null
    ? {
        metrics: {
          [metric]: {
            value: num(value),
            asOf: asOf || null,
            entity: { type: 'country', id: iso3, name },
          },
        },
      }
    : null;
}
