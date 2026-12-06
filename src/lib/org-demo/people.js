/**
 * The demonstration council's people: the single cast every org sample uses.
 *
 * Before December 2026 each sample generator kept its own copy of the people
 * it named (Trading Desk, Command Center, Org Chart, Cohorts, Grades, the
 * Research Library), with the rank, title, coverage, mentor and graduation
 * maps spread across them. They now all read this file, so a member has one
 * name, one rank, one team and one sector on every page.
 *
 * `n` is the member number. Sample ids are derived from it
 * (`sample-member-007`, `sample-user-007`), so ids are stable across pages
 * and across reloads. Numbers 1 to 9 are the original cast and keep their
 * numbers. 10 and 11 are former members (Research Library authors), 21 and
 * 22 are this term's new joiners (Cohorts), 101 to 104 are alumni.
 *
 * Every person is invented. The names are not meant to describe anyone, no
 * email address is real, and none of these people has an auth account: they
 * exist only inside the sample bundles. Fictional members never receive
 * global admin rights; their `role` is a council role and nothing more.
 *
 * Teams (sector sleeves): 1 Financials, 2 Health Care, 3 Technology,
 * 4 Industrials. Executives sit on no team.
 *
 * Pure data: safe to import anywhere.
 */

/**
 * @typedef {{
 *   key: string, n: number, name: string,
 *   role: 'executive'|'portfolio_manager'|'analyst',
 *   sub: string|null, title: string|null, tier: string,
 *   team: number|null, coverage: string[], mentor: number|null,
 *   graduating: boolean, termOnly: boolean, cohort: 'senior'|'analyst'|'new',
 *   lateJoin: boolean, status: 'active'|'onboarding',
 * }} DemoPerson
 */

const P = (key, n, name, role, o = {}) =>
  Object.freeze({
    key,
    n,
    name,
    role,
    sub: o.sub ?? null,
    title: o.title ?? o.sub ?? null,
    tier: o.tier,
    team: o.team ?? null,
    coverage: Object.freeze(o.coverage || []),
    mentor: o.mentor ?? null,
    graduating: Boolean(o.graduating),
    termOnly: Boolean(o.termOnly),
    cohort: o.cohort || (role === 'analyst' ? 'analyst' : 'senior'),
    lateJoin: Boolean(o.lateJoin),
    status: o.status || 'active',
  });

/** The original nine. Their numbers, teams and labels are relied on by every
 *  sample (pitches, book coverage, flags, grades) and must not change. */
const CORE = [
  P('tesfaye', 1, 'Amara Tesfaye', 'analyst', {
    sub: 'Senior Analyst',
    tier: 'senior_analyst',
    team: 1,
    coverage: ['Financials'],
    mentor: 4,
    graduating: true,
  }),
  P('bekele', 2, 'Mikael Bekele', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 2,
    coverage: ['Health Care'],
    mentor: 5,
  }),
  P('haile', 3, 'Selam Haile', 'portfolio_manager', {
    sub: 'Senior PM',
    title: 'Senior Portfolio Manager',
    tier: 'senior_portfolio_manager',
    team: 3,
    graduating: true,
  }),
  P('okoye', 4, 'Chidi Okoye', 'portfolio_manager', {
    sub: 'PM',
    title: 'Portfolio Manager',
    tier: 'portfolio_manager',
    team: 1,
    termOnly: true,
  }),
  P('lindqvist', 5, 'Ingrid Lindqvist', 'portfolio_manager', {
    sub: 'PM',
    title: 'Portfolio Manager',
    tier: 'portfolio_manager',
    team: 2,
  }),
  P('park', 6, 'Daniel Park', 'portfolio_manager', {
    sub: 'PM',
    title: 'Portfolio Manager',
    tier: 'portfolio_manager',
    team: 4,
  }),
  P('rossi', 7, 'Elena Rossi', 'analyst', {
    sub: 'Senior Analyst',
    tier: 'senior_analyst',
    team: 3,
    coverage: ['Information Technology'],
    mentor: 3,
    termOnly: true,
  }),
  P('weber', 8, 'Jonas Weber', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 4,
    coverage: ['Industrials'],
    mentor: 6,
  }),
  P('alvarez', 9, 'Tomas Alvarez', 'analyst', {
    sub: 'Junior Analyst',
    tier: 'junior_analyst',
    team: 2,
    mentor: 5,
    lateJoin: true,
    status: 'onboarding',
  }),
];

/** The rest of the council (December 2026 expansion): the executive bench,
 *  the faculty advisor, a quant analyst and analysts on every sleeve, so the
 *  demonstration has the size of a real student-managed fund. Utilities is
 *  deliberately left uncovered: it is the coverage gap the Org Chart and Fund
 *  Analytics point at. */
