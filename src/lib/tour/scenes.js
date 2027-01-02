/**
 * What a demonstration shows. Every person, council, employer and figure is invented. It is data in
 * the page: nothing here is read from an account, a council or a database, and nothing can be sent.
 */
import { councilView } from '../councils/model.js';
import { cardOf } from '../professional/card.js';
import { viewOf } from '../professional/model.js';

export const DEMO_LABEL = 'Demonstration. Every name and figure here is invented.';
export const SCENES = [
  { value: 'council', label: 'Council operations' },
  { value: 'host', label: 'Hosting a competition' },
  { value: 'player', label: 'Playing' },
  { value: 'card', label: 'Profile and card' },
  { value: 'employer', label: 'Employer workspace' },
];

const PERSON = { name: 'Maya Demo', photo: null };
const CREDENTIALS = [
  {
    key: 'member:1',
    kind: 'council_role',
    title: 'Senior Analyst',
    issuer: 'Northfield Demo Council',
    detail: 'Northfield University (fictional), Current',
    period: 'Sep 2025 to now',
    verifiedBy: 'council',
  },
  {
    key: 'game:1',
    kind: 'competition',
    title: 'Finished 3 of 48',
    issuer: 'Demo Autumn Investment Game',
    detail: 'Practice portfolio, virtual cash',
    period: 'Nov 2026',
    verifiedBy: 'platform',
  },
];
const PROFILE = {
  handle: 'demonstration',
  public_on: true,
  headline: 'Equity research, industrials and transport',
  about:
    'I cover railways and logistics for a student fund and build the models behind our pitches.',
  location: 'Northfield',
  graduation_year: 2027,
  shown_credentials: ['member:1', 'game:1'],
  sections: { career: 'public' },
  details: {
    education: [
      { school: 'Northfield University (fictional)', program: 'Finance', from: 2023, to: 2027 },
    ],
    experience: [],
    links: [],
    specializations: ['Equity research', 'Industrials', 'Valuation'],
    career: ['Asset management', 'Equity research'],
    regions: [],
    availability: 'graduate',
  },
};
const WORK = {
  status: 'published',
  visibility: 'public',
  featured: true,
  published_at: '2026-11-20',
  published: {
    title: 'A demo rail operator: what pricing power is worth',
    kind: 'investment_memo',
    summary:
      'Why volume matters less than price for a network that cannot be rebuilt, and what would prove this wrong.',
    roles: ['lead_author', 'modeller'],
    org: 'Northfield Demo Council',
    completed_on: '2026-11-01',
    version: 1,
  },
  people: [],
};
export const demoPage = () =>
  viewOf({ profile: PROFILE, person: PERSON, works: [WORK], credentials: CREDENTIALS }, 'public');
export const demoCard = () =>
  cardOf({
    profile: PROFILE,
    person: PERSON,
    credentials: CREDENTIALS,
    shows: { affiliation: 'member:1', credentials: ['game:1'] },
  });

export const demoCouncil = () =>
  councilView(
    {
      slug: 'demo',
      listed: true,
      claimed: true,
      verified_at: '2026-09-01',
      name: 'Northfield Demo Council',
      university: 'Northfield University (fictional)',
      region: 'Ontario',
      country: 'Canada',
      about: 'A student-run equity fund with 24 members in four sector teams.',
      mandate: 'Long only, North American equities, at most 8% in one company.',
      fund_type: 'equity',
      specializations: ['Equity research', 'Valuation', 'Risk management'],
      collaborating: true,
      sections: { people: 'public', performance: 'public' },
    },
    {
      people: [
        { name: 'Maya Demo', title: 'Senior Analyst' },
        { name: 'Theo Sample', title: 'President' },
      ],
      works: [{ ...WORK, author: 'Maya Demo' }],
      results: [
        {
          name: 'Demo Stock Pitch Final',
          team: 'Northfield',
          rank: 2,
          field: 12,
          ended: '2026-10-30',
        },
      ],
      metrics: {
        roi_pct: 9.4,
        sharpe: 1.12,
        volatility_pct: 12.8,
        max_drawdown_pct: -6.1,
        period_label: '2026',
        self_reported: true,
      },
      forms: [],
    },
  );

export const PITCHES = [
  ['A demo rail operator', 'Industrials', 'Maya Demo', 'Vote on Jan 14'],
  ['A demo software maker', 'Technology', 'Iris Sample', 'In review'],
  ['A demo lender', 'Financials', 'Omar Demo', 'Draft'],
];
export const PLAYERS = [
  [1, 'Iris S.', 12.4],
  [2, 'Omar D.', 10.9],
  [3, 'Maya D.', 9.7],
  [4, 'Theo S.', 6.2],
  [5, 'Lena D.', 4.8],
];
export const CANDIDATES = [
  ['Iris Sample', 'Technology research', 'Graduates in 2028, open to internships'],
  [
    'Maya Demo',
    'Equity research, industrials and transport',
    'Graduates in 2027, open to graduate roles',
  ],
  ['Omar Demo', 'Credit and financials', 'Graduates in 2027, open to roles'],
];
