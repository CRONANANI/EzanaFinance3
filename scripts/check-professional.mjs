/**
 * The professional profile: what each reader gets, and what nobody can write by hand.
 *   npm run test:professional   (this file, then the database rules in check-professional-db.mjs)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as M from '../src/lib/professional/model.js';
import {
  COMPETITION_SCOPE_APIS,
  competitionApiAllowed,
  competitionPageAllowed,
} from '../src/lib/auth/competition-scope.js';

const read = (p) => readFileSync(p, 'utf8');
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
const SECRET = 'SECRET-WORDS';
const work = (x = {}) => ({
  id: 'w1',
  user_id: 'u1',
  org_id: null,
  status: 'published',
  visibility: 'public',
  featured: false,
  published_at: '2026-12-01',
  title: SECRET,
  published: { title: 'Public title', kind: 'valuation', roles: ['lead_author'], version: 1 },
  people: [],
  ...x,
});
const base = (over = {}, rest = {}) => ({
  person: { name: 'Ana', photo: 'https://x.y/a.png' },
  profile: {
    user_id: 'u1',
    handle: 'abcdefghijk2',
    headline: 'Analyst',
    about: 'About me',
    location: 'Montreal',
    graduation_year: 2027,
    public_on: true,
    network_on: true,
    shown_credentials: ['member:m1'],
    sections: {},
    ...over,
    details: {
      education: [{ school: 'McGill' }],
      career: ['Risk'],
      availability: 'internship',
      links: [{ url: 'https://a.b/', label: 'a.b' }],
      ...over.details,
    },
  },
  works: [work()],
  credentials: [
    { key: 'member:m1', title: 'Analyst', issuer: 'Council', verifiedBy: 'council' },
    { key: 'member:m2', title: SECRET, issuer: 'Council', verifiedBy: 'council' },
  ],
  recommendations: [{ state: 'shown', body: 'Good work', author: 'Ben', relationship: 'managed' }],
  ...rest,
});

test('closed is closed: each audience needs its own yes', () => {
  const see = (pub, net) => (who) =>
    Boolean(M.viewOf(base({ public_on: pub, network_on: net }), who));
  assert.deepEqual(['public', 'network', 'link', 'owner'].map(see(false, false)), [
    false,
    false,
    true,
    true,
  ]);
  assert.deepEqual(['public', 'network'].map(see(false, true)), [false, true]);
  assert.deepEqual(['public', 'network'].map(see(true, false)), [true, true]);
  for (const who of ['employer', 'admin', '', undefined, '__proto__', 'constructor'])
    assert.equal(M.viewOf(base(), who), null, String(who));
});

test('a closed part is not in the answer, not even as a name', () => {
  const sections = { about: 'owner', education: 'link', links: 'network', credentials: 'nonsense' };
  const at = (who) => M.viewOf(base({ sections }), who);
  assert.ok(!('about' in at('public')) && !('about' in at('link')) && 'about' in at('owner'));
  assert.equal(at('public').location, '', 'the place goes with the rest of About');
  assert.ok(!('education' in at('network')) && 'education' in at('link'));
  assert.ok(!('links' in at('public')) && 'links' in at('network'));
  assert.ok(!('career' in at('network')), 'career interests are for a private link unless opened');
  assert.ok('credentials' in at('public'), 'an unknown level falls back to the default');
});

test('nothing unpublished, unchosen or internal reaches a reader', () => {
  const people = [{ name: 'Ben', roles: ['analyst'] }];
  const data = base(
    {},
    {
      works: [
        work({ people }),
        ...['draft', 'requested', 'withdrawn', 'superseded'].map((status) =>
          work({ id: status, status, published: { title: SECRET, roles: [] } }),
        ),
        work({ id: 'n', visibility: 'network', published: { title: 'For members', roles: [] } }),
      ],
      recommendations: ['asked', 'written', 'hidden', 'withdrawn'].map((state) => ({
        state,
        body: SECRET,
        author: 'X',
      })),
    },
  );
  for (const who of ['public', 'network', 'link', 'owner']) {
    const s = JSON.stringify(M.viewOf(data, who));
    assert.doesNotMatch(s, new RegExp(SECRET), who);
    assert.doesNotMatch(s, /user_id|org_id|member:m1|"id"/, `${who}: no internal id`);
  }
  assert.deepEqual(
    M.viewOf(data, 'public').work.map((w) => w.title),
    ['Public title'],
  );
  assert.equal(M.viewOf(data, 'network').work.length, 2);
  assert.ok(!('recommendations' in M.viewOf(data, 'owner')));
});

test('an empty profile reads as empty: no zero, no filler', () => {
  const v = M.viewOf(
    {
      person: { name: 'Ana' },
      profile: { handle: 'x', public_on: true, details: {}, sections: {} },
    },
    'public',
  );
  assert.deepEqual(Object.keys(v).sort(), ['handle', 'headline', 'location', 'name', 'photo']);
});

test('credentials come from records, and say who confirms them', () => {
  const out = M.credentialsFrom({
    memberships: [
      {
        id: 'a',
        role: 'analyst',
        is_active: false,
        joined_at: '2024-09-01',
        departed_at: '2026-04-30',
        org: { name: 'Council' },
      },
      { id: 'b', role: 'analyst', is_active: true, org: null },
    ],
    games: [{ id: 'g', name: 'Game', rank: null, field: 12, ended_at: '2026-05-01' }],
    pitches: [{ id: 'p', name: 'Pitch day', rank: 2, field: 8, ended_at: '2026-06-01' }],
    works: [
      work({ org_id: 'o', published: { title: 'T', org: 'Council' } }),
      work({ org_id: 'o', status: 'withdrawn', published: { title: 'T', org: 'Council' } }),
    ],
  });
  assert.equal(out.length, 4);
  const role = out.find((c) => c.kind === 'council_role');
  assert.match(role.detail, /Former/);
  assert.equal(role.period, 'Sep 2024 to Apr 2026');
  assert.equal(out.find((c) => c.key === 'game:g').title, 'Took part', 'no place without a result');
  assert.ok(out.every((c) => M.VERIFIED_BY[c.verifiedBy]));
});

test('what is typed is cleaned: text stays text, a link is a real https address', () => {
  for (const bad of [
    'javascript:alert(1)',
    'http://a.b',
    'https://user:pw@a.b',
    'https://localhost',
    'data:text/html,x',
    '',
    null,
  ])
    assert.equal(M.safeLink(bad), null, String(bad));
  assert.equal(M.safeLink(' https://example.com/x '), 'https://example.com/x');
  const p = M.cleanProfile({
    headline: 'a\u202Eb\nc',
    graduation_year: '12',
    public_on: true,
    user_id: 'someone else',
    details: {
      links: [{ url: 'javascript:1' }],
      specializations: ['Valuation', 'Made up'],
      education: 'x',
      extra: 1,
    },
    sections: { about: 'everyone', work: 'owner', hack: 'public' },
  });
  assert.equal(p.headline, 'ab c');
  assert.equal(p.graduation_year, null);
  assert.ok(!('public_on' in p) && !('user_id' in p), 'saving words never opens a page');
  assert.deepEqual(
    [p.details.links, p.details.specializations, p.details.education],
    [[], ['Valuation'], []],
  );
  assert.ok(!('extra' in p.details) && !('hack' in p.sections));
  assert.equal(p.sections.work, 'owner');
  assert.ok(M.cleanWork({ title: 'A title', kind: 'other', roles: ['ceo'] }).problem);
  const { work: w } = M.cleanWork({
    title: 'A title',
    kind: 'other',
    roles: ['analyst'],
    status: 'published',
    org_id: 'x',
  });
  assert.ok(!('status' in w) && !('org_id' in w));
  assert.equal(w.visibility, 'network', 'never public by default');
});

test('every route is signed in, except the one that opens a page', () => {
  const routes = files('src/app/api/professional');
  assert.ok(routes.length >= 8);
  for (const f of routes) {
    const s = read(f);
    if (f.includes('/view/')) assert.match(s, /readPage\(/);
    else {
      assert.match(s, /professionalRoute\(/, f);
      assert.doesNotMatch(s, /requireAuth: false|body\.user|user_id/, f);
    }
  }
  assert.match(read('src/lib/professional/route.js'), /requireAuth: true/);
  assert.match(read('src/lib/professional/route.js'), /private, no-store/);
});

test('the server never decides visibility or publication by a plain write', () => {
  const s = read('src/lib/professional/server.js');
  assert.doesNotMatch(
    s,
    /update\(\{[^}]*\b(status|public_on|network_on|employer_on|org_approved_by|state)\b/,
  );
  assert.match(s, /rpc\('professional_set_visibility'/);
  assert.match(s, /rpc\('professional_work_act'/);
  assert.match(s, /isBlockedPair\(db, viewerId, profile\.user_id\)/);
  /* A suggestion offers the title of a council record. Its text is never read for a profile. */
  assert.doesNotMatch(
    s,
    /thesis_full|thesis_short|abstract|decision_rationale|select\('[^']*\bbody\b[^']*'\)[^;]*org_research_notes/,
  );
  for (const w of [
    'holdings',
    'org_grades',
    'org_member_rating',
    'email',
    'linkedin_url',
    'employer_industry',
  ])
    assert.ok(!s.includes(w), w);
});

