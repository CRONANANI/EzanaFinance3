/**
 * The demonstration council is ONE council on every page.
 *
 * Builds every org page's sample bundle (src/lib/org-demo/manifest.js) and
 * checks the cross-page facts a presenter relies on: the same people with
 * the same names and ids everywhere, one fund value, one book, one set of
 * teams, pitches that exist in the pipeline, no real councils or real people,
 * grade privacy, sealed blind ballots, the shared label on every page, and
 * server-side gating on every sample route.
 *
 *   npm run test:org-demo
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildDemoManifest, DEMO_PAGES } from '../src/lib/org-demo/manifest.js';
import { DEMO_COUNCIL, DEMO_COUNCIL_LABEL, isDemoId } from '../src/lib/org-demo/council.js';
import { DEMO_ALUMNI, DEMO_FORMER, DEMO_MEMBERS, personByN } from '../src/lib/org-demo/people.js';
import { SAMPLE_PITCHES } from '../src/lib/org-sample-pitches.js';
import { buildGradesSample } from '../src/lib/org-grades-sample.js';
import { buildPitchPipelineSample } from '../src/lib/org-pitch-pipeline-sample.js';

const NOW = Date.UTC(2026, 11, 6, 15);
const VIEWER_NAME = 'Presenter';
const read = (p) => readFileSync(p, 'utf8');
const exec = buildDemoManifest({ displayName: VIEWER_NAME, now: NOW });

/* Walk every object in a bundle. */
function* objects(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 12) return;
  if (Array.isArray(value)) {
    for (const v of value) yield* objects(v, depth + 1);
    return;
  }
  yield value;
  for (const v of Object.values(value)) yield* objects(v, depth + 1);
}

const ID_KEYS = ['id', 'member_id', 'user_id', 'student_id', 'author_member_id', 'author_id'];
const NAME_KEYS = ['display_name', 'student_name', 'author_name', 'member_name', 'full_name'];
const PERSON_ID = /^sample-(member|user)-(\d{3})$/;

test('canonical cast: 24 people plus the viewer, unique numbers and names', () => {
  const all = [...DEMO_MEMBERS, ...DEMO_FORMER, ...DEMO_ALUMNI];
  assert.equal(new Set(all.map((p) => p.n)).size, all.length, 'member numbers are unique');
  assert.equal(new Set(all.map((p) => p.name)).size, all.length, 'names are unique');
  assert.equal(DEMO_MEMBERS.length, 24);
  assert.equal(exec.counts.activeMembers, DEMO_MEMBERS.length + 1);
  assert.ok(exec.counts.activeMembers >= 24 && exec.counts.activeMembers <= 30);
  for (const p of DEMO_MEMBERS) {
    if (p.role !== 'executive') assert.ok(p.team >= 1 && p.team <= 4, `${p.name} sits on a sleeve`);
    if (p.mentor) assert.ok(personByN(p.mentor), `${p.name}'s mentor exists`);
  }
  /* One portfolio manager heads each sleeve. */
  for (const t of [1, 2, 3, 4])
    assert.equal(DEMO_MEMBERS.filter((p) => p.team === t && p.role === 'portfolio_manager').length, 1);
});

test('every page names each member the same way, by the same id', () => {
  let checked = 0;
  for (const [page, bundle] of Object.entries(exec.bundles)) {
    for (const o of objects(bundle)) {
      const idKey = ID_KEYS.find((k) => PERSON_ID.test(String(o[k] ?? '')));
      const nameKey = NAME_KEYS.find((k) => typeof o[k] === 'string');
      if (!idKey || !nameKey) continue;
      const n = Number(PERSON_ID.exec(o[idKey])[2]);
      const p = personByN(n);
      assert.ok(p, `${page}: ${o[idKey]} is a member of the demonstration council`);
      assert.equal(o[nameKey], p.name, `${page}: ${o[idKey]} is ${p.name}`);
      checked += 1;
    }
  }
  assert.ok(checked > 500, `checked ${checked} person references`);
});

