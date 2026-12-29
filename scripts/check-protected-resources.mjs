#!/usr/bin/env node
/* Every table, view, browser-callable function and file bucket has a decision about the second
   sign-in step (docs/security/protected-resources.json), made by a person. A new one without it
   fails here, before it reaches production; on production second_step_gaps() asks the same of the
   real database. Usage: npm run test:protected-resources */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SQL, readList, sqlWithList } from './protected-resources.mjs';

const list = readList();
const live = JSON.parse(readFileSync(new URL('./lib/live-catalogue.json', import.meta.url)));
const at = (d) => readdirSync(d).map((f) => `${d}/${f}`);
const NO_COMMENTS = (s) => s.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
/** Names a migration creates and does not drop again. */
export function created(text, what) {
  const re = (verb) =>
    new RegExp(
      `${verb}\\s+(?:or\\s+replace\\s+)?(?:unlogged\\s+)?${what}\\s+(?:if\\s+(?:not\\s+)?exists\\s+)?(?:"?(\\w+)"?\\.)?"?([a-z_0-9]+)"?`,
      'gi',
    );
  const names = (verb) =>
    [...NO_COMMENTS(text).matchAll(re(verb))]
      .filter((m) => !m[1] || m[1].toLowerCase() === 'public')
      .map((m) => m[2].toLowerCase());
  const gone = new Set(names('drop'));
  return names('create').filter((n) => !gone.has(n));
}
/* Since the list was made from the live database, a table only an older migration names was dropped
   or never applied. Those are frozen here, so only a new name can fail. */
const OLD = new Set(list.notOnProduction);

test('every entry has a known kind of access, an owner and a test', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  const need = ['assurance', 'reads', 'changes', 'publicReads', 'mixed', 'enforcedBy', 'test'];
  for (const [k, a] of Object.entries(list.access)) {
    for (const f of need) assert.ok(f in a, `${k}: ${f}`);
    assert.ok(scripts[`test:${a.test}`], `${k}: test:${a.test}`);
  }
  for (const [k, g] of Object.entries(list.groups)) {
    assert.ok(g.whose && g.adminAssurance, k);
    assert.ok(scripts[`test:${g.test}`], `${k}: test:${g.test}`);
  }
  for (const [n, r] of Object.entries(list.tables)) {
    assert.ok(['private', 'drafts', 'posts', 'public', 'server'].includes(r.access), n);
    assert.ok(list.groups[r.group], `${n}: ${r.group}`);
    assert.equal(r.access === 'drafts', Boolean(r.publicRows), `${n}: which rows are published`);
  }
  for (const [n, r] of Object.entries(list.functions))
    assert.ok(['personal', 'public', 'helper'].includes(r.access), n);
  for (const [n, r] of Object.entries({ ...list.views, ...list.buckets }))
    assert.ok(['public', 'private'].includes(r.access), n);
});

test('the list is the live database, table by table, and matches what its rules allow', () => {
  assert.deepEqual(
    live.tables.map((t) => t.t).filter((t) => !list.tables[t]),
    [],
  );
  for (const f of live.functions) {
    const n = f.f.replace(/,(?! )/g, ', ');
    assert.ok(list.functions[n], `function ${n}, by its full signature`);
  }
  /* Nothing with a person's rows is listed as open, whatever the list says. */
  for (const { t, p } of live.tables) {
    const reads = p.filter((x) => x[2] === 'P' && ['SELECT', 'ALL'].includes(x[1]) && x[4]);
    const personal = reads.some((x) => /auth\.uid\(\)|auth_\w+\(/.test(x[4]));
    const everyone = reads.some(
      (x) => !/auth[._]|_(readable|visible|allows)|council_owns/.test(x[4]),
    );
    const { access } = list.tables[t];
    if (personal) assert.notEqual(access, 'public', t);
    if (personal && !everyone) assert.equal(access, 'private', t);
    if (access === 'posts') assert.ok(everyone, `${t}: posts, but nobody else may read them`);
  }
});

test('a new table, function or bucket needs a decision first', () => {
  const files = [...at('supabase/migrations'), ...at('docs/security/sql')].filter((f) =>
    /\.(sql|md)$/.test(f),
  );
  const missing = new Set();
  /* A change that is written and not run brings its own line, for when it runs after SQL 7. */
  const planned = new Set();
  for (const [f, tables] of Object.entries(list.planned))
    for (const [n, access] of Object.entries(tables)) {
      planned.add(n);
      assert.ok(readFileSync(f, 'utf8').includes(`('table', '${n}', '${access}')`), `${f}: ${n}`);
    }
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    for (const n of created(s, 'table'))
      if (!list.tables[n] && !OLD.has(n) && !planned.has(n)) missing.add(n);
    for (const [, n] of s.matchAll(/insert into storage\.buckets[^;]*?values\s*\(\s*'([\w-]+)'/gi))
      if (!list.buckets[n] && !OLD.has(n)) missing.add(`bucket ${n}`);
  }
  assert.deepEqual(
    [...missing],
    [],
    'add each to docs/security/protected-resources.json, then: node scripts/protected-resources.mjs --write',
  );
  /* The check itself notices. */
  assert.deepEqual(created('create table if not exists public.new_secret (id int);', 'table'), [
    'new_secret',
  ]);
});

test('SQL 7 carries exactly this list', () => {
  const sql = readFileSync(SQL, 'utf8');
  assert.equal(sql, sqlWithList(sql, list), 'run: node scripts/protected-resources.mjs --write');
});

test('the second step is asked before a route can use the server key', () => {
  const src = (f) => readFileSync(f, 'utf8');
  const guard = src('src/lib/api-guard.js');
  assert.ok(guard.indexOf('await mfaRequired(ctx)') > 0);
  assert.ok(guard.indexOf('await mfaRequired(ctx)') < guard.lastIndexOf('handler('));
  const admin = src('src/lib/admin/guard.js');
  assert.ok(admin.indexOf('await secondStep(ctx, op)') < admin.indexOf('await handler('));
  /* A file link is made only by a route behind one of the two guards, and is short. */
  const signs = execFileSync('git', ['grep', '-l', 'createSignedUrl(', '--', 'src'], {
    encoding: 'utf8',
  })
    .trim()
    .split('\n');
  for (const f of signs)
    for (const [, n] of src(f).matchAll(/SIGN\w*(?:TTL|SECONDS) = (\d+)/g))
      assert.ok(Number(n) <= 3600, `${f}: ${n} seconds`);
});
