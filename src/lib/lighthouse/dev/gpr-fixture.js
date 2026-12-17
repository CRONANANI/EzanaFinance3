/**
 * Development-only fixtures for /datasets/geopolitical-risk (Dec 16 2026),
 * used when GPR_DEV_FIXTURES=1 and NODE_ENV is not production, so the page
 * can be rendered without the database or the French data library. The
 * global index is a smooth synthetic baseline with the six real peak
 * readings placed in their months; the sector CSV is invented. Never served
 * in production.
 */
import { summarizeCountry, summarizeGlobal } from '../gpr-model.js';

const PEAKS = {
  '1990-08': 250.5, '1991-01': 379.2, '1991-02': 339.4, '2001-09': 498.6, '2001-10': 512.5,
  '2001-11': 306.8, '2003-03': 358.7, '2005-07': 165.9, '2022-02': 216.2, '2022-03': 319.0,
  '2022-04': 191.1, '2023-10': 197.9, '2023-11': 156.7, '2025-06': 222.5, '2026-03': 330.2,
  '2026-04': 253.4, '2026-05': 205.2,
};

export function devGprBundle() {
  const months = [];
  for (let y = 1985; y <= 2026; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      const k = `${y}-${String(m).padStart(2, '0')}`;
      if (k > '2026-11') break;
      months.push(k);
    }
  }
  const gpr = months.map((k, i) => PEAKS[k] ?? Math.round((95 + 18 * Math.sin(i / 7) + (i % 5) * 3) * 10) / 10);
  const threats = gpr.map((v) => Math.round(v * 0.9 * 10) / 10);
  const acts = gpr.map((v) => Math.round(v * 0.7 * 10) / 10);
  const country = (iso3, name, k) => ({
    iso3, name, values: months.map((_, i) => Math.round((0.2 + k * (1 + Math.sin(i / 9))) * 1000) / 1000),
  });
  return {
    status: 'ok',
    error: null,
    months,
    syncedAt: '2026-12-10T00:00:00Z',
    duplicates: 0,
    global: summarizeGlobal(months, gpr, threats, acts),
    countries: [country('UKR', 'Ukraine', 0.9), country('ISR', 'Israel', 0.7), country('IRN', 'Iran', 0.6)]
      .map((c) => summarizeCountry(months, c)),
  };
}

const CODES = ['NoDur', 'Durbl', 'Manuf', 'Enrgy', 'Chems', 'BusEq', 'Telcm', 'Utils', 'Shops', 'Hlth', 'Money', 'Other'];

/** An invented daily file in the library's layout around each event date. */
export function devFrenchText() {
  const days = [];
  for (const start of ['1991-01-16', '2001-09-14', '2005-07-06', '2022-02-23', '2023-10-06', '2026-02-27']) {
    const d = new Date(`${start}T12:00:00Z`);
    for (let n = 0; n < 16; n += 1) {
      const wd = d.getUTCDay();
      if (wd !== 0 && wd !== 6) days.push(d.toISOString().slice(0, 10).replaceAll('-', ''));
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }
  const row = (k, j) => CODES.map((_, c) => (Math.sin(k * 3 + c * 1.7 + j) * 3).toFixed(2)).join(',');
  const body = days.map((d, k) => `${d},${row(k, Number(d.slice(-2)))}`).join('\n');
  return `Dev fixture\n\n  Average Value Weighted Returns -- Daily\n ,${CODES.join(',')}\n${body}\n`;
}
