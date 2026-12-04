/**
 * Government Agency Rulings & Decisions (Dec 4 2026): Federal Register
 * normalization, classification and the bounded, cached fetch.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-federal-register.mjs
 * The fixture is real API output (scripts/fixtures/federal-register-sample.json).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/federal-register-sample.json', import.meta.url), 'utf8'),
);
const N = await import('../src/lib/federal-register/normalize.js');
const byNo = (no) => fixture.results.find((d) => d.document_number === no);

test('normalizes a real rule with every confirmed field', () => {
  const d = N.normalizeDocument(byNo('2026-24595'));
  assert.equal(d.id, '2026-24595');
  assert.equal(d.documentType, 'RULE');
  assert.equal(d.publicationDate, '2026-12-04');
  assert.equal(d.effectiveDate, '2027-01-04');
  assert.deepEqual(d.agencyNames, ['Federal Reserve System']);
  assert.deepEqual(d.docketIds, ['Docket No. R-1891']);
  assert.deepEqual(d.sectors, ['finance']);
  assert.equal(d.relevanceReason[0].basis, 'agency');
  assert.match(
    d.officialUrl,
    /^https:\/\/www\.federalregister\.gov\/documents\/2026\/12\/04\/2026-24595\//,
  );
  assert.equal(d.source, 'Federal Register');
});

test('missing effective dates stay missing; proposed rules never get one', () => {
  assert.equal(N.normalizeDocument(byNo('2026-24693')).effectiveDate, null); // EPA rule, none given
  const sec = N.normalizeDocument(byNo('2026-23951')); // API sends effective_on for this proposal
  assert.equal(sec.documentType, 'PRORULE');
  assert.equal(sec.effectiveDate, null);
  assert.equal(sec.commentsCloseOn, '2027-01-25');
  assert.equal(sec.significant, true);
});

test('multiple agencies are kept; the tracked sub-agency is primary', () => {
  const d = N.normalizeDocument(byNo('2026-23999'));
  assert.deepEqual(d.agencyNames, ['Commerce Department', 'Industry and Security Bureau']);
  assert.equal(d.primaryAgency, 'Industry and Security Bureau');
  assert.ok(d.sectors.includes('technology'));
  const fda = N.normalizeDocument(byNo('2026-24603'));
  assert.equal(fda.primaryAgency, 'Food and Drug Administration');
  assert.deepEqual(fda.sectors, ['healthcare']);
  assert.equal(fda.documentType, 'NOTICE');
});

test('keyword tags add a sector with the phrase as the reason', () => {
  const d = N.normalizeDocument(byNo('2026-24633')); // FinCEN: finance by agency
  assert.ok(d.sectors.includes('finance'));
  const faa = N.normalizeDocument(byNo('2026-24641'));
  assert.deepEqual(faa.sectors, ['industrials']);
  const synthetic = N.classify({
    title: 'Export controls on advanced semiconductors',
    agencies: [
      { slug: 'environmental-protection-agency', name: 'Environmental Protection Agency' },
    ],
  });
  assert.deepEqual(synthetic.sectors, ['technology', 'energy']);
  const kw = synthetic.reasons.find((r) => r.sector === 'technology');
  assert.equal(kw.basis, 'keyword');
  assert.match(kw.detail, /semiconductors" in the title/);
});

test('no sector comes from an untracked agency without a keyword', () => {
  const c = N.classify({
    title: 'Routine notice',
    agencies: [{ slug: 'interior-department', name: 'Interior' }],
  });
  assert.deepEqual(c.sectors, []);
});

test('invalid inputs are rejected, not defaulted', () => {
  const base = byNo('2026-24595');
  assert.equal(N.normalizeDocument({ ...base, publication_date: '2026-13-40' }), null);
  assert.equal(N.normalizeDocument({ ...base, publication_date: null }), null);
  assert.equal(N.normalizeDocument({ ...base, type: 'Presidential Document' }), null);
  assert.equal(N.normalizeDocument({ ...base, document_number: '' }), null);
  assert.equal(N.normalizeDocument({ ...base, effective_on: 'soon' }).effectiveDate, null);
  assert.equal(N.cleanDate('2026-02-30'), null);
});

test('urls are validated; a bad url falls back to the official short link', () => {
  assert.equal(
    N.officialUrl('javascript:alert(1)', '2026-24595'),
    'https://www.federalregister.gov/d/2026-24595',
  );
  assert.equal(
    N.officialUrl('https://evil.example/documents/x', '2026-24595'),
    'https://www.federalregister.gov/d/2026-24595',
  );
  assert.equal(N.officialUrl(null, '../../x'), null);
});

test('dataset: administrative notices excluded and counted, duplicates removed', () => {
  const raw = [...fixture.results, byNo('2026-24595')];
  const ds = N.buildDataset(raw, {
    since: '2026-10-05',
    until: '2026-12-04',
    groups: [{ complete: true }],
  });
  assert.equal(ds.excluded.administrative, 1); // CMS information collection notice
  assert.equal(ds.excluded.duplicates, 1);
  assert.equal(ds.documents.length, 9);
  assert.equal(new Set(ds.documents.map((d) => d.id)).size, ds.documents.length);
  assert.ok(!ds.documents.some((d) => d.id === '2026-24026'));
  assert.equal(ds.lastPublished, '2026-12-04');
  assert.equal(ds.firstPublished, '2026-11-23');
  assert.equal(ds.complete, true);
  const row = N.toListRow(ds.documents[0]);
  assert.equal('abstract' in row, false);
  assert.equal(typeof row.hasAbstract, 'boolean');
});

test('query groups cover every tracked agency once', () => {
  const all = N.QUERY_GROUPS.flatMap((g) => g.agencies);
  assert.equal(all.length, Object.keys(N.AGENCIES).length);
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(N.QUERY_GROUPS.find((g) => g.id === 'rules-only').types, ['RULE', 'PRORULE']);
});

/* ---- fetch: mocked upstream ---- */
const S = await import('../src/lib/federal-register/source.js');
const realFetch = globalThis.fetch;
function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    return handler(new URL(url), calls.length);
  };
  return calls;
}
const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

