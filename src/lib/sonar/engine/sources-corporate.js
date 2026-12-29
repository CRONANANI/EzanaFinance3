/**
 * Company records added Dec 28 2026, each from data Ezana already holds or the SEC's free service:
 *
 *   corporate_events     8-K filings of the last two years, typed by item number
 *   leadership_records   who holds which post: insider filings, 8-K item 5.02, headlines and,
 *                        apart from them, prediction market prices (corporate/leadership.js)
 *   balance_sheet        cash, reported debt, liabilities and equity (sec_fundamentals)
 *   contractor_exposure  listed companies by federal contract obligations beside revenue
 *
 * SERVER ONLY. Bounded by the executor, cached, and each part fails to nothing on its own.
 */
import { edgarUrls, getSubmissions, secFetchText } from '@/lib/sec-edgar';
import { totalDebt } from '@/lib/sonar/composer/calc';
import { eventsFrom, plainText } from '@/lib/sonar/corporate/events';
import { factsFrom, pressReleaseUrl } from '@/lib/sonar/corporate/filing-facts';
import {
  fromForm8k,
  fromInsiderFilings,
  fromMarkets,
  fromNews,
  leadershipOf,
  recordText,
} from '@/lib/sonar/corporate/leadership';
import { contractYearComplete } from '@/lib/sonar/ai-infrastructure';
import { usdB } from './sources-memo';
import { cacheGet, cacheSet } from './cache';
import { readError } from './read-error';

const iso = (d) => new Date(d).toISOString().slice(0, 10);
const pct1 = (r) => `${(r * 100).toFixed(1)}%`;
/* A share class is stored with a dot in some tables and a dash in others. */
export const spellings = (t) => [...new Set([t, t.replace('.', '-'), t.replace('-', '.')])];
const soft = (p, ms, fallback) =>
  Promise.race([
    Promise.resolve(p).catch(() => fallback),
    new Promise((r) => setTimeout(() => r(fallback), Math.max(0, ms))),
  ]);

export async function cikOf(admin, ticker) {
  const { data } = await admin
    .from('sec_fundamentals')
    .select('cik')
    .in('ticker', spellings(ticker))
    .order('period_end', { ascending: false })
    .limit(1);
  return data?.[0]?.cik || null;
}

/** A company's 8-K events, newest first. Cached for six hours: the list only grows. */
export async function companyEvents(admin, ticker, { now = new Date(), ms = 2500 } = {}) {
  const t = String(ticker || '').toUpperCase();
  if (!t) return { cik: null, events: [] };
  const key = `sec8k:v1:${t}`;
  const hit = await cacheGet(key);
  if (hit !== undefined) return hit;
  const cik = await soft(cikOf(admin, t), ms, null);
  if (!cik) return { cik: null, events: [] };
  const sub = await soft(getSubmissions(cik), ms, null);
  if (!sub) return { cik, events: [], failed: true };
  const events = eventsFrom(sub, { since: iso(now.getTime() - 730 * 864e5) })
    .slice(0, 60)
    .map((e) => ({
      ...e,
      url:
        e.accession && e.primaryDocument
          ? edgarUrls({ accessionNo: e.accession, cik, primaryDoc: e.primaryDocument })
              .primaryDocUrl
          : null,
    }));
  const out = { cik, events };
  await cacheSet(key, out, 6 * 3600);
  return out;
}

/**
 * The text of one 8-K and the press release attached to it. A filing never changes once it is
 * accepted, so both are kept for thirty days and shared: they are public records.
 */
export async function filingText(e, { release = false, ms = 2500 } = {}) {
  if (!e.url) return { text: null, exhibit: null };
  const until = Date.now() + ms;
  const key = `sec8ktext:v1:${e.accession}`;
  let doc = await cacheGet(key);
  if (doc === undefined) {
    const html = await soft(secFetchText(e.url), ms, null);
    if (!html) return { text: null, exhibit: null };
    doc = { text: plainText(html).slice(0, 60_000), releaseUrl: pressReleaseUrl(html, e.url) };
    await cacheSet(key, doc, 30 * 86400);
  }
  if (!release || !doc.releaseUrl) return { text: doc.text, exhibit: null };
  const at = `sec8krelease:v1:${e.accession}`;
  let exhibit = await cacheGet(at);
  if (exhibit === undefined) {
    const html = await soft(secFetchText(doc.releaseUrl), until - Date.now(), null);
    exhibit = html ? plainText(html).slice(0, 40_000) : null;
    if (exhibit) await cacheSet(at, exhibit, 30 * 86400);
  }
  return { text: doc.text, exhibit: exhibit || null };
}
/* How many filings are opened: a few, so the SEC's rate limit is never approached. */
const READ = { few: 3, many: 6 };

