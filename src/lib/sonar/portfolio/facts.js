/**
 * The evidence bundle of a portfolio answer (Dec 27 2026): every figure the narrative may
 * state, once, with an id, what it measures and exactly how it is written.
 *
 *   { id: 'F3', kind: 'beta', label: 'Beta to SPY', value: 1.33, text: '1.33', of: 'portfolio',
 *     basis: 'recorded' }
 *
 * synthesis.js lets a model write only with these. Shares and ratios only: no dollar amount,
 * quantity, account id or name of the reader is in the sheet, so none reaches a model.
 */
import { fix, isNum, num, pct, sgn } from './format.js';
import { overPeriod } from './period.js';

const RATIO = new Set(['correlation', 'beta', 'sharpe', 'count', 'factor', 'days', 'effective']);

export function factSheet(p) {
  const out = [];
  /* What the figure was measured on (finance/interpretation.js BASIS). */
  const account = p.context?.simulated ? 'practice' : 'recorded';
  const add = (kind, label, value, { text = null, of = 'portfolio', basis = 'holdings' } = {}) => {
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
      basis,
    });
  };
  const B = p.context?.benchmark;
  if (p.status !== 'ok') return out;
  add('count', 'Number of holdings', p.context.holdings);
  const s = p.study;
  if (s) {
    add('return', `Portfolio return ${overPeriod(p.context.period)}`, s.portfolioReturn, {
      basis: account,
    });
    add('return', `${B} return ${overPeriod(p.context.period)}`, s.benchmarkReturn, {
      of: B,
      basis: account,
    });
    add('return', `Portfolio return less ${B}`, s.activeReturn, { basis: account });
    add('count', 'Trading days compared', s.observations, { basis: account });
  }
  if (s?.status === 'ok') {
    add('correlation', `Daily correlation with ${B}`, s.correlation, { basis: account });
    add('beta', `Beta to ${B}`, s.beta, { basis: account });
    add('explained', `Share of past daily variation a straight-line model on ${B} explains`, s.r2, {
      basis: account,
    });
    add('volatility', 'Portfolio volatility, annualized', s.volatility, { basis: account });
    add('volatility', `${B} volatility, annualized`, s.benchmarkVolatility, {
      of: B,
      basis: account,
    });
    add('trackingError', 'Tracking error, annualized', s.trackingError, { basis: account });
    add('drawdown', 'Largest fall in the period', s.maxDrawdown, { basis: account });
    add('drawdown', `${B} largest fall in the period`, s.benchmarkMaxDrawdown, {
      of: B,
      basis: account,
    });
    if (s.adjusted?.status === 'ok') {
      add('sharpe', 'Sharpe ratio', s.adjusted.sharpe, { basis: account });
      add('sharpe', 'Error of the Sharpe ratio', s.adjusted.sharpeError, { basis: account });
      add('sharpe', `${B} Sharpe ratio`, s.adjusted.benchmarkSharpe, { of: B, basis: account });
      add('alpha', 'Alpha a year after beta', s.adjusted.alpha?.value, { basis: account });
      add('alpha', 'Error of alpha', s.adjusted.alpha?.se, { basis: account });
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
      add(kind, `${x.name}: ${word} before`, e.from, { of: x.id, basis: 'replay' });
      add(kind, `${x.name}: ${word} after`, e.to, { of: x.id, basis: 'replay' });
    }
    add('turnover', `${x.name}: share of invested value sold`, x.allocation?.turnover, {
      of: x.id,
    });
  }
  if (p.marketFall) {
    const { size, now, rows } = p.marketFall;
    add('scenario', `Hypothetical fall in ${B}`, size, {
      text: pct(size, 0),
      of: B,
      basis: 'hypothetical',
    });
    add('effect', `Implied for today’s weights if ${B} fell that much`, now, {
      basis: 'hypothetical',
    });
    for (const x of rows)
      add('effect', `Implied for ${x.name} if ${B} fell that much`, x.move, {
        of: x.id,
        basis: 'hypothetical',
      });
  }
  if (p.screen?.status === 'ok') {
    for (const x of p.screen.rows.slice(0, 3)) {
      add('volatility', `Portfolio volatility with ${x.ticker} added`, x.impact.volatility.to, {
        of: x.ticker,
        basis: 'replay',
      });
      add('correlation', `Correlation with ${B} with ${x.ticker} added`, x.impact.correlation.to, {
        of: x.ticker,
        basis: 'replay',
      });
      add(
        'independence',
        `${x.ticker} movement not explained by the portfolio or ${B}`,
        x.independence,
        { of: x.ticker, basis: 'replay' },
      );
    }
    add('volatility', 'Portfolio volatility before any addition', p.screen.before.volatility, {
      basis: 'replay',
    });
    add('allocation', 'Account share each addition is tested at', p.screen.share);
  }
  const L = p.look;
  if (L?.status === 'ok' && L.kinds.length) {
    for (const x of L.companies.slice(0, 3))
      add('weight', `${x.ticker} including what funds hold`, x.weight, { of: x.ticker });
    for (const x of L.sectors.slice(0, 3))
      add('weight', `${x.sector} including what funds hold`, x.weight, { of: x.sector });
  }
  if (p.sectorIndex?.status === 'ok') {
    add('coverage', `Share of ${B} with a recorded sector`, p.sectorIndex.coverage.index, {
      text: pct(p.sectorIndex.coverage.index, 0),
      of: B,
    });
    add('coverage', 'Share of holdings with a recorded sector', p.sectorIndex.coverage.own, {
      text: pct(p.sectorIndex.coverage.own, 0),
    });
    add('weight', `Invested value in companies ${B} also holds`, p.sectorIndex.inIndex, {
      text: pct(p.sectorIndex.inIndex, 0),
    });
  }
  if (p.sectorIndex?.status === 'ok')
    for (const x of p.sectorIndex.rows.slice(0, 5)) {
      add('weight', `${x.sector} in the portfolio, funds opened`, x.own, { of: x.sector });
      add('weight', `${x.sector} in ${B}`, x.index, { of: B });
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
  if (p.stress)
    add('loss', 'Loss of the account in the shock', p.stress.loss, { basis: 'hypothetical' });
  if (p.optimum?.status === 'ok') {
    add('volatility', 'Current weights, volatility on unseen days', p.optimum.current.tested, {
      basis: 'replay',
    });
    for (const x of p.optimum.rows)
      add('volatility', `${x.label}, volatility on unseen days`, x.tested, {
        of: x.id,
        basis: 'replay',
      });
  }
  if (p.contracts?.status === 'ok') {
    add(
      'share',
      'Invested value in companies with large federal commitments for their size',
      p.contracts.dependent,
    );
    for (const x of p.contracts.rows.slice(0, 3))
      add('share', `${x.ticker} federal commitments against a year’s revenue`, x.ofRevenue, {
        of: x.ticker,
      });
  }
  if (p.exposures?.status === 'ok')
    for (const x of p.exposures.rows.slice(0, 4)) {
      add('share', `Invested value in companies tied to ${x.label}`, x.held);
      if (x.ofRevenue != null)
        add('share', `Reported revenue of the holdings from ${x.label}, by weight`, x.ofRevenue);
      if (x.scale != null)
        add('share', `Commitments from ${x.label} against a year’s revenue, by weight`, x.scale);
    }
  if (p.attribution?.rows)
    for (const x of [...p.attribution.rows]
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
      .slice(0, 5))
      add('return', `${x.ticker} contribution to return`, x.contribution, {
        of: x.ticker,
        basis: account,
      });
  return out;
}
