/**
 * Tag input (Dec 6 2026): the rules (src/lib/tag-input.js), the component contract
 * (src/components/ds/TagInput.jsx) and every integration's boundaries.
 * Run: npm run test:tag-input
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  splitter,
  commitText,
  normalizeEmail,
  emailValidator,
  EMAIL_PATTERN,
  normalizeResearchTag,
  researchTagKey,
  normalizeTicker,
  tickerSyntax,
  libraryTags,
  libraryTagRoom,
  LIBRARY_TAG_LIMIT,
} from '../src/lib/tag-input.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('separators: comma, semicolon, newline; whitespace only on request', () => {
  assert.deepEqual('a, b;c\nd'.split(splitter()), ['a', ' b', 'c', 'd']);
  assert.deepEqual('a b'.split(splitter()), ['a b'], 'multi-word kept whole by default');
  assert.deepEqual('a b,c'.split(splitter(true)), ['a', 'b', 'c']);
});

test('commit: adds in order, trims, keeps multi-word values', () => {
  const r = commitText('value investing, banks ,  ', []);
  assert.deepEqual(r.added, ['value investing', 'banks']);
  assert.equal(r.draft, '');
  assert.equal(r.problem, '');
});

test('commit: bulk paste with newlines and mixed separators', () => {
  const r = commitText('a@x.edu\nb@x.edu; c@x.edu, d@x.edu', [], {
    splitOnSpace: true,
    normalize: normalizeEmail,
    validate: emailValidator(),
  });
  assert.deepEqual(r.added, ['a@x.edu', 'b@x.edu', 'c@x.edu', 'd@x.edu']);
});

test('commit: invalid values stay in the field with a message; good ones still add', () => {
  const r = commitText('a@x.edu, nope, b@x.edu, also bad', [], {
    splitOnSpace: false,
    normalize: normalizeEmail,
    validate: emailValidator(),
  });
  assert.deepEqual(r.added, ['a@x.edu', 'b@x.edu']);
  assert.equal(r.draft, 'nope, also bad');
  assert.match(r.problem, /nope is not a valid email/);
});

test('commit: duplicates are reported in words, never added twice', () => {
  const r = commitText('Banks, banks, rates', ['BANKS'], {
    normalize: normalizeResearchTag,
    keyOf: researchTagKey,
  });
  assert.deepEqual(r.added, ['rates']);
  assert.equal(r.duplicate, 'Banks');
  const same = commitText('x, x', []);
  assert.deepEqual(same.added, ['x']);
  assert.equal(same.duplicate, 'x');
});

test('commit: the maximum keeps the overflow in the field', () => {
  const r = commitText('a, b, c', ['z'], { max: 2 });
  assert.deepEqual(r.added, ['a']);
  assert.equal(r.draft, 'b, c');
  assert.equal(r.problem, 'Up to 2 at a time.');
  assert.deepEqual(commitText('a', ['z'], { max: 1 }).added, []);
});

test('commit: empty text does nothing', () => {
  assert.deepEqual(commitText(' , ;\n', ['a']), {
    added: [],
    draft: '',
    problem: '',
    duplicate: null,
  });
});

test('email: normalization and the invite route format and domain policy', () => {
  assert.equal(normalizeEmail('  Ana.Ruiz@McGill.CA '), 'ana.ruiz@mcgill.ca');
  assert.equal(normalizeEmail('mailto:a@b.co'), 'a@b.co');
  assert.equal(normalizeEmail('<a@b.co>'), 'a@b.co');
  const route = read('src/app/api/org/invites/route.js');
  assert.ok(route.includes(EMAIL_PATTERN.source.replace(/\\/g, '\\')), 'same pattern as the route');
  const v = emailValidator({ domain: '@mcgill.ca' });
  assert.equal(v('ana@mcgill.ca'), true);
  assert.match(v('ana@gmail.com'), /does not end in @mcgill\.ca/);
  assert.match(v('ana@mcgill'), /not a valid email/);
  assert.equal(emailValidator()('a@b.co'), true);
});

test('research tags: whole phrases, collapsed spaces, no markup, bounded', () => {
  assert.equal(normalizeResearchTag('  rate   cuts  '), 'rate cuts');
  assert.equal(normalizeResearchTag('<b>bold</b>'), 'bbold/b');
  assert.ok(normalizeResearchTag('x'.repeat(90)).length <= 40);
  assert.equal(researchTagKey('Banks'), researchTagKey('BANKS'));
});

test('tickers: the existing sanitizer, syntax only', () => {
  assert.equal(normalizeTicker(' $brk.b '), 'BRK.B');
  assert.equal(normalizeTicker('aapl!'), 'AAPL');
  assert.equal(tickerSyntax('AAPL'), true);
  assert.match(tickerSyntax(''), /not a valid symbol/);
  assert.match(tickerSyntax('-X'), /not a valid symbol/);
});

test('Research Library: twelve tags, the ticker kept once, the stored format', () => {
  assert.equal(LIBRARY_TAG_LIMIT, 12);
  assert.deepEqual(libraryTags(['banks', 'Rate cuts'], 'JPM'), ['banks', 'Rate cuts', 'jpm']);
  assert.deepEqual(
    libraryTags(['jpm', 'banks'], 'JPM'),
    ['jpm', 'banks'],
    'no duplicate ticker tag',
  );
  assert.deepEqual(libraryTags(['Banks', 'banks'], ''), ['Banks']);
  const twelve = Array.from({ length: 12 }, (_, i) => `t${i}`);
  assert.equal(libraryTags(twelve, 'JPM').length, 12);
  assert.equal(libraryTagRoom([], 'JPM'), 11, 'the ticker reserves a place');
  assert.equal(libraryTagRoom(['jpm'], 'JPM'), 12);
  assert.equal(libraryTagRoom([], ''), 12);
});

test('component contract: keyboard, IME, form commit, accessibility, no injected styles', () => {
  const s = read('src/components/ds/TagInput.jsx');
  assert.doesNotMatch(s, /<style|<svg/, 'one stylesheet, Bootstrap Icons');
  assert.match(s, /isComposing \|\| e\.keyCode === 229/, 'IME composition never commits');
  assert.match(s, /e\.key === 'Enter' \|\| sep/);
  assert.match(
    s,
    /e\.key === 'Tab' && draft\.trim\(\)\) \{\s*commit\(draft\);\s*return;/,
    'Tab adds without trapping focus',
  );
  assert.match(s, /e\.key === 'Backspace' \|\| e\.key === 'Delete'/);
  assert.match(s, /e\.key === 'ArrowLeft'/);
  assert.match(s, /e\.key === 'Escape' && draft/);
  assert.match(
    s,
    /commit: \(\) => \(draft\.trim\(\) \? commit\(draft\) : items\)/,
    'submit never loses the draft',
  );
  assert.match(s, /role="status"/);
  assert.match(s, /aria-invalid=\{invalid \|\| undefined\}/);
  assert.match(s, /is already added\./, 'duplicates in words, not only a flash');
  assert.match(s, /htmlFor=\{inputId\}/);
  assert.match(s, /disabled=\{disabled \|\| full\}/);
  assert.match(s, /type="hidden" name=\{name\}/);
  const css = read('src/components/ds/tag-input.css');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /pointer: coarse/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'tokens only');
  assert.match(css, /max-height: 160px;[\s\S]*overflow-y: auto/, 'large selections scroll inside');
});

/* ---------- Bulk invites ---------- */

