#!/usr/bin/env node
/* The permanent security rules (docs/security/README.md, "The rules that must hold"). Each names the
   tests behind it, and this fails when one is gone or no longer runs in CI. The rules no other suite
   covers are tested here. Usage: npm run test:security-invariants */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ACCEPTED, broken, licences, open } from './check-dependencies.mjs';

const read = (f) => readFileSync(f, 'utf8');
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
  encoding: 'utf8',
  maxBuffer: 1e8,
})
  .split('\n')
  .filter(Boolean);
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const RULES = {
  'one administrative authority': [
    ['admin-security', 'nobody decides admin rights outside src/lib/admin'],
    ['admin-security', 'the switch is one way'],
  ],
  'nothing a user can edit': [
    ['admin-security', 'what a user can edit never helps'],
    ['app-context', 'admin status never comes from what a user can edit'],
  ],
  'administrators are not council members': [
    ['admin-security', 'a Super Admin gets no version, council, partner or private data'],
  ],
  'a partner flag is a label': [
    ['admin-security', 'a partner flag or claim never decides access'],
    ['admin-security', 'partner access needs an active partner record'],
  ],
  'ownership or membership': [
    ['admin-security', 'service-role reads of council and personal tables name whose rows'],
    ['council-governance', 'interviewers read and score only who they are assigned to'],
    ['security-db', 'SQL 4: every gap is closed'],
    ['app-context', 'council routes check membership'],
  ],
  'private Sonar work stays private': [
    ['sonar-scope', 'nothing private enters shared memory'],
    ['sonar-scope', 'a source nobody classified is not public'],
  ],
  'an unanswered check refuses': [
    ['fail-closed', 'accounts cannot be checked'],
    ['admin-security', 'a role that cannot be read is refused'],
  ],
  'sensitive work is recorded or does not run': [
    ['admin-security', 'a sensitive operation that cannot be recorded does not run'],
    ['admin-security', 'anything that changes something is audited'],
  ],
  "nobody changes another member's vote": [
    ['security-db-final', 'SQL 6: every gap is closed'],
    ['security-db-final', 'committee vote, everyone at once'],
  ],
  'a rule holds for the server too': [
    ['security-db-final', 'SQL 6: every gap is closed'],
    ['security-db-final', 'hierarchy: the last executive stays'],
    ['security-db-final', 'SQL 8: a Super Admin who can sign in always remains'],
  ],
  'a decision needs its vote, and history is kept': [
    ['security-db-final', 'pitch workflow: one stage at a time'],
    ['security-db-final', 'research: the database keeps every version'],
    ['council-governance', 'a pitch is approved only by a closed vote that passed'],
  ],
  'a public link shows public work only': [
    ['security-db-final', 'SQL 7: what is not proven public cannot be shared'],
    ['security-db-final', 'SQL 7: a link shows the stored answer, never the saved copy'],
    ['sonar-scope', 'a link needs research proven public'],
  ],
  'where research was made decides, not what else the account may open': [
    ['security-db-final', 'SQL 7: anyone shares their own public Personal research'],
    ['sonar-scope', 'every kind of account shares its own public Personal research'],
  ],
  'an archived council is closed, and nothing is deleted by accident': [
    ['security-db-final', 'SQL 7: an archived council is closed to its members'],
    ['security-db-final', 'leaving for good'],
    ['app-context', 'an archived council is closed everywhere at once'],
    ['app-context', 'every place that decides a council seat asks whether the council is open'],
    ['admin-security', 'organizations: an administrator closes and opens a council'],
  ],
  'the reader sees a page before it is public': [
    ['sonar-scope', 'before a link is made the reader sees the page'],
    ['sonar-scope', 'screening knows common private details'],
  ],
  'a change to the database is safe to run again': [
    ['security-db-final', 'SQL 8, 6 and 7 run in that order, twice'],
    ['security-db-final', 'SQL 7: two people running it at once'],
  ],
  'a follow-up is never less private': [
    ['security-db-final', 'SQL 7: a follow-up is never less private than what it follows'],
    ['sonar-scope', 'a follow-up keeps every reason its parent was private'],
  ],
  'a second step is asked by the database too': [
    ['security-db-final', 'SQL 7: a password alone reads nothing private'],
    ['security-db-final', 'SQL 7: something new that nobody classified is reported'],
    ['protected-resources', 'a new table, function or bucket needs a decision first'],
  ],
};

