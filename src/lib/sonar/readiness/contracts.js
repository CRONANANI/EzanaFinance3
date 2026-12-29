/**
 * What each dataset can support (Phase VI-B, Dec 28 2026): one contract a dataset, for two questions.
 *
 *   readiness       is it complete and current enough for this question today? (readiness/state.js)
 *   point in time   could a study use only what was public on a past day? (`pointInTime`)
 *
 * A job that ran is not a dataset that is complete. `jobs` say when new data was last fetched; the state also
 * needs the newest observation, any backfill still open and the dataset's own count of what is missing.
 *
 *   table, date     where the newest and oldest observation are read
 *   stamp           when a row was stored, if the table says so
 *   lag             days after which the newest observation is late, publication delay included
 *   delay           what a reader has to know about when the source publishes
 *   backfills       ingest_progress jobs that have to say "done"
 *   sources         Sonar sources that read it
 *
 * Whether a point-in-time study is possible says nothing about whether it would find anything. Pure.
 */
export const READINESS_VERSION = 'readiness-v1';

const D = (id, label, x) => ({
  id,
  label,
  table: null,
  date: null,
  stamp: null,
  lag: null,
  delay: null,
  jobs: [],
  backfills: [],
  sources: [],
  gate: null,
  historyFrom: null,
  ...x,
});
/* `ready`: yes, partly or no, and why. */
const T = (ready, x) => ({
  ready,
  entity: null,
  observation: null,
  known: null,
  reporting: null,
  revision: null,
  source: null,
  corporateActions: 'none stored',
  licence: 'Public record',
  lacks: [],
  ...x,
});

