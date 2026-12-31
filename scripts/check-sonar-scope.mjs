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
const {
  SCOPES,
  PUBLIC_SOURCES,
  classifyRun,
  isPublishable,
  isSharedRow,
  reasonsOfStoredRun,
  scopeOfStoredRun,
} = await import('../src/lib/sonar/data-scope.js');
const { rememberRun, recallEvidence } = await import('../src/lib/sonar/engine/memory.js');
const { shareIsLive, publicUrl } = await import('../src/lib/sonar/workspace.js');
const { pageDigest } = await import('../src/lib/sonar/publication.js');
const { validateArtifact } = await import('../src/lib/sonar/learning/schema.js');
const { PRIVATE_SOURCES } = await import('../src/lib/sonar/learning/constants.js');
const { SNAPSHOT } = await import('../src/lib/sonar/learning/snapshot.generated.js');
const Browser = await browserClass();
/* The database's own answer (SQL 7), for the caller's own runs. The real one is tried in
   test:security-db-final. */
const publishable = ({ p_run }, me, db) =>
  isPublishable(
    db.sonar_research_runs.find((x) => x.id === p_run),
    me,
  );
test.beforeEach(() => {
  stub.rpc.sonar_run_publishable = publishable;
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
  assert.deepEqual(rows[0].evidence.provenance, { classification: 'public', rule: 2, runId: 'r1' });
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
    (await recallEvidence(db, { subject: SUBJECT, scope, may: () => true })).map(
      (e) => e.title.split(' (')[0],
    );
  assert.deepEqual(await titles({}), ['good']);
  assert.deepEqual(await titles({ userId: 'me', orgId: ORG_B }), ['good'], 'not another council');
  assert.deepEqual(await titles({ userId: 'me', orgId: ORG_A }), ['good', 'alpha only']);
  assert.equal(db.rows.length, 6, 'nothing deleted');
  assert.equal(isSharedRow(db.rows[4]), false);
});

/* ── a council's research after someone leaves, through the real routes ───────────────────── */
/** Publishing as the page does it: look, then confirm what was shown. */
const publishRoute = () => import('../src/app/api/sonar/saved/[id]/publication/route.js');
const PUBLIC_REPORT = {
  headline: 'Apple grew faster than its peers',
  summary: 'Revenue rose 6 percent.',
  takeaways: ['Services led.', 'Margins held.'],
  evidence: [{ title: '10-K', url: 'https://www.sec.gov/x', source: 'news' }],
};
const publish = async (b, id, choices = {}) => {
  const { POST } = await publishRoute();
  const call = (body) =>
    b.call(POST, `/api/sonar/saved/${id}/publication`, { method: 'POST', body, params: { id } });
  const seen = await call(choices);
  if (seen.status !== 200) return seen;
  return call({ ...choices, confirm: true, digest: seen.data.digest });
};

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
  assert.equal((await publish(b, ITEM)).status, 403, 'not from a council');

  stub.db.org_members.find((m) => m.user_id === who.id).is_active = false;
  await b.door('user');
  assert.equal((await b.call(list, '/api/sonar/saved')).data.items.length, 0);
  assert.equal((await item(one)).status, 404);
  assert.notEqual((await publish(b, ITEM)).status, 200);
  assert.notEqual((await item(change, 'PATCH', { share: true })).status, 200);
  assert.equal(stub.db.sonar_saved_research[0].share_token, undefined, 'no link was made');
});

