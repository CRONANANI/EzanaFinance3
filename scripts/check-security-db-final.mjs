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
import { catalogueSql } from './lib/live-catalogue.mjs';
import { readList } from './protected-resources.mjs';
import { rows } from './staging/seed.mjs';
import { ACCOUNTS } from './app-context/accounts.mjs';
import { pageDigest, publicContentOf, publicPageOf } from '../src/lib/sonar/publication.js';
import { publicSnapshot } from '../src/lib/sonar/workspace.js';
/* SQL 9 and SQL 11 (the count of Sonar's model calls) have their own local database and file: scripts/check-sonar-model-usage.mjs. */
import './check-sonar-model-usage.mjs';
/* So have SQL 10 and SQL 12 (council licences): scripts/check-sonar-entitlement-scope.mjs. */
import './check-sonar-entitlement-scope.mjs';
/* And SQL 14 and SQL 15 (politician returns, 13F filing states), and SQL 16 (what is read from filings). */
import './check-filing-states.mjs';
import './check-filing-facts.mjs';
/* SQL 17 (figures as first reported) and SQL 18 (which 13F managers are missing). */
import './check-sonar-cross.mjs';
/* SQL 19. */
import './check-sonar-universe.mjs';
/* SQL 21. */
import './check-sonar-lessons.mjs';
/* SQL 22. */
import './check-sonar-calibration.mjs';
/* SQL 23. */
import './check-professional-db.mjs';
/* SQL 24. */
import './check-professional-network-db.mjs';
/* SQL 25. */
import './check-demo-access-db.mjs';
/* SQL 26. */
import './check-councils-db.mjs';

const at = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const blocks = (file, head) => {
  const s = at(`../docs/security/sql/${file}.md`).split(`\n## ${head}\n`)[1].split('\n## ')[0];
  return [...s.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1]);
};
/* A finished answer as the server stores it, and the same with something changed. */
const report = (scope = {}, over = {}) =>
  JSON.stringify({
    headline: 'Real headline',
    summary: 'Real summary',
    takeaways: ['one', { text: 'two' }],
    evidence: [
      { title: '10-K', url: 'https://www.sec.gov/x', source: 'sec_filings', text: 'not shown' },
      { title: 'Prices', url: '/internal', source: 'price_performance' },
    ],
    portfolio: { holdings: ['AAA'] },
    analysis: ['not shown'],
    dataScope: { scope: 'public', context: 'personal', rule: 2, reasons: [], ...scope },
    ...over,
  });
