/**
 * Consumer Spending Trends: constants shared by the server parser, the store and the
 * page (browser-safe: no Node imports). Census MARTS category codes are official NAICS
 * codes as published in the MARTS file.
 */
export const SOURCE_ID = 'census-marts';
export const DOCS = {
  program: 'https://www.census.gov/retail/index.html',
  datasets: 'https://www.census.gov/econ_datasets/',
  marts: 'https://www.census.gov/retail/marts/about_the_surveys.html',
  apiDocs: 'https://api.census.gov/data/timeseries/eits/marts.html',
};
export const UNIT = 'USD millions (nominal)';
export const SOURCE_UNIT = 'MLN$';

/**
 * The categories shown on the page, by official MARTS category code. Labels follow the
 * file's descriptions (abbreviations spelled out). `sector` is a reference to the part of
 * the stock market the category is usually read against: a statistical category is not a
 * market sector and says nothing about any one company's revenue.
 */
export const CATEGORIES = [
  { code: '44X72', label: 'Total retail and food services', sector: 'Broad consumer demand' },
  {
    code: '441',
    label: 'Motor vehicles and parts dealers',
    sector: 'Consumer discretionary (autos)',
  },
  { code: '442', label: 'Furniture and home furnishings', sector: 'Consumer discretionary' },
  { code: '443', label: 'Electronics and appliance stores', sector: 'Consumer discretionary' },
  {
    code: '444',
    label: 'Building materials and garden equipment',
    sector: 'Consumer discretionary (home improvement)',
  },
  { code: '445', label: 'Food and beverage stores', sector: 'Consumer staples' },
  {
    code: '446',
    label: 'Health and personal care stores',
    sector: 'Consumer staples (drug retail)',
  },
  { code: '447', label: 'Gasoline stations', sector: 'Fuel retail' },
  {
    code: '448',
    label: 'Clothing and accessories stores',
    sector: 'Consumer discretionary (apparel)',
  },
  {
    code: '452',
    label: 'General merchandise stores',
    sector: 'Consumer discretionary and staples',
  },
  { code: '454', label: 'Nonstore retailers', sector: 'Consumer discretionary (e-commerce)' },
  {
    code: '722',
    label: 'Food services and drinking places',
    sector: 'Consumer discretionary (restaurants)',
  },
];
export const CATEGORY_CODES = new Set(CATEGORIES.map((c) => c.code));
export const TOTAL_CODE = '44X72';

/** The series key written to macro_series_values. */
export const seriesKey = (code, adj) => `MARTS.SM:${code}:${adj}`;
export function parseSeriesKey(key) {
  const m = /^MARTS\.SM:([0-9A-Z]+):(SA|NSA)$/.exec(String(key || ''));
  return m ? { code: m[1], adj: m[2] } : null;
}

/**
 * Supporting series for the Demand signals (Dec 5 2026). 44W72 is an official Census
 * aggregate (retail and food services excluding motor vehicles and gasoline). 451 is
 * only used inside the derived discretionary grouping.
 */
export const CORE_CODE = '44W72';
export const SUPPORT_SERIES = [
  { code: CORE_CODE, label: 'Retail and food services excluding motor vehicles and gasoline' },
  { code: '451', label: 'Sporting goods, hobby, musical instrument and book stores' },
];

/**
 * Derived groupings (not Census aggregates). Each sums distinct NAICS subsectors, so
 * no sale is counted twice, and a month is used only when every member reported.
 */
export const GROUPS = [
  {
    id: 'discretionary',
    label: 'Discretionary-related categories',
    members: ['442', '443', '444', '448', '451'],
    note: 'Derived: furniture, electronics and appliances, building materials, clothing, and sporting goods, hobby and book stores (NAICS 442, 443, 444, 448, 451), summed.',
  },
  {
    id: 'essentials',
    label: 'Essential categories',
    members: ['445', '446'],
    note: 'Derived: food and beverage stores plus health and personal care stores (NAICS 445, 446), summed.',
  },
];

/** Every seasonally adjusted series the page reads. */
export const PAGE_CODES = [
  ...new Set([...CATEGORIES.map((c) => c.code), ...SUPPORT_SERIES.map((s) => s.code)]),
];

/** The U.S. consumer price index already stored by the macro sync (context only). */
export const CPI_SOURCE = 'imf';
export const CPI_SERIES_KEY = 'IMF.CPI:dataflow.USA.CPI._T.IX.M';