test('a link needs research proven public, and its owner to ask for it', async () => {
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
    const r = await publish(b, ITEM);
    assert.equal(Boolean(stub.db.sonar_saved_research[0].share_token), r.status === 200);
    return r.status;
  };
  const scope = (s, over) => ({
    report: {
      ...PUBLIC_REPORT,
      dataScope: { scope: s, context: 'personal', rule: 2, reasons: [], ...over },
    },
  });
  assert.equal(await share(scope('public')), 200);
  assert.equal(await share(scope('public', { context: 'partner' })), 403, 'made in Partner');
  assert.equal(await share(scope('public', { context: 'unknown' })), 403, 'made who knows where');
  assert.equal(await share(scope('public', { rule: 1 })), 403, 'an older record');
  assert.equal(await share(scope('public', { reasons: ['private_source'] })), 403, 'a reason');
  /* The database has the last word, and until it has the rule nothing is shared. */
  stub.rpc.sonar_run_publishable = () => false;
  assert.equal(await share(scope('public')), 403);
  delete stub.rpc.sonar_run_publishable;
  assert.equal(await share(scope('public')), 503);
  stub.rpc.sonar_run_publishable = publishable;
  assert.equal(await share(scope('user_private')), 403, 'own portfolio');
  assert.equal(await share({ report: {} }), 403, 'no provenance');
  assert.equal(await share({ ...scope('public'), attachment_name: 'mine.pdf' }), 403, 'a file');
  assert.notEqual(await share({ ...scope('public'), org_id: ORG_A }), 200, 'a council');
  assert.notEqual(await share({ ...scope('public'), user_id: 'someone' }), 200, 'not theirs');
  assert.notEqual(await share(null), 200, 'the run is gone');
  assert.equal(await share(null, { kind: 'ping', run_id: null }), 403, 'a quick answer');
});

test('every kind of account shares its own public Personal research, and only that', async () => {
  const RUN = '00000000-0000-4000-8000-000000000921';
  const ITEM = '00000000-0000-4000-8000-000000000922';
  for (const key of ['personal', 'personal-partner', 'personal-council', 'all-three', 'super']) {
    const who = account(key);
    const share = async (door, context, over = {}) => {
      stub.reset();
      stub.db.rate_limit_buckets = [];
      stub.db.sonar_research_runs = [
        {
          id: RUN,
          user_id: who.id,
          question: 'q',
          report: {
            ...PUBLIC_REPORT,
            dataScope: { scope: 'public', rule: 2, reasons: [], context },
          },
          ...over,
        },
      ];
      stub.db.sonar_saved_research = [{ id: ITEM, user_id: who.id, kind: 'research', run_id: RUN }];
      const b = new Browser(who);
      await b.door(door);
      return (await publish(b, ITEM)).status;
    };
    assert.equal(await share('user', 'personal'), 200, key);
    assert.equal(await share('user', 'partner'), 403, `${key}: partner work from Personal`);
    assert.equal(await share('user', 'organization'), 403, `${key}: council work from Personal`);
    assert.notEqual(await share('user', 'organization', { org_id: ORG_A }), 200, `${key}: council`);
    if (who.orgs.length)
      assert.equal(await share('org', 'personal'), 403, `${key}: while in a council`);
    if (who.partner)
      assert.equal(await share('partner', 'personal'), 403, `${key}: while in Partner`);
  }
});

