#!/usr/bin/env node
/* The proposed security SQL (docs/security/sql), run exactly as written on a throwaway LOCAL
   Postgres, on top of a copy of the live council rules. Each gap is shown open first, then
   closed, and ordinary work still works. Nothing here can reach a real database. Skips when no
   Postgres is installed. Usage: npm run test:security-db */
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
const OWNER = 'ab8ba1cb-3ea7-4c9f-835e-a9665eb9be75';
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
    `insert into organizations (id, name) values ('a0000000-0000-0000-0000-000000000001', 'Ezana Test University Investment Council')`,
  );
  pg.sql(first);
  pg.sql(first);
  assert.equal(
    pg.sql(`select org_id, role, is_active from org_members where user_id = '${OWNER}'`),
    'a0000000-0000-0000-0000-000000000001|executive|t',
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

/* ── SQL 6 to 8: a second council with the same roles, and what each person may do ─────────── */
const [PM1, EXEC2, PM2, AN2, BOTH] = ['a1', 'a2', 'a3', 'a4', 'a5'].map(
  (c) => `${c.repeat(4)}-${c.repeat(2)}-4${c}0-8${c}0-${c.repeat(6)}`,
);
const id = (n) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
const fails = (stmt, re) => assert.throws(() => pg.sql(stmt), re);
/** What changed for the person, or why it was refused. Rolled back either way. */
const tries = (who, stmt) => {
  try {
    const out = as(who, `begin; with x as (${stmt} returning 1) select count(*) from x; rollback;`);
    return Number(
      out
        .split('\n')
        .filter((l) => /^\d+$/.test(l))
        .pop() || 0,
    );
  } catch (e) {
    if (/syntax error|does not exist/.test(e.message)) throw e;
    return 0;
  }
};
const ATTEMPTS = () => [
  [
    'a PM changes a reporting line',
    PM1,
    `update org_members set reports_to = '${m(1)}' where id = '${m(2)}'`,
  ],
  ['a PM changes a title', PM1, `update org_members set title = 'President' where id = '${m(2)}'`],
  [
    'a PM gives a permission',
    PM1,
    `insert into org_member_permissions (org_member_id, permission_key, granted_by) values ('${m(2)}', 'view_analytics', '${id(1)}')`,
  ],
  [
    'a PM rewrites a note',
    PM1,
    `update org_research_notes set body = 'mine now' where id = '${u('f')}'`,
  ],
  ['a PM deletes approved research', PM1, `delete from org_research_notes where id = '${id(20)}'`],
  [
    'an author edits approved research with no copy kept',
    ANALYST,
    `update org_research_notes set body = 'new' where id = '${id(20)}'`,
  ],
  ['a PM rewrites a pitch', PM1, `update org_pitches set thesis_full = 'x' where id = '${u('8')}'`],
  [
    'a PM writes vote totals',
    PM1,
    `update org_pitches set vote_yes_count = 99 where id = '${u('8')}'`,
  ],
  [
    'a saved version is edited',
    ANALYST,
    `update org_research_versions set body = 'x' where id = '${id(21)}'`,
  ],
  [
    'a saved version is deleted',
    ANALYST,
    `delete from org_research_versions where id = '${id(21)}'`,
  ],
  [
    'a vote after the meeting closed',
    PM1,
    `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${id(30)}', '${ORG1}', '${id(1)}', 'buy')`,
  ],
  [
    'an analyst votes in the committee',
    ANALYST,
    `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${id(31)}', '${ORG1}', '${m(2)}', 'buy')`,
  ],
  [
    'a closed meeting is opened again',
    PM1,
    `update org_meetings set status = 'live' where id = '${id(30)}'`,
  ],
  [
    'a blind ballot is opened mid-vote',
    PM1,
    `update org_ic_meetings set ballot_type = 'open' where id = '${id(32)}'`,
  ],
  [
    'a pitch vote outside voting',
    PM1,
    `insert into org_pitch_votes (pitch_id, voter_member_id, vote) values ('${u('8')}', '${id(1)}', 'yes')`,
  ],
  ["another member's file is deleted", PM1, `delete from storage.objects where id = '${id(40)}'`],
  [
    'a file is replaced',
    PM1,
    `update storage.objects set name = '${ORG1}/research/z.pdf' where id = '${id(40)}'`,
  ],
  [
    "an approved note's file is deleted",
    ANALYST,
    `delete from storage.objects where id = '${id(41)}'`,
  ],
  [
    'an unassigned member scores an applicant',
    ANALYST,
    `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, score) values ('${ORG1}', '${id(50)}', '${m(2)}', 5)`,
  ],
  [
    'a manager scores as someone else',
    PM1,
    `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, score) values ('${ORG1}', '${id(50)}', '${m(2)}', 5)`,
  ],
  [
    'a member of two councils moves a record',
    BOTH,
    `update org_tasks set org_id = '${ORG2}' where id = '${id(60)}'`,
  ],
];

test('SQL 6, before: every governance gap is real', (t) => {
  if (need(t)) return;
  pg.sql(at('./lib/live-council-schema-2.sql'));
  pg.sql(blocks('4_DATABASE_RULES')['Expected effect'][0]);
  pg.sql(`
    insert into auth.users (id, email_confirmed_at) select x::uuid, now() from unnest(array['${[PM1, EXEC2, PM2, AN2, BOTH].join("','")}']) x on conflict do nothing;
    insert into org_members (id, user_id, org_id, role, is_active) values
      ('${id(1)}', '${PM1}', '${ORG1}', 'portfolio_manager', true), ('${id(2)}', '${EXEC2}', '${ORG2}', 'executive', true),
      ('${id(3)}', '${PM2}', '${ORG2}', 'portfolio_manager', true), ('${id(4)}', '${AN2}', '${ORG2}', 'analyst', true),
      ('${id(5)}', '${BOTH}', '${ORG1}', 'analyst', true), ('${id(6)}', '${BOTH}', '${ORG2}', 'analyst', true);
    update org_members set reports_to = '${id(1)}' where id = '${m(2)}';
    update org_research_notes set status = 'draft', version = 1, body = 'text' where id = '${u('f')}';
    insert into org_research_notes (id, org_id, author_id, title, visibility, status, version, body) values ('${id(20)}', '${ORG1}', '${ANALYST}', 'Approved', 'org', 'published', 1, 'one');
    insert into org_research_versions (id, note_id, org_id, edited_by, title, body, version) values ('${id(21)}', '${id(20)}', '${ORG1}', '${ANALYST}', 'Older', 'zero', 0);
    insert into org_meetings (id, org_id, category, status, quorum_pct) values ('${id(30)}', '${ORG1}', 'ic', 'closed', 50), ('${id(31)}', '${ORG1}', 'ic', 'live', 50);
    insert into org_ic_meetings (id, org_id, status, ballot_type) values ('${id(32)}', '${ORG1}', 'in_session', 'blind');
    insert into org_pitches (id, org_id, ticker, analyst_member_id, stage, ic_meeting_id) values ('${id(33)}', '${ORG1}', 'BBB', '${m(2)}', 'ic_vote', '${id(32)}');
    insert into org_pitch_votes (pitch_id, voter_member_id, vote) values ('${id(33)}', '${m(1)}', 'yes');
    insert into storage.objects (id, bucket_id, name, owner_id) values
      ('${id(40)}', 'org-uploads', '${ORG1}/research/a.pdf', '${ANALYST}'), ('${id(41)}', 'org-uploads', '${ORG1}/research/b.pdf', '${ANALYST}');
    insert into org_research_attachments (note_id, org_id, file_name, uploaded_by, storage_path) values ('${id(20)}', '${ORG1}', 'b.pdf', '${ANALYST}', '${ORG1}/research/b.pdf');
    insert into org_applicants (id, org_id, full_name) values ('${id(50)}', '${ORG1}', 'Candidate One'), ('${id(51)}', '${ORG1}', 'Candidate Two');
    insert into org_tasks (id, org_id, assigned_to, title) values ('${id(60)}', '${ORG1}', '${BOTH}', 'x');
  `);
  for (const [what, who, stmt] of ATTEMPTS())
    assert.equal(tries(who, stmt), 1, `open today: ${what}`);
});

test('SQL 6: every gap is closed, run twice, and council work goes on', (t) => {
  if (need(t)) return;
  const sql = blocks('6_COUNCIL_GOVERNANCE').Run[0];
  pg.sql(sql);
  pg.sql(sql);
  for (const [what, who, stmt] of ATTEMPTS()) assert.equal(tries(who, stmt), 0, `closed: ${what}`);

  /* The same roles in the other council, and people outside, reach nothing here. */
  for (const who of [EXEC2, PM2, AN2, LEFT, NOBODY]) {
    for (const table of ['org_pitches', 'org_research_notes', 'org_applicants', 'org_meetings'])
      assert.equal(
        Number(as(who, `select count(*) from ${table} where org_id = '${ORG1}'`).split('\n').pop()),
        0,
      );
    for (const [, , stmt] of ATTEMPTS())
      assert.equal(tries(who, stmt), 0, `${who.slice(0, 4)}: ${stmt}`);
  }

  /* Ordinary work. */
  for (const [what, who, stmt] of [
    [
      'an executive changes a reporting line',
      EXEC,
      `update org_members set reports_to = '${m(1)}', title = 'Lead' where id = '${m(2)}'`,
    ],
    [
      'an executive gives a permission',
      EXEC,
      `insert into org_member_permissions (org_member_id, permission_key, granted_by) values ('${m(2)}', 'view_analytics', '${m(1)}')`,
    ],
    ['a PM pins a note', PM1, `update org_research_notes set pinned = true where id = '${id(20)}'`],
    [
      'a PM approves a note',
      PM1,
      `update org_research_notes set status = 'published' where id = '${u('f')}'`,
    ],
    [
      'an author edits a draft',
      ANALYST,
      `update org_research_notes set body = 'better' where id = '${u('f')}'`,
    ],
    ['an author deletes a draft', ANALYST, `delete from org_research_notes where id = '${u('f')}'`],
    [
      'a PM archives approved research',
      PM1,
      `update org_research_notes set status = 'archived' where id = '${id(20)}'`,
    ],
    [
      'a PM votes while voting is open',
      PM1,
      `insert into org_meeting_votes (meeting_id, org_id, voter_member_id, vote) values ('${id(31)}', '${ORG1}', '${id(1)}', 'buy')`,
    ],
    [
      'a pitch vote while voting is open',
      PM1,
      `insert into org_pitch_votes (pitch_id, voter_member_id, vote) values ('${id(33)}', '${id(1)}', 'no')`,
    ],
    [
      'the uploader removes their file',
      ANALYST,
      `delete from storage.objects where id = '${id(40)}'`,
    ],
    ['an executive removes a file', EXEC, `delete from storage.objects where id = '${id(40)}'`],
    [
      'a manager scores as themselves',
      PM1,
      `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, score) values ('${ORG1}', '${id(50)}', '${id(1)}', 4)`,
    ],
    [
      'the author changes their pitch',
      ANALYST,
      `update org_pitches set thesis_full = 'x' where id = '${u('8')}'`,
    ],
  ])
    assert.equal(tries(who, stmt), 1, `still works: ${what}`);

  /* Approved research can be revised once the old text is kept. */
  as(
    ANALYST,
    `insert into org_research_versions (note_id, org_id, edited_by, title, body, version) values ('${id(20)}', '${ORG1}', '${ANALYST}', 'Approved', 'one', 1);
     update org_research_notes set body = 'two', version = 2 where id = '${id(20)}';`,
  );
  /* An assigned interviewer scores that applicant and no other, and never reads the raw row. */
  pg.sql(
    `insert into org_applicant_interviewers (applicant_id, member_id, org_id) values ('${id(50)}', '${m(2)}', '${ORG1}')`,
  );
  const score = (a) =>
    `insert into org_applicant_scores (org_id, applicant_id, interviewer_id, score) values ('${ORG1}', '${a}', '${m(2)}', 5)`;
  assert.deepEqual([tries(ANALYST, score(id(50))), tries(ANALYST, score(id(51)))], [1, 0]);
  assert.equal(count(ANALYST, 'org_applicants'), 0);
  assert.equal(count(ANALYST, 'org_applicant_interviewers'), 1);
  assert.equal(count(AN2, 'org_applicant_interviewers'), 0);

  /* The last executive stays, whoever asks, one at a time or both at once. */
  fails(
    `update org_members set is_active = false where id = '${m(1)}'`,
    /at least one active executive/,
  );
  fails(
    `update org_members set role = 'analyst' where org_id = '${ORG2}'`,
    /at least one active executive/,
  );
  pg.sql(
    `update org_members set role = 'analyst' where id = '${id(2)}'; update org_members set role = 'executive' where id = '${id(2)}'`,
  );
});

test('SQL 7: journals private, council research ends with membership, second step enforced', (t) => {
  if (need(t)) return;
  const run = blocks('7_PRIVATE_BY_DEFAULT').Run[0];
  fails(run, /Journals exist/);
  pg.sql('rollback; delete from user_trades');
  pg.sql(`
    insert into profiles (id) values ('${NOBODY}'), ('${LEFT}'), ('${ANALYST}'), ('${OWNER}'), ('${EXEC}') on conflict do nothing;
    insert into sonar_research_runs (id, user_id, org_id) values ('${id(70)}', '${LEFT}', '${ORG1}'), ('${id(71)}', '${LEFT}', null), ('${id(72)}', '${ANALYST}', '${ORG1}');
    insert into sonar_saved_research (user_id, title, run_id) values ('${LEFT}', 'council', '${id(70)}'), ('${LEFT}', 'own', '${id(71)}');
    insert into sonar_saved_research (user_id, title, share_token, shared_at) values ('${NOBODY}', 'old', '${'a'.repeat(64)}', now() - interval '91 days'), ('${NOBODY}', 'new', '${'b'.repeat(64)}', now());`);
  assert.equal(
    count(LEFT, 'sonar_research_runs'),
    2,
    'before: a former member still reads council research',
  );
  pg.sql(run);
  pg.sql(run);
  pg.sql(`insert into user_trades (user_id, ticker) values ('${NOBODY}', 'AAA')`);
  assert.deepEqual([count(ANALYST, 'user_trades'), count(NOBODY, 'user_trades')], [0, 1]);
  as(NOBODY, 'select 1');
  pg.sql(`update profiles set privacy_show_trades = true where id = '${NOBODY}'`);
  assert.equal(count(ANALYST, 'user_trades'), 1, 'published on purpose');
  assert.deepEqual(
    [
      count(LEFT, 'sonar_research_runs'),
      count(LEFT, "sonar_saved_research where title in ('council','own')"),
    ],
    [1, 1],
  );
  assert.equal(count(ANALYST, 'sonar_research_runs'), 1);
  const shared = (c) => pg.sql(`select count(*) from sonar_shared_research('${c.repeat(64)}')`);
  assert.deepEqual([shared('a'), shared('b')], ['0', '1']);

  /* A password-only session of an account with a second step reads nothing private. */
  pg.sql(`insert into auth.mfa_factors (user_id, status) values ('${NOBODY}', 'verified')`);
  assert.equal(count(NOBODY, 'user_trades'), 0);
  const stepped = pg.sql(
    `set role authenticated; set request.jwt.claims = '${JSON.stringify({ sub: NOBODY, role: 'authenticated', aal: 'aal2' })}'; select count(*) from user_trades`,
  );
  assert.equal(stepped.split('\n').pop(), '1');
  assert.equal(count(ANALYST, 'org_pitches'), 2, 'an account without a second step is unaffected');
});

test('SQL 8: a usable Super Admin always remains', (t) => {
  if (need(t)) return;
  pg.sql('drop table if exists admin_users cascade');
  const s1 = blocks('1_ADMIN_ROLES');
  pg.sql(s1['Step 1. Create the table'][0]);
  pg.sql(s1['Step 2. Make the owner the Super Admin'][0]);
  const run = blocks('8_ADMIN_HARDENING').Run[0];
  pg.sql(run);
  pg.sql(run);
  const service = (stmt) => pg.sql(`set role service_role; ${stmt}`);
  for (const stmt of ['delete from admin_users', 'truncate admin_users'])
    assert.throws(() => service(stmt), /permission denied/);
  const lock = (who, on = true) =>
    service(`update profiles set is_disabled = ${on} where id = '${who}'`);
  assert.throws(() => lock(OWNER), /last Super Admin/);
  pg.sql(`insert into admin_users (user_id, role) values ('${EXEC}', 'super_admin')`);
  lock(EXEC);
  /* Two Super Admins on paper, one of them locked: the other can be neither ended nor locked. */
  assert.throws(
    () => service(`update admin_users set status = 'revoked' where user_id = '${OWNER}'`),
    /at least one Super Admin/,
  );
  assert.throws(() => lock(OWNER), /last Super Admin/);
  lock(EXEC, false);
  assert.throws(
    () => service(`update admin_users set status = 'revoked'`),
    /at least one Super Admin/,
  );
  lock(OWNER);
  assert.throws(() => lock(EXEC), /last Super Admin/);
  lock(OWNER, false);
  assert.throws(
    () => service(`update admin_users set user_id = '${NOBODY}' where user_id = '${EXEC}'`),
    /stays with its account/,
  );
});
