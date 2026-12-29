#!/usr/bin/env node
/* The proposed security SQL (docs/security/sql), run exactly as written on a throwaway LOCAL
   Postgres, on top of a copy of the live council rules. Each gap is shown open first, then
   closed, and ordinary work still works. Nothing here can reach a real database. Skips when no
   Postgres is installed. SQL 6 to 8 are in
   check-security-db-final.mjs. Usage: npm run test:security-db */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIVE_P1, MIGRATIONS } from './lib/live-schema.mjs';
import { startPg } from './lib/pg-harness.mjs';

const at = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
/** The SQL blocks under a heading of a proposal, as the owner would paste them. */
const blocks = (file) => {
  const out = {};
  let head = '';
  for (const m of at(`../docs/security/sql/${file}.md`).matchAll(
    /^## (.+)$|```sql\n([\s\S]*?)```/gm,
  ))
    if (m[1]) head = m[1];
    else (out[head] ||= []).push(m[2]);
  return out;
};
const u = (c) => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const [EXEC, ANALYST, LEFT, OTHER, NOBODY] = ['a', 'b', 'c', 'd', 'e'].map(u);
const [ORG1, ORG2] = [u('1'), u('2')];
const OWNER = '00000000-0000-4000-8000-000000000901';
const m = (n) => `00000000-0000-4000-8000-00000000000${n}`; /* 1 exec, 2 analyst, 3 left, 4 other */

let pg = null;
test.before(async () => {
  pg = await startPg({ migrations: MIGRATIONS, extraSchema: LIVE_P1 });
  if (!pg) return;
  pg.sql(at('./lib/live-council-schema.sql'));
  pg.sql(`
    alter table auth.users add column if not exists email_confirmed_at timestamptz;
    alter table auth.users add column if not exists banned_until timestamptz;
    insert into auth.users (id, email_confirmed_at) select x::uuid, now() from unnest(array['${[EXEC, ANALYST, LEFT, OTHER, NOBODY, OWNER].join("','")}']) x on conflict do nothing;
    insert into organizations (id, name) values ('${ORG1}', 'One'), ('${ORG2}', 'Two');
    insert into org_members (id, user_id, org_id, role, is_active) values
      ('${m(1)}', '${EXEC}', '${ORG1}', 'executive', true), ('${m(2)}', '${ANALYST}', '${ORG1}', 'analyst', true),
      ('${m(3)}', '${LEFT}', '${ORG1}', 'analyst', false), ('${m(4)}', '${OTHER}', '${ORG2}', 'executive', true);
    insert into org_assignments (id, org_id, assigned_to, title) values ('${u('6')}', '${ORG1}', '${LEFT}', 'Memo'), ('${u('5')}', '${ORG1}', '${ANALYST}', 'Model');
    insert into org_tasks (org_id, assigned_to, title) values ('${ORG1}', '${LEFT}', 'Call the CFO');
    insert into org_meetings (id, org_id, status) values ('${u('7')}', '${ORG1}', 'open'), ('${u('9')}', '${ORG2}', 'open');
    insert into org_pitches (id, org_id, ticker, analyst_member_id) values ('${u('8')}', '${ORG1}', 'AAA', '${m(2)}');
    insert into org_research_notes (id, org_id, author_id, title, visibility) values ('${u('f')}', '${ORG1}', '${ANALYST}', 'Note', 'org');
    insert into user_trades (user_id, ticker, notes) values ('${NOBODY}', 'AAA', 'private');
  `);
});
test.after(() => pg?.stop());
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));

const as = (user, stmt) =>
  pg.sql(
    `set role ${user ? 'authenticated' : 'anon'}; set request.jwt.claims = '${JSON.stringify(user ? { sub: user, role: 'authenticated' } : { role: 'anon' })}'; ${stmt}`,
  );
const count = (user, table) => Number(as(user, `select count(*) from ${table}`).split('\n').pop());
const refused = (user, stmt, why) =>
  assert.throws(
    () => as(user, stmt),
    /row-level security|permission denied|share research|cannot|Only |stays|closed|never|keeps|copy of the note|not opened/,
    why,
  );

