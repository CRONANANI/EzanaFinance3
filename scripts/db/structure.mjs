#!/usr/bin/env node
/* The structure of a database (tables, access rules, functions, triggers, indexes, permissions), never a row.
   One tool for three jobs, so they cannot drift apart:
     compare   is staging, or a restored backup, built like production?
     copy      build an empty database like another one (staging, a rehearsal)
     summary   how many of each, and one fingerprint
   Addresses come from the environment and are never printed. Production is only ever read: its session is opened
   read only, and it is refused as a target.
   Usage: SOURCE_DB_URL=… TARGET_DB_URL=… node scripts/db/structure.mjs compare|copy
          SOURCE_DB_URL=… node scripts/db/structure.mjs summary
   Needs psql and pg_dump of the server's major version or newer. docs/security/MIGRATIONS.md */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PRODUCTION_DATABASE } from '../../src/lib/env-guard/staging.js';

const READ_ONLY = '-c default_transaction_read_only=on -c statement_timeout=120000';

function psql(url, sql, { write = false } = {}) {
  return execFileSync('psql', [url, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: sql,
    encoding: 'utf8',
    maxBuffer: 1e9,
    env: { ...process.env, ...(write ? {} : { PGOPTIONS: READ_ONLY }) },
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
}

/* One line for each thing: kind, name, and a fingerprint of everything that decides what it does. Objects that belong to
   an extension are left out: they follow the extension's version. */
const PARTS = `
set search_path = '';
with mine as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.relacl, c.reloptions
  from pg_catalog.pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'S')
    and not exists (select 1 from pg_catalog.pg_depend d where d.objid = c.oid and d.classid = 'pg_catalog.pg_class'::regclass and d.deptype = 'e')
), acl as (
  select m.oid, coalesce(string_agg(coalesce(r.rolname::text, 'public') || ':' || a.privilege_type, ',' order by r.rolname::text, a.privilege_type), '') as who
  from mine m left join lateral pg_catalog.aclexplode(m.relacl) a on true left join pg_catalog.pg_roles r on r.oid = a.grantee
  where r.rolname is null or r.rolname in ('anon', 'authenticated', 'service_role') group by 1
), parts(kind, name, body) as (
  select 'table', m.relname::text, concat_ws('|', m.relkind, m.relrowsecurity, m.relforcerowsecurity, m.reloptions::text, (select who from acl where acl.oid = m.oid),
    (select string_agg(concat_ws(' ', a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated, pg_get_expr(d.adbin, d.adrelid)), ',' order by a.attname)
     from pg_catalog.pg_attribute a left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = m.oid and a.attnum > 0 and not a.attisdropped and m.relkind in ('r', 'p')),
    case when m.relkind in ('v', 'm') then pg_get_viewdef(m.oid) end)
  from mine m where m.relkind <> 'S'
  union all
  select 'rule', p.schemaname || '.' || p.tablename || ': ' || p.policyname, concat_ws('|', p.permissive, p.roles::text, p.cmd, p.qual, p.with_check)
  from pg_catalog.pg_policies p where p.schemaname in ('public', 'storage')
  union all
  select 'function', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')', concat_ws('|', pg_get_functiondef(p.oid),
    (select string_agg(coalesce(r.rolname::text, 'public'), ',' order by r.rolname::text) from pg_catalog.aclexplode(p.proacl) a left join pg_catalog.pg_roles r on r.oid = a.grantee
     where r.rolname is null or r.rolname in ('anon', 'authenticated', 'service_role')))
  from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
    and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.classid = 'pg_catalog.pg_proc'::regclass and d.deptype = 'e')
  union all
  select 'trigger', t.tgrelid::regclass::text || ': ' || t.tgname, t.tgenabled::text || pg_get_triggerdef(t.oid)
  from pg_catalog.pg_trigger t join pg_catalog.pg_proc f on f.oid = t.tgfoid where not t.tgisinternal and f.pronamespace = 'public'::regnamespace
  union all
  select 'constraint', c.conrelid::regclass::text || ': ' || c.conname, pg_get_constraintdef(c.oid)
  from pg_catalog.pg_constraint c where c.connamespace = 'public'::regnamespace and c.conrelid <> 0
  union all
  select 'index', i.indexname::text, i.indexdef from pg_catalog.pg_indexes i where i.schemaname = 'public'
  union all
  select 'type', t.typname::text, (select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_catalog.pg_enum e where e.enumtypid = t.oid)
  from pg_catalog.pg_type t where t.typnamespace = 'public'::regnamespace and t.typtype = 'e'
)
`;
const LINES = `${PARTS} select kind || E'\\t' || replace(name, E'\\n', ' ') || E'\\t' || md5(coalesce(body, '')) from parts order by 1;`;

/** Map of "kind<TAB>name" to its fingerprint. */
export function structure(url) {
  return new Map(
    psql(url, LINES)
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const [kind, name, hash] = l.split('\t');
        return [`${kind}\t${name}`, hash];
      }),
  );
}

