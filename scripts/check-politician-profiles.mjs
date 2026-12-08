/**
 * Public politician profiles (/politicians/[slug], Dec 2026).
 *   npm run test:politician-profiles
 *
 * Pure checks on the profile model against REAL source records (the Nancy
 * Pelosi rows exported from production into scripts/fixtures), plus source
 * guards for the rules that matter for a public, indexable financial page:
 * anonymous access, canonical and robots behaviour, sitemap and page using
 * one indexability set, no service credentials or private tables in the
 * public route, and protected routes left protected.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildSlugMap,
  cleanAssetName,
  daysBetween,
  docIdFromUrl,
  filterDisclosures,
  houseLineKey,
  officeLine,
  ownerCode,
  passesIndexGate,
  rangeLabel,
  slugifyName,
  sortDisclosures,
  summarize,
  toDisclosures,
} from '../src/lib/politicians/public-profile.js';

const read = (p) => fs.readFileSync(p, 'utf8');
const FIX = JSON.parse(read('scripts/fixtures/politicians/pelosi-p000197.json'));
const ROWS = FIX.rows;
const D = toDisclosures(ROWS);
const S = summarize(D);

test('slugs: canonical, unique for duplicate names, never by name alone', () => {
  assert.equal(slugifyName('Nancy Pelosi'), 'nancy-pelosi');
  assert.equal(slugifyName('Nydia M. Velázquez'), 'nydia-m-velazquez');
  assert.equal(slugifyName("Beto O'Rourke"), 'beto-o-rourke');
  const map = buildSlugMap([
    { bioguide_id: 'P000197', full_name: 'Nancy Pelosi', state: 'CA' },
    { bioguide_id: 'R000575', full_name: 'Mike Rogers', state: 'AL' },
    { bioguide_id: 'R000572', full_name: 'Mike Rogers', state: 'MI' },
    { bioguide_id: 'X000001', full_name: 'Jane Doe', state: 'TX' },
    { bioguide_id: 'X000002', full_name: 'Jane Doe', state: 'TX' },
  ]);
  assert.equal(map.bySlug.get('nancy-pelosi'), 'P000197');
  assert.equal(map.byBioguide.get('R000575'), 'mike-rogers-al');
  assert.equal(map.byBioguide.get('R000572'), 'mike-rogers-mi');
  assert.equal(map.byBioguide.get('X000001'), 'jane-doe-tx-x000001');
  assert.ok(!map.bySlug.has('mike-rogers'), 'an ambiguous name slug resolves to nobody');
  assert.equal(new Set(map.byBioguide.values()).size, map.byBioguide.size);
  /* Unknown members get no profile. */
  assert.equal(map.bySlug.get('john-smith'), undefined);
});

test('real records: duplicates from re-filed reports merge, same-report lines do not', () => {
  assert.equal(ROWS.length, 198);
  assert.ok(D.length < ROWS.length, 'some re-reported transactions merged');
  /* Jan 21 2022 AAPL purchase was reported in two filings (20020515 and 20020561). */
  const aapl = D.filter((r) => r.ticker === 'AAPL' && r.transactionDate === '2022-01-21');
  assert.equal(aapl.length, 1);
  assert.equal(aapl[0].owner, 'SP', 'owner recovered from the parsed name');
  assert.equal(aapl[0].assetName, 'Apple Inc.');
  assert.equal(aapl[0].reReportedIn.length, 1);
  assert.match(aapl[0].sourceUrl, /20020515\.pdf$/, 'earliest filing kept');
  /* Two identical lines inside one report stay two rows. */
  const same = [
    {
      id: 'a',
      transaction_date: '2026-01-02',
      ticker: 'X',
      type: 'purchase',
      amount_min: 1001,
      amount_max: 15000,
      owner: 'SP',
      source: 'house_clerk',
      source_url: 'u/1.pdf',
      filing_date: '2026-01-20',
    },
    {
      id: 'b',
      transaction_date: '2026-01-02',
      ticker: 'X',
      type: 'purchase',
      amount_min: 1001,
      amount_max: 15000,
      owner: 'SP',
      source: 'house_clerk',
      source_url: 'u/1.pdf',
      filing_date: '2026-01-20',
    },
  ];
  assert.equal(toDisclosures(same).length, 2);
});