/* What someone outside, or no longer in, council 1 could write directly. */
const INTRUSIONS = [
  [
    OTHER,
    `insert into org_assignment_comments (assignment_id, org_id, author_id, body) values ('${u('5')}', '${ORG1}', '${OTHER}', 'x')`,
  ],
  [
    NOBODY,
    `insert into org_reactions (org_id, user_id, target_type, target_id, emoji) values ('${ORG1}', '${NOBODY}', 'post', '${u('5')}', 'x')`,
  ],
  [
    NOBODY,
    `insert into org_research_versions (note_id, org_id, edited_by, body) values ('${u('f')}', '${ORG1}', '${NOBODY}', 'x')`,
  ],
  [
    LEFT,
    `insert into org_research_comments (note_id, org_id, author_id, body) values ('${u('f')}', '${ORG1}', '${LEFT}', 'x')`,
  ],
  [
    OTHER,
    `insert into org_pitch_votes (pitch_id, voter_member_id, vote) values ('${u('8')}', '${m(4)}', 'yes')`,
  ],
  [
    OTHER,
    `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${u('7')}', '${ORG1}', '${m(4)}', 'yes')`,
  ],
  [
    OTHER,
    `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${u('7')}', '${ORG2}', '${m(4)}', 'yes')`,
  ],
  [
    OTHER,
    `insert into org_pitch_signoff (pitch_id, org_id, member_id, decision) values ('${u('8')}', '${ORG1}', '${m(4)}', 'approve')`,
  ],
  [
    OTHER,
    `insert into org_pitch_discussion_messages (pitch_id, author_member_id, body) values ('${u('8')}', '${m(4)}', 'x')`,
  ],
  [
    OTHER,
    `insert into org_position_flags (org_id, raiser_member_id, recipient_member_id, subject) values ('${ORG1}', '${m(4)}', '${m(1)}', 'x')`,
  ],
  [
    EXEC,
    `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${u('7')}', '${ORG1}', '${m(2)}', 'no')`,
  ],
  [
    ANALYST,
    `insert into sonar_saved_research (user_id, title, share_token) values ('${ANALYST}', 'x', 'tok')`,
  ],
  [NOBODY, `insert into creator_calls (creator_id, ticker) values ('${NOBODY}', 'AAA')`],
];

test('before: each gap is real on a copy of the live rules', (t) => {
  if (need(t)) return;
  assert.equal(count(LEFT, 'org_tasks'), 1, 'someone who left still reads a task');
  assert.equal(count(LEFT, 'org_assignments'), 1);
  assert.equal(count(null, 'user_trades'), 1, 'readable without signing in');
  for (const [who, stmt] of INTRUSIONS) as(who, `begin; ${stmt}; rollback;`);
});

test('SQL 4: every gap is closed, twice over, and council work goes on', (t) => {
  if (need(t)) return;
  const sql = blocks('4_DATABASE_RULES')['Expected effect'][0];
  pg.sql(sql);
  pg.sql(sql);
  for (const table of ['org_tasks', 'org_assignments', 'org_pitches', 'org_research_notes'])
    for (const who of [LEFT, OTHER, NOBODY, null]) {
      if (who === null) assert.equal(count(who, table), 0);
      else assert.equal(count(who, table), 0, `${table} ${who[0]}`);
    }
  refused(null, 'select count(*) from user_trades', 'trades need a sign-in');
  for (const [who, stmt] of INTRUSIONS) refused(who, stmt, stmt);

  /* What members do every day, straight to the database. */
  for (const [who, stmt] of [
    [
      ANALYST,
      `insert into org_assignment_comments (assignment_id, org_id, author_id, body) values ('${u('5')}', '${ORG1}', '${ANALYST}', 'x')`,
    ],
    [
      ANALYST,
      `insert into org_pitch_votes (pitch_id, voter_member_id, vote) values ('${u('8')}', '${m(2)}', 'yes')`,
    ],
    [
      ANALYST,
      `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${u('7')}', '${ORG1}', '${m(2)}', 'yes')`,
    ],
    [ANALYST, `update org_meeting_votes set vote = 'no' where voter_member_id = '${m(2)}'`],
    [
      ANALYST,
      `insert into org_position_flags (org_id, raiser_member_id, recipient_member_id, subject) values ('${ORG1}', '${m(2)}', '${m(1)}', 'x')`,
    ],
    [
      ANALYST,
      `insert into org_reactions (org_id, user_id, target_type, target_id, emoji) values ('${ORG1}', '${ANALYST}', 'post', '${u('5')}', 'x')`,
    ],
    [ANALYST, `insert into sonar_saved_research (user_id, title) values ('${ANALYST}', 'mine')`],
    [ANALYST, `update sonar_saved_research set title = 'renamed'`],
    [
      NOBODY,
      `insert into sonar_saved_research (user_id, title, share_token) values ('${NOBODY}', 'mine', 't2')`,
    ],
    [
      EXEC,
      `insert into org_assignments (org_id, assigned_to, title) values ('${ORG1}', '${ANALYST}', 'New')`,
    ],
  ])
    as(who, stmt);
  assert.equal(count(ANALYST, 'org_assignments'), 2);
  assert.equal(count(EXEC, 'org_assignments'), 3);
  pg.sql(
    `update partners set status = 'active' where false; insert into partners (user_id, status) values ('${OTHER}', 'active')`,
  );
  as(OTHER, `insert into creator_calls (creator_id, ticker) values ('${OTHER}', 'AAA')`);
  as(EXEC, `update org_meeting_votes set vote = 'yes'`);
  assert.equal(
    pg.sql('select vote from org_meeting_votes'),
    'no',
    'an executive cannot change a vote',
  );
});

test('SQL 4: the undo returns to the rules of today', (t) => {
  if (need(t)) return;
  pg.sql(blocks('4_DATABASE_RULES').Undo[0]);
  assert.equal(count(LEFT, 'org_tasks'), 1);
  assert.equal(
    pg.sql(
      `select count(*) from pg_policies where permissive = 'RESTRICTIVE' and tablename like 'org_%'`,
    ),
    '0',
  );
});

