/**
 * Consumer Spending formatters (Dec 5 2026). One place, so the KPIs, tables, matrix,
 * panel and findings print figures the same way. Missing values read N/A, never a
 * dash or a zero. Growth is shown to one decimal, the precision Census publishes its
 * own percent changes at.
 */
export const NA = 'N/A';

export function money(millions) {
  if (!Number.isFinite(millions)) return NA;
  if (Math.abs(millions) >= 1000) return `$${(millions / 1000).toFixed(1)}B`;
  return `$${millions.toFixed(0)}M`;
}

export const moneyExact = (millions) =>
  Number.isFinite(millions) ? `$${Math.round(millions).toLocaleString('en-US')} million` : NA;

export function pct(v, digits = 1) {
  if (!Number.isFinite(v)) return NA;
  const r = Number(v.toFixed(digits));
  if (r === 0) return `${(0).toFixed(digits)}%`;
  return `${r > 0 ? '+' : ''}${r.toFixed(digits)}%`;
}

export function pts(v) {
  if (!Number.isFinite(v)) return NA;
  const r = Number(v.toFixed(1));
  if (r === 0) return '0.0 pts';
  return `${r > 0 ? '+' : ''}${r.toFixed(1)} pts`;
}

export const tone = (v) => (!Number.isFinite(v) ? 'na' : v > 0 ? 'pos' : v < 0 ? 'neg' : 'flat');

export function month(period, style = 'short') {
  if (!period) return NA;
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: style === 'long' ? 'long' : 'short',
    ...(style === 'm' ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

export function day(d) {
  const t = Date.parse(d && d.length === 10 ? `${d}T00:00:00Z` : d || '');
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;
}

export function stamp(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t)
    ? new Date(t).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
        timeZoneName: 'short',
      })
    : null;
}

/** Data status from the sync record and the last good read (no "real-time" claims). */
export function dataStatus(meta, ingest, now = Date.now()) {
  const read = Date.parse(meta?.fetchedAt || '');
  if (!Number.isFinite(read)) return { state: 'unknown', label: 'Not loaded yet' };
  if (ingest?.lastError)
    return { state: 'failed', label: 'Last refresh failed; showing the last good read' };
  if (now - read > 72 * 3600 * 1000)
    return { state: 'stale', label: 'Stale: not refreshed in over 3 days' };
  return { state: 'current', label: 'Current' };
}
