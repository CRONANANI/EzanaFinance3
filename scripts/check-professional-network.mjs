/** The Ezana Card, connections, employer consent and the recruiter workspace. Run: npm run test:professional */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cardOf,
  cleanCard,
  cleanSearch,
  matches,
  summaryOf,
} from '../src/lib/professional/card.js';
import { VISIBILITY, mayRead, viewOf } from '../src/lib/professional/model.js';

const read = (p) => readFileSync(p, 'utf8');
const ROLE = {
  key: 'member:1',
  kind: 'council_role',
  title: 'Analyst',
  issuer: 'Council One',
  detail: 'Example University, Current',
  period: 'Sep 2026 to now',
  verifiedBy: 'council',
};
const GAME = {
  key: 'game:2',
  kind: 'competition',
  title: 'Finished 3 of 40',
  issuer: 'Example Game',
  detail: '',
  period: 'Dec 2026',
  verifiedBy: 'platform',
};
const profile = {
  user_id: 'secret-user-id',
  handle: 'abcdefghijkm',
  headline: 'Equity research',
  about: 'Semiconductors',
  location: 'Hamilton',
  graduation_year: 2027,
  public_on: false,
  network_on: false,
  employer_on: true,
  shown_credentials: ['member:1'],
  details: {
    education: [{ school: 'Example University' }],
    specializations: ['Valuation'],
    career: ['Risk'],
    availability: 'internship',
    links: [{ url: 'https://example.com', label: 'x' }],
  },
  sections: { about: 'link', links: 'owner' },
};
const person = {
  name: 'Ana Silva',
  photo: 'https://example.com/a.png',
  username: 'ana-private-name',
};
const employer = (p = profile, grant = { employerMaySee: true }) =>
  viewOf({ profile: p, person, credentials: [ROLE, GAME] }, 'employer', grant);

test('an employer reads what members read, career on top, and only when the database said so', () => {
  assert.equal(viewOf({ profile, person }, 'employer'), null, 'without the answer: nothing');
  assert.equal(employer(profile, { employerMaySee: 'yes' }), null);
  const v = employer();
  assert.equal(v.about, undefined, 'a part for private links stays closed');
  assert.equal(v.links, undefined);
  assert.equal(v.career.availability, 'Open to internships');
  assert.equal(v.career.graduation, '2027');
  assert.equal(employer({ ...profile, sections: { career: 'owner' } }).career, undefined);
  assert.equal(
    viewOf({ profile, person }, 'network'),
    null,
    'employer consent opens the page to nobody else',
  );
  assert.equal(mayRead('employer', 'link'), false);
  assert.ok(VISIBILITY.some((x) => x.scope === 'employer' && /approved/.test(x.text)));
});

test('a card shows what its owner chose, from their own records, and no way to reach them', () => {
  const shows = {
    affiliation: 'member:1',
    credentials: ['game:2', 'member:99', 'game:2'],
    photo: false,
  };
  const c = cardOf({ profile, person, credentials: [ROLE, GAME], shows });
  assert.equal(c.affiliation.at, 'Council One');
  assert.deepEqual(
    c.credentials.map((x) => x.title),
    ['Finished 3 of 40'],
  );
  assert.equal(c.photo, null);
  assert.doesNotMatch(
    JSON.stringify(c),
    /secret-user-id|abcdefghijkm|ana-private-name|Semiconductors|https:/,
  );
  assert.equal(
    cleanCard({ affiliation: 'game:2' }, [ROLE, GAME]).affiliation,
    null,
    'a result is not an affiliation',
  );
  assert.deepEqual(cleanCard({ affiliation: 'member:1' }, []), {
    affiliation: null,
    credentials: [],
    headline: true,
    photo: true,
  });
  assert.equal(cardOf({ profile, person: null }), null, 'a closed account has no card');
});

test('a search finds only what the employer may read', () => {
  const v = employer();
  assert.ok(matches(v, cleanSearch({ university: 'example' })));
  assert.ok(
    matches(
      v,
      cleanSearch({
        interest: 'Valuation',
        graduation: 2027,
        availability: 'internship',
        with: 'council',
      }),
    ),
  );
  assert.ok(
    !matches(v, cleanSearch({ text: 'semiconductors' })),
    'words of a closed part are not found',
  );
  assert.ok(
    !matches(v, cleanSearch({ with: 'competition' })),
    'a credential not shown is not found',
  );
  assert.ok(
    !matches(
      employer({ ...profile, sections: { career: 'owner' } }),
      cleanSearch({ graduation: 2027 }),
    ),
  );
  assert.ok(!matches(null, cleanSearch({})));
  assert.deepEqual(
    cleanSearch({ interest: '<b>', availability: 'none', graduation: 'x', with: 'money' }),
    {
      text: '',
      university: '',
      interest: null,
      availability: null,
      graduation: null,
      with: null,
    },
  );
  const line = summaryOf(v);
  assert.doesNotMatch(JSON.stringify(line), /secret-user-id|score|rank|elo|return/i);
});

test('every step of the network goes through the database’s own functions', () => {
  const s = read('src/lib/professional/network.js');
  for (const t of [
    'employers',
    'employer_members',
    'event_employers',
    'professional_event_people',
    'professional_connections',
    'employer_candidates',
    'partner_capabilities',
  ])
    assert.doesNotMatch(s, new RegExp(`from\\('${t}'\\)\\s*\\.(insert|upsert)`), t);
  assert.doesNotMatch(
    s,
    /update\(\{[^}]*\b(state|admitted|is_on|granted|revoked_at|employer_on)\b/,
  );
  for (const f of [
    'searchPeople',
    'viewPerson',
    'savePerson',
    'dropPerson',
    'savedPeople',
    'companyOf',
    'saveCompany',
  ])
    assert.match(
      s.split(`export async function ${f}(`)[1].split('\nexport ')[0],
      /await seatAt\(db, userId, employerId\)/,
      f,
    );
  for (const f of ['searchPeople', 'savedPeople'])
    assert.match(
      s.split(`export async function ${f}(`)[1].split('\nexport ')[0],
      /await maySee\(/,
      `${f} reads consent again`,
    );
  assert.match(s, /\.sort\(\(a, b\) => a\.name\.localeCompare/, 'alphabetical, not ranked');
});

test('hosting, judging, sponsoring or a firm’s name never recruits', () => {
  const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  const s = code('src/lib/professional/network.js');
  assert.doesNotMatch(
    s,
    /can_host|isActivePartner|is_partner|pitch_judges|hosted_competition_cohosts|host_user_id/,
  );
  assert.doesNotMatch(code('src/lib/competitions/recruiting.js'), /\bfirm\b.*from\(|\.eq\('firm'/);
  for (const f of [
    ...['flag', 'score', 'session', 'submit'].map(
      (x) => `src/app/api/competitions/judge/${x}/route.js`,
    ),
    'src/app/judge/[token]/page.js',
  ])
    assert.doesNotMatch(read(f), /professional\/|employer/i, f);
});

test('the scanned page signs nobody in, is not listed, and says nothing of whose it is', () => {
  const s = read('src/app/card/[code]/page.js');
  assert.match(s, /index: false/);
  assert.match(s, /referrer: 'no-referrer'/);
  assert.doesNotMatch(s, /generateMetadata/);
  assert.match(s, /readCard\(/);
});