export const DATASETS = [
  D('congress', 'Congressional trades', {
    table: 'congress_trades',
    date: 'disclosure_date',
    stamp: 'created_at',
    lag: 21,
    delay: 'A member has up to 45 days to disclose a trade.',
    jobs: [
      'ingest-congress-trades',
      'ingest-congress',
      'ingest-house-disclosures',
      'ingest-senate-ptrs',
    ],
    sources: ['congress_company', 'congress_sector', 'congress_activity', 'politician_dossier'],
    gate: 'congress',
    pointInTime: T('yes', {
      entity: 'member and ticker',
      observation: 'transaction_date',
      known: 'disclosure_date',
      reporting: 'up to 45 days, and later when a member files late',
      revision: 'an amended filing is a new record; the one before it is not marked as replaced',
      source: 'source_url of the filing',
      corporateActions:
        'amounts are ranges in dollars, so splits do not matter; a ticker that changed is not mapped to the old one',
      lacks: ['which record an amendment replaces', 'members who left before collection began'],
    }),
  }),
  D('contracts', 'Government contracts', {
    table: 'gov_contract_coverage',
    date: 'fiscal_year',
    stamp: 'synced_at',
    lag: null,
    delay: 'Awards appear days later, and Department of Defense awards 90 days later.',
    jobs: ['ingest-usaspending', 'sync-company-contract-history', 'ingest-contract-transactions'],
    sources: ['contracts_history', 'contracts_profile', 'contractor_exposure'],
    gate: 'gov-contracts',
    pointInTime: T('partly', {
      entity: 'recipient, matched to a parent and a ticker with a confidence',
      observation: 'action date of each transaction',
      known: 'not stored for the older awards: only the date Ezana first saw them',
      reporting: 'about 3 days, and 90 days for defense awards',
      revision: 'a modification is its own transaction; a corrected record replaces the old one',
      source: 'award identifier',
      corporateActions: 'dated parent and subsidiary links for a few companies only',
      lacks: ['the day each award became public', 'dated ownership for most recipients'],
    }),
  }),
  D('13f', 'Institutional holdings (13F)', {
    table: 'sec_13f_holdings',
    date: 'period',
    lag: 145,
    delay:
      'Managers report 45 days after a quarter ends. Shorts, cash and most non-US shares are not in it.',
    jobs: ['ingest-sec-holdings', 'sec-13f-backfill'],
    quarters: true,
    sources: ['institutional_13f', 'holder_positioning'],
    gate: '13f',
    pointInTime: T('partly', {
      entity: 'filer number and CUSIP, mapped to a ticker',
      observation: 'quarter end',
      known: 'filing date of each accession',
      reporting: 'up to 45 days after the quarter',
      revision:
        'amendments are kept, and the filing in force is chosen in sec_13f_effective_filings',
      source: 'accession number',
      corporateActions: 'share counts as filed, not adjusted for splits',
      lacks: ['complete quarters before 2026', 'split factors by date', 'CUSIP history'],
    }),
  }),
  D('lobbying', 'Lobbying filings', {
    table: 'lobbying_filings',
    date: 'dt_posted',
    stamp: 'synced_at',
    lag: 40,
    delay: 'Reports are quarterly, and due 20 days after the quarter ends.',
    jobs: ['ingest-lobbying'],
    sources: ['lobbying_company', 'lobbying_leaders', 'lobbying_profile', 'lobbying_associations'],
    gate: 'lobbying',
    pointInTime: T('partly', {
      entity: 'client name, matched to a ticker by name',
      observation: 'quarter reported',
      known: 'dt_posted',
      reporting: '20 days after the quarter',
      revision: 'an amendment is a separate filing',
      source: 'filing number and document link',
      lacks: ['a dated link from client to listed parent'],
    }),
  }),
  D('filings', 'Company events (Form 8-K)', {
    table: 'sec_filings',
    date: 'filed_at',
    stamp: 'synced_at',
    lag: 7,
    delay: 'A company has four business days to file.',
    jobs: ['ingest-sec-filings'],
    sources: ['corporate_events', 'leadership_records', 'sec_filings'],
    gate: 'sec-filings',
    pointInTime: T('yes', {
      entity: 'filer number',
      observation: 'event date on the filing',
      known: 'filing date',
      reporting: 'four business days',
      revision: 'an amendment is its own filing',
      source: 'accession number and document link',
      lacks: ['the hour of acceptance, so a filing made after the close counts for that day'],
    }),
  }),
  D('company_events', 'Form 8-K events of the S&P 500', {
    table: 'company_filing_events',
    date: 'filed_at',
    stamp: 'created_at',
    optional: true,
    lag: 7,
    delay: 'A company has four business days to file.',
    jobs: ['ingest-8k-events'],
    sources: [],
    gate: 'sec-filings',
    pointInTime: T('yes', {
      entity: 'filer number',
      observation: 'event date on the filing',
      known: 'filing date and hour of acceptance',
      reporting: 'four business days',
      revision: 'an amendment is its own filing',
      source: 'accession number, link and sentence',
      lacks: ['companies that joined or left the index since the newest fund filing'],
    }),
  }),
  D('fundamentals', 'Reported financial statements', {
    table: 'sec_fundamentals',
    date: 'period_end',
    stamp: 'synced_at',
    lag: 140,
    delay: 'Companies report four to thirteen weeks after a period ends.',
    jobs: ['ingest-fundamentals'],
    sources: ['company_financials', 'capex_monetization', 'balance_sheet', 'peer_financials'],
    pointInTime: T('no', {
      entity: 'filer number and ticker, with predecessors where verified',
      observation: 'period_end',
      known: 'not stored: the accession number is, and its filing date is not beside it',
      reporting: 'four to thirteen weeks',
      revision:
        'a restated value replaces the first one, so the figure known on a past day can be lost',
      source: 'accession number and tag',
      corporateActions: 'earnings a share as last filed, with later splits applied by the company',
      lacks: [
        'the date each value became public',
        'values as first reported (kept apart in “Results as first reported”)',
      ],
    }),
  }),
  D('cash_uses', 'Acquisitions, dividends, buybacks and capitalized software', {
    backfills: [
      'sec-backfill:ALL:acquisitions,capitalized_software',
      'sec-backfill:ALL:buybacks,dividends_paid,financing_cash_flow',
    ],
    delay: 'Added in December 2026. Earlier years are being loaded.',
    pointInTime: T('no', {
      observation: 'period_end',
      known: 'as for the financial statements',
      lacks: ['the date each value became public'],
    }),
  }),
  D('agency_rules', 'Export control rules', {
    table: 'export_control_rules',
    date: 'publication_date',
    stamp: 'synced_at',
    /* Rules are irregular, so a quiet month is not a late one. */
    lag: null,
    jobs: ['ingest-export-controls'],
    runLag: 10,
    sources: ['export_controls'],
    pointInTime: T('yes', {
      entity: 'document number, not a company',
      observation: 'publication_date',
      known: 'publication_date',
      reporting: 'none: a rule is public the day it is published',
      revision: 'a correction is its own document',
      source: 'document number and link',
      lacks: ['which companies a rule reaches'],
    }),
  }),
  D('search_interest', 'Search interest (Wikipedia page views)', {
    table: 'whispers_wiki_pageviews',
    date: 'observation_date',
    stamp: 'fetched_at',
    lag: 5,
    delay: 'Views of a day are published one to two days later.',
    jobs: ['whispers-wikipedia'],
    sources: ['public_attention'],
    pointInTime: T('partly', {
      entity: 'article, mapped to a company or a brand by a reviewed list',
      observation: 'observation_date',
      known: 'one to two days after, not stored for days loaded in bulk',
      reporting: 'one to two days',
      revision: 'views are not revised, but an article can be renamed',
      source: 'Wikimedia page view service',
      lacks: [
        'the company list as it stood on past days: it was chosen from companies known today',
      ],
    }),
  }),
  D('macro', 'Economic series', {
    table: 'macro_series_values',
    date: 'period',
    lag: null,
    delay: 'Monthly series arrive two to six weeks after the month.',
    jobs: ['macro-sync', 'eyes-fred'],
    runLag: 7,
    sources: ['macro_series', 'commodity_series', 'macro_country'],
    pointInTime: T('no', {
      entity: 'series and country',
      observation: 'period',
      known: 'not stored',
      reporting: 'two to six weeks for monthly series, one day for yields and currencies',
      revision: 'the newest value replaces the first one. Yields and currencies are not revised',
      source: 'series identifier of the publisher',
      lacks: ['release dates', 'first published values'],
    }),
  }),
  D('prices', 'Daily share prices', {
    lag: 6,
    delay: null,
    sources: ['price_performance', 'market_snapshot'],
    pointInTime: T('partly', {
      entity: 'ticker as it is today',
      observation: 'trading day',
      known: 'the close of that day',
      revision: 'the whole history is adjusted again after each split',
      source: 'market data provider',
      corporateActions: 'adjusted for splits, and not for dividends',
      licence: 'Provider licence: shown in answers, not for resale',
      lacks: ['companies that were delisted', 'tickers that changed hands'],
    }),
  }),
  D('guidance', 'Management guidance', {
    table: 'company_guidance',
    date: 'published_at',
    stamp: 'created_at',
    /* Read from the filing itself until the table is filled, so an absent table is not an outage. */
    optional: true,
    lag: 120,
    delay: 'From results releases, a few times a year for each company.',
    jobs: ['ingest-company-outlook'],
    sources: ['company_guidance'],
    gate: 'sec-filings',
    pointInTime: T('yes', {
      entity: 'filer number and ticker',
      observation: 'fiscal period the figure is for',
      known: 'published_at, the filing date',
      reporting: 'none: public when it is filed',
      revision: 'each statement is kept, with the one that replaced it',
      source: 'accession number, link and sentence',
      lacks: ['history before collection began', 'guidance given only on a call'],
    }),
  }),
  D('report_facts', 'Segments and debt schedules', {
    table: 'company_report_facts',
    date: 'filed_at',
    stamp: 'read_at',
    optional: true,
    lag: 120,
    delay: 'With each annual and quarterly report.',
    jobs: ['ingest-company-outlook'],
    sources: ['filing_facts'],
    gate: 'sec-filings',
    pointInTime: T('partly', {
      entity: 'filer number and segment name as filed',
      observation: 'period of the report',
      known: 'filed_at',
      revision: 'a reorganisation changes the names, and only the newest reports are kept',
      source: 'accession number and tag',
      lacks: ['reports before collection began', 'a mapping between old and new segments'],
    }),
  }),
  /* Phase VII. */
  D('fact_versions', 'Results as first reported', {
    table: 'company_fact_versions',
    date: 'filed_at',
    stamp: 'stored_at',
    optional: true,
    lag: 130,
    delay: 'Loaded one company at a time, for the companies whose filings are read.',
    jobs: ['ingest-fact-versions'],
    backfills: ['fact-versions'],
    pointInTime: T('yes', {
      entity: 'filer number and ticker',
      observation: 'period_end',
      known: 'filed_at',
      reporting: 'four to thirteen weeks after the period',
      revision:
        'each later value is its own version: amended, split, or revised where the reason is not known',
      source: 'accession number and tag',
      corporateActions: 'share figures as filed, so a later split shows as a restatement',
      lacks: ['companies outside the list that is read', 'companies that stopped filing'],
    }),
  }),
  D('insider', 'Trades by company insiders', {
    table: 'sec_insider_transactions',
    date: 'filed_at',
    stamp: 'synced_at',
    lag: 10,
    delay: 'Insiders have two business days to file.',
    jobs: ['ingest-insider'],
    sources: ['insider_transactions'],
    pointInTime: T('yes', {
      entity: 'issuer and reporter numbers',
      observation: 'transaction_date',
      known: 'filed_at',
      reporting: 'two business days',
      revision: 'an amended form is its own filing',
      source: 'accession number',
      lacks: ['the hour of acceptance'],
    }),
  }),
  D('federal_rules', 'Federal rules and proposed rules', {
    /* Read from the publisher when asked, so there is no table to be late. */
    delay: 'Read from the Federal Register for recent months, for the agencies tracked.',
    sources: ['federal_rules'],
    pointInTime: T('partly', {
      entity: 'document number, not a company',
      observation: 'publication date, and an effective date for final rules',
      known: 'publication date',
      revision: 'a correction is its own document',
      source: 'document number and link',
      lacks: ['older documents, which are not stored here', 'which companies a rule reaches'],
    }),
  }),
  D('sanctions', 'Sanctions lists', {
    table: 'sanctions_entries',
    date: 'synced_at',
    lag: 4,
    delay: null,
    jobs: ['ofac-sdn', 'sanctions-intl'],
    sources: ['sanctions'],
    gate: 'sanctions',
    pointInTime: T('partly', {
      entity: 'listed name, with aliases',
      observation: 'listing date, where the list gives one',
      known: 'listing date',
      revision: 'a removed name leaves the list',
      source: 'list and entry number',
      lacks: ['names removed before collection began', 'a listing date for every entry'],
    }),
  }),
  D('markets', 'Prediction markets', {
    table: 'prediction_market_index',
    date: 'indexed_at',
    lag: 3,
    delay: 'Prices are read a few times a day.',
    jobs: ['index-kalshi', 'index-manifold', 'index-prediction-markets'],
    sources: ['prediction_markets'],
    gate: 'prediction-markets',
    pointInTime: T('no', {
      entity: 'market title and identifier',
      observation: 'the time it was read',
      known: 'the time it was read',
      revision: 'the newest price replaces the one before',
      source: 'market link',
      licence: 'Shown with its source',
      lacks: ['past prices', 'how much was traded at each price'],
    }),
  }),
  D('entities', 'Names, registrants and owners over time', {
    delay:
      'Former names come from the SEC register. Ownership of subsidiaries is dated for a few companies only.',
    pointInTime: T('partly', {
      entity: 'filer number',
      observation: 'the dates a name or a registrant was in use',
      known: 'the dates of the register',
      revision: 'links are added, not replaced',
      source: 'SEC register, or the filing behind a succession',
      lacks: ['when each subsidiary was bought or sold', 'old CUSIP numbers'],
    }),
  }),
];
export const DATASET = Object.fromEntries(DATASETS.map((d) => [d.id, d]));
export const datasetsOf = (sources) =>
  DATASETS.filter((d) => d.sources.some((s) => (sources || []).includes(s))).map((d) => d.id);

/** Relationships that compare one period with another, and the dataset that has to be whole for both. */
export const HISTORY_NEEDS = {
  ownership_vs_price: ['13f'],
  ownership_matched: ['13f'],
  capex_vs_later_revenue: ['fundamentals'],
};