function fakeService({ pending = [], profiles = [], members = [], failInsertFor = [] }) {
  const audit = [];
  const inserted = [];
  const from = (table) => {
    const q = { table, filters: {}, ins: null };
    const api = {
      select: () => api,
      eq: (k, v) => ((q.filters[k] = v), api),
      in: (k, v) => ((q.filters[`in:${k}`] = v), api),
      insert: (row) => {
        if (table === 'org_audit_log') {
          audit.push(row);
          return Promise.resolve({ error: null });
        }
        q.ins = row;
        return api;
      },
      single: () => {
        if (failInsertFor.includes(q.ins.email))
          return Promise.resolve({ data: null, error: { message: 'x' } });
        const invite = {
          ...q.ins,
          id: `inv-${inserted.length + 1}`,
          token: `tok-${inserted.length + 1}`,
        };
        inserted.push(invite);
        return Promise.resolve({ data: invite, error: null });
      },
      then: (res) => {
        const list =
          table === 'org_invites'
            ? pending.filter((p) => q.filters['in:email'].includes(p.email))
            : table === 'profiles'
              ? profiles.filter((p) => q.filters['in:email'].includes(p.email))
              : table === 'org_members'
                ? members.filter((m) => q.filters['in:user_id'].includes(m.user_id))
                : [];
        return Promise.resolve({ data: list, error: null }).then(res);
      },
    };
    return api;
  };
  return { from, audit, inserted };
}

