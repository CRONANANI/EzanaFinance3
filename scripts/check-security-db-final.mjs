#!/usr/bin/env node
/* SQL 6, 7 and 8 (docs/security/sql), run exactly as written and in the order they will run
   (8, 6, 7), on a throwaway LOCAL Postgres built from the live structure
   (scripts/lib/live-council-schema-full.sql). Fifteen kinds of person, real connections that
   compete with each other, and the time each step holds its locks. Nothing here can reach a real
   database. Skips when no Postgres is installed. Usage: npm run test:security-db */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
/* SQL 9 (the count of Sonar's model calls) has its own local database and its own file. */
import './check-sonar-model-usage.mjs';

const at = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const blocks = (file, head) => {
  const s = at(`../docs/security/sql/${file}.md`).split(`\n## ${head}\n`)[1].split('\n## ')[0];
  return [...s.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
};
/* Accounts (a…), then council memberships (b…), then things. */
const user = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const mem = (n) => `bbbbbbbb-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const id = (n) => `cccccccc-0000-4000-8000-000000000${String(n).padStart(3, '0')}`;
const [ONE, TWO] = [id(1), id(2)];
const [DESK_A, DESK_B] = [id(3), id(4)];
const P = {
  visitor: null,
  personal: user(1),
  analyst: user(2) /* also the unassigned interviewer */,
  pm: user(3) /* desk A */,
  pmB: user(4) /* desk B */,
  executive: user(5),
  interviewer: user(6),
  former: user(7),
  both: user(8) /* analyst in both councils */,
  partner: user(9),
  exPartner: user(10),
  adminNoMfa: user(11),
  adminMfa: user(12),
  owner: user(13),
  execTwo: user(14) /* council two */,
  senior: user(15) /* senior analyst, desk A */,
};
const M = {
  analyst: mem(2),
  pm: mem(3),
  pmB: mem(4),
  executive: mem(5),
  interviewer: mem(6),
  former: mem(7),
  both1: mem(8),
  both2: mem(9),
  execTwo: mem(14),
  senior: mem(15),
};

let pg = null;
const took = {};
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
const actor = (who, aal = 'aal1') =>
  who === 'service'
    ? `set role service_role; set request.jwt.claims = '{"role":"service_role"}';`
    : `set role ${P[who] ? 'authenticated' : 'anon'}; set request.jwt.claims = '${JSON.stringify(P[who] ? { sub: P[who], role: 'authenticated', aal } : { role: 'anon' })}';`;
const last = (out) => out.split('\n').filter(Boolean).pop() ?? '';
/** Rows changed by one statement, kept. Throws when a rule refuses it. */
const act = (who, stmt, aal) =>
  Number(
    last(pg.sql(`${actor(who, aal)} with x as (${stmt} returning 1) select count(*) from x;`)),
  );
/** The same, rolled back: 0 when refused or when no row was in reach. */
const could = (who, stmt, aal) => {
  try {
    return Number(
      last(
        pg.sql(
          `${actor(who, aal)} begin; with x as (${stmt} returning 1) select count(*) from x; rollback;`,
        ),
      ),
    );
  } catch (e) {
    if (/syntax error|does not exist|null value|foreign key|check constraint/.test(e.message))
      throw e;
    return 0;
  }
};
const reads = (who, from, aal) => {
  try {
    return Number(last(pg.sql(`${actor(who, aal)} select count(*) from ${from};`)));
  } catch (e) {
    if (/permission denied/.test(e.message)) return 0;
    throw e;
  }
};
const refused = (who, stmt, re) =>
  assert.throws(() => act(who, stmt), re, `${who} was not refused: ${stmt}`);
const db = (stmt) => pg.sql(stmt);
const timed = (name, stmt) => {
  const t = performance.now();
  db(stmt);
  took[name] = Math.round(performance.now() - t);
};

test.before(async () => {
  pg = await startPg();
  if (!pg) return;
  db(`
    alter table auth.users add column if not exists banned_until timestamptz, add column if not exists deleted_at timestamptz;
    create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, status text not null);
    alter table storage.objects add column if not exists owner_id text;
    insert into storage.buckets (id, name) values ('org-uploads', 'org-uploads') on conflict do nothing;
    create sequence public.profile_trade_notes_id_seq;
    grant usage on all sequences in schema public to authenticated, service_role;
    create table if not exists public.country_dimension_scores (x int);
    create materialized view if not exists public.country_dimension_scores_mat as select 1 as x;
    create table if not exists public.org_position_flags (id uuid, org_id uuid);
    create table if not exists public.org_assignment_assignees (assignment_id uuid, org_id uuid, target_type text, target_id uuid, target_role text);
    grant all on public.country_dimension_scores, public.country_dimension_scores_mat to anon, authenticated, service_role;
    create or replace function public.auth_org_ids() returns setof uuid language sql as 'select null::uuid where false';`);
  pg.file(new URL('./lib/live-council-schema-full.sql', import.meta.url).pathname);
  /* The live rules of the council bucket, by their live names. */
  const mine = `bucket_id = 'org-uploads' and (storage.foldername(name))[1] in (select org_id::text from org_members where user_id = auth.uid() and is_active = true)`;
  for (const [name, cmd] of [
    ['read', 'select'],
    ['delete', 'delete'],
    ['update', 'update'],
  ])
    db(
      `create policy "org members ${name} org-uploads" on storage.objects for ${cmd} using (${mine})`,
    );
  db(
    `create policy "org members insert org-uploads" on storage.objects for insert with check (${mine})`,
  );
  db(`
    insert into auth.users (id, email) select ('aaaaaaaa-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'u' || n || '@example.test' from generate_series(1, 40) n;
    insert into profiles (id, email) select id, email from auth.users on conflict do nothing;
    insert into admin_users (user_id, role, status) values ('${P.owner}', 'super_admin', 'active'), ('${P.adminNoMfa}', 'administrator', 'active'), ('${P.adminMfa}', 'administrator', 'active');
    insert into auth.mfa_factors (user_id, status) values ('${P.adminMfa}', 'verified');
    insert into partners (user_id, status) values ('${P.partner}', 'active'), ('${P.exPartner}', 'revoked');
    insert into organizations (id, name, slug, university_name, email_domain) values ('${ONE}', 'One', 'one', 'U', 'one.test'), ('${TWO}', 'Two', 'two', 'U', 'two.test');
    insert into org_teams (id, org_id, name, slug) values ('${DESK_A}', '${ONE}', 'A', 'a'), ('${DESK_B}', '${ONE}', 'B', 'b');
    insert into org_members (id, user_id, org_id, role, tier, team_id, is_active) values
      ('${M.analyst}', '${P.analyst}', '${ONE}', 'analyst', 'analyst', '${DESK_A}', true),
      ('${M.pm}', '${P.pm}', '${ONE}', 'portfolio_manager', 'portfolio_manager', '${DESK_A}', true),
      ('${M.pmB}', '${P.pmB}', '${ONE}', 'portfolio_manager', 'senior_portfolio_manager', '${DESK_B}', true),
      ('${M.executive}', '${P.executive}', '${ONE}', 'executive', 'president', null, true),
      ('${M.interviewer}', '${P.interviewer}', '${ONE}', 'analyst', 'analyst', '${DESK_B}', true),
      ('${M.former}', '${P.former}', '${ONE}', 'portfolio_manager', 'portfolio_manager', '${DESK_A}', false),
      ('${M.both1}', '${P.both}', '${ONE}', 'analyst', 'analyst', '${DESK_A}', true),
      ('${M.both2}', '${P.both}', '${TWO}', 'analyst', 'analyst', null, true),
      ('${M.execTwo}', '${P.execTwo}', '${TWO}', 'executive', 'president', null, true),
      ('${M.senior}', '${P.senior}', '${ONE}', 'analyst', 'senior_analyst', '${DESK_A}', true);
    insert into org_cohorts (id, org_id, name) values ('${id(5)}', '${ONE}', 'Fall'), ('${id(6)}', '${TWO}', 'Fall');
    /* A pitch waiting for a vote and one already approved, from before the rules. */
    insert into org_ic_meetings (id, org_id, status, ballot_type, quorum_pct) values ('${id(10)}', '${ONE}', 'scheduled', 'blind', 60), ('${id(11)}', '${ONE}', 'scheduled', 'open', 50);
    insert into org_pitches (id, org_id, team_id, ticker, pitch_type, analyst_member_id, thesis_short, stage, ic_meeting_id) values
      ('${id(20)}', '${ONE}', '${DESK_A}', 'AAA', 'long', '${M.analyst}', 'x', 'idea', null),
      ('${id(21)}', '${ONE}', '${DESK_A}', 'BBB', 'long', '${M.analyst}', 'x', 'ic_vote', '${id(10)}'),
      ('${id(22)}', '${ONE}', '${DESK_A}', 'CCC', 'long', '${M.analyst}', 'x', 'ic_vote', null),
      ('${id(23)}', '${ONE}', '${DESK_A}', 'DDD', 'long', '${M.analyst}', 'x', 'cross_desk_review', null),
      ('${id(24)}', '${ONE}', '${DESK_A}', 'EEE', 'long', '${M.analyst}', 'x', 'ic_vote', '${id(11)}');
    insert into org_pitch_votes (pitch_id, voter_member_id, vote, rationale) values ('${id(22)}', '${M.pm}', 'yes', 'early');
    insert into org_meetings (id, org_id, title, category, status, quorum_pct) values ('${id(30)}', '${ONE}', 'IC', 'ic', 'scheduled', 50), ('${id(31)}', '${ONE}', 'Old', 'ic', 'closed', 50);
    insert into org_research_notes (id, org_id, author_id, title, body, status, visibility, published_at) values
      ('${id(40)}', '${ONE}', '${P.analyst}', 'Approved', 'one', 'published', 'org', now()),
      ('${id(41)}', '${ONE}', '${P.analyst}', 'Draft', 'one', 'draft', 'private', null);
    insert into storage.objects (id, bucket_id, name, owner_id) values
      ('${id(50)}', 'org-uploads', '${ONE}/research/a.pdf', '${P.analyst}'), ('${id(51)}', 'org-uploads', '${ONE}/research/private.pdf', '${P.analyst}'),
      ('${id(52)}', 'org-uploads', '${ONE}/research/loose.pdf', '${P.analyst}'), ('${id(53)}', 'org-uploads', '${ONE}/research/pm.pdf', '${P.pm}');
    insert into org_research_attachments (id, note_id, org_id, file_name, storage_path, uploaded_by) values
      ('${id(54)}', '${id(40)}', '${ONE}', 'a.pdf', '${ONE}/research/a.pdf', '${P.analyst}'), ('${id(55)}', '${id(41)}', '${ONE}', 'private.pdf', '${ONE}/research/private.pdf', '${P.analyst}');
    insert into org_applicants (id, org_id, cohort_id, full_name) values ('${id(60)}', '${ONE}', '${id(5)}', 'Candidate One'), ('${id(61)}', '${ONE}', '${id(5)}', 'Candidate Two'), ('${id(62)}', '${TWO}', '${id(6)}', 'Other council');
    insert into sonar_queries (id, user_id, query_text, org_id) values ('${id(70)}', '${P.former}', 'q', '${ONE}'), ('${id(71)}', '${P.former}', 'q', null);
    insert into sonar_research_runs (id, user_id, status, org_id, report, attachment_name) values
      ('${id(72)}', '${P.former}', 'complete', '${ONE}', '{}', null), ('${id(73)}', '${P.former}', 'complete', null, '{}', null),
      ('${id(74)}', '${P.personal}', 'complete', null, '{"dataScope":{"scope":"public"}}', null),
      ('${id(75)}', '${P.personal}', 'complete', null, '{"dataScope":{"scope":"user_private"}}', null),
      ('${id(76)}', '${P.personal}', 'complete', null, '{}', null),
      ('${id(77)}', '${P.personal}', 'complete', null, '{"dataScope":{"scope":"public"}}', 'mine.pdf'),
      ('${id(78)}', '${P.partner}', 'complete', null, '{"dataScope":{"scope":"public"}}', null),
      ('${id(79)}', '${P.analyst}', 'complete', '${ONE}', '{"dataScope":{"scope":"public"}}', null);
    insert into sonar_saved_research (id, user_id, kind, question, title, run_id) values
      ('${id(80)}', '${P.former}', 'research', 'q', 'council', '${id(72)}'), ('${id(81)}', '${P.former}', 'research', 'q', 'own', '${id(73)}'),
      ('${id(82)}', '${P.personal}', 'ping', 'q', 'ping', null), ('${id(83)}', '${P.former}', 'research', 'q', 'run gone', null);
  `);
});
test.after(() => pg?.stop());

const vote = (p, m, v = 'yes', more = '') =>
  `insert into org_pitch_votes (pitch_id, voter_member_id, vote, rationale) values ('${p}', '${m}', '${v}', 'r') on conflict (pitch_id, voter_member_id) do update set vote = excluded.vote${more}`;
const stage = (p, s, more = '') => `update org_pitches set stage = '${s}'${more} where id = '${p}'`;

/* What is open today and must not be afterwards: [what, who, statement]. */
const GAPS = () => [
  [
    'a PM moves someone',
    'pm',
    `update org_members set reports_to = '${M.pm}', title = 'x' where id = '${M.analyst}'`,
  ],
  [
    'the server removes the last executive',
    'service',
    `update org_members set is_active = false where id = '${M.executive}'`,
  ],
  [
    'the server deletes the last executive',
    'service',
    `delete from org_members where id = '${M.executive}'`,
  ],
  [
    'a pitch starts approved',
    'analyst',
    `insert into org_pitches (org_id, ticker, pitch_type, analyst_member_id, thesis_short, stage) values ('${ONE}', 'ZZZ', 'long', '${M.analyst}', 'x', 'approved')`,
  ],
  ['a PM approves directly', 'pm', stage(id(21), 'approved', ", decision = 'accepted'")],
  [
    'the server approves with no vote',
    'service',
    stage(id(21), 'approved', ", decision = 'accepted'"),
  ],
  ['the server skips stages', 'service', stage(id(20), 'approved', ", decision = 'accepted'")],
  [
    'a reviewed thesis is changed',
    'analyst',
    `update org_pitches set thesis_short = 'y' where id = '${id(23)}'`,
  ],
  [
    'the server changes a reviewed thesis',
    'service',
    `update org_pitches set thesis_short = 'y' where id = '${id(23)}'`,
  ],
  [
    'made-up vote totals',
    'service',
    `update org_pitches set vote_yes_count = 99 where id = '${id(21)}'`,
  ],
  ['a vote with no meeting', 'pm', vote(id(22), M.pm)],
  ['the server records a vote with no session', 'service', vote(id(21), M.pm)],
  ['an analyst votes', 'analyst', vote(id(24), M.analyst)],
  [
    'a closed meeting opens again',
    'service',
    `update org_meetings set status = 'live' where id = '${id(31)}'`,
  ],
  [
    'a PM opens the committee vote',
    'pm',
    `update org_ic_meetings set status = 'in_session' where id = '${id(10)}'`,
  ],
  [
    'the author signs off their own pitch',
    'analyst',
    `insert into org_pitch_signoff (pitch_id, org_id, member_id, in_desk) values ('${id(20)}', '${ONE}', '${M.analyst}', true)`,
  ],
  [
    'a history entry is invented',
    'analyst',
    `insert into org_pitch_stage_transition (pitch_id, org_id, to_stage) values ('${id(20)}', '${ONE}', 'approved')`,
  ],
  [
    'approved research goes back to draft',
    'service',
    `update org_research_notes set status = 'draft' where id = '${id(40)}'`,
  ],
  [
    'a member publishes past the checks',
    'analyst',
    `update org_research_notes set status = 'published' where id = '${id(41)}'`,
  ],
  [
    'approved research is deleted',
    'service',
    `delete from org_research_notes where id = '${id(40)}'`,
  ],
  [
    'evidence is detached from approved work',
    'analyst',
    `delete from org_research_attachments where id = '${id(54)}'`,
  ],
  [
    'the server points evidence at another file',
    'service',
    `update org_research_attachments set storage_path = '${ONE}/research/loose.pdf' where id = '${id(54)}'`,
  ],
  [
    "someone else's file is attached",
    'pm',
    `insert into org_research_attachments (note_id, org_id, file_name, storage_path, uploaded_by) values ('${id(40)}', '${ONE}', 'x', '${ONE}/research/loose.pdf', '${P.pm}')`,
  ],
  [
    'a file is replaced',
    'pm',
    `update storage.objects set name = '${ONE}/research/z.pdf' where id = '${id(50)}'`,
  ],
  ["another member's file is deleted", 'pm', `delete from storage.objects where id = '${id(50)}'`],
  [
    'the server records a score for nobody assigned',
    'service',
    `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, criterion, score) values ('${ONE}', '${id(60)}', '${M.analyst}', 'x', 5)`,
  ],
  [
    'a PM scores directly',
    'pm',
    `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, criterion, score) values ('${ONE}', '${id(60)}', '${M.pm}', 'x', 5)`,
  ],
  [
    'the server grants a right from another council',
    'service',
    `insert into org_member_permissions (org_member_id, permission_key, granted_by) values ('${M.analyst}', 'view_analytics', '${M.execTwo}')`,
  ],
  [
    'the server moves a record to another council',
    'service',
    `update org_research_notes set org_id = '${TWO}' where id = '${id(41)}'`,
  ],
];

test('before: every gap is real on the live structure', (t) => {
  if (need(t)) return;
  for (const [what, who, stmt] of GAPS()) assert.equal(could(who, stmt), 1, `open today: ${what}`);
  assert.equal(reads('interviewer', "storage.objects where name like '%private%'"), 1);
  assert.equal(reads('pm', 'org_applicants'), 2, 'names during blind screening');
  assert.equal(reads('former', 'sonar_research_runs'), 2);
});

test('SQL 8, 6 and 7 run in that order, twice, and quickly', (t) => {
  if (need(t)) return;
  /* A busy security log and ballot box, so a step that rewrites a table would show. */
  db(
    `insert into security_audit_log (event_type) select 'global_rate_limit_hit' from generate_series(1, 200000);`,
  );
  const r8 = blocks('8_ADMIN_HARDENING', 'Run')[0];
  const r6 = blocks('6_COUNCIL_GOVERNANCE', 'Run')[0];
  const [r7, partB, left] = blocks('7_PRIVATE_BY_DEFAULT', 'Run');
  for (const b of blocks('8_ADMIN_HARDENING', 'Before')) db(b);
  timed('SQL 8', r8);
  timed('SQL 6', r6);
  db(`insert into user_trades (user_id, ticker, entry_price) values ('${P.personal}', 'AAA', 1)`);
  assert.throws(() => db(r7), /Journal entries exist now/, 'SQL 7 stops when a journal appears');
  assert.equal(
    db('select count(*) from profiles where privacy_show_trades'),
    '40',
    'nothing changed',
  );
  db('delete from user_trades');
  timed('SQL 7 part A', r7);
  const total = Number(db(left));
  assert.ok(total > 30, `${total} tables need the second step`);
  let runs = 0;
  let slowest = 0;
  while (Number(db(left)) > 0) {
    const s = performance.now();
    db(partB);
    slowest = Math.max(slowest, performance.now() - s);
    assert.ok(++runs < 20, 'part B does not finish');
  }
  took['SQL 7 part B, one run'] = Math.round(slowest);
  for (const again of [r8, r6, r7]) db(again);
  t.diagnostic(`${total} tables in ${runs} runs; ${JSON.stringify(took)} ms`);
  for (const [k, ms] of Object.entries(took)) assert.ok(ms < 5000, `${k} took ${ms} ms`);
  assert.equal(db(blocks('8_ADMIN_HARDENING', 'Check')[0]).split('\n').pop(), 'f|f|1|5|t');
  assert.match(db(blocks('6_COUNCIL_GOVERNANCE', 'Check')[0]), /^16\nt\|t\|t\|t\|t\n0$/);
  assert.equal(db(blocks('7_PRIVATE_BY_DEFAULT', 'Check')[0]), 'false|false|0|0|0');
});

test('SQL 6: every gap is closed', (t) => {
  if (need(t)) return;
  for (const [what, who, stmt] of GAPS()) {
    assert.equal(could(who, stmt), 0, `closed: ${what}`);
    for (const other of [
      'visitor',
      'personal',
      'former',
      'execTwo',
      'partner',
      'exPartner',
      'adminNoMfa',
      'adminMfa',
      'owner',
    ])
      assert.equal(could(other, stmt, 'aal2'), 0, `${other}: ${what}`);
  }
});

test('nobody outside the council, administrators included, reads anything in it', (t) => {
  if (need(t)) return;
  for (const who of [
    'visitor',
    'personal',
    'former',
    'execTwo',
    'partner',
    'exPartner',
    'adminNoMfa',
    'adminMfa',
    'owner',
  ])
    for (const table of [
      'org_pitches',
      'org_pitch_votes',
      'org_research_notes',
      'org_research_versions',
      'org_research_attachments',
      'org_meetings',
      'org_ic_meetings',
      'org_vote_results',
      'org_member_permissions',
      'org_applicants',
      'org_applicant_scores',
      'storage.objects',
    ])
      assert.equal(
        reads(who, `${table} ${table === 'storage.objects' ? '' : ''}`, 'aal2'),
        0,
        `${who} reads ${table}`,
      );
  assert.equal(
    reads('both', `org_pitches where org_id = '${ONE}'`),
    5,
    'a member of both reads this one',
  );
  for (const who of ['visitor', 'personal', 'executive', 'adminNoMfa', 'owner'])
    assert.equal(reads(who, 'admin_users', 'aal2'), 0, `${who} reads admin roles`);
});

test('hierarchy: the last executive stays, one at a time, in bulk, by account and all at once', async (t) => {
  if (need(t)) return;
  const LAST = /at least one active executive/;
  refused('service', `update org_members set role = 'analyst' where org_id = '${ONE}'`, LAST);
  refused(
    'service',
    `delete from auth.users where id = '${P.execTwo}'`,
    /at least one active executive|permission denied/,
  );
  assert.throws(
    () => db(`delete from auth.users where id = '${P.execTwo}'`),
    LAST,
    'deleting the account',
  );
  assert.throws(
    () =>
      db(
        `begin isolation level repeatable read; update org_members set is_active = false where id = '${M.execTwo}'; commit`,
      ),
    /repeatable read/,
  );
  refused('executive', `update org_members set role = 'analyst' where id = '${M.executive}'`, LAST);

  /* Eight councils, two executives each, both leaving at the same moment. */
  db(`insert into organizations (id, name, slug, university_name, email_domain) select ('dddddddd-0000-4000-8000-00000000000' || n)::uuid, 'c', 'c' || n, 'U', n || '.test' from generate_series(1, 8) n;
      insert into org_members (user_id, org_id, role, is_active) select u.id, o.id, 'executive', true from organizations o,
        lateral (select id from auth.users where id in ('${user(20)}', '${user(21)}')) u where o.id::text like 'dddd%';`);
  for (let n = 1; n <= 8; n++) {
    const org = `dddddddd-0000-4000-8000-00000000000${n}`;
    const r = await pg.parallel(
      [user(20), user(21)].map((w, i) =>
        n % 2
          ? `update org_members set is_active = false where org_id = '${org}' and user_id = '${w}'`
          : i
            ? `delete from org_members where org_id = '${org}' and user_id = '${w}'`
            : `update org_members set role = 'analyst' where org_id = '${org}' and user_id = '${w}'`,
      ),
    );
    assert.equal(r.filter((x) => x.code === 0).length, 1, `round ${n}: exactly one leaves`);
    assert.equal(
      db(
        `select count(*) from org_members where org_id = '${org}' and role = 'executive' and is_active`,
      ),
      '1',
    );
  }
  /* A whole council can still be closed. */
  db(`delete from organizations where id::text like 'dddd%'`);
  assert.equal(
    act(
      'executive',
      `update org_members set reports_to = '${M.executive}', title = 'Lead' where id = '${M.analyst}'`,
    ),
    1,
  );
});

test('rights: executives of the same council only, and what a grant opens closes again', (t) => {
  if (need(t)) return;
  const give = (to, key, by) =>
    `insert into org_member_permissions (org_member_id, permission_key, granted_by) values ('${to}', '${key}', '${by}')`;
  for (const [who, by] of [
    ['pm', M.pm],
    ['analyst', M.analyst],
    ['execTwo', M.execTwo],
    ['former', M.former],
    ['executive', M.pm],
  ])
    assert.equal(could(who, give(M.analyst, 'view_analytics', by)), 0, `${who} gives a right`);
  assert.equal(
    could('executive', give(M.executive, 'view_analytics', M.executive)),
    0,
    'to themselves',
  );
  assert.equal(
    could('executive', give(M.analyst, 'grant_permissions', M.executive)),
    0,
    'an unknown right',
  );
  assert.equal(
    could('executive', give(M.both2, 'view_analytics', M.executive)),
    0,
    'someone of another council',
  );
  assert.equal(act('executive', give(M.pm, 'manage_recruiting', M.executive)), 1);
  assert.equal(
    could('pm', `delete from org_member_permissions where org_member_id = '${M.pm}'`),
    0,
  );
  assert.equal(
    db(
      `select is_recruiter('${M.pm}', '${ONE}'), is_recruiter('${M.pmB}', '${ONE}'), is_recruiter('${M.executive}', '${ONE}'), is_recruiter('${M.executive}', '${TWO}')`,
    ),
    't|f|t|f',
  );
  assert.equal(
    act('executive', `delete from org_member_permissions where org_member_id = '${M.pm}'`),
    1,
  );
});

test('pitch workflow: one stage at a time, thesis fixed, reviews in your own name', (t) => {
  if (need(t)) return;
  const p = id(20);
  assert.equal(
    act(
      'analyst',
      `insert into org_pitches (org_id, ticker, pitch_type, analyst_member_id, thesis_short) values ('${ONE}', 'NEW', 'long', '${M.analyst}', 'x')`,
    ),
    1,
  );
  assert.equal(act('analyst', `update org_pitches set thesis_full = 'more' where id = '${p}'`), 1);
  assert.equal(could('pm', `update org_pitches set thesis_full = 'mine' where id = '${p}'`), 0);
  assert.equal(could('pm', `update org_pitches set position_size_pct = 2 where id = '${p}'`), 1);
  assert.equal(could('analyst', stage(p, 'screening')), 0, 'stages move through the app');
  assert.equal(
    act(
      'senior',
      `insert into org_pitch_signoff (pitch_id, org_id, member_id, in_desk) values ('${p}', '${ONE}', '${M.senior}', false)`,
    ),
    1,
  );
  assert.equal(
    db(`select in_desk from org_pitch_signoff where member_id = '${M.senior}'`),
    't',
    'the desk is worked out here',
  );
  assert.equal(
    could(
      'interviewer',
      `insert into org_pitch_signoff (pitch_id, org_id, member_id) values ('${p}', '${ONE}', '${M.interviewer}')`,
    ),
    0,
    'not senior enough',
  );
  assert.equal(
    act(
      'analyst',
      `insert into org_pitch_model (pitch_id, org_id, model_type, file_url, uploaded_by, complete, reviewed_at) values ('${p}', '${ONE}', 'dcf', 'u', '${M.analyst}', true, now())`,
    ),
    1,
  );
  assert.equal(
    db(`select complete, reviewed_at is null from org_pitch_model where pitch_id = '${p}'`),
    'f|t',
    'a model does not review itself',
  );
  assert.equal(
    could(
      'analyst',
      `update org_pitch_model set reviewed_by = '${M.pm}', complete = true where pitch_id = '${p}'`,
    ),
    0,
  );
  assert.equal(
    act(
      'pm',
      `update org_pitch_model set reviewed_by = '${M.pm}', complete = true where pitch_id = '${p}'`,
    ),
    1,
  );
  for (const s of ['deep_dive', 'approved', 'in_portfolio', 'exited'])
    refused('service', stage(p, s), /one stage at a time|closed vote/);
  for (const s of ['screening', 'deep_dive', 'cross_desk_review'])
    assert.equal(act('service', stage(p, s)), 1, s);
  refused('service', stage(p, 'screening'), /one stage at a time/);
  assert.equal(
    could('senior', `delete from org_pitch_signoff where member_id = '${M.senior}'`),
    0,
    'sign-offs are fixed now',
  );
  const review = (m, d) =>
    `insert into org_cross_desk_approval (pitch_id, org_id, reviewer_member_id, decision) values ('${p}', '${ONE}', '${m}', '${d}') on conflict (pitch_id, reviewer_member_id) do update set decision = excluded.decision`;
  assert.equal(could('pm', review(M.pm, 'approve')), 0, 'the pitching desk');
  assert.equal(could('pm', review(M.pmB, 'approve')), 0, 'for someone else');
  assert.equal(act('pmB', review(M.pmB, 'approve')), 1);
  assert.equal(act('pmB', review(M.pmB, 'abstain')), 1, 'a reviewer changes their mind');
  assert.equal(act('service', stage(p, 'pitch_scheduled')), 1);
  assert.equal(could('pmB', review(M.pmB, 'approve')), 0, 'not after the stage closed');
  refused(
    'service',
    `update org_pitches set decision = 'accepted' where id = '${p}'`,
    /recorded with its stage/,
  );
  assert.equal(
    act('service', stage(p, 'rejected', ", status = 'rejected', decision = 'rejected'")),
    1,
  );
  refused(
    'service',
    stage(p, 'idea', ", status = 'active', decision = null"),
    /one stage at a time/,
  );
  refused('service', `delete from org_pitches where id = '${p}'`, /never deleted/);
});

test('committee vote: open session, own ballot, blind until closed, counted once, and it decides', async (t) => {
  if (need(t)) return;
  const [blind, p] = [id(10), id(21)];
  const set = (s, m = blind) => `update org_ic_meetings set status = '${s}' where id = '${m}'`;
  refused('service', vote(p, M.pm), /not open/);
  assert.equal(act('executive', set('in_session')), 1);
  refused(
    'service',
    `update org_ic_meetings set ballot_type = 'open' where id = '${blind}'`,
    /terms of a vote/,
  );
  refused('service', `delete from org_ic_meetings where id = '${blind}'`, /is kept/);
  assert.equal(could('pm', vote(p, M.pmB)), 0, 'for someone else');
  assert.equal(could('service', vote(p, M.former)), 0, 'a former member, by the server');
  assert.equal(could('service', vote(p, M.execTwo)), 0, 'another council, by the server');
  assert.equal(act('pm', vote(p, M.pm, 'yes')), 1);
  assert.equal(act('pm', vote(p, M.pm, 'no')), 1, 'changed while open');
  assert.equal(act('pm', vote(p, M.pm, 'yes')), 1);
  assert.equal(
    db(`select vote_yes_count from org_pitches where id = '${p}'`),
    '0',
    'no running total',
  );
  assert.equal(
    reads('pmB', `org_pitch_votes where pitch_id = '${p}'`),
    0,
    'nobody else sees a ballot',
  );
  refused(
    'service',
    `update org_pitches set vote_yes_count = 1 where id = '${p}'`,
    /come from the ballots/,
  );
  refused(
    'service',
    stage(p, 'rejected', ", status = 'rejected', decision = 'rejected'"),
    /Close the vote/,
  );
  refused(
    'service',
    `update org_pitches set ic_meeting_id = '${id(11)}' where id = '${p}'`,
    /stays in the meeting/,
  );
  assert.equal(
    act(
      'pmB',
      `insert into org_pitch_votes (pitch_id, voter_member_id, vote, rationale, recused) values ('${p}', '${M.pmB}', 'abstain', 'r', true)`,
    ),
    1,
  );
  refused('pmB', vote(p, M.pmB, 'yes', ', recused = false'), /recusal stands/);
  refused('service', stage(p, 'approved', ", decision = 'accepted'"), /closed vote/);
  assert.equal(act('executive', vote(p, M.executive, 'yes')), 1);
  assert.equal(act('executive', set('closed')), 1);
  /* Three eligible, 60% needs two; one recused does not count as present. */
  assert.equal(
    db(
      `select yes, no, recused, eligible, present, quorum_needed, passed from org_vote_results where pitch_id = '${p}'`,
    ),
    '2|0|1|3|2|2|t',
  );
  assert.equal(
    db(`select vote_yes_count from org_pitches where id = '${p}'`),
    '2',
    'the total appears at the close',
  );
  refused('service', vote(p, M.pm, 'no'), /not open/);
  refused('service', `delete from org_pitch_votes where pitch_id = '${p}'`, /not open/);
  refused('service', set('in_session'), /not opened again/);
  assert.equal(
    could('service', `update org_vote_results set passed = false`),
    0,
    'a result is written once',
  );
  assert.equal(act('service', stage(p, 'approved', ", decision = 'accepted'")), 1);

  /* A ballot from before a session opened is not counted, and a vote without quorum decides nothing. */
  const [q, open] = [id(22), id(12)];
  act(
    'service',
    `insert into org_ic_meetings (id, org_id, status, quorum_pct) values ('${open}', '${ONE}', 'scheduled', 50)`,
  );
  act('service', `update org_pitches set ic_meeting_id = '${open}' where id = '${q}'`);
  act('executive', set('in_session', open));
  act('executive', vote(q, M.executive, 'yes'));
  assert.equal(db(`select vote_yes_count from org_pitches where id = '${q}'`), '1');
  act('executive', set('closed', open));
  assert.equal(
    db(
      `select yes, present, quorum_needed, quorum_met, passed from org_vote_results where pitch_id = '${q}'`,
    ),
    '1|1|2|f|f',
  );
  refused('service', stage(q, 'approved', ", decision = 'accepted'"), /met quorum and passed/);
  refused(
    'service',
    `update org_pitches set ic_meeting_id = '${blind}' where id = '${q}'`,
    /stays in the meeting|open meeting/,
  );
  assert.equal(
    act('service', stage(q, 'rejected', ", status = 'deferred', decision = 'deferred'")),
    1,
  );
  assert.equal(could('service', 'truncate org_pitch_votes'.replace('truncate', 'delete from')), 0);
});

test('committee vote, everyone at once: no ballot after the close, no lost vote, no deadlock', async (t) => {
  if (need(t)) return;
  db(
    `insert into org_members (id, user_id, org_id, role, is_active) select ('eeeeeeee-0000-4000-8000-0000000000' || n)::uuid, ('aaaaaaaa-0000-4000-8000-0000000000' || n)::uuid, '${ONE}', 'portfolio_manager', true from generate_series(22, 37) n`,
  );
  for (let round = 0; round < 6; round++) {
    const [mt, p] = [id(100 + round), id(120 + round)];
    act(
      'service',
      `insert into org_ic_meetings (id, org_id, ballot_type, quorum_pct) values ('${mt}', '${ONE}', '${round % 2 ? 'blind' : 'open'}', 10)`,
    );
    act(
      'service',
      `insert into org_pitches (id, org_id, ticker, pitch_type, analyst_member_id, thesis_short) values ('${p}', '${ONE}', 'R${round}', 'long', '${M.analyst}', 'x')`,
    );
    for (const s of ['screening', 'deep_dive', 'cross_desk_review', 'pitch_scheduled'])
      act('service', stage(p, s));
    act(
      'service',
      `update org_pitches set stage = 'ic_vote', ic_meeting_id = '${mt}' where id = '${p}'`,
    );
    act('service', `update org_ic_meetings set status = 'in_session' where id = '${mt}'`);
    const voters = Array.from(
      { length: 16 },
      (_, i) =>
        `set role service_role; ${vote(p, `eeeeeeee-0000-4000-8000-0000000000${22 + i}`, i % 3 ? 'yes' : 'no')}`,
    );
    const close = `set role service_role; select pg_sleep(${(0.004 * round).toFixed(3)}); update org_ic_meetings set status = 'closed' where id = '${mt}'`;
    const early = `set role service_role; ${stage(p, 'approved', ", decision = 'accepted'")}`;
    const r = await pg.parallel([...voters, close, early]);
    assert.ok(!r.some((x) => /deadlock/.test(x.err)), 'no deadlock');
    assert.equal(r[16].code, 0, r[16].err);
    for (const x of r.slice(0, 16)) if (x.code) assert.match(x.err, /not open/);
    const cast = r.slice(0, 16).filter((x) => x.code === 0).length;
    assert.equal(
      db(`select yes + no from org_vote_results where pitch_id = '${p}'`),
      String(cast),
      'the result is every accepted ballot',
    );
    assert.equal(
      db(`select vote_yes_count + vote_no_count from org_pitches where id = '${p}'`),
      String(cast),
    );
    assert.equal(db(`select count(*) from org_pitch_votes where pitch_id = '${p}'`), String(cast));
  }
  db(`update org_members set is_active = false where id::text like 'eeee%'`);
});

test('meeting vote: quorum first, executives and portfolio managers, fixed at the end', (t) => {
  if (need(t)) return;
  const mt = id(30);
  const cast = (m, v = 'buy') =>
    `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${mt}', '${ONE}', '${m}', '${v}')`;
  refused('service', cast(M.pm), /quorum/);
  db(
    `insert into org_meeting_attendees (meeting_id, org_id, member_id, rsvp) values ('${mt}', '${ONE}', '${M.pm}', 'yes'), ('${mt}', '${ONE}', '${M.executive}', 'yes'), ('${mt}', '${ONE}', '${M.analyst}', 'yes')`,
  );
  refused('service', cast(M.analyst), /Only active executives/);
  assert.equal(act('pm', cast(M.pm)), 1);
  refused('pm', `update org_meetings set quorum_pct = 1 where id = '${mt}'`, /terms of a vote/);
  refused('service', `delete from org_meetings where id = '${mt}'`, /is kept/);
  assert.equal(act('pm', `update org_meetings set status = 'closed' where id = '${mt}'`), 1);
  assert.equal(
    db(`select kind, yes, passed from org_vote_results where meeting_id = '${mt}'`),
    'meeting|1|t',
  );
  refused(
    'service',
    `update org_meeting_votes set vote = 'pass' where meeting_id = '${mt}'`,
    /not open/,
  );
});

