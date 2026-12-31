/**
 * The period a portfolio question asks about (Dec 31 2026).
 *
 * A period in the question always wins over the one a page has selected. "Why am I up this past
 * week?" was read as the page's six months, because only the page's own choices were known. Any
 * period with a start can now be read; one that cannot (since earnings) is named as such, and the
 * answer says which period it used instead.
 *
 * A code is a page's choice ('6M', 'YTD', 'ALL'), a length ('1D', '1W', '10D', '2Y'), a span of
 * the calendar so far ('WTD', 'MTD', 'QTD'), the one before it, which has ended ('PW', 'PM', 'PQ'),
 * trading sessions ('5S') or a date ('FROM:2026-03-01'). "The past week" is seven days back from
 * the last close; "last week" is the week that ended. Pure and client-safe.
 * Tested in scripts/check-sonar-portfolio-period.mjs.
 */
import { PERIODS, periodStart } from '../../portfolio-research/model.js';

const NUMBER = {
  a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, twelve: 12,
}; // prettier-ignore
const WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const UNIT = { D: 'day', W: 'week', M: 'month', Y: 'year', S: 'trading session' };
const MONTHS =
  'january february march april may june july august september october november december'.split(
    ' ',
  );
const MONTH = MONTHS.map((m) => (m === 'may' ? m : `${m}|${m.slice(0, m === 'september' ? 4 : 3)}`))
  .join('|')
  .concat('|sep');
const LENGTH = /^([1-9]\d{0,2})([DWMYS])$/;
const SO_FAR = ['WTD', 'MTD', 'QTD', 'YTD'];
const ENDED = ['PW', 'PM', 'PQ'];
const FROM = /^FROM:(\d{4}-\d{2}-\d{2})$/;

const iso = (d) => d.toISOString().slice(0, 10);
const at = (day) => new Date(`${day}T12:00:00Z`);
const shortDay = (day) =>
  at(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const isPeriod = (x) =>
  PERIODS.includes(x) || SO_FAR.includes(x) || ENDED.includes(x) || LENGTH.test(x) || FROM.test(x);

/* The date a "since March 3" names: the latest one that is not in the future. */
function sinceDate(q, now) {
  const m = q.match(
    new RegExp(
      `\\b(?:since|from|starting)\\s+(?:the (?:start|beginning|end) of\\s+)?(${MONTH})\\.?(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?)?(?:,?\\s+(20\\d\\d))?\\b`,
      'i',
    ),
  );
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3)));
  const date = (y) => new Date(Date.UTC(y, month, Number(m[2]) || 1, 12));
  const today = new Date(now);
  let d = date(Number(m[3]) || today.getUTCFullYear());
  if (!m[3] && d > today) d = date(today.getUTCFullYear() - 1);
  return d > today || d.getUTCMonth() !== month ? null : iso(d);
}

/**
 * @returns {{ code: string|null, words: string } | null} null when the question names no period;
 *   `code: null` when it names one that has no start here
 */
