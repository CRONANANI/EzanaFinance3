/**
 * What the price panels worked out, as evidence for the writer (Dec 28 2026).
 *
 * The catalyst and technical panels were drawn for the reader and never reached the model, so the
 * written answer explained a move without the measured move. Each result here is the panel's own
 * figure or sentence, with the dates it was measured over. Pure.
 */
export const PRICE_SOURCE = 'price_analysis';
const pct = (v) => (Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%` : null);
const base = (ticker) => ({
  category: 'calculated',
  reliability: 0.9,
  kind: 'aggregate',
  entities: [ticker],
});

export function catalystItems(s) {
  if (!s || s.status !== 'ok') return [];
  const h = s.horizon;
  const kind = (c) =>
    c.kind === 'news'
      ? 'A dated report on those days; a plausible explanation and not a confirmed cause'
      : 'A confirmed, dated event on those days; the timing fits and does not prove the cause';
  return [
    {
      ...base(s.ticker),
      title: `${s.company} share price move, ${s.window.from} to ${s.window.to}`,
      text: [
        s.answer,
        h?.note,
        h?.patternText ? `In the longer record this is ${h.patternText}.` : null,
        h?.volume
          ? `Average daily volume was ${h.volume} times that of the 60 sessions before.`
          : null,
        h?.since
          ? `Since ${h.chosen.to} the price has changed ${pct(h.since.return)} over ${h.since.sessions} sessions.`
          : null,
        h?.windows?.length
          ? `Other periods: ${h.windows.map((w) => `${w.label} ${pct(w.return)}`).join(', ')}.`
          : null,
        s.limitations?.[0],
      ]
        .filter(Boolean)
        .join(' '),
      date: s.window.to,
      period: { from: s.window.from, to: s.window.to, label: `${s.window.from} to ${s.window.to}` },
    },
    ...(s.catalysts || []).slice(0, 4).map((c) => ({
      ...base(s.ticker),
      title: `${c.title} (${c.date})`,
      text: `${(c.observed || []).join(' ')} ${kind(c)}. Price: ${c.marketReaction}.`,
      url: (s.sources || []).find((x) => c.sourceIds?.includes(x.id) && x.url)?.url || null,
      date: c.date,
      restsOn: [c.kind === 'filing' ? 'corporate_events' : 'price_performance'],
    })),
  ];
}

/** When the closes show no such move, that is the finding. */
export const noMoveItem = (ticker, horizon) =>
  horizon?.premise === 'not_seen'
    ? { ...base(ticker), title: `${ticker} share price, periods checked`, text: horizon.note }
    : null;

export function technicalItems(s) {
  const L = s?.latest;
  if (!L || !Number.isFinite(L.close)) return [];
  const last = s.series?.at(-1) || {};
  const f = (k, v, d = 2, u = '') => (Number.isFinite(v) ? `${k} ${v.toFixed(d)}${u}` : null);
  return [
    {
      ...base(s.symbol),
      title: `${s.symbol} technical readings, ${s.asOf}`,
      text: `At the ${s.asOf} close: ${[
        f('close $', L.close).replace('$ ', '$'),
        f('50-day average', last.sma50 ?? L.sma50),
        f('200-day average', last.sma200 ?? L.sma200),
        f('RSI (14 days)', s.rsi?.value, 1),
        f('MACD', L.macd),
        f('MACD signal line', L.macdSignal),
        f('30-day realized volatility, annualized', L.realizedVol30Pct, 1, '%'),
      ]
        .filter(Boolean)
        .join(', ')}. These describe past prices and are not a forecast.`,
      date: s.asOf,
    },
  ];
}