test('research: the database keeps every version in full, whoever makes the change', (t) => {
  if (need(t)) return;
  const n = id(40);
  /* The app as it is: its own copy first, then the change. */
  db(
    `${actor('analyst')} insert into org_research_versions (note_id, org_id, version, title, body, edited_by) values ('${n}', '${ONE}', 1, 'forged', 'forged', '${P.analyst}');`,
  );
  assert.equal(
    act(
      'analyst',
      `update org_research_notes set body = 'two', citations = 'S', version = 2 where id = '${n}'`,
    ),
    1,
  );
  assert.equal(act('service', `update org_research_notes set ticker = 'AAA' where id = '${n}'`), 1);
  assert.equal(
    db(
      `select version, title, body, status, author_id = '${P.analyst}', jsonb_array_length(attachments) from org_research_versions where note_id = '${n}' order by 1`,
    ),
    '1|Approved|one|published|t|1\n2|Approved|two|published|t|1',
  );
  assert.equal(db(`select version from org_research_notes where id = '${n}'`), '3');
  for (const stmt of [
    `update org_research_versions set body = 'x'`,
    'delete from org_research_versions',
  ])
    assert.equal(could('service', stmt), 0);
  assert.equal(could('pm', `update org_research_notes set body = 'x' where id = '${n}'`), 0);
  assert.equal(could('pm', `update org_research_notes set pinned = true where id = '${n}'`), 1);
  assert.equal(
    could(
      'analyst',
      `insert into org_research_notes (org_id, author_id, title, body) values ('${ONE}', '${P.analyst}', 't', 'b')`,
    ),
    0,
    'published by default',
  );
  assert.equal(
    act(
      'analyst',
      `insert into org_research_notes (org_id, author_id, title, body, status) values ('${ONE}', '${P.analyst}', 't', 'b', 'draft')`,
    ),
    1,
  );
  assert.equal(
    act('service', `update org_research_notes set status = 'published' where title = 't'`),
    1,
    'the app publishes after its checks',
  );
  assert.equal(act('pm', `update org_research_notes set status = 'archived' where id = '${n}'`), 1);
  refused('service', `update org_research_notes set body = 'x' where id = '${n}'`, /not edited/);
  refused(
    'service',
    `update org_research_notes set status = 'published' where id = '${n}'`,
    /back to draft/,
  );
});

