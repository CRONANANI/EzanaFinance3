/**
 * The evidence bundle of a portfolio answer (Dec 27 2026): every figure the narrative may
 * state, once, with an id, what it measures and exactly how it is written.
 *
 *   { id: 'F3', kind: 'beta', label: 'Beta to SPY', value: 1.33, text: '1.33', of: 'portfolio' }
 *
 * synthesis.js lets a model write only with these. Shares and ratios only: no dollar amount,
 * quantity, account id or name of the reader is in the sheet, so none reaches a model.
 */
import { fix, isNum, num, pct, sgn } from './format.js';

const RATIO = new Set(['correlation', 'beta', 'sharpe', 'count', 'factor', 'days', 'effective']);

export function factSheet(p) {
  const out = [];
  const add = (kind, label, value, { text = null, of = 'portfolio' } = {}) => {
    if (!isNum(value) || out.length >= 140) return;
    const signed = ['return', 'alpha', 'effect'].includes(kind);
    out.push({
      id: `F${out.length + 1}`,
      kind,
      label,
      value,
      text:
        text ??
        (kind === 'count'
          ? fix(value, 0)
          : RATIO.has(kind)
            ? num(value, kind === 'effective' || kind === 'days' ? 1 : 2)
            : signed
              ? sgn(value)
              : pct(value)),
      of,
    });
  };
  const B = p.context?.benchmark;
  if (p.status !== 'ok') return out;
  add('count', 'Number of holdings', p.context.holdings);
  const s = p.study;
  if (s) {
    add('return', `Portfolio return over ${p.context.period}`, s.portfolioReturn);
    add('return', `${B} return over ${p.context.period}`, s.benchmarkReturn, { of: B });
    add('return', `Portfolio return less ${B}`, s.activeReturn);
    add('count', 'Trading days compared', s.observations);
  }
  if (s?.status === 'ok') {
    add('correlation', `Daily correlation with ${B}`, s.correlation);
    add('beta', `Beta to ${B}`, s.beta);
    add('explained', `Share of daily variance ${B} explains`, s.r2);
    add('volatility', 'Portfolio volatility, annualized', s.volatility);
    add('volatility', `${B} volatility, annualized`, s.benchmarkVolatility, { of: B });
    add('trackingError', 'Tracking error, annualized', s.trackingError);
    add('drawdown', 'Largest fall in the period', s.maxDrawdown);
    add('drawdown', `${B} largest fall in the period`, s.benchmarkMaxDrawdown, { of: B });
    if (s.adjusted?.status === 'ok') {
      add('sharpe', 'Sharpe ratio', s.adjusted.sharpe);
      add('sharpe', 'Error of the Sharpe ratio', s.adjusted.sharpeError);
      add('sharpe', `${B} Sharpe ratio`, s.adjusted.benchmarkSharpe, { of: B });
      add('alpha', 'Alpha a year after beta', s.adjusted.alpha?.value);
      add('alpha', 'Error of alpha', s.adjusted.alpha?.se);
    }
  }
  const c = p.concentration;
  for (const x of c.sectors.slice(0, 5))
    add('weight', `${x.sector} share of invested value`, x.weight, { of: x.sector });
  for (const x of c.holdings.slice(0, 8))
    add('weight', `${x.ticker} share of invested value`, x.weight, { of: x.ticker });
  add('weight', 'Top five holdings, share of invested value', c.top5);
  add('effective', 'Effective number of holdings', c.effective);
  for (const x of c.classes)
    add('weight', `${x.label}, share of the account`, x.weight, { of: x.label });
  if (p.risk.status === 'ok') {
    for (const h of [...p.risk.holdings].sort((a, b) => b.riskShare - a.riskShare).slice(0, 5))
      add('riskShare', `${h.ticker} share of measured risk`, h.riskShare, { of: h.ticker });
    const three = [...p.risk.holdings]
      .filter((h) => isNum(h.riskShare))
      .sort((a, b) => b.riskShare - a.riskShare)
      .slice(0, 3);
    if (three.length === 3) {
      const share = three.reduce((x, h) => x + h.riskShare, 0);
      add('riskShare', 'Top three holdings, share of measured risk', share, {
        text: pct(share, 0),
      });
    }
    add('correlation', 'Average correlation between holdings', p.risk.averageCorrelation, {
      of: 'holdings',
    });
  }
  if (p.riskLead)
    add('weight', `${p.riskLead.ticker} share of ${p.riskLead.base}`, p.riskLead.weight, {
      of: p.riskLead.ticker,
    });
  if (p.inside?.n > 1) {
    add('count', `${p.inside.sector} holdings`, p.inside.n, { of: p.inside.sector });
    add('correlation', `Average correlation among ${p.inside.sector} holdings`, p.inside.average, {
      of: p.inside.sector,
    });
    add('effective', `Separate bets those ${p.inside.sector} holdings are worth`, p.inside.bets, {
      of: p.inside.sector,
    });
  }
  for (const x of p.strategies) {
    if (!x.effect) continue;
    for (const [k, word] of [
      ['volatility', 'volatility'],
      ['correlation', `correlation with ${B}`],
      ['beta', 'beta'],
      ['maxDrawdown', 'largest fall'],
    ]) {
      const e = x.effect[k];
      if (!e) continue;
      const kind = k === 'maxDrawdown' ? 'drawdown' : k;
      add(kind, `${x.name}: ${word} before`, e.from, { of: x.id });
      add(kind, `${x.name}: ${word} after`, e.to, { of: x.id });
    }
    add('turnover', `${x.name}: share of invested value sold`, x.allocation?.turnover, {
      of: x.id,
    });
  }
  if (p.marketFall) {
    const { size, now, rows } = p.marketFall;
    add('scenario', `Hypothetical fall in ${B}`, size, { text: pct(size, 0), of: B });
    add('effect', `Implied for today’s weights if ${B} fell that much`, now);
    for (const x of rows)
      add('effect', `Implied for ${x.name} if ${B} fell that much`, x.move, { of: x.id });
  }
  if (p.screen?.status === 'ok') {
    for (const x of p.screen.rows.slice(0, 3)) {
      add('volatility', `Portfolio volatility with ${x.ticker} added`, x.impact.volatility.to, {
        of: x.ticker,
      });
      add('correlation', `Correlation with ${B} with ${x.ticker} added`, x.impact.correlation.to, {
        of: x.ticker,
      });
      add(
        'independence',
        `${x.ticker} movement not explained by the portfolio or ${B}`,
        x.independence,
        { of: x.ticker },
      );
    }
    add('volatility', 'Portfolio volatility before any addition', p.screen.before.volatility);
    add('allocation', 'Account share each addition is tested at', p.screen.share);
  }
  const L = p.look;
  if (L?.status === 'ok' && L.kinds.length) {
    for (const x of L.companies.slice(0, 3))
      add('weight', `${x.ticker} including what funds hold`, x.weight, { of: x.ticker });
    for (const x of L.sectors.slice(0, 3))
      add('weight', `${x.sector} including what funds hold`, x.weight, { of: x.sector });
  }
  if (L?.countries?.length)
    for (const x of L.countries.slice(0, 4))
      add('weight', `Based in ${x.name}`, x.weight, { of: x.name });
  if (L?.countries?.length)
    add(
      'weight',
      'Based outside the United States',
      L.countries.filter((x) => x.code !== 'US').reduce((s, x) => s + x.weight, 0),
    );
  if (p.income?.status === 'ok') {
    add('yield', 'Trailing dividend yield', p.income.yield);
    add('share', 'Largest payer share of income', p.income.topShare, {
      of: p.income.rows[0]?.ticker,
    });
    add('share', 'Portfolio covered by dividend history', p.income.coverage);
  }
  if (p.factors?.status === 'ok') {
    for (const x of p.factors.rows) add('factor', `${x.label} loading`, x.value, { of: x.id });
    add('explained', 'Share of movement the factors explain', p.factors.r2);
    add('explained', 'Share of movement the factors do not capture', 1 - p.factors.r2);
    add('count', 'Trading days in the factor estimate', p.factors.observations);
  }
  if (p.macro?.status === 'ok')
    for (const x of p.macro.rows)
      add('effect', `Portfolio move with ${x.says}`, x.effect, {
        of: x.key,
        text: sgn(x.effect, 2),
      });
  if (p.macro?.status === 'ok' && p.macro.rows[0])
    add('count', 'Trading days in the sensitivity estimate', p.macro.rows[0].observations);
  if (p.stress) add('loss', 'Loss of the account in the shock', p.stress.loss);
  if (p.optimum?.status === 'ok') {
    add('volatility', 'Current weights, volatility on unseen days', p.optimum.current.tested);
    for (const x of p.optimum.rows)
      add('volatility', `${x.label}, volatility on unseen days`, x.tested, { of: x.id });
  }
  if (p.contracts?.status === 'ok') {
    add(
      'share',
      'Invested value in companies that lean on federal contracts',
      p.contracts.dependent,
    );
    for (const x of p.contracts.rows.slice(0, 3))
      add('share', `${x.ticker} federal contracts over revenue`, x.ofRevenue, { of: x.ticker });
  }
  if (p.attribution?.rows)
    for (const x of [...p.attribution.rows]
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
      .slice(0, 5))
      add('return', `${x.ticker} contribution to return`, x.contribution, { of: x.ticker });
  return out;
}
