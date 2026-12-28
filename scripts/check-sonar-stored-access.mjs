/**
 * One plan rule for every stored copy of an answer the server hands out: history, saved research,
 * council reports and what council workflows quote. Fixture answers only.
 *   npm run test:sonar-stored-access
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOURCE_DATASET } from '../src/lib/sonar/engine/planner.js';
import {
  datasetsFor,
  limitSnapshot,
  limitStoredRun,
  limitSummary,
} from '../src/lib/sonar/presentation/stored-access.js';
import { limitForReader } from '../src/lib/sonar/saved-server.js';
import { summarizeSnapshot } from '../src/lib/org-sonar/reports.js';
import { getSonarEntitlements } from '../src/lib/sonar/entitlements.js';

const gates = { sourceDataset: SOURCE_DATASET };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const FREE = getSonarEntitlements({ planTier: 0, version: 'regular' }).datasets;
const PAID = getSonarEntitlements({ planTier: 2, version: 'regular' }).datasets;

const EVIDENCE = [
  { id: 'e1', marker: 'S1', source: 'company_financials', title: 'Results', text: 'Revenue rose.' },
  {
    id: 'e2',
    marker: 'S2',
    source: 'institutional_13f',
    title: 'Holders',
    text: 'Big Fund holds it.',
  },
  {
    id: 'e3',
    marker: 'S3',
    source: 'analysis_step',
    title: 'Ownership beside price',
    text: 'Big Fund share fell.',
    restsOn: ['holder_positioning'],
  },
];
const FINDINGS = [
  { id: 'f1', explanation: 'Revenue rose.', markers: ['S1'] },
  { id: 'f2', explanation: 'Big Fund leads.', markers: ['S2'] },
  { id: 'f3', explanation: 'Big Fund sold.', evidenceIds: ['e3'] },
];
const snapshot = (more = {}) => ({
  v: 1,
  question: 'Who owns Acme?',
  headline: 'Acme is healthy',
  summary: 'Revenue rose and Big Fund leads.',
  takeaways: ['Big Fund leads'],
  sources: [{ name: 'Big Fund 13F' }],
  brief: 'Big Fund leads.',
  plan: { spec: { depth: 'standard' } },
  evidence: { selected: EVIDENCE },
  analysis: {
    metrics: [
      { id: 'rev', evidenceIds: ['e1'], value: 1 },
      { id: 'top_holder', label: 'Big Fund', evidenceIds: ['e2'], value: 2 },
    ],
    visualizations: [{ id: 'holders_leaders', rows: [{ label: 'Big Fund' }], evidenceIds: ['e2'] }],
  },
  relationships: {
    relationships: [{ id: 'r', target: { label: 'Big Fund' }, evidenceIds: ['e2'] }],
  },
  composition: { results: [{ table: ['Big Fund'] }] },
  memory: { recalled: 1 },
  panels: {
    financials: { ticker: 'ACME' },
    positioning: { top: [{ filer: 'Big Fund' }] },
    mystery: { filer: 'Big Fund' },
    reasoning: {
      relationships: [
        { id: 'a', says: 'Sales grew.', sources: ['company_financials'] },
        { id: 'b', says: 'Big Fund sold.', sources: ['holder_positioning', 'price_performance'] },
      ],
      hypotheses: [{ id: 'h', hypothesis: 'Big Fund', sources: ['holder_positioning'] }],
      timeline: [{ label: 'Big Fund', sources: ['holder_positioning'] }],
      gaps: [{ detail: 'Big Fund' }],
    },
  },
  report: {
    executiveConclusion: { text: 'Revenue rose.', markers: ['S1'] },
    keyFindings: FINDINGS,
    limitations: ['Big Fund filed late [S2].', 'One quarter.'],
    team: { specialists: [{ conclusion: 'Big Fund', evidenceIds: ['e2'] }] },
  },
  run: {
    evidence: EVIDENCE,
    keyFindings: FINDINGS,
    executiveConclusion: { text: 'Revenue rose.', markers: ['S1'] },
    summary: 'Big Fund leads.',
  },
  ...more,
});

test('a saved copy shows nothing that rests on a dataset the plan leaves out', () => {
  const { snapshot: s, withheld } = limitSnapshot(snapshot(), FREE, gates);
  assert.deepEqual(withheld, ['13f']);
  assert.ok(!JSON.stringify(s).includes('Big Fund'), JSON.stringify(s));
  assert.deepEqual(
    s.report.keyFindings.map((f) => f.id),
    ['f1'],
  );
  assert.deepEqual(
    s.run.evidence.map((e) => e.id),
    ['e1'],
  );
  assert.deepEqual(
    s.analysis.metrics.map((m) => m.id),
    ['rev'],
  );
  assert.deepEqual(
    s.panels.reasoning.relationships.map((r) => r.id),
    ['a'],
  );
  assert.deepEqual(s.report.limitations, ['One quarter.']);
  assert.equal(s.report.executiveConclusion.text, 'Revenue rose.', 'what is theirs stays');
  assert.equal(s.panels.financials.ticker, 'ACME');
});

test('with the plan it is the whole answer, and the stored copy is never changed', () => {
  const full = snapshot();
  const before = JSON.stringify(full);
  assert.deepEqual(limitSnapshot(full, null, gates), { snapshot: full, withheld: [] });
  const paid = limitSnapshot(full, PAID, gates);
  assert.equal(paid.withheld.length, 0);
  assert.equal(paid.snapshot.report.keyFindings.length, 3);
  assert.equal(paid.snapshot.summary, full.summary);
  limitSnapshot(full, FREE, gates);
  assert.equal(JSON.stringify(full), before);
});

test('history follows the same rule, through calculated records and free text', () => {
  const s = snapshot();
  const report = {
    ...s.report,
    headline: 'Acme is healthy',
    summary: s.summary,
    takeaways: s.takeaways,
    evidence: EVIDENCE,
    metrics: s.analysis.metrics,
  };
  const { report: r } = limitStoredRun(report, FREE, gates);
  assert.ok(!JSON.stringify(r).includes('Big Fund'), JSON.stringify(r));
  assert.equal(r.summary, null, 'a summary cites nothing, so it cannot be checked');
  assert.equal(r.headline, 'Acme is healthy');
  /* A composed result that does not say what it rests on is judged by its words. */
  const old = {
    evidence: [
      {
        id: 'c',
        marker: 'S1',
        source: 'research_composer',
        title: '13F holders of Acme',
        text: '',
      },
    ],
    keyFindings: [{ id: 'f', markers: ['S1'] }],
  };
  assert.deepEqual(limitStoredRun(old, FREE, gates).report.keyFindings, []);
  assert.equal(limitStoredRun(old, PAID, gates).report.keyFindings.length, 1);
});

