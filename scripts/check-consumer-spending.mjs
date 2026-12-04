/**
 * Consumer Spending Trends (Dec 4 2026): Census MARTS file parsing, the macro-sync
 * adapter, the growth calculations and the page wiring.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-consumer-spending.mjs
 * scripts/fixtures/census-marts-sample.csv is the real MARTS-mf.csv (released Nov 17 2026),
 * every lookup section verbatim, data rows trimmed to Sep 2024 to Oct 2026 for categories
 * 44X72, 441, 448 and 454.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const CSV = readFileSync(new URL('./fixtures/census-marts-sample.csv', import.meta.url), 'utf8');
const M = await import('../src/lib/census-retail/marts.js');
const X = await import('../src/lib/census-retail/metrics.js');
const C = await import('../src/lib/macro-sync/sources/census.js');
const { runSync } = await import('../src/lib/macro-sync/engine.js');
const { ADAPTERS } = await import('../src/lib/macro-sync/index.js');

/* A zip of the given entries (deflated), the shape Census serves. */
function zip(entries) {
  const parts = [];
  for (const [name, text] of Object.entries(entries)) {
    const data = Buffer.from(text, 'utf8');
    const comp = deflateRawSync(data);
    const nameBuf = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0, 6);
    h.writeUInt16LE(8, 8);
    h.writeUInt32LE(comp.length, 18);
    h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(nameBuf.length, 26);
    h.writeUInt16LE(0, 28);
    parts.push(h, nameBuf, comp);
  }
  return Buffer.concat(parts);
}
const ZIP = zip({ 'MARTS-mf.csv': CSV, '/README': 'readme' });
const parsed = M.parseMarts(CSV);
const sa = (code) =>
  parsed.observations
    .filter((o) => o.code === code && o.adj === 'SA')
    .map(({ period, value }) => ({ period, value }));
const nsa = (code) =>
  parsed.observations
    .filter((o) => o.code === code && o.adj === 'NSA')
    .map(({ period, value }) => ({ period, value }));

/* ---------------- parsing ---------------- */

test('parses the real file: categories, unit, release date, latest month', () => {
  assert.equal(parsed.categories.length, 21);
  assert.deepEqual(parsed.categories[0], { code: '44X72', desc: 'Retail Trade and Food Services' });
  assert.equal(parsed.releasedRaw, 'Tuesday, 17-Nov-26 07:30:44 EST');
  assert.equal(parsed.releaseDate, '2026-11-17');
  assert.equal(M.latestPeriod(parsed.observations), '2026-10');
  assert.equal(parsed.stats.sales, 4 * 2 * 26); // 4 categories, SA + NSA, Sep 2024 to Oct 2026
  assert.match(parsed.notes[0], /most recent month are advance estimates/);
});

test('every priority category maps to an official MARTS code in the file', () => {
  const codes = new Set(parsed.categories.map((c) => c.code));
  for (const c of M.CATEGORIES) assert.ok(codes.has(c.code), c.code);
  assert.equal(M.CATEGORIES.length, 12);
});

test('seasonally adjusted and unadjusted values stay separate', () => {
  const oct = parsed.observations.filter((o) => o.code === '44X72' && o.period === '2026-10');
  assert.deepEqual(oct.map((o) => [o.adj, o.value]).sort(), [
    ['NSA', 761378],
    ['SA', 748220],
  ]);
  const rows = M.toMacroRows(parsed);
  assert.ok(
    rows.some(
      (r) => r.series_key === 'MARTS.SM:44X72:SA' && r.period === '2026-10' && r.value === 748220,
    ),
  );
  assert.ok(rows.some((r) => r.series_key === 'MARTS.SM:44X72:NSA' && r.value === 761378));
  const r = rows[0];
  assert.equal(r.unit, 'USD millions (nominal)');
  assert.equal(r.country_iso3, 'USA');
  assert.equal(r.frequency, 'M');
  assert.equal(r.dataset, 'MARTS');
  assert.deepEqual(M.parseSeriesKey('MARTS.SM:454:NSA'), { code: '454', adj: 'NSA' });
  assert.equal(M.parseSeriesKey('MARTS.SM:454'), null);
});