test('files: read with the document, attached by the uploader, kept with approved work', (t) => {
  if (need(t)) return;
  const f = (n) => `storage.objects where id = '${id(n)}'`;
  assert.deepEqual(
    [
      reads('analyst', f(51)),
      reads('pm', f(51)),
      reads('interviewer', f(50)),
      reads('former', f(50)),
      reads('execTwo', f(50)),
    ],
    [1, 0, 1, 0, 0],
  );
  assert.equal(could('analyst', `delete from ${f(50)}`), 0, 'evidence of approved research');
  assert.equal(could('executive', `delete from ${f(50)}`), 0);
  assert.equal(could('analyst', `delete from ${f(52)}`), 1, 'a loose file by its uploader');
  assert.equal(
    could('analyst', `delete from org_research_attachments where id = '${id(55)}'`),
    1,
    'a draft',
  );
  refused('service', `delete from org_research_attachments where id = '${id(54)}'`, /are kept/);
  const attach = (name, by, note = id(41)) =>
    `insert into org_research_attachments (note_id, org_id, file_name, storage_path, uploaded_by) values ('${note}', '${ONE}', 'x', '${name}', '${by}')`;
  assert.equal(could('pm', attach(`${ONE}/research/private.pdf`, P.pm)), 0);
  assert.equal(could('analyst', attach(`${TWO}/research/loose.pdf`, P.analyst)), 0);
  assert.equal(could('analyst', attach(`${ONE}/research/loose.pdf`, P.analyst)), 1);
});

