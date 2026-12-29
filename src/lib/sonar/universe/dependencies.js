/**
 * What several companies depend on at once (Phase VII-B, Dec 29 2026).
 *
 * Each dependency needs a record for every company in it: money an agency committed to it, or a sentence in its own
 * filing. An industry label is never one. Six words say how a company is tied to it, and they are not mixed:
 * a reported share is not a sensitivity, and neither is a loss. The same company can be in several, so they are
 * counted once together and never added up. Pure.
 */
import { ok, pct } from '../scenario/figures.js';
import { SCREEN_FROM } from '../finance/procurement.js';
import { materiality } from './materiality.js';

export const DEPENDENCY_VERSION = 'dependency-v1';
export const TIES = {
  reported: 'Reported by the company',
  recorded: 'Size of public awards, not of sales',
  measured: 'Measured from past prices',
  relationship: 'Named business relationship',
  association: 'Same industry only',
  hypothetical: 'What if',
  insufficient: 'Too little evidence',
};
/** A company is listed under an agency from this procurement scale: a screening rule, not proof of dependence. */
export const AGENCY_LEAST = SCREEN_FROM;

const GOVERNMENT =
  /\b(?:u\.?s\.?|united states|federal)\b.{0,20}\bgovernment\b|\bfederal agencies\b/i;
/* Words for a kind of customer. They name nobody, so two companies using one share nothing that is known. */
const NOBODY =
  /^(?:the |an? |one |our )*(?:largest |major |single )?(?:distributors?|customers?|resellers?|oems?|one customer|.*\bcompany|.*\bcustomer\b.*|united states|china|taiwan|europe|asia\w*)$/i;
