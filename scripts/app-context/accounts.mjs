/* The account types of the environment brief, all synthetic. `may` is what each may open. */
const id = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
export const ORG_A = '11111111-1111-4111-8111-111111111111';
export const ORG_B = '22222222-2222-4222-8222-222222222222';
export const ORGS = {
  [ORG_A]: {
    id: ORG_A,
    name: 'Council Alpha',
    university_name: 'Alpha University',
    is_active: true,
  },
  [ORG_B]: { id: ORG_B, name: 'Council Beta', university_name: 'Beta University', is_active: true },
};
const A = (n, key, extra = {}) => ({
  id: id(n),
  key,
  email: `${key}@example.test`,
  plan: null,
  partner: false,
  orgs: [],
  ...extra,
});
export const ACCOUNTS = [
  A(1, 'personal'),
  A(2, 'partner', { partner: true }),
  A(3, 'council', { orgs: [[ORG_A, 'analyst']] }),
  A(4, 'personal-partner', { partner: true, plan: 'personal_advanced_annual' }),
  A(5, 'personal-council', { orgs: [[ORG_A, 'analyst']], plan: 'personal_advanced_annual' }),
  A(6, 'partner-council', { partner: true, orgs: [[ORG_A, 'analyst']] }),
  A(7, 'all-three', {
    partner: true,
    orgs: [[ORG_A, 'executive']],
    plan: 'personal_advanced_annual',
  }),
  A(8, 'admin', { admin: true }),
  A(9, 'super', {
    admin: true,
    partner: true,
    orgs: [[ORG_A, 'executive']],
    plan: 'personal_advanced_annual',
  }),
  A(10, 'super-no-council', { admin: true, partner: true, plan: 'personal_advanced_annual' }),
  A(11, 'two-councils', {
    orgs: [
      [ORG_A, 'analyst'],
      [ORG_B, 'executive'],
    ],
  }),
  A(12, 'suspended', { partner: true, orgs: [[ORG_A, 'analyst']], disabled: true }),
  A(13, 'revoked', { formerPartner: true, formerOrgs: [[ORG_A, 'executive']] }),
  A(14, 'lapsed', { plan: 'personal_advanced_annual', status: 'canceled' }),
];
export const account = (key) => ACCOUNTS.find((a) => a.key === key);
export const ADMIN_EMAILS = ACCOUNTS.filter((a) => a.admin)
  .map((a) => a.email)
  .join(',');