export async function corporateEvents(
  { ticker, name },
  { admin, now = new Date(), ms, maxItems = 5 },
) {
  const label = name || ticker;
  const until = Date.now() + (ms || 2500);
  const { events, failed } = await companyEvents(admin, ticker, { now, ms });
  if (failed) throw readError('SEC filing list');
  if (!events.length) return { items: [] };
  /* Material events first within the last year; a bare disclosure notice says little. */
  const recent = events
    .filter((e) => e.filedAt >= iso(now.getTime() - 365 * 864e5))
    .sort((a, b) => b.items[0].weight - a.items[0].weight || b.filedAt.localeCompare(a.filedAt));
  const list = (recent.length ? recent : events).slice(0, Math.max(6, maxItems));
  const opened = maxItems > 5 ? READ.many : READ.few;
  const kept = await Promise.all(
    list.map(async (e, i) => {
      const left = until - Date.now() - 150;
      if (i >= opened || left < 300) return { ...e, facts: [], limits: [], read: 'none' };
      const doc = await soft(filingText(e, { release: true, ms: left }), left, { text: null });
      return { ...e, ...factsFrom(doc, e) };
    }),
  );
  const said = (e) =>
    e.facts.length
      ? ` The filing states: ${e.facts
          .slice(0, 3)
          .map((f) => `"${f.text}"`)
          .join(' ')}${e.limits.length ? ` Not covered: ${e.limits[0]}` : ''}`
      : " The filing's contents were not read here, so only the kind of event and its dates are known.";
  return {
    layout: {
      corporateEvents: {
        ticker,
        name: label,
        events: kept
          .slice()
          .sort((a, b) => b.filedAt.localeCompare(a.filedAt))
          .map(
            ({
              accession,
              filedAt,
              eventDate,
              type,
              label: what,
              url,
              items,
              facts,
              limits,
              read,
            }) => ({
              accession,
              filedAt,
              eventDate,
              type,
              label: what,
              items: items.map((i) => i.item),
              url,
              effective: facts.find((f) => f.effective)?.effective || null,
              facts,
              limits,
              read,
            }),
          ),
      },
    },
    items: kept.map((e) => ({
      kind: 'record',
      title: `${label} Form 8-K: ${e.label.toLowerCase()}, ${e.filedAt}`,
      text: `${label} (${ticker}) filed a Form 8-K on ${e.filedAt}${e.eventDate && e.eventDate !== e.filedAt ? ` for an event dated ${e.eventDate}` : ''}: ${e.items.map((i) => `${i.label.toLowerCase()} (item ${i.item})`).join('; ')}.${said(e)}`,
      url: e.url,
      date: e.filedAt,
      entities: [ticker, label],
    })),
  };
}