test('query string uses verified parameters and no key', () => {
  const u = new URL(S.buildQuery(N.QUERY_GROUPS[1], '2026-10-05', 2));
  assert.equal(u.origin + u.pathname, 'https://www.federalregister.gov/api/v1/documents.json');
  assert.equal(u.searchParams.get('conditions[publication_date][gte]'), '2026-10-05');
  assert.deepEqual(u.searchParams.getAll('conditions[type][]'), ['RULE', 'PRORULE']);
  assert.equal(u.searchParams.get('page'), '2');
  assert.equal(u.searchParams.get('per_page'), '1000');
  assert.ok(!/key|token/i.test(u.search));
});

test('two groups, one request each when complete; results merged and deduplicated', async () => {
  const calls = mockFetch((u) => {
    const rulesOnly = !u.searchParams.getAll('conditions[type][]').includes('NOTICE');
    const results = rulesOnly
      ? fixture.results.filter((d) => d.type !== 'Notice')
      : fixture.results;
    return json({ count: results.length, total_pages: 1, results });
  });
  const ds = await S.getFederalRegister();
  assert.equal(calls.length, 2);
  assert.equal(new Set(ds.documents.map((d) => d.id)).size, ds.documents.length);
  assert.ok(ds.excluded.duplicates > 0);
  assert.equal(ds.complete, true);
  assert.ok(ds.fetchedAt);
});

test('pagination is bounded and a capped window is reported incomplete', async () => {
  const calls = mockFetch(() =>
    json({ count: 5000, total_pages: 5, results: fixture.results.slice(0, 2) }),
  );
  const ds = await S.getFederalRegister();
  assert.equal(calls.length, 6); // 3 pages max per group
  assert.equal(ds.complete, false);
  assert.ok(ds.groups.every((g) => g.pages === 3 && !g.complete));
});

test('429 is retried once; a persistent 5xx fails loudly', async () => {
  let n = 0;
  mockFetch(() =>
    ++n === 1 ? json({}, 429, { 'retry-after': '0' }) : json({ count: 0, results: [] }),
  );
  const ds = await S.getFederalRegister();
  assert.equal(ds.documents.length, 0);
  mockFetch(() => json({ error: 'down' }, 503));
  await assert.rejects(S.getFederalRegister(), /HTTP 503/);
});

test('invalid JSON and unexpected schemas are errors, not empty pages', async () => {
  mockFetch(() => new Response('<html>maintenance</html>', { status: 200 }));
  await assert.rejects(S.getFederalRegister(), /invalid JSON/);
  mockFetch(() => json({ items: [] }));
  await assert.rejects(S.getFederalRegister(), /schema/);
  mockFetch(() => json({ count: 0 }));
  const ds = await S.getFederalRegister();
  assert.equal(ds.documents.length, 0);
  globalThis.fetch = realFetch;
});

test('page reads the cached source, never preview samples', () => {
  const page = readFileSync(
    new URL('../src/app/datasets/agency-rulings/page.js', import.meta.url),
    'utf8',
  );
  assert.match(page, /getFederalRegister/);
  assert.ok(!/DatasetPreviewPage|PREVIEW_SAMPLES/.test(page));
  const client = readFileSync(
    new URL('../src/app/datasets/agency-rulings/AgencyRulingsClient.jsx', import.meta.url),
    'utf8',
  );
  assert.ok(!/federalregister\.gov\/api/.test(client), 'no browser-side provider requests');
});
