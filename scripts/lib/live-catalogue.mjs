/* The production tables a local database lacks, with their columns, types and rules
   (live-catalogue.json, read from production; no rows), and the functions those rules use. So a test of a rule that covers every table
   really covers every table. Returns SQL in parts that fit a command line. */
import { readFileSync } from 'node:fs';

const { tables, functions } = JSON.parse(
  readFileSync(new URL('./live-catalogue.json', import.meta.url)),
);
const quote = (s) => `"${s.replace(/"/g, '""')}"`;
/* Extension types the local server may not have. */
const type = (t) => (/^vector/.test(t) ? 'text' : t);
/** "a:uuid,b:numeric(14,2)" -> [name, type] pairs; a comma inside brackets is not a separator. */
const columns = (c) =>
  c
    .split(/,(?![^(]*\))/)
    .map((x) => [x.slice(0, x.indexOf(':')), type(x.slice(x.indexOf(':') + 1))]);

export function catalogueSql(existing, { skip = [], has = [] } = {}) {
  const missing = tables.filter((t) => !existing.includes(t.t) && !skip.includes(t.t));
  const make = missing.map(
    (t) =>
      `create table public.${quote(t.t)} (${columns(t.c)
        .map(([n, ty]) => `${quote(n)} ${ty}`)
        .join(', ')}); alter table public.${quote(t.t)} enable row level security;
       grant all on public.${quote(t.t)} to anon, authenticated, service_role;`,
  );
  const rules = missing.flatMap((t) =>
    t.p.map(
      ([n, cmd, kind, roles, using, check]) =>
        `create policy ${quote(n)} on public.${quote(t.t)} as ${kind === 'P' ? 'permissive' : 'restrictive'} for ${cmd} to ${roles.join(', ')}${using ? ` using (${using})` : ''}${check ? ` with check (${check})` : ''};`,
    ),
  );
  const named = (f) => f.slice(0, f.indexOf('('));
  const fns = functions
    .filter((f) => !has.includes(named(f.f)))
    .map((f) => `set check_function_bodies = off; ${f.d};`);
  const all = [...make, ...fns, ...rules];
  const parts = [];
  for (let i = 0; i < all.length; i += 100) parts.push(all.slice(i, i + 100).join('\n'));
  return { names: missing.map((t) => t.t), parts };
}