/* Only what a filing says about data centers. Belonging to an industry is not a commitment. */
const DATA_CENTER = /\bdata[- ]cent(?:er|re)s?\b/i;
const NONE = /\b(?:did|do|does|have|had) not have any\b|\bno material\b/i;
export const partyKey = (p) =>
  String(p || '')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[.,]/g, '')
    .replace(/\b(?:inc|corp(?:oration)?|co|ltd|llc|plc|company)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/* Countries as filings tag them. The home market is not an exposure that sets companies apart. */
const COUNTRY = {
  CN: 'China',
  TW: 'Taiwan',
  KR: 'South Korea',
  JP: 'Japan',
  DE: 'Germany',
  GB: 'the United Kingdom',
  CA: 'Canada',
  MX: 'Mexico',
  IN: 'India',
  SG: 'Singapore',
};
/** From this share of revenue a market or a customer is large enough to be shared by name. */
export const MARKET_LEAST = 0.1;
const ANONYMOUS =
  /^(?:(?:customer|distributor|direct customer|indirect customer)s?\b|(?:one|two|three|four|five|ten|largest|major|single|top|other|no)\b|.*\bcustomers?$)/i;

/**
 * The customers and markets one report tags with a share of revenue, as statements beside the quoted ones. A
 * customer the filing calls "Customer A" stays unnamed: nothing here guesses who it is.
 * @param {{ facts: object[], filedAt, url }} report  filings/ixbrl-facts.js
 */
export function taggedStatements(report) {
  const facts = report?.facts || [];
  const year = facts.filter((f) => f.span === 'year');
  const end = year
    .map((f) => f.end)
    .sort()
    .at(-1);
  const now = year.filter((f) => f.end === end);
  const total = now.find((f) => f.kind === 'total' && f.metric === 'revenue')?.value;
  const said = (kind, party, share) => ({
    kind,
    party,
    share,
    quote: `${party}: ${pct(share)} of revenue in the year ended ${end}`,
    filedAt: report.filedAt || null,
    url: report.url || null,
    panel: 'filingFacts',
  });
  const out = [];
  for (const f of now) {
    if (
      f.kind === 'customer' &&
      f.metric === 'share_of_revenue' &&
      f.label &&
      !ANONYMOUS.test(f.label)
    )
      out.push(said('customer_concentration', f.label, f.value));
    const country =
      f.kind === 'geography' &&
      f.metric === 'revenue' &&
      COUNTRY[/^country:([A-Z]{2})$/.exec(f.member || '')?.[1]];
    if (country && total > 0 && f.value / total >= MARKET_LEAST && f.value <= total)
      out.push(said('market', country, f.value / total));
  }
  return out;
}

function families(records) {
  const out = new Map();
  const put = (id, x, row) => {
    const f = out.get(id) || { id, ...x, companies: new Map() };
    /* One company once, with its strongest record. */
    const had = f.companies.get(row.ticker);
    if (!had || (row.share ?? row.scale ?? 0) > (had.share ?? had.scale ?? 0))
      f.companies.set(row.ticker, row);
    if (row.panel && !f.panels.includes(row.panel)) f.panels = [...f.panels, row.panel];
    out.set(id, f);
  };
  for (const r of records) {
    for (const a of r.contracts?.agencies || []) {
      const m = materiality('procurement', {
        amount: a.amount,
        against: r.now?.revenue,
        period: `federal fiscal ${r.contracts.year}`,
      });
      if (!ok(m.value) || m.value < AGENCY_LEAST) continue;
      put(
        `agency:${a.agency}`,
        {
          family: 'agency',
          label: a.agency,
          tie: 'recorded',
          mechanism:
            'Each has large commitments from the same agency, so a change in its budget could reach all of them.',
          panels: ['universe', 'universeContracts'],
        },
        {
          ticker: r.ticker,
          share: null,
          scale: m.value,
          text: `commitments equal to ${pct(m.value)} of a year’s revenue`,
        },
      );
    }
    for (const d of r.disclosures || []) {
      const row = {
        ticker: r.ticker,
        share: ok(d.share) ? d.share : null,
        text: d.quote,
        filedAt: d.filedAt,
        url: d.url,
        panel: d.panel || null,
      };
      if (d.kind === 'market')
        put(
          `market:${d.party}`,
          {
            family: 'market',
            label: `Sales in ${d.party}`,
            tie: 'reported',
            mechanism: 'Demand, trade rules or the currency there reach each of them.',
            panels: ['filingFacts'],
          },
          row,
        );
      else if (d.kind === 'customer_concentration' && GOVERNMENT.test(d.party || ''))
        put(
          'customer:us_government',
          {
            family: 'customer',
            label: 'U.S. government as a customer',
            tie: 'reported',
            mechanism:
              'Each names the same customer, so a change in its spending reaches all of them.',
            panels: ['disclosures'],
          },
          row,
        );
      else if (d.kind === 'customer_concentration' && d.party && !NOBODY.test(d.party.trim()))
        put(
          `customer:${partyKey(d.party)}`,
          {
            family: 'customer',
            label: `${d.party} as a customer`,
            tie: 'relationship',
            mechanism: 'Each names the same customer, so its orders reach all of them.',
            panels: ['disclosures'],
          },
          row,
        );
      else if (
        d.kind === 'infrastructure_commitments' &&
        DATA_CENTER.test(d.quote) &&
        !NONE.test(d.quote)
      )
        put(
          'spending:data_centers',
          {
            family: 'spending',
            label: 'Commitments to lease or build data centers',
            tie: 'reported',
            mechanism:
              'Each has promised payments for data centers in its own filing, so weaker demand for computing would leave them with the cost.',
            panels: ['disclosures'],
          },
          { ...row, share: null },
        );
      else if (d.kind === 'export_risk' && /\bchin(?:a|ese)\b/i.test(`${d.party || ''} ${d.quote}`))
        put(
          'rule:export_china',
          {
            family: 'regulation',
            label: 'US export rules on sales to China',
            tie: 'reported',
            mechanism: 'Each says in its own filing that the same rules limit what it can sell.',
            panels: ['disclosures'],
          },
          row,
        );
    }
  }
  return [...out.values()];
}

/**
 * @param {object[]} records  measures.js companyRecords()
 * @param {{ least?: number }} [q]
 * @returns {{ rows: object[], once: string[], overlap: string[], checked: object }}
 *   once: every company in at least one. overlap: those in more than one
 */
export function sharedDependencies(records, { least = 2 } = {}) {
  const rows = families(records)
    .map((f) => ({ ...f, companies: [...f.companies.values()] }))
    .filter((f) => f.companies.length >= least)
    .sort((a, b) => b.companies.length - a.companies.length || a.label.localeCompare(b.label));
  const times = new Map();
  for (const f of rows)
    for (const c of f.companies) times.set(c.ticker, (times.get(c.ticker) || 0) + 1);
  return {
    rows,
    once: [...times.keys()],
    overlap: [...times].filter(([, n]) => n > 1).map(([t]) => t),
    checked: {
      companies: records.length,
      contracts: records.filter((r) => r.contracts).length,
      filings: records.filter((r) => r.disclosures?.length).length,
    },
  };
}
