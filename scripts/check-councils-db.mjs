/**
 * SQL 25 (docs/security/sql/25_COUNCIL_DIRECTORY.md), run as written on a throwaway local Postgres, on top of SQL 23 and 24.
 * The wrong person is refused at every step. Part of: npm run test:councils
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
const S = '25_COUNCIL_DIRECTORY';
const u = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const [ANA, EXEC, OUT, ADMIN, ADMIN2, STAFF, EXEC2] = [1, 2, 3, 4, 5, 6, 7].map(u);
const ORG = 'cccccccc-0000-4000-8000-000000000001';
const ORG2 = 'cccccccc-0000-4000-8000-000000000002';
const COHORT = 'dddddddd-0000-4000-8000-000000000001';

const SCHEMA = `
  create table if not exists public.organizations (id uuid primary key, name text, is_active boolean default true);
  create table if not exists public.org_members (id uuid primary key default gen_random_uuid(), user_id uuid, org_id uuid, role text, is_active boolean default true);
  create table if not exists public.protected_resources (kind text, name text, access text, public_rows text, visitors boolean, primary key (kind, name));
  create or replace function public.second_step_done() returns boolean language sql as 'select true';
  create table if not exists public.admin_users (user_id uuid primary key, role text not null, status text not null);
  create table if not exists public.user_blocks (blocker_id uuid, blocked_id uuid);
  create table if not exists public.hosted_competitions (id uuid primary key, status text not null default 'active', ended_at timestamptz, trading_ends_at timestamptz);
  create table if not exists public.hosted_competition_participants (competition_id uuid, user_id uuid, status text);
  create table if not exists public.org_application_forms (id uuid primary key default gen_random_uuid(), org_id uuid not null, cohort_id uuid, fields jsonb, public_slug text unique, is_open boolean default false);
  create table if not exists public.org_applicants (id uuid primary key default gen_random_uuid(), org_id uuid not null, cohort_id uuid not null, full_name text not null,
    email text, program text, year text, resume_url text, sample_pitch_url text, responses jsonb, stage text not null, source text);`;

test('SQL 25 on a local database', async (t) => {
  const pg = await startPg({ extraSchema: SCHEMA });
  if (!pg) return t.skip('no local Postgres');
  t.after(() => pg.stop());
  const as = (role, text) => pg.sql(`set role ${role}; ${text}`).split('\n').pop();
  const no = (fn, re) =>
    assert.throws(
      fn,
      (e) => re.test(String(e.stderr || e.message)) || assert.fail(String(e.stderr)),
    );
  const q = (v) =>
    v === null || v === undefined
      ? 'null'
      : typeof v === 'boolean'
        ? String(v)
        : typeof v === 'object'
          ? `'${JSON.stringify(v)}'::jsonb`
          : `'${v}'`;
  const fn = (name, ...a) => as('service_role', `select public.${name}(${a.map(q).join(', ')})`);
  const hex = (x) => x.repeat(64);

  pg.sql(part('23_PROFESSIONAL_IDENTITY', 'Run'));
  pg.sql(part('24_EMPLOYERS_CARDS_CONNECTIONS', 'Run'));
  await t.test('runs twice, and its check agrees', () => {
    assert.equal(pg.sql(part(S, 'Before')), '10|0|0');
    pg.sql(
      `insert into public.org_application_forms (org_id, cohort_id, public_slug, is_open) values ('${ORG}', '${COHORT}', 'openbefore', true)`,
    );
    pg.sql(part(S, 'Run'));
    pg.sql(part(S, 'Run'));
    assert.equal(pg.sql(part(S, 'Check')), '8|0|0|0|t');
    assert.equal(
      pg.sql(`select public_page from public.org_application_forms`),
      'f',
      'a form that was open is not published by this',
    );
  });
  pg.sql(`insert into auth.users (id) values ${[ANA, EXEC, OUT, ADMIN, ADMIN2, STAFF, EXEC2].map((x) => `('${x}')`).join(',')};
    insert into public.admin_users values ('${ADMIN}', 'administrator', 'active'), ('${ADMIN2}', 'administrator', 'active'), ('${STAFF}', 'staff', 'active');
    insert into public.organizations (id, name) values ('${ORG}', 'Council One'), ('${ORG2}', 'Council Two');
    insert into public.org_members (user_id, org_id, role) values ('${ANA}', '${ORG}', 'analyst'), ('${EXEC}', '${ORG}', 'executive'), ('${EXEC2}', '${ORG2}', 'executive');`);

  let one;
  let two;
  const save = (who, id, x = {}) =>
    fn('council_listing_save', who, id, {
      about: 'We invest.',
      sections: {},
      specializations: ['Valuation'],
      ...x,
    });
  const listed = (id) => pg.sql(`select listed from public.council_listings where id = '${id}'`);

  await t.test(
    'only an administrator adds a listing, and a new one is not in the directory',
    () => {
      for (const who of [ANA, EXEC, STAFF])
        no(
          () =>
            fn('council_listing_admin', who, null, 'create', {
              slug: 'one',
              name: 'One',
              university: 'U',
            }),
          /administrators only/,
        );
      one = fn('council_listing_admin', ADMIN, null, 'create', {
        slug: 'council-one',
        name: 'Council One',
        university: 'Example University',
      });
      two = fn('council_listing_admin', ADMIN, null, 'create', {
        slug: 'council-two',
        name: 'Council Two',
        university: 'Example College',
      });
      assert.equal(listed(one), 'f');
      no(
        () => as('service_role', `update public.council_listings set listed = true`),
        /permission denied/,
      );
      no(() => as('authenticated', `select * from public.council_claims`), /permission denied/);
      no(() => fn('council_listing_admin', ADMIN, one, 'verify', {}), /nobody speaks for it/);
    },
  );

  await t.test('an executive of the linked council manages it, nobody from another', () => {
    no(() => save(EXEC, one), /not found/, 'not linked yet');
    fn('council_listing_admin', ADMIN, one, 'link', { org: ORG });
    save(EXEC, one, { listed: true });
    assert.equal(listed(one), 't');
    for (const who of [ANA, EXEC2, OUT]) no(() => save(who, one), /not found/);
    fn('council_listing_admin', ADMIN, one, 'verify', {});
    fn('council_listing_admin', ADMIN, one, 'suspend', { reason: 'checking' });
    assert.equal(listed(one), 'f');
    no(() => save(EXEC, one, { listed: true }), /suspended/);
    fn('council_listing_admin', ADMIN, one, 'restore', {});
    assert.equal(listed(one), 'f', 'restoring does not publish');
  });

  await t.test('a claim opens nothing until an administrator who did not make it agrees', () => {
    const c = fn(
      'council_claim_ask',
      OUT,
      two,
      'President',
      'My name is on the council page of the university.',
    );
    no(
      () =>
        fn(
          'council_claim_ask',
          OUT,
          two,
          'President',
          'My name is on the council page of the university.',
        ),
      /duplicate key/,
    );
    assert.equal(fn('council_listing_can_manage', OUT, two), 'f');
    for (const who of [OUT, EXEC, STAFF])
      no(() => fn('council_claim_act', who, c, 'approve', 'checked'), /administrators only/);
    no(() => fn('council_claim_act', ADMIN, c, 'approve', ''), /say why/);
    fn('council_claim_act', ADMIN, c, 'review');
    fn('council_claim_act', ADMIN, c, 'approve', 'called the faculty office');
    assert.equal(fn('council_listing_can_manage', OUT, two), 't');
    assert.equal(fn('council_listing_can_manage', OUT, one), 'f');
    assert.equal(
      pg.sql(`select count(*) from public.org_members where user_id = '${OUT}'`),
      '0',
      'and no membership',
    );
    no(() => fn('council_claim_act', ADMIN, c, 'reject', 'again'), /not possible/);
    const own = fn(
      'council_claim_ask',
      ADMIN2,
      two,
      'Advisor',
      'I advise this council since last year.',
    );
    no(() => fn('council_claim_act', ADMIN2, own, 'approve', 'me'), /someone else decides/);
    no(() => fn('council_claim_act', ANA, own, 'withdraw'), /not found/);
    fn('council_listing_admin', ADMIN, two, 'remove_manager', { user: OUT });
    assert.equal(fn('council_listing_can_manage', OUT, two), 'f');
  });

  await t.test('a member is named only by themselves, and only while a member', () => {
    assert.equal(fn('council_listing_name_me', ANA, one, true), 't');
    for (const who of [OUT, EXEC2])
      no(() => fn('council_listing_name_me', who, one, true), /not a member/);
  });

  await t.test('a pilot has an end and gives nothing', () => {
    no(() => fn('council_pilot_save', EXEC, one, {}), /administrators only/);
    fn('council_pilot_save', ADMIN, one, { starts_on: '2027-02-01' });
    assert.equal(pg.sql(`select ends_on - starts_on from public.council_pilots`), '90');
    no(
      () =>
        fn('council_pilot_save', ADMIN, one, { starts_on: '2027-02-01', ends_on: '2028-02-01' }),
      /check constraint/,
    );
  });

  await t.test('an application needs an open, public form, and one address applies once', () => {
    const apply = (slug, mail, key) =>
      fn('council_apply', slug, hex(mail), hex(key), {
        name: 'Sam Example',
        email: 'sam@example.com',
        responses: { Why: 'Because' },
      });
    no(() => apply('openbefore', 'a', 'b'), /closed/, 'open inside the council is not public');
    pg.sql(`update public.org_application_forms set public_page = true`);
    assert.equal(apply('openbefore', 'a', 'b'), 't');
    assert.equal(
      pg.sql(`select stage || '|' || org_id from public.org_applicants`),
      `applied|${ORG}`,
    );
    no(() => apply('openbefore', 'a', 'c'), /already applied/);
    pg.sql(`update public.org_application_forms set closes_at = now() - interval '1 hour'`);
    no(() => apply('openbefore', 'd', 'e'), /closed/);
    pg.sql(
      `update public.org_application_forms set closes_at = null; update public.organizations set is_active = false where id = '${ORG}'`,
    );
    no(() => apply('openbefore', 'd', 'e'), /closed/, 'an archived council takes nobody');
    no(() => apply('nothere', 'd', 'e'), /closed/);
  });

  await t.test('a demonstration pass ends', () => {
    no(
      () =>
        fn('demo_pass_act', EXEC, 'make', {
          digest: hex('1'),
          label: 'Prospect',
          scenes: ['card'],
          days: 7,
        }),
      /administrators only/,
    );
    assert.equal(
      fn('demo_pass_act', ADMIN, 'make', {
        digest: hex('1'),
        label: 'Prospect',
        scenes: ['card'],
        days: 7,
      }),
      '{card}',
    );
    no(
      () =>
        fn('demo_pass_act', ADMIN, 'make', {
          digest: hex('2'),
          label: 'Prospect',
          scenes: ['card'],
          days: 400,
        }),
      /check constraint/,
    );
    no(
      () =>
        fn('demo_pass_act', ADMIN, 'make', {
          digest: hex('2'),
          label: 'Prospect',
          scenes: ['admin'],
          days: 7,
        }),
      /check constraint/,
    );
    assert.equal(fn('demo_pass_act', null, 'open', { digest: hex('1') }), '{card}');
    assert.equal(fn('demo_pass_act', null, 'open', { digest: hex('9') }), '');
    fn('demo_pass_act', ADMIN, 'end', { id: pg.sql(`select id from public.demo_passes`) });
    assert.equal(fn('demo_pass_act', null, 'open', { digest: hex('1') }), '');
  });
});
