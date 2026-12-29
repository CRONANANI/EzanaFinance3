/**
 * Stock-price catalyst questions (Nov 30 2026): "Why did Disney rise 19.96% in the past three
 * months?", "What moved NVDA this week?", "Give me three catalysts behind MSFT's rally".
 *
 * These are event-driven equity questions, not technical analysis and not a company summary.
 * This module only reads the question (and the page hint the Companion adds): whether it asks
 * for price drivers, how many, over which window, and the return the reader quoted. Pure and
 * client-safe; tested in scripts/check-sonar-catalysts.mjs.
 */

export const CATALYST_INTENT_VERSION = 'sonar-catalyst-intent-1';

const DRIVER =
  /\b(catalysts?|drivers?|driv(?:e|es|ing|en)|why\b[^?]*\b(?:up|down|rise|rose|risen|rising|rall(?:y|ied|ies)|jump(?:ed|s)?|soar(?:ed|s)?|surg(?:e|ed|es)|climb(?:ed|s)?|gain(?:ed|s)?|fall|fell|fallen|drop(?:ped|s)?|plung(?:e|ed)|slid|sank|declin(?:e|ed)|outperform(?:ed|ing)?|underperform(?:ed|ing)?|move[ds]?|volatil(?:e|ity))|what\s+(?:moved|drove|caused|explains?|is\s+(?:driving|behind)|has\s+(?:driven|moved))|which\s+(?:announcements?|events?|news)\s+(?:moved|drove))\b/i;
/* Technical questions stay technical ("is it overbought", "support levels"). */
const TECHNICAL =
  /\b(overbought|oversold|rsi|macd|moving average|support|resistance|chart pattern)\b/i;

/** Whether the question asks what moved a stock's price. */
export function wantsCatalysts(question) {
  const q = String(question || '');
  if (TECHNICAL.test(q)) return false;
  return (
    DRIVER.test(q) &&
    /\b(stock|shares?|price|rall(?:y|ied)|[A-Z]{1,5}\b|up|down|rise|rose|risen|fell|fall|catalysts?)\b/i.test(
      q,
    )
  );
}

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, twelve: 12 };
const num = (v) => (v == null ? null : (WORDS[String(v).toLowerCase()] ?? Number(v)));

/** How many catalysts were asked for (default 3, at most 5). */
export function requestedCount(question) {
  const m =
    /\b(one|two|three|four|five|\d)\s+(?:biggest\s+|main\s+|key\s+|top\s+)?(?:catalysts?|drivers?|reasons?|events?)\b/i.exec(
      String(question || ''),
    );
  const n = m ? num(m[1]) : 3;
  return Math.max(1, Math.min(5, Number.isFinite(n) ? n : 3));
}

/** The return the reader quoted ("risen 19.96%", "down 8%"), as a fraction, or null. */
export function statedReturn(question) {
  const q = String(question || '');
  const page = /\[Page:[^\]]*displayed\s+([+-−]?\d+(?:\.\d+)?)%/i.exec(q);
  const m = page || /([+-−]?\d+(?:\.\d+)?)\s?%/.exec(q);
  if (!m) return null;
  let v = Number(String(m[1]).replace('−', '-')) / 100;
  if (
    !page &&
    /\b(fell|fall|fallen|down|drop|dropped|declin|lost|slid|sank|plung)/i.test(q) &&
    v > 0
  )
    v = -v;
  return Number.isFinite(v) ? v : null;
}

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const iso = (d) => d.toISOString().slice(0, 10);
const minus = (now, { days = 0, months = 0, years = 0 }) => {
  const d = new Date(now.getTime());
  if (years) d.setUTCFullYear(d.getUTCFullYear() - years);
  if (months) d.setUTCMonth(d.getUTCMonth() - months);
  if (days) d.setUTCDate(d.getUTCDate() - days);
  return d;
};

/**
 * The window the question means, -> { from, to, label, source }.
 * A Companion page hint ("[Page: DIS 3M window from 2026-08-27, displayed +19.96%]") wins;
 * then explicit wording; then three months. `to` is today: the last session on or before it
 * is the end of the window.
 */