test('before a link is made the reader sees the page, and only that page is published', async () => {
  const { PATCH: change } = await import('../src/app/api/sonar/saved/[id]/route.js');
  const { POST } = await publishRoute();
  const who = account('personal-council');
  const RUN = '00000000-0000-4000-8000-000000000931';
  const ITEM = '00000000-0000-4000-8000-000000000932';
  const b = new Browser(who);
  await b.door('user');
  const setup = (question, report = {}) => {
    stub.db.rate_limit_buckets = [];
    stub.db.sonar_research_runs = [
      {
        id: RUN,
        user_id: who.id,
        question,
        depth: 'deep',
        created_at: '2026-12-28T10:00:00Z',
        report: {
          ...PUBLIC_REPORT,
          ...report,
          dataScope: { scope: 'public', rule: 2, reasons: [], context: 'personal' },
        },
      },
    ];
    stub.db.sonar_saved_research = [
      { id: ITEM, user_id: who.id, kind: 'research', run_id: RUN, snapshot: { headline: 'FAKE' } },
    ];
  };
  const saved = () => stub.db.sonar_saved_research[0];
  const call = (body) =>
    b.call(POST, `/api/sonar/saved/${ITEM}/publication`, {
      method: 'POST',
      body,
      params: { id: ITEM },
    });

  setup('How does Apple compare with its peers?');
  const look = await call({ snapshot: { headline: 'mine' }, headline: 'mine' });
  assert.equal(look.data.ready, true);
  assert.equal(
    look.data.content.headline,
    PUBLIC_REPORT.headline,
    'never what the browser sent or saved',
  );
  assert.equal(saved().share_token, undefined, 'looking publishes nothing');
  assert.equal((await call({ confirm: true })).status, 409, 'not without what was shown');
  assert.equal((await call({ confirm: true, digest: 'x' })).status, 409);
  stub.db.sonar_research_runs[0].report.summary = 'Changed since.';
  assert.equal(
    (await call({ confirm: true, digest: look.data.digest })).status,
    409,
    'nor something newer',
  );
  assert.equal(saved().share_token, undefined);
  /* The switch alone no longer makes a link. */
  const old = await b.call(change, `/api/sonar/saved/${ITEM}`, {
    method: 'PATCH',
    body: { share: true },
    params: { id: ITEM },
  });
  assert.equal(old.status, 409);
  assert.equal(saved().share_token, undefined);

  /* The reader's own words about themselves stop it, until they are put another way. */
  setup('Should I sell my 500 shares of Apple in my TFSA?');
  const stop = await call({});
  assert.deepEqual([stop.data.ready, stop.data.findings.map((f) => f.part)], [false, ['question']]);
  assert.equal((await call({ confirm: true, digest: stop.data.digest })).status, 422);
  assert.equal(saved().share_token, undefined);
  const again = { publicQuestion: 'Is Apple expensive against its peers?' };
  assert.equal((await publish(b, ITEM, again)).status, 200);
  const kept = () => JSON.parse(saved().public_page);
  assert.equal(kept().content.question, again.publicQuestion);
  assert.deepEqual([kept().run, kept().rule], [saved().run_id, 2]);
  assert.equal(
    saved().public_digest,
    pageDigest(saved().public_page),
    'what is kept is what was shown',
  );
  assert.equal(
    (await publish(b, ITEM, { publicQuestion: 'Call me on 416-555-0199' })).data.ready,
    false,
  );

  /* Something private in the answer: that part can be left out; a headline cannot. */
  const theirs = 'As Council Alpha noted, revenue rose.';
  setup('How does Apple compare?', { summary: theirs });
  assert.deepEqual((await call({})).data.findings, [
    { part: 'summary', kind: 'council', label: 'your organization' },
  ]);
  assert.equal((await publish(b, ITEM, { omit: ['summary'] })).status, 200);
  assert.equal(kept().content.summary, null);
  setup('How does Apple compare?', { headline: `${theirs} Test Reader agrees` });
  assert.notEqual(
    (await publish(b, ITEM, { omit: ['summary', 'takeaways', 'headline'] })).status,
    200,
  );
  assert.equal(saved().share_token, undefined);

  /* What cannot be checked is not published. */
  setup('How does Apple compare with its peers?');
  const names = stub.db.profiles;
  stub.db.profiles = 'down';
  assert.notEqual((await publish(b, ITEM)).status, 200);
  stub.db.profiles = names;
  assert.equal(saved().share_token, undefined);
});

test('a source address never carries a key, a password or a private host', () => {
  for (const ok of [
    'https://www.sec.gov/Archives/edgar/data/320193/x.htm',
    'https://fred.stlouisfed.org/series/GDP?cid=106#notes',
    'http://example.com/a?page=2&author=x',
  ])
    assert.equal(publicUrl(ok), ok);
  for (const no of [
    'https://user:pass@example.com/x',
    'https://api.stlouisfed.org/fred/series?series_id=GDP&api_key=abc',
    'https://bucket.s3.amazonaws.com/x.pdf?X-Amz-Signature=abc',
    'https://files.example.com/x.pdf?Expires=1&Signature=abc&Key-Pair-Id=K',
    'https://storage.googleapis.com/x?X-Goog-Credential=a',
    'https://abc.supabase.co/storage/v1/object/public/x.pdf',
    'https://files.example.com/storage/v1/object/sign/x.pdf',
    'https://example.com/x?token=abc',
    'https://example.com/x#access_token=abc',
    'https://example.com/eyJhbGciOiJIUzI1NiJ9.e30.x',
    'http://localhost/x',
    'http://10.0.0.4/x',
    'https://example.com:8443/x',
    'https://intranet/x',
    'ftp://example.com/x',
    '/internal',
    `https://example.com/${'a'.repeat(600)}`,
    null,
  ])
    assert.equal(publicUrl(no), null, String(no).slice(0, 80));
});