test('recruiting: closed to direct requests, and the server records only real assignments', (t) => {
  if (need(t)) return;
  for (const who of ['executive', 'pm', 'analyst', 'interviewer'])
    for (const x of [
      'org_applicants',
      'org_applicant_scores',
      'org_applicant_interviewers',
      'org_application_forms',
    ])
      assert.equal(reads(who, x), 0, `${who} ${x}`);
  const assign = (a, m, by, org = ONE) =>
    `insert into org_applicant_interviewers (applicant_id, member_id, org_id, assigned_by) values ('${a}', '${m}', '${org}', '${by}')`;
  for (const [a, m, by, org] of [
    [id(60), M.interviewer, M.pm],
    [id(60), M.execTwo, M.executive],
    [id(62), M.interviewer, M.executive],
    [id(62), M.interviewer, M.executive, TWO],
    [id(60), M.former, M.executive],
  ])
    assert.equal(could('service', assign(a, m, by, org)), 0);
  assert.equal(act('service', assign(id(60), M.interviewer, M.executive)), 1);
  const score = (a, m, c = 'x', done = 'null') =>
    `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, criterion, score, submitted_at) values ('${ONE}', '${a}', '${m}', '${c}', 4, ${done}) on conflict (applicant_id, interviewer_id, criterion) do update set score = 5, submitted_at = excluded.submitted_at`;
  assert.equal(
    could('service', score(id(61), M.interviewer)),
    0,
    'an applicant they were not assigned',
  );
  assert.equal(act('service', score(id(60), M.interviewer)), 1);
  refused(
    'service',
    `update org_applicant_scores set interviewer_id = '${M.executive}'`,
    /stays with its interviewer/,
  );
  assert.equal(act('service', score(id(60), M.interviewer, 'x', 'now()')), 1, 'submitted');
  refused('service', score(id(60), M.interviewer), /final/);
  refused('service', 'delete from org_applicant_scores', /is kept/);
  db(`update org_members set is_active = false where id = '${M.interviewer}'`);
  refused('service', score(id(60), M.interviewer, 'y'), /assigned interviewer/);
  db(`update org_members set is_active = true where id = '${M.interviewer}'`);
});