/* `filings` and `markets` are false when the reader's plan leaves those datasets out. */
export async function leadershipRecords(
  { ticker, name, filings = true, markets: withMarkets = true },
  { admin, now = new Date(), ms = 2500 },
) {
  const t = String(ticker || '').toUpperCase();
  const label = name || t;
  const until = Date.now() + ms;
  const left = () => until - Date.now() - 100;
  const short = label.replace(
    /,?\s+(?:Corporation|Corp\.?|Inc\.?|Company|Co\.?|Ltd\.?|plc|Group|Holdings?)$/i,
    '',
  );
  const word = short.replace(/[%_,()]/g, ' ').trim();
  const { cik, events } = filings
    ? await companyEvents(admin, t, { now, ms: Math.min(1800, left()) })
    : { cik: null, events: [] };
  const officer = events.filter((e) => e.items.some((i) => i.item === '5.02'));
  const officerFilings = officer.length;
  const changes = officer.slice(0, 4);
  const [insiders, news, markets, docs] = await Promise.all([
    filings
      ? soft(
          (cik
            ? admin
                .from('sec_insider_transactions')
                .select('*')
                .eq('issuer_cik', String(Number(cik)))
            : admin.from('sec_insider_transactions').select('*').in('issuer_ticker', spellings(t))
          )
            .eq('is_officer', true)
            .order('filed_at', { ascending: false })
            .limit(120)
            .then((r) => r.data || []),
          left(),
          [],
        )
      : [],
    soft(
      admin
        .from('news_articles_cache')
        .select('title, article_url, publisher_name, published_utc')
        .overlaps('tickers', spellings(t))
        .order('published_utc', { ascending: false })
        .limit(150)
        .then((r) => r.data || []),
      left(),
      [],
    ),
    withMarkets && word.length > 3
      ? soft(
          admin
            .from('prediction_market_index')
            .select('question, probability, platform, link, indexed_at')
            .eq('status', 'active')
            .ilike('question', `%${word}%`)
            .ilike('question', '%CEO%')
            .limit(12)
            .then((r) => r.data || []),
          left(),
          [],
        )
      : [],
    Promise.all(
      changes.map((e) =>
        e.url
          ? soft(
              filingText(e, { ms: left() }).then((d) => d.text),
              left(),
              null,
            ).then((text) => ({ e, text }))
          : { e, text: null },
      ),
    ),
  ]);
  const filed = docs.flatMap(({ e, text }) =>
    text ? fromForm8k(text, { company: label, filedAt: e.filedAt, url: e.url, now }) : [],
  );
  /* An officer change whose text could not be read is still on record, with its date. */
  const unread = docs
    .filter(({ e, text }) => !text || !filed.some((r) => r.url === e.url))
    .map(({ e }) => ({
      company: label,
      person: null,
      role: null,
      roleLabel: 'Officer or director change',
      announced: e.filedAt,
      effective: null,
      status: 'unconfirmed',
      source: 'Form 8-K, item 5.02',
      url: e.url,
      evidenceType: 'form_8k',
      quote: `Officer or director change filed ${e.filedAt}. The names were not read here.`,
    }));
  const records = [
    ...fromInsiderFilings(insiders, label),
    ...filed,
    ...fromNews(news, label),
    ...unread,
    ...fromMarkets(markets, label),
  ];
  if (!records.length) return { items: [] };
  const sum = leadershipOf(records, {
    company: label,
    checkedThrough: filings && events.length ? iso(now) : null,
    unread: unread.length + Math.max(0, officerFilings - changes.length),
  });
  const kept = sum.records.slice(0, 14);
  return {
    layout: { leadership: { ticker: t, name: label, ...sum, records: kept } },
    items: [
      {
        kind: 'aggregate',
        title: `${label} leadership on record`,
        text: sum.leader
          ? `${label} (${t}) chief executive, last position on file: ${recordText(sum.leader)} (${sum.leader.source}).${sum.note ? ` ${sum.note}` : ''}`
          : `${sum.note} This says what was read, not that the post is empty.${filings ? '' : ' Filings were not read on this plan.'}`,
        date: sum.leader?.asOf || sum.leader?.effective || iso(now),
        entities: [t, label, sum.leader?.person].filter(Boolean),
      },
      ...kept.map((r) => ({
        kind: 'record',
        title: `${label}: ${r.person ? `${r.person}, ` : ''}${(r.roleLabel || 'leadership').toLowerCase()}`,
        text: `${recordText(r)}.${r.quote && r.status !== 'unconfirmed' ? ` Source text: "${r.quote}"` : ''}${r.evidenceType === 'market_odds' ? ' A market price is not a company decision.' : ''}`,
        url: r.url,
        date: r.effective || r.announced || r.asOf || null,
        entities: [t, label, r.person].filter(Boolean),
      })),
    ],
  };
}

const BALANCE = [
  'cash',
  'assets',
  'liabilities',
  'equity',
  'debt_noncurrent',
  'debt_long_term_total',
  'debt_current_portion',
  'debt_current',
  'short_term_borrowings',
  'commercial_paper',
  'debt_and_leases_noncurrent',
  'line_of_credit',
];
/** One balance sheet date's figures; a part that is not tagged stays missing. */
export function balanceFrom(rows) {
  const dates = [
    ...new Set(
      (rows || [])
        .filter((r) => r.concept === 'assets')
        .map((r) => String(r.period_end).slice(0, 10)),
    ),
  ]
    .sort()
    .reverse();
  const at = dates[0];
  if (!at) return null;
  const instant = {};
  for (const r of rows)
    if (String(r.period_end).slice(0, 10) === at && instant[r.concept] == null)
      instant[r.concept] = { value: Number(r.value), end: at };
  const v = (k) => (Number.isFinite(instant[k]?.value) ? instant[k].value : null);
  const debt = totalDebt(instant, at);
  const cash = v('cash');
  return {
    asOf: at,
    cash,
    assets: v('assets'),
    liabilities: v('liabilities'),
    equity: v('equity'),
    debt: debt.value,
    debtStatus: debt.status,
    debtMethod: debt.method,
    netCash:
      cash != null && debt.value != null && debt.status === 'complete' ? cash - debt.value : null,
    liabilitiesOverAssets:
      v('liabilities') != null && v('assets') ? v('liabilities') / v('assets') : null,
  };
}
export async function balanceSheet({ ticker, name }, { admin }) {
  const t = String(ticker || '').toUpperCase();
  const { data, error } = await admin
    .from('sec_fundamentals')
    .select('concept, period_end, value')
    .in('ticker', spellings(t))
    .eq('period_type', 'instant')
    .in('concept', BALANCE)
    .order('period_end', { ascending: false })
    .limit(60);
  if (error) throw readError(error);
  const b = balanceFrom(data);
  if (!b) return { items: [] };
  const label = name || t;
  const part = (k, x) => (x == null ? null : `${k} ${usdB(x)}`);
  return {
    layout: { balanceSheet: { ticker: t, name: label, ...b } },
    items: [
      {
        kind: 'record',
        title: `${label} balance sheet, ${b.asOf}`,
        text: `${label} (${t}) balance sheet at ${b.asOf}, from its SEC filing: ${[
          part('cash and equivalents', b.cash),
          b.debt != null
            ? `${b.debtStatus === 'complete' ? 'reported debt' : 'part of reported debt'} ${usdB(b.debt)}`
            : null,
          part('total liabilities', b.liabilities),
          part('total assets', b.assets),
          part('shareholders’ equity', b.equity),
        ]
          .filter(Boolean)
          .join(
            ', ',
          )}.${b.netCash != null ? ` Cash less reported debt is ${usdB(b.netCash)}.` : ''} Marketable securities and leases are not in these figures.`,
        date: b.asOf,
        period: { to: b.asOf, label: `at ${b.asOf}` },
        data: { metric: 'balance_sheet', ...b },
        entities: [t, label],
      },
    ],
  };
}