test('one fund, one book, one set of teams across pages', () => {
  const b = exec.bundles;
  const value = b['Trading Desk'].summary.performance.total_value;
  assert.equal(b['Command Center'].summary.performance.total_value, value);
  assert.equal(b['Org Chart'].summary.performance.total_value, value);
  const tickers = (list) => list.map((p) => p.ticker || p.ticker_symbol).sort();
  const book = tickers(b['Trading Desk'].book.positions);
  assert.ok(book.length >= 12 && book.length <= 20);
  assert.deepEqual(tickers(b.Compliance.positions), book);
  assert.deepEqual(tickers(b['Quant Lab'].positions), book);
  assert.deepEqual(tickers(b['Company Research'].positions), book);
  const teams = b['Trading Desk'].roster.teams.map((t) => t.id).sort();
  assert.deepEqual(b['Org Chart'].chart.teams.map((t) => t.id).sort(), teams);
  assert.deepEqual(b['Pitch Pipeline'].raw.teams.map((t) => t.id).sort(), teams);
  assert.equal(b['Fund Analytics'].fundName, DEMO_COUNCIL.fundName);
  /* HON is the imported, unpriced, uncovered holding on every page. */
  assert.ok(book.includes('HON'));
});

test('pitches: pipeline, analytics and recognition share one list', () => {
  const pipe = exec.bundles['Pitch Pipeline'].raw.pitches;
  const known = new Set(SAMPLE_PITCHES.map(([t]) => t));
  assert.ok(pipe.length >= 20 && pipe.length <= 35, `${pipe.length} pitches`);
  for (const p of pipe) assert.ok(known.has(p.ticker), `${p.ticker} is a council pitch`);
  for (const p of exec.bundles.Recognition.pitches) assert.ok(known.has(p.ticker), p.ticker);
});

test('target density per page (prompt ranges)', () => {
  const c = exec.counts;
  assert.ok(c.researchDocuments >= 35, `research documents ${c.researchDocuments}`);
  assert.ok(c.assignments >= 25, `assignments ${c.assignments}`);
  assert.ok(c.meetings >= 10, `meetings ${c.meetings}`);
  assert.ok(c.gradedRoster >= 18, `graded roster ${c.gradedRoster}`);
  assert.ok(c.sectorsCovered >= 9 && c.sectorsCovered < 11, 'one sector stays a coverage gap');
  assert.ok(c.rankingRows >= 10);
});

const REAL_COUNCILS = [
  'McMaster',
  "Queen's",
  'McGill',
  'University of Toronto',
  'Waterloo',
  'Western University',
  'British Columbia',
  'Calgary',
  'DeGroote',
  'DFIC',
];
const REAL_PEOPLE = ['Asheber', 'Isabel Lim', 'Lazar', 'Vukoje', 'Chahfe', 'Joseph Machak', 'raymondleigh'];

test('no real council, real person or real account appears in any bundle', () => {
  const text = JSON.stringify(exec.bundles);
  for (const s of [...REAL_COUNCILS, ...REAL_PEOPLE]) assert.ok(!text.includes(s), s);
  assert.ok(!/7e510000-0000-4000-8000-/.test(text), 'no real university org id');
  /* The rankings table is demo-only: our council is the demonstration council. */
  const rows = exec.bundles['Council Rankings'].rows;
  assert.ok(rows.some((r) => r.name === DEMO_COUNCIL.name));
  for (const r of rows) assert.ok(isDemoId(r.orgId) || /^sample/.test(String(r.orgId)), r.orgId);
});

test('sample ids can never be real ids', () => {
  for (const o of objects(exec.bundles['Trading Desk'].roster.members)) {
    if (o.id === exec.viewer.memberId) continue;
    assert.ok(isDemoId(o.id) && isDemoId(o.user_id), o.id);
  }
  assert.equal(isDemoId('e9a6277b-7cc2-4395-b85b-6de8ddbada83'), false);
  assert.equal(isDemoId('a0000000-0000-0000-0000-000000000001'), false);
});

test('grade privacy: a member receives only their own grades', () => {
  for (const role of ['analyst', 'portfolio_manager']) {
    const g = buildGradesSample({ userId: 'me', role, displayName: 'Member', now: NOW });
    assert.equal(g.roster.length, 0);
    assert.equal(g.cohorts.length, 0);
    const text = JSON.stringify(g);
    for (const p of DEMO_MEMBERS.filter((x) => x.role !== 'executive'))
      assert.ok(!text.includes(p.name), `${role} payload names ${p.name}`);
    assert.ok(!/sample-user-\d{3}/.test(text), 'no other student ids');
  }
});

