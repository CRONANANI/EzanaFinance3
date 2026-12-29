/**
 * What a question that joins datasets needs beside the sources already planned (Phase VII, Dec 29 2026):
 * disclosed trades with both of their dates and daily prices, and a longer run of page views. Bounded, no model.
 * Each part fails to nothing on its own. The arithmetic is in sonar/cross/.
 */
import { getSubmissions } from '@/lib/sec-edgar';
import { cikOf, spellings } from './sources-corporate';
import { matchSummary, namesOf, openDeals, successionLinks } from '@/lib/sonar/entities/timeline';
import { disclosureStudy } from '@/lib/sonar/cross/disclosures';

const DAY = 864e5;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const within = (p, ms) => {
  let t;
  return Promise.race([
    Promise.resolve(p).catch(() => null),
    new Promise((r) => {
      t = setTimeout(() => r(null), Math.max(0, ms));
    }),
  ]).finally(() => clearTimeout(t));
};
/* The same prices for both sides of the comparison, adjusted for splits at least. */
const ADJUSTED = new Set(['splits', 'splits_dividends']);

async function trades(admin, ticker, now) {
  const { data, error } = await admin
    .from('congress_trades')
    .select('bioguide_id, type, transaction_date, disclosure_date, amount_min, amount_max')
    .in('ticker', spellings(ticker))
    .gte('disclosure_date', iso(now.getTime() - 730 * DAY))
    .order('disclosure_date', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return (data || []).map((t) => ({ ...t, member: t.bioguide_id }));
}

/** Views of the articles tied to one company. Read in pages, because one read is capped. */
export async function attentionTopics(admin, ticker, { now = new Date(), days = 1200 } = {}) {
  const { data: topics, error } = await admin
    .from('whispers_wiki_topics')
    .select('id, label')
    .in('ticker', spellings(ticker))
    .eq('verified_mapping', true)
    .limit(4);
  if (error || !topics?.length) return [];
  const since = iso(now.getTime() - days * DAY);
  return Promise.all(
    topics.map(async (t) => {
      const points = [];
      for (let from = 0; from < 3000; from += 1000) {
        // eslint-disable-next-line no-await-in-loop
        const { data } = await admin
          .from('whispers_wiki_pageviews')
          .select('observation_date, views')
          .eq('topic_id', t.id)
          .eq('access', 'all-access')
          .eq('agent', 'user')
          .gte('observation_date', since)
          .order('observation_date', { ascending: true })
          .range(from, from + 999);
        points.push(
          ...(data || []).map((p) => ({ date: p.observation_date, views: Number(p.views) })),
        );
        if (!data || data.length < 1000) break;
      }
      return { label: t.label, points };
    }),
  );
}

/**
 * @param {{ themes: string[], ticker, admin, getOhlcv, may: (source: string) => boolean }} q
 * @returns {Promise<{ congress?: { trades, closes, market }, topics?: object[] }>}
 */
export async function readCrossPanels({
  themes,
  ticker,
  admin,
  getOhlcv,
  may,
  now = new Date(),
  ms = 6000,
}) {
  const until = Date.now() + ms;
  const out = {};
  await Promise.all([
    themes.includes('cross_congress') && may('congress_company')
      ? (async () => {
          const rows = await within(trades(admin, ticker, now), 2500);
          if (!rows) return;
          const [from, to] = [iso(now.getTime() - 760 * DAY), iso(now)];
          const [own, market] = rows.length
            ? await Promise.all(
                [ticker, 'SPY'].map((t) => within(getOhlcv(t, from, to), until - Date.now())),
              )
            : [];
          const good = (x) => (ADJUSTED.has(x?.adjustment) ? x.bars : []);
          out.congress = { trades: rows, closes: good(own), market: good(market) };
        })()
      : null,
    /* The company's names over time, so an award is tied to it only while a name was in use. */
    themes.includes('cross_procurement') && may('corporate_events')
      ? (async () => {
          const cik = await within(cikOf(admin, ticker), 1500);
          const [sub, past] = await Promise.all([
            cik ? within(getSubmissions(cik), until - Date.now()) : null,
            within(
              admin
                .from('sec_registrant_successions')
                .select(
                  'ticker, predecessor_cik, effective_date, applies_from, verified, source_accession',
                )
                .eq('ticker', ticker),
              1500,
            ),
          ]);
          if (sub) out.links = [...namesOf(sub, ticker), ...successionLinks(past?.data)];
        })()
      : null,
    themes.includes('cross_consumer') && may('public_attention')
      ? within(attentionTopics(admin, ticker, { now }), ms).then((t) => {
          if (t) out.topics = t;
        })
      : null,
  ]);
  return out;
}

/** The panels, once the run has its events and results. */
export function crossPanels(read, { ticker, events = [], awards = [] }) {
  return {
    ...(read?.congress
      ? { congressEvents: disclosureStudy({ ticker, ...read.congress, events }) }
      : {}),
    ...(read?.links?.length && awards.length
      ? {
          entity: {
            links: read.links,
            deals: openDeals(events),
            awards: {
              total: awards.length,
              ...matchSummary(awards, read.links, { name: 'recipient', date: 'date' }),
            },
          },
        }
      : {}),
  };
}