test('real records: filing date is kept apart from the transaction date', () => {
  const r = D.find((x) => x.ticker === 'NVDA' && x.transactionDate === '2026-01-16');
  assert.equal(r.filedDate, '2026-01-23', 'House Clerk filing date, not the notification date');
  assert.equal(r.notificationDate, '2026-01-16');
  assert.equal(r.lagDays, 7);
  assert.equal(daysBetween('2026-10-07', '2026-11-09'), 33);
  assert.equal(S.lastFiled, '2026-11-09');
  assert.equal(S.lastTransaction, '2026-10-07');
  assert.notEqual(S.lastFiled, S.lastTransaction);
  assert.ok(S.medianLagDays > 0 && S.medianLagDays <= 45, `median lag ${S.medianLagDays}`);
});

test('ordering: newest filing first, stable on ties; sorts and filters', () => {
  for (let i = 1; i < D.length; i += 1) {
    assert.ok((D[i - 1].filedDate || '') >= (D[i].filedDate || ''), `row ${i} out of order`);
  }
  const byAmount = sortDisclosures(D, 'amount', 'desc');
  assert.ok(byAmount[0].amountMax >= byAmount[byAmount.length - 1].amountMax);
  assert.ok(filterDisclosures(D, { side: 'buy' }).every((r) => r.side === 'buy'));
  assert.ok(filterDisclosures(D, { owner: 'none' }).every((r) => !r.owner));
  assert.ok(filterDisclosures(D, { ticker: 'NVDA' }).every((r) => r.ticker === 'NVDA'));
  assert.ok(filterDisclosures(D, { options: true }).every((r) => r.isOption));
});

test('owners: spouse and joint from the filing; no owner is never assumed', () => {
  assert.equal(ownerCode('SP'), 'SP');
  assert.equal(ownerCode('Spouse'), 'SP');
  assert.equal(ownerCode('JT'), 'JT');
  assert.equal(ownerCode(null), null);
  assert.ok(S.owners.Spouse > S.count / 2);
  const none = D.filter((r) => !r.owner);
  assert.ok(none.every((r) => r.ownerLabel === 'Not stated'));
  assert.ok(!D.some((r) => r.ownerLabel === 'Member' && !r.owner));
});

test('values: ranges as ranges, odd amounts flagged, never a single figure', () => {
  assert.equal(rangeLabel(1001, 15000), '$1,001 to $15,000');
  assert.equal(rangeLabel(1000001, 5000000), '$1,000,001 to $5,000,000');
  assert.equal(rangeLabel(50000001, null), 'Over $50,000,001');
  assert.equal(rangeLabel(15, 15), '$15 (check filing)');
  assert.equal(rangeLabel(null, null), 'Not disclosed');
  for (const r of D) {
    if (r.amountMax >= 1001 && r.amountMin !== r.amountMax) assert.match(r.range, / to /);
  }
  assert.ok(S.ranges.every((b) => b.count > 0));
});

test('options and asset types come from the filing code only', () => {
  const opt = D.find((r) => r.ticker === 'NVDA' && r.transactionDate === '2025-12-30');
  assert.equal(opt.assetCode, 'OP');
  assert.equal(opt.assetType, 'Options');
  assert.ok(opt.isOption);
  const stock = D.find((r) => r.ticker === 'NVDA' && r.transactionDate === '2026-01-16');
  assert.equal(stock.assetType, 'Stock');
  assert.ok(!stock.isOption);
  assert.ok(
    D.filter((r) => !r.assetCode).every((r) => r.assetType === 'Not classified' && !r.isOption),
  );
  assert.equal(
    houseLineKey({
      docId: '20033725',
      date: '2025-12-30',
      amountLow: '100001',
      ticker: 'nvda',
      type: 'purchase',
    }),
    '20033725|2025-12-30|100001|NVDA|P',
  );
  assert.equal(
    docIdFromUrl('https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/2026/20033725.pdf'),
    '20033725',
  );
});

test('asset names: parser noise and owner prefixes removed', () => {
  assert.deepEqual(cleanAssetName('2000090456 SP Apple Inc.'), { name: 'Apple Inc.', owner: 'SP' });
  assert.deepEqual(cleanAssetName('sP apple Inc.'), { name: 'Apple Inc.', owner: 'SP' });
  assert.equal(
    cleanAssetName(
      'Tempus AI, Inc. - Class A Common ID Owner Asset Transaction Date Notification Amount Cap. Type Date Gains > ? Stock',
    ).name,
    'Tempus AI, Inc. - Class A Common Stock',
  );
  assert.ok(D.every((r) => !/ID Owner Asset/.test(r.assetName || '')));
  assert.ok(D.every((r) => !/^\d{6,}/.test(r.assetName || '')));
});

test('every disclosure on the Pelosi page links to its original filing', () => {
  assert.ok(
    D.every((r) =>
      /^https:\/\/disclosures-clerk\.house\.gov\/public_disc\/ptr-pdfs\/\d{4}\/\d+\.pdf$/.test(
        r.sourceUrl,
      ),
    ),
  );
  assert.ok(S.filings >= 2 && S.securities >= 3);
});