export function readPeriod(question, now = Date.now()) {
  const q = String(question || '');
  const hit = (re) => q.match(re)?.[0]?.toLowerCase().replace(/^the /, '');
  const since = sinceDate(q, now);
  if (since) return { code: `FROM:${since}`, words: `since ${shortDay(since)}` };
  if (hit(/\b(ytd|year[- ]to[- ]date|this year|since (?:the start|january 1|the new year))\b/i))
    return { code: 'YTD', words: 'this year' };
  if (hit(/\b(all[- ]time|since (?:i (?:started|opened|began)|inception)|entire history)\b/i))
    return { code: 'ALL', words: 'the whole history' };
  const n = q.match(
    /\b(?:(?:past|last|previous|over|in|for|trailing)\s+(?:the\s+)?(?:past\s+|last\s+)?)?(\d{1,3}|an?|one|two|couple(?: of)?|three|few|four|five|six|seven|eight|nine|ten|twelve)[- ](?:trading |business |calendar |market )?(day|week|month|quarter|year|session)s?\b(?!\s+(?:treasury|bond|note|yield|bill|moving|average|high|low|old|target))/i,
  );
  /* "The next five years" and "a one-day loss" are not a period to look back over. */
  const before = n
    ? q.slice(
        0,
        n.index +
          n[0].search(
            /\d|\b(?:an?|one|two|couple|three|few|four|five|six|seven|eight|nine|ten|twelve)\b/i,
          ),
      )
    : '';
  const back = n && /\b(past|last|previous|over|trailing)\b/i.test(n[0]);
  const counted =
    n &&
    !/\b(next|coming|following|another|within)\s+(?:the\s+)?$/i.test(before) &&
    !/\bnext\b/i.test(n[0]) &&
    (back || (/^[wmqy]/i.test(n[2]) && !/^an?$/i.test(n[1])));
  if (counted) {
    const k = Number(n[1]) || NUMBER[n[1].toLowerCase().split(' ')[0]];
    const u = n[2].toLowerCase();
    /* Five trading days are five closes, whatever the calendar did. Seven days are not. */
    const sessions =
      u === 'session' || (u === 'day' && /\b(trading|business|market) day/i.test(n[0]));
    const [k2, letter] = u === 'quarter' ? [k * 3, 'M'] : [k, sessions ? 'S' : u[0].toUpperCase()];
    const code = letter === 'M' && k2 === 12 ? '1Y' : `${k2}${letter}`;
    if (k > 0 && isPeriod(code)) return { code, words: periodWords(code) };
  }
  const plain = [
    [/\b(today|todays|yesterday|intraday|this morning|last session|latest session)\b/i, '1D'],
    [/\b(this week|week[- ]to[- ]date|wtd)\b/i, 'WTD'],
    [/(?<!\b(?:the|this|over) )\b(?:last|previous|prior) week\b|\b(?:last|previous|prior) (?:full|completed?|calendar|trading) week\b/i, 'PW'],
    [/\b(?:past|last|previous|prior|weekly|over the) ?week\b|\b1W\b|\bweekly (?:gain|loss|return|performance|move)\b/i, '1W'],
    [/\b(this month|month[- ]to[- ]date|mtd)\b/i, 'MTD'],
    [/(?<!\b(?:the|this|over) )\b(?:last|previous|prior) month\b|\b(?:last|previous|prior) (?:full|completed?|calendar) month\b/i, 'PM'],
    [/\b(?:past|last|previous|prior) month\b|\b1M\b/i, '1M'],
    [/\b(this quarter|quarter[- ]to[- ]date|qtd)\b/i, 'QTD'],
    [/(?<!\b(?:the|this|over) )\b(?:last|previous|prior) quarter\b|\b(?:last|previous|prior) (?:full|completed?|calendar) quarter\b/i, 'PQ'],
    [/\b(?:past|last|previous) quarter\b|\b3M\b/i, '3M'],
    [/\b6M\b/, '6M'],
    [/\b(?:past|last|previous) year\b|\b1Y\b/i, '1Y'],
  ].find(([re]) => re.test(q)); // prettier-ignore
  if (plain) {
    const said = hit(plain[0]);
    return {
      code: plain[1],
      words: /^(today|yesterday|this morning)/.test(said)
        ? said.replace('todays', 'today')
        : periodWords(plain[1]),
    };
  }
  /* A period with a start this answer has no date for. */
  const event = q.match(
    /\bsince (?:the |my |its |their )?(?:last |latest |most recent )?(earnings|election|inauguration|fed meeting|rate cut|rate hike|split|merger|crash|sell-?off|halving)\b/i,
  );
  return event ? { code: null, words: event[0].toLowerCase() } : null;
}

/** "over the past week": the period as it reads after "over the". */
export function periodWords(code) {
  const own = {
    '1D': 'the latest session',
    '1W': 'the past week',
    WTD: 'this week',
    MTD: 'this month',
    QTD: 'this quarter',
    PW: 'the previous week',
    PM: 'the previous month',
    PQ: 'the previous quarter',
    YTD: 'this year',
    ALL: 'the full history',
  }[code];
  if (own) return own;
  const from = code?.match(FROM);
  if (from) return `the time since ${shortDay(from[1])}`;
  const m = code?.match(LENGTH);
  if (!m) return 'the period';
  const k = Number(m[1]);
  return `${WORD[k] || k} ${UNIT[m[2]]}${k > 1 ? 's' : ''}`;
}

/** The same with its preposition: "over six months", "in the latest session", "since Mar 1, 2026". */
export function overPeriod(code) {
  const from = code?.match(FROM);
  if (from) return `since ${shortDay(from[1])}`;
  if (SO_FAR.includes(code)) return `so far ${periodWords(code)}`;
  return `${['1D', ...ENDED].includes(code) ? 'in' : 'over'} ${periodWords(code)}`;
}

/** A label for a figure: "1W return", "Return since Mar 1, 2026". */
export function periodReturnLabel(code) {
  const from = code?.match(FROM);
  if (ENDED.includes(code)) return `Return in ${periodWords(code)}`;
  return from ? `Return since ${shortDay(from[1])}` : `${code} return`;
}
/** The code as a person reads it: "SPY · 1W", "SPY · Since Mar 1, 2026". */
export const periodTag = (code) =>
  FROM.test(code)
    ? `Since ${shortDay(code.match(FROM)[1])}`
    : ({ PW: 'Previous week', PM: 'Previous month', PQ: 'Previous quarter' }[code] ?? code);

