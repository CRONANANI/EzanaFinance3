/**
 * What a question that joins datasets needs beside the sources already planned (Phase VII, Dec 29 2026):
 * trades by members of Congress and by insiders with both of their dates and daily prices, a longer run of page
 * views, pay by year, large holders, fund weights and store sales. Bounded, no model.
 * Each part fails to nothing on its own. The arithmetic is in sonar/cross/.
 */
import { getSubmissions } from '@/lib/sec-edgar';
import { cikOf, spellings } from './sources-corporate';
import { matchSummary, namesOf, openDeals, successionLinks } from '@/lib/sonar/entities/timeline';
import { disclosureStudy } from '@/lib/sonar/cross/disclosures';
import { bothBought, insiderStudy, payStudy, stakeStudy } from '@/lib/sonar/cross/people';
import { retailBesideSales, retailKind } from '@/lib/sonar/cross/retail';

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

/** The shares and a broad market fund, on the same basis. */
async function prices(getOhlcv, ticker, now, until) {
  const [from, to] = [iso(now.getTime() - 760 * DAY), iso(now)];
  const [own, market] = await Promise.all(
    [ticker, 'SPY'].map((t) => within(getOhlcv(t, from, to), until - Date.now())),
  );
  const good = (x) => (ADJUSTED.has(x?.adjustment) ? x.bars : []);
  return { closes: good(own), market: good(market) };
}
const rowsOf = ({ data, error }) => {
  if (error) throw error;
  return data || [];
};

/** Open-market trades from Form 4, and the first day a form was read for anybody. */
async function insiderRows(admin, ticker, now) {
  const [rows, oldest] = await Promise.all([
    admin
      .from('sec_insider_transactions')
      .select(
        'transaction_code, transaction_date, filed_at, reporter_cik, is_officer, value_usd, shares',
      )
      .in('issuer_ticker', spellings(ticker))
      .eq('table_kind', 'non_derivative')
      .in('transaction_code', ['P', 'S'])
      .gte('transaction_date', iso(now.getTime() - 730 * DAY))
      .order('transaction_date', { ascending: false })
      .limit(1000)
      .then(rowsOf),
    admin
      .from('sec_insider_transactions')
      .select('filed_at')
      .order('filed_at', { ascending: true })
      .limit(1)
      .then(rowsOf),
  ]);
  return {
    since: oldest[0]?.filed_at || null,
    rows: rows.map((r) => ({
      code: r.transaction_code,
      date: r.transaction_date,
      filed: iso(r.filed_at),
      who: r.reporter_cik,
      officer: r.is_officer,
      value: Number(r.value_usd),
      shares: Number(r.shares),
    })),
  };
}
const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
async function payRows(admin, ticker) {
  const rows = rowsOf(
    await admin
      .from('sec_exec_comp')
      .select(
        'fiscal_year, peo_name, peo_total_comp, peo_comp_actually_paid, company_tsr, peer_group_tsr, net_income, filed_at',
      )
      .in('ticker', spellings(ticker))
      .order('fiscal_year', { ascending: false })
      .limit(30),
  );
  return rows.map((r) => ({
    fiscalYear: r.fiscal_year,
    name: r.peo_name,
    total: num(r.peo_total_comp),
    paid: num(r.peo_comp_actually_paid),
    tsr: num(r.company_tsr),
    peerTsr: num(r.peer_group_tsr),
    netIncome: num(r.net_income),
    filedAt: r.filed_at,
  }));
}
async function stakeRows(admin, ticker, now) {
  const rows = rowsOf(
    await admin
      .from('sec_activist_positions')
      .select(
        'accession_no, form_type, event_date, percent_of_class, is_amendment, filer_name, purpose_tags',
      )
      .in('subject_ticker', spellings(ticker))
      .gte('event_date', iso(now.getTime() - 730 * DAY))
      .order('event_date', { ascending: false })
      .limit(60),
  );
  if (!rows.length) return [];
  const filings = new Map(
    rowsOf(
      await admin
        .from('sec_filings')
        .select('accession_no, filed_at, index_url')
        .in(
          'accession_no',
          rows.map((r) => r.accession_no),
        ),
    ).map((f) => [f.accession_no, f]),
  );
  return rows.map((r) => ({
    accession: r.accession_no,
    form: /13D/i.test(r.form_type || '') ? '13D' : '13G',
    percent: num(r.percent_of_class),
    eventDate: r.event_date,
    filedAt: filings.get(r.accession_no)?.filed_at || null,
    url: filings.get(r.accession_no)?.index_url || null,
    holder: r.filer_name,
    amendment: Boolean(r.is_amendment),
    purposes: (r.purpose_tags || []).map((t) => String(t).replace(/_/g, ' ')),
  }));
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
  /* One read of the prices, however many links need them. */
  let priced = null;
  const shared = () => (priced ||= prices(getOhlcv, ticker, now, until));
  await Promise.all([
    themes.includes('cross_insider') && may('insider_trades')
      ? (async () => {
          const got = await within(insiderRows(admin, ticker, now), 2500);
          if (!got) return;
          out.insider = { ...got, ...(got.rows.length ? await shared() : {}) };
        })()
      : null,
    themes.includes('cross_pay') && may('executive_pay')
      ? within(payRows(admin, ticker), 2500).then((rows) => {
          if (rows) out.pay = rows;
        })
      : null,
    themes.includes('cross_activist') && may('activist_stakes')
      ? (async () => {
          const rows = await within(stakeRows(admin, ticker, now), 2500);
          if (rows) out.stakes = { rows, ...(rows.length ? await shared() : {}) };
        })()
      : null,
    themes.includes('cross_funds') && may('fund_holdings')
      ? within(
          import('@/lib/titans/store').then((m) => m.getEtfHolders(ticker)),
          4000,
        ).then((rows) => {
          if (rows) out.funds = rows;
        })
      : null,
    themes.includes('cross_consumer') && may('consumer_spending')
      ? (async () => {
          const found = await within(
            admin.from('company_industry').select('sic').in('ticker', spellings(ticker)).limit(1),
            1500,
          );
          const sic = found?.data?.[0]?.sic;
          if (!retailKind(sic)) return;
          const { getConsumerSpending } = await import('@/lib/census-retail/store');
          const d = await within(getConsumerSpending(), until - Date.now());
          if (d) out.retail = { sic, series: d.series };
        })()
      : null,
    themes.includes('cross_congress') && may('congress_company')
      ? (async () => {
          const rows = await within(trades(admin, ticker, now), 2500);
          if (!rows) return;
          const px = rows.length ? await shared() : { closes: [], market: [] };
          out.congress = { trades: rows, ...px };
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
export function crossPanels(read, { ticker, events = [], awards = [], quarters = [] }) {
  const retail = read?.retail ? retailBesideSales({ ...read.retail, quarters }) : null;
  const pay = read?.pay ? payStudy(read.pay) : null;
  return {
    ...(read?.insider ? { insider: insiderStudy({ ticker, ...read.insider, events }) } : {}),
    ...(read?.insider && read?.congress
      ? { bothBought: bothBought(read.insider.rows, read.congress.trades) }
      : {}),
    ...(pay ? { pay } : {}),
    ...(read?.stakes ? { stakes: stakeStudy({ ...read.stakes, events }) } : {}),
    ...(read?.funds ? { funds: read.funds } : {}),
    ...(retail?.rows.length ? { retail } : {}),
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
