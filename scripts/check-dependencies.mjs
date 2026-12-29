#!/usr/bin/env node
/* No known critical or high weakness in what we install, except the ones below. Each has a reason why it
   does not reach Ezana, what keeps that true, and an end date: after it the release gate closes until
   someone looks again. Asked of the npm registry, so it needs the network; no answer is a failure.
   Usage: npm run check:dependencies */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/* All are in Next.js 14.2, which gets no more fixes; `fixedIn` is the first version with the fix, so 15.5.28 or
   later ends every one of them (docs/security/FRAMEWORK_MODERNIZATION_PLAN.md). "Does not reach the app" is what
   we believe today, not a repair: each one stays open until the upgrade. Owner of all: the repository
   owner. */
const UNTIL = '2027-02-28';
const noServerActions = 'needs a Server Action; the app has none and refuses calls to one';
export const ACCEPTED = {
  'GHSA-p293-qw3h-jr36': { fixedIn: '15.5.24', why: 'only on Windows servers; Vercel runs Linux' },
  'GHSA-2xp9-vwfh-vxw4': {
    fixedIn: '15.5.24',
    why: 'fixed in the image library itself: sharp 0.35.4 or later is forced',
  },
  'GHSA-2464-fhr4-w9xw': {
    fixedIn: '15.5.28',
    why: 'fixed in the image library itself: sharp 0.35.5 or later is forced',
  },
  'GHSA-h25m-26qc-wcjf': { fixedIn: '15.0.8', why: noServerActions },
  'GHSA-q4gf-8mx6-v5v3': { fixedIn: '15.5.15', why: noServerActions },
  'GHSA-8h8q-6873-q5fj': { fixedIn: '15.5.16', why: noServerActions },
  'GHSA-m99w-x7hq-7vfj': { fixedIn: '15.5.21', why: noServerActions },
  'GHSA-p3m5-59mp-jv5r': { fixedIn: '15.5.28', why: noServerActions },
  'GHSA-89xv-2m56-2m9x': {
    fixedIn: '15.5.21',
    why: 'needs a custom server and a Server Action; the app has neither',
  },
  'GHSA-c4j6-fc7j-m34r': {
    fixedIn: '15.5.16',
    why: 'only self-hosted servers; the advisory says Vercel is not affected',
  },
  'GHSA-36qx-fr4f-26g5': {
    fixedIn: '15.5.16',
    why: 'needs the Pages Router with i18n; the app has neither',
  },
  'GHSA-p9j2-gv94-2wf4': {
    fixedIn: '15.5.21',
    why: 'needs a rewrite whose host comes from the request; ours goes to /api/v1',
  },
};

/** What is left of an `npm audit --json` answer: [{ id, severity, name, title }]. */
export function open(audit, { accepted = ACCEPTED, until = UNTIL, today = new Date() } = {}) {
  if (!audit?.vulnerabilities || !audit.metadata) throw new Error('npm audit gave no answer');
  const ended = today > new Date(`${until}T23:59:59Z`);
  const out = new Map();
  for (const v of Object.values(audit.vulnerabilities))
    for (const a of v.via) {
      if (typeof a === 'string' || !['critical', 'high'].includes(a.severity)) continue;
      const id = a.url.split('/').pop();
      if (accepted[id] && !ended) continue;
      out.set(id, { id, severity: a.severity, name: a.name, title: a.title });
    }
  return [...out.values()];
}

/* A licence that would ask Ezana to publish its own code under the same terms. LGPL is not one: the image library
   is used as it is. */
const BINDS = /(^|[^L])(A?GPL|SSPL|OSL|EUPL)/i;
const LICENCES = {
  /* GPL-3.0 binds whoever hands out the program. It runs on our server and is never sent to a browser: only these
     two routes may use it (tested below). Whether to keep it is the owner's decision. */
  'country-state-city': [
    'src/app/api/locations/cities/route.js',
    'src/app/api/locations/countries/route.js',
  ],
};

/** Packages whose licence binds us and that nobody decided about, or that are used where they may not be. */
export function licences(root = '.', lock = null, usedIn = null) {
  const pkgs = lock || JSON.parse(readFileSync(`${root}/package-lock.json`, 'utf8')).packages;
  const no = [];
  for (const [k, v] of Object.entries(pkgs)) {
    const name = k.split('node_modules/').pop();
    /* "MIT OR GPL-3.0" leaves the choice to us. */
    const choices = String(v.license || '').split(/\s+OR\s+/i);
    if (!k || !choices.every((c) => BINDS.test(c))) continue;
    if (!LICENCES[name]) no.push(`${name}: ${v.license}`);
    else
      for (const f of (usedIn || uses)(name, root))
        if (!LICENCES[name].includes(f)) no.push(`${name} (${v.license}) may not be used in ${f}`);
  }
  return no;
}

function uses(name, root) {
  try {
    return execFileSync('git', ['grep', '-lE', `['"]${name}['"/]`, '--', 'src'], {
      cwd: root,
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean);
  } catch {
    return []; // nothing uses it
  }
}

/** What the reasons above rest on. A list of what is no longer true. */
export function broken(root = '.') {
  const read = (f) => readFileSync(`${root}/${f}`, 'utf8');
  const lock = JSON.parse(read('package-lock.json')).packages;
  const no = [];
  for (const [k, v] of Object.entries(lock))
    if (/(^|\/)node_modules\/sharp$/.test(k)) {
      const [a, b, c] = v.version.split('.').map(Number);
      if (a === 0 && (b < 35 || (b === 35 && c < 5))) no.push(`${k} is ${v.version}`);
    }
  if (readdirSync(root).some((f) => /^(pages|server\.[cm]?js)$/.test(f)))
    no.push('a custom server or the Pages Router');
  const config = read('next.config.js');
  if (/\bi18n\s*:/.test(config)) no.push('i18n in next.config.js');
  const rewrites = config.slice(
    config.indexOf('async rewrites()'),
    config.indexOf('async redirects()'),
  );
  if (/destination:\s*[`'"]https?:/.test(rewrites)) no.push('a rewrite to another host');
  return no;
}

function ask() {
  for (let i = 0; ; i += 1)
    try {
      return JSON.parse(
        execFileSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 1e8 }),
      );
    } catch (e) {
      /* npm audit ends with an error whenever it finds anything: the answer is still there. */
      try {
        const said = JSON.parse(e.stdout);
        if (said.vulnerabilities) return said;
      } catch {
        /* no answer: try again */
      }
      if (i === 2) throw new Error('The npm registry did not answer three times');
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const changed = broken();
  const bound = licences();
  const left = open(ask());
  for (const b of changed) console.error(`No longer true, so its exception ends: ${b}`);
  for (const x of left) console.error(`${x.severity}  ${x.name}  ${x.id}  ${x.title}`);
  for (const b of bound) console.error(`Licence that binds our own code: ${b}`);
  if (changed.length || left.length || bound.length) process.exit(1);
  console.log(
    `✔ No critical or high weakness that reaches the app (${Object.keys(ACCEPTED).length} accepted until ${UNTIL})`,
  );
}
