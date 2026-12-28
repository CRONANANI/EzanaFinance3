/**
 * Catalyst panel (Nov 30 2026): a "why did X rise/fall" question about one listed company loads
 * the evidence beside retrieval and hands it to the pure analysis
 * (src/lib/sonar/catalysts/analysis.js). Bounded provider requests, no model call:
 *
 *   - daily closes for the stock and SPY (getDailyOhlcv: FMP, then Alpaca, then the cache);
 *   - earnings results against consensus (FMP earnings surprises, when the key is configured);
 *   - 8-K filings by item (the SEC's filing list, engine/sources-corporate.js), stored 8-Ks and
 *     stored company news (news_articles_cache) in the window.
 *
 * Dec 28 2026: a question that states no period is measured over the move the closes show
 * (catalysts/windows.js), not over a fixed three months; a stated period is always kept.
 *
 * Every fetch has its own timeout and fails to an empty list with the gap recorded, so the
 * analysis can say what it could not check. Public market data only: no user or org rows.
 */
import { buildCatalystAnalysis } from '../catalysts/analysis.js';
import { parseWindow, requestedCount, statedReturn, wantsCatalysts } from '../catalysts/intent.js';
import { readMoves } from '../catalysts/windows.js';

export { wantsCatalysts };

const within = (p, ms, fallback) =>
  Promise.race([p.catch(() => fallback), new Promise((r) => setTimeout(() => r(fallback), ms))]);

const shift = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

async function storedNews(admin, ticker, from, to) {
  if (!admin) return { rows: [], newsFrom: null };
  const [win, first] = await Promise.all([
    admin
      .from('news_articles_cache')
      .select('title, article_url, publisher_name, published_utc')
      .overlaps('tickers', [ticker])
      .gte('published_utc', `${from}T00:00:00Z`)
      .lte('published_utc', `${to}T23:59:59Z`)
      .order('published_utc', { ascending: true })
      .limit(120),
    admin
      .from('news_articles_cache')
      .select('published_utc')
      .overlaps('tickers', [ticker])
      .order('published_utc', { ascending: true })
      .limit(1),
  ]);
  const rows = (win?.data || []).map((r) => ({
    date: String(r.published_utc || '').slice(0, 10),
    title: r.title,
    url: r.article_url,
    publisher: r.publisher_name,
  }));
  const f = first?.data?.[0]?.published_utc;
  return { rows, newsFrom: f ? String(f).slice(0, 10) : null };
}

async function storedFilings(admin, ticker, from, to) {
  if (!admin) return [];
  const { data } = await admin
    .from('sec_filings')
    .select('form_type, filer_name, filed_at, primary_doc_url, index_url')
    .eq('ticker', ticker)
    .ilike('form_type', '8-K%')
    .gte('filed_at', from)
    .lte('filed_at', `${to}T23:59:59Z`)
    .order('filed_at', { ascending: true })
    .limit(40);
  return (data || []).map((r) => ({
    form: r.form_type,
    filer: r.filer_name,
    date: String(r.filed_at || '').slice(0, 10),
    url: r.primary_doc_url || r.index_url || null,
  }));
}

/**
 * @returns {Promise<{status:'ok', section:object} | {status:'unavailable', reason:string} | null>}
 */
export async function buildCatalystPanel({
  question,
  ticker,
  company,
  now = new Date(),
  admin = null,
  getOhlcv,
  getEarnings = null,
  /* A company's 8-K events (engine/sources-corporate.js companyEvents). */
  getEvents = null,
  ms = 6000,
  /* The question was read as asking why a price moved, in words this module does not list. */
  asked = false,
}) {
  const t = String(ticker || '').toUpperCase();
  if (!t || !(asked || wantsCatalysts(question))) return null;
  let win = parseWindow(question, now);
  const until = Date.now() + ms;
  const open = win.source === 'default';
  /* A few sessions before the window so the start close exists on a weekend or holiday. With no
     stated period, over a year of closes, to find the move the question means. */
  const padFrom = open ? shift(win.to, -400) : shift(win.from, -7);
  const earningsP = getEarnings ? within(getEarnings(t, 8), ms, null) : Promise.resolve(null);
  const eventsP = getEvents
    ? within(getEvents(t), ms, { events: [] })
    : Promise.resolve({ events: [] });
  const [px, spy] = await Promise.all([
    within(getOhlcv(t, padFrom, win.to), ms, { bars: [], source: null }),
    within(getOhlcv('SPY', padFrom, win.to), ms, { bars: [], source: null }),
  ]);
  if (win.sessions) {
    const closes = (px?.bars || [])
      .map((b) => String(b.date).slice(0, 10))
      .filter((d) => d <= win.to);
    const at = closes.sort().at(-1 - win.sessions);
    if (at) win = { ...win, from: at };
  }
  const horizon = open ? readMoves(px?.bars, { question }) : null;
  if (horizon?.chosen) {
    win = {
      from: horizon.chosen.from,
      to: horizon.chosen.to,
      label: horizon.chosen.label,
      source: 'found',
    };
  }
  const left = Math.max(400, until - Date.now());
  const [earnings, listed, news, stored] = await Promise.all([
    earningsP,
    eventsP,
    within(storedNews(admin, t, win.from, win.to), left, { rows: [], newsFrom: undefined }),
    within(storedFilings(admin, t, win.from, win.to), left, []),
  ]);
  const events = (listed?.events || []).filter((e) => e.filedAt >= win.from && e.filedAt <= win.to);
  const filings = [
    ...events.map((e) => ({
      form: '8-K',
      filer: company || t,
      date: e.filedAt,
      url: e.url || null,
      event: e.label,
      type: e.type,
      eventDate: e.eventDate || null,
    })),
    ...stored.filter((f) => !events.some((e) => e.filedAt === f.date)),
  ];
  const section = buildCatalystAnalysis({
    ticker: t,
    company: company || t,
    window: win,
    statedReturn: statedReturn(question),
    bars: px?.bars || [],
    benchmarkBars: spy?.bars || [],
    benchmarkSymbol: 'SPY',
    earnings: Array.isArray(earnings) ? earnings : [],
    filings,
    news: news.rows,
    count: requestedCount(question),
    reactionsBeyondWindow: win.source === 'found' || Boolean(win.sessions),
    coverage: {
      newsFrom: news.newsFrom,
      earnings: Array.isArray(earnings) && earnings.length > 0,
      filings: filings.length > 0 || Boolean(listed?.cik),
      priceSource: px?.source ? `${px.source}${px.adjustment ? ` (${px.adjustment})` : ''}` : null,
      benchmarkSource: spy?.source || null,
    },
  });
  if (section.status !== 'ok') return { status: 'unavailable', reason: section.reason, horizon };
  return {
    status: 'ok',
    section: {
      ...section,
      windowSource: win.source,
      /* Whether dividends are in the closes: a price return and a total return are not the same. */
      returnBasis: /dividend/.test(px?.adjustment || '') ? 'total' : 'price',
      horizon,
      ...(win.sessions
        ? {
            limitations: [
              ...section.limitations,
              'Measured from close to close. Prices inside the session are not in the record.',
            ],
          }
        : {}),
    },
  };
}
