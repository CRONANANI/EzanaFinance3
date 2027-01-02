/**
 * Wall-clock times in a host's time zone, and back. Pure, no library.
 *
 * A host types "15 March 2027, 9:30" and means it in the competition's zone.
 * Around a clock change two things can go wrong, and both are reported:
 *   skipped    the time does not exist that day (clocks went forward)
 *   ambiguous  the time happens twice (clocks went back); the first is used
 */
const fmtCache = new Map();
function fmt(timeZone) {
  if (!fmtCache.has(timeZone)) {
    fmtCache.set(
      timeZone,
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    );
  }
  return fmtCache.get(timeZone);
}

export function isTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    fmt(tz);
    return true;
  } catch {
    return false;
  }
}

/** An instant as YYYY-MM-DDTHH:mm in a zone (the value of a datetime-local field). */
export function toZonedInput(iso, timeZone) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(
    fmt(timeZone)
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** -> { iso, note: null | 'skipped' | 'ambiguous' }, or { iso: null } for an empty or broken value. */
export function fromZonedInput(local, timeZone) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(local || ''));
  if (!m) return { iso: null, note: null };
  const want = m[0];
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  /* Every offset in force within a day of the time, tried in turn. */
  const hits = [
    ...new Set(
      [-1, 0, 1].map((d) => {
        const at = asUtc + d * 86400000;
        const seen = toZonedInput(new Date(at).toISOString(), timeZone);
        return at - Date.parse(`${seen}:00Z`);
      }),
    ),
  ]
    .map((offset) => asUtc + offset)
    .sort((a, b) => a - b);
  const good = hits.filter((t) => toZonedInput(new Date(t).toISOString(), timeZone) === want);
  if (good.length)
    return {
      iso: new Date(good[0]).toISOString(),
      note: good.length > 1 ? 'ambiguous' : null,
    };
  return { iso: new Date(hits[hits.length - 1]).toISOString(), note: 'skipped' };
}

/** "Mar 15, 2027, 9:30 AM EDT" in a zone. */
export function zonedLabel(iso, timeZone, { time = true } = {}) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(time ? { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' } : {}),
  });
}

/** The zones offered first. Any valid zone is accepted. */
export const COMMON_ZONES = Object.freeze([
  'America/New_York',
  'America/Toronto',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Vancouver',
  'America/Halifax',
  'America/St_Johns',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Africa/Lagos',
  'Africa/Addis_Ababa',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
]);
