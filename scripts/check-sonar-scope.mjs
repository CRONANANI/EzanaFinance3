#!/usr/bin/env node
/* Sonar's data scopes: what may enter shared memory, what may come out of it, and that private
   work stays private however it is rewritten. Synthetic data, no network.
   Usage: npm run test:sonar-scope */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { startStub, SERVICE_KEY } from './app-context/supabase-stub.mjs';
import { ORG_A, ORG_B, account } from './app-context/accounts.mjs';
import { browserClass } from './app-context/browser.mjs';

const stub = await startStub();
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: stub.url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  RESEND_API_KEY: 're_test',
  STRIPE_SECRET_KEY: 'sk_test_x',
});
register('./app-context/loader.mjs', import.meta.url);
test.after(() => stub.close());
const { SCOPES, PUBLIC_SOURCES, classifyRun, isSharedRow, scopeOfStoredRun } =
  await import('../src/lib/sonar/data-scope.js');
const { rememberRun, recallEvidence } = await import('../src/lib/sonar/engine/memory.js');
const { shareIsLive } = await import('../src/lib/sonar/workspace.js');
const { validateArtifact } = await import('../src/lib/sonar/learning/schema.js');
const { PRIVATE_SOURCES } = await import('../src/lib/sonar/learning/constants.js');
const { SNAPSHOT } = await import('../src/lib/sonar/learning/snapshot.generated.js');
const Browser = await browserClass();
test.beforeEach(() => {
  stub.reset();
  stub.db.rate_limit_buckets = [];
});

const SUBJECT = { kind: 'company', id: 'AAPL' };
const run = (over = {}) => ({
  runId: 'r1',
  researchScope: { subject: SUBJECT },
  executiveConclusion: { evidenceIds: ['e1'] },
  evidence: [
    { id: 'e1', source: 'sec_filings', title: '10-K', text: 'Revenue', retrievedAt: '2026-12-01' },
  ],
  ...over,
});
/** One table, filtered the way the real one is. */
const memory = () => {
  const rows = [];
  return {
    rows,
    from: () => {
      let want = [];
      const q = {
        upsert: async (r) => (rows.push(...r), { error: null }),
        select: () => q,
        eq: () => q,
        gte: () => q,
        order: () => q,
        limit: () => q,
        in: (c, v) => ((want = v), q),
        then: (ok) => ok({ data: rows.filter((r) => want.includes(r.scope)), error: null }),
      };
      return q;
    },
  };
};
const remembered = async (r, from) => {
  const db = memory();
  await rememberRun(db, r, from);
  return db.rows;
};

test('public research is remembered for everyone, with its provenance and no reader', async () => {
  const rows = await remembered(run(), {});
  assert.equal(rows.length, 1);
  assert.equal(rows[0].scope, 'public');
  assert.deepEqual(rows[0].evidence.provenance, { classification: 'public', rule: 1, runId: 'r1' });
  assert.ok(!/user|question|org_/.test(JSON.stringify(rows[0])));
});

test('nothing private enters shared memory: portfolio, council, partner draft, attached file', async () => {
  for (const [from, over, scope] of [
    [{}, { private: true }, 'user_private'],
    [{ attachment: true }, {}, 'user_private'],
    [{ orgId: ORG_A }, {}, 'organization_private'],
    [{}, { orgId: ORG_A }, 'organization_private'],
    [{ partnerDraft: true }, {}, 'partner_private'],
  ]) {
    assert.equal(classifyRun(run(over), from).scope, scope);
    assert.deepEqual(await remembered(run(over), from), [], JSON.stringify([from, over]));
  }
});

