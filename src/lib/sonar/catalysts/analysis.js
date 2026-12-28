/**
 * Stock-price catalyst analysis (Nov 30 2026). Pure: the panel fetches, this module reasons.
 *
 *   1. Verify the window return from daily closes (start = last close on or before the window
 *      start, end = last close in the window) and reconcile it with the return the reader quoted.
 *   2. Measure the benchmark (SPY) over the same closes, so a market-wide rally is called one.
 *   3. Put every dated event (earnings, 8-K, company news) on the trading calendar. Its reaction
 *      window runs from the close before the event day to the close of the first session after
 *      it, so a release after the bell or before the open is covered either way.
 *   4. Merge events whose windows overlap, measure each window's return and its excess over the
 *      benchmark, and rank distinct windows by evidence materiality and excess reaction, in the
 *      direction of the move. Up to the number asked for; fewer when fewer are supported.
 *   5. Label every statement: what was observed (the event record), the market reaction (closes),
 *      the interpretation (a template that never claims causation) and the evidence strength.
 *
 * Nothing here is written by a model and nothing is invented: a catalyst exists only when a
 * stored or provider event dates it. Large sessions with no dated event are reported as
 * unexplained moves, never as catalysts. Tested in scripts/check-sonar-catalysts.mjs.
 */

export const CATALYST_ANALYSIS_VERSION = 'sonar-catalysts-1';