test('an old quick answer is judged by the names of what it read', () => {
  const ping = {
    kind: 'ping',
    summary: 'x',
    headline: 'h',
    takeaways: ['t'],
    sources: [{ name: 'Lobbying disclosures' }],
  };
  assert.equal(limitSnapshot(ping, FREE, gates).snapshot.summary, null);
  const open = { ...ping, sources: [{ name: 'SEC EDGAR' }] };
  assert.equal(limitSnapshot(open, FREE, gates).snapshot.summary, 'x');
});

test('a list does not give away a conclusion the reader may not open', () => {
  const lead = snapshot();
  lead.report.executiveConclusion = { text: 'Big Fund leads.', markers: ['S2'] };
  const sum = summarizeSnapshot(lead);
  assert.deepEqual(sum.restsOn, ['institutional_13f']);
  assert.equal(limitSummary(sum, FREE, gates).conclusion, '');
  assert.equal(limitSummary(sum, PAID, gates).conclusion, 'Big Fund leads.');
  assert.equal(limitSummary({ conclusion: '13F filers bought.' }, FREE, gates).conclusion, '');
  assert.equal(
    limitSummary({ conclusion: 'Revenue rose.' }, FREE, gates).conclusion,
    'Revenue rose.',
  );
});

test('the reader’s plan decides, and one that cannot be read counts as free', async () => {
  const row = { depth: 'standard', snapshot: snapshot() };
  const at = (plan) => limitForReader(null, 'u1', row, { planOf: async () => plan });
  assert.deepEqual((await at({ datasets: FREE, deepRunsPerDay: 0 })).withheld, [
    '13F institutional holdings',
  ]);
  assert.deepEqual((await at({ datasets: PAID, deepRunsPerDay: 15 })).withheld, []);
  assert.equal(
    datasetsFor({ datasets: FREE, deepRunsPerDay: 2 }, 'deep'),
    null,
    'as a live deep run',
  );
  assert.equal(datasetsFor({ datasets: FREE, deepRunsPerDay: 0 }, 'deep'), FREE);
  assert.equal(
    (await limitForReader(null, 'u1', null, { planOf: async () => ({ datasets: FREE }) })).snapshot,
    null,
  );
});

test('every route that returns a stored answer applies the rule on the server', () => {
  const uses = {
    'src/app/api/sonar/history/route.js':
      /limitStoredRun\(own\.report, datasetsFor\(plan, own\.depth\)/,
    'src/app/api/sonar/saved/[id]/route.js': /limitForReader\(request, user\.id, data\)/,
    'src/app/api/org/sonar-reports/[id]/route.js':
      /limitForReader\(request, user\.id, snap\.data, \{\s*orgId/,
    'src/app/api/org/sonar-reports/route.js': /limitForReader\(request, user\.id, null, \{ orgId/,
    'src/app/api/org/sonar/actions/route.js':
      /limitForReader\(request, member\.user_id, ver, \{\s*orgId/,
    'src/app/api/org/sonar/intelligence/route.js':
      /limitForReader\(request, first\.user_id, row, \{ orgId/,
  };
  for (const [f, re] of Object.entries(uses)) assert.match(read(f), re, f);
  /* A raw snapshot leaves none of them. */
  for (const f of [
    'src/app/api/sonar/saved/[id]/route.js',
    'src/app/api/org/sonar-reports/[id]/route.js',
  ])
    assert.doesNotMatch(read(f), /snapshot: (?:data|snap\.data)\??\.snapshot/, f);
  const share = read('src/app/api/sonar/saved/[id]/publication/route.js');
  /* A link is checked against what anyone may read, before it exists. */
  const gate = share.indexOf('notForPublic(run)');
  assert.ok(gate > 0 && gate < share.indexOf('.update({'));
  const council = read('src/lib/org-sonar/intelligence-server.js');
  assert.match(council, /data && limit \? .* : null/, 'no rule, no report');
});