test('a rewrite stays private: anything built on private or unknown work is private too', async () => {
  for (const parent of [
    { org_id: ORG_A },
    { attachment_name: 'memo.pdf' },
    { report: { dataScope: { scope: 'user_private' } } },
    { report: {} },
    { report: { truncated: true } },
    null,
  ]) {
    const parentScope = scopeOfStoredRun(parent);
    assert.notEqual(parentScope, 'public', JSON.stringify(parent));
    /* The follow-up cites only public filings, and says so. It is still made from the parent. */
    assert.deepEqual(await remembered(run(), { parentScope }), [], parentScope);
  }
  assert.equal(scopeOfStoredRun({ report: { dataScope: { scope: 'public' } } }), 'public');
  /* Two steps away: the child's own stored scope is what the next one reads. */
  const child = classifyRun(run(), { parentScope: 'organization_private' });
  assert.deepEqual(
    await remembered(run(), { parentScope: scopeOfStoredRun({ report: { dataScope: child } }) }),
    [],
  );
});

test('a source nobody classified is not public', async () => {
  for (const source of ['portfolio', 'fund_mandate', 'research_composer', 'attached_file', 'new'])
    assert.deepEqual(await remembered(run({ evidence: [{ id: 'e1', source }] }), {}), [], source);
  assert.deepEqual(await remembered(run({ evidence: [{ id: 'e1', title: 'x' }] }), {}), []);
  for (const s of ['portfolio', 'fund_mandate', 'research_composer', 'fund', 'connected'])
    assert.ok(!PUBLIC_SOURCES.has(s), s);
});

test('on the way out: a questionable shared row is never used, and stays where it is', async () => {
  const db = memory();
  const row = (scope, evidence) => ({ scope, evidence, evidence_id: 'x', retrieved_at: '2026' });
  db.rows.push(
    row('public', { source: 'sec_filings', title: 'good' }),
    row('public', { source: 'research_composer', title: 'composed' }),
    row('public', { title: 'no source' }),
    row('public', {
      source: 'news',
      title: 'marked',
      provenance: { classification: 'user_private' },
    }),
    row(`org:${ORG_A}`, { source: 'fund_mandate', title: 'alpha only' }),
    row('user:someone', { source: 'portfolio', title: 'theirs' }),
  );
  const titles = async (scope) =>
    (await recallEvidence(db, { subject: SUBJECT, scope })).map((e) => e.title.split(' (')[0]);
  assert.deepEqual(await titles({}), ['good']);
  assert.deepEqual(await titles({ userId: 'me', orgId: ORG_B }), ['good'], 'not another council');
  assert.deepEqual(await titles({ userId: 'me', orgId: ORG_A }), ['good', 'alpha only']);
  assert.equal(db.rows.length, 6, 'nothing deleted');
  assert.equal(isSharedRow(db.rows[4]), false);
});

/* ── a council's research after someone leaves, through the real routes ───────────────────── */
test('leaving a council closes its research at once: list, item, change and public link', async () => {
  const { GET: list } = await import('../src/app/api/sonar/saved/route.js');
  const { GET: one, PATCH: change } = await import('../src/app/api/sonar/saved/[id]/route.js');
  const who = account('council');
  const RUN = '00000000-0000-4000-8000-000000000901';
  const ITEM = '00000000-0000-4000-8000-000000000902';
  stub.db.sonar_research_runs = [{ id: RUN, user_id: who.id, org_id: ORG_A, question: 'q' }];
  stub.db.sonar_saved_research = [
    { id: ITEM, user_id: who.id, run_id: RUN, title: 'Council thesis', snapshot: { a: 1 } },
  ];
  const b = new Browser(who);
  await b.door('org');
  const item = (h, method = 'GET', body) =>
    b.call(h, `/api/sonar/saved/${ITEM}`, { method, body, params: { id: ITEM } });
  assert.equal((await b.call(list, '/api/sonar/saved')).data.items.length, 1);
  assert.equal((await item(one)).status, 200);
  assert.equal((await item(change, 'PATCH', { share: true })).status, 403, 'members never publish');

  stub.db.org_members.find((m) => m.user_id === who.id).is_active = false;
  await b.door('user');
  assert.equal((await b.call(list, '/api/sonar/saved')).data.items.length, 0);
  assert.equal((await item(one)).status, 404);
  assert.notEqual((await item(change, 'PATCH', { share: true })).status, 200);
  assert.equal(stub.db.sonar_saved_research[0].share_token, undefined, 'no link was made');
});

