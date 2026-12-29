/**
 * The daily prices and economic series behind a sensitivity question about one company (Phase VI,
 * Dec 28 2026): two bounded price requests and the four series the portfolio analysis already reads. No
 * model call. The arithmetic is scenario/sensitivity.js.
 */
import { MACRO_SERIES } from '../portfolio/regress.js';
import { factorSensitivity } from '../scenario/sensitivity.js';

const YEARS = 2;
/* Adjusted for splits at least. Both kinds are price moves; dividends are a small part of a day. */
const ADJUSTED = new Set(['splits', 'splits_dividends']);

const within = (p, ms) => {
  let t;
  return Promise.race([
    Promise.resolve(p).catch(() => null),
    new Promise((r) => {
      t = setTimeout(() => r(null), ms);
    }),
  ]).finally(() => clearTimeout(t));
};

export async function buildSensitivityPanel({
  ticker,
  getOhlcv,
  getMacro,
  now = new Date(),
  ms = 6000,
}) {
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - YEARS * 365 * 864e5).toISOString().slice(0, 10);
  const [own, market, ...macro] = await Promise.all([
    within(getOhlcv(ticker, from, to), ms),
    within(getOhlcv('SPY', from, to), ms),
    ...MACRO_SERIES.map((m) => within(getMacro(m.id, from), ms)),
  ]);
  const none = (why) => ({ ticker, status: 'none', why });
  if (!own?.bars?.length || !market?.bars?.length)
    return none('Daily prices were not read for the company and the market.');
  if (!ADJUSTED.has(own.adjustment) || !ADJUSTED.has(market.adjustment))
    return none(
      'The daily prices do not say that they are adjusted for splits, so their changes cannot be used.',
    );
  return {
    ticker,
    ...factorSensitivity({
      closes: own.bars,
      market: market.bars,
      series: Object.fromEntries(MACRO_SERIES.map((m, i) => [m.id, macro[i] || []])),
    }),
  };
}
