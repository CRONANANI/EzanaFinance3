/**
 * Canonical federal agency resolution (Sonar 6.5.1, Nov 28 2026).
 *
 * What the data holds (inspected, not assumed):
 *   usaspending_contract_awards / contract_awards_resolved carry `awarding_agency`,
 *   `awarding_sub_agency` and `funding_agency` as USAspending TOPTIER agency names, written
 *   from the spending_by_award fields "Awarding Agency", "Awarding Sub Agency" and
 *   "Funding Agency" (src/app/api/cron/ingest-usaspending/route.js). No agency code column
 *   is stored. The toptier name is USAspending's canonical label for a toptier agency
 *   (one string per CGAC code), so it is matched EXACTLY against this table, never by
 *   fuzzy text. The CGAC code is kept so a future `awarding_toptier_code` column
 *   (docs/sql/SONAR_6_5_1_contract_agency_codes.md, not applied) can switch the filter to
 *   codes without changing callers.
 *
 * Awarding agency (the agency that signed the award) and funding agency (the agency whose
 * money obligates it) are different questions. The default basis is AWARDING, and every
 * result names the basis it used.
 *
 * Pure. Unit-tested in scripts/check-sonar-6-5-1.mjs.
 */

export const AGENCY_BASES = Object.freeze(['awarding', 'funding']);

/** Toptier agencies: id, CGAC code, USAspending toptier name, question patterns. */
export const AGENCIES = Object.freeze([
  {
    id: 'DOD',
    cgac: '097',
    name: 'Department of Defense',
    short: 'the Department of Defense',
    re: /\b(?:DoD|DOD|department of defen[cs]e|defen[cs]e department|pentagon)\b/i,
  },
  {
    id: 'DOE',
    cgac: '089',
    name: 'Department of Energy',
    short: 'the Department of Energy',
    re: /\bDOE\b|\b(?:department of energy|energy department)\b/i,
  },
  {
    id: 'DHS',
    cgac: '070',
    name: 'Department of Homeland Security',
    short: 'the Department of Homeland Security',
    re: /\b(?:DHS|department of homeland security|homeland security department)\b/i,
  },
  {
    id: 'NASA',
    cgac: '080',
    name: 'National Aeronautics and Space Administration',
    short: 'NASA',
    re: /\bNASA\b/i,
  },
  {
    id: 'HHS',
    cgac: '075',
    name: 'Department of Health and Human Services',
    short: 'the Department of Health and Human Services',
    re: /\b(?:HHS|department of health and human services)\b/i,
  },
  {
    id: 'VA',
    cgac: '036',
    name: 'Department of Veterans Affairs',
    short: 'the Department of Veterans Affairs',
    re: /\b(?:department of veterans affairs|veterans affairs)\b/i,
  },
  {
    id: 'GSA',
    cgac: '047',
    name: 'General Services Administration',
    short: 'the General Services Administration',
    re: /\bGSA\b|\bgeneral services administration\b/i,
  },
  {
    id: 'DOJ',
    cgac: '015',
    name: 'Department of Justice',
    short: 'the Department of Justice',
    re: /\bDOJ\b|\b(?:department of justice|justice department)\b/i,
  },
  {
    id: 'DOS',
    cgac: '019',
    name: 'Department of State',
    short: 'the Department of State',
    re: /\b(?:department of state|state department)\b/i,
  },
  {
    id: 'TREAS',
    cgac: '020',
    name: 'Department of the Treasury',
    short: 'the Treasury',
    re: /\b(?:department of the treasury|treasury department)\b/i,
  },
  {
    id: 'DOT',
    cgac: '069',
    name: 'Department of Transportation',
    short: 'the Department of Transportation',
    re: /\b(?:department of transportation|transportation department)\b/i,
  },
]);

const byId = new Map(AGENCIES.map((a) => [a.id, a]));
const byName = new Map(AGENCIES.map((a) => [a.name.toLowerCase(), a]));

export const agencyById = (id) => byId.get(String(id || '').toUpperCase()) || null;

/** The agency a stored toptier name denotes (exact, case-insensitive), or null. */
export function agencyFromSourceName(name) {
  return (
    byName.get(
      String(name || '')
        .trim()
        .toLowerCase(),
    ) || null
  );
}

/** Agencies a question names, with the basis it implies. */
export function agenciesInQuestion(question) {
  const q = String(question || '');
  const found = AGENCIES.filter((a) => a.re.test(q));
  const basis = /\bfund(?:ed|ing)\s+(?:by|from|agency)\b|\bfunding agenc/i.test(q)
    ? 'funding'
    : 'awarding';
  const explicitBasis = basis === 'funding' || /\bawarded by|awarding agenc/i.test(q);
  return { agencies: found, basis, explicitBasis };
}

/**
 * Known source spellings that map to a canonical agency (Sonar 6.5.2). Empty until a
 * variant is OBSERVED in the stored data (docs/sql/sonar-6-5-2/SQL_01 query 1 lists every
 * distinct name with its count) and reviewed; a guessed alias would silently widen a filter.
 * Shape: { 'exact source string, lower case': 'AGENCY_ID' }.
 */
export const SOURCE_ALIASES = Object.freeze({});

/**
 * USAspending toptier agency names OBSERVED in production outside the 11 supported agencies
 * (docs/SONAR_6_5_2_PRODUCTION_AUDIT.md, read-only query of usaspending_contract_awards on
 * Nov 28 2026). Each is a real, distinct agency: a row naming one of them is a definite
 * "not this agency" for a supported-agency filter, not an unresolved value. Exact strings.
 */
