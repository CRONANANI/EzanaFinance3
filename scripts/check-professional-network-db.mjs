/**
 * SQL 24 (docs/security/sql/24_EMPLOYERS_CARDS_CONNECTIONS.md), run as written on a throwaway local Postgres, on top of SQL 23.
 * The wrong person is refused at every step. Part of: npm run test:professional
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';

const part = (file, head) =>
  readFileSync(`docs/security/sql/${file}.md`, 'utf8')
    .split(`\n## ${head}\n`)[1]
    .split('```sql\n')[1]
    .split('```')[0];
const S23 = '23_PROFESSIONAL_IDENTITY';
const S24 = '24_EMPLOYERS_CARDS_CONNECTIONS';
const u = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const [ANA, BEN, REC, REC2, OUT, ADMIN, STAFF, GONE] = [1, 2, 3, 4, 5, 6, 7, 8].map(u);
const GAME = 'cccccccc-0000-4000-8000-000000000001';
const GAME2 = 'cccccccc-0000-4000-8000-000000000002';

const SCHEMA = `
  create table if not exists public.organizations (id uuid primary key, name text, is_active boolean default true);
  create table if not exists public.org_members (id uuid primary key default gen_random_uuid(), user_id uuid, org_id uuid, role text, is_active boolean default true);
  create table if not exists public.protected_resources (kind text, name text, access text, public_rows text, visitors boolean, primary key (kind, name));
  create or replace function public.second_step_done() returns boolean language sql as 'select true';
  create table if not exists public.admin_users (user_id uuid primary key, role text not null, status text not null);
  create table if not exists public.user_blocks (blocker_id uuid, blocked_id uuid);
  create table if not exists public.hosted_competitions (id uuid primary key, status text not null default 'active', ended_at timestamptz, trading_ends_at timestamptz);
  create table if not exists public.hosted_competition_participants (competition_id uuid, user_id uuid, status text);`;

test('SQL 24 on a local database', async (t) => {
  const pg = await startPg({ extraSchema: SCHEMA });
  if (!pg) return t.skip('no local Postgres');
  t.after(() => pg.stop());
  const as = (role, text) => pg.sql(`set role ${role}; ${text}`).split('\n').pop();
  const srv = (text) => as('service_role', text);
  const no = (fn, re) =>
    assert.throws(
      fn,
      (e) => re.test(String(e.stderr || e.message)) || assert.fail(String(e.stderr)),
    );
  const q = (v) =>
    v === null || v === undefined ? 'null' : typeof v === 'boolean' ? String(v) : `'${v}'`;
  const fn = (name, ...a) => srv(`select public.${name}(${a.map(q).join(', ')})`);

  pg.sql(part(S23, 'Run'));
  await t.test('runs twice, and its check agrees', () => {
    assert.equal(pg.sql(part(S24, 'Before')), '7|0|t');
    pg.sql(part(S24, 'Run'));
    pg.sql(part(S24, 'Run'));
    assert.equal(pg.sql(part(S24, 'Check')), '10|0|f|f|0|t');
  });
  pg.sql(`insert into auth.users (id) values ${[ANA, BEN, REC, REC2, OUT, ADMIN, STAFF, GONE].map((x) => `('${x}')`).join(',')};
    insert into public.admin_users values ('${ADMIN}', 'administrator', 'active'), ('${STAFF}', 'staff', 'active'), ('${GONE}', 'super_admin', 'revoked');
    insert into public.hosted_competitions (id) values ('${GAME}'), ('${GAME2}');
    insert into public.hosted_competition_participants values ('${GAME}', '${ANA}', 'approved'), ('${GAME}', '${BEN}', 'pending');`);
  for (const [i, x] of [ANA, BEN, REC, OUT].entries())
    srv(
      `insert into public.professional_profiles (user_id, handle) values ('${x}', 'abcdefghijk${i}') returning handle`,
    );

  let firm;
  await t.test('a browser reaches nothing', () => {
    for (const role of ['anon', 'authenticated']) {
      for (const x of [
        'employers',
        'employer_members',
        'employer_candidates',
        'employer_activity',
        'professional_cards',
        'professional_connections',
        'event_employers',
      ])
        no(() => as(role, `select count(*) from public.${x}`), /permission denied/);
      no(
        () => as(role, `select public.employer_can_see('${REC}', '${REC}', '${ANA}')`),
        /permission denied/,
      );
      no(
        () => as(role, `select public.professional_card_act('${ANA}', 'on', 'x', 'v1-test')`),
        /permission denied/,
      );
    }
  });

  await t.test('asking for an employer opens nothing, and only an administrator decides', () => {
    firm = fn('employer_request', REC, 'Example Capital', 'https://example.com', '', 'Partner');
    assert.equal(fn('employer_seat', REC, firm), '');
    no(() => fn('employer_act', REC, firm, 'search'), /not an approved employer/);
    for (const who of [REC, OUT, STAFF, GONE])
      no(() => fn('employer_decide', who, firm, 'approve', 'seen papers'), /administrators only/);
    no(() => srv(`update public.employers set state = 'approved'`), /permission denied/);
    no(
      () =>
        srv(
          `insert into public.employer_members (employer_id, user_id, role, state) values ('${firm}', '${OUT}', 'admin', 'active')`,
        ),
      /permission denied/,
    );
    no(() => fn('employer_decide', ADMIN, firm, 'approve', ''), /say why/);
    assert.equal(fn('employer_decide', ADMIN, firm, 'approve', 'seen papers'), 'approved');
    assert.equal(fn('employer_seat', REC, firm), 'admin');
    const own = fn('employer_request', ADMIN, 'Own Firm', null, '', '');
    no(() => fn('employer_decide', ADMIN, own, 'approve', 'mine'), /someone else decides/);
    no(() => srv(`delete from public.employer_events`), /permission denied/);
  });

  await t.test('a name is not proof: an unapproved firm with the same name sees nobody', () => {
    fn('professional_set_visibility', ANA, 'employer', true, 'v1-test');
    const twin = fn('employer_request', OUT, 'Example Capital', null, '', '');
    assert.equal(fn('employer_can_see', OUT, twin, ANA), '');
    assert.equal(fn('employer_can_see', OUT, firm, ANA), '');
    assert.equal(fn('employer_can_see', REC, firm, ANA), 'discovery');
  });

  await t.test('colleagues are invited by an administrator and accept themselves', () => {
    no(() => fn('employer_member_act', firm, OUT, OUT, 'invite'), /not yours/);
    fn('employer_member_act', firm, REC, REC2, 'invite');
    assert.equal(fn('employer_seat', REC2, firm), '', 'invited is not active');
    no(() => fn('employer_member_act', firm, REC, REC2, 'accept'), /not waiting/);
    fn('employer_member_act', firm, REC2, REC2, 'accept');
    assert.equal(fn('employer_seat', REC2, firm), 'recruiter');
    no(() => fn('employer_member_act', firm, REC2, OUT, 'invite'), /not yours/);
    no(() => fn('employer_member_act', firm, REC, REC, 'remove'), /last administrator/);
    fn('employer_member_act', firm, REC, REC2, 'remove');
    assert.equal(fn('employer_can_see', REC2, firm, ANA), '');
    no(() => fn('employer_member_act', firm, REC2, REC2, 'accept'), /not waiting/);
  });

  await t.test('consent is read each time, in search, views and saved people', () => {
    assert.equal(
      fn('employer_act', REC, firm, 'save', ANA, 'Shortlist', 'Strong memo'),
      'discovery',
    );
    fn('professional_set_visibility', ANA, 'employer', false, 'v1-test');
    assert.equal(fn('employer_can_see', REC, firm, ANA), '');
    no(() => fn('employer_act', REC, firm, 'view', ANA), /not found/);
    no(() => fn('employer_act', REC, firm, 'save', ANA, 'x', 'y'), /not found/);
    fn('professional_set_visibility', ANA, 'public', true, 'v1-test');
    assert.equal(
      fn('employer_can_see', REC, firm, ANA),
      '',
      'a public page is not employer consent',
    );
  });

  await t.test('an event needs Ezana’s yes for the employer and the player’s own', () => {
    no(() => fn('professional_event_choose', BEN, GAME, true, 'v1-test'), /not in that event/);
    no(() => fn('professional_event_choose', ANA, GAME2, true, 'v1-test'), /not in that event/);
    fn('professional_event_choose', ANA, GAME, true, 'v1-test');
    assert.equal(fn('employer_can_see', REC, firm, ANA), '', 'the employer was not let in');
    for (const who of [REC, OUT, STAFF])
      no(() => fn('network_grant', who, 'event', firm, GAME, true, ''), /administrators only/);
    fn('network_grant', ADMIN, 'event', firm, GAME, true, '');
    assert.equal(fn('employer_can_see', REC, firm, ANA), 'event');
    pg.sql(
      `update public.hosted_competitions set ended_at = now() - interval '200 days' where id = '${GAME}'`,
    );
    assert.equal(fn('employer_can_see', REC, firm, ANA), '', 'it ends six months after the event');
    pg.sql(`update public.hosted_competitions set ended_at = null where id = '${GAME}'`);
    fn('professional_event_choose', ANA, GAME, false, 'v1-test');
    assert.equal(fn('employer_can_see', REC, firm, ANA), '');
    assert.equal(
      pg.sql(
        `select count(*) from public.professional_consents where scope = 'event' and competition_id = '${GAME}'`,
      ),
      '2',
    );
    fn('professional_event_choose', ANA, GAME, true, 'v1-test');
  });

  await t.test('a capability is one right, and none of them recruits', () => {
    no(
      () => fn('network_grant', REC, 'capability', OUT, 'judging', true, ''),
      /administrators only/,
    );
    no(
      () => fn('network_grant', ADMIN, 'capability', OUT, 'recruiting', true, ''),
      /check constraint/,
    );
    for (const c of ['judging', 'sponsorship', 'academic'])
      fn('network_grant', ADMIN, 'capability', OUT, c, true, 'agreed');
    assert.equal(fn('employer_seat', OUT, firm), '');
    assert.equal(fn('employer_can_see', OUT, firm, ANA), '');
  });

  await t.test('a block and a suspension end every look', () => {
    pg.sql(`insert into public.user_blocks values ('${ANA}', '${REC}')`);
    assert.equal(fn('employer_can_see', REC, firm, ANA), '');
    no(() => fn('professional_connect', REC, ANA, 'Hello', firm), /not found/);
    pg.sql(`delete from public.user_blocks`);
    fn('employer_decide', ADMIN, firm, 'suspend', 'checking');
    assert.equal(fn('employer_can_see', REC, firm, ANA), '');
    no(() => fn('professional_connect', REC, ANA, 'Hello', firm), /not an approved employer/);
    fn('employer_decide', ADMIN, firm, 'restore', 'checked');
    assert.equal(fn('employer_can_see', REC, firm, ANA), 'event');
  });

  await t.test('looks are counted, and there is an end to them', () => {
    pg.sql(
      `insert into public.employer_activity (employer_id, actor, action) select '${firm}', '${REC}', 'search' from generate_series(1, 150)`,
    );
    no(() => fn('employer_act', REC, firm, 'search'), /enough for today/);
    no(() => srv(`delete from public.employer_activity`), /permission denied/);
  });

  await t.test('a card has one address at a time, and an old one stays dead', () => {
    const code = (x) => x.repeat(20);
    no(() => fn('professional_card_act', STAFF, 'on', code('a'), 'v1-test'), /no profile/);
    fn('professional_card_act', ANA, 'on', code('a'), 'v1-test');
    no(() => fn('professional_card_act', ANA, 'on', code('b'), 'v1-test'), /already on/);
    srv(
      `update public.professional_cards set shows = '{"credentials": []}' where user_id = '${ANA}'`,
    );
    fn('professional_card_act', ANA, 'replace', code('b'), 'v1-test');
    assert.equal(
      pg.sql(
        `select string_agg(code, ',') from public.professional_cards where user_id = '${ANA}' and revoked_at is null`,
      ),
      code('b'),
    );
    no(() => srv(`update public.professional_cards set revoked_at = null`), /permission denied/);
    no(() => fn('professional_card_act', BEN, 'on', code('a'), 'v1-test'), /duplicate key/);
    fn('professional_card_act', ANA, 'off', null, 'v1-test');
    assert.equal(
      pg.sql(
        `select count(*) from public.professional_cards where user_id = '${ANA}' and revoked_at is null`,
      ),
      '0',
    );
    assert.equal(
      pg.sql(`select employer_on from public.professional_profiles where user_id = '${ANA}'`),
      'f',
      'a card is not employer consent',
    );
  });

  await t.test('a connection is asked for by one and accepted by the other', () => {
    const c = fn('professional_connect', REC, ANA, 'We met at the event', firm, GAME);
    no(() => fn('professional_connect', ANA, REC, ''), /duplicate key/);
    no(() => fn('professional_connection_act', c, REC, 'accept'), /not possible/);
    no(() => fn('professional_connection_act', c, OUT, 'accept'), /not found/);
    no(
      () => srv(`update public.professional_connections set state = 'accepted'`),
      /permission denied/,
    );
    assert.equal(fn('professional_connection_act', c, ANA, 'accept'), 'accepted');
    no(() => fn('professional_connection_act', c, ANA, 'accept'), /not possible/);
    assert.equal(fn('professional_connection_act', c, ANA, 'remove'), 'removed');
    no(() => fn('professional_connect', REC, ANA, 'Again'), /asked recently/);
    no(() => fn('professional_connect', OUT, ANA, '', firm), /not an approved employer/);
    no(() => fn('professional_connect', OUT, STAFF, ''), /not found/);
  });

  await t.test('deleting an account takes its card, choices and saved entries', () => {
    pg.sql(
      `delete from public.professional_recommendations; delete from auth.users where id = '${ANA}'`,
    );
    assert.equal(
      pg.sql(`select (select count(*) from public.professional_cards) + (select count(*) from public.employer_candidates)
        + (select count(*) from public.professional_event_people) + (select count(*) from public.professional_connections)`),
      '0',
    );
  });
});