/** What differs: [{ kind, name, problem }]. */
export function differences(a, b) {
  const out = [];
  const add = (k, problem) => {
    const [kind, name] = k.split('\t');
    out.push({ kind, name, problem });
  };
  for (const [k, h] of a)
    if (!b.has(k)) add(k, 'missing');
    else if (b.get(k) !== h) add(k, 'different');
  for (const k of b.keys()) if (!a.has(k)) add(k, 'extra');
  return out;
}

/* What lives outside the public schema and belongs to it: buckets, their rules, triggers on auth and storage. */
const AROUND = `
select 'insert into storage.buckets (id, name, public) values (' || quote_literal(id) || ', ' || quote_literal(name) || ', ' || coalesce(public, false) || ') on conflict (id) do nothing;' from storage.buckets
union all
select format('create policy %I on %I.%I as %s for %s to %s%s%s;', policyname, schemaname, tablename, permissive, cmd,
  (select string_agg(case when r = 'public' then 'public' else quote_ident(r) end, ', ') from unnest(roles::text[]) r),
  coalesce(' using (' || qual || ')', ''), coalesce(' with check (' || with_check || ')', ''))
from pg_policies where schemaname = 'storage'
union all
select pg_get_triggerdef(t.oid) || ';' from pg_trigger t join pg_proc f on f.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
where not t.tgisinternal and f.pronamespace = 'public'::regnamespace and c.relnamespace <> 'public'::regnamespace
union all
select format('do $x$ begin if exists (select 1 from pg_publication where pubname = ''supabase_realtime'') then alter publication supabase_realtime add table %I.%I; end if; end $x$;', schemaname, tablename)
from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public';`;

/** Why this pair may not be copied. Empty when it may. */
export function refuseCopy(source, target) {
  const no = [];
  if (!source || !target) no.push('SOURCE_DB_URL and TARGET_DB_URL are both needed');
  if (String(target).includes(PRODUCTION_DATABASE)) no.push('the target is production');
  if (source && source === target) no.push('source and target are the same');
  return no;
}

export function copy(source, target) {
  const no = refuseCopy(source, target);
  if (no.length) throw new Error(`Not copied: ${no.join('; ')}`);
  /* The address can hide where it leads, so the target is asked as well: only an empty one is written to. */
  const there = Number(
    psql(
      target,
      `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
    ),
  );
  if (there) throw new Error(`Not copied: the target already has ${there} tables`);
  const extensions = psql(
    source,
    `select format('create extension if not exists %I with schema %I;', e.extname, n.nspname) from pg_extension e join pg_namespace n on n.oid = e.extnamespace
     where e.extname not in ('plpgsql', 'pg_cron', 'supabase_vault', 'pg_stat_statements')`,
  );
  const dump = execFileSync(
    'pg_dump',
    [
      source,
      '--schema-only',
      '--schema=public',
      '--no-owner',
      '--no-publications',
      '--no-subscriptions',
    ],
    { encoding: 'utf8', maxBuffer: 1e9, env: { ...process.env, PGOPTIONS: READ_ONLY } },
  )
    .replace(/^CREATE SCHEMA public;$/m, '')
    .replace(/^COMMENT ON SCHEMA public .*$/m, '')
    .replace(/^\\\\(un)?restrict .*$/gm, '');
  const around = psql(source, AROUND);
  psql(
    target,
    `begin;\n${extensions}\nset check_function_bodies = off;\n${dump}\nset search_path = public, auth, storage, extensions;\n${around}\ncommit;`,
    { write: true },
  );
}

const count = (m) => {
  const n = {};
  for (const k of m.keys()) n[k.split('\t')[0]] = (n[k.split('\t')[0]] || 0) + 1;
  return n;
};

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { SOURCE_DB_URL: source, TARGET_DB_URL: target } = process.env;
  const what = process.argv[2];
  try {
    if (what === 'summary') console.log(count(structure(source)));
    else if (what === 'copy' || what === 'compare') {
      if (what === 'copy') copy(source, target);
      const a = structure(source);
      const left = differences(a, structure(target));
      /* A workflow log here can be read by anyone: there it says how many, and the names stay out. */
      if (process.env.CI) {
        const n = {};
        for (const d of left) n[`${d.problem} ${d.kind}`] = (n[`${d.problem} ${d.kind}`] || 0) + 1;
        if (left.length) console.error(n);
      } else
        for (const d of left.slice(0, 200)) console.error(`${d.problem}  ${d.kind}  ${d.name}`);
      if (left.length) throw new Error(`${left.length} differences`);
      console.log('✔ The same structure', count(a));
      if (what === 'copy')
        console.log('Scheduled jobs are not copied on purpose. No row was read.');
    } else throw new Error('Say compare, copy or summary');
  } catch (e) {
    /* psql puts the address in some errors. */
    const text = String(e.stderr || e.message || e).replace(/postgres(ql)?:\/\/\S+/g, '(address)');
    console.error(text.split('\n').slice(0, 12).join('\n'));
    process.exit(1);
  }
}