test('missing values, rounds-to-zero, invalid periods and duplicates are handled', () => {
  const extra = [
    '418,1,1,0,1,1,NA',
    '418,15,1,0,1,1,(S)',
    '418,20,1,0,1,0,Z',
    '999,1,1,0,1,1,123',
    '418,6,1,0,1,1,136994',
  ].join('\n');
  const p = M.parseMarts(`${CSV.trimEnd()}\n${extra}\n`);
  assert.equal(p.stats.notAvailable, 2);
  assert.equal(p.stats.roundsToZero, 1);
  assert.equal(p.stats.invalidPeriod, 1);
  assert.equal(p.stats.duplicates, 1);
  assert.equal(p.observations.length, parsed.observations.length);
  /* an NA after a real value never replaces it with zero or null */
  assert.equal(
    p.observations.find((o) => o.code === '44X72' && o.adj === 'SA' && o.period === '2026-10')
      .value,
    748220,
  );
  assert.equal(M.periodOf('Okt-2026'), null);
  assert.equal(M.periodOf('Oct-2026'), '2026-10');
});

test('a changed unit, a missing section or an HTML page is rejected', () => {
  assert.throws(
    () => M.parseMarts(CSV.replace('"Sales - Monthly",MLN$', '"Sales - Monthly",BLN$')),
    /unit is BLN\$/,
  );
  assert.throws(() => M.parseMarts(CSV.replace('TIME PERIODS', 'PERIODS')), /TIME PERIODS missing/);
  assert.throws(
    () => M.parseMarts(CSV.replace('per_idx,cat_idx,dt_idx,et_idx,geo_idx,is_adj,val', 'a,b,c')),
    /DATA missing or changed/,
  );
  assert.throws(
    () => M.parseMarts('<html><head><title>Missing Key</title></head></html>'),
    /HTML page/,
  );
  assert.throws(() => M.parseMarts(''), /empty/);
});

/* ---------------- zip ---------------- */

test('reads the zip, bounds sizes, rejects HTML and truncation', () => {
  const p = C.parseMartsZip(ZIP);
  assert.equal(p.stats.sales, parsed.stats.sales);
  assert.throws(
    () => M.readZip(Buffer.from('<!doctype html><html>Missing Key</html>')),
    /HTML page/,
  );
  assert.throws(() => M.readZip(Buffer.from('PK nope')), /not a zip/);
  assert.throws(() => M.readZip(ZIP.subarray(0, 200)), /truncated/);
  assert.throws(() => M.readZip(Buffer.alloc(M.MAX_ZIP_BYTES + 1)), /too large/);
  assert.throws(() => C.parseMartsZip(zip({ 'other.csv': 'x' })), /no MARTS-mf.csv/);
});

/* ---------------- calculations, reconciled with Census's own published % change ---------------- */

test("computed MoM matches Census's published monthly % change (MPCSM) to 0.1 point", () => {
  let checked = 0;
  for (const c of ['44X72', '441', '448', '454']) {
    for (const [adj, pts] of [
      ['SA', sa(c)],
      ['NSA', nsa(c)],
    ]) {
      for (const p of pts) {
        const pub = parsed.published[`${c}|${adj}|${p.period}`];
        const mine = X.mom(pts, p.period);
        if (mine == null || pub == null) continue;
        assert.ok(
          Math.abs(Number(mine.toFixed(1)) - pub) <= 0.1,
          `${c} ${adj} ${p.period}: ${mine} vs ${pub}`,
        );
        checked += 1;
      }
    }
  }
  assert.ok(checked > 180, `checked ${checked}`);
});

test('YoY, MoM and three-month momentum on the real total series', () => {
  const t = sa('44X72');
  assert.equal(X.yoy(t, '2026-10').toFixed(3), ((748220 / 700427 - 1) * 100).toFixed(3));
  assert.equal(X.mom(t, '2026-10').toFixed(3), ((748220 / 746637 - 1) * 100).toFixed(3));
  const recent = (748220 + 746637 + 740502) / 3;
  const prior = (729915 + 732898 + 731415) / 3;
  assert.equal(X.momentum3(t).toFixed(4), ((recent / prior - 1) * 100).toFixed(4));
});