test('SQL 1: roles are closed to everyone, and one Super Admin always remains', (t) => {
  if (need(t)) return;
  const s = blocks('1_ADMIN_ROLES');
  const [create, owner] = [
    s['Step 1. Create the table'][0],
    s['Step 2. Make the owner the Super Admin'][0],
  ];
  pg.sql(create);
  pg.sql(create);
  pg.sql(owner);
  pg.sql(owner);
  assert.equal(
    pg.sql('select user_id, role, status from admin_users'),
    `${OWNER}|super_admin|active`,
  );
  for (const who of [OWNER, NOBODY, null])
    for (const stmt of [
      'select * from admin_users',
      `insert into admin_users (user_id, role) values ('${NOBODY}', 'super_admin')`,
      `update admin_users set role = 'staff'`,
    ])
      refused(who, stmt);
  const fails = (stmt, code) => assert.throws(() => pg.sql(stmt), code);
  fails(`update admin_users set status = 'revoked'`, /at least one Super Admin/);
  fails(`update admin_users set role = 'administrator'`, /at least one Super Admin/);
  fails('delete from admin_users', /revoked/);
  fails(`insert into admin_users (user_id, role) values ('${NOBODY}', 'god')`, /check constraint/);
  pg.sql(`insert into admin_users (user_id, role) values ('${EXEC}', 'super_admin')`);
  pg.sql(`update admin_users set status = 'revoked' where user_id = '${OWNER}'`);
  assert.equal(pg.sql(`select count(*) from admin_users where status = 'active'`), '1');
  /* Nothing in the file empties the table: that would leave no administrator at all. */
  assert.ok(
    !Object.values(s)
      .flat()
      .some((x) => /delete from public\.admin_users/.test(x)),
  );
  pg.sql(
    'alter table admin_users disable trigger all; delete from admin_users; alter table admin_users enable trigger all',
  );
  /* An account that is not confirmed, or is banned, is not made an owner. */
  pg.sql(`update auth.users set email_confirmed_at = null where id = '${OWNER}'; ${owner}`);
  assert.equal(pg.sql('select count(*) from admin_users'), '0');
  pg.sql(`update auth.users set email_confirmed_at = now() where id = '${OWNER}'`);
});

test('SQL 2: one membership, in the test council only, once', (t) => {
  if (need(t)) return;
  const s = blocks('2_COUNCIL_MEMBERSHIP');
  const first = Object.values(s)[0][0];
  pg.sql(first);
  assert.equal(
    pg.sql(`select count(*) from org_members where user_id = '${OWNER}'`),
    '0',
    'no such council here',
  );
  pg.sql(
    `insert into organizations (id, name) values ('00000000-0000-4000-8000-000000000902', 'Ezana Test University Investment Council')`,
  );
  pg.sql(first);
  pg.sql(first);
  assert.equal(
    pg.sql(`select org_id, role, is_active from org_members where user_id = '${OWNER}'`),
    '00000000-0000-4000-8000-000000000902|executive|t',
  );
  pg.sql(s.Undo[0]);
  assert.equal(count(OWNER, 'org_pitches'), 0);
});

test('SQL 5: the log cannot be edited, and only old noise is trimmed', (t) => {
  if (need(t)) return;
  pg.sql(`
    create schema if not exists cron;
    create or replace function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
    create table if not exists public.security_audit_log (id uuid primary key default gen_random_uuid(), event_type text not null,
      actor_id uuid, target_id uuid, ip_address text, details jsonb, created_at timestamptz not null default now(), severity text not null default 'info', user_email text, endpoint text);
    grant all on public.security_audit_log to anon, authenticated, service_role;
    insert into security_audit_log (event_type, created_at) values
      ('global_rate_limit_hit', now() - interval '40 days'), ('global_rate_limit_hit', now()),
      ('admin_action', now() - interval '400 days'), ('admin_action', now() - interval '800 days'),
      ('app_context_denied', now() - interval '100 days'), ('account_locked', now() - interval '200 days');`);
  pg.sql(Object.values(blocks('5_SECURITY_LOG'))[0][0]);
  const service = (stmt) => pg.sql(`set role service_role; ${stmt}`);
  service(`insert into security_audit_log (event_type) values ('admin_denied')`);
  for (const stmt of [
    `update security_audit_log set event_type = 'x'`,
    'delete from security_audit_log',
    'truncate security_audit_log',
  ])
    assert.throws(() => service(stmt), /permission denied/);
  assert.throws(() => pg.sql('delete from security_audit_log'), /append-only/);
  refused(NOBODY, 'select * from security_audit_log');
  pg.sql('select public.cleanup_old_security_audit_logs()');
  assert.equal(
    pg.sql('select event_type from security_audit_log order by 1').split('\n').join(','),
    'account_locked,admin_action,admin_denied,global_rate_limit_hit',
  );
  assert.throws(
    () => pg.sql('delete from security_audit_log'),
    /append-only/,
    'locked again afterwards',
  );
});
