/**
 * US equity market calendar for hosted competitions (NYSE and Nasdaq share
 * it): regular session 9:30 to 16:00 America/New_York, weekdays, minus
 * exchange holidays, with 13:00 early closes.
 *
 * The holiday table covers 2026 and 2027 and must be extended each year;
 * `calendarCovers()` lets the cron refuse to run on a date it can't place.
 *
 * Pure: no network, no clock unless one is passed in.
 */

export const MARKET_TZ = 'America/New_York';

export const HOLIDAYS = Object.freeze({
  '2026-01-01': "New Year's Day",
  '2026-01-19': 'Martin Luther King Jr. Day',
  '2026-02-16': "Washington's Birthday",
  '2026-04-03': 'Good Friday',
  '2026-05-25': 'Memorial Day',
  '2026-06-19': 'Juneteenth',
  '2026-07-03': 'Independence Day (observed)',
  '2026-09-07': 'Labor Day',
  '2026-11-26': 'Thanksgiving Day',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day",
  '2027-01-18': 'Martin Luther King Jr. Day',
  '2027-02-15': "Washington's Birthday",
  '2027-03-26': 'Good Friday',
  '2027-05-31': 'Memorial Day',
  '2027-06-18': 'Juneteenth (observed)',
  '2027-07-05': 'Independence Day (observed)',
  '2027-09-06': 'Labor Day',
  '2027-11-25': 'Thanksgiving Day',
  '2027-12-24': 'Christmas Day (observed)',
});

/** Days the market closes at 13:00 New York time. */
export const EARLY_CLOSES = Object.freeze({
  '2026-11-27': '13:00',
  '2026-12-24': '13:00',
  '2027-11-26': '13:00',
});

export const CALENDAR_FIRST_DAY = '2026-01-01';
export const CALENDAR_LAST_DAY = '2027-12-31';

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: MARKET_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

/** New York calendar parts for an instant. */
export function nyParts(date) {
  const parts = Object.fromEntries(fmt.formatToParts(new Date(date)).map((p) => [p.type, p.value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    weekday: parts.weekday,
  };
}

/** The New York trading-day key (YYYY-MM-DD) an instant falls on. */
export function tradingDayKey(date) {
  return nyParts(date).day;
}

export function calendarCovers(dayKey) {
  return dayKey >= CALENDAR_FIRST_DAY && dayKey <= CALENDAR_LAST_DAY;
}

export function isTradingDay(dayKey) {
  const d = new Date(`${dayKey}T12:00:00Z`);
  const wd = d.getUTCDay();
  return wd !== 0 && wd !== 6 && !HOLIDAYS[dayKey];
}

/** Close of the session in minutes after midnight New York time. */
export function closeMinutes(dayKey) {
  const early = EARLY_CLOSES[dayKey];
  if (!early) return 16 * 60;
  const [h, m] = early.split(':').map(Number);
  return h * 60 + m;
}

export const OPEN_MINUTES = 9 * 60 + 30;

/**
 * Market status at an instant:
 * { open, day, reason: 'open' | 'weekend' | 'holiday' | 'pre_market' | 'after_close' | 'unknown_calendar', holiday? }
 */
export function marketStatus(date = new Date()) {
  const { day, minutes } = nyParts(date);
  if (!calendarCovers(day)) return { open: false, day, reason: 'unknown_calendar' };
  if (HOLIDAYS[day]) return { open: false, day, reason: 'holiday', holiday: HOLIDAYS[day] };
  if (!isTradingDay(day)) return { open: false, day, reason: 'weekend' };
  if (minutes < OPEN_MINUTES) return { open: false, day, reason: 'pre_market' };
  if (minutes >= closeMinutes(day))
    return { open: false, day, reason: 'after_close', sinceClose: minutes - closeMinutes(day) };
  return { open: true, day, reason: 'open' };
}

/** The next trading day key strictly after `dayKey` (null past the table). */
export function nextTradingDay(dayKey) {
  const d = new Date(`${dayKey}T12:00:00Z`);
  for (let i = 0; i < 14; i += 1) {
    d.setUTCDate(d.getUTCDate() + 1);
    const key = d.toISOString().slice(0, 10);
    if (!calendarCovers(key)) return null;
    if (isTradingDay(key)) return key;
  }
  return null;
}

/** The latest trading day on or before `dayKey` (null before the table). */
export function lastTradingDay(dayKey) {
  const d = new Date(`${dayKey}T12:00:00Z`);
  for (let i = 0; i < 14; i += 1) {
    const key = d.toISOString().slice(0, 10);
    if (!calendarCovers(key)) return null;
    if (isTradingDay(key)) return key;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return null;
}

export const MARKET_STATUS_COPY = Object.freeze({
  open: 'Market open',
  weekend: 'Market closed for the weekend',
  holiday: 'Market closed for a holiday',
  pre_market: 'Market opens at 9:30 New York time',
  after_close: 'Market closed for the day',
  unknown_calendar: 'Market calendar not available for this date',
});

/** Market days from one instant to another (New York), counted up to `max`. */
export function tradingDaysBetween(startIso, endIso, max = 400) {
  const end = tradingDayKey(new Date(endIso));
  const d = new Date(`${tradingDayKey(new Date(startIso))}T12:00:00Z`);
  let n = 0;
  for (let i = 0; i < max; i += 1) {
    const key = d.toISOString().slice(0, 10);
    if (key > end) break;
    if (isTradingDay(key)) n += 1;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return n;
}