test('SQL 7: journals, council research, and what a public link may show', (t) => {
  if (need(t)) return;
  act(
    'personal',
    `insert into user_trades (user_id, ticker, entry_price) values ('${P.personal}', 'AAA', 1)`,
  );
  act(
    'personal',
    `insert into profile_trade_notes (user_id, ticker, body) values ('${P.personal}', 'AAA', 'mine')`,
  );
  for (const who of ['visitor', 'analyst', 'partner', 'owner', 'adminNoMfa'])
    assert.deepEqual([reads(who, 'user_trades'), reads(who, 'profile_trade_notes')], [0, 0], who);
  assert.equal(reads('personal', 'user_trades'), 1);
  db(`update profiles set privacy_show_trades = true where id = '${P.personal}'`);
  assert.equal(reads('analyst', 'user_trades'), 1, 'published on purpose');
  db(`update profiles set is_disabled = true where id = '${P.personal}'`);
  assert.equal(reads('analyst', 'user_trades'), 0, 'not from a locked account');
  db(
    `update profiles set is_disabled = false, privacy_show_trades = false where id = '${P.personal}'`,
  );

  /* Leaving a council ends access to what was made in it, and to what was saved from it. */
  assert.deepEqual(
    [reads('former', 'sonar_research_runs'), reads('former', 'sonar_queries')],
    [1, 1],
  );
  assert.equal(
    db(`${actor('former')} select string_agg(title, ',' order by title) from sonar_saved_research`)
      .split('\n')
      .pop(),
    'own',
    'nothing that cannot be placed',
  );
  assert.equal(reads('analyst', 'sonar_research_runs'), 1);
  assert.equal(
    db(
      `${actor('personal')} select sonar_run_readable('${id(74)}'), sonar_run_readable('${id(999)}'), sonar_run_readable('${id(79)}')`,
    )
      .split('\n')
      .pop(),
    't|f|f',
  );
  act(
    'service',
    `insert into sonar_research_runs (id, user_id, status, parent_run_id) values ('${id(90)}', '${P.former}', 'complete', '${id(72)}')`,
  );
  assert.equal(
    db(`select org_id from sonar_research_runs where id = '${id(90)}'`),
    ONE,
    'a follow-up stays in the council',
  );
  refused(
    'service',
    `update sonar_research_runs set org_id = null where id = '${id(72)}'`,
    /stays in its council/,
  );

  const T = (c) => c.repeat(64);
  const save = (who, run, token = null) =>
    `insert into sonar_saved_research (user_id, kind, question, title, run_id, snapshot, share_token) values ('${P[who]}', 'research', 'q', 't', '${run}', '{"headline":"h","sources":[{"name":"SEC","url":null,"secret":1}],"holdings":[{"t":"AAA"}],"panels":{"portfolio":1}}', ${token ? `'${token}'` : 'null'})`;
  for (const [who, run, why] of [
    ['personal', id(75), 'own portfolio'],
    ['personal', id(76), 'no provenance'],
    ['personal', id(77), 'a file'],
    ['partner', id(78), 'a partner'],
    ['analyst', id(79), 'a council member'],
    ['personal', id(73), "someone else's run"],
    ['personal', id(999), 'no run'],
  ]) {
    assert.equal(could(who, save(who, run, T('a'))), 0, `cannot share: ${why}`);
    assert.equal(could('service', save(who, run, T('a'))), 0, `nor can the server: ${why}`);
  }
  assert.equal(
    could(
      'personal',
      `update sonar_saved_research set share_token = '${T('a')}' where id = '${id(82)}'`,
    ),
    0,
    'a quick answer with no run',
  );
  assert.equal(act('personal', save('personal', id(74), T('b'))), 1);
  const open = (c) =>
    db(`${actor('visitor')} select snapshot from sonar_shared_research('${T(c)}')`)
      .split('\n')
      .filter((l) => l.startsWith('{'))
      .join('');
  assert.deepEqual(
    JSON.parse(open('b')),
    { headline: 'h', sources: [{ name: 'SEC' }] },
    'only the public fields',
  );
  assert.equal(
    could(
      'personal',
      `update sonar_saved_research set snapshot = '{}' where share_token = '${T('b')}'`,
    ),
    0,
    'not changed after sharing',
  );
  act(
    'personal',
    `update sonar_saved_research set shared_at = now() + interval '1 year' where share_token = '${T('b')}'`,
  );
  assert.equal(
    db(
      `select shared_at < now() + interval '1 minute' from sonar_saved_research where share_token = '${T('b')}'`,
    ),
    't',
    'a link is not extended',
  );
  const age = (d) =>
    db(
      `alter table sonar_saved_research disable trigger sonar_share_guard; update sonar_saved_research set shared_at = now() - interval '${d} days' where share_token = '${T('b')}'; alter table sonar_saved_research enable trigger sonar_share_guard`,
    );
  age(89);
  assert.notEqual(open('b'), '');
  age(91);
  assert.equal(open('b'), '', 'expired');
  act(
    'personal',
    `update sonar_saved_research set share_token = '${T('c')}' where share_token = '${T('b')}'`,
  );
  assert.deepEqual([open('b'), open('c') !== ''], ['', true], 'a new link; the old one is dead');
  db(`delete from sonar_research_runs where id = '${id(74)}'`);
  assert.equal(open('c'), '', 'the research behind it is gone');
});

