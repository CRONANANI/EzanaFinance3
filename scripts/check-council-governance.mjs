#!/usr/bin/env node
/* Who may change what inside a council, through the real routes: hierarchy, permissions, research,
   files, votes and applicants. The database side is npm run test:security-db.
   Usage: npm run test:council-governance */
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { startStub, SERVICE_KEY } from './app-context/supabase-stub.mjs';
import { ORG_A, ORG_B, account } from './app-context/accounts.mjs';
import { browserClass } from './app-context/browser.mjs';

const stub = await startStub();
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: stub.url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  RESEND_API_KEY: 're_test',
  STRIPE_SECRET_KEY: 'sk_test_x',
});
register('./app-context/loader.mjs', import.meta.url);
test.after(() => stub.close());
const Browser = await browserClass();
const uuid = (n) => `00000000-0000-4000-8000-00000000${n}`;
const P = (id) => ({ id, memberId: id, pitchId: id, meetingId: id });

/* Alpha: an executive, a portfolio manager, an analyst and a second analyst. Beta: another
   council whose executive has the same role as Alpha's. */
const EXEC = account('all-three');
const PM = account('partner-council');
const AN = account('council');
const AN2 = account('personal-council');
const BETA = account('two-councils');
const ids = {};
test.beforeEach(() => {
  stub.reset();
  stub.db.rate_limit_buckets = [];
  stub.db.org_members = [
    [EXEC, ORG_A, 'executive', 'm1'],
    [PM, ORG_A, 'portfolio_manager', 'm2'],
    [AN, ORG_A, 'analyst', 'm3'],
    [AN2, ORG_A, 'analyst', 'm4'],
    [BETA, ORG_B, 'executive', 'm5'],
  ].map(([a, org_id, role, k], i) => ({
    id: (ids[k] = uuid(`05${i}0`)),
    user_id: a.id,
    org_id,
    role,
    tier: role,
    is_active: true,
    display_name: a.key,
    joined_at: '2026-01-01',
    organizations: { id: org_id, name: 'x', is_active: true },
  }));
});
const as = async (who) => {
  const b = new Browser(who);
  await b.door('org');
  return b;
};
const call = async (who, route, method, body, id, query = '') => {
  const h = (await import(`../src/app/api/org/${route}/route.js`))[method];
  const b = await as(who);
  const url = `/api/org/${route.replace(/\[\w+\]/g, id || '')}${query}`;
  return b.call(h, url, { method, body, params: P(id) });
};
const member = (k) => stub.db.org_members.find((m) => m.id === ids[k]);

test('ranks, titles and reporting lines: executives only, in their own council', async () => {
  const rank = (who, k, tier = 'senior_analyst') =>
    call(who, 'members/[memberId]/role', 'PATCH', { tier }, ids[k]);
  assert.equal((await rank(PM, 'm3')).status, 403);
  assert.equal((await rank(AN, 'm4')).status, 403);
  assert.notEqual((await rank(BETA, 'm3')).status, 200, "another council's executive");
  assert.equal(member('m3').tier, 'analyst');
  assert.equal((await rank(EXEC, 'm3')).status, 200);
  assert.equal(member('m3').tier, 'senior_analyst');

  const edit = (who, body) => call(who, 'chart', 'PATCH', { member_id: ids.m3, ...body });
  for (const body of [{ title: 'Head' }, { reports_to: ids.m2 }, { term_end: '2027-01-01' }])
    assert.equal((await edit(PM, body)).status, 403, JSON.stringify(body));
  assert.equal((await edit(PM, { sectors: ['Energy'] })).status, 200, 'coverage stays with PMs');
  assert.equal((await edit(EXEC, { reports_to: ids.m5 })).status, 400, 'not into another council');
  assert.equal((await edit(EXEC, { title: 'Head', reports_to: ids.m2 })).status, 200);
  const log = stub.db.security_audit_log.filter((r) => r.event_type === 'org_access_changed');
  assert.equal(log.length, 1);
  assert.equal(log[0].details.organization_id, ORG_A);
});