const BENCH = [
  P('mensah', 12, 'Rahel Mensah', 'executive', {
    sub: 'Vice President',
    tier: 'vice_president',
  }),
  P('girma', 13, 'Hana Girma', 'executive', {
    sub: 'Faculty Advisor',
    tier: 'executive',
  }),
  P('asante', 14, 'Kofi Asante', 'executive', {
    sub: 'VP Operations',
    tier: 'executive',
  }),
  P('marchetti', 15, 'Sofia Marchetti', 'executive', {
    sub: 'Head of Risk',
    tier: 'executive',
    graduating: true,
  }),
  P('mehta', 16, 'Arjun Mehta', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 1,
    coverage: ['Real Estate'],
    mentor: 4,
  }),
  P('tanabe', 17, 'Yuki Tanabe', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 2,
    coverage: ['Consumer Staples'],
    mentor: 5,
  }),
  P('adeyemi', 18, 'Samuel Adeyemi', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 3,
    coverage: ['Communication Services'],
    mentor: 3,
  }),
  P('romero', 19, 'Lucia Romero', 'analyst', {
    sub: 'Senior Analyst',
    tier: 'senior_analyst',
    team: 4,
    coverage: ['Materials'],
    mentor: 6,
    graduating: true,
  }),
  P('fischer', 20, 'Owen Fischer', 'analyst', {
    sub: 'Quant Analyst',
    tier: 'quant_analyst',
    team: 3,
    mentor: 3,
  }),
  P('okonkwo', 21, 'Leah Okonkwo', 'analyst', {
    sub: 'Junior Analyst',
    tier: 'junior_analyst',
    team: 3,
    mentor: 7,
    cohort: 'new',
    lateJoin: true,
    status: 'onboarding',
  }),
  P('ruiz', 22, 'Mateo Ruiz', 'analyst', {
    sub: 'Junior Analyst',
    tier: 'junior_analyst',
    team: 1,
    cohort: 'new',
    lateJoin: true,
    status: 'onboarding',
  }),
  P('qureshi', 23, 'Zara Qureshi', 'analyst', {
    sub: 'Junior Analyst',
    tier: 'junior_analyst',
    team: 1,
    mentor: 4,
  }),
  P('petrov', 24, 'Nikolai Petrov', 'analyst', {
    sub: 'Junior Analyst',
    tier: 'junior_analyst',
    team: 2,
    mentor: 5,
  }),
  P('nwosu', 25, 'Adaeze Nwosu', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 4,
    coverage: ['Energy'],
    mentor: 6,
  }),
  P('gordon', 26, 'Isla Gordon', 'analyst', {
    sub: 'Analyst',
    tier: 'analyst',
    team: 3,
    coverage: ['Consumer Discretionary'],
    mentor: 3,
  }),
];

/** Former members whose work is still on file (Research Library authors). */
export const DEMO_FORMER = Object.freeze([
  P('haddad', 10, 'Noor Haddad', 'analyst', { sub: 'Analyst', tier: 'analyst' }),
  P('brandt', 11, 'Lukas Brandt', 'analyst', { sub: 'Senior Analyst', tier: 'senior_analyst' }),
]);

/** Graduates of the class two years back (Cohorts alumni tab). */
export const DEMO_ALUMNI = Object.freeze([
  P('kapoor', 101, 'Ria Kapoor', 'portfolio_manager', { title: 'Portfolio Manager', tier: 'portfolio_manager' }),
  P('vale', 102, 'Jordan Vale', 'analyst', { title: 'Senior Analyst', tier: 'senior_analyst' }),
  P('apark', 103, 'Avery Park', 'analyst', { title: 'Analyst', tier: 'analyst' }),
  P('rahman', 104, 'Noor Rahman', 'analyst', { title: 'Analyst', tier: 'analyst' }),
]);

/** The current council, viewer excluded: 24 people. With the signed-in
 *  viewer the demonstration council has 25 active members. */
export const DEMO_MEMBERS = Object.freeze([...CORE, ...BENCH]);

/** The original nine, as the long-standing samples number them. */
export const DEMO_CORE = Object.freeze(CORE);

/** Keyed by surname key, for samples that refer to people by key. */
export const DEMO_PEOPLE = Object.freeze(
  Object.fromEntries([...DEMO_MEMBERS, ...DEMO_FORMER, ...DEMO_ALUMNI].map((p) => [p.key, p])),
);

const BY_N = new Map([...DEMO_MEMBERS, ...DEMO_FORMER, ...DEMO_ALUMNI].map((p) => [p.n, p]));

/** The person with member number `n`, or null. */
export function personByN(n) {
  return BY_N.get(Number(n)) || null;
}

/** Every name the demonstration council uses for a person who belongs to it. */
export function demoPersonNames() {
  return new Set([...BY_N.values()].map((p) => p.name));
}

/** The portfolio manager heading team `team` (one per sleeve). */
export function pmOfTeam(team) {
  return CORE.find((p) => p.role === 'portfolio_manager' && p.team === team) || null;
}