test('a missing comparison month gives null, never a guess', () => {
  const gap = sa('44X72').filter((p) => p.period !== '2026-09' && p.period !== '2025-10');
  assert.equal(X.mom(gap, '2026-10'), null);
  assert.equal(X.yoy(gap, '2026-10'), null);
  assert.equal(X.momentum3(gap, '2026-10'), null);
  assert.deepEqual(X.missingMonths(gap), ['2025-10', '2026-09']);
  assert.equal(X.yoy(sa('44X72'), '2024-10'), null); // fixture starts Sep 2024
  assert.equal(X.mom([], undefined), null);
  assert.equal(
    X.mom([
      { period: '2026-09', value: 0 },
      { period: '2026-10', value: 5 },
    ]),
    null,
  );
});

test('summary rows and the strongest category use the same month; empty data stays empty', () => {
  const series = Object.fromEntries(M.CATEGORIES.map((c) => [c.code, sa(c.code)]));
  const rows = X.summarize(series, M.CATEGORIES);
  const total = rows.find((r) => r.code === '44X72');
  assert.equal(total.period, '2026-10');
  assert.equal(total.latest, 748220);
  const furniture = rows.find((r) => r.code === '442');
  assert.equal(furniture.latest, null); // not in the trimmed fixture: null, not 0
  assert.equal(furniture.yoy, null);
  const best = X.strongestYoy(rows, '44X72', '2026-10');
  assert.equal(best.code, '454'); // nonstore 128232 vs 114735 (+11.8%)
  const empty = X.summarize({}, M.CATEGORIES);
  assert.ok(empty.every((r) => r.latest === null && r.observations === 0));
  assert.equal(X.strongestYoy(empty, '44X72', '2026-10'), null);
});

/* ---------------- download ---------------- */

const resp = (body, { status = 200, headers = {}, url } = {}) => {
  const r = new Response(body, { status, headers });
  if (url) Object.defineProperty(r, 'url', { value: url });
  return r;
};
const noSleep = async () => {};

test('download: the keyless file succeeds; a redirect to the missing-key page fails', async () => {
  const buf = await C.downloadMarts({
    fetchImpl: async () => resp(ZIP, { headers: { 'content-type': 'application/octet-stream' } }),
    sleep: noSleep,
  });
  assert.equal(buf.length, ZIP.length);
  await assert.rejects(
    C.downloadMarts({
      fetchImpl: async () =>
        resp('<html><title>Missing Key</title></html>', {
          headers: { 'content-type': 'text/html' },
          url: 'https://api.census.gov/data/missing_key.html',
        }),
      sleep: noSleep,
    }),
    /redirected to a page instead of data/,
  );
  await assert.rejects(
    C.downloadMarts({
      fetchImpl: async () =>
        resp('<html>docs</html>', { headers: { 'content-type': 'text/html' } }),
      sleep: noSleep,
    }),
    /HTML page/,
  );
});

test('download: 401 fails; 429 and 5xx retry once; timeout is retryable', async () => {
  await assert.rejects(
    C.downloadMarts({ fetchImpl: async () => resp('no', { status: 401 }), sleep: noSleep }),
    /HTTP 401/,
  );
  let n = 0;
  const ok = await C.downloadMarts({
    fetchImpl: async () =>
      ++n === 1 ? resp('', { status: 429, headers: { 'retry-after': '1' } }) : resp(ZIP),
    sleep: noSleep,
  });
  assert.equal(ok.length, ZIP.length);
  await assert.rejects(
    C.downloadMarts({ fetchImpl: async () => resp('', { status: 503 }), sleep: noSleep }),
    (e) => e.retryable === true && /503/.test(e.message),
  );
  await assert.rejects(
    C.downloadMarts({
      fetchImpl: async () => {
        const e = new Error('timeout');
        e.name = 'TimeoutError';
        throw e;
      },
      sleep: noSleep,
    }),
    (e) => e.retryable === true && /timed out/.test(e.message),
  );
  await assert.rejects(
    C.downloadMarts({
      fetchImpl: async () => resp('x', { headers: { 'content-length': String(9 * 1024 * 1024) } }),
      sleep: noSleep,
    }),
    /too large/,
  );
});

test('adapter refuses a file far smaller than a full release', async () => {
  await assert.rejects(
    C.censusMarts.fetchBatch({}, null, { fetchImpl: async () => resp(ZIP), sleep: noSleep }),
    /only 208 sales observations; not written/,
  );
});