const REPORT = report();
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
let added = null;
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
  /* Every other production table, so the second step is tried on the whole list. */
  /* Stand-ins the first file needed: the real shapes come from the catalogue. */
  db(`do $$ declare t text; begin
        for t in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
          and (not relrowsecurity or relname in ('org_position_flags', 'org_assignment_assignees')) loop
          execute format('drop table public.%I cascade', t);
        end loop; end $$;`);
  db(
    `create or replace function public.quick_step_earned(int, numeric, numeric) returns boolean language sql as 'select false';`,
  );
  const have = db(
    `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
  ).split('\n');
  added = catalogueSql(have, {
    skip: ['org_vote_results', 'org_applicant_interviewers'],
    has: db(
      `select distinct proname from pg_proc where pronamespace = 'public'::regnamespace`,
    ).split('\n'),
  });
  for (const part of added.parts) db(part);
  db(`create materialized view public.mv_contract_award_tickers as select 'AAA'::text as ticker, current_date as action_date;
      revoke all on public.mv_contract_award_tickers from anon, authenticated;
      create schema if not exists hidden; create table hidden.cds (x int);
      create view public.country_dimension_scores as select x from hidden.cds;
      grant all on public.country_dimension_scores to anon, authenticated, service_role;
      insert into storage.buckets (id, name) select x, x from unnest(array['pitch-deliverables', 'org-dossiers', 'avatars', 'congress-photos']) x on conflict do nothing;
      update storage.buckets set public = id in ('avatars', 'congress-photos');`);
  /* Who may call what, as on production: a new function is open to visitors by default here. */
  for (const [sig, f] of Object.entries(readList().functions))
    if (!f.visitors && db(`select to_regprocedure('public.${sig}') is not null`) === 't')
      db(
        `revoke execute on function public.${sig} from public, anon; grant execute on function public.${sig} to authenticated, service_role`,
      );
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
      ('${id(74)}', '${P.personal}', 'complete', null, '${REPORT}', null),
      ('${id(75)}', '${P.personal}', 'complete', null, '{"dataScope":{"scope":"user_private"}}', null),
      ('${id(76)}', '${P.personal}', 'complete', null, '{}', null),
      ('${id(77)}', '${P.personal}', 'complete', null, '${REPORT}', 'mine.pdf'),
      ('${id(78)}', '${P.partner}', 'complete', null, '${report({ context: 'partner' })}', null),
      ('${id(79)}', '${P.analyst}', 'complete', '${ONE}', '${REPORT}', null);
    insert into sonar_saved_research (id, user_id, kind, question, title, run_id) values
      ('${id(80)}', '${P.former}', 'research', 'q', 'council', '${id(72)}'), ('${id(81)}', '${P.former}', 'research', 'q', 'own', '${id(73)}'),
      ('${id(82)}', '${P.personal}', 'ping', 'q', 'ping', null), ('${id(83)}', '${P.former}', 'research', 'q', 'run gone', null);
    update sonar_research_runs set question = 'q';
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
  const [r7, list, look, partB, left] = blocks('7_PRIVATE_BY_DEFAULT', 'Run');
  assert.equal(
    db(blocks('7_PRIVATE_BY_DEFAULT', 'Before')[0]),
    '0|0|0|t|f|f|40',
    'SQL 6 and 8 first',
  );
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
  db(
    `insert into sonar_saved_research (id, user_id, kind, question, title, run_id, share_token) values ('${id(84)}', '${P.personal}', 'research', 'q', 't', '${id(74)}', '${'9'.repeat(64)}')`,
  );
  assert.throws(() => db(r7), /A public link exists now/, 'and when a public link does');
  db(`delete from sonar_saved_research where id = '${id(84)}'`);
  assert.throws(() => db(list), /security_changes" does not exist/, 'Part B waits for Part A');
  /* Part A stopped half way leaves nothing behind. */
  assert.throws(() => db(r7.replace(/commit;\s*$/, 'select 1 / 0; commit;')), /division by zero/);
  assert.equal(
    db(
      `select to_regclass('public.security_changes') is null and (select count(*) from profiles where privacy_show_trades) = 40`,
    ),
    't',
  );
  /* On a database that never had it: it runs whole. */
  db(r7.replace(/commit;\s*$/, 'rollback;'));
  /* As production is: the first version of Part A and of the list ran there on December 28, 2026, and these are its
     exact words. What it recorded is carried over, and the switch is not turned off a second time. */
  db(at('./fixtures/sql7-part-a-2026-12-28.sql'));
  db(at('./fixtures/sql7-part-b-list-2026-12-28.sql'));
  /* And with its table rules on, half of them or all, whichever production has by then. */
  const bare = (x) => x.replace(/^\s*begin;/, '').replace(/commit;\s*$/, '');
  const tables = at('./fixtures/sql7-part-b-tables-2026-12-28.sql');
  for (const times of [5, 10])
    assert.match(
      db(
        `begin; ${tables.repeat(times)}; ${bare(r7)}; ${bare(list)}; ${partB.repeat(10 - times)}; select 'left ' || count(*) from second_step_gaps(); rollback;`,
      ),
      /left 0$/m,
      `${times} of 10 runs done before the correction`,
    );
  const switched = () => db(`select done_at, details from security_changes where id like '7A%'`);
  const first = switched();
  db(`select set_council_archived('${TWO}', true, '${P.owner}', 'before the upgrade')`);
  timed('SQL 7 part A', r7);
  assert.equal(switched(), first);
  assert.equal(
    db(
      `select legal_hold, approval is null, keep_until > now() + interval '23 months', to_regclass('council_archives') is null from council_records() where org_id = '${TWO}'`,
    ),
    'f|t|t|t',
  );
  db(`select set_council_archived('${TWO}', false, '${P.owner}', 'and open again')`);
  timed('SQL 7 part B, the list', list);
  /* Every production table is here, and nothing is unclassified before the rules go on. */
  assert.match(db(look), /^rule missing\|\d+\|$/);
  const total = Number(db(left).split('|')[0]);
  const L = Object.values(readList().tables);
  const want = L.filter((x) => ['private', 'drafts', 'posts'].includes(x.access)).length;
  assert.equal(total, want, 'exactly the tables on the list that need the rule');
  db(partB);
  assert.equal(Number(db(left).split('|')[0]), total - 25, 'half way is seen as unfinished');
  assert.match(
    db(`select done_at is null, details from security_changes where id = '7B second step'`),
    /^t\|/,
    'on record as unfinished',
  );
  /* Stopped in the middle of a run: that run leaves nothing, and the next goes on. */
  assert.throws(() => db(`begin; ${partB} select 1 / 0; commit;`), /division by zero/);
  assert.equal(Number(db(left).split('|')[0]), total - 25);
  let runs = 0;
  let slowest = 0;
  while (Number(db(left).split('|')[0]) > 0) {
    const s = performance.now();
    db(partB);
    slowest = Math.max(slowest, performance.now() - s);
    assert.ok(++runs < 20, 'part B does not finish');
  }
  took['SQL 7 part B, one run'] = Math.round(slowest);
  /* Run again after people have made choices: nothing of theirs changes. */
  db(`update profiles set privacy_show_trades = true where id = '${P.partner}';
      insert into user_trades (user_id, ticker, entry_price) values ('${P.personal}', 'AAA', 1)`);
  act('service', saveRun(P.personal, id(74), true));
  const chosen = () =>
    db(`select (select count(*) from profiles where privacy_show_trades), (select count(*) from user_trades),
        (select md5(string_agg(share_token || shared_at::text, ',')) from sonar_saved_research), (select details ->> 'switched_off' from security_changes where id = '7A journals private')`);
  const before = chosen();
  assert.match(before, /^1\|1\|[0-9a-f]{32}\|40$/);
  const rules = () =>
    db(`select md5(string_agg(x, ',' order by x)) from (select tablename || policyname || cmd || permissive || coalesce(qual, '') || coalesce(with_check, '') as x from pg_policies
        union all select pg_get_triggerdef(oid) || tgenabled::text from pg_trigger where not tgisinternal
        union all select proname || prosrc || coalesce(proacl::text, '') from pg_proc where pronamespace = 'public'::regnamespace) y`);
  const same = rules();
  for (const again of [r8, r6, r7, list, partB, r7]) db(again);
  assert.equal(chosen(), before, 'no switch, journal or link changed');
  assert.equal(rules(), same, 'the same rules, triggers and functions, once each');
  /* An older file run on its own takes a newer rule back. That is reported, and Part A puts it right. */
  db(r6);
  assert.match(
    db('select name, problem from second_step_gaps()'),
    /^auth_can_revoke_right\(uuid, text\)\|does not close archived councils$/,
  );
  db(r7);
  db(
    `delete from user_trades; delete from sonar_saved_research where run_id = '${id(74)}'; update profiles set privacy_show_trades = false`,
  );
  t.diagnostic(`${total} tables in ${runs} runs; ${JSON.stringify(took)} ms`);
  for (const [k, ms] of Object.entries(took)) assert.ok(ms < 5000, `${k} took ${ms} ms`);
  assert.equal(db(blocks('8_ADMIN_HARDENING', 'Check')[0]).split('\n').pop(), 'f|f|1|5|t');
  assert.match(db(blocks('6_COUNCIL_GOVERNANCE', 'Check')[0]), /^16\nt\|t\|t\|t\|t\n0$/);
  assert.equal(
    db(blocks('7_PRIVATE_BY_DEFAULT', 'Check')[0]),
    'false|false|0|0|O 23|O 23|O 11,O 21|0|t',
  );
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
  /* A whole council can still be closed: archived first, then deleted. */
  assert.throws(
    () => db(`delete from organizations where id::text like 'dddd%'`),
    /Archive the council/,
  );
  db(`update organizations set is_active = false where id::text like 'dddd%'`);
  assert.throws(
    () => db(`delete from organizations where id::text like 'dddd%'`),
    /needs its own approval/,
  );
  db(
    `select decide_council_records(id, 'purge_approved_early', '${P.owner}', 'test councils') from organizations where id::text like 'dddd%'; delete from organizations where id::text like 'dddd%'`,
  );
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

test('SQL 7: journals and notes are private until their owner publishes them', (t) => {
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
  /* As on production: a person may change this column of their own profile. */
  db('grant update (privacy_show_trades) on profiles to authenticated');
  act('personal', `update profiles set privacy_show_trades = true where id = '${P.personal}'`);
  assert.equal(reads('analyst', 'user_trades'), 1, 'published on purpose');
  db(`update profiles set is_disabled = true where id = '${P.personal}'`);
  assert.equal(reads('analyst', 'user_trades'), 0, 'not from a locked account');
  db(
    `update profiles set is_disabled = false, privacy_show_trades = false where id = '${P.personal}'`,
  );
});

/* The page the server would keep for this run, as the app builds it, optionally spoilt. */
const pageSql = (run, who, choices = {}, spoil = null) => {
  const found = db(`select to_jsonb(r) from sonar_research_runs r where id = '${run}'`);
  const stored = found ? JSON.parse(found) : { id: run, user_id: who, report: JSON.parse(REPORT) };
  const page = JSON.parse(
    publicPageOf({ ...stored, user_id: who }, publicContentOf(stored, choices)),
  );
  spoil?.(page);
  const text = JSON.stringify(page);
  return [text.replaceAll("'", "''"), pageDigest(text)];
};
/* `share`: as the server writes it, once the reader has seen and confirmed the page. */
const saveRun = (who, run, share = false, checked = true) => {
  const [page, digest] = share && checked ? pageSql(run, who) : [];
  return `insert into sonar_saved_research (user_id, kind, question, title, run_id, snapshot, share_token, public_page, public_digest) values ('${who}', 'research', 'FAKE question', 'FAKE title', '${run}', '{"headline":"FAKE","summary":"FAKE","sources":[{"name":"FAKE"}],"verified":true}', ${share ? `'${'a'.repeat(64)}'` : 'null'}, ${page ? `'${page}', '${digest}'` : 'null, null'})`;
};
const publishSql = (run, who, choices, spoil, digest) => {
  const [page, real] = pageSql(run, who, choices, spoil);
  return `update sonar_saved_research set share_token = '${'a'.repeat(64)}', public_page = '${page}', public_digest = '${digest || real}' where user_id = '${who}' and run_id = '${run}'`;
};
const run = (n, who, over = {}) => {
  const { org = null, parent = null, file = null, rep = REPORT, status = 'complete' } = over;
  const v = (x) => (x ? `'${x}'` : 'null');
  return `insert into sonar_research_runs (id, user_id, status, question, depth, org_id, parent_run_id, attachment_name, report) values ('${id(n)}', '${who}', '${status}', 'Real question', 'deep', ${v(org)}, ${v(parent)}, ${v(file)}, '${rep}')`;
};
const PRIVATE = report({ scope: 'user_private', reasons: ['own_portfolio'] });

test('SQL 7: anyone shares their own public Personal research, whatever else the account may open', (t) => {
  if (need(t)) return;
  /* One account with a council, a partner record and Super Admin at once; no name or email decides. */
  db(`insert into partners (user_id, status) values ('${P.both}', 'active'), ('${P.owner}', 'active');
      insert into org_members (user_id, org_id, role, tier, is_active) values ('${P.owner}', '${TWO}', 'analyst', 'analyst', true)`);
  const kinds = {
    'Personal only': P.personal,
    'Personal and Partner': P.partner,
    'Personal and Organization': P.analyst,
    'all three': P.both,
    'all three and Super Admin': P.owner,
  };
  let n = 200;
  for (const [kind, who] of Object.entries(kinds)) {
    const name = Object.keys(P).find((k) => P[k] === who);
    act('service', run(++n, who));
    assert.equal(
      could('service', saveRun(who, id(n), true)),
      1,
      `${kind}: public Personal research`,
    );
    assert.equal(could(name, saveRun(who, id(n), true)), 0, `${kind}: not past the preview`);
    assert.equal(could('service', saveRun(who, id(n), true, false)), 0, `${kind}: not unscreened`);
    assert.equal(last(db(`${actor(name)} select sonar_run_publishable('${id(n)}')`)), 't', kind);
    act('service', run(++n, who, { rep: report({ context: 'partner' }) }));
    assert.equal(could(name, saveRun(who, id(n), true)), 0, `${kind}: made in Partner`);
    act('service', run(++n, who, { rep: PRIVATE }));
    assert.equal(could(name, saveRun(who, id(n), true)), 0, `${kind}: their own portfolio`);
    assert.equal(could('service', saveRun(who, id(n), true)), 0, `${kind}: nor the server`);
  }
  act('service', run(++n, P.owner, { org: TWO }));
  assert.equal(could('owner', saveRun(P.owner, id(n), true)), 0, 'a Super Admin, council research');
});

test('SQL 7: what is not proven public cannot be shared, by anyone or by the server', (t) => {
  if (need(t)) return;
  const no = {
    'no provenance': { rep: '{}' },
    'an older record': { rep: report({ rule: 1 }) },
    'a rule that is not a number': { rep: report({ rule: true }) },
    'no environment': { rep: report({ context: 'unknown' }) },
    'made in a council': { rep: report({ context: 'organization' }) },
    'a reason it is private': { rep: report({ reasons: ['private_source'] }) },
    'no reasons recorded': { rep: report({ reasons: null }) },
    'a file': { file: 'mine.pdf' },
    'not finished': { status: 'failed' },
    'a council': { org: ONE },
  };
  let n = 230;
  for (const [why, over] of Object.entries(no)) {
    act('service', run(++n, P.analyst, over));
    for (const who of ['analyst', 'service'])
      assert.equal(could(who, saveRun(P.analyst, id(n), true)), 0, `${who}: ${why}`);
    assert.equal(
      last(db(`${actor('analyst')} select sonar_run_publishable('${id(n)}')`)),
      'f',
      `the app is told no: ${why}`,
    );
  }
  assert.equal(could('personal', saveRun(P.personal, id(73), true)), 0, "someone else's run");
  assert.equal(could('personal', saveRun(P.personal, id(999), true)), 0, 'no run');
  assert.equal(
    could(
      'personal',
      `update sonar_saved_research set share_token = '${'a'.repeat(64)}' where id = '${id(82)}'`,
    ),
    0,
    'a quick answer with no run',
  );
  /* Someone else's run and one that does not exist answer alike. */
  assert.deepEqual(
    [id(74), id(999)].map((x) =>
      last(db(`${actor('analyst')} select sonar_run_publishable('${x}')`)),
    ),
    ['f', 'f'],
  );
  /* A browser cannot write a run, or its label. */
  assert.equal(could('personal', run(250, P.personal)), 0);
  assert.equal(
    could('personal', `update sonar_research_runs set report = '${REPORT}' where id = '${id(75)}'`),
    0,
  );
});

test('SQL 7: a link shows the stored answer, never the saved copy, and ends when it should', (t) => {
  if (need(t)) return;
  /* The rule is really on, and only once. */
  assert.equal(
    db(
      `select count(*) from pg_trigger where tgrelid = 'sonar_saved_research'::regclass and not tgisinternal`,
    ),
    '1',
  );
  db(
    `update sonar_research_runs set question = 'Real question', depth = 'deep' where id = '${id(74)}'`,
  );
  act('personal', saveRun(P.personal, id(74)));
  const publish = (choices) => act('service', publishSql(id(74), P.personal, choices));
  /* The reader's own session cannot make the link, or decide what the page says. */
  for (const set of [
    `share_token = '${'a'.repeat(64)}'`,
    `share_token = '${'a'.repeat(64)}', public_page = '{}', public_digest = encode(sha256('{}'), 'hex')`,
  ])
    assert.equal(
      could(
        'personal',
        `update sonar_saved_research set ${set} where user_id = '${P.personal}' and run_id = '${id(74)}'`,
      ),
      0,
      set,
    );
  publish();
  const mine = `user_id = '${P.personal}' and run_id = '${id(74)}'`;
  const token = () => db(`select share_token from sonar_saved_research where ${mine}`);
  const open = (k) =>
    db(`${actor('visitor')} select to_jsonb(x) from sonar_shared_research('${k}') x`)
      .split('\n')
      .filter((l) => l.startsWith('{'))
      .join('');
  const one = token();
  assert.match(one, /^[0-9a-f]{64}$/);
  assert.notEqual(one, 'a'.repeat(64), 'the database makes the key, not the browser');
  const seen = JSON.parse(open(one));
  assert.deepEqual(Object.keys(seen).sort(), [
    'depth',
    'question',
    'saved_at',
    'shared_at',
    'snapshot',
    'title',
    'verified',
  ]);
  const { answeredAt, ...words } = seen.snapshot;
  assert.ok(answeredAt);
  assert.deepEqual(words, {
    question: 'Real question',
    headline: 'Real headline',
    summary: 'Real summary',
    depth: 'deep',
    takeaways: ['one', 'two'],
    sources: [
      { name: '10-K', url: 'https://www.sec.gov/x' },
      { name: 'Prices', url: null },
    ],
  });
  assert.ok(
    !/FAKE|holdings|not shown|internal/.test(open(one)),
    'nothing else, and nothing invented',
  );
  /* What the reader was shown is what the page says, whatever they chose. */
  const stored = JSON.parse(
    db(`select to_jsonb(r) from sonar_research_runs r where id = '${id(74)}'`),
  );
  const same = (choices) => {
    const { answeredAt: a1, ...page } = publicSnapshot(JSON.parse(open(token())).snapshot);
    const { answeredAt: a2, ...shown } = publicContentOf(stored, choices);
    assert.deepEqual(page, shown);
    assert.equal(Date.parse(a1), Date.parse(a2));
    assert.deepEqual(
      publicSnapshot(JSON.parse(open(token())).snapshot),
      JSON.parse(open(token())).snapshot,
      'the page shows the approved words as they are',
    );
  };
  same({});
  const other = { publicQuestion: 'In other words', omit: ['summary', 'takeaways'] };
  publish(other);
  same(other);
  assert.ok(!open(token()).includes('Real question'), 'the first wording is nowhere on the page');
  publish();
  const approved = token();

  /* Approved is approved. The research changes afterwards: the page does not. */
  const before = open(approved);
  db(
    `update sonar_research_runs set question = 'Changed question', report = report || '{"headline":"Changed","summary":"Changed","takeaways":["Changed"],"evidence":[{"title":"Changed","url":"https://changed.example/x"}]}' where id = '${id(74)}'`,
  );
  assert.equal(open(approved), before, 'later words never reach an approved page');
  assert.throws(
    () =>
      act(
        'service',
        publishSql(id(74), P.personal, {}, (p) => (p.content = JSON.parse(before).snapshot)),
      ),
    /does not belong to this research/,
    'nor is an old approval used for a new link',
  );
  /* Where it came from changes: the page closes, and stays closed. */
  db(
    `update sonar_research_runs set report = jsonb_set(report, '{dataScope,note}', '"x"') where id = '${id(74)}'`,
  );
  assert.equal(open(approved), '', 'another provenance needs another approval');
  db(
    `update sonar_research_runs set question = 'Real question', report = '${REPORT}' where id = '${id(74)}'`,
  );
  assert.equal(open(approved), before);
  /* Not even the server changes the words behind a link, or publishes what does not fit. */
  const [swapped, its] = pageSql(id(74), P.personal, {}, (p) => (p.content.summary = null));
  assert.throws(
    () =>
      act(
        'service',
        `update sonar_saved_research set public_page = '${swapped}', public_digest = '${its}' where ${mine}`,
      ),
    /stays as it was approved/,
  );
  assert.throws(
    () => act('service', publishSql(id(74), P.personal, {}, null, 'f'.repeat(64))),
    /public_page/,
  );
  for (const [why, spoil] of Object.entries({
    'another run': (p) => (p.run = id(75)),
    'another owner': (p) => (p.owner = P.analyst),
    'another provenance': (p) => (p.provenance = { ...p.provenance, rule: 3 }),
    'an older screening': (p) => (p.rule = 1),
    'no screening': (p) => delete p.rule,
    'invented headline': (p) => (p.content.headline = 'Invented'),
    'invented summary': (p) => (p.content.summary = 'Invented'),
    'no question': (p) => delete p.content.question,
    'no content': (p) => delete p.content,
  }))
    assert.throws(
      () => act('service', publishSql(id(74), P.personal, {}, spoil)),
      /does not belong to this research/,
      why,
    );
  assert.equal(token(), approved, 'and the link is as it was');

  for (const change of [
    `snapshot = '{}'`,
    `question = 'other'`,
    `data_scope = 'public'`,
    `user_id = '${P.analyst}'`,
    `run_id = '${id(75)}'`,
  ])
    assert.equal(
      could(
        'personal',
        `update sonar_saved_research set ${change} where ${mine} and data_scope is not null`,
      ),
      change.startsWith('data_scope') ? 1 : 0,
      change,
    );
  act('personal', `update sonar_saved_research set title = 'My own title' where ${mine}`);
  assert.ok(!open(approved).includes('My own title'), 'a title of their own stays theirs');
  assert.equal(token(), approved, 'and does not change the link');

  act(
    'personal',
    `update sonar_saved_research set shared_at = now() + interval '1 year' where ${mine}`,
  );
  assert.equal(
    db(`select shared_at < now() + interval '1 minute' from sonar_saved_research where ${mine}`),
    't',
    'a link is not extended',
  );
  const age = (d) =>
    db(
      `alter table sonar_saved_research disable trigger sonar_share_guard; update sonar_saved_research set shared_at = now() - interval '${d} days' where ${mine}; alter table sonar_saved_research enable trigger sonar_share_guard`,
    );
  age(89);
  assert.notEqual(open(approved), '');
  age(91);
  assert.equal(open(approved), '', 'expired');
  publish();
  const two = token();
  assert.deepEqual(
    [open(approved), open(two) !== ''],
    ['', true],
    'a new link; the old one is dead',
  );
  act('personal', `update sonar_saved_research set share_token = null where ${mine}`);
  assert.equal(open(two), '', 'revoked');
  assert.equal(
    db(`select public_page is null from sonar_saved_research where ${mine}`),
    't',
    'and the page is gone with the link',
  );
  assert.throws(
    () => act('service', `update sonar_saved_research set share_token = '${two}' where ${mine}`),
    /has not been checked/,
  );
  act('service', publishSql(id(74), P.personal).replace('a'.repeat(64), two));
  assert.deepEqual([open(two), open(token()) !== ''], ['', true], 'an old key is never revived');
  db(`update profiles set is_disabled = true where id = '${P.personal}'`);
  assert.equal(open(token()), '', 'not from a locked account');
  db(`update profiles set is_disabled = false where id = '${P.personal}'`);
  const three = token();
  db(`delete from sonar_research_runs where id = '${id(74)}'`);
  assert.equal(open(three), '', 'the research behind it is gone');
});

test('SQL 7: a follow-up is never less private than what it follows', (t) => {
  if (need(t)) return;
  act('service', run(260, P.both));
  act('service', run(261, P.both, { rep: PRIVATE }));
  act('service', run(262, P.both, { org: ONE, rep: report({ scope: 'organization_private' }) }));
  act('service', run(263, P.both, { rep: '{}' }));
  act('service', run(264, P.both, { file: 'x.pdf', rep: PRIVATE }));
  const follow = (over, who = P.both) => could('service', run(270, who, over));
  assert.equal(follow({ parent: id(260) }), 1, 'public after public');
  assert.equal(follow({ parent: id(260), rep: PRIVATE }), 1, 'private information joins: private');
  assert.equal(follow({ parent: id(260), org: ONE }), 1, 'a council builds on public work');
  assert.equal(follow({ parent: id(262), org: ONE }), 1, 'council after council');
  for (const p of [261, 263, 264]) {
    assert.equal(follow({ parent: id(p) }), 0, `${p}: public after private or unknown`);
    assert.equal(follow({ parent: id(p), rep: PRIVATE }), 1, `${p}: private after private`);
    assert.equal(
      follow({ parent: id(p), org: ONE }),
      0,
      `${p}: a person's work does not become a council's`,
    );
  }
  assert.equal(follow({ parent: id(262), org: TWO }), 0, 'another council');
  assert.equal(follow({ parent: id(262) }), 0, 'out of the council');
  assert.equal(follow({ parent: id(262), rep: PRIVATE }), 0, 'out of the council, marked private');
  assert.equal(follow({ parent: id(260) }, P.personal), 0, "someone else's");
  assert.equal(follow({ parent: id(999) }), 0, 'one that does not exist');
  assert.equal(
    could('service', run(270, P.former, { parent: id(72), org: ONE })),
    0,
    'after leaving',
  );
  /* The same rules when a stored run is changed. */
  const change = (n, set) =>
    could('service', `update sonar_research_runs set ${set} where id = '${id(n)}'`);
  assert.equal(change(262, 'org_id = null'), 0);
  assert.equal(change(262, `org_id = '${TWO}'`), 0);
  assert.equal(change(261, `org_id = '${ONE}'`), 0);
  assert.equal(change(261, `report = '${REPORT}'`), 0, 'private marked public');
  assert.equal(change(263, `report = '${REPORT}'`), 0, 'unknown marked public');
  assert.equal(change(264, 'attachment_name = null'), 0);
  assert.equal(change(260, `parent_run_id = '${id(262)}'`), 0);
  assert.equal(change(260, `user_id = '${P.personal}'`), 0);
  assert.equal(change(260, `report = '${PRIVATE}'`), 1, 'more private is fine');
});

test('SQL 7: leaving a council ends access to what was made in it and saved from it', (t) => {
  if (need(t)) return;
  assert.deepEqual(
    [reads('former', 'sonar_research_runs'), reads('former', 'sonar_queries')],
    [1, 1],
  );
  assert.equal(
    last(
      db(
        `${actor('former')} select string_agg(title, ',' order by title) from sonar_saved_research`,
      ),
    ),
    'own',
    'nothing that cannot be placed',
  );
  const readable = (who, n) => last(db(`${actor(who)} select sonar_run_readable('${id(n)}')`));
  assert.deepEqual(
    [readable('analyst', 79), readable('personal', 79), readable('personal', 999)],
    ['t', 'f', 'f'],
  );
  act('analyst', saveRun(P.analyst, id(79)));
  const saved = () => reads('analyst', `sonar_saved_research where run_id = '${id(79)}'`);
  assert.equal(saved(), 1);
  db(`update org_members set is_active = false where id = '${M.analyst}'`);
  assert.deepEqual([saved(), readable('analyst', 79)], [0, 'f'], 'at once');
  db(`update org_members set is_active = true where id = '${M.analyst}'`);
});

test('SQL 7: a password alone reads nothing private when the account has a second step', (t) => {
  if (need(t)) return;
  db(
    `insert into auth.mfa_factors (user_id, status) values ('${P.pm}', 'verified'), ('${P.analyst}', 'unverified');
     insert into partners (user_id, status, payout_email) values ('${P.pm}', 'active', 'x@example.test');
     insert into snaptrade_accounts (id, user_id) values ('${id(300)}', '${P.pm}'), ('${id(301)}', '${P.personal}');
     insert into user_portfolios (id, user_id) values ('${id(302)}', '${P.pm}');
     insert into course_videos (id, owner_id, title, status) values ('${id(303)}', '${P.pm}', 'draft', 'uploading'), ('${id(304)}', '${P.pm}', 'out', 'ready');
     insert into echo_articles (id, author_id, article_title, article_slug, article_status) values ('${id(305)}', '${P.pm}', 'd', 'd', 'draft'), ('${id(306)}', '${P.pm}', 'p', 'p', 'published');
     insert into macro_countries default values;
     insert into community_posts (id, user_id, content) values ('${id(307)}', '${P.pm}', 'hello')`,
  );
  act('service', run(308, P.pm));
  act('pm', saveRun(P.pm, id(308)), 'aal2');
  const closed = [
    'profiles',
    'partners',
    'org_members',
    'org_pitches',
    'org_research_notes',
    'org_meetings',
    'snaptrade_accounts',
    'user_portfolios',
    'sonar_research_runs',
    'sonar_saved_research',
    `storage.objects where bucket_id = 'org-uploads'`,
  ];
  for (const x of closed) {
    assert.equal(reads('pm', x), 0, `${x} with a password only`);
    assert.ok(reads('pm', x, 'aal2') > 0, `${x} with the code`);
  }
  /* Published and draft rows side by side: only the drafts need the code. */
  for (const x of ['course_videos', 'echo_articles'])
    assert.deepEqual([reads('pm', x), reads('pm', x, 'aal2')], [1, 2], x);
  /* Public information stays open. */
  for (const x of ['macro_countries', 'community_posts']) assert.equal(reads('pm', x), 1, x);
  /* Changing anything needs it, posts and files included. */
  for (const stmt of [
    `update org_pitches set position_size_pct = 1 where id = '${id(23)}'`,
    `update community_posts set content = 'x' where id = '${id(307)}'`,
    `insert into community_posts (user_id, content) values ('${P.pm}', 'x')`,
    `update profiles set full_name = 'x' where id = '${P.pm}'`,
    `delete from echo_articles where id = '${id(306)}'`,
    `insert into storage.objects (bucket_id, name, owner_id) values ('org-uploads', '${ONE}/research/z.pdf', '${P.pm}')`,
    saveRun(P.pm, id(308)),
  ])
    assert.equal(could('pm', stmt), 0, stmt);
  /* Functions read past the row rules, so they ask for themselves. */
  const f = (q, aal) => last(db(`${actor('pm', aal)} ${q}`));
  const count = `select count(*) from org_pitch_ballot_counts(array['${id(22)}']::uuid[])`;
  assert.deepEqual([f(count, 'aal1'), f(count, 'aal2')], ['0', '1']);
  assert.deepEqual(
    ['aal1', 'aal2'].map((a) => f(`select sonar_run_publishable('${id(308)}')`, a)),
    ['f', 't'],
  );
  assert.throws(
    () => f(`select * from community_session_rsvp('${id(1)}', true)`, 'aal1'),
    /second_step_required/,
  );
  /* No second step on the account: as before. An unfinished enrolment changes nothing. */
  assert.ok(reads('analyst', 'org_pitches') > 0);
  assert.equal(reads('personal', 'snaptrade_accounts'), 1);
  const plan = db(`${actor('pm', 'aal2')} explain select * from org_pitches`);
  assert.match(plan, /InitPlan/, 'asked once per query, not once per row');
});

test('SQL 7: every private table on the list is closed to a password alone, tried one by one', (t) => {
  if (need(t)) return;
  /* Each rule is asked, as the account, whether it lets a row through. */
  const asked =
    db(`select tablename || '|' || cmd || '|' || coalesce(qual, with_check) from pg_policies
    where schemaname = 'public' and policyname like 'second sign-in step%' order by 1`).split('\n');
  const list = readList().tables;
  const have = new Set(asked.map((l) => l.split('|')[0]));
  for (const [name, r] of Object.entries(list))
    assert.equal(have.has(name), ['private', 'drafts', 'posts'].includes(r.access), name);
  const rules = [...new Set(asked.map((l) => l.split('|').slice(2).join('|')))];
  assert.equal(rules.length, 4, `one rule, and three with published rows: ${rules}`);
  for (const [aal, want] of [
    ['aal1', 'f'],
    ['aal2', 't'],
  ])
    assert.equal(last(db(`${actor('pm', aal)} select second_step_done()`)), want);
});

test('SQL 7: something new that nobody classified is reported, and a zero is not taken on trust', (t) => {
  if (need(t)) return;
  const gaps = (change, undo) => {
    db(change);
    const g = db(`select name || ': ' || problem from second_step_gaps()`);
    db(undo);
    return g;
  };
  assert.equal(
    gaps(
      `create table new_secret (user_id uuid); alter table new_secret enable row level security; create policy x on new_secret using (auth.uid() = user_id)`,
      'drop table new_secret',
    ),
    'new_secret: not in the list',
  );
  assert.equal(
    gaps(
      `create policy x on login_attempts for select using (true)`,
      'drop policy x on login_attempts',
    ),
    'login_attempts: open to people, listed as server only',
  );
  assert.equal(
    gaps(
      `create policy x on macro_countries for insert with check (true)`,
      'drop policy x on macro_countries',
    ),
    'macro_countries: accepts changes, listed as public',
  );
  assert.equal(
    gaps(
      `create view new_view as select 1 as x; grant select on new_view to authenticated`,
      'drop view new_view',
    ),
    'new_view: not in the list',
  );
  assert.equal(
    gaps(
      `create function new_fn() returns int language sql security definer set search_path = '' as 'select 1'`,
      'drop function new_fn()',
    ),
    'new_fn(): not in the list',
  );
  /* A second function with a known name is another decision, and so is opening one to visitors. */
  assert.equal(
    gaps(
      `create function profile_allows(p int) returns int language sql security definer set search_path = '' as 'select 1'; revoke execute on function profile_allows(int) from public, anon; grant execute on function profile_allows(int) to authenticated`,
      'drop function profile_allows(int)',
    ),
    'profile_allows(integer): not in the list',
  );
  assert.equal(
    gaps(
      'grant execute on function sonar_run_publishable(uuid) to anon',
      'revoke execute on function sonar_run_publishable(uuid) from anon',
    ),
    'sonar_run_publishable(uuid): open to visitors',
  );
  assert.equal(
    gaps(
      'grant truncate on user_portfolios to authenticated',
      'revoke truncate on user_portfolios from authenticated',
    ),
    'user_portfolios: a browser role may empty it',
  );
  assert.equal(
    gaps(
      `insert into storage.buckets (id, name) values ('new-bucket', 'new-bucket')`,
      `delete from storage.buckets where id = 'new-bucket'`,
    ),
    'new-bucket: not in the list',
  );
  assert.equal(
    gaps(
      `alter table user_portfolios disable row level security`,
      'alter table user_portfolios enable row level security',
    ),
    'user_portfolios: row rules are off',
  );
  /* The rule there by name, but asking nothing. */
  assert.equal(
    gaps(
      `alter policy "second sign-in step" on user_portfolios using (true) with check (true)`,
      `alter policy "second sign-in step" on user_portfolios using ((select second_step_done())) with check ((select second_step_done()))`,
    ),
    'user_portfolios: rule missing',
  );
  assert.equal(db('select count(*) from second_step_gaps()'), '0');
  assert.equal(could('owner', 'delete from protected_resources'), 0);
  assert.equal(reads('owner', 'protected_resources'), 0);
});

test('SQL 7: an archived council is closed to its members, and opening it gives back exactly what they had', (t) => {
  if (need(t)) return;
  const people = ['analyst', 'pm', 'executive', 'both', 'former', 'owner'];
  const tables = Object.entries(readList().tables)
    .filter(([n, r]) => r.access !== 'server' && /^(org|pitch)_/.test(n))
    .map(([n]) => n)
    .concat([
      'sonar_research_runs',
      'sonar_saved_research',
      'sonar_queries',
      "storage.objects where bucket_id = 'org-uploads'",
    ]);
  /* Something in every council table that can hold a row without its parents. */
  for (const n of tables)
    try {
      db(`insert into ${n} (org_id) values ('${ONE}')`);
    } catch {
      /* needs more than a council: the tables that matter already have rows */
    }
  /* Its own rule asks only whose row it is, so the archive rule alone closes it. */
  db(
    `insert into org_dossier_viewer_state (dossier_id, user_id, org_id) values (gen_random_uuid(), '${P.analyst}', '${ONE}')`,
  );
  const seen = () =>
    Object.fromEntries(people.map((w) => [w, tables.map((n) => reads(w, n, 'aal2'))]));
  const members = () => db(`select md5(string_agg(m::text, ',' order by id)) from org_members m`);
  const open = seen();
  const roster = members();
  assert.equal(reads('analyst', 'org_dossier_viewer_state', 'aal2'), 1);
  const reach = (o) => people.map((w) => o[w].filter(Boolean).length);
  assert.ok(
    reach(open)[0] > 20 && reach(open)[2] > 30,
    `the test has something to lose: ${reach(open)}`,
  );

  assert.equal(
    last(
      db(
        `${actor('service')} select set_council_archived('${ONE}', true, '${P.owner}', 'left Ezana')`,
      ),
    ),
    't',
  );
  const shut = seen();
  for (const w of ['analyst', 'pm', 'executive'])
    tables.forEach((n, i) => {
      const own = n.startsWith('sonar_') ? open[w][i] : 0;
      assert.ok(shut[w][i] <= own, `${w} still reads ${n}`);
    });
  const council = (w) =>
    reads(w, `sonar_research_runs where org_id = '${ONE}'`) +
    reads(w, `org_pitches where org_id = '${ONE}'`) +
    reads(w, `org_members where org_id = '${ONE}'`);
  for (const w of people) assert.equal(council(w), 0, w);
  assert.ok(reads('both', 'org_members') > 0, 'their other council stays open');
  for (const [w, stmt] of [
    ['executive', `update org_pitches set position_size_pct = 2 where id = '${id(23)}'`],
    ['executive', `insert into org_teams (org_id, name, slug) values ('${ONE}', 'Z', 'z')`],
    [
      'analyst',
      `insert into org_research_notes (org_id, author_id, title, body) values ('${ONE}', '${P.analyst}', 'x', 'x')`,
    ],
    [
      'analyst',
      `insert into storage.objects (bucket_id, name, owner_id) values ('org-uploads', '${ONE}/research/n.pdf', '${P.analyst}')`,
    ],
    ['pm', `update organizations set is_active = true where id = '${ONE}'`],
  ])
    assert.equal(could(w, stmt, 'aal2'), 0, `${w}: ${stmt}`);
  for (const f of [
    'auth_org_ids',
    'auth_team_ids',
    'auth_member_ids',
    'auth_manager_org_ids',
    'auth_executive_org_ids',
    'auth_direct_report_ids',
    'auth_targeted_assignment_ids',
  ])
    assert.equal(reads('executive', `${f}()`), 0, f);
  assert.equal(last(db(`${actor('executive')} select org_sonar_is_reviewer('${ONE}')`)), 'f');
  assert.equal(
    db(
      `select keep_until > now() + interval '23 months', decided_by = '${P.owner}', reason from council_decisions where org_id = '${ONE}' and kind = 'archived' order by id desc limit 1`,
    ),
    't|t|left Ezana',
  );
  assert.equal(members(), roster, 'no membership was touched');
  /* The server's key goes past the row rules. Nothing new begins here with it either. */
  for (const stmt of [
    `insert into org_members (user_id, org_id, role, tier, is_active) values ('${P.personal}', '${ONE}', 'analyst', 'analyst', true)`,
    `insert into org_research_notes (org_id, author_id, title, body) values ('${ONE}', '${P.analyst}', 'x', 'x')`,
    `insert into sonar_queries (user_id, org_id, query_text) values ('${P.analyst}', '${ONE}', 'x')`,
    run(330, P.analyst, { org: ONE, rep: report({ scope: 'organization_private' }) }),
  ])
    assert.throws(() => act('service', stmt), /is archived/, stmt);
  assert.equal(
    db(`select is_active_member('${M.pm}', '${ONE}', null)`),
    'f',
    'no vote or approval',
  );
  /* A member's account can still be closed while the council is. */
  db(`begin; delete from auth.users where id = '${user(21)}'; rollback`);

  /* While it is closed, one person leaves. Opening it does not bring them back. */
  db(`update org_members set is_active = false where id = '${M.pmB}'`);
  assert.equal(
    last(
      db(`${actor('service')} select set_council_archived('${ONE}', false, '${P.owner}', 'back')`),
    ),
    't',
  );
  assert.deepEqual(seen(), open);
  assert.equal(reads('pmB', 'org_pitches'), 0);
  db(`update org_members set is_active = true where id = '${M.pmB}'`);
  assert.throws(
    () =>
      db(
        `${actor('executive')} select set_council_archived('${ONE}', true, '${P.executive}', 'x')`,
      ),
    /permission denied/,
  );
});

test('the made-up staging data fits the real tables and their rules', (t) => {
  if (need(t)) return;
  const all = rows();
  const lit = (x) => `$j$${JSON.stringify(x)}$j$`;
  const users = ACCOUNTS.map((a) => `('${a.id}', '${a.email}')`).join(',');
  const parts = [
    'organizations',
    'org_members',
    'org_positions',
    'org_research_notes',
    'mock_trades',
    'sonar_research_runs',
  ].map((table) => {
    const cols = [...new Set(all[table].flatMap((x) => Object.keys(x)))].join(', ');
    return `insert into public.${table} (${cols}) select ${cols} from json_populate_recordset(null::public.${table}, ${lit(all[table])});`;
  });
  db(
    `begin; insert into auth.users (id, email) values ${users} on conflict do nothing; ${parts.join('\n')} rollback;`,
  );
});

test('SQL 20: two counts for the security watch, for the server only', (t) => {
  if (need(t)) return;
  const [r] = blocks('20_WATCH_FACTS', 'Run');
  assert.equal(db(blocks('20_WATCH_FACTS', 'Before')[0]), '0');
  db(r);
  db(r);
  assert.equal(db(blocks('20_WATCH_FACTS', 'Check')[0]), 'f|f|t|{"waiting": 0, "jobs_failed": 0}');
  for (const who of ['visitor', 'personal', 'owner'])
    assert.throws(
      () => db(`${actor(who)} select security_watch_facts()`),
      /permission denied/,
      who,
    );
  assert.equal(last(db(`${actor('service')} select security_watch_facts()->>'waiting'`)), '0');
  assert.equal(db('select count(*) from second_step_gaps()'), '0', 'still on the list');
});

test('SQL 25: on the live tables, a demo account writes to its own work and to nothing else', (t) => {
  if (need(t)) return;
  assert.equal(db(blocks('25_DEMO_ACCESS', 'Before')[0]), '0|t');
  const [r] = blocks('25_DEMO_ACCESS', 'Run');
  db(r);
  db(r);
  assert.equal(db(blocks('25_DEMO_ACCESS', 'Check')[0]), 't|f|t|0');
  /* What is left open is this list and nothing else, whatever the live structure holds. */
  const open = db(`select string_agg(c.relname, ' ' order by c.relname) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
      and (has_any_column_privilege('authenticated', c.oid, 'insert, update') or has_table_privilege('authenticated', c.oid, 'delete'))
      and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'demo_read_only')`);
  const own = r.match(/own text\[\] := array\[([\s\S]*?)\]/)[1].match(/[a-z_]+/g);
  for (const name of open.split(' '))
    assert.ok(own.includes(name), `${name} is open to a demo account`);
  const demo = `set role authenticated; set request.jwt.claims = '${JSON.stringify({ sub: P.personal, role: 'authenticated', aal: 'aal1', app_metadata: { access_scope: 'demo' } })}';`;
  for (const stmt of [
    `insert into community_posts (user_id, content) values ('${P.personal}', 'hi')`,
    `insert into user_follows (follower_id, following_id) values ('${P.personal}', '${P.partner}')`,
    `delete from org_members`,
  ])
    assert.throws(() => db(`${demo} ${stmt}`), /a demo account cannot change this/, stmt);
  assert.equal(db('select count(*) from second_step_gaps()'), '0', 'still on the list');
});

test('SQL 7: records are kept until their date, a hold outlasts everything, and every decision stays', (t) => {
  if (need(t)) return;
  const C = id(340);
  const by = `'${P.owner}'`;
  const go = `delete from organizations where id = '${C}'`;
  const log = () =>
    db(`select string_agg(kind, ',' order by id) from council_decisions where org_id = '${C}'`);
  const set = (f, on, who = 'service') =>
    db(`${actor(who)} select ${f}('${C}', ${on}, ${by}, 'for the test')`);
  const decide = (kind, more = '') =>
    db(`select decide_council_records('${C}', '${kind}', ${by}, 'for the test'${more})`);
  /* Closed before any of this existed: Part A gives it a date when it runs. */
  db(`alter table organizations disable trigger council_archive_keep;
      insert into organizations (id, name, university_name, email_domain, slug, is_active) values ('${C}', 'Closed long ago', 'Closed long ago', 'closed.test', 'closed-long-ago', false);
      alter table organizations enable trigger council_archive_keep`);
  assert.throws(() => db(go), /Archive the council/, 'closed, but nothing says since when');
  db(blocks('7_PRIVATE_BY_DEFAULT', 'Run')[0]);
  assert.equal(log(), 'archived');
  db(blocks('7_PRIVATE_BY_DEFAULT', 'Run')[0]);
  assert.equal(log(), 'archived', 'once');

  /* The date, whoever asks, and an exception only as a decision of its own. */
  assert.throws(() => decide('purge_approved'), /are kept until/);
  decide('purge_approved_early');
  /* A hold ends that approval, also after the hold itself has ended. */
  set('set_council_hold', true);
  for (const who of ['service', null])
    assert.throws(() => (who ? act(who, go) : db(go)), /on legal hold/);
  assert.throws(() => decide('purge_approved_early'), /on legal hold/);
  /* Opening it keeps the hold, archiving it again does too, and neither shortens the date. */
  decide('keep_longer', ", now() + interval '9 years'");
  set('set_council_archived', false);
  assert.throws(() => db(go), /on legal hold/);
  set('set_council_archived', true);
  assert.throws(() => db(go), /on legal hold/);
  const now = () =>
    db(
      `select legal_hold, approval is null, keep_until > now() + interval '8 years' from council_records() where org_id = '${C}'`,
    );
  assert.equal(now(), 't|t|t');
  set('set_council_hold', false);
  assert.equal(now(), 'f|t|t');
  assert.throws(() => db(go), /needs its own approval/, 'the earlier approval is spent');
  /* Opening ends an approval. */
  decide('purge_approved_early');
  set('set_council_archived', false);
  set('set_council_archived', true);
  assert.throws(() => db(go), /needs its own approval/);
  /* Doing the same twice records it once. */
  const lines = log();
  set('set_council_archived', true);
  set('set_council_hold', false);
  assert.equal(log(), lines);

  /* The record: written by these steps only, changed by nobody. */
  for (const w of [
    `update council_decisions set reason = 'other'`,
    `delete from council_decisions`,
    `truncate council_decisions`,
    `insert into council_decisions (org_id, kind, decided_by, reason) values ('${C}', 'purge_approved_early', ${by}, 'for the test')`,
  ])
    assert.throws(() => db(`${actor('service')} ${w}`), /permission denied/, w);
  for (const w of [
    `update council_decisions set reason = 'other'`,
    `delete from council_decisions`,
    `truncate council_decisions`,
  ])
    assert.throws(() => db(w), /stays on record/, w);
  for (const who of ['visitor', 'analyst', 'executive', 'owner'])
    for (const q of [
      'select * from council_decisions',
      'select * from council_records()',
      `select set_council_hold('${C}', false, ${by}, 'for the test')`,
      `select decide_council_records('${C}', 'purge_approved_early', ${by}, 'for the test')`,
    ])
      assert.throws(() => db(`${actor(who)} ${q}`), /permission denied/, `${who}: ${q}`);
  assert.throws(
    () =>
      db(
        `${actor('service')} select decide_council_records('${C}', 'purge_approved_early', ${by}, 'for the test')`,
      ),
    /permission denied/,
    'the app cannot approve a deletion',
  );
  assert.throws(() => db(`select set_council_hold('${C}', true, null, 'for the test')`), /check/);
  assert.throws(() => db(`select set_council_hold('${C}', true, ${by}, ' ')`), /check/);

  /* An ordinary approval written past the steps, by hand, still does not go around the date. */
  db(
    `insert into council_decisions (org_id, kind, decided_by, reason) values ('${C}', 'purge_approved', ${by}, 'for the test')`,
  );
  assert.throws(() => db(go), /are kept until/);

  /* Past its date an ordinary approval is enough. Nothing real is deleted here: a made-up council. */
  db(`alter table council_decisions disable trigger council_decisions_stay;
      update council_decisions set keep_until = now() - interval '1 day' where org_id = '${C}' and keep_until is not null;
      alter table council_decisions enable trigger council_decisions_stay`);
  decide('purge_approved');
  db(go);
  assert.match(log(), /purge_approved,deleted$/);
});

test('SQL 7: what moderation hid, and an administrator’s address, are not readable directly', (t) => {
  if (need(t)) return;
  db(`insert into community_posts (id, user_id, content, moderation_hidden_at) values ('${id(320)}', '${P.personal}', 'hidden', now());
      insert into echo_article_comments (id, article_id, user_id, content, moderation_hidden_at) values ('${id(321)}', 'a', '${P.personal}', 'hidden', now());
      insert into platform_changelog_entries (id, title, is_published, author_email) values ('${id(322)}', 'New', true, 'x@example.test')`);
  for (const [x, n] of [
    ['community_posts', 320],
    ['echo_article_comments', 321],
  ]) {
    const q = `${x} where id = '${id(n)}'`;
    assert.deepEqual([reads('analyst', q), reads('personal', q)], [0, 1], x);
  }
  assert.equal(reads('analyst', 'platform_changelog_entries where is_published'), 1);
  for (const col of [
    'author_email from platform_changelog_entries',
    'archived_by_email from echo_article_status',
    'notes from echo_article_status',
  ])
    assert.throws(() => db(`${actor('analyst')} select ${col}`), /permission denied/, col);
  assert.throws(() => db(`${actor('analyst')} truncate post_likes`), /permission denied/);
});

test('SQL 7: two people running it at once: the second stops and changes nothing', async (t) => {
  if (need(t)) return;
  const [r7, list, , partB] = blocks('7_PRIVATE_BY_DEFAULT', 'Run');
  const holder = pg.parallel([
    `begin; select pg_advisory_xact_lock(hashtext('ezana:sql-7')); select pg_sleep(4); rollback;`,
  ]);
  await new Promise((r) => setTimeout(r, 700));
  for (const b of [r7, list, partB]) assert.throws(() => db(b), /already running somewhere else/);
  await holder;
  const both = await pg.parallel([partB, partB, partB]);
  assert.ok(both.some((x) => x.code === 0));
  assert.equal(db('select count(*) from second_step_gaps()'), '0');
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
    and (p.proname ~ '^(org_.*(guard|close|total|keep)|council_gone|is_active_member|pitch_ballots|meeting_quorum|is_recruiter|usable_super|super_admin_lock|admin_change|sonar_run_(scope|public|guard)|sonar_share_guard|second_step_gaps|council_archived|needs_latest)')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or p.proconfig is null or p.proowner <> 'postgres'::regrole)`);
  assert.equal(wide, '', `open functions: ${wide}`);
  /* Only the public page's function answers a visitor. */
  assert.equal(
    db(`select string_agg(proname, ',') from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('sonar_run_publishable', 'sonar_run_readable', 'second_step_done', 'sonar_shared_research')
      and has_function_privilege('anon', oid, 'execute')`),
    'sonar_shared_research',
  );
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
  /* By accident: refused while it is active, and while it has Sonar research. */
  const close = `delete from organizations where id = '${ONE}'`;
  for (const who of ['service', null])
    assert.throws(() => (who ? act(who, close) : db(close)), /Archive the council/);
  db(`update organizations set is_active = false where id = '${ONE}'`);
  assert.equal(
    reads('former', `sonar_research_runs where org_id = '${ONE}'`),
    0,
    'archived: still closed',
  );
  assert.throws(() => db(close), /needs its own approval/);
  /* On purpose: the written steps, and not on legal hold. */
  const purge = at('../docs/security/COUNCIL_RETENTION.md')
    .match(/```sql\n([\s\S]*?)```/)[1]
    .replaceAll('<council id>', ONE)
    .replaceAll('<owner id>', P.owner);
  db(`insert into sonar_research_memory (subject_key, scope, evidence_id, evidence) values ('k', 'org:${ONE}', 'e', '{}'), ('k', 'public', 'e', '{}');
      select set_council_hold('${ONE}', true, '${P.owner}', 'a dispute')`);
  assert.throws(() => db(purge), /on legal hold/);
  db(`select set_council_hold('${ONE}', false, '${P.owner}', 'it was settled')`);
  assert.throws(() => db(purge), /are kept until/, 'not before its date');
  assert.throws(
    () =>
      db(purge.replace("'purge_approved'", "'purge_approved_early'").replace(P.owner, P.executive)),
    /Only a Super Admin/,
  );
  db(purge.replace("'purge_approved'", "'purge_approved_early'"));
  assert.equal(
    db(
      `select string_agg(kind, ',' order by id) ~ 'hold,hold_released,purge_approved_early,deleted$' from council_decisions where org_id = '${ONE}'`,
    ),
    't',
    'the decisions outlive the council',
  );
  assert.equal(db('select string_agg(scope, $$,$$) from sonar_research_memory'), 'public');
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