test('summary figures reconcile with the rows', () => {
  assert.equal(S.count, D.length);
  assert.equal(S.buys + S.sells + S.exchanges, S.count);
  assert.equal(
    Object.values(S.owners).reduce((a, b) => a + b, 0),
    S.count,
  );
  assert.equal(
    S.years.reduce((a, y) => a + y.buys + y.sells + y.other, 0),
    S.count,
  );
  assert.equal(
    S.ranges.reduce((a, r) => a + r.count, 0),
    S.count,
  );
  assert.equal(S.topTickers[0].ticker, 'AAPL');
  assert.equal(officeLine(FIX.member), 'U.S. Representative, California 11th District');
});

test('index gate: thin records stay out', () => {
  assert.ok(passesIndexGate({ trades: 198, topTickers: ['AAPL', 'NVDA', 'V'] }));
  assert.ok(!passesIndexGate({ trades: 11, topTickers: ['A', 'B', 'C'] }));
  assert.ok(!passesIndexGate({ trades: 400, topTickers: ['A', 'B'] }));
  assert.ok(!passesIndexGate({}));
});

test('route: public, server-rendered, canonical, robots and 404 behaviour', () => {
  const page = read('src/app/politicians/[slug]/page.js');
  assert.ok(!/['"]use client['"]/.test(page), 'server component');
  assert.match(page, /notFound\(\)/);
  assert.match(page, /permanentRedirect\(/);
  assert.match(page, /alternates:\s*\{\s*canonical\s*\}/);
  assert.match(page, /robots:\s*d\.indexable && !filtered/);
  assert.match(page, /'@type': 'BreadcrumbList'/);
  assert.match(page, /'@type': 'Person'/);
  assert.ok(!/FAQPage/.test(page), 'no FAQPage markup');
  assert.match(page, /Stock Trades & Congressional Disclosures/);
  assert.ok(
    !/Updated (January|February|March|April|May|June|July|August|September|October|November|December)/.test(
      page,
    ),
  );
  assert.ok(!/—/.test(page + read('src/app/politicians/page.js')), 'no em dash');
  assert.ok(!/getServiceClient|SERVICE_ROLE|service_role/.test(page));
  /* Not under a protected prefix, not disallowed by robots. */
  const prot = read('src/lib/auth/protected-routes.js');
  assert.ok(!/'\/politicians'/.test(prot));
  assert.match(prot, /'\/inside-the-capitol'/, 'the signed-in research page stays protected');
  const robots = read('src/app/robots.js');
  assert.ok(!/politicians/.test(robots));
  assert.match(robots, /'\/api\/'/);
});

test('sitemap and pages read one indexability set; cache is revalidated by the ingest', () => {
  const sitemap = read('src/app/sitemap.js');
  assert.match(sitemap, /getIndexableMembers\(\)/);
  assert.match(sitemap, /lastModified: new Date\(changed\[/);
  assert.ok(!/politicians[^\n]*lastModified: now/.test(sitemap));
  const page = read('src/app/politicians/[slug]/page.js');
  assert.match(page, /getIndexableMembers\(\)/);
  const store = read('src/lib/politicians/public-profile-store.js');
  assert.match(store, /passesIndexGate/);
  assert.match(store, /tags: \[PROFILE_TAG\]/);
  assert.match(store, /MAX_TRADES = 6000/, 'bounded read');
  /* Only public tables. */
  for (const t of store.match(/\.from\('([a-z_]+)'\)/g) || []) {
    assert.ok(
      /congress_members|congress_trades|house_disclosure_filings|senate_disclosure_filings|house_trades|congress_committee_members|ingest_runs|gov_contract_recipient_rollup|lobbying_client_tickers|lobbying_filings/.test(
        t,
      ),
      `unexpected table ${t}`,
    );
  }
  const cron = read('src/app/api/cron/ingest-congress-trades/route.js');
  assert.match(cron, /revalidateTag\('politician-profiles'\)/);
});

test('tracker keeps working and links to the profiles', () => {
  const panel = read('src/components/datasets/politician-tracker/MemberPanel.jsx');
  assert.match(panel, /\/politicians\/\$\{String\(member\.bioguideId\)\.toLowerCase\(\)\}/);
  const tracker = read('src/app/datasets/politician-tracker/page.js');
  assert.match(tracker, /<PoliticianTracker \{\.\.\.initial\}/);
  assert.match(tracker, /ProfileLinks/);
});