test('the last executive cannot be demoted', async () => {
  member('m2').role = 'executive';
  member('m2').tier = 'president';
  member('m1').is_active = true;
  const demote = () => call(PM, 'members/[memberId]/role', 'PATCH', { tier: 'analyst' }, ids.m1);
  assert.equal((await demote()).status, 200, 'one of two');
  const own = await call(PM, 'members', 'PATCH', { member_id: ids.m2, is_active: false });
  assert.equal(own.status, 409);
});

test('permissions are given by executives, never by portfolio managers', async () => {
  const give = (who, k) =>
    call(who, 'permissions', 'POST', {
      memberId: ids[k],
      permissionKey: 'flag_positions',
      action: 'grant',
    });
  member('m3').reports_to = ids.m2;
  assert.equal((await give(PM, 'm3')).status, 403);
  assert.equal((await give(EXEC, 'm3')).status, 200);
  assert.equal((await give(BETA, 'm3')).status, 404);
});

const NOTE = uuid('0901');
const note = (over = {}) => {
  stub.db.org_research_versions = [];
  stub.db.org_research_notes = [
    {
      id: NOTE,
      org_id: ORG_A,
      author_id: AN.id,
      status: 'draft',
      title: 'T',
      body: 'one',
      version: 1,
      ...over,
    },
  ];
  return stub.db.org_research_notes[0];
};
test("research: nobody rewrites another member's words, and approved work keeps its history", async () => {
  const patch = (who, body) => call(who, 'research-notes/[id]', 'PATCH', body, NOTE);
  for (const who of [PM, EXEC]) {
    note();
    assert.equal((await patch(who, { body: 'mine' })).status, 403);
    assert.equal((await patch(who, { visibility: 'org' })).status, 403);
    assert.equal(stub.db.org_research_notes[0].body, 'one');
    assert.equal((await patch(who, { status: 'draft', pinned: true })).status, 200, 'review');
  }
  note({ status: 'published' });
  assert.equal((await patch(AN, { body: 'two' })).status, 200);
  assert.equal(stub.db.org_research_versions[0].body, 'one');
  assert.equal(stub.db.org_research_notes[0].version, 2);
  note({ status: 'archived' });
  assert.equal((await patch(AN, { body: 'two' })).status, 409);
});

test('research: approved work is archived, and a draft is deleted by its author or an executive', async () => {
  const del = (who) => call(who, 'research-notes/[id]', 'DELETE', undefined, NOTE);
  note();
  assert.equal((await del(PM)).status, 403);
  assert.equal((await del(AN2)).status, 403);
  assert.equal((await del(EXEC)).status, 200);
  note({ status: 'published' });
  const r = await del(PM);
  assert.deepEqual([r.status, r.data.archived], [200, true]);
  assert.equal(stub.db.org_research_notes[0].status, 'archived');
});

test('files: the uploader or an executive, and never from approved research', async () => {
  const FILE = uuid('0902');
  const del = (who) =>
    call(
      who,
      'research-notes/[id]/attachments',
      'DELETE',
      undefined,
      NOTE,
      `?attachmentId=${FILE}`,
    );
  stub.db.org_research_attachments = [
    { id: FILE, note_id: NOTE, org_id: ORG_A, uploaded_by: AN.id, storage_path: 'x' },
  ];
  note();
  assert.equal((await del(PM)).status, 403);
  note({ status: 'published' });
  assert.equal((await del(AN)).status, 409);
  assert.equal((await del(EXEC)).status, 409);
});