test('bulk invites: a partial failure reports every address exactly', async () => {
  const { runInviteBatch, planInviteBatch, INVITE_BATCH_MAX } =
    await import('../src/lib/org-invite-batch.js');
  assert.equal(INVITE_BATCH_MAX, 25);
  const service = fakeService({
    pending: [
      { email: 'pending@mcgill.ca', expires_at: '2999-01-01T00:00:00Z' },
      { email: 'stale@mcgill.ca', expires_at: '2000-01-01T00:00:00Z' },
    ],
    profiles: [{ id: 'u-1', email: 'member@mcgill.ca' }],
    members: [{ user_id: 'u-1' }],
    failInsertFor: ['broken@mcgill.ca'],
  });
  const resendClient = {
    emails: {
      send: async ({ to }) =>
        to === 'bounce@mcgill.ca' ? { error: { message: 'no' } } : { error: null },
    },
  };
  const { results, summary } = await runInviteBatch(
    {
      service,
      resendClient,
      member: { org_id: 'org-1', user_id: 'me' },
      org: { name: 'McGill', email_domain: 'mcgill.ca' },
      role: 'analyst',
      subRole: null,
      canInvite: false,
    },
    [
      'New@McGill.ca',
      'new@mcgill.ca',
      'pending@mcgill.ca',
      'stale@mcgill.ca',
      'member@mcgill.ca',
      'nope',
      'x@gmail.com',
      'bounce@mcgill.ca',
      'broken@mcgill.ca',
    ],
  );
  assert.deepEqual(
    results.map((r) => [r.email, r.status]),
    [
      ['new@mcgill.ca', 'invited'],
      ['new@mcgill.ca', 'duplicate'],
      ['pending@mcgill.ca', 'already_invited'],
      ['stale@mcgill.ca', 'invited'],
      ['member@mcgill.ca', 'already_member'],
      ['nope', 'invalid'],
      ['x@gmail.com', 'unauthorized'],
      ['bounce@mcgill.ca', 'delivery_failed'],
      ['broken@mcgill.ca', 'failed'],
    ],
  );
  assert.deepEqual(summary, {
    invited: 2,
    duplicate: 1,
    already_invited: 1,
    already_member: 1,
    invalid: 1,
    unauthorized: 1,
    delivery_failed: 1,
    failed: 1,
  });
  assert.ok(
    results.find((r) => r.status === 'delivery_failed').link,
    'an unsent invite still returns its link',
  );
  assert.equal(service.inserted.length, 3, 'only new, eligible addresses are written');
  assert.ok(
    service.inserted.every(
      (i) => i.org_id === 'org-1' && i.can_invite === false && i.role === 'analyst',
    ),
  );
  assert.equal(service.audit.length, 3, 'every created invite is audit-logged');
  assert.equal(planInviteBatch(['a@b.co'], { domain: '' }).candidates.length, 1);
});

