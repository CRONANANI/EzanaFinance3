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
    return { ok: false, status: 0, data: { error: 'Could not connect. Check your connection and try again.' } };
  }
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function requestId() {
  const a = new Uint8Array(12);
  (globalThis.crypto || window.crypto).getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
export const money = (n) => (n == null || Number.isNaN(Number(n)) ? '' : usd.format(Number(n)));
export const pct = (n, dp = 2) =>
  n == null || Number.isNaN(Number(n)) ? '' : `${Number(n) > 0 ? '+' : ''}${Number(n).toFixed(dp)}%`;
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

/** <input type="datetime-local"> value for an ISO time, in local time. */
export function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const SIDE_LABEL = { buy: 'Buy', sell: 'Sell', short: 'Short', cover: 'Cover' };
export const STATUS_LABEL = {
  open: 'Open',
  filled: 'Filled',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
  pending: 'Waiting for approval',
  approved: 'Approved',
  removed: 'Removed',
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
