/* Formatting for the Portfolio workspace. Missing values read N/A, never 0. */
export const NA = 'N/A';
const ok = (v) => typeof v === 'number' && Number.isFinite(v);

export function money(v, { compact = true } = {}) {
  if (!ok(v)) return NA;
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (compact && a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (compact && a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (compact && a >= 1e4) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return `${sign}$${a.toLocaleString('en-US', { maximumFractionDigits: a < 100 ? 2 : 0 })}`;
}

export function pct(v, d = 1, { sign = false } = {}) {
  if (!ok(v)) return NA;
  const s = (v * 100).toFixed(d);
  return `${sign && v > 0 ? '+' : ''}${s}%`;
}

export function pts(v, d = 1) {
  if (!ok(v)) return NA;
  return `${v > 0 ? '+' : ''}${(v * 100).toFixed(d)} pts`;
}

export const tone = (v) => (!ok(v) || v === 0 ? '' : v > 0 ? 'pfw-pos' : 'pfw-neg');

/** The summary metric's tone name for a signed figure. */
export const sign = (v) => (!ok(v) || v === 0 ? undefined : v > 0 ? 'pos' : 'neg');

export function day(d, style = 'short') {
  if (!d) return NA;
  const t = new Date(String(d).length === 10 ? `${d}T12:00:00Z` : d);
  if (Number.isNaN(t.getTime())) return NA;
  return t.toLocaleDateString(
    'en-US',
    style === 'short'
      ? { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
      : { month: 'short', year: '2-digit', timeZone: 'UTC' },
  );
}

/** A chart axis label: day and month inside about a year, month and year beyond. */
export function tick(d, spanDays) {
  const t = new Date(`${String(d).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return '';
  return t.toLocaleDateString(
    'en-US',
    spanDays <= 400
      ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
      : { month: 'short', year: '2-digit', timeZone: 'UTC' },
  );
}

export function stamp(iso) {
  if (!iso) return null;
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return t.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** A price older than three calendar days is flagged stale. */
export const isStale = (iso) => Boolean(iso) && Date.now() - Date.parse(iso) > 3 * 86400000;