test('interviewers read and score only who they are assigned to, never the email, never another council', async () => {
  const [A1, A2, B1, COHORT] = ['0911', '0912', '0913', '0914'].map(uuid);
  stub.db.org_cohorts = [{ id: COHORT, org_id: ORG_A }];
  stub.db.org_application_forms = [{ org_id: ORG_A, cohort_id: COHORT, blind_screening: true }];
  const person = (id, org_id, stage) => ({
    id,
    org_id,
    stage,
    cohort_id: COHORT,
    full_name: `Name ${id.slice(-4)}`,
    email: 'who@example.edu',
    responses: {},
  });
  stub.db.org_applicants = [
    person(A1, ORG_A, 'applied'),
    person(A2, ORG_A, 'interview'),
    person(B1, ORG_B, 'interview'),
  ];
  const list = (who) => call(who, 'applicants', 'GET', undefined, '', `?cohort_id=${COHORT}`);
  const assign = (who, id, m) =>
    call(who, 'applicants/[id]/interviewers', 'PUT', { member_ids: m }, id);
  const score = (who, id) =>
    call(
      who,
      'applicants/[id]/scores',
      'POST',
      { scores: [{ criterion: 'technical', score: 4 }] },
      id,
    );

  /* Before the table exists: nobody is assigned, and nothing opens. */
  assert.equal((await list(AN)).data.applicants.length, 0);
  assert.equal((await score(AN, A1)).status, 404);

  /* Dec 28 2026: a portfolio manager recruits only with the right an executive gave them. */
  stub.db.org_member_permissions = [];
  const closed = await list(PM);
  assert.deepEqual([closed.data.applicants.length, closed.data.viewer.canManage], [0, false]);
  assert.equal((await assign(PM, A1, [ids.m3])).status, 403);
  assert.equal((await score(PM, A1)).status, 404);
  const right = (k) =>
    call(EXEC, 'permissions', 'POST', {
      memberId: ids[k],
      permissionKey: 'manage_recruiting',
      action: 'grant',
    });
  assert.equal((await right('m4')).status, 400, 'does nothing for an analyst, so it is refused');
  assert.equal((await right('m2')).status, 200);

  assert.equal((await assign(AN, A1, [ids.m3])).status, 403, 'nobody assigns themselves');
  assert.equal((await assign(BETA, A1, [ids.m5])).status, 404);
  assert.equal((await assign(PM, A1, [ids.m5])).status, 400, 'only members of this council');
  assert.equal((await assign(PM, A1, [ids.m3])).status, 200);
  const seen = (await list(AN)).data.applicants;
  assert.deepEqual(
    seen.map((a) => a.id),
    [A1],
  );
  assert.deepEqual([seen[0].blinded, seen[0].full_name, seen[0].email], [true, null, null]);
  assert.equal((await list(AN2)).data.applicants.length, 0);
  assert.equal((await score(AN, A1)).status, 200);
  assert.equal((await score(AN, A2)).status, 404);
  assert.equal((await score(AN, B1)).status, 404);
  assert.equal((await list(PM)).data.applicants.length, 2);
  /* The applicant's own words do not give them away while screening is blind. */
  stub.db.org_applicants[0].responses = {
    Why: 'I like markets',
    Bio: 'Name leads a club',
    Site: 'https://example.edu/me',
  };
  const told = (await list(EXEC)).data.applicants.find((a) => a.id === A1).responses;
  assert.equal(told.Why, 'I like markets');
  assert.doesNotMatch(JSON.stringify(told), /leads a club|example\.edu/);
  /* Submitted is final. */
  stub.db.org_applicant_scores[0].submitted_at = '2026-12-01';
  assert.equal((await score(AN, A1)).status, 409);
});