export function parseWindow(question, now = new Date()) {
  const q = String(question || '');
  const to = iso(now);
  const page = /\[Page:\s*[A-Z.]{1,6}\s+([0-9A-Z]{1,4})\s+window from\s+(\d{4}-\d{2}-\d{2})/i.exec(
    q,
  );
  if (page) return { from: page[2], to, label: rangeLabel(page[1]), source: 'page' };
  const n =
    /\b(?:past|last|previous|over\s+the\s+(?:past|last))\s+(\d+|one|two|three|four|five|six|twelve)\s+(day|week|month|year)s?\b/i.exec(
      q,
    ) || /\b(\d+|one|two|three|six|twelve)[-\s](day|week|month|year)s?\b/i.exec(q);
  if (n) {
    const k = num(n[1]);
    const unit = n[2].toLowerCase();
    const span =
      unit === 'day'
        ? { days: k }
        : unit === 'week'
          ? { days: 7 * k }
          : unit === 'month'
            ? { months: k }
            : { years: k };
    return {
      from: iso(minus(now, span)),
      to,
      label: `${k} ${unit}${k === 1 ? '' : 's'}`,
      source: 'question',
    };
  }
  const code = /\b(1W|1M|3M|6M|1Y)\b/.exec(q);
  if (code) {
    const span = {
      '1W': { days: 7 },
      '1M': { months: 1 },
      '3M': { months: 3 },
      '6M': { months: 6 },
      '1Y': { years: 1 },
    }[code[1]];
    return { from: iso(minus(now, span)), to, label: rangeLabel(code[1]), source: 'question' };
  }
  /* One session. `sessions` lets the reader of the closes start from the close before it, which a
     calendar day cannot name after a weekend. */
  if (
    /\b(?:today|yesterday|intraday|this (?:morning|afternoon)|overnight|after[- ]hours|pre-?market)\b/i.test(
      q,
    )
  )
    return {
      from: iso(minus(now, { days: 5 })),
      to,
      label: 'the latest session',
      source: 'question',
      sessions: 1,
    };
  const span = /\b(this|past|last)\s+(week|month|quarter|year)\b/i.exec(q);
  if (span && !(span[1].toLowerCase() === 'this' && /year/i.test(span[2]))) {
    const unit = span[2].toLowerCase();
    const back = {
      week: { days: 7 },
      month: { months: 1 },
      quarter: { months: 3 },
      year: { years: 1 },
    };
    return {
      from: iso(minus(now, back[unit])),
      to,
      label: span[1].toLowerCase() === 'this' ? `this ${unit}` : `the past ${unit}`,
      source: 'question',
    };
  }
  const since =
    /\b(since|in|during)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b(?:\s+(20\d{2}))?/i.exec(
      q,
    );
  if (since) {
    const m = MONTH_NAMES.indexOf(since[2].toLowerCase());
    const y = Number(since[3]) || now.getUTCFullYear() - (m > now.getUTCMonth() ? 1 : 0);
    const start = new Date(Date.UTC(y, m, 0));
    const end = new Date(Date.UTC(y, m + 1, 0));
    const whole = /since/i.test(since[1]) || end > now;
    return {
      from: iso(start),
      to: whole ? to : iso(end),
      label: `${since[1].toLowerCase()} ${since[2][0].toUpperCase()}${since[2].slice(1).toLowerCase()}`,
      source: 'question',
    };
  }
  if (/\b(ytd|year to date|this year)\b/i.test(q))
    return { from: `${now.getUTCFullYear()}-01-01`, to, label: 'year to date', source: 'question' };
  return { from: iso(minus(now, { months: 3 })), to, label: '3 months', source: 'default' };
}

function rangeLabel(code) {
  return (
    {
      '1D': '1 day',
      '1W': '1 week',
      '5D': '5 days',
      '1M': '1 month',
      '3M': '3 months',
      '6M': '6 months',
      '1Y': '1 year',
      YTD: 'year to date',
    }[String(code).toUpperCase()] || String(code)
  );
}

/**
 * The plain-words page hint the Companion appends to a catalyst question asked on a company
 * page, so the server measures the window the reader is looking at. Nothing else is added.
 */
export function pageHint(view, symbol) {
  if (!view || !symbol || !view.from) return '';
  const r = Number(view.displayedReturn);
  const pct = Number.isFinite(r) ? `, displayed ${r >= 0 ? '+' : ''}${r.toFixed(2)}%` : '';
  return ` [Page: ${symbol} ${view.timeframe || ''} window from ${view.from}${pct}]`.replace(
    /\s+window/,
    ' window',
  );
}