test('a link needs research proven public, and its owner to ask for it', async () => {
  const { PATCH: change } = await import('../src/app/api/sonar/saved/[id]/route.js');
  const who = account('personal');
  const RUN = '00000000-0000-4000-8000-000000000911';
  const ITEM = '00000000-0000-4000-8000-000000000912';
  const b = new Browser(who);
  await b.door('user');
  const share = async (run, itemOver = {}) => {
    stub.db.sonar_research_runs = run ? [{ id: RUN, user_id: who.id, question: 'q', ...run }] : [];
    stub.db.sonar_saved_research = [
      { id: ITEM, user_id: who.id, kind: 'research', run_id: RUN, title: 't', ...itemOver },
    ];
    const url = `/api/sonar/saved/${ITEM}`;
    const r = await b.call(change, url, {
      method: 'PATCH',
      body: { share: true },
      params: { id: ITEM },
    });
    assert.equal(Boolean(stub.db.sonar_saved_research[0].share_token), r.status === 200);
    return r.status;
  };
  const scope = (s) => ({ report: { dataScope: { scope: s } } });
  assert.equal(await share(scope('public')), 200);
  assert.equal(await share(scope('user_private')), 403, 'own portfolio');
  assert.equal(await share({ report: {} }), 403, 'no provenance');
  assert.equal(await share({ ...scope('public'), attachment_name: 'mine.pdf' }), 403, 'a file');
  assert.notEqual(await share({ ...scope('public'), org_id: ORG_A }), 200, 'a council');
  assert.notEqual(await share({ ...scope('public'), user_id: 'someone' }), 200, 'not theirs');
  assert.notEqual(await share(null), 200, 'the run is gone');
  assert.equal(await share(null, { kind: 'ping', run_id: null }), 403, 'a quick answer');
});

test('a public link ends after 90 days, and an unreadable date is not live', () => {
  const day = 86_400_000;
  const now = Date.parse('2026-12-28');
  const at = (d) => new Date(now - d * day).toISOString();
  assert.deepEqual(
    [at(0), at(89), at(91), null, 'soon'].map((d) => shareIsLive(d, now)),
    [true, true, false, false, false],
  );
  for (const f of [
    'src/app/sonar/shared/[token]/page.js',
    'src/app/api/sonar/shared/[token]/route.js',
  ])
    assert.match(readFileSync(f, 'utf8'), /!shareIsLive\(row\.shared_at\)/, f);
});

test('approved lessons keep working, and none carries private material', () => {
  assert.ok(SNAPSHOT.lessons.length > 0);
  const dir = 'sonar-learning/artifacts';
  const base = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  for (const a of base) assert.deepEqual(validateArtifact(a), { ok: true, errors: [] }, a.id);
  /* The same lesson from a private source, or with a person in it, is refused. */
  const with_ = (over) => validateArtifact({ ...base[0], ...over }).ok;
  for (const type of PRIVATE_SOURCES)
    assert.equal(with_({ source: { ...base[0].source, type } }), false, type);
  assert.equal(with_({ source: { ...base[0].source, containsPrivateData: true } }), false);
  assert.equal(with_({ source: { ...base[0].source, visibility: 'org' } }), false);
  assert.equal(with_({ trigger: { ...base[0].trigger, question: 'ask pat@example.com' } }), false);
});

test('gate: one door in, one door out', () => {
  assert.equal(new Set(SCOPES).size, 6);
  const all = readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f));
  for (const f of all) {
    const s = readFileSync(`src/${f}`, 'utf8');
    if (/from\('sonar_research_memory'\)/.test(s)) assert.equal(f, 'lib/sonar/engine/memory.js');
    /* Curated examples: read by Sonar, written only by the curated-content job. */
    if (/from\('sonar_exempla[a-z_]*'\)[\s\S]{0,80}\.(insert|upsert)/.test(s))
      assert.match(f, /index-sonar-exemplary/, f);
  }
  const route = readFileSync('src/app/api/sonar/research/route.js', 'utf8');
  assert.match(route, /madeFrom = \{ orgId, attachment: Boolean\(attachment\), parentScope \}/);
  assert.match(route, /rememberRun\(admin, run, madeFrom\)/);
});