test('screening knows common private details, and leaves ordinary research alone', async () => {
  const { screenText, publicContentOf } = await import('../src/lib/sonar/publication.js');
  const known = [
    { kind: 'name', label: 'your name', text: 'Dana Whitfield' },
    { kind: 'council', label: 'your organization', text: 'Council Alpha' },
  ];
  const kinds = (t, written = true) => screenText(t, { known, written }).map((f) => f.kind);
  for (const [text, kind] of [
    ['mail dana@example.com the answer', 'email'],
    ['call (416) 555-0199', 'phone'],
    ['card 4111 1111 1111 1111', 'card'],
    ['SSN 123-45-6789', 'id_number'],
    ['account number 00123456', 'account'],
    ['IBAN DE89 3704 0044 0532 0130 00', 'iban'],
    ['password: hunter22', 'secret'],
    ['I live at 12 Elm Street', 'address'],
    ['Is my portfolio too heavy in chips?', 'personal'],
    ['I own 200 shares of Nvidia', 'personal'],
    ['We hold a large position in Shopify', 'personal'],
    ["What does my client's fund own?", 'personal'],
    ['what Dana Whitfield bought', 'name'],
    ['council alpha and its book', 'council'],
  ])
    assert.ok(kinds(text).includes(kind), `${text}: ${kinds(text)}`);
  for (const text of [
    'How much of Lockheed Martin comes from the Pentagon?',
    'Compare Apple with Microsoft on 10-year returns, 2015-2025',
    'Which funds hold NVIDIA, and did they add in Q3 2026?',
    'What is the net worth of Elon Musk?',
    'Revenue rose to $391,035,000,000 in fiscal 2024 (0000320193-24-000123).',
    'Is the S&P 500 expensive at 6,852.34?',
    'Who owns the most Tesla shares?',
  ])
    assert.deepEqual(kinds(text), [], text);
  /* The rules about a person apply to what a person wrote. */
  assert.deepEqual(kinds('Our view: margins at the company held.', false), []);
  assert.equal(
    publicContentOf({ question: 'q', report: { portfolio: { x: 1 }, holdings: ['A'] } }).portfolio,
    undefined,
  );
});

test('evidence that is not public makes a run private, and says why', () => {
  const from = (source, over) =>
    classifyRun(run({ evidence: [{ id: 'e1', source }] }), { context: 'personal', ...over });
  assert.deepEqual(from('sec_filings'), {
    scope: 'public',
    orgId: null,
    reasons: [],
    context: 'personal',
    rule: 2,
  });
  assert.equal(from('price_analysis').scope, 'public', 'worked out from public prices');
  for (const source of ['fund_mandate', 'research_composer', 'portfolio', 'new'])
    assert.deepEqual(
      [from(source).scope, from(source).reasons],
      ['user_private', ['private_source']],
    );
  /* An attached analysis is public only when the server saw that it reads published data. */
  assert.equal(from('research_composer', { publicComposition: true }).scope, 'public');
  assert.equal(from('sec_filings', { context: 'made up' }).context, 'unknown');
  assert.equal(from('sec_filings', { context: undefined }).context, 'unknown');
});

test('a follow-up keeps every reason its parent was private', async () => {
  const parent = {
    user_id: 'u',
    attachment_name: 'x.pdf',
    report: { dataScope: { scope: 'user_private', reasons: ['own_portfolio'] } },
  };
  const child = classifyRun(run(), {
    parentScope: scopeOfStoredRun(parent),
    parentReasons: reasonsOfStoredRun(parent),
    context: 'personal',
  });
  assert.equal(child.scope, 'user_private');
  assert.deepEqual(child.reasons, ['follows_private_work', 'attached_file', 'own_portfolio']);
  assert.equal(
    classifyRun(run(), { parentScope: 'partner_private', context: 'partner' }).scope,
    'partner_private',
  );
  /* A question read with the turn before it is as private as that turn. */
  const { readPreviousTurn } = await import('../src/lib/sonar/semantic/previous-turn.js');
  const db = {
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { ...parent, label: parent.report.dataScope } }),
      };
      return q;
    },
  };
  const before = await readPreviousTurn(db, 'u', 'r');
  assert.deepEqual(
    [before.scope, before.reasons],
    ['user_private', ['attached_file', 'own_portfolio']],
  );
  const route = readFileSync('src/app/api/sonar/research/route.js', 'utf8');
  assert.match(route, /parentScope = before\.scope;/);
  assert.match(
    route,
    /if \(run && !crossing && /,
    'personal holdings after council work: not kept',
  );
  /* What the database refuses is not stored in a weaker form. */
  const { recordRun } = await import('../src/lib/sonar/engine/telemetry.js');
  const tries = [];
  const admin = {
    from: () => ({
      upsert: async (row) => (
        tries.push({ ...row }),
        { error: { code: '42501', message: 'parent_run_id column' } }
      ),
      insert: async () => ({ error: null }),
    }),
  };
  await recordRun(admin, run(), {
    userId: 'u',
    parentRunId: 'p',
    attachmentName: 'x.pdf',
    controls: {},
  });
  assert.equal(tries.length, 1);
  assert.equal(tries[0].parent_run_id, 'p');
});

