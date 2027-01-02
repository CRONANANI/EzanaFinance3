/**
 * Live datasets that had a page and no way into a research answer (Dec 31 2026): ship traffic,
 * armed conflict, crowd forecasts, fund holdings, executive pay, activist stakes, insider trades,
 * country rankings, commercial property, consumer spending and legislation. Each builder turns what the page's own loader returns
 * into evidence for one question. No ingestion, no model, and no figure the page could not show:
 * every number is read or summed here, with its period and what it does not cover in the text.
 *
 * `data.native` carries the same rows for a chart (analysis.js), so the chart and the sentence
 * cannot differ. Pure. Runners: sources-live.js. Tested in scripts/check-sonar-live-datasets.mjs.
 */
const int = (n) => Math.round(Number(n)).toLocaleString('en-US');
const one = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
const pct = (n) => `${Number(n) > 0 ? '+' : ''}${Number(n).toFixed(1)}%`;
export const usd = (v) => {
  const a = Math.abs(v);
  const s = v < 0 ? '-' : '';
  if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
  return a >= 1e3 ? `${s}$${Math.round(a / 1e3)}K` : `${s}$${Math.round(a)}`;
};
const ok = (v) => v != null && v !== '' && Number.isFinite(Number(v));
const norm = (s) =>
  ` ${String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
const day = (d) => String(d || '').slice(0, 10) || null;
const by = (f) => (a, b) => f(b) - f(a);

/** A chart of the rows the text states: two or more real values, else none. */
function ranking(id, title, unit, rows, { period = null, source, method }) {
  const kept = rows.filter((r) => r.label && ok(r.value)).slice(0, 10);
  return kept.length < 2
    ? {}
    : {
        data: {
          metric: 'native_ranking',
          native: {
            id,
            title,
            unit,
            period,
            source,
            method,
            rows: kept.map((r) => ({ label: r.label, sub: r.sub || null, value: Number(r.value) })),
          },
        },
      };
}
const item = (title, text, x = {}) => ({
  kind: 'aggregate',
  title,
  text,
  url: null,
  date: null,
  period: null,
  entities: [],
  ...x,
});

/* ── ship traffic ───────────────────────────────────────────────────── */

const SHIPS =
  'Counted from ship position signals, which can be switched off or jammed, so a fall is a fall in ships seen.';
/** "Is traffic through the Strait of Hormuz falling?" names it as people do. */
const placeWords = (name) =>
  norm(name)
    .replace(/ (strait|canal|of|the|channel|passage|cape|port) /g, ' ')
    .replace(/ (strait|canal|of|the|channel|passage|cape|port) /g, ' ')
    .trim();
const namedPlaces = (rows, q) =>
  rows.filter((r) => {
    const w = placeWords(r.name);
    return w.length > 3 && q.includes(` ${w} `);
  });

export function shippingEvidence(d, question = '') {
  const q = norm(question);
  const choke = (d?.chokepoints || []).filter((c) => ok(c.recent) && ok(c.base));
  const ports = (d?.ports || []).filter((p) => ok(p.recent) && ok(p.base));
  if (!choke.length && !ports.length) return [];
  const line = (r, what) =>
    `${r.name}: ${one(r.recent)} ${what} a day against ${one(r.base)} a year earlier${ok(r.change) ? ` (${pct(r.change)})` : ''}`;
  const out = [];
  const at = [...namedPlaces(choke, q), ...namedPlaces(ports, q)];
  for (const r of at.slice(0, 4)) {
    const isPort = ports.includes(r);
    out.push(
      item(
        `Ship traffic: ${r.name}`,
        `${line(r, isPort ? 'port calls' : 'transits')}, ${isPort ? '28' : '7'}-day average to ${day(r.lastDate)}.${
          !isPort && ok(r.tankers) ? ` Of these, tankers ${one(r.tankers)} a day.` : ''
        } ${SHIPS}`,
        {
          date: day(r.lastDate),
          period: `${isPort ? '28' : '7'} days to ${day(r.lastDate)}`,
          entities: [r.name],
        },
      ),
    );
  }
  const wantsPorts = /\bports?\b/.test(q);
  const chokeItem = () => {
    /* A strait with a handful of ships moves by large percentages on nothing. */
    const busy = choke.filter((c) => c.base >= 10 && ok(c.change));
    const moved = [...busy].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 8);
    const to = day(choke[0]?.lastDate);
    return moved.length
      ? item(
          'Largest changes in ship traffic, sea chokepoints',
          `7-day average to ${to}, against the same days a year earlier, chokepoints with at least 10 ships a day: ${moved.map((c) => line(c, 'transits')).join('; ')}. ${SHIPS}`,
          {
            date: to,
            period: `7 days to ${to}`,
            entities: moved.map((c) => c.name),
            ...ranking(
              'shipping_change',
              'Change in ship transits against a year earlier',
              'percent',
              moved.map((c) => ({ label: c.name, value: c.change })),
              {
                period: `7 days to ${to}`,
                source: 'IMF PortWatch',
                method: '7-day average of daily transits against the same days a year earlier',
              },
            ),
          },
        )
      : null;
  };
  const portItem = () => {
    const top = [...ports].sort(by((p) => p.recent)).slice(0, 8);
    const to = day(ports[0]?.lastDate);
    return top.length
      ? item(
          'Busiest ports by ship calls',
          `28-day average to ${to}, against the same days a year earlier: ${top.map((p) => line({ ...p, name: `${p.name}, ${p.country}` }, 'calls')).join('; ')}. ${SHIPS}`,
          {
            date: to,
            period: `28 days to ${to}`,
            entities: top.map((p) => p.name),
            ...ranking(
              'port_calls',
              'Busiest ports, ship calls a day',
              'count',
              top.map((p) => ({ label: p.name, sub: p.country, value: p.recent })),
              {
                period: `28 days to ${to}`,
                source: 'IMF PortWatch',
                method: '28-day average of daily port calls',
              },
            ),
          },
        )
      : null;
  };
  out.push(...(wantsPorts ? [portItem(), chokeItem()] : [chokeItem(), portItem()]));
  for (const s of (d.series || []).slice(0, 2)) {
    const last = s.points?.at(-1);
    const prior = s.points?.find((p) => p.date === yearBefore(last?.date));
    if (!last || !prior?.value) continue;
    out.push(
      item(
        s.title,
        `${s.title}: ${one(last.value)} in ${last.date.slice(0, 7)}, ${pct((last.value / prior.value - 1) * 100)} against a year earlier. North American freight, not world trade.`,
        { date: last.date, period: last.date.slice(0, 7) },
      ),
    );
  }
  return out.filter(Boolean).slice(0, 7);
}
const yearBefore = (d) => (d ? `${Number(d.slice(0, 4)) - 1}${d.slice(4)}` : null);

/* ── armed conflict ─────────────────────────────────────────────────── */

export function conflictEvidence(d, { question = '', countries = [] } = {}) {
  if (!d?.asof || !d.kpis) return [];
  const window = `${d.window?.from} to ${d.window?.to}`;
  const caveat = `Best estimates from recorded events; the range for this period is ${int(d.kpis.deaths_low)} to ${int(d.kpis.deaths_high)}. Months of the current year are preliminary and usually revised upward, so a fall against the year before is not established.`;
  const rows = (d.countries || []).filter((c) => c.best > 0);
  const line = (c) =>
    `${c.country} ${int(c.best)} (${int(c.prior)} the year before, ${int(c.events)} events)`;
  const wanted = new Set(countries.map((c) => c.iso3).filter(Boolean));
  const q = norm(question);
  const named = rows.filter((c) => wanted.has(c.iso3) || q.includes(norm(c.country)));
  const out = named
    .slice(0, 4)
    .map((c) =>
      item(
        `Armed conflict: ${c.country}`,
        `${window}: ${line(c)}; civilians ${int(c.civilians)}. Estimate range ${int(c.low)} to ${int(c.high)}. Last recorded event ${day(c.last_event)}. ${caveat}`,
        { date: d.asof, period: window, entities: [c.country] },
      ),
    );
  const top = [...rows].sort(by((c) => c.best)).slice(0, 8);
  out.push(
    item(
      'Deaths in armed conflict by country',
      `${window}: ${int(d.kpis.deaths)} recorded deaths in ${int(d.kpis.countries_with_deaths)} countries, civilians ${int(d.kpis.civilians)}. Highest: ${top.map(line).join('; ')}. ${caveat}`,
      {
        date: d.asof,
        period: window,
        entities: top.map((c) => c.country),
        ...ranking(
          'conflict_deaths',
          'Recorded deaths in armed conflict',
          'count',
          top.map((c) => ({ label: c.country, sub: c.region, value: c.best })),
          {
            period: window,
            source: 'Uppsala Conflict Data Program',
            method: 'sum of best estimates over recorded events',
          },
        ),
      },
    ),
  );
  if (d.conflicts?.length)
    out.push(
      item(
        'Conflicts with the most recorded deaths',
        `${window}: ${d.conflicts
          .slice(0, 6)
          .map((c) => `${c.name} ${int(c.best)}`)
          .join('; ')}. ${caveat}`,
        { date: d.asof, period: window },
      ),
    );
  return out;
}

/* ── crowd forecasts ────────────────────────────────────────────────── */

const STOP = new Set(
  'a an and are be by crowd do does expect for forecast forecasts forecasters forecasting from happen has have how in is it likely many most much of on or people play money say says show that the there think this to today what when which who will with would year next about before after manifold prediction predictions popular open questions question odds chance probability'.split(
    ' ',
  ),
);
export function crowdEvidence(rows, question = '', { limit = 6 } = {}) {
  const list = (rows || []).filter((r) => ok(r.probability) && r.question);
  if (!list.length) return [];
  const words = [...new Set(norm(question).trim().split(' '))].filter(
    (w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w),
  );
  const need = Math.min(2, words.length);
  const hits = words.length
    ? list
        .map((r) => ({ r, n: words.filter((w) => norm(r.question).includes(` ${w} `)).length }))
        .filter((x) => x.n >= need)
        .sort((a, b) => b.n - a.n || b.r.forecasters - a.r.forecasters)
        .map((x) => x.r)
    : list;
  return hits.slice(0, limit).map((r) => ({
    kind: 'record',
    title: r.question,
    text: `${(Number(r.probability) * 100).toFixed(0)}% on ${day(r.indexed_at)}, from ${int(r.forecasters || 0)} forecasters${r.close_date ? `; closes ${day(r.close_date)}` : ''}. A play-money forecast: opinion with nothing real at stake, not a market price.`,
    url: r.link || null,
    date: day(r.indexed_at),
    period: day(r.indexed_at),
    entities: [],
  }));
}

/** The words that make an event what it is. Its numbers count: 2026 and 2027 are two events. */
const eventWords = (q) =>
  new Set(
    norm(q)
      .trim()
      .split(' ')
      .filter((w) => /\d/.test(w) || (w.length > 1 && !STOP.has(w))),
  );
export function sameEvent(a, b) {
  const [x, y] = [eventWords(a.question), eventWords(b.question)];
  const nums = (s) =>
    [...s]
      .filter((w) => /\d/.test(w))
      .sort()
      .join(' ');
  if (x.size < 2 || y.size < 2 || nums(x) !== nums(y)) return false;
  if (a.ends && b.ends && Math.abs(Date.parse(a.ends) - Date.parse(b.ends)) > 45 * 86400000)
    return false;
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both) >= 0.7;
}
/** One event that both a crowd and a market put a number on. Only a close match of the words is one. */
export function crowdBesideMarkets(rows, markets) {
  const out = [];
  for (const r of rows || []) {
    const m = (markets || []).find(
      (x) =>
        ok(x.probability) &&
        sameEvent(
          { question: r.question, ends: r.close_date },
          { question: x.question, ends: x.end_date },
        ),
    );
    if (!m || !ok(r.probability)) continue;
    const [c, k] = [Number(r.probability) * 100, Number(m.probability) * 100];
    out.push(
      item(
        `Crowd and market on one event: ${r.question}`,
        `The play-money crowd gave ${c.toFixed(0)}% on ${day(r.indexed_at)}, the market “${m.question}” ${k.toFixed(0)}% on ${day(m.indexed_at)}, ${Math.abs(c - k).toFixed(0)} points apart. Matched by their words and closing dates. Their terms can differ, and neither number is established as right.`,
        { date: day(r.indexed_at), period: day(r.indexed_at), url: m.link || null },
      ),
    );
  }
  return out.slice(0, 2);
}

/* ── fund holdings ──────────────────────────────────────────────────── */

const FUND_NOTE =
  'From each fund’s latest public holdings report, up to two months old when published. Only the funds tracked here, not every fund.';
/** The funds a question names, by ticker or by the fund's name. */
export const fundsNamed = (funds, question) => {
  const tokens = new Set(String(question).match(/\b[A-Z]{2,5}\b/g) || []);
  const q = norm(question);
  return (funds || []).filter((f) => tokens.has(f.ticker) || (f.name && q.includes(norm(f.name))));
};
/** @param {{ funds: object[], details?: object[], holders?: object[], ticker?: string }} d */
export function fundEvidence({ funds = [], details = [], holders = [], ticker = null } = {}) {
  const out = [];
  for (const f of details.filter(Boolean).slice(0, 3)) {
    const top = f.top.filter((h) => ok(h.pct)).slice(0, 10);
    out.push(
      item(
        `${f.ticker}: largest holdings`,
        `${f.name}, holdings on ${f.reportDate}: ${int(f.holdingsCount)} positions${ok(f.netAssets) ? `, net assets ${usd(f.netAssets)}` : ''}. Ten largest, ${one(top.reduce((s, h) => s + h.pct, 0))}% of the fund: ${top.map((h) => `${h.name} ${one(h.pct)}%`).join('; ')}. ${FUND_NOTE}`,
        {
          date: f.reportDate,
          period: `Holdings on ${f.reportDate}`,
          entities: [f.ticker],
          ...ranking(
            `fund_${String(f.ticker).toLowerCase()}`,
            `${f.ticker}, ten largest holdings`,
            'percent',
            top.map((h) => ({ label: h.name, sub: h.ticker, value: h.pct })),
            {
              period: `Holdings on ${f.reportDate}`,
              source: 'SEC Form N-PORT',
              method: 'share of net assets as reported',
            },
          ),
        },
      ),
    );
  }
  if (ticker && holders.length) {
    const top = holders.slice(0, 10);
    out.push(
      item(
        `Funds with the largest share in ${ticker}`,
        `${holders.length} of ${funds.length} tracked funds hold ${ticker}. By weight: ${top.map((h) => `${h.ticker} ${one(h.pct)}% (${usd(h.value)}, ${h.reportDate})`).join('; ')}. ${FUND_NOTE}`,
        {
          date: top[0].reportDate,
          period: 'Latest report of each fund',
          entities: [ticker],
          ...ranking(
            'fund_holders',
            `Weight of ${ticker} in tracked funds`,
            'percent',
            top.map((h) => ({ label: h.ticker, sub: h.fund, value: h.pct })),
            {
              period: 'Latest report of each fund',
              source: 'SEC Form N-PORT',
              method: 'share of net assets as reported',
            },
          ),
        },
      ),
    );
  }
  if (!out.length && funds.length) {
    const top = [...funds].filter((f) => ok(f.netAssets)).sort(by((f) => f.netAssets));
    out.push(
      item(
        'Largest funds tracked, by net assets',
        `${top
          .slice(0, 8)
          .map(
            (f) => `${f.ticker} ${usd(f.netAssets)} (${int(f.holdings)} holdings, ${f.reportDate})`,
          )
          .join('; ')}. ${funds.length} funds are tracked. ${FUND_NOTE}`,
        { date: top[0]?.reportDate || null, period: 'Latest report of each fund' },
      ),
    );
  }
  return out;
}

/* ── executive pay ──────────────────────────────────────────────────── */

export function payEvidence(rows, { tickers = [], question = '' } = {}) {
  const all = (rows || []).filter((r) => ok(r.totalComp) && r.company);
  if (!all.length) return [];
  const note =
    'From each company’s pay-versus-performance table. Total pay is the reported figure and includes share awards at their grant value; pay actually paid revalues them, so it can be negative.';
  const line = (r) =>
    `${r.company}${r.peoName ? `, ${r.peoName}` : ''}: total pay ${usd(r.totalComp)}${ok(r.paid) ? `, actually paid ${usd(r.paid)}` : ''} in fiscal ${r.fiscalYear}`;
  const mine = all.filter((r) => tickers.includes(r.ticker)).slice(0, 6);
  const out = mine.map((r) =>
    item(
      `Chief executive pay: ${r.company}`,
      `${line(r)}.${ok(r.tsr) ? ` $100 invested at the start of the table was worth $${one(r.tsr)}${ok(r.peerTsr) ? `, against $${one(r.peerTsr)} for its peer group` : ''}.` : ''}${ok(r.netIncome) ? ` Net income ${usd(r.netIncome)}.` : ''} ${note}`,
      {
        url: r.href || null,
        date: day(r.filedAt),
        period: `Fiscal ${r.fiscalYear}`,
        entities: [r.ticker, r.company].filter(Boolean),
      },
    ),
  );
  const chart = (list, title) =>
    ranking(
      'ceo_pay',
      title,
      'USD',
      list.map((r) => ({
        label: r.company,
        sub: `Fiscal ${r.fiscalYear}`,
        value: r.totalComp,
      })),
      {
        period: 'Latest fiscal year of each company',
        source: 'SEC proxy statements',
        method: 'total pay of the principal executive as reported',
      },
    );
  if (mine.length >= 2)
    out.push(
      item(
        'Chief executive pay compared',
        `${[...mine]
          .sort(by((r) => r.totalComp))
          .map(line)
          .join('; ')}. ${note}`,
        { period: 'Latest fiscal year of each', ...chart(mine, 'Chief executive total pay') },
      ),
    );
  if (!mine.length && !tickers.length) {
    const low = /\b(lowest|least|smallest)\b/i.test(question);
    const newest = Math.max(...all.map((r) => r.fiscalYear));
    /* One old filing must not stand beside this year's: the latest two fiscal years only. */
    const top = all
      .filter((r) => r.fiscalYear >= newest - 1 && r.totalComp > 0)
      .sort((a, b) => (low ? 1 : -1) * (a.totalComp - b.totalComp))
      .slice(0, 8);
    out.push(
      item(
        `${low ? 'Lowest' : 'Highest'} chief executive pay on file`,
        `Among ${int(all.length)} companies with a table on file, fiscal ${newest - 1} or ${newest}: ${top.map(line).join('; ')}. ${note}`,
        {
          date: day(top[0]?.filedAt),
          period: `Fiscal ${newest - 1} and ${newest}`,
          entities: top.map((r) => r.company),
          ...chart(top, `${low ? 'Lowest' : 'Highest'} chief executive total pay`),
        },
      ),
    );
  }
  return out;
}

/* ── activist and large stakes ──────────────────────────────────────── */

export function stakeEvidence(rows, { tickers = [], question = '' } = {}) {
  const list = (rows || []).filter((r) => r.subject && ok(r.percentOfClass));
  const passive = /\b13g\b|\bpassive\b/i.test(question);
  /* An investor that means to influence files 13D; a passive holder files 13G. */
  const want = passive ? /13G/ : /13D/;
  const mine = list.filter((r) =>
    tickers.length ? tickers.includes(r.ticker) : want.test(r.form || ''),
  );
  return mine.slice(0, 8).map((r) => ({
    kind: 'record',
    title: `${r.filer || 'An investor whose name was not confirmed'}: ${one(r.percentOfClass)}% of ${r.subject}`,
    text: `Schedule ${r.form || '13D or 13G'}${r.isAmendment ? ', amended' : ''}, filed ${day(r.filedAt)}${r.eventDate ? ` for ${r.eventDate}` : ''}: ${one(r.percentOfClass)}% of the class${ok(r.shares) ? `, ${int(r.shares)} shares` : ''}.${r.purposeTags?.length ? ` Stated purpose: ${r.purposeTags.map((t) => t.label).join(', ')}.` : ''} ${/13G/.test(r.form || '') ? 'A 13G is filed by holders who state they do not seek control.' : 'A 13D is filed by holders who may seek to influence the company; filing one is not a campaign in itself.'}`,
    url: r.href || null,
    date: day(r.filedAt),
    period: day(r.filedAt),
    entities: [r.ticker, r.filer].filter(Boolean),
  }));
}

/* ── insider trades ─────────────────────────────────────────────────── */

const INSIDER_NOTE =
  'Open-market purchases and sales reported on Form 4, due within two business days. Many sales follow plans set months ahead, so a sale alone is not a view on the shares.';
/**
 * Open-market trades by the company's own people, by month and one by one (Form 4, codes P and S). Awards,
 * exercises, gifts and tax payments are not decisions to buy or sell and are left out.
 */
export function insiderPanel({ ticker, rows = [], since = null }) {
  const own = rows
    .filter((r) => ['P', 'S'].includes(r.code) && !r.derivative && r.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!own.length) return null;
  const by = new Map();
  for (const r of own) {
    const m = String(r.date).slice(0, 7);
    const at = by.get(m) || { month: m, bought: 0, sold: 0, purchases: 0, sales: 0 };
    at[r.code === 'P' ? 'bought' : 'sold'] += ok(r.value) ? Number(r.value) : 0;
    at[r.code === 'P' ? 'purchases' : 'sales'] += 1;
    by.set(m, at);
  }
  return {
    ticker,
    since,
    total: own.length,
    months: [...by.values()].sort((a, b) => a.month.localeCompare(b.month)),
    latest: own.slice(0, 12).map((r) => ({
      insider: r.insider,
      title: r.title || null,
      side: r.code === 'P' ? 'bought' : 'sold',
      date: r.date,
      shares: ok(r.shares) ? Number(r.shares) : null,
      value: ok(r.value) ? Number(r.value) : null,
      url: r.href || null,
    })),
  };
}

export function insiderEvidence({
  overview = null,
  rows = [],
  ticker = null,
  question = '',
  since = null,
} = {}) {
  /* The forms stored do not reach back a year yet, and an answer may not say that they do. */
  const span0 = since ? `the forms filed since ${day(since)}` : 'the forms read';
  if (ticker) {
    const own = rows.filter((r) => ['P', 'S'].includes(r.code) && !r.derivative && r.date);
    if (!own.length)
      return rows.length
        ? [
            item(
              `Insider trades: ${ticker}`,
              `No open-market purchase or sale by an insider of ${ticker} is in ${span0}; the ${rows.length} reported transactions are awards, exercises, gifts or tax payments. ${INSIDER_NOTE}`,
              { date: rows[0].date, period: span0, entities: [ticker] },
            ),
          ]
        : [];
    const side = (code) => {
      const l = own.filter((r) => r.code === code);
      return {
        n: l.length,
        who: new Set(l.map((r) => r.insider)).size,
        v: l.reduce((s, r) => s + (r.value || 0), 0),
      };
    };
    const [b, s] = [side('P'), side('S')];
    /* The loader stops at 500 rows; past that a total is of the newest ones. */
    const span =
      rows.length >= 500 ? `the ${own.length} newest trades, from ${own.at(-1).date}` : span0;
    return [
      item(
        `Insider purchases and sales: ${ticker}`,
        `In ${span}: ${b.n} purchases by ${b.who} insiders worth ${usd(b.v)}, ${s.n} sales by ${s.who} insiders worth ${usd(s.v)}. ${INSIDER_NOTE}`,
        { date: own[0].date, period: `Through ${own[0].date}`, entities: [ticker] },
      ),
      ...own.slice(0, 5).map((r) => ({
        kind: 'record',
        title: `${r.insider} ${r.code === 'P' ? 'bought' : 'sold'} ${ticker}`,
        text: `${r.title ? `${r.title}. ` : ''}${r.date}: ${ok(r.shares) ? `${int(r.shares)} shares` : 'share count not stated'}${ok(r.price) ? ` at $${Number(r.price).toFixed(2)}` : ''}${ok(r.value) ? `, ${usd(r.value)}` : ''}.`,
        url: r.href || null,
        date: r.date,
        period: r.date,
        entities: [ticker, r.insider],
      })),
    ];
  }
  if (!overview?.asOf) return [];
  const { stats: t } = overview;
  const pd = `30 days to ${overview.asOf}`;
  const list = (l) =>
    l
      .slice(0, 6)
      .map((r) => `${r.insider}, ${r.company || r.ticker}, ${usd(r.value)} on ${r.date}`)
      .join('; ');
  const sells = /\b(sell\w*|sold|sales?)\b/i.test(question);
  const top = sells ? overview.topSells : overview.topBuys;
  const out = [
    item(
      `Largest insider ${sells ? 'sales' : 'purchases'}`,
      `${pd}: ${list(top)}. All companies: ${int(t.buys)} purchases worth ${usd(t.buyValue)}, ${int(t.sells)} sales worth ${usd(t.sellValue)}. ${INSIDER_NOTE}`,
      {
        date: overview.asOf,
        period: pd,
        entities: top.slice(0, 6).map((r) => r.ticker),
        ...ranking(
          'insider_trades',
          `Largest insider ${sells ? 'sales' : 'purchases'}`,
          'USD',
          top.slice(0, 8).map((r) => ({
            label: r.ticker ? `${r.insider}, ${r.ticker}` : r.insider,
            sub: r.date,
            value: r.value,
          })),
          { period: pd, source: 'SEC Form 4', method: 'shares times price of each reported trade' },
        ),
      },
    ),
  ];
  const c = (overview.clusters || []).filter((x) => x.ticker && ok(x.value));
  if (!sells && c.length)
    out.push(
      item(
        'Companies where several insiders bought',
        `${c
          .slice(0, 6)
          .map(
            (x) =>
              `${x.company || x.ticker}: ${x.insiders.length} insiders, ${usd(x.value)}, ${x.from} to ${x.to}`,
          )
          .join('; ')}. ${INSIDER_NOTE}`,
        {
          date: overview.asOf,
          period: `90 days to ${overview.asOf}`,
          entities: c.map((x) => x.ticker),
        },
      ),
    );
  return out;
}

/* ── country rankings ───────────────────────────────────────────────── */

export function rankingEvidence(snap, { question = '', countries = [] } = {}) {
  if (!snap?.scores?.length) return [];
  const dims = snap.dimensions.filter((d) => d.has_data && snap.dimensionSet.includes(d.id));
  const nameOf = new Map(
    (snap.countries || []).filter((c) => c.sovereignRanking !== false).map((c) => [c.code, c.name]),
  );
  const q = norm(question);
  const stem = (w) => w.replace(/(ional|ion|al|y|s)$/, '');
  const asked = dims.filter((d) =>
    norm(d.name)
      .trim()
      .split(' ')
      .some((w) => w.length > 4 && q.includes(` ${stem(w)}`)),
  );
  const pd = String(snap.year);
  const note = `Ezana’s Global Empire Rankings, scores from 0 to 100 built from public indicators for ${pd}. A higher score is always the stronger position, so a high debt or wealth-gap score means a lighter burden or a smaller gap. It is not a forecast.`;
  const board = (id) =>
    snap.scores
      .filter((s) => s.dimensionId === id && ok(s.score) && nameOf.has(s.iso3))
      .sort(by((s) => s.score));
  const boards = new Map(dims.map((d) => [d.id, board(d.id)]));
  const out = [];
  for (const c of countries.slice(0, 4)) {
    const lines = dims
      .map((d) => {
        const l = boards.get(d.id);
        const i = l.findIndex((s) => s.iso3 === c.iso3);
        return i < 0 ? null : `${d.name} ${one(l[i].score)} (${i + 1} of ${l.length})`;
      })
      .filter(Boolean);
    if (lines.length)
      out.push(
        item(`Country rankings: ${c.name || nameOf.get(c.iso3)}`, `${lines.join('; ')}. ${note}`, {
          period: pd,
          entities: [c.name || nameOf.get(c.iso3)].filter(Boolean),
        }),
      );
  }
  for (const d of (asked.length ? asked : countries.length ? [] : dims).slice(0, 3)) {
    const l = boards.get(d.id).slice(0, 10);
    if (l.length < 2) continue;
    out.push(
      item(
        `Highest ranked countries: ${d.name}`,
        `${l.map((s, i) => `${i + 1}. ${nameOf.get(s.iso3)} ${one(s.score)}`).join('; ')}. ${boards.get(d.id).length} countries are scored. ${note}`,
        {
          period: pd,
          entities: l.map((s) => nameOf.get(s.iso3)),
          ...ranking(
            `rank_${d.id}`,
            `${d.name}, highest scores`,
            'score out of 100',
            l.map((s) => ({ label: nameOf.get(s.iso3), value: s.score })),
            {
              period: pd,
              source: 'Ezana Global Empire Rankings',
              method: 'weighted score of the indicators reported for the country',
            },
          ),
        },
      ),
    );
  }
  return out;
}

/* ── commercial property ────────────────────────────────────────────── */

const PROPERTY = {
  COMREPUSQ159N: ['Commercial property prices, change on a year earlier', 'level'],
  DRCRELEXFACBS: ['Delinquency rate on commercial property loans at banks', 'level'],
  CREACBW027SBOG: ['Commercial property loans at US banks', 'usd', 1e9],
  TLOFCONS: ['Office construction spending, annual rate', 'usd', 1e6],
  TLCOMCONS: ['Commercial construction spending, annual rate', 'usd', 1e6],
  TLNRESCONS: ['Nonresidential construction spending, annual rate', 'usd', 1e6],
  PRMFGCONS: ['Factory construction spending, annual rate', 'usd', 1e6],
};
export function propertyEvidence(d) {
  const at = new Map((d?.series || []).map((s) => [s.id, s]));
  return Object.entries(PROPERTY)
    .map(([id, [label, kind, scale]]) => {
      const pts = (at.get(id)?.points || []).filter((p) => ok(p.value));
      const last = pts.at(-1);
      if (!last) return null;
      const from = yearBefore(last.date);
      /* Weekly dates move: the nearest one within ten days of a year before. */
      const prior = pts.findLast?.(
        (p) => p.date <= from && Date.parse(from) - Date.parse(p.date) <= 10 * 86400000,
      );
      const then = prior
        ? kind === 'usd'
          ? `, ${pct((last.value / prior.value - 1) * 100)} against a year earlier`
          : `, against ${one(prior.value)}% a year earlier`
        : '';
      return item(
        label,
        `${label}: ${kind === 'usd' ? usd(last.value * scale) : `${one(last.value)}%`} at ${last.date}${then}. United States as a whole, not a city or a building.`,
        { date: last.date, period: last.date },
      );
    })
    .filter(Boolean);
}

/* ── consumer spending ──────────────────────────────────────────────── */

const RETAIL = [
  ['44X72', 'Total retail and food services', null],
  ['441', 'Motor vehicle and parts dealers', /\b(cars?|autos?|vehicles?|dealers?)\b/i],
  ['442', 'Furniture and home furnishings stores', /\b(furniture|furnishings?)\b/i],
  ['443', 'Electronics and appliance stores', /\b(electronics?|appliances?)\b/i],
  [
    '444',
    'Building material and garden stores',
    /\b(home improvement|building materials?|garden|diy)\b/i,
  ],
  ['445', 'Food and beverage stores', /\b(grocer\w*|supermarkets?|food stores?)\b/i],
  ['446', 'Health and personal care stores', /\b(pharmac\w*|drug ?stores?|personal care)\b/i],
  ['447', 'Gasoline stations', /\b(gasoline|fuel|gas stations?|petrol)\b/i],
  ['448', 'Clothing stores', /\b(cloth\w*|apparel|fashion)\b/i],
  [
    '452',
    'General merchandise stores',
    /\b(general merchandise|department stores?|discount stores?|warehouse clubs?)\b/i,
  ],
  ['454', 'Nonstore retailers', /\b(online|e-?commerce|nonstore)\b/i],
  ['722', 'Restaurants and bars', /\b(restaurants?|dining|eating out|bars)\b/i],
];
const HOUSEHOLD = {
  DRCCLACBS: ['Credit card delinquency rate at banks', 'percent'],
  CCLACBW027SBOG: ['Credit card loans at US banks', 'usd', 1e9],
  PSAVERT: ['Personal saving rate', 'percent'],
  DSPIC96: ['Disposable income after inflation, annual rate', 'usd', 1e9],
  PCEC96: ['Consumer spending after inflation, annual rate', 'usd', 1e9],
  TDSP: ['Household debt payments, share of disposable income', 'percent'],
};
const RETAIL_NOTE =
  'Seasonally adjusted and before inflation, so a rise in prices counts as a rise in sales. The newest month is an advance estimate and is revised. United States stores as a whole, not one company.';
const at12 = (pts, last) => {
  const from = `${Number(last.period.slice(0, 4)) - 1}${last.period.slice(4)}`;
  return pts.find((p) => p.period === from);
};
/**
 * @param {object} d  getConsumerSpending(): monthly retail sales in USD millions
 * @param {object} h  getHouseholds(): household series
 */
export function consumerEvidence(d, h, question = '') {
  const rows = RETAIL.map(([code, label, re]) => {
    const pts = (d?.series?.[code] || []).filter((p) => ok(p.value));
    const last = pts.at(-1);
    const before = pts.at(-2);
    const year = last ? at12(pts, last) : null;
    return last
      ? {
          code,
          label,
          named: Boolean(re?.test(question)),
          last,
          change: year ? (last.value / year.value - 1) * 100 : null,
          month: before ? (last.value / before.value - 1) * 100 : null,
        }
      : null;
  }).filter(Boolean);
  const out = [];
  const say = (r) =>
    `${r.label}: ${usd(r.last.value * 1e6)} in ${r.last.period}${ok(r.change) ? `, ${pct(r.change)} on a year earlier` : ''}`;
  const total = rows.find((r) => r.code === '44X72');
  if (total) {
    const cpi = (d.cpi || []).filter((p) => ok(p.value));
    const c = cpi.find((p) => p.period === total.last.period);
    const was = c ? at12(cpi, c) : null;
    const prices = was
      ? ` Consumer prices changed by ${pct((c.value / was.value - 1) * 100)} over the same year.`
      : '';
    out.push(
      item(
        'Retail and restaurant sales, United States',
        `${say(total)}${ok(total.month) ? `, ${pct(total.month)} on the month before` : ''}.${prices} ${RETAIL_NOTE}`,
        { date: `${total.last.period}-01`, period: total.last.period },
      ),
    );
  }
  for (const r of rows.filter((x) => x.named).slice(0, 3))
    out.push(
      item(`Retail sales: ${r.label}`, `${say(r)}. ${RETAIL_NOTE}`, {
        date: `${r.last.period}-01`,
        period: r.last.period,
      }),
    );
  /* One month for every bar. A category published later would not be comparable. */
  const same = rows
    .filter((r) => r.code !== '44X72' && ok(r.change) && r.last.period === total?.last.period)
    .sort(by((r) => r.change));
  if (same.length > 1)
    out.push(
      item(
        'Retail sales by kind of store, change on a year earlier',
        `${total.last.period}: ${same.map((r) => `${r.label} ${pct(r.change)}`).join('; ')}. ${RETAIL_NOTE}`,
        {
          date: `${total.last.period}-01`,
          period: total.last.period,
          ...ranking(
            'retail_change',
            'Retail sales, change on a year earlier',
            'percent',
            same.map((r) => ({ label: r.label, value: r.change })),
            {
              period: total.last.period,
              source: 'US Census Bureau',
              method: 'seasonally adjusted monthly sales against the same month a year earlier',
            },
          ),
        },
      ),
    );
  const series = new Map((h?.series || []).map((s) => [s.id, s]));
  for (const [id, [label, kind, scale]] of Object.entries(HOUSEHOLD)) {
    const pts = (series.get(id)?.points || []).filter((p) => ok(p.value));
    const last = pts.at(-1);
    if (!last) continue;
    const from = yearBefore(last.date);
    const prior = pts.findLast?.(
      (p) => p.date <= from && Date.parse(from) - Date.parse(p.date) <= 10 * 86400000,
    );
    const is = (p) => (kind === 'usd' ? usd(p.value * scale) : `${one(p.value)}%`);
    out.push(
      item(
        label,
        `${label}: ${is(last)} at ${last.date}${prior ? (kind === 'usd' ? `, ${pct((last.value / prior.value - 1) * 100)} against a year earlier` : `, against ${is(prior)} a year earlier`) : ''}. United States households as a whole.`,
        { date: last.date, period: last.date },
      ),
    );
  }
  return out.slice(0, 9);
}

/* ── legislation ────────────────────────────────────────────────────── */

const ASIDE = new Set(
  'the and for are what which who when where how why does did has have was were with about from that this these those into any new bill bills act acts law laws legislation congress congressional house senate committee committees hearing hearings meeting meetings pass passed passing passes vote votes voting recent recently latest upcoming scheduled week month today moving move through pending being introduced currently right now there their they will would could affect affecting impact stage status happening going track most out would schedule'.split(
    ' ',
  ),
);
const stem = (w) => (w.length > 4 ? w.replace(/(ies|es|s)$/, '') : w);
const topicOf = (q) => [
  ...new Set(
    norm(q)
      .trim()
      .split(' ')
      .filter((w) => w.length > 2 && !ASIDE.has(w) && !/^\d+$/.test(w))
      .map(stem),
  ),
];
const BILL = { hr: 'H.R.', s: 'S.', hres: 'H.Res.', sres: 'S.Res.', hjres: 'H.J.Res.', sjres: 'S.J.Res.', hconres: 'H.Con.Res.', sconres: 'S.Con.Res.' }; // prettier-ignore
const billName = (b) => `${BILL[b.type] || String(b.type || '').toUpperCase()} ${b.number}`;
/**
 * @param {{ bills: object[], meetings: object[] }} d
 * A bill's own words only. The passage estimate stored beside a bill is a model's and is not evidence.
 */
export function legislationEvidence(d, question = '', { now = new Date() } = {}) {
  const bills = (d?.bills || []).filter((b) => b.title && b.latest_action_date);
  const meetings = (d?.meetings || []).filter((m) => m.title && m.meeting_date);
  const words = topicOf(question);
  const fits = (text) => {
    const t = norm(text);
    return words.filter((w) => t.includes(` ${w}`)).length;
  };
  const pick = (rows, textOf, dateOf) => {
    const newest = [...rows].sort((a, b) => String(dateOf(b)).localeCompare(String(dateOf(a))));
    if (!words.length) return newest;
    const hit = newest.map((r) => [r, fits(textOf(r))]).filter(([, n]) => n > 0);
    const best = Math.max(0, ...hit.map(([, n]) => n));
    return hit.filter(([, n]) => n === best).map(([r]) => r);
  };
  const cover = `From the ${int(bills.length)} recently updated bills Ezana holds, not every bill.`;
  const out = [];
  const mine = pick(
    bills,
    (b) => `${b.title} ${b.policy_area || ''}`,
    (b) => b.latest_action_date,
  );
  for (const b of mine.slice(0, 5))
    out.push({
      ...item(
        `${billName(b)}: ${String(b.title).slice(0, 140)}`,
        `${billName(b)}, ${b.title}.${b.policy_area ? ` Subject: ${b.policy_area}.` : ''}${b.introduced_date ? ` Introduced ${b.introduced_date}.` : ''} Latest action, ${b.latest_action_date}: ${b.latest_action_text || 'not stated'}. ${cover}`,
        {
          date: b.latest_action_date,
          period: b.latest_action_date,
          url: billUrl(b),
          entities: [billName(b)],
        },
      ),
      kind: 'record',
    });
  const wants = /\b(hearings?|meetings?|mark-?ups?|testif\w*|committees?)\b/i.test(question);
  const today = now.toISOString().slice(0, 10);
  const held = pick(
    meetings,
    (m) => `${m.title} ${m.committee || ''}`,
    (m) => m.meeting_date,
  );
  if (wants || (words.length && held.length))
    for (const m of held.slice(0, wants ? 5 : 2))
      out.push({
        ...item(
          `Committee meeting: ${String(m.title).slice(0, 140)}`,
          `${m.meeting_date > today ? 'Scheduled for' : 'Dated'} ${m.meeting_date}${m.committee ? `, ${m.committee}` : ''}${m.chamber ? ` (${m.chamber})` : ''}: ${m.title}. A meeting can be moved or called off after this was read.`,
          { date: m.meeting_date, period: m.meeting_date },
        ),
        kind: 'record',
      });
  return out;
}
const SLUG = { hr: 'house-bill', s: 'senate-bill', hres: 'house-resolution', sres: 'senate-resolution', hjres: 'house-joint-resolution', sjres: 'senate-joint-resolution', hconres: 'house-concurrent-resolution', sconres: 'senate-concurrent-resolution' }; // prettier-ignore
const billUrl = (b) =>
  SLUG[b.type]
    ? `https://www.congress.gov/bill/${b.congress}th-congress/${SLUG[b.type]}/${b.number}`
    : null;