test('a private link keeps its key out of addresses, logs and search', () => {
  assert.match(read('src/lib/professional/server.js'), /#k=\$\{token\}/);
  const client = read('src/components/professional/PrivateLinkPage.jsx');
  assert.match(client, /location\.hash/);
  assert.match(client, /replaceState/);
  const page = read('src/app/p/[handle]/page.js');
  assert.match(page, /index: false/);
  assert.match(page, /no-referrer/);
  assert.doesNotMatch(
    page,
    /generateMetadata|searchParams/,
    'a preview never names whose page it is',
  );
});

test('a player’s account gets this and nothing more', () => {
  assert.ok(
    competitionPageAllowed('/professional') && competitionApiAllowed('/api/professional/profile'),
  );
  for (const p of ['/home', '/org-team-hub', '/professionals', '/settings'])
    assert.ok(!competitionPageAllowed(p), p);
  for (const p of ['/api/professionals', '/api/org/status', '/api/profile/me'])
    assert.ok(!competitionApiAllowed(p), p);
  assert.equal(COMPETITION_SCOPE_APIS.length, 4);
});

test('a page asks who is signed in with a helper that can know', () => {
  /* getCurrentUser() needs a request. Without one it answers null, and a signed-in reader was
     treated as a visitor on /p until January 2, 2027. */
  for (const f of ['p/[handle]', 'card/[code]', '(dashboard)/councils/[slug]']) {
    const s = readFileSync(`src/app/${f}/page.js`, 'utf8');
    assert.match(s, /await getPageUser\(\)/, f);
    assert.doesNotMatch(s, /getCurrentUser/, f);
  }
});
