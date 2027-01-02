/**
 * The stored prices behind commodity/studies.js (Jan 2 2027). SERVER ONLY.
 *
 * One bounded read for each market from macro_series_values, and one for oil output by country. No provider is
 * called and no model. Each read has its own outcome, so a market that did not answer costs its own row and the
 * answer says so, and "no data" is never the word for a read that failed.
 */
import 'server-only';
import { withTimeout } from '@/lib/with-timeout';
import { COMMODITY, COMPARED } from './universe.js';
import { episodesFor } from './episodes.js';
import { monthIndex, monthOf } from '../finmodel/event-study.js';

const TABLE = 'macro_series_values';
/* 803 months are on record, and the database returns at most a thousand rows. */
const CAP = 1000;
/* Shorter windows need room before the long sample starts. */
const SINCE = '1999-12';
const OUTPUT = 'EIA.1.57.TBPD';
/* What gold is usually set against: the dollar's broad value and the US policy rate less inflation. */
const AGAINST = {
  dollar: { source: 'bis', key: 'WS_EER:M.N.B.US' },
  policy: { source: 'bis', key: 'WS_CBPOL:M.US' },
  cpi: { source: 'imf', key: 'IMF.CPI:dataflow.USA.CPI._T.IX.M' },
};
/* Markets with a traded contract of their own in the daily feed (commodity-stats.js ids). */
const DAILY = { brent: 'brent', wti: 'oil', gold: 'gold', silver: 'silver', copper: 'copper' };

async function readSeries(admin, { source, key, since, until }, ms) {
  const r = await withTimeout(
    Promise.resolve().then(() => {
      let q = admin
        .from(TABLE)
        .select('period, value')
        .eq('source', source)
        .eq('series_key', key)
        .gte('period', since);
      if (until) q = q.lte('period', until);
      return q.order('period', { ascending: true }).limit(CAP);
    }),
    ms,
    `prices ${key}`,
  );
  if (!r.ok) return { rows: [], outcome: r.timedOut ? 'timeout' : 'failed' };
  if (r.value?.error) return { rows: [], outcome: 'failed' };
  const rows = (r.value?.data || [])
    .filter((x) => /^\d{4}-\d{2}$/.test(String(x.period)))
    .map((x) => ({
      period: String(x.period),
      value: x.value == null || !Number.isFinite(Number(x.value)) ? null : Number(x.value),
    }));
  return { rows, outcome: rows.length ? 'ok' : 'empty' };
}
/* A read that failed is tried once more. One that was empty is not. */
const patient = async (admin, q, ms) => {
  const first = await readSeries(admin, q, ms);
  return first.outcome === 'failed' ? readSeries(admin, q, ms) : first;
};

/**
 * @param {object} admin
 * @param {object} ask  ask.js shockAsk()
 * @returns {Promise<{ series, output, outcomes, daily }>}
 */
export async function readShocks(
  admin,
  ask,
  { now = new Date(), ms = 4000, getDaily = null } = {},
) {
  const asOf = now.toISOString().slice(0, 7);
  const { main, older } = episodesFor({
    kinds: ask.kinds,
    named: ask.named,
    group: COMMODITY[ask.lead].group,
    years: ask.years,
    asOf,
  });
  const earliest = [...main].map((e) => e.month).sort()[0] || SINCE;
  const since = [
    monthOf(monthIndex(earliest) - 4),
    SINCE,
    ...(ask.years ? [`${Number(ask.years.from) - 1}-01`] : []),
  ].sort()[0];
  const ids = [...new Set([ask.lead, ...ask.compare, ...COMPARED])];
  const wants = ids.map((id) => ({
    id,
    q: { source: 'pinksheet', key: COMMODITY[id].key, since, until: asOf },
  }));
  if (older.length)
    wants.push({
      id: 'arab_light',
      q: {
        source: 'pinksheet',
        key: COMMODITY.arab_light.key,
        since: '1972-01',
        until: COMMODITY.arab_light.until,
      },
    });
  const lands =
    COMMODITY[ask.lead].group === 'oil' ? [...new Set(main.flatMap((e) => e.output))] : [];
  /* Daily closes, for the events they reach back to. One request at most, and nothing waits for it to be right. */
  const days = main
    .map((e) => e.day)
    .filter((d) => d && monthIndex(d.slice(0, 7)) > monthIndex(asOf) - 58)
    .sort();
  const dailyId = DAILY[ask.lead];
  const dailyP =
    getDaily && dailyId && days.length && ask.events
      ? withTimeout(
          Promise.resolve().then(() =>
            getDaily(
              dailyId,
              new Date(Date.parse(days[0]) - 50 * 864e5).toISOString().slice(0, 10),
              { full: true },
            ),
          ),
          ms,
          'daily prices',
        )
      : null;
  const against = COMMODITY[ask.lead].group === 'haven' ? Object.keys(AGAINST) : [];
  const [prices, made, day, other] = await Promise.all([
    Promise.all(wants.map((w) => patient(admin, w.q, ms))),
    Promise.all(
      lands.map((c) =>
        patient(admin, { source: 'eia', key: `${OUTPUT}:${c}`, since: '2010-01', until: asOf }, ms),
      ),
    ),
    dailyP,
    Promise.all(
      against.map((k) => patient(admin, { ...AGAINST[k], since: SINCE, until: asOf }, ms)),
    ),
  ]);
  /* The second source gives another price for the same name, so it is not used for this. */
  const daily = day?.ok && day.value?.feed === 'primary' && !day.value.proxy ? day.value : null;
  const series = {};
  const outcomes = {};
  wants.forEach((w, i) => {
    outcomes[w.id] = prices[i].outcome;
    if (prices[i].outcome === 'ok') series[w.id] = { rows: prices[i].rows };
  });
  const output = {};
  lands.forEach((c, i) => {
    if (made[i].outcome === 'ok')
      output[c] = Object.fromEntries(made[i].rows.map((r) => [r.period, r.value]));
  });
  /* Kept apart from the prices: these explain the market and are not one of them. */
  const drivers = Object.fromEntries(
    against.map((k, i) => [k, other[i]]).filter(([, r]) => r.outcome === 'ok'),
  );
  return { series, output, outcomes, daily, drivers };
}
