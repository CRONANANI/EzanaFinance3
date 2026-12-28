#!/usr/bin/env node
/* The list of protected resources (docs/security/protected-resources.json) and its copy inside
   SQL 7. With --write, brings the copy up to date. Used by check-protected-resources.mjs. */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const LIST = new URL('../docs/security/protected-resources.json', import.meta.url);
export const SQL = new URL('../docs/security/sql/7_PRIVATE_BY_DEFAULT.md', import.meta.url);
const [START, END] = ['-- list: start\n', '-- list: end\n'];
export const readList = () => JSON.parse(readFileSync(LIST, 'utf8'));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** The rows of the list, as SQL. */
export function listSql(list) {
  const out = [];
  for (const [kind, all] of [
    ['table', list.tables],
    ['view', list.views],
    ['function', list.functions],
    ['bucket', list.buckets],
  ]) {
    const by = {};
    for (const [name, r] of Object.entries(all)) (by[r.access] ||= []).push([name, r.publicRows]);
    for (const [access, rows] of Object.entries(by)) {
      /* One per line: a signature has spaces in it. */
      if (kind === 'function')
        out.push(
          `insert into public.protected_resources (kind, name, access, visitors) values\n  ${rows
            .map(
              ([name]) => `('function', ${q(name)}, ${q(access)}, ${all[name].visitors === true})`,
            )
            .join(',\n  ')};`,
        );
      else if (access === 'drafts')
        for (const [name, rule] of rows)
          out.push(
            `insert into public.protected_resources (kind, name, access, public_rows) values (${[kind, name, access, rule].map(q).join(', ')});`,
          );
      else {
        const lines = [''];
        for (const [name] of rows) {
          if (lines.at(-1).length + name.length > 105) lines.push('');
          lines[lines.length - 1] += `${lines.at(-1) ? ' ' : ''}${name}`;
        }
        out.push(
          `insert into public.protected_resources (kind, name, access) select ${q(kind)}, x, ${q(access)} from regexp_split_to_table('${lines.join('\n  ')}', '\\s+') x;`,
        );
      }
    }
  }
  /* Tables of a change that is written and not run: on the list only where they exist. */
  for (const tables of Object.values(list.planned))
    for (const [name, access] of Object.entries(tables))
      out.push(
        `insert into public.protected_resources (kind, name, access) select 'table', ${q(name)}, ${q(access)} where to_regclass(${q(`public.${name}`)}) is not null;`,
      );
  return `${out.join('\n')}\n`;
}
export function sqlWithList(sql, list) {
  const a = sql.indexOf(START) + START.length;
  const b = sql.indexOf(END);
  if (a < START.length || b < a) throw new Error('SQL 7 lost its list marks');
  return sql.slice(0, a) + listSql(list) + sql.slice(b);
}

if (
  import.meta.url === pathToFileURL(process.argv[1] || '').href &&
  process.argv.includes('--write')
)
  writeFileSync(SQL, sqlWithList(readFileSync(SQL, 'utf8'), readList()));
