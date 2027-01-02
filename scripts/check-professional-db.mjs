/**
 * SQL 23 (docs/security/sql/23_PROFESSIONAL_IDENTITY.md), run exactly as written on a throwaway local Postgres.
 * The wrong person is refused at every step. Part of: npm run test:professional
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';

const doc = readFileSync('docs/security/sql/23_PROFESSIONAL_IDENTITY.md', 'utf8');
const block = (head) => doc.split(`\n## ${head}\n`)[1].split('```sql\n')[1].split('```')[0];
const u = (n) => `aaaaaaaa-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const [ANA, BEN, EXEC, EXEC2, OUT, OLD] = [1, 2, 3, 4, 5, 6].map(u);
const ORG = 'cccccccc-0000-4000-8000-000000000001';
const ORG2 = 'cccccccc-0000-4000-8000-000000000002';

const SCHEMA = `
  create table if not exists public.organizations (id uuid primary key, name text, is_active boolean default true);
  create table if not exists public.org_members (id uuid primary key default gen_random_uuid(), user_id uuid, org_id uuid,
    role text, is_active boolean default true);
  create table public.protected_resources (kind text, name text, access text, public_rows text, visitors boolean, primary key (kind, name));
  create or replace function public.second_step_done() returns boolean language sql as 'select true';`;
const PEOPLE = `
  insert into auth.users (id) values ${[ANA, BEN, EXEC, EXEC2, OUT, OLD].map((x) => `('${x}')`).join(',')};
  insert into public.organizations (id, name) values ('${ORG}', 'Council One'), ('${ORG2}', 'Council Two');
  insert into public.org_members (user_id, org_id, role, is_active) values ('${ANA}', '${ORG}', 'analyst', true),
    ('${BEN}', '${ORG}', 'analyst', true), ('${EXEC}', '${ORG}', 'executive', true),
    ('${EXEC2}', '${ORG2}', 'executive', true), ('${OLD}', '${ORG}', 'executive', false);`;

test('SQL 23 on a local database', async (t) => {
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
  const act = (w, who, step) =>
    srv(`select public.professional_work_act('${w}', '${who}', '${step}')`);
  let n = 0;
  const draft = (who, cols = {}) => {
    const c = {
      title: `'Work ${(n += 1)}'`,
      kind: `'research_report'`,
      roles: `'{lead_author}'`,
      ...cols,
    };
    return srv(
      `insert into public.professional_works (user_id, ${Object.keys(c).join(', ')}) values ('${who}', ${Object.values(c).join(', ')}) returning id`,
    );
  };
  const council = { org_id: `'${ORG}'`, source_kind: `'council_note'` };
  const note = () => `'dddddddd-0000-4000-8000-0000000000${String((n += 1)).padStart(2, '0')}'`;
  const status = (w) => pg.sql(`select status from public.professional_works where id = '${w}'`);

  await t.test('runs twice, and its check agrees', () => {
    assert.equal(pg.sql(block('Before')), '0|t');
    pg.sql(block('Run'));
    pg.sql(block('Run'));
    assert.equal(pg.sql(block('Check')), '7|0|f|f|t');
    pg.sql(PEOPLE);
    for (const [i, x] of [ANA, BEN].entries())
      srv(
        `insert into public.professional_profiles (user_id, handle) values ('${x}', 'abcdefghijk${i}') returning handle`,
      );
  });

  await t.test('a browser reaches nothing, signed in or not', () => {
    for (const role of ['anon', 'authenticated'])
      for (const x of [
        'profiles',
        'consents',
        'links',
        'works',
        'work_people',
        'work_events',
        'recommendations',
      ])
        no(() => as(role, `select count(*) from public.professional_${x}`), /permission denied/);
    no(
      () =>
        as(
          'authenticated',
          `select public.professional_set_visibility('${ANA}', 'public', true, 'v1-test')`,
        ),
      /permission denied/,
    );
    no(
      () =>
        as('authenticated', `select public.professional_work_act('${ANA}', '${ANA}', 'request')`),
      /permission denied/,
    );
  });

  await t.test('private until the owner says so, and every answer is kept', () => {
    const now = () =>
      pg.sql(
        `select public_on, network_on, employer_on from public.professional_profiles where user_id = '${ANA}'`,
      );
    assert.equal(now(), 'f|f|f');
    no(
      () =>
        srv(`update public.professional_profiles set public_on = true where user_id = '${ANA}'`),
      /permission denied/,
    );
    srv(`select public.professional_set_visibility('${ANA}', 'public', true, 'v1-test')`);
    assert.equal(now(), 't|f|f', 'public does not turn on the others');
    srv(`select public.professional_set_visibility('${ANA}', 'public', false, 'v1-test')`);
    assert.equal(
      pg.sql(
        `select string_agg(granted::text, ',' order by id) from public.professional_consents where user_id = '${ANA}'`,
      ),
      'true,false',
    );
    no(() => srv(`update public.professional_consents set granted = true`), /permission denied/);
    no(() => srv(`delete from public.professional_consents`), /permission denied/);
    no(
      () => srv(`select public.professional_set_visibility('${OUT}', 'public', true, 'v1-test')`),
      /no profile/,
    );
  });

  await t.test('own work: the owner asks, and it is out; then it is fixed', () => {
    const w = draft(ANA);
    no(() => act(w, BEN, 'request'), /not yours/);
    no(
      () => srv(`update public.professional_works set status = 'published' where id = '${w}'`),
      /permission denied/,
    );
    assert.equal(act(w, ANA, 'request'), 'published');
    no(
      () => srv(`update public.professional_works set title = 'Changed later' where id = '${w}'`),
      /only a draft/,
    );
    no(() => srv(`delete from public.professional_works where id = '${w}'`), /only a draft/);
    no(() => act(w, BEN, 'withdraw'), /not yours/);
    const fix = draft(ANA, { title: `'Better title'`, supersedes: `'${w}'`, version: '2' });
    no(() => draft(ANA, { supersedes: `'${w}'`, version: '2' }), /one_correction/);
    assert.equal(status(w), 'published', 'the old one stands until the new one is out');
    act(fix, ANA, 'request');
    assert.deepEqual([status(w), status(fix)], ['superseded', 'published']);
    assert.equal(act(fix, ANA, 'withdraw'), 'withdrawn');
    no(() => draft(BEN, { supersedes: `'${w}'`, version: '2' }), /follows what it corrects/);
  });

  await t.test('a work cannot be born published or approved', () => {
    no(
      () =>
        pg.sql(
          `insert into public.professional_works (user_id, kind, title, roles, status, published, published_at) values ('${ANA}', 'other', 'Forged', '{x}', 'published', '{}', now())`,
        ),
      /starts as a draft/,
    );
    no(
      () =>
        pg.sql(
          `insert into public.professional_works (user_id, kind, title, roles, org_id, org_approved_by) values ('${ANA}', 'other', 'Forged', '{x}', '${ORG}', '${EXEC}')`,
        ),
      /starts as a draft/,
    );
  });

  await t.test('council work waits for another executive of that council', () => {
    no(() => draft(OUT, { ...council, source_id: note() }), /not a member/);
    const w = draft(ANA, { ...council, source_id: note() });
    assert.equal(act(w, ANA, 'request'), 'requested');
    for (const who of [ANA, BEN, EXEC2, OLD, OUT])
      no(() => act(w, who, 'council_approve'), /another executive/);
    assert.equal(act(w, EXEC, 'council_return'), 'draft');
    act(w, ANA, 'request');
    assert.equal(act(w, EXEC, 'council_approve'), 'published');
    no(() => act(w, EXEC2, 'withdraw'), /not yours/);
    assert.equal(act(w, EXEC, 'withdraw'), 'withdrawn', 'the council can take it back');
    const own = draft(EXEC, { ...council, source_id: note() });
    act(own, EXEC, 'request');
    no(() => act(own, EXEC, 'council_approve'), /another executive/);
  });

  await t.test('an archived council approves nothing', () => {
    const w = draft(ANA, { ...council, source_id: note() });
    act(w, ANA, 'request');
    pg.sql(`update public.organizations set is_active = false where id = '${ORG}'`);
    no(() => act(w, EXEC, 'council_approve'), /another executive/);
    pg.sql(`update public.organizations set is_active = true where id = '${ORG}'`);
  });

  await t.test('nobody is credited without agreeing, and a credit is not rewritten', () => {
    const w = draft(ANA);
    srv(
      `insert into public.professional_work_people (work_id, user_id, roles) values ('${w}', '${BEN}', '{analyst}') returning 1`,
    );
    no(
      () =>
        srv(`update public.professional_work_people set state = 'accepted' where work_id = '${w}'`),
      /permission denied/,
    );
    assert.equal(act(w, ANA, 'request'), 'requested');
    no(() => act(w, OUT, 'accept'), /not named/);
    no(
      () =>
        srv(
          `insert into public.professional_work_people (work_id, user_id, roles) values ('${w}', '${OUT}', '{x}')`,
        ),
      /while it is a draft/,
    );
    act(w, ANA, 'recall');
    act(w, ANA, 'request');
    assert.equal(act(w, BEN, 'accept'), 'published');
    const credited = `select jsonb_array_length(published->'people') from public.professional_works where id = '${w}'`;
    assert.equal(pg.sql(credited), '1');
    no(
      () =>
        pg.sql(
          `update public.professional_work_people set roles = '{lead_author}' where work_id = '${w}'`,
        ),
      /not rewritten/,
    );
    no(
      () => pg.sql(`update public.professional_works set published = '{}' where id = '${w}'`),
      /stays as it was/,
    );
    act(w, BEN, 'decline');
    assert.equal(
      pg.sql(`select state from public.professional_work_people where work_id = '${w}'`),
      'withdrawn',
    );
    const other = draft(ANA);
    srv(
      `insert into public.professional_work_people (work_id, user_id, roles) values ('${other}', '${BEN}', '{analyst}') returning 1`,
    );
    act(other, ANA, 'request');
    assert.equal(act(other, BEN, 'decline'), 'published');
    assert.equal(pg.sql(credited.replace(w, other)), '0', 'who declined is not on it');
  });

  await t.test('asking and approving at the same moment publishes once', async () => {
    const w = draft(ANA, { ...council, source_id: note() });
    srv(
      `insert into public.professional_work_people (work_id, user_id, roles) values ('${w}', '${BEN}', '{analyst}') returning 1`,
    );
    act(w, ANA, 'request');
    const both = await pg.parallel([
      `select public.professional_work_act('${w}', '${BEN}', 'accept')`,
      `select public.professional_work_act('${w}', '${EXEC}', 'council_approve')`,
      `select public.professional_work_act('${w}', '${EXEC}', 'council_approve')`,
    ]);
    assert.ok(both.filter((x) => x.code === 0).length >= 2, JSON.stringify(both));
    assert.equal(status(w), 'published');
    assert.equal(
      pg.sql(
        `select count(*) from public.professional_work_events where work_id = '${w}' and step = 'published'`,
      ),
      '1',
    );
  });

  await t.test('one record becomes one work', () => {
    const id = note();
    draft(ANA, { ...council, source_id: id });
    no(() => draft(ANA, { ...council, source_id: id }), /professional_works_source/);
  });

  await t.test('a recommendation: one writes it, the other decides if it is shown', () => {
    const ask = () =>
      srv(
        `insert into public.professional_recommendations (about_id, author_id, relationship) values ('${ANA}', '${BEN}', 'worked_with') returning id`,
      );
    const r = ask();
    const go = (who, step, body = 'null') =>
      srv(`select public.professional_recommendation_act('${r}', '${who}', '${step}', ${body})`);
    const words = `'Ben writes at least twenty characters here.'`;
    no(ask, /professional_recommendations_open/);
    no(() => go(ANA, 'write', words), /not possible/);
    no(() => go(ANA, 'show'), /not possible/);
    no(() => go(BEN, 'write', `'short'`), /check constraint/);
    no(() => go(OUT, 'write', words), /not found/);
    assert.equal(go(BEN, 'write', words), 'written');
    no(() => go(BEN, 'show'), /not possible/);
    assert.equal(go(ANA, 'show'), 'shown');
    assert.equal(go(BEN, 'write', words), 'written', 'new words are agreed to again');
    assert.equal(go(BEN, 'withdraw'), 'withdrawn');
    no(() => go(ANA, 'show'), /not possible/);
    no(
      () =>
        srv(
          `update public.professional_recommendations set body = 'Words that were never written'`,
        ),
      /permission denied/,
    );
    no(
      () =>
        srv(
          `insert into public.professional_recommendations (about_id, author_id, relationship) values ('${ANA}', '${ANA}', 'other')`,
        ),
      /check constraint/,
    );
  });

  await t.test('a share link ends, and deleting an account takes everything of theirs', () => {
    no(
      () =>
        srv(
          `insert into public.professional_links (user_id, digest, expires_at) values ('${ANA}', repeat('a', 64), now() + interval '3 years')`,
        ),
      /check constraint/,
    );
    srv(
      `insert into public.professional_links (user_id, digest, expires_at) values ('${ANA}', repeat('a', 64), now() + interval '30 days') returning 1`,
    );
    pg.sql(`delete from auth.users where id = '${BEN}'`);
    pg.sql(`delete from auth.users where id = '${ANA}'`);
    assert.equal(
      pg.sql(`select (select count(*) from public.professional_profiles) + (select count(*) from public.professional_works where user_id = '${ANA}')
      + (select count(*) from public.professional_consents) + (select count(*) from public.professional_links) + (select count(*) from public.professional_work_people)`),
      '0',
    );
  });
});