const pct = (v, d = 1) =>
  Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%` : 'n/a';
const pts = (v) => (Number.isFinite(v) ? `${Math.abs(v * 100).toFixed(1)} pts` : 'n/a');
const money = (v) => (Number.isFinite(v) ? `$${v.toFixed(2)}` : 'n/a');
const bn = (v) =>
  Number.isFinite(v)
    ? Math.abs(v) >= 1e9
      ? `$${(v / 1e9).toFixed(2)}B`
      : `$${(v / 1e6).toFixed(0)}M`
    : 'n/a';
const day = (v) => String(v || '').slice(0, 10);

function cleanBars(bars) {
  return (Array.isArray(bars) ? bars : [])
    .map((b) => ({ date: day(b.date), close: Number(b.close) }))
    .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date) && Number.isFinite(b.close) && b.close > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter((b, i, a) => i === 0 || a[i - 1].date !== b.date);
}

/** The closes that bound a window: last on or before `from`, last on or before `to`. */
export function windowCloses(bars, from, to) {
  const b = cleanBars(bars);
  if (b.length < 2) return null;
  let start = null;
  for (const x of b) if (x.date <= from) start = x;
  if (!start) start = b.find((x) => x.date >= from) || null;
  let end = null;
  for (const x of b) if (x.date <= to) end = x;
  if (!start || !end || end.date <= start.date) return null;
  const series = b.filter((x) => x.date >= start.date && x.date <= end.date);
  return { start, end, series, return: end.close / start.close - 1, sessions: series.length - 1 };
}

/** Return between two dated closes in a bar list (exact dates), or null. */
function between(bars, a, z) {
  const s = bars.find((x) => x.date === a);
  const e = bars.find((x) => x.date === z);
  return s && e ? e.close / s.close - 1 : null;
}

/** The reaction window for an event dated `d`: close before d, to close of the session after d. */
export function reactionWindow(series, d) {
  let pre = null;
  for (const x of series) if (x.date < d) pre = x;
  const post = series.find((x) => x.date > d) || null;
  if (!pre || !post) return null;
  return { from: pre.date, to: post.date };
}

const STOP = new Set([
  'the',
  'company',
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'co',
  'ltd',
  'plc',
  'holdings',
  'group',
  'class',
  'and',
]);
/** Words that tie a headline to the company ("Disney" for The Walt Disney Company). */
export function nameTokens(company, ticker) {
  const words = String(company || '')
    .replace(/[.,()]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase()));
  /* The last distinctive word is usually the brand (Walt Disney -> Disney, Apple). */
  const brand = words.length ? [words[words.length - 1]] : [];
  return { brand, ticker: String(ticker || '').toUpperCase() };
}

export function mentionsCompany(title, tokens) {
  const t = String(title || '');
  if (tokens.ticker && new RegExp(`(^|[^A-Za-z])\\$?${tokens.ticker}([^A-Za-z]|$)`).test(t))
    return true;
  return tokens.brand.some((w) => new RegExp(`\\b${w.replace(/[^A-Za-z0-9]/g, '')}`, 'i').test(t));
}

const WEIGHT = { earnings: 3, filing: 2, news: 1 };

function earningsLine(e) {
  const parts = [];
  if (Number.isFinite(e.epsActual) && Number.isFinite(e.epsEstimated))
    parts.push(
      `EPS ${money(e.epsActual)} against a ${money(e.epsEstimated)} consensus (${e.epsActual >= e.epsEstimated ? 'beat' : 'miss'})`,
    );
  if (Number.isFinite(e.revenueActual) && Number.isFinite(e.revenueEstimated))
    parts.push(
      `revenue ${bn(e.revenueActual)} against ${bn(e.revenueEstimated)} expected (${e.revenueActual >= e.revenueEstimated ? 'beat' : 'miss'})`,
    );
  return parts.length ? parts.join('; ') : 'Results reported (no consensus figures in the record)';
}

function toEvents({ earnings, filings, news, tokens, from, to }) {
  const inWin = (d) => d >= from && d <= to;
  const out = [];
  for (const e of earnings || []) {
    const d = day(e.date);
    if (!inWin(d)) continue;
    const beat =
      Number.isFinite(e.epsActual) && Number.isFinite(e.epsEstimated)
        ? e.epsActual >= e.epsEstimated
        : null;
    out.push({
      kind: 'earnings',
      date: d,
      title: 'Quarterly results',
      observed: earningsLine(e),
      beat,
      provider: 'FMP earnings surprises',
      url: null,
      raw: e,
    });
  }
  for (const f of filings || []) {
    const d = day(f.date || f.filed_at);
    if (!inWin(d)) continue;
    const form = f.form || f.form_type || '8-K';
    if (!/^8-K/i.test(form)) continue;
    out.push({
      kind: 'filing',
      date: d,
      title: f.event || `Form ${form} filed`,
      observed: `${f.filer || f.filer_name || 'The company'} filed a Form ${form} on ${d}${
        f.event ? `: ${f.event.charAt(0).toLowerCase()}${f.event.slice(1)}` : ''
      }${f.eventDate && f.eventDate !== d ? ` (event dated ${f.eventDate})` : ''}.`,
      type: f.type || null,
      provider: 'SEC EDGAR',
      url: f.url || f.primary_doc_url || f.index_url || null,
    });
  }
  for (const n of news || []) {
    const d = day(n.date || n.published_utc);
    if (!inWin(d) || !mentionsCompany(n.title, tokens)) continue;
    out.push({
      kind: 'news',
      date: d,
      title: String(n.title || '').trim(),
      observed: `${n.publisher || n.publisher_name || 'News'} reported: "${String(n.title || '').trim()}"`,
      provider: n.publisher || n.publisher_name || 'News',
      url: n.url || n.article_url || null,
    });
  }
  return out;
}

/** Merge events whose reaction windows overlap into one candidate. */
function clusters(events, series) {
  const placed = events
    .map((e) => ({ ...e, window: reactionWindow(series, e.date) }))
    .filter((e) => e.window)
    .sort((a, b) => (a.window.from < b.window.from ? -1 : 1));
  const out = [];
  for (const e of placed) {
    const last = out[out.length - 1];
    if (last && e.window.from < last.window.to) {
      last.events.push(e);
      if (e.window.to > last.window.to) last.window.to = e.window.to;
    } else out.push({ window: { ...e.window }, events: [e] });
  }
  return out;
}

function strengthOf(c, hasBenchmark) {
  const top = Math.max(...c.events.map((e) => WEIGHT[e.kind] || 1));
  const x = Math.abs(hasBenchmark ? c.abnormal : c.reaction);
  if (top >= 2 && x >= 0.03) return 'Strong';
  if ((top >= 2 && x >= 0.012) || (top === 1 && x >= 0.025)) return 'Moderate';
  return 'Tentative';
}

function headlineOf(c) {
  const earn = c.events.find((e) => e.kind === 'earnings');
  if (earn)
    return earn.beat === false
      ? 'Quarterly results missed consensus'
      : earn.beat
        ? 'Quarterly results beat consensus'
        : 'Quarterly results';
  const filing = c.events.find((e) => e.kind === 'filing');
  const news = c.events.find((e) => e.kind === 'news');
  if (news) return news.title.length > 90 ? `${news.title.slice(0, 87).trim()}...` : news.title;
  return filing ? filing.title : 'Dated event';
}

function interpretationOf(c, dir, hasBenchmark, symbol) {
  const move = `${pct(c.reaction)} from the ${c.window.from} close to the ${c.window.to} close`;
  const vs = hasBenchmark
    ? `, ${pts(c.abnormal)} ${c.abnormal >= 0 ? 'more' : 'less'} than ${symbol}`
    : '';
  const earn = c.events.find((e) => e.kind === 'earnings');
  const aligned = Math.sign(hasBenchmark ? c.abnormal : c.reaction) === dir;
  if (earn)
    return `The shares moved ${move}${vs}. ${aligned ? 'The reaction is consistent with investors rewarding the results' : 'The reaction ran against the overall move'}; the price data alone does not show which line items or guidance drove it.`;
  return `The shares moved ${move}${vs}. The timing lines up with this coverage, but the record does not prove the coverage caused the move; other news in the same sessions may have contributed.`;
}

/**
 * @param {object} input
 * @param {string} input.ticker
 * @param {string} [input.company]
 * @param {{from:string,to:string,label?:string}} input.window
 * @param {number|null} [input.statedReturn]  fraction, the return the reader quoted
 * @param {Array<{date,close}>} input.bars
 * @param {Array<{date,close}>} [input.benchmarkBars]
 * @param {string} [input.benchmarkSymbol]
 * @param {Array} [input.earnings] fetchEarningsHistory rows
 * @param {Array} [input.filings]  {form,date,url,filer}
 * @param {Array} [input.news]     {date,title,url,publisher}
 * @param {object} [input.coverage] {newsFrom, earnings:boolean, filings:boolean, priceSource}
 * @param {number} [input.count]   catalysts asked for
 * @param {boolean} [input.reactionsBeyondWindow]  measure an event on the window's first or last
 *   day with the closes either side of the window
 */
export function buildCatalystAnalysis(input = {}) {
  const ticker = String(input.ticker || '').toUpperCase();
  const company = input.company || ticker;
  const want = Math.max(1, Math.min(5, Number(input.count) || 3));
  const win = input.window || {};
  const bench = input.benchmarkSymbol || 'SPY';
  const coverage = input.coverage || {};
  const base = { version: CATALYST_ANALYSIS_VERSION, ticker, company, requested: want };
  const w = windowCloses(input.bars, win.from, win.to);
  if (!w)
    return {
      ...base,
      status: 'unavailable',
      reason: `No daily closes for ${ticker} cover ${win.from || 'the window'} to ${win.to || 'today'}, so the move could not be verified and no catalysts are ranked.`,
    };
  const series = w.series;
  const bb = cleanBars(input.benchmarkBars);
  const bw = bb.length ? windowCloses(bb, w.start.date, w.end.date) : null;
  const hasBenchmark = !!bw;
  const dir = w.return >= 0 ? 1 : -1;

  /* 1. Stated against computed. */
  let stated = null;
  if (Number.isFinite(input.statedReturn)) {
    const diff = input.statedReturn - w.return;
    stated = {
      value: input.statedReturn,
      computed: w.return,
      agrees: Math.abs(diff) <= 0.0075,
      note:
        Math.abs(diff) <= 0.0075
          ? `The quoted ${pct(input.statedReturn, 2)} matches the closes (${pct(w.return, 2)}).`
          : `The quoted ${pct(input.statedReturn, 2)} differs from the close-to-close ${pct(w.return, 2)}; the page figure likely uses a live or intraday price and a different start point.`,
    };
  }

  /* 2. Events, reaction windows, excess over the benchmark. */
  const tokens = nameTokens(company, ticker);
  const events = toEvents({ ...input, tokens, from: w.start.date, to: w.end.date });
  /* A window that starts on a turn needs the close before it: results released on the evening of
     the peak are the likeliest cause of the fall that follows. */
  const around = input.reactionsBeyondWindow ? cleanBars(input.bars) : series;
  const cands = clusters(events, around).map((c) => {
    const reaction = between(around, c.window.from, c.window.to);
    const br = hasBenchmark ? between(bb, c.window.from, c.window.to) : null;
    const abnormal = reaction != null && br != null ? reaction - br : reaction;
    return { ...c, reaction, benchmarkReaction: br, abnormal };
  });
  const scored = cands
    .filter((c) => Number.isFinite(c.reaction))
    .map((c) => {
      const x = hasBenchmark ? c.abnormal : c.reaction;
      const weight = Math.max(...c.events.map((e) => WEIGHT[e.kind] || 1));
      return { ...c, aligned: Math.sign(x) === dir, score: weight * (0.004 + Math.abs(x)) };
    });
  /* A candidate counts only when it moved with the overall move and by more than noise. */
  const picked = scored
    .filter((c) => c.aligned && Math.abs(hasBenchmark ? c.abnormal : c.reaction) >= 0.008)
    .sort((a, b) => b.score - a.score)
    .slice(0, want);
  const offsetting = scored
    .filter((c) => !c.aligned && Math.abs(hasBenchmark ? c.abnormal : c.reaction) >= 0.015)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  /* 3. Sources. */
  const sources = [];
  const sourceId = (e) => {
    const id = `s${sources.length + 1}`;
    sources.push({
      id,
      kind: e.kind,
      label: e.kind === 'earnings' ? `${company} quarterly results (${e.date})` : e.title,
      provider: e.provider,
      date: e.date,
      url: e.url || null,
      supports: '',
    });
    return id;
  };
  const priceId = `s${sources.length + 1}`;
  sources.push({
    id: priceId,
    kind: 'prices',
    label: `${ticker} daily closes ${w.start.date} to ${w.end.date}`,
    provider: coverage.priceSource || 'Daily price history',
    date: w.end.date,
    url: null,
    supports: 'Window return and every reaction window',
  });
  if (hasBenchmark)
    sources.push({
      id: `s${sources.length + 1}`,
      kind: 'prices',
      label: `${bench} daily closes ${w.start.date} to ${w.end.date}`,
      provider: coverage.benchmarkSource || coverage.priceSource || 'Daily price history',
      date: w.end.date,
      url: null,
      supports: 'Benchmark return and excess reactions',
    });

  const catalysts = picked
    .sort((a, b) => b.score - a.score)
    .map((c, i) => {
      const evs = [...c.events]
        .sort((a, b) => (WEIGHT[b.kind] || 1) - (WEIGHT[a.kind] || 1))
        .slice(0, 3);
      const ids = evs.map((e) => {
        const id = sourceId(e);
        sources[sources.length - 1].supports =
          `Catalyst ${i + 1}: ${e.kind === 'news' ? 'dated coverage' : e.kind === 'earnings' ? 'results and consensus' : 'filing date'}`;
        return id;
      });
      return {
        rank: i + 1,
        title: headlineOf(c),
        kind: evs[0].kind,
        date: evs[0].date,
        window: c.window,
        reaction: c.reaction,
        benchmarkReaction: c.benchmarkReaction,
        abnormal: hasBenchmark ? c.abnormal : null,
        strength: strengthOf(c, hasBenchmark),
        observed: evs.map((e) => e.observed),
        marketReaction: `${pct(c.reaction)} close ${c.window.from} to close ${c.window.to}${hasBenchmark ? ` (${bench} ${pct(c.benchmarkReaction)}; excess ${pct(c.abnormal)})` : ''}`,
        interpretation: interpretationOf(c, dir, hasBenchmark, bench),
        sourceIds: [...ids, priceId],
        share: Number.isFinite(c.reaction) && w.return ? c.reaction / w.return : null,
      };
    });

  /* 4. Big sessions with no dated event: reported, never promoted to catalysts. */
  const covered = new Set(
    cands.flatMap((c) =>
      series.filter((x) => x.date > c.window.from && x.date <= c.window.to).map((x) => x.date),
    ),
  );
  const unexplained = [];
  for (let i = 1; i < series.length; i += 1) {
    const r = series[i].close / series[i - 1].close - 1;
    const br = hasBenchmark ? between(bb, series[i - 1].date, series[i].date) : null;
    const x = br != null ? r - br : r;
    if (!covered.has(series[i].date) && Math.sign(x) === dir && Math.abs(x) >= 0.02)
      unexplained.push({ date: series[i].date, reaction: r, abnormal: br != null ? x : null });
  }
  unexplained.sort(
    (a, b) => Math.abs(b.abnormal ?? b.reaction) - Math.abs(a.abnormal ?? a.reaction),
  );

  /* 5. Market-wide check, answer, limitations. */
  const marketWide =
    hasBenchmark && Math.sign(bw.return) === dir && Math.abs(bw.return) >= 0.6 * Math.abs(w.return);
  const relative = hasBenchmark ? w.return - bw.return : null;
  const lead = `${ticker} ${dir > 0 ? 'rose' : 'fell'} ${(Math.abs(w.return) * 100).toFixed(2)}% from ${money(w.start.close)} to ${money(w.end.close)} (closes ${w.start.date} to ${w.end.date})${hasBenchmark ? `, against ${pct(bw.return)} for ${bench}` : ''}.`;
  let body;
  if (marketWide)
    body = `Most of the move matches the broad market: ${bench} accounts for ${pct(bw.return)} of it, so company-specific catalysts explain at most ${pts(relative)}.`;
  else if (!catalysts.length)
    body = `No dated earnings, filing or company news in the stored record lines up with an outsized move in the same direction, so no catalyst is named.`;
  else
    body =
      catalysts.length === want
        ? `${want} dated events line up with outsized moves in the same direction.`
        : `Only ${catalysts.length} of the ${want} catalysts asked for are supported by a dated event with an outsized move.`;
  const share = catalysts.reduce((s, c) => s + (Number.isFinite(c.reaction) ? c.reaction : 0), 0);
  const tail =
    catalysts.length && w.return
      ? ` Their reaction windows account for ${pct(share)} of the ${pct(w.return)}; the rest built up on days without a dated event.`
      : '';

  const limitations = [];
  if (coverage.newsFrom && coverage.newsFrom > w.start.date)
    limitations.push(
      `Stored news for ${ticker} begins ${coverage.newsFrom}; events from ${w.start.date} to then could not be checked.`,
    );
  if (coverage.newsFrom === null)
    limitations.push(`No stored news for ${ticker} was available for this window.`);
  if (coverage.earnings === false)
    limitations.push(
      'Earnings results and consensus were not available from the provider for this run.',
    );
  if (!events.some((e) => e.kind === 'filing'))
    limitations.push(
      coverage.filings
        ? `${ticker} filed no Form 8-K in this window.`
        : `Form 8-K filings for ${ticker} could not be checked for this window.`,
    );
  if (!hasBenchmark)
    limitations.push(
      `${bench} closes were not available, so reactions are not adjusted for the market.`,
    );
  if (catalysts.length < want && !marketWide)
    limitations.push(
      `Fewer than ${want} catalysts are shown because only ${catalysts.length} met the evidence bar; none are filled in from general knowledge.`,
    );
  if (stated && !stated.agrees) limitations.push(stated.note);
  limitations.push(
    'Analyst rating changes and options flow are not in the stored record for this answer.',
  );

  const doesNotProve = [
    'Timing is not causation: a reaction window can contain other news, sector moves and flows.',
    `Excess returns subtract ${bench} only; sector and factor moves are not removed.`,
    'Headlines are matched by date and company name; the article text was not read for this answer.',
  ];
  if (unexplained.length)
    doesNotProve.push(
      `${unexplained.length} session${unexplained.length === 1 ? '' : 's'} with an outsized move had no dated event in the record (largest: ${unexplained[0].date}, ${pct(unexplained[0].abnormal ?? unexplained[0].reaction)}).`,
    );

  const markers = catalysts.map((c) => ({ rank: c.rank, date: c.window.to, eventDate: c.date }));
  return {
    ...base,
    status: 'ok',
    window: {
      from: w.start.date,
      to: w.end.date,
      label: win.label || null,
      startClose: w.start.close,
      endClose: w.end.close,
      sessions: w.sessions,
    },
    return: w.return,
    stated,
    benchmark: hasBenchmark ? { symbol: bench, return: bw.return, relative } : null,
    marketWide,
    answer: `${lead} ${body}${tail}`.trim(),
    catalysts,
    offsetting: offsetting.map((c) => ({
      date: c.events[0].date,
      title: headlineOf(c),
      reaction: c.reaction,
      abnormal: hasBenchmark ? c.abnormal : null,
    })),
    unexplained: unexplained.slice(0, 3),
    series: series.map((x) => ({ date: x.date, close: x.close })),
    markers,
    limitations,
    doesNotProve,
    sources,
    followUps: [
      `What are the main risks to ${ticker} after this move?`,
      `How did ${ticker} perform against its peers over the same ${win.label || 'window'}?`,
      `What did ${ticker}'s latest earnings call say about guidance?`,
    ],
  };
}