export const OBSERVED_OTHER_TOPTIER = Object.freeze(
  new Set(
    [
      'Department of Agriculture',
      'Department of the Interior',
      'Department of Commerce',
      'Environmental Protection Agency',
      'Department of Labor',
      'Social Security Administration',
      'Department of Education',
      'National Archives and Records Administration',
      'Department of Housing and Urban Development',
      'Court Services and Offender Supervision Agency',
      'National Science Foundation',
      'Smithsonian Institution',
      'Government Accountability Office',
      'Executive Office of the President',
      'District of Columbia Courts',
      'National Gallery of Art',
      'Securities and Exchange Commission',
      'Railroad Retirement Board',
      'Nuclear Regulatory Commission',
      'Consumer Product Safety Commission',
      'U.S. Agency for Global Media',
      'Federal Communications Commission',
      'Export-Import Bank of the United States',
      'Consumer Financial Protection Bureau',
      'National Labor Relations Board',
      'Commodity Futures Trading Commission',
      'Merit Systems Protection Board',
      'U.S. International Development Finance Corporation',
      'National Transportation Safety Board',
      'Federal Trade Commission',
      'Office of Personnel Management',
      'Corporation for National and Community Service',
      'Institute of Museum and Library Services',
      'Defense Nuclear Facilities Safety Board',
      'Federal Maritime Commission',
      'Selective Service System',
      'Millennium Challenge Corporation',
      'Peace Corps',
      'Pension Benefit Guaranty Corporation',
      'Agency for International Development',
      'Council of the Inspectors General on Integrity and Efficiency',
      'Equal Employment Opportunity Commission',
      'Federal Mediation and Conciliation Service',
      'United States Chemical Safety Board',
      'International Trade Commission',
      'National Endowment for the Arts',
      'Small Business Administration',
      'United States Trade and Development Agency',
      'National Endowment for the Humanities',
      'Federal Labor Relations Authority',
      'Occupational Safety and Health Review Commission',
      'Federal Election Commission',
      'American Battle Monuments Commission',
      'Committee for Purchase from People Who Are Blind or Severely Disabled',
      'The Judicial Branch',
      'Armed Forces Retirement Home',
      'Election Assistance Commission',
      'Privacy and Civil Liberties Oversight Board',
      'Corps of Engineers - Civil Works',
      'Advisory Council on Historic Preservation',
      'U.S. Tax Court',
      'Federal Mine Safety and Health Review Commission',
      'Surface Transportation Board',
      'Barry Goldwater Scholarship and Excellence In Education Foundation',
      'Office of Government Ethics',
      'Commission of Fine Arts',
      'Access Board',
      'Denali Commission',
      'Gulf Coast Ecosystem Restoration Council',
    ].map((n) => n.toLowerCase()),
  ),
);

/**
 * Resolution of one stored agency value (Sonar 6.5.2).
 * -> { status: 'matched' | 'alias' | 'other_toptier' | 'unmatched' | 'missing', agency, value }
 * Matching is exact after trimming and case-folding; nothing fuzzy.
 */
export function resolveAgency(value) {
  const v = String(value ?? '').trim();
  if (!v) return { status: 'missing', agency: null, value: null };
  const exact = byName.get(v.toLowerCase());
  if (exact) return { status: 'matched', agency: exact, value: v };
  const alias = SOURCE_ALIASES[v.toLowerCase()];
  if (alias && byId.get(alias)) return { status: 'alias', agency: byId.get(alias), value: v };
  if (OBSERVED_OTHER_TOPTIER.has(v.toLowerCase()))
    return { status: 'other_toptier', agency: null, value: v };
  return { status: 'unmatched', agency: null, value: v };
}

/**
 * Three-valued agency test for one row: 'match', 'no_match', or 'unresolved' when the row's
 * agency value is missing or matches no canonical agency (so the row can neither pass nor
 * fail the filter). A stored toptier code, when present, decides.
 */
export function agencyMatchState(row, agency, basis = 'awarding') {
  if (!agency) return 'match';
  const a = typeof agency === 'string' ? agencyById(agency) : agency;
  if (!a) return 'no_match';
  const code = row?.[`${basis}_toptier_code`];
  if (code) return String(code) === a.cgac ? 'match' : 'no_match';
  const r = resolveAgency(row?.[`${basis}_agency`]);
  if (r.status === 'missing' || r.status === 'unmatched') return 'unresolved';
  if (r.status === 'other_toptier') return 'no_match';
  return r.agency.id === a.id ? 'match' : 'no_match';
}

/** Whether one award row matches an agency filter on a basis. */
export function awardMatchesAgency(row, agency, basis = 'awarding') {
  if (!agency) return true;
  const a = typeof agency === 'string' ? agencyById(agency) : agency;
  if (!a) return false;
  return agencyMatchState(row, a, basis) === 'match';
}

/** A label for results: which agency, on which basis. */
export function agencyLabel(agency, basis = 'awarding') {
  const a = typeof agency === 'string' ? agencyById(agency) : agency;
  if (!a) return null;
  return `${basis === 'funding' ? 'funded' : 'awarded'} by ${a.short} (USAspending ${basis} agency "${a.name}", CGAC ${a.cgac})`;
}