test('a pitch is approved only by a closed vote that passed, and has one way through the stages', async () => {
  const [PITCH, MEET] = [uuid('0921'), uuid('0922')];
  const pitch = (over = {}, status = 'in_session') => {
    stub.db.org_ic_meetings = [
      { id: MEET, org_id: ORG_A, status, ballot_type: 'open', threshold: 'simple', quorum_pct: 50 },
    ];
    stub.db.org_pitches = [
      {
        id: PITCH,
        org_id: ORG_A,
        ticker: 'AAA',
        analyst_member_id: ids.m3,
        stage: 'ic_vote',
        status: 'active',
        ic_meeting_id: MEET,
        ...over,
      },
    ];
    stub.db.org_pitch_votes = [];
  };
  const go = (who, route, body) => call(who, `pitches/[pitchId]/${route}`, 'POST', body, PITCH);
  const accept = (who = EXEC) =>
    go(who, 'decision', { decision: 'accepted', decision_rationale: 'r' });
  const ballot = (k, vote) =>
    stub.db.org_pitch_votes.push({
      id: uuid(`093${k.slice(1)}`),
      pitch_id: PITCH,
      voter_member_id: ids[k],
      vote,
    });

  pitch({ ic_meeting_id: null });
  assert.equal((await go(PM, 'vote', { vote: 'yes', rationale: 'r' })).status, 400, 'no meeting');
  pitch({}, 'scheduled');
  assert.equal((await go(PM, 'vote', { vote: 'yes', rationale: 'r' })).status, 400, 'not begun');
  pitch({}, 'closed');
  assert.equal((await go(PM, 'vote', { vote: 'yes', rationale: 'r' })).status, 400, 'over');
  assert.equal((await accept()).status, 409, 'nobody voted');
  pitch();
  assert.equal((await go(PM, 'vote', { vote: 'yes', rationale: 'r' })).status, 200);
  assert.equal((await go(AN, 'vote', { vote: 'yes', rationale: 'r' })).status, 403);
  assert.equal((await accept()).status, 409, 'still open');
  assert.equal((await go(EXEC, 'advance', { reject: true })).status, 409, 'over an open vote');
  pitch({}, 'closed');
  ballot('m2', 'no');
  assert.equal((await accept()).status, 409, 'it did not pass');
  pitch({}, 'closed');
  ballot('m2', 'yes');
  assert.equal((await accept(PM)).status, 403);
  assert.equal((await accept()).status, 200);
  assert.equal(stub.db.org_pitches[0].stage, 'approved');

  for (const to_stage of ['screening', 'approved', 'in_portfolio', 'rejected']) {
    pitch();
    assert.equal((await go(EXEC, 'stage', { to_stage })).status, 409, to_stage);
    assert.equal(stub.db.org_pitches[0].stage, 'ic_vote');
  }
  /* The author cannot sign off, and reviews end when the thesis is fixed. */
  pitch({ stage: 'screening', analyst_member_id: ids.m2 });
  assert.equal((await go(PM, 'signoff', { scope: 'model', decision: 'approve' })).status, 403);
  pitch({ stage: 'cross_desk_review' });
  assert.equal((await go(PM, 'signoff', { scope: 'model', decision: 'approve' })).status, 409);
});

test('approved research does not go back to draft, and only a draft is published', async () => {
  note({ status: 'published' });
  const patch = await call(AN, 'research-notes/[id]', 'PATCH', { status: 'draft' }, NOTE);
  assert.equal(patch.status, 409);
  assert.equal((await call(AN, 'research-notes/[id]/publish', 'POST', {}, NOTE)).status, 409);
});

test('the last executive hands over before closing their account', async () => {
  const { lastInCharge } = await import('../src/lib/account/last-in-charge.js');
  const { getAdminClient } = await import('../src/lib/supabase/index.js');
  stub.db.admin_users = [];
  assert.match(await lastInCharge(getAdminClient(), EXEC.id), /only executive/);
  assert.equal(await lastInCharge(getAdminClient(), PM.id), null);
  member('m2').role = 'executive';
  assert.equal(await lastInCharge(getAdminClient(), EXEC.id), null);
  stub.db.admin_users = [{ user_id: AN.id, role: 'super_admin', status: 'active' }];
  assert.match(await lastInCharge(getAdminClient(), AN.id), /only Super Admin/);
});