test('every rule has its tests, and they run in the security job', () => {
  const scripts = JSON.parse(read('package.json')).scripts;
  const ci = read('.github/workflows/ci.yml');
  const job = ci.slice(ci.indexOf('\n  security:'), ci.indexOf('\n  build:'));
  for (const [rule, tests] of Object.entries(RULES))
    for (const [suite, title] of tests) {
      const file = /scripts\/check-[\w-]+\.mjs/.exec(scripts[`test:${suite}`] || '')?.[0];
      assert.ok(file, `${rule}: test:${suite} is gone`);
      const at = read(file).indexOf(title);
      assert.ok(at > 0, `${rule}: "${title}" is gone from ${file}`);
      const line = read(file).slice(read(file).lastIndexOf('\n', at) + 1, at);
      assert.match(line, /^\s*(test\(|['"`])/, `${rule}: "${title}" is skipped`);
      assert.ok(job.includes(` ${suite} `), `test:${suite} left the security job`);
    }
  assert.ok(
    !/needs:|continue-on-error/.test(job),
    'the security job waits for nothing, and counts',
  );
});

test('a vote: the database test covers changing, moving and late votes', () => {
  const s = read('scripts/check-security-db-final.mjs');
  for (const t of ['org_meeting_votes', 'org_pitch_votes']) assert.ok(s.includes(t), t);
});

test('a paid plan never opens private data', () => {
  /* Whoever pays may use a tool; whose rows it reads is decided by user or council id. So a plan
     module never touches private rows other than the caller's own plan, usage and seat. */
  const PRIVATE =
    /from\(['"](sonar_(?!usage|daily|ping)\w+|user_\w*(positions|holdings|trades|portfolio)\w*|org_(?!members)\w+|brokerage\w*|plaid\w*)['"]\)/;
  const plans = files.filter(
    (f) =>
      /^src\/lib\/.*(entitlement|subscription|paywall|plan-?(features|access|limits))/i.test(f) &&
      /\.js$/.test(f),
  );
  assert.ok(plans.length > 2, `plan modules not found: ${plans}`);
  for (const f of plans) assert.ok(!PRIVATE.test(code(read(f))), `${f} reads private rows`);
  /* And no database rule grants a row for a plan. */
  for (const f of files.filter((x) => /^supabase\/migrations\/.*\.sql$/.test(x)))
    for (const [p] of read(f).matchAll(/create policy[\s\S]*?;/gi))
      assert.ok(
        !/subscription_(tier|status|plan)|\bplan_tier\b/i.test(p),
        `${f}: ${p.slice(0, 80)}`,
      );
});

const SECRET = [
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{40}/,
  /\bsk_live_[A-Za-z0-9]{20,}/,
  /\brk_live_[A-Za-z0-9]{16,}/,
  /\bwhsec_[A-Za-z0-9]{24,}/,
  /\bsk-ant-[a-z0-9]+-[A-Za-z0-9_-]{40,}/,
  /\bre_[A-Za-z0-9]{8}_[A-Za-z0-9]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{36}/,
  /\bgithub_pat_[A-Za-z0-9_]{60,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bsb_secret_[A-Za-z0-9_-]{20,}/,
  /\bvcp_[A-Za-z0-9]{24,}/,
];
/** A Supabase service key is a JWT whose middle part says so. */
const serviceJwt = (s) =>
  [...s.matchAll(/\beyJ[\w-]{10,}\.(eyJ[\w-]{10,})\.[\w-]{20,}/g)].some(([, body]) =>
    /"role":"(service_role|supabase_admin)"/.test(Buffer.from(body, 'base64url').toString()),
  );
test('no secret in the repository', () => {
  const jwt = (role) =>
    `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.${'a'.repeat(30)}`;
  assert.ok(serviceJwt(jwt('service_role')) && !serviceJwt(jwt('anon')), 'the check works');
  for (const f of files) {
    if (/\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|pdf|mp4|glb|zip|gz|wasm)$/i.test(f)) continue;
    let s;
    try {
      s = read(f);
    } catch {
      continue; /* deleted in the working tree */
    }
    const hit = SECRET.find((re) => re.test(s));
    assert.ok(!hit && !serviceJwt(s), `${f} holds something shaped like a live secret`);
    assert.ok(
      !/^\.env(?!\.example)/.test(path.basename(f)),
      `${f} should not be in the repository`,
    );
  }
});

test('no secret is printed or sent to the browser', () => {
  const NAME = '[A-Z_]*(SECRET|SERVICE_ROLE_KEY|PRIVATE_KEY|ENCRYPTION_KEY|API_KEY|TOKEN)\\b';
  const shown = new RegExp(
    `(console\\.\\w+|logger\\.\\w+|NextResponse\\.json)\\((?:[^()]|\\([^()]*\\))*\\$?\\{?\\s*(?<!!|Boolean\\()process\\.env\\.(?!NEXT_PUBLIC)${NAME}(?!\\s*(\\)|\\?|&&|\\|\\||===|!==|\\.length))`,
  );
  for (const f of files.filter((x) => /^src\/.*\.jsx?$/.test(x))) {
    const s = code(read(f));
    assert.ok(!shown.test(s), `${f} may print a secret`);
    /* The API docs pages show customers sample code that reads their own key. */
    if (/^\s*['"]use client['"]/.test(s) && !f.startsWith('src/app/ezana-api/'))
      assert.ok(
        !new RegExp(`process\\.env\\.(?!NEXT_PUBLIC)${NAME}`).test(s),
        `${f} reads a server secret in the browser`,
      );
  }
});

test('every production database change can be checked, and has a way to recover', () => {
  const dir = 'docs/security/sql';
  const register = read('docs/security/CHANGE_REGISTER.md');
  const tests = read('scripts/check-security-db.mjs') + read('scripts/check-security-db-final.mjs');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
    const s = read(`${dir}/${f}`);
    assert.match(s, /\*\*Status: /, `${f}: status`);
    assert.match(s, /^## Check/m, `${f}: how to check it`);
    assert.match(s, /^## (Undo|If something breaks|A\. Clear)/m, `${f}: how to recover`);
    assert.ok(register.includes(f), `${f} is not in the change register`);
    /* Recovery is a correction, a pause or a supervised step, never a rule left off. */
    for (const [sql] of s.matchAll(/```sql\n[\s\S]*?```/g))
      if (/disable trigger/i.test(sql))
        assert.match(sql, /begin;[\s\S]*disable trigger[\s\S]*enable trigger[\s\S]*commit;/i, f);
    if (!f.startsWith('3_'))
      assert.ok(tests.includes(`SQL ${f.split('_')[0]}`), `${f} has no test`);
  }
});

test('no Server Actions while Next.js 14 is in use', () => {
  const major = Number(
    JSON.parse(read('package-lock.json')).packages['node_modules/next'].version.split('.')[0],
  );
  if (major > 14) return; // the upgrade brings the patches: then this rule may go
  for (const f of files.filter((x) => /^src\/.*\.(js|jsx|ts|tsx)$/.test(x)))
    assert.doesNotMatch(code(read(f)), /['"]use server['"]/, `${f}: use a route handler`);
  assert.match(read('src/middleware.js'), /headers\.has\('next-action'\)/);
});

test('the accepted weaknesses still do not reach the app, and each ends', () => {
  assert.deepEqual(broken(), []);
  const audit = (id, severity) => ({
    metadata: {},
    vulnerabilities: {
      x: {
        via: ['y', { severity, name: 'x', title: 't', url: `https://github.com/advisories/${id}` }],
      },
    },
  });
  const known = Object.keys(ACCEPTED)[0];
  assert.equal(open(audit(known, 'critical'), { today: new Date('2027-01-01') }).length, 0);
  assert.equal(
    open(audit(known, 'critical'), { today: new Date('2027-03-01') }).length,
    1,
    'until its date',
  );
  assert.equal(open(audit('GHSA-new', 'high')).length, 1);
  assert.equal(open(audit('GHSA-new', 'moderate')).length, 0);
  assert.throws(() => open({ error: 'offline' }), /no answer/);
});

test('nothing is released before every check passed', () => {
  const ci = read('.github/workflows/ci.yml');
  const jobs = [...ci.slice(ci.indexOf('\njobs:')).matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]);
  const gate = ci.slice(ci.indexOf('\n  release-gate:'));
  const needs = /needs:\s*\[([^\]]+)\]/
    .exec(gate)[1]
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  assert.deepEqual([...needs, 'release-gate'].sort(), jobs.sort(), 'every job is behind the gate');
  assert.match(gate, /if: always\(\)/);
  assert.match(gate, /name: Release gate/, 'the name Vercel waits for');
  for (const id of ['tests', 'security', 'build', 'dependencies', 'secrets', 'sonar-learning']) {
    const job = ci.slice(ci.indexOf(`\n  ${id}:`)).split(/\n {2}[\w-]+:\n/)[1] || '';
    assert.doesNotMatch(job, /continue-on-error/, `${id} counts`);
  }
});

test('no licence that binds our own code, unless somebody decided about it', () => {
  assert.deepEqual(licences(), []);
  const one = (license, name = 'x') => ({ [`node_modules/${name}`]: { license } });
  for (const l of ['GPL-3.0', 'AGPL-3.0-only', 'SSPL-1.0', 'MIT AND GPL-2.0'])
    assert.equal(licences('.', one(l)).length, 1, l);
  for (const l of ['MIT', 'LGPL-3.0-or-later', '(MIT OR GPL-3.0)', undefined])
    assert.equal(licences('.', one(l)).length, 0, l);
  const gpl = one('GPL-3.0', 'country-state-city');
  assert.equal(licences('.', gpl, () => ['src/components/X.jsx']).length, 1, 'server only');
});

const flows = () => files.filter((x) => /^\.github\/(workflows|actions)\/.*\.ya?ml$/.test(x));

test('a workflow never gives a stranger a secret or the right to write', () => {
  assert.ok(flows().length > 5);
  /* Keys are only for these files, and only on `main` or on a schedule. A new one is a decision. */
  const WITH_SECRETS = {
    'claude-review.yml': /head\.repo\.full_name == github\.repository/,
    'db-structure.yml': /refs\/heads\/main/,
    'eyes-worker.yml': /refs\/heads\/main/,
    'lighthouse-worker.yml': /refs\/heads\/main/,
    'perf-budget.yml': /ref: main/,
    'sonar-validation.yml': /refs\/heads\/main/,
  };
  for (const f of flows()) {
    const s = read(f).replace(/^\s*#.*$/gm, '');
    const name = f.split('/').pop();
    assert.doesNotMatch(
      s,
      /pull_request_target|workflow_run:/,
      `${f}: runs a stranger's code with our rights`,
    );
    assert.doesNotMatch(s, /self-hosted/, `${f}: a public repository never uses its own runner`);
    assert.match(
      s,
      /^permissions:\n {2}contents: read\n(?! {2}[\w-]+: write)/m,
      `${f}: starts with read only`,
    );
    assert.doesNotMatch(s, /permissions: write-all/, f);
    for (const [, uses] of s.matchAll(/uses:\s*(\S+)/g))
      assert.match(uses, /^\.\/|@[0-9a-f]{40}$/, `${f}: ${uses} is not pinned to a commit`);
    for (const [block] of s.matchAll(/run: \|\n(?:(?: {10,}.*)?\n)+|run: (?!\|).*/g))
      assert.doesNotMatch(
        block,
        /\$\{\{\s*(github\.(event|head_ref|ref_name|base_ref)|inputs)\b/,
        `${f}: text from outside inside a command; pass it through env`,
      );
    const keys = [...s.matchAll(/secrets\.(\w+)/g)]
      .map((m) => m[1])
      .filter((k) => k !== 'GITHUB_TOKEN');
    if (keys.length) {
      assert.ok(WITH_SECRETS[name], `${f}: is not one of the workflows that may use a key`);
      assert.match(s, WITH_SECRETS[name], `${f}: only for our own code`);
      const [head] = s.split(/^ {4}steps:/m);
      assert.doesNotMatch(head, /secrets\./, `${f}: a key belongs to the step that needs it`);
    }
  }
});

test('code scanning is behind the gate, and counts', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /uses: \.\/\.github\/workflows\/codeql\.yml/);
  assert.match(
    read('.github/workflows/codeql.yml'),
    /node scripts\/check-codeql\.mjs codeql-results/,
  );
  assert.doesNotMatch(read('.github/workflows/codeql.yml'), /continue-on-error/);
});

test('the public repository says how to report a weakness, and holds no private notes', () => {
  assert.match(read('SECURITY.md'), /Report a vulnerability/);
  assert.match(read('.gitignore'), /^docs\/private\/$/m);
  for (const f of files) {
    assert.doesNotMatch(
      f,
      /^docs\/private\/|\.(sqlite3?|db|dump|bak|sarif)$|(^|\/)\.env(?!\.example|\.[a-z]+\.example|\.sample)[^/]*$/,
      `${f} is private`,
    );
    assert.doesNotMatch(
      f,
      /^docs\/security\/(?!sql\/).*(REPORT|READINESS|SIGN_OFF|CLOSURE|DATABASE_REVIEW|OPERATIONS)/,
      `${f}: a report goes to the owner, not into the repository`,
    );
  }
  for (const f of ['CLAUDE.md', 'AGENTS.md'])
    for (const rule of [
      '## This repository is public',
      'open a pull request into `main`',
      'Release gate',
    ])
      assert.ok(read(f).includes(rule), `${f}: "${rule}" is gone`);
});

test('one Node.js version everywhere', () => {
  const major = read('.nvmrc').trim();
  assert.equal(JSON.parse(read('package.json')).engines.node, `${major}.x`, 'Vercel follows this');
  for (const f of files.filter((x) => /^\.github\/workflows\/.*\.yml$/.test(x)))
    assert.doesNotMatch(read(f), /node-version:/, `${f}: use node-version-file: .nvmrc`);
  assert.match(read('codemagic.yaml'), new RegExp(`node: ${major}\\b`));
});

test('one set of Supabase client libraries', () => {
  const pkgs = JSON.parse(read('package-lock.json')).packages;
  const own = JSON.parse(read('package.json')).dependencies;
  assert.equal(
    own['@supabase/auth-js'],
    own['@supabase/supabase-js'],
    'they are released together',
  );
  for (const name of ['auth-js', 'supabase-js'])
    assert.equal(
      Object.keys(pkgs).filter((k) => k.endsWith(`node_modules/@supabase/${name}`)).length,
      1,
      `two copies of ${name} keep two sessions`,
    );
});