/* The first day of the calendar span a day is in: Monday, the 1st, or the 1st of the quarter. */
function spanStart(d, unit) {
  const x = new Date(d);
  if (unit === 'W') x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  else x.setUTCDate(1);
  if (unit === 'Q') x.setUTCMonth(x.getUTCMonth() - (x.getUTCMonth() % 3));
  return x;
}
const dayBefore = (d) => new Date(d.getTime() - 86400000);

/** The last day the period counts to, or null when it runs to the newest close. */
export function windowEnd(days, code) {
  if (!ENDED.includes(code) || !days.length) return null;
  const end = iso(dayBefore(spanStart(at(days.at(-1)), code[1])));
  return days.findLast((x) => x <= end) || null;
}

/**
 * The first day the period counts from. A length asked for in days or weeks starts at the last
 * close on or before it, so a holiday does not shorten the week. The page's own choices keep the
 * rule every other chart of the app uses.
 * @param {string[]} days  every day with a value, oldest first
 */
export function windowStart(days, code) {
  const last = days.at(-1);
  if (!last || code === 'ALL') return days[0] || null;
  if (code === '1D') return days.at(-2) || null;
  const steps = code.match(LENGTH);
  if (steps?.[2] === 'S') return days.at(-Number(steps[1]) - 1) || days[0];
  if (PERIODS.includes(code)) {
    const start = periodStart(last, code);
    return start ? days.find((d) => d >= start) : days[0];
  }
  const d = at(last);
  const from = code.match(FROM);
  const m = code.match(LENGTH);
  if (from) d.setTime(at(from[1]).getTime());
  else if (code === 'WTD') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 1);
  else if (code === 'MTD') d.setUTCDate(0);
  else if (code === 'QTD') d.setTime(dayBefore(spanStart(d, 'Q')).getTime());
  else if (ENDED.includes(code))
    /* The close before the span began, so its first day counts. */
    d.setTime(dayBefore(spanStart(dayBefore(spanStart(d, code[1])), code[1])).getTime());
  else if (m[2] === 'D') d.setUTCDate(d.getUTCDate() - Number(m[1]));
  else if (m[2] === 'W') d.setUTCDate(d.getUTCDate() - 7 * Number(m[1]));
  else if (m[2] === 'M') d.setUTCMonth(d.getUTCMonth() - Number(m[1]));
  else d.setUTCFullYear(d.getUTCFullYear() - Number(m[1]));
  const start = iso(d);
  return days.findLast((x) => x <= start) || days[0];
}

/** Whether the days on record reach back to where the period begins. */
export function reaches(days, code) {
  if (!days.length || ['ALL', '1D'].includes(code)) return true;
  const last = days.at(-1);
  const d = at(last);
  const m = code.match(LENGTH);
  const from = code.match(FROM);
  let start;
  if (from) start = from[1];
  else if (code === 'YTD') start = `${last.slice(0, 4)}-01-01`;
  else if (code === 'MTD') start = `${last.slice(0, 7)}-01`;
  else if (code === 'QTD') start = iso(spanStart(d, 'Q'));
  else if (ENDED.includes(code)) start = iso(spanStart(dayBefore(spanStart(d, code[1])), code[1]));
  else if (m?.[2] === 'S') return days.length > Number(m[1]);
  else if (code === 'WTD') return true;
  else {
    const k = Number(m[1]);
    if (m[2] === 'D') d.setUTCDate(d.getUTCDate() - k);
    else if (m[2] === 'W') d.setUTCDate(d.getUTCDate() - 7 * k);
    else if (m[2] === 'M') d.setUTCMonth(d.getUTCMonth() - k);
    else d.setUTCFullYear(d.getUTCFullYear() - k);
    start = iso(d);
  }
  /* A weekend and a holiday are not a gap. */
  return at(days[0]) - at(start) <= 5 * 86400000;
}

/**
 * What was asked beside what the figures cover, or null when no period was asked for.
 * @param {{ code: string|null, words: string } | null} asked
 * @param {{ from: string, to: string } | null} study  the days the return was measured on
 */
export function coverageOf({ asked, used, study, days, readAt }) {
  if (!asked) return null;
  const covers = study
    ? study.observations === 1
      ? `${shortDay(study.to)} session`
      : `${shortDay(study.from)} to ${shortDay(study.to)}`
    : null;
  const out = { asked: asked.words, used, covers, exact: true, why: null };
  const no = (why) => ({ ...out, exact: false, why });
  if (!study) return no('This account has no recorded return for that period.');
  if (!asked.code) return no('Sonar has no date for that start, so it used the period selected.');
  if (!reaches(days || [], asked.code)) return no(`Recorded history starts ${shortDay(days[0])}.`);
  if (/^(today|yesterday|this morning)/.test(asked.words) && readAt) {
    const here = new Date(readAt).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (asked.words !== 'yesterday' && study.to < here)
      return no('That is the latest session with closing prices.');
  }
  return out;
}