test('a post about research uses the stored words, and only for research that may be shared', async () => {
  const src = readFileSync('src/app/api/community/posts/route.js', 'utf8');
  const part = src.slice(
    src.indexOf("if (type === 'sonar_share')"),
    src.indexOf("if (type === 'echo_discussion')"),
  );
  assert.match(part, /!isPublishable\(run, user\.id\)/);
  assert.doesNotMatch(part, /r\.(title|question|subject)/, 'never the saved copy');
  assert.match(part, /JSON\.parse\(r\.public_page\)\.content/, 'the approved page, as it is');
  assert.doesNotMatch(part, /run\.(question|report)/, 'not what the research says today');
  assert.match(part, /!shareIsLive\(r\.shared_at\)/);
});

test('the key of a share link stays out of logs, error reports and page statistics', async () => {
  const { SENTRY_WITHOUT_TOKENS, withoutShareToken } =
    await import('../src/lib/security/share-links.js');
  const key = 'ab'.repeat(32);
  const url = `https://ezana.world/sonar/shared/${key}?x=1`;
  assert.equal(withoutShareToken(url), 'https://ezana.world/sonar/shared/[link]?x=1');
  for (const f of Object.values(SENTRY_WITHOUT_TOKENS))
    assert.ok(
      !JSON.stringify(f({ request: { url }, spans: [{ description: `GET ${url}` }] })).includes(
        key,
      ),
    );
  assert.deepEqual(SENTRY_WITHOUT_TOKENS.beforeSend({ a: 1 }), { a: 1 });
  for (const f of ['client', 'server', 'edge'])
    assert.match(readFileSync(`sentry.${f}.config.js`, 'utf8'), /\.\.\.SENTRY_WITHOUT_TOKENS/, f);
  assert.doesNotMatch(readFileSync('src/app/layout.js', 'utf8'), /<SpeedInsights/);
  assert.match(
    readFileSync('src/app/sonar/shared/[token]/page.js', 'utf8'),
    /referrer: 'no-referrer'/,
  );
});

test('deleting an account deletes its Sonar runs, not the council’s', () => {
  const src = readFileSync('src/app/api/cron/hard-delete-accounts/route.js', 'utf8');
  const runs = src.indexOf(
    ".from('sonar_research_runs').delete().eq('user_id', acct.id).is('org_id', null)",
  );
  assert.ok(runs > 0 && runs < src.indexOf('deleteUser(acct.id)'));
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
    assert.match(
      readFileSync(f, 'utf8'),
      /row\.verified !== true \|\| !shareIsLive\(row\.shared_at\)[\s\S]*publicSnapshot\(row\.snapshot\)/,
      `${f}: only what the database built from the stored run`,
    );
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
  const from = route.slice(route.indexOf('const madeFrom = {'), route.indexOf('classifyRun(run,'));
  for (const k of [
    'orgId: filedUnder',
    'attachment: Boolean(attachment)',
    'parentScope',
    'parentReasons',
    'publicComposition',
    'context: madeIn',
  ])
    assert.ok(from.includes(k), k);
  assert.ok(
    route.indexOf('const madeIn =') < route.indexOf('new ReadableStream('),
    'read while the request is open, or it would always say Personal',
  );
  assert.match(route, /rememberRun\(admin, run, madeFrom\)/);
});
