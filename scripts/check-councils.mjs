/** The Council Directory, public applications and demonstrations. Run: npm run test:councils */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applicantStatus,
  cleanApplication,
  cleanListing,
  councilView,
  filterListings,
  formIsOpen,
  listingLine,
  stateOf,
} from '../src/lib/councils/model.js';
import * as demo from '../src/lib/demo/scenes.js';

const read = (p) => readFileSync(p, 'utf8');
const L = {
  slug: 'one',
  name: 'Council One',
  university: 'Example University',
  country: 'Canada',
  region: 'Ontario',
  website: 'https://example.com',
  about: 'We invest.',
  mandate: 'Long only',
  fund_type: 'equity',
  specializations: ['Valuation'],
  collaborating: true,
  sections: {},
  listed: true,
  claimed: true,
};
const DATA = {
  people: [{ name: 'Ana Silva', title: 'President', user_id: 'secret-id' }],
  works: [
    {
      status: 'published',
      visibility: 'public',
      published: { title: 'Open memo', kind: 'investment_memo' },
      published_at: '2026-12-01',
    },
    {
      status: 'published',
      visibility: 'network',
      published: { title: 'Members memo', kind: 'valuation' },
      published_at: '2026-12-02',
    },
    { status: 'draft', visibility: 'public', published: null, title: 'Draft memo' },
  ],
  results: [{ name: 'Example Final', team: 'One', rank: 1, field: 4 }],
  metrics: { roi_pct: 5, sharpe: 1 },
  forms: [{ title: 'Apply', slug: 'abc123', closes_at: null, id: 'secret-form' }],
};

test('a hidden, suspended or unknown council has no page', () => {
  assert.equal(councilView({ ...L, listed: false }, DATA), null);
  assert.equal(councilView({ ...L, suspended: true }, DATA, 'public', { preview: true }), null);
  assert.equal(councilView(L, DATA, 'admin'), null);
  assert.ok(
    councilView({ ...L, listed: false }, DATA, 'public', { preview: true }),
    'its keeper can look first',
  );
});

test('each reader gets only the parts opened to them', () => {
  const open = councilView(L, DATA, 'public');
  assert.deepEqual(
    open.research.map((w) => w.title),
    ['Open memo'],
  );
  assert.equal(open.people, undefined, 'names start closed to the public');
  assert.equal(open.performance, undefined, 'figures start closed to everyone');
  const members = councilView(L, DATA, 'network');
  assert.equal(members.people[0].name, 'Ana Silva');
  assert.equal(members.research.length, 2);
  assert.equal(members.performance, undefined);
  assert.doesNotMatch(JSON.stringify([open, members]), /secret-id|secret-form|Draft memo/);
  const shut = councilView(
    { ...L, sections: { recruitment: 'off', competitions: 'off', research: 'off' } },
    DATA,
    'network',
  );
  assert.equal(shut.recruiting, false);
  assert.equal(shut.competed, false);
  assert.equal(shut.research, undefined);
});

test('a council that has not joined says so, and nothing is said in its name', () => {
  const l = { ...L, claimed: false, sections: { performance: 'public', people: 'public' } };
  const v = councilView(l, DATA, 'network');
  assert.equal(v.state, 'unclaimed');
  for (const k of ['people', 'research', 'performance', 'competitions', 'recruitment'])
    assert.equal(v[k], undefined, k);
  assert.equal(v.about, '');
  assert.equal(listingLine(l).mandate, '');
  assert.equal(stateOf({ ...L, verified_at: '2027-01-01' }), 'verified');
});

test('the directory filters', () => {
  const list = [
    L,
    {
      ...L,
      slug: 'two',
      name: 'Council Two',
      region: 'Quebec',
      collaborating: false,
      recruiting: true,
    },
  ].map(listingLine);
  const slugs = (q) => filterListings(list, q).map((l) => l.slug);
  assert.deepEqual(slugs({}), ['one', 'two']);
  assert.deepEqual(slugs({ region: 'Quebec' }), ['two']);
  assert.deepEqual(slugs({ only: 'recruiting' }), ['two']);
  assert.deepEqual(slugs({ only: 'collaborating' }), ['one']);
  assert.deepEqual(slugs({ text: 'valuation', fund: 'Equity fund' }), ['one', 'two']);
  assert.deepEqual(slugs({ only: 'nonsense' }), []);
});