test('SQL 7: a password alone reads nothing private when the account has a second step', (t) => {
  if (need(t)) return;
  db(
    `insert into auth.mfa_factors (user_id, status) values ('${P.pm}', 'verified'), ('${P.analyst}', 'unverified')`,
  );
  for (const x of ['org_pitches', 'org_research_notes', 'org_meetings', 'storage.objects']) {
    assert.equal(reads('pm', x), 0, `${x} with a password only`);
    assert.ok(reads('pm', x, 'aal2') > 0, `${x} with the code`);
  }
  assert.equal(reads('pm', 'org_members'), 1, 'only their own seat, which the sign-in page needs');
  assert.equal(
    could('pm', `update org_pitches set position_size_pct = 1 where id = '${id(23)}'`),
    0,
  );
  assert.ok(reads('analyst', 'org_pitches') > 0, 'an unfinished enrolment changes nothing');
  assert.equal(reads('adminMfa', 'profiles'), 1, 'own profile, for the sign-in page');
  const plan = db(`${actor('pm', 'aal2')} explain select * from org_pitches`);
  assert.match(plan, /InitPlan/, 'asked once per query, not once per row');
});

test('SQL 8: a Super Admin who can sign in always remains, also all at once', async (t) => {
  if (need(t)) return;
  const [A, B] = [P.owner, user(16)];
  for (const s of ['delete from admin_users', 'truncate admin_users'])
    assert.throws(() => db(`${actor('service')} ${s}`), /permission denied/);
  assert.throws(() => db('truncate admin_users'), /status to revoked/, 'not even by hand');
  const ways = (w) => [
    `update admin_users set status = 'revoked' where user_id = '${w}'`,
    `update admin_users set role = 'administrator' where user_id = '${w}'`,
    `update profiles set is_disabled = true where id = '${w}'`,
    `update profiles set deleted_at = now() where id = '${w}'`,
    `update auth.users set banned_until = now() + interval '1 day' where id = '${w}'`,
    `update auth.users set deleted_at = now() where id = '${w}'`,
  ];
  for (const w of ways(A))
    assert.throws(() => db(w), /at least one Super Admin|last Super Admin/, w);
  assert.throws(() => db(`delete from auth.users where id = '${A}'`), /foreign key/);
  db(`insert into admin_users (user_id, role) values ('${B}', 'super_admin')`);
  for (let i = 0; i < 6; i++) {
    const r = await pg.parallel([ways(A)[i], ways(B)[(i + 2) % 6]]);
    assert.equal(r.filter((x) => x.code === 0).length, 1, `round ${i}: ${r.map((x) => x.err)}`);
    assert.equal(db('select usable_super_admins(null)'), '1');
    db(
      `update auth.users set banned_until = null, deleted_at = null where id in ('${A}', '${B}'); update profiles set is_disabled = false, deleted_at = null where id in ('${A}', '${B}'); update admin_users set role = 'super_admin', status = 'active' where user_id in ('${A}', '${B}')`,
    );
  }
  /* A person who is not an administrator is locked and banned as before. */
  db(
    `update auth.users set banned_until = now() + interval '1 day' where id = '${P.personal}'; update auth.users set banned_until = null where id = '${P.personal}'`,
  );
  /* A role changed by hand, and a second step removed, are in the log. */
  assert.ok(
    Number(
      db(
        `select count(*) from security_audit_log where event_type = 'admin_role_row_changed' and target_id = '${B}'`,
      ),
    ) > 0,
  );
  db(`delete from auth.mfa_factors where user_id = '${P.adminMfa}'`);
  assert.equal(
    db(
      `select count(*) from security_audit_log where event_type = 'admin_second_step_removed' and target_id = '${P.adminMfa}'`,
    ),
    '1',
  );
  /* The log stays closed, and an account that appears in it can still be deleted. */
  db(`insert into security_audit_log (event_type, actor_id) values ('x', '${user(39)}')`);
  assert.throws(
    () => db(`update security_audit_log set actor_id = null where event_type = 'x'`),
    /append-only/,
  );
  db(`delete from auth.users where id = '${user(39)}'`);
  assert.equal(db(`select actor_id is null from security_audit_log where event_type = 'x'`), 't');
  assert.equal(could('visitor', 'delete from country_dimension_scores'), 0);
});

