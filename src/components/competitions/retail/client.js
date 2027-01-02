'use client';

/** Fetch helpers and formatting for the hosted competitions pages. */

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: 'Could not connect. Check your connection and try again.' },
    };
  }
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function requestId() {
  const a = new window.Uint8Array(12);
  window.crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});
export const money = (n) => (n == null || Number.isNaN(Number(n)) ? '' : usd.format(Number(n)));
export const pct = (n, dp = 2) =>
  n == null || Number.isNaN(Number(n))
    ? ''
    : `${Number(n) > 0 ? '+' : ''}${Number(n).toFixed(dp)}%`;
export const qty = (n) =>
  n == null ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 6 });
export const tone = (n) => (Number(n) > 0 ? 'hc-pos' : Number(n) < 0 ? 'hc-neg' : '');

export function when(iso, withTime = true) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}

export const SIDE_LABEL = { buy: 'Buy', sell: 'Sell', short: 'Short', cover: 'Cover' };
/** Copy text. Falls back to a hidden field where the clipboard is not allowed. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand?.('copy') || false;
    el.remove();
    return ok;
  }
}

/** The phone's own share sheet, where there is one. */
export const canShare = () =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/**
 * Send what is queued for a competition, a few at a time, telling `onProgress` how far it is.
 * What is left when the page closes goes out with the next scheduled run.
 */
export async function sendAll(gameId, onProgress) {
  const sum = { sent: 0, failed: 0, suppressed: 0, remaining: 0 };
  for (let i = 0; i < 60; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const r = await api(`/api/retail-competitions/${gameId}/host/messages/send`, {
      method: 'POST',
    });
    if (!r.ok) return { ...sum, error: r.data.error || 'Sending stopped. The rest is sent later.' };
    for (const k of ['sent', 'failed', 'suppressed']) sum[k] += r.data[k] || 0;
    sum.remaining = r.data.remaining || 0;
    onProgress?.({ ...sum });
    if (!sum.remaining || !(r.data.sent || r.data.failed || r.data.suppressed)) break;
  }
  return sum;
}

/** "3 days", "5 hours", "20 minutes": how far off a moment is. */
export function timeLeft(iso, now = Date.now()) {
  const ms = Date.parse(iso) - now;
  if (!(ms > 0)) return null;
  const unit = (n, u) => `${n} ${u}${n === 1 ? '' : 's'}`;
  if (ms >= 2 * 86400000) return unit(Math.floor(ms / 86400000), 'day');
  if (ms >= 3600000) return unit(Math.floor(ms / 3600000), 'hour');
  return unit(Math.max(1, Math.floor(ms / 60000)), 'minute');
}

export const STATUS_LABEL = {
  open: 'Open',
  filled: 'Filled',
  rejected: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Expired',
  pending: 'Waiting for approval',
  approved: 'Approved',
  removed: 'Removed',
  withdrawn: 'Left',
  disqualified: 'Disqualified',
};

export function safeStore(key, value) {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
    return value;
  } catch {
    return null;
  }
}