test('what comes in is cleaned', () => {
  assert.match(cleanListing({ website: 'javascript:alert(1)' }).problem, /https/);
  const { listing } = cleanListing({
    about: 'x',
    fund_type: 'money',
    specializations: ['Valuation', '<b>'],
    sections: { people: 'everyone' },
    org_id: 'x',
    verified_at: 'now',
  });
  assert.equal(listing.fund_type, '');
  assert.deepEqual(listing.specializations, ['Valuation']);
  assert.equal(listing.sections.people, 'network');
  assert.ok(!('org_id' in listing) && !('verified_at' in listing) && !('listed' in listing));
});

test('an application answers the form’s own questions', () => {
  const fields = [
    { kind: 'long_text', label: 'Why us', required: true },
    { kind: 'dropdown', label: 'Team', options: ['Energy'] },
    { kind: 'file', label: 'Model' },
  ];
  const good = {
    name: 'Sam Example',
    email: 'Sam@Example.com',
    answers: { 0: 'Because', 1: 'Energy', 2: 'https://example.com/m', 9: 'extra' },
  };
  const { application, email } = cleanApplication(good, fields);
  assert.equal(email, 'sam@example.com');
  assert.deepEqual(application.responses, {
    'Why us': 'Because',
    Team: 'Energy',
    Model: 'https://example.com/m',
  });
  assert.match(cleanApplication({ ...good, email: 'nobody' }, fields).problem, /email/);
  assert.match(cleanApplication({ ...good, answers: {} }, fields).problem, /Why us/);
  assert.match(cleanApplication({ ...good, resume: 'http://x' }, fields).problem, /https/);
  assert.equal(
    cleanApplication({ ...good, answers: { 0: 'a', 1: 'Nope' } }, fields).application.responses
      .Team,
    undefined,
  );
});

test('a form is public only when someone said so, and while it is open', () => {
  const f = { is_open: true, public_page: true, cohort_id: 'c' };
  const now = Date.parse('2027-01-10');
  assert.equal(formIsOpen(f, now), true);
  assert.equal(formIsOpen({ ...f, public_page: false }, now), false);
  assert.equal(formIsOpen({ ...f, opens_at: '2027-02-01' }, now), false);
  assert.equal(formIsOpen({ ...f, closes_at: '2027-01-01' }, now), false);
  for (const s of ['accepted', 'rejected', 'declined', 'offer', 'x'])
    assert.equal(
      applicantStatus(s),
      applicantStatus('rejected'),
      'an outcome is the council’s to tell',
    );
});

test('a demonstration is invented data that reaches nothing', () => {
  for (const f of ['src/lib/demo/scenes.js', 'src/components/demo/Demonstration.jsx']) {
    const s = read(f);
    assert.doesNotMatch(s, /supabase|getAdminClient|\/server'/, f);
    assert.deepEqual(
      [...s.matchAll(/fetch\('([^']+)'/g)]
        .map((m) => m[1])
        .filter((u) => u !== '/api/councils/demo'),
      [],
      f,
    );
  }
  assert.match(demo.DEMO_LABEL, /invented/i);
  assert.ok(demo.demoPage() && demo.demoCard() && demo.demoCouncil());
  assert.match(JSON.stringify(demo.demoCouncil()), /fictional/);
});

test('the server goes through the database’s own steps and never reads a council’s workspace', () => {
  const s = read('src/lib/councils/server.js');
  assert.doesNotMatch(s, /\.(insert|upsert|delete)\(|\.update\(\{/);
  assert.doesNotMatch(
    s,
    /from\('(org_positions|org_research_notes|org_pitches|org_meetings|org_applicant_scores|org_assignments)'\)/,
  );
  assert.match(read('src/app/(dashboard)/councils/layout.js'), /<OrgShell>/);
  for (const d of ['apply/[slug]', 'demo'])
    assert.match(read(`src/app/${d}/page.js`), /index: false/, d);
});