test('new functions: owned by the owner, fixed search path, closed unless a rule needs them', (t) => {
  if (need(t)) return;
  const wide =
    db(`select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
    and (p.proname ~ '^(org_.*(guard|close|total|keep)|council_gone|is_active_member|pitch_ballots|meeting_quorum|is_recruiter|usable_super|super_admin_lock|admin_change|sonar_run_(scope|guard)|sonar_share_guard|needs_latest)')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or p.proconfig is null or p.proowner <> 'postgres'::regrole)`);
  assert.equal(wide, '', `open functions: ${wide}`);
});

test('the emergency step in the guide leaves the rule on for everyone else', async (t) => {
  if (need(t)) return;
  const guide = blocks('6_COUNCIL_GOVERNANCE', 'If something breaks')[0];
  assert.match(guide, /^begin;[\s\S]*disable trigger[\s\S]*enable trigger[\s\S]*commit;/);
  db(guide);
  assert.match(db(blocks('6_COUNCIL_GOVERNANCE', 'Check')[0]), /^16\n/);
});

test('running on a busy database: waits three seconds, then stops with nothing half done', async (t) => {
  if (need(t)) return;
  const before = db('select count(*) from pg_trigger');
  const holder = pg.parallel([
    'begin; update org_pitches set updated_at = now(); select pg_sleep(5); rollback;',
  ]);
  await new Promise((r) => setTimeout(r, 500));
  const s = performance.now();
  assert.throws(() => db(blocks('6_COUNCIL_GOVERNANCE', 'Run')[0]), /lock timeout/);
  assert.ok(performance.now() - s < 4500);
  await holder;
  assert.equal(db('select count(*) from pg_trigger'), before);
  db(blocks('6_COUNCIL_GOVERNANCE', 'Run')[0]);
});

test('leaving for good: a member account, then a whole council with all its records', (t) => {
  if (need(t)) return;
  const kept = db(`select yes, no from org_vote_results where pitch_id = '${id(120)}'`);
  db(`delete from auth.users where id = '${user(22)}'`);
  assert.equal(
    db(`select yes, no from org_vote_results where pitch_id = '${id(120)}'`),
    kept,
    'the outcome stays when a voter leaves',
  );
  db(`delete from organizations where id = '${ONE}'`);
  for (const x of [
    'org_pitches',
    'org_pitch_votes',
    'org_vote_results',
    'org_research_notes',
    'org_research_versions',
    'org_applicants',
    'org_members',
    'sonar_research_runs',
    'sonar_queries',
  ])
    assert.equal(
      db(`select count(*) from ${x} where to_jsonb(${x}) ->> 'org_id' = '${ONE}'`),
      '0',
      x,
    );
  assert.equal(
    db(
      "select count(*) from sonar_research_runs where org_id is null and id in ('" +
        [id(72), id(79), id(90)].join("','") +
        "')",
    ),
    '0',
    'council research did not become personal',
  );
});
