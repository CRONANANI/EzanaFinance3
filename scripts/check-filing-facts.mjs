/**
 * Guidance, segments and debt read from company filings, and where they are stored (Phase VI-B,
 * Dec 28 2026). The texts are written for this test in the shape filings use. SQL 16 runs exactly as written
 * on a throwaway local Postgres. No network, no model.
 *   npm run test:filing-facts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
import { factsOf } from '../src/lib/filings/ixbrl-facts.js';
import { guidanceHistory, inForce, periodOf, readGuidance } from '../src/lib/filings/guidance.js';
import { filingsToRead } from '../src/lib/filings/read.js';
import { toGuidanceRow } from '../src/lib/filings/store.js';
import { debtProfile } from '../src/lib/sonar/scenario/debt.js';
import { segmentTable } from '../src/lib/sonar/scenario/segments.js';

const doc = readFileSync(
  new URL('../docs/security/sql/16_COMPANY_OUTLOOK.md', import.meta.url),
  'utf8',
);
const block = (head) =>
  doc
    .split(`\n## ${head}\n`)[1]
    .split('\n## ')[0]
    .match(/```sql\n([\s\S]*?)```/)[1];
const one = (text) => readGuidance(text)[0];

test('guidance: ranges, points, plus or minus, growth, GAAP beside adjusted', () => {
  const rows = readGuidance(`Outlook for the fourth quarter of fiscal 2026 is as follows:
Revenue is expected to be $65.0 billion, plus or minus 2%.
GAAP and non-GAAP gross margins are expected to be 74.8% and 75.0%, respectively, plus or minus 50 basis points.`);
  const [rev, gaap, adj] = rows;
  assert.deepEqual([rev.metric, rev.period, rev.point], ['revenue', 'Q4 FY2026', 65e9]);
  assert.ok(Math.abs(rev.low - 63.7e9) < 1 && Math.abs(rev.high - 66.3e9) < 1);
  assert.deepEqual([gaap.basis, adj.basis], ['gaap', 'non_gaap']);
  assert.ok(Math.abs(gaap.low - 0.743) < 1e-9 && Math.abs(adj.high - 0.755) < 1e-9);
  const r = one(
    'We expect fourth quarter 2025 total revenue to be in the range of $56-59 billion.',
  );
  assert.deepEqual([r.low, r.high, r.period], [56e9, 59e9, 'Q4 FY2025']);
  const g = one('For fiscal year 2026, the Company expects net sales growth of 4.8% to 5.1%.');
  assert.deepEqual([g.growth, g.unit, g.period], [true, 'share', 'FY2026']);
  const d = one('For fiscal 2026 we expect revenue to decline 3% to 5%.');
  assert.ok(Math.abs(d.low + 0.05) < 1e-9 && Math.abs(d.high + 0.03) < 1e-9);
  assert.equal(periodOf('the second quarter of fiscal year 2027'), 'Q2 FY2027');
  assert.equal(
    one('We expect 2025 capital expenditures to be in the range of $70-72 billion.').period,
    'FY2025',
  );
});

test('guidance: talk is not a number, a result is not an outlook, analysts are not the company', () => {
  for (const s of [
    'We are confident in our long-term growth and expect continued momentum.',
    'Revenue grew 12% to $4.1 billion in the third quarter of fiscal 2026.',
    'Analysts expect revenue of $4.2 billion for fiscal 2026.',
    'Consensus revenue estimates for fiscal 2026 are $4.2 billion.',
    'The addressable market is projected to reach $400 billion by 2030.',
  ])
    assert.deepEqual(readGuidance(s), [], s);
  const u = one('We expect revenue of $3.1 billion to $3.3 billion.');
  assert.deepEqual([u.resolved, u.why, u.period], [false, 'no_period', null]);
  assert.match(u.quote, /3\.1 billion/, 'kept with its sentence');
  assert.equal(
    guidanceHistory([{ ...u, accession: 'a', publishedAt: '2026-01-01' }])[0].status,
    'unresolved',
  );
});

test('guidance: status comes from the company’s own earlier figure, and a period is not another', () => {
  const at = (publishedAt, accession, text) =>
    readGuidance(text).map((r) => ({ ...r, publishedAt, accession }));
  const h = guidanceHistory([
    ...at(
      '2026-02-01',
      'a',
      'For fiscal 2026 we expect revenue of $10.0 billion to $11.0 billion.',
    ),
    ...at(
      '2026-05-01',
      'b',
      'For fiscal 2026 we expect revenue of $10.5 billion to $11.5 billion.',
    ),
    ...at(
      '2026-08-01',
      'c',
      'For fiscal 2026 we expect revenue of $10.5 billion to $11.5 billion.',
    ),
    ...at('2026-08-01', 'c', 'For fiscal 2027 we expect revenue of $9.0 billion to $9.5 billion.'),
    ...at(
      '2026-10-01',
      'd',
      'For fiscal 2026 we expect revenue of $10.8 billion to $11.2 billion.',
    ),
  ]);
  const y26 = h
    .filter((r) => r.period === 'FY2026')
    .map((r) => [r.accession, r.status, r.supersededBy]);
  assert.deepEqual(y26, [
    ['d', 'narrowed', null],
    ['c', 'reaffirmed', 'd'],
    ['b', 'raised', 'c'],
    ['a', 'initial', 'b'],
  ]);
  assert.equal(
    h.find((r) => r.period === 'FY2027').status,
    'initial',
    'a lower figure for another year',
  );
  assert.deepEqual(
    inForce(h)
      .map((r) => r.period)
      .sort(),
    ['FY2026', 'FY2027'],
  );
  const w = guidanceHistory([
    ...at(
      '2026-02-01',
      'a',
      'For fiscal 2026 we expect revenue of $10.0 billion to $11.0 billion.',
    ),
    ...at('2026-04-01', 'b', 'The company has withdrawn its full-year 2026 guidance.'),
  ]);
  assert.deepEqual([w[0].status, w[1].supersededBy, inForce(w).length], ['withdrawn', 'b', 0]);
});

/* ── tagged figures ────────────────────────────────────────────────────── */