/** Companies by federal obligations in the last complete fiscal year, with revenue where filed. */
export async function contractorExposure({ tickers = [] }, { admin, now = new Date() }) {
  let fy = now.getUTCMonth() >= 9 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  while (!contractYearComplete(fy, now)) fy -= 1;
  let q = admin
    .from('company_contract_history')
    .select('ticker, total_amount')
    .eq('fiscal_year', fy)
    .order('total_amount', { ascending: false })
    .limit(1000);
  if (tickers.length) q = q.in('ticker', tickers.flatMap(spellings));
  const { data, error } = await q;
  if (error) throw readError(error);
  const by = new Map();
  for (const r of data || [])
    by.set(r.ticker, (by.get(r.ticker) || 0) + (Number(r.total_amount) || 0));
  const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (!top.length) return { items: [] };
  /* Revenue for the fiscal year nearest the federal one, one row a company. */
  const { data: filed } = await admin
    .from('sec_fundamentals')
    .select('ticker, entity_name, period_end, value')
    .in(
      'ticker',
      top.flatMap(([t]) => spellings(t)),
    )
    .eq('concept', 'revenue')
    .eq('period_type', 'annual')
    .gte('period_end', `${fy - 1}-10-01`)
    .lte('period_end', `${fy}-12-31`)
    .order('period_end', { ascending: false });
  const revenueOf = (t) => (filed || []).find((r) => spellings(t).includes(r.ticker));
  const rows = top
    .map(([ticker, obligations]) => {
      const y = revenueOf(ticker);
      const revenue = Number(y?.value) > 0 ? Number(y.value) : null;
      return {
        ticker,
        name: y?.entity_name || ticker,
        obligations,
        revenue,
        revenueEnd: revenue ? String(y.period_end).slice(0, 10) : null,
        beside: revenue ? obligations / revenue : null,
      };
    })
    .sort((a, b) => (b.beside ?? -1) - (a.beside ?? -1));
  return {
    layout: { contractorExposure: { fy, rows } },
    items: [
      {
        kind: 'aggregate',
        title: `Listed companies with the largest federal contract obligations, fiscal ${fy}`,
        text: `Among listed companies matched to federal awards, the largest obligations in federal fiscal ${fy}: ${rows
          .map(
            (r) =>
              `${r.name} (${r.ticker}) ${usdB(r.obligations)}${r.beside != null ? `, equal to ${pct1(r.beside)} of revenue for the year ended ${r.revenueEnd}` : ', revenue not on file'}`,
          )
          .join(
            '; ',
          )}. Obligations are commitments to pay and not recognized revenue, so the ratio is a guide to size. Companies that sell through resellers or as subcontractors are understated.`,
        date: `${fy}-09-30`,
        period: { from: `${fy - 1}-10-01`, to: `${fy}-09-30`, label: `federal fiscal ${fy}` },
        data: { metric: 'contractor_exposure', fy, rows },
        entities: rows.map((r) => r.ticker),
      },
    ],
  };
}

export const CORPORATE_RUNNERS = {
  corporate_events: corporateEvents,
  leadership_records: leadershipRecords,
  balance_sheet: balanceSheet,
  contractor_exposure: contractorExposure,
};