/* ---------------- engine: upserts, revisions, failures keep the last good data ---------------- */

function fakeDb() {
  const state = new Map();
  const values = new Map();
  const snaps = new Map();
  return {
    state,
    values,
    snaps,
    from(table) {
      const q = {
        select: () => q,
        eq: (_c, v) => ((q.key = v), q),
        maybeSingle: async () => ({ data: state.get(q.key) || null, error: null }),
        upsert: async (rows) => {
          for (const r of [].concat(rows)) {
            if (table === 'macro_ingest_state')
              state.set(r.source, { ...state.get(r.source), ...r });
            else if (table === 'dataset_snapshots') snaps.set(r.key, r);
            else values.set(`${r.source}|${r.series_key}|${r.period}`, r);
          }
          return { error: null };
        },
      };
      return q;
    },
  };
}
const realFetch = globalThis.fetch;
const trimmedAdapter = {
  ...C.censusMarts,
  fetchBatch: (b, f) => C.censusMarts.fetchBatch(b, f, { minObservations: 1, sleep: noSleep }),
};

test('registered with the rotator, daily refresh', () => {
  assert.ok(ADAPTERS['census-marts']);
  assert.equal(ADAPTERS['census-marts'].refreshAfterDays, 1);
  assert.ok(!ADAPTERS['census-marts'].dedicatedCron);
});

test('a good run writes every observation once and the metadata; a revision overwrites in place', async () => {
  const db = fakeDb();
  globalThis.fetch = async () => resp(ZIP);
  const r = await runSync(db, trimmedAdapter, { force: true, sleep: noSleep });
  assert.equal(r.rowsWritten ?? r.written ?? db.values.size, db.values.size);
  assert.equal(db.values.size, 208);
  assert.equal(db.values.get('census-marts|MARTS.SM:44X72:SA|2026-10').value, 748220);
  const meta = db.snaps.get('census:marts:meta').payload;
  assert.equal(meta.advancePeriod, '2026-10');
  assert.equal(meta.releaseDate, '2026-11-17');
  /* next month's file revises October: same key, new value, no duplicate */
  const revised = CSV.replace('418,1,1,0,1,1,748220', '418,1,1,0,1,1,749001');
  globalThis.fetch = async () => resp(zip({ 'MARTS-mf.csv': revised }));
  await runSync(db, trimmedAdapter, { force: true, sleep: noSleep });
  assert.equal(db.values.size, 208);
  assert.equal(db.values.get('census-marts|MARTS.SM:44X72:SA|2026-10').value, 749001);
  globalThis.fetch = realFetch;
});

test('a failed run (outage, HTML, bad file) writes nothing and keeps the stored data', async () => {
  const db = fakeDb();
  globalThis.fetch = async () => resp(ZIP);
  await runSync(db, trimmedAdapter, { force: true, sleep: noSleep });
  const before = JSON.stringify([...db.values]);
  for (const bad of [
    async () => resp('', { status: 503 }),
    async () => resp('<html>Missing Key</html>', { headers: { 'content-type': 'text/html' } }),
    async () =>
      resp(zip({ 'MARTS-mf.csv': CSV.replace('"Sales - Monthly",MLN$', '"Sales - Monthly",PCT') })),
  ]) {
    globalThis.fetch = bad;
    const r = await runSync(db, trimmedAdapter, { force: true, sleep: noSleep });
    assert.ok(r.errors?.length || r.error || db.state.get('census-marts').last_error);
    assert.equal(JSON.stringify([...db.values]), before);
  }
  globalThis.fetch = realFetch;
});

/* ---------------- page wiring ---------------- */

test('page: ?dataset=spending opens the spending view; attention stays the default', () => {
  const page = readFileSync(
    new URL('../src/app/datasets/alternative/page.js', import.meta.url),
    'utf8',
  );
  assert.match(page, /dataset === 'spending'/);
  assert.match(page, /getConsumerSpending/);
  assert.match(page, /getWikiAttention/);
  const client = readFileSync(
    new URL('../src/app/datasets/alternative/ConsumerSpendingClient.jsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    !/census\.gov\/(econ_getzippedfile|data)/.test(client),
    'no browser-side Census requests',
  );
  assert.ok(
    !/node:zlib|census-retail\/marts/.test(client),
    'client bundle stays free of the Node parser',
  );
});