test('bulk invites: the route keeps the single route’s authorization', () => {
  const r = read('src/app/api/org/invites/batch/route.js');
  assert.match(r, /inviterScope\(member, assertOrgRole\)/);
  assert.match(r, /scope === 'own' && role === 'executive'/);
  assert.match(r, /const canInvite = scope === 'all' && body\?\.can_invite === true;/);
  assert.match(r, /validateInviteScope\(service, member\.org_id/);
  assert.match(r, /emails\.length > INVITE_BATCH_MAX/);
  assert.match(r, /strict: true/);
  const single = read('src/app/api/org/invites/route.js');
  assert.match(single, /resolveInviterScope\(member, assertOrgRole\)/, 'one shared rule');
  const ui = read('src/components/settings/org/InviteOnboarding.jsx');
  assert.match(ui, /\/api\/org\/invites\/batch/);
  assert.match(ui, /flush\?\.\(\)/, 'the last typed address is checked before sending');
  assert.doesNotMatch(
    ui,
    /for \([^)]*emails[^)]*\)[\s\S]{0,80}fetch\(/,
    'no client-side loop of single invites',
  );
});

/* ---------- Integrations ---------- */

test('Research Library: shared tag field, twelve-tag limit, server revalidates', () => {
  const ed = read('src/components/org/research-library/EditorDialog.jsx');
  assert.match(ed, /<ResearchTagInput/);
  assert.match(ed, /max=\{libraryTagRoom\(form\.tags, form\.ticker\)\}/);
  assert.match(ed, /const tags = libraryTags\(f\.tags, f\.ticker\);/);
  assert.match(ed, /tagsRef\.current\?\.commit\?\.\(\)/, 'a tag still being typed is saved');
  for (const f of [
    'src/app/api/org/research-notes/route.js',
    'src/app/api/org/research-notes/[id]/route.js',
  ])
    assert.match(read(f), /libraryTags\(body\.tags\.map/, f);
});

test('Echo co-authors: resolved by the server, exact username match only', () => {
  const ed = read('src/components/echo/ArticleEditor.jsx');
  assert.match(ed, /onAdd=\{addCoAuthors\}/);
  assert.match(ed, /onRemove=\{\(c\) => removeCoAuthor\(c\.id\)\}/);
  assert.match(ed, /getKey=\{\(c\) => c\.id\}/, 'chips are verified user ids');
  const api = read('src/app/api/echo/coauthors/route.js');
  assert.match(api, /\/\^\[A-Za-z0-9_\.-\]\{1,40\}\$\/\.test\(username\)/);
  assert.match(api, /\.ilike\('username', exact\)/, 'wildcards escaped');
  assert.match(api, /ownsArticle\(articleId, user\.id\)/, 'author-only');
});

test('Watchlist: manual entry through the shared field; the rich list and search stay', () => {
  const w = read('src/components/watchlist/NewWatchlistDialog.jsx');
  assert.match(w, /<TagInput[\s\S]{0,200}showChips=\{false\}/);
  assert.match(
    w,
    /values\.filter\(\(v\) => !addManual\(v\)\)/,
    'each value through the dialog’s own rules',
  );
  assert.match(w, /<CompanySearch/, 'stock search kept');
  assert.match(w, /nwd-chips/, 'Added items list kept');
});

test('Assignments and Quant Lab use the shared chips and ticker field', () => {
  assert.match(read('src/components/org/assignments/NewAssignmentDialog.jsx'), /<TagList/);
  assert.match(
    read('src/components/quants/CorrelationMatrixCard.jsx'),
    /<TickerTagInput[\s\S]{0,200}max=\{10\}/,
  );
  assert.match(
    read('src/components/quants/model-library/LiveTools.jsx'),
    /<TickerTagInput[\s\S]{0,200}max=\{10\}/,
  );
});