const ctx = (id, dates, dims = {}) =>
  `<xbrli:context id="${id}"><xbrli:entity><xbrli:identifier scheme="x">1</xbrli:identifier>${
    Object.keys(dims).length
      ? `<xbrli:segment>${Object.entries(dims)
          .map(([a, m]) => `<xbrldi:explicitMember dimension="${a}">${m}</xbrldi:explicitMember>`)
          .join('')}</xbrli:segment>`
      : ''
  }</xbrli:entity><xbrli:period>${dates.length > 1 ? `<xbrli:startDate>${dates[0]}</xbrli:startDate><xbrli:endDate>${dates[1]}</xbrli:endDate>` : `<xbrli:instant>${dates[0]}</xbrli:instant>`}</xbrli:period></xbrli:context>`;
const nf = (name, ref, v, scale = 6, unit = 'usd') =>
  `<ix:nonFraction unitRef="${unit}" contextRef="${ref}" decimals="-6" name="${name}" format="ixt:num-dot-decimal" scale="${scale}" id="f">${v}</ix:nonFraction>`;
const SEG = 'us-gaap:StatementBusinessSegmentsAxis';
const Y26 = ['2025-10-01', '2026-09-30'];
const Y25 = ['2024-10-01', '2025-09-30'];
const R = 'us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax';
const O = 'us-gaap:OperatingIncomeLoss';
const seg = (m, extra = {}) => ({ [SEG]: m, ...extra });
const op = { 'srt:ConsolidationItemsAxis': 'us-gaap:OperatingSegmentsMember' };
const HTML = `<html>${[
  ctx('y', Y26),
  ctx('p', Y25),
  ctx('i', ['2026-09-30']),
  ctx('a1', Y26, seg('co:CloudPlatformSegmentMember', op)),
  ctx('a0', Y25, seg('co:CloudPlatformSegmentMember', op)),
  ctx('b1', Y26, seg('co:DevicesMember', op)),
  ctx('b0', Y25, seg('co:DevicesMember', op)),
  ctx('e1', Y26, { 'srt:ConsolidationItemsAxis': 'us-gaap:IntersegmentEliminationMember' }),
  ctx('n9', ['2026-01-01', '2026-09-30'], seg('co:DevicesMember', op)),
  ctx('fine', Y26, {
    ...seg('co:DevicesMember', op),
    'srt:StatementGeographicalAxis': 'country:US',
  }),
].join('')}
<xbrli:unit id="usd"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit><xbrli:unit id="pure"><xbrli:measure>xbrli:pure</xbrli:measure></xbrli:unit>
<ix:nonNumeric contextRef="y" name="dei:DocumentFiscalYearFocus">2026</ix:nonNumeric><ix:nonNumeric contextRef="y" name="dei:DocumentFiscalPeriodFocus">FY</ix:nonNumeric>
${nf(R, 'y', '1,000')}${nf(R, 'p', '800')}${nf(R, 'a1', '600')}${nf(R, 'a0', '400')}${nf(R, 'b1', '420')}${nf(R, 'b0', '400')}${nf(R, 'e1', '20')}
${nf(O, 'y', '200')}${nf(O, 'a1', '240')}${nf(O, 'b1', '40')}${nf(R, 'n9', '300')}${nf(R, 'fine', '90')}
${nf('us-gaap:LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths', 'i', '100')}${nf('us-gaap:LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo', 'i', '50')}
${nf('us-gaap:LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFour', 'i', '200')}${nf('us-gaap:LongTermDebt', 'i', '900')}
${nf('us-gaap:DebtWeightedAverageInterestRate', 'i', '3.5', -2, 'pure')}${nf('us-gaap:InterestExpense', 'y', '30')}
${nf('us-gaap:CommercialPaper', 'i', '10')}${nf('us-gaap:CommercialPaper', 'i', '25')}</html>`;