test('blind ballots stay sealed while open, in the payload itself', () => {
  for (const role of ['executive', 'portfolio_manager', 'analyst']) {
    const raw = buildPitchPipelineSample({
      userId: 'u',
      memberId: 'sample-member-me',
      role,
      displayName: VIEWER_NAME,
      now: NOW,
    }).raw;
    const open = new Set(
      raw.meetings.filter((m) => m.ballot_type === 'blind' && m.status !== 'closed').map((m) => m.id),
    );
    assert.ok(open.size > 0, 'the demo has an open blind meeting');
    let sealedBallots = 0;
    for (const p of raw.pitches.filter((x) => open.has(x.ic_meeting_id))) {
      for (const b of raw.ballots[p.id] || []) {
        if (b.voter_member_id === raw.viewer.id) continue;
        assert.equal(b.voter_member_id, null, `${p.ticker}: voter hidden`);
        assert.equal(b.vote, null, `${p.ticker}: choice hidden`);
        assert.equal(b.rationale, null, `${p.ticker}: rationale hidden`);
        sealedBallots += 1;
      }
      assert.ok(!(p.vote_yes_count > 0 || p.vote_no_count > 0), `${p.ticker}: no running tally`);
    }
    assert.ok(sealedBallots > 0, 'some ballots were cast and sealed');
  }
});

test('every org page shows the shared Demo Council label', () => {
  const pages = [
    'command-center/canvas/CommandCanvas.jsx',
    '../org-trading/desk/TradingDesk.jsx',
    'fund-analytics/FundAnalytics.jsx',
    'org-chart/OrgChart.jsx',
    'pitches/PitchPipelinePage.jsx',
    'research-library/ResearchLibraryPage.jsx',
    'assignments/AssignmentsPage.jsx',
    'meetings/MeetingsPage.jsx',
    'grades/GradesPage.jsx',
    'permissions/TeamPermissionsPage.jsx',
    'compliance/CompliancePage.jsx',
    'cohorts/CohortsPage.jsx',
    'recognition/RecognitionPage.jsx',
    'competitions/landing/CompetitionsPage.jsx',
    'council-rankings/RankingsPage.jsx',
    'reports/ReportsPage.jsx',
    'sonar/SonarResearchPage.jsx',
  ];
  for (const p of pages) {
    const src = read(join('src/components/org', p));
    assert.match(src, /\{DEMO_COUNCIL_LABEL\}/, p);
    assert.doesNotMatch(src, />Sample content</, p);
  }
  assert.equal(DEMO_COUNCIL_LABEL, 'Demo Council · Fictional Data');
  assert.ok(!/—/.test(DEMO_COUNCIL_LABEL), 'no em dash');
});

test('every sample route is gated on the verified session and writes nothing', () => {
  const routes = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'route.js' && /[\\/]sample[\\/]route\.js$/.test(p)) routes.push(p);
    }
  };
  walk('src/app/api');
  assert.ok(routes.length >= 20, `${routes.length} sample routes`);
  for (const r of routes) {
    const src = read(r);
    assert.match(src, /isCommunityDemoViewer\(|isSampleViewer\(|demoViewer/, `${r}: gated`);
    assert.doesNotMatch(src, /\.(insert|upsert|update|delete)\(/, `${r}: writes nothing`);
    assert.doesNotMatch(src, /getAdminClient\(/, `${r}: no service-role client`);
  }
});

test('fictitious standings cannot move a real council rating', async () => {
  const { isDemoMetricsRow } = await import('../src/lib/council-elo/recompute.js');
  assert.equal(isDemoMetricsRow({ period_label: 'Demo · FY2026' }), true);
  assert.equal(isDemoMetricsRow({ period_label: 'FY2026 Q2' }), false);
  assert.equal(isDemoMetricsRow({ period_label: null }), false);
  assert.ok(existsSync('docs/org/SQL_council_rankings_demo_teardown.md'));
});

test('manifest covers every page with a sample builder', () => {
  assert.equal(new Set(DEMO_PAGES.map(([p]) => p)).size, DEMO_PAGES.length);
  for (const [page] of DEMO_PAGES) assert.ok(exec.bundles[page], page);
});
