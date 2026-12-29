#!/usr/bin/env node
/* What CodeQL found, held against the ones somebody read and accepted. High and critical findings close the
   release gate (security-severity 7 or more, or a rule CodeQL calls an error); lower ones stay under Security,
   Code scanning. An accepted finding names its rule, its file, a reason, an owner and an end date.
   Usage: node scripts/check-codeql.mjs <folder or file with the .sarif answer> */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const SERIOUS = 7;

/** Every serious finding of one SARIF answer: [{ rule, file, line, severity, text }]. */
export function serious(sarif) {
  if (!Array.isArray(sarif?.runs) || !sarif.runs.length) throw new Error('CodeQL gave no answer');
  const out = [];
  for (const run of sarif.runs) {
    if (!Array.isArray(run.results)) throw new Error('CodeQL gave no list of results');
    const rules = new Map();
    for (const part of [run.tool?.driver, ...(run.tool?.extensions || [])])
      for (const r of part?.rules || []) rules.set(r.id, r);
    for (const r of run.results) {
      const id = r.ruleId || r.rule?.id;
      const p = rules.get(id)?.properties || {};
      const severity = Number(p['security-severity']);
      /* A security rule with no number counts as serious: an unknown is not a pass. */
      const isSecurity = (p.tags || []).includes('security') || !rules.has(id);
      if (Number.isFinite(severity) ? severity < SERIOUS : !isSecurity) continue;
      const at = r.locations?.[0]?.physicalLocation;
      out.push({
        rule: id,
        file: at?.artifactLocation?.uri || '?',
        line: at?.region?.startLine || 0,
        severity: Number.isFinite(severity) ? severity : null,
        text: String(r.message?.text || '').split('\n')[0],
      });
    }
  }
  return out;
}

/** What is wrong with the list of accepted findings itself. */
export function listFaults(accepted) {
  const no = [];
  for (const a of accepted) {
    const at = `${a.rule} in ${a.file}`;
    if (!a.rule || !a.file || /[*]/.test(a.file)) no.push(`${at}: name one rule and one file`);
    if (!(a.reason?.length >= 30)) no.push(`${at}: say why it is not a weakness here`);
    for (const k of ['owner', 'severity', 'component', 'exposure', 'mitigation', 'plan'])
      if (!a[k]) no.push(`${at}: no ${k}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.until || '')) no.push(`${at}: no end date`);
    if (!Number.isInteger(a.count) || a.count < 1)
      no.push(`${at}: how many findings does it cover?`);
  }
  return no;
}

/** The findings nobody accepted, or no longer: an entry covers its own number of findings, until its date. */
export function unaccepted(findings, accepted, today = new Date()) {
  const left = accepted.map((a) => ({
    ...a,
    left: today <= new Date(`${a.until}T23:59:59Z`) ? a.count : 0,
  }));
  return findings.filter((f) => {
    const a = left.find((x) => x.rule === f.rule && x.file === f.file && x.left > 0);
    if (a) a.left -= 1;
    return !a;
  });
}

const sarifFiles = (at) =>
  statSync(at).isDirectory()
    ? readdirSync(at)
        .filter((f) => f.endsWith('.sarif'))
        .map((f) => path.join(at, f))
    : [at];

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const files = sarifFiles(process.argv[2] || 'codeql-results');
  if (!files.length) throw new Error('CodeQL gave no answer');
  const accepted = JSON.parse(
    readFileSync(new URL('./codeql-accepted.json', import.meta.url), 'utf8'),
  );
  const found = files.flatMap((f) => serious(JSON.parse(readFileSync(f, 'utf8'))));
  const faults = listFaults(accepted);
  const open = unaccepted(found, accepted);
  for (const x of faults) console.error(x);
  for (const x of open)
    console.error(`${x.severity ?? 'security'}  ${x.rule}  ${x.file}:${x.line}  ${x.text}`);
  if (faults.length || open.length) {
    console.error(
      `\n${open.length} serious findings nobody accepted. Read each one: fix it, or add it to`,
    );
    console.error('scripts/codeql-accepted.json with a reason, an owner and an end date.');
    process.exit(1);
  }
  console.log(`✔ No serious finding is open (${found.length} read and accepted)`);
}