test('tagged figures: segments with their own year before, the rest as its own line, no nine-month totals', () => {
  const { facts, calendar, notes } = factsOf(HTML);
  assert.deepEqual(calendar, { fiscalYear: 2026, period: 'FY', end: '2026-09-30' });
  assert.ok(!facts.some((f) => f.start === '2026-01-01'), 'nine months overlap the quarters');
  assert.ok(!facts.some((f) => f.value === 90e6), 'a segment in one country is not the segment');
  assert.ok(
    !facts.some((f) => f.metric === 'commercial_paper') && notes.length,
    'two values for one figure: neither',
  );
  const t = segmentTable(facts);
  assert.deepEqual(
    t.rows.map((x) => [x.label, x.revenue, x.income]),
    [
      ['Cloud Platform', 600e6, 240e6],
      ['Devices', 420e6, 40e6],
    ],
  );
  assert.ok(Math.abs(t.rows[0].growth - 0.5) < 1e-9);
  assert.deepEqual([t.rest.revenue, t.rest.income], [-20e6, -80e6]);
  assert.equal(t.total.revenue, 1000e6);
});

test('tagged debt: an untagged year is missing, not zero, and rates are not money', () => {
  const p = debtProfile(factsOf(HTML).facts);
  assert.deepEqual(p.due, [100e6, 50e6, null, 200e6, null]);
  assert.deepEqual(
    [p.complete, p.averageRate, p.interest, p.total.value],
    [false, 0.035, 30e6, 900e6],
  );
});

test('which filings are read: results releases and the newest reports, not every event', () => {
  const f = (form, filingDate, items, accessionNumber) => ({
    form,
    filingDate,
    items,
    accessionNumber,
  });
  const list = [
    f('8-K', '2026-11-01', '2.02,9.01', 'r1'),
    f('8-K', '2026-10-10', '5.02', 'x'),
    f('10-Q', '2026-11-02', '', 'q1'),
    f('10-Q', '2026-08-02', '', 'q0'),
    f('10-K', '2026-02-02', '', 'k1'),
  ];
  const recent = Object.fromEntries(
    ['form', 'filingDate', 'items', 'accessionNumber'].map((k) => [k, list.map((x) => x[k])]),
  );
  recent.reportDate = recent.filingDate;
  recent.primaryDocument = list.map(() => 'a.htm');
  assert.deepEqual(
    filingsToRead({ filings: { recent } }, { now: new Date('2026-12-28') }).map((x) => x.accession),
    ['r1', 'k1', 'q1'],
  );
});

test('SQL 16: server only, one figure once, and an uncertain figure cannot pass for a used one', async (t) => {
  const pg = await startPg();
  if (!pg) return t.skip('no local Postgres');
  try {
    assert.equal(pg.sql(block('Before')), '0');
    pg.sql(block('Run'));
    pg.sql(block('Run'));
    assert.equal(pg.sql(block('Check')), '3|3|f|t');
    const row = toGuidanceRow(
      {
        ...one('For fiscal 2026 we expect revenue of $10.0 billion to $11.0 billion.'),
        accession: 'a',
        publishedAt: '2026-02-01',
        url: 'https://www.sec.gov/x',
        extractor: 'v1',
      },
      { ticker: 'TEST', cik: 1 },
    );
    const lit = (v) =>
      v == null ? 'null' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v);
    const put = (r) =>
      pg.sql(
        `insert into public.company_guidance (${Object.keys(r).join(', ')}) values (${Object.values(r).map(lit).join(', ')});`,
      );
    put(row);
    assert.throws(() => put(row), /duplicate key/);
    assert.throws(() => put({ ...row, metric: 'capex', period: null }), /check constraint/);
    assert.throws(() => put({ ...row, metric: 'capex', resolved: false }), /check constraint/);
    put({
      ...row,
      metric: 'capex',
      resolved: false,
      period: null,
      unresolved_reason: 'no_period',
    });
    assert.equal(pg.sql('select count(*) from public.company_guidance'), '2');
  } finally {
    pg.stop?.();
  }
});
