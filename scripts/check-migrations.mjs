#!/usr/bin/env node
/* The files that record what was done to the database keep their word (docs/security/MIGRATIONS.md): a file that
   was merged never changes, a new one comes after the last, has a name of its own, and says so when it removes
   something. Usage: npm run test:migrations; after adding a file: npm run migrations:lock */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const DIR = 'supabase/migrations';
/* One line for each file, as sha256sum writes it. Not JSON: a name beside a long checksum looks like a key to a scanner. */
const LOCK = 'supabase/migrations.lock';
const readLock = () =>
  Object.fromEntries(
    readFileSync(LOCK, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split(/\s+/).reverse()),
  );
/* Two files each, from before this check. Which of the two ran first cannot be told from the name. */
const TWICE = [
  '20260325120000',
  '20260327120000',
  '20260416120000',
  '20260602000000',
  '20260616000000',
  '20260726000000',
  '20260803000000',
  '20260920120000',
  '20261127090000',
];

/** What removes rows, columns or tables, outside comments and function bodies. */
export function removes(sql) {
  const s = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "''");
  return [
    ...s.matchAll(
      /\b(drop\s+table|drop\s+schema|truncate|delete\s+from|drop\s+column|disable\s+row\s+level\s+security|disable\s+trigger)\b[^;]{0,80}/gi,
    ),
  ].map((m) => m[0].replace(/\s+/g, ' ').trim());
}

/** What is wrong with a set of files: [{ name, sql }], against the lock { name: sha }. */
export function faults(files, lock) {
  const no = [];
  const last = Object.keys(lock).sort().at(-1)?.slice(0, 14) || '';
  const seen = new Map();
  for (const { name, sql } of files) {
    const version = name.slice(0, 14);
    if (seen.has(version) && !TWICE.includes(version))
      no.push(`${name}: same number as ${seen.get(version)}`);
    seen.set(version, name);
    const sha = createHash('sha256').update(sql).digest('hex');
    if (lock[name]) {
      if (lock[name] !== sha) no.push(`${name}: was merged, so it never changes. Write a new file`);
      continue;
    }
    if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(name))
      no.push(`${name}: call it YYYYMMDDHHMMSS_what_it_does.sql`);
    no.push(`${name}: not in the lock yet. Run npm run migrations:lock`);
    if (version <= last) no.push(`${name}: its number is before the last one (${last})`);
    const gone = removes(sql);
    if (gone.length && !/^-- Approved by the owner: .{10,}/m.test(sql))
      no.push(
        `${name}: removes something (${gone[0]}). Add "-- Approved by the owner: <date, what>"`,
      );
  }
  for (const name of Object.keys(lock))
    if (!files.some((f) => f.name === name)) no.push(`${name}: was merged, and is gone`);
  return no;
}

const files = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((name) => ({ name, sql: readFileSync(`${DIR}/${name}`, 'utf8') }));

if (process.argv.includes('--lock')) {
  let lock = {};
  try {
    lock = readLock();
  } catch {
    /* the first time */
  }
  const no = Object.keys(lock).length
    ? faults(files, lock).filter((x) => !/not in the lock/.test(x))
    : [];
  if (no.length) {
    console.error(no.join('\n'));
    process.exit(1);
  }
  for (const f of files) lock[f.name] ??= createHash('sha256').update(f.sql).digest('hex');
  writeFileSync(LOCK, `${files.map((f) => `${lock[f.name]}  ${f.name}`).join('\n')}\n`);
  console.log(`✔ ${files.length} files`);
} else {
  test('every migration file is as it was merged, numbered once, and in the lock', () => {
    assert.deepEqual(faults(files, readLock()), []);
  });

  test('a change, a removal, an old number and a silent delete are refused', () => {
    const f = (name, sql = 'select 1') => ({ name, sql });
    const sha = createHash('sha256').update('select 1').digest('hex');
    const lock = { '20270101000000_a.sql': sha };
    const said = (list) => faults(list, lock).join(' | ');
    assert.equal(said([f('20270101000000_a.sql')]), '');
    assert.match(said([f('20270101000000_a.sql', 'select 2')]), /never changes/);
    assert.match(said([]), /is gone/);
    const a = f('20270101000000_a.sql');
    assert.match(said([a, f('20260101000000_b.sql')]), /before the last/);
    assert.match(said([a, f('20270101000000_b.sql')]), /same number/);
    assert.match(said([a, f('20270102000000_b.sql', 'drop table x;')]), /removes something/);
    assert.doesNotMatch(
      said([
        a,
        f(
          '20270102000000_b.sql',
          '-- Approved by the owner: January 2, 2027, table x\ndrop table x;',
        ),
      ]),
      /removes something/,
    );
    assert.deepEqual(
      removes('create function f() returns void as $$ delete from t $$; -- drop table x'),
      [],
    );
  });
}
