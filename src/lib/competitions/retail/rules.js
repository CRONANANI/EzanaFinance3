/**
 * Hosted competition rules: defaults, presets, validation and the parity
 * catalog against How the Market Works (HTMW).
 *
 * The catalog is the single source of truth for what the create form shows,
 * which settings can be switched on today, and the parity matrix in
 * docs/competitions/HOW_THE_MARKET_WORKS_PARITY_MATRIX.md (generated from it
 * by scripts/check-retail-competitions.mjs, so the doc can't drift).
 *
 * A setting whose execution model is not built is `enabled: false` with a
 * `reason`. normalizeRules() forces such a setting to its safe value whatever
 * the client sends, so a toggle can never get ahead of the engine.
 *
 * Pure: safe for client and server.
 */

/** Parity statuses, as the build prompt names them. */
export const PARITY = Object.freeze({
  SUPPORTED: 'Supported',
  PARTIAL: 'Partially implemented',
  EXTENSION: 'Requires extension',
  NEW_MODEL: 'Requires a new execution model',
  MARKET_DATA: 'Blocked by market-data coverage',
  LEGAL: 'Blocked by licensing or legal review',
});

export const MIN_CASH = 1000;
export const MAX_CASH = 10_000_000;

export const GROUP_TYPES = Object.freeze([
  { value: '', label: 'None' },
  { value: 'class', label: 'Class' },
  { value: 'club', label: 'Club' },
  { value: 'community', label: 'Community' },
  { value: 'friends', label: 'Friends' },
  { value: 'council', label: 'Investment council' },
]);

export const JOIN_MODES = Object.freeze([
  {
    value: 'open',
    label: 'Open registration',
    hint: 'Anyone who opens the competition page can join at once.',
  },
  {
    value: 'invite',
    label: 'Private invitation',
    hint: 'Only people you give an invitation to can join. The page alone is not enough.',
  },
  {
    value: 'request',
    label: 'Host approval',
    hint: 'Anyone can ask to join, and you approve each person.',
  },
  {
    value: 'password',
    label: 'Password',
    hint: 'Anyone with the page and the password you share can join.',
  },
]);

/** Securities universe. Only US stocks and ETFs have a working data and execution model today. */
export const SECURITY_CLASSES = Object.freeze([
  { key: 'usEquities', label: 'US stocks and ETFs', enabled: true },
  {
    key: 'usMutualFunds',
    label: 'US mutual funds',
    enabled: false,
    status: PARITY.NEW_MODEL,
    reason:
      'Mutual funds price once a day after the close; the end-of-day fill model is not built yet.',
  },
  {
    key: 'usOtc',
    label: 'US OTC',
    enabled: false,
    status: PARITY.MARKET_DATA,
    reason: 'OTC quotes are not confirmed with our data provider. Off until coverage is verified.',
  },
  {
    key: 'toronto',
    label: 'Toronto (TSX) stocks',
    enabled: false,
    status: PARITY.MARKET_DATA,
    reason: 'TSX quote coverage and currency conversion are not verified yet.',
  },
]);

/** Exchanges accepted for US stocks and ETFs (as the quote provider names them). */
export const US_EQUITY_EXCHANGES = Object.freeze([
  'NASDAQ',
  'NYSE',
  'AMEX',
  'NYSEARCA',
  'NYSE ARCA',
  'NYSE AMERICAN',
  'BATS',
  'CBOE',
]);

export const RULE_DEFAULTS = Object.freeze({
  currency: 'USD',
  startingCash: 100000,
  practicePeriod: false,
  securities: Object.freeze({
    usEquities: true,
    usMutualFunds: false,
    usOtc: false,
    toronto: false,
  }),
  minBuyPrice: 1,
  minShortPrice: 3,
  fractionalShares: false,
  orderTypes: Object.freeze({ market: true, limit: true, stop: true }),
  shortSelling: false,
  shortCollateralPct: 150,
  borrowFeePct: 0,
  margin: false,
  marginBorrowPct: 100,
  marginRatePct: 8,
  marginCallPct: 30,
  dayTrading: true,
  maxTradesPerDay: null,
  commissionType: 'flat',
  commissionValue: 0,
  positionLimitPct: 100,
  sectorCapPct: null,
  minHoldings: null,
  resets: false,
  maxResets: 1,
  resetCutoff: null,
  tieBreak: 'drawdown',
  minTradesToRank: 1,
});

export const PRESETS = Object.freeze({
  casual: {
    label: 'Beginner',
    hint: 'A first competition: no commission, no short selling, no borrowing, and one fresh start each.',
    rules: { ...RULE_DEFAULTS, resets: true, maxResets: 1 },
  },
  classroom: {
    label: 'University classroom',
    hint: 'Realistic costs and a 25% limit for each stock, so students learn to diversify.',
    rules: { ...RULE_DEFAULTS, commissionValue: 9.99, positionLimitPct: 25, dayTrading: false },
  },
  standard: {
    label: 'Standard investment competition',
    hint: 'No commission, at most 30% in one stock, and five trades to be ranked.',
    rules: { ...RULE_DEFAULTS, positionLimitPct: 30, minTradesToRank: 5 },
  },
  strict: {
    label: 'Advanced trading competition',
    hint: 'Short selling and borrowing allowed, with commissions and tight limits, for experienced participants.',
    rules: {
      ...RULE_DEFAULTS,
      commissionValue: 4.95,
      positionLimitPct: 20,
      shortSelling: true,
      margin: true,
      maxTradesPerDay: 20,
      minBuyPrice: 5,
      minShortPrice: 5,
    },
  },
});

/**
 * Every HTMW setting, what HTMW does, what Ezana does, and its status here.
 * `field` names the rule key(s) the setting maps to, when there is one.
 */
export const SETTINGS_CATALOG = Object.freeze(
  [
    [
      'Contest name and description',
      'Yes, used for search',
      'Yes, plus an uploaded banner, host name, organization and contact',
      PARITY.SUPPORTED,
    ],
    [
      'Group type',
      'Required, for HTMW stats',
      'Optional tag (class, club, community, friends, council)',
      PARITY.SUPPORTED,
    ],
    [
      'Expected number of users',
      'An estimate only',
      'An estimate, plus an optional hard player cap',
      PARITY.SUPPORTED,
    ],
    [
      'Currency',
      'Chosen; FX applied on every trade',
      'USD accounts. CAD accounts and FX wait on TSX data',
      PARITY.MARKET_DATA,
    ],
    [
      'Initial cash',
      '$10,000 to $500,000',
      '$1,000 to $10,000,000, with presets',
      PARITY.SUPPORTED,
    ],
    [
      'Registration dates',
      'Separate from trading dates',
      'Same, editable until trading starts',
      PARITY.SUPPORTED,
    ],
    [
      'Practice period',
      'No',
      'Optional: trade from registration, reset at the trading start',
      PARITY.SUPPORTED,
    ],
    [
      'Trading dates',
      'Start and end',
      'Start and end; end can be extended while running',
      PARITY.SUPPORTED,
    ],
    [
      'Weekly standings emails',
      'No',
      'Optional, after the last close of each week',
      PARITY.SUPPORTED,
    ],
    [
      'Public or private',
      'Public, or private with password',
      'Open, host approval, private invitation, password; public or unlisted',
      PARITY.SUPPORTED,
    ],
    ['Host sees all trades', 'Yes', 'Yes, in every join mode', PARITY.SUPPORTED],
    ['Minimum price to buy', 'Host-set', 'Host-set, default $1.00', PARITY.SUPPORTED],
    [
      'Minimum price to short',
      'Host-set, default $3.00',
      'Host-set, default $3.00',
      PARITY.SUPPORTED,
    ],
    [
      'Margin',
      'On/off, borrow up to initial cash at 8%',
      'On/off; host sets borrow limit, rate and margin-call level',
      PARITY.SUPPORTED,
    ],
    [
      'Short selling',
      'On/off, no margin requirement',
      'On/off, with collateral requirement and optional borrow fee',
      PARITY.SUPPORTED,
    ],
    [
      'Day trading',
      'On/off (same-day round trip)',
      'Same, plus an optional max trades per day',
      PARITY.SUPPORTED,
    ],
    [
      'US stocks and ETFs',
      'Yes',
      'Yes (NYSE, Nasdaq, NYSE American, NYSE Arca, Cboe)',
      PARITY.SUPPORTED,
    ],
    ['US mutual funds', 'Yes', 'Off: end-of-day fill model not built', PARITY.NEW_MODEL],
    ['US OTC', 'Yes', 'Off: provider coverage not verified', PARITY.MARKET_DATA],
    ['Toronto stocks', 'Yes', 'Off: TSX coverage and FX not verified', PARITY.MARKET_DATA],
    ['Commission', 'Flat $ per trade', 'Flat $ or % per trade; zero allowed', PARITY.SUPPORTED],
    ['Position limit', 'Max % of portfolio in one stock', 'Same', PARITY.SUPPORTED],
    ['Sector cap', 'No', 'Planned: needs sector data at order time', PARITY.EXTENSION],
    ['Minimum number of holdings', 'No', 'Planned: final-eligibility rule', PARITY.EXTENSION],
    [
      'Portfolio resets',
      'On/off',
      'On/off, with a reset limit and a last-reset date',
      PARITY.SUPPORTED,
    ],
    ['Fractional shares', 'No', 'On/off', PARITY.SUPPORTED],
    ['Order types', 'Market and limit', 'Market, limit and stop', PARITY.SUPPORTED],
    [
      'Assignments',
      'Track tasks on the site',
      'Trade, trade count and thesis tasks tracked; lesson, watchlist and reflection planned',
      PARITY.PARTIAL,
    ],
    [
      'Edit after creating',
      'Yes',
      'Yes; every change logged, announced and versioned; trading rules lock at the start',
      PARITY.SUPPORTED,
    ],
    [
      'Sharing',
      'Link and Join Contest search',
      'Page link, private links with QR code, individual and bulk email invitations, public directory',
      PARITY.SUPPORTED,
    ],
    [
      'Prizes',
      'Contests with prizes (separate product)',
      'Not offered: needs a Canadian contest-law review',
      PARITY.LEGAL,
    ],
  ].map(([setting, htmw, ezana, status]) => Object.freeze({ setting, htmw, ezana, status })),
);

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const toNum = (v) => (v === '' || v == null ? null : Number(v));
const round2 = (n) => Math.round(n * 100) / 100;

function inRange(errors, key, value, lo, hi, label, { allowNull = false } = {}) {
  if (value == null) {
    if (!allowNull) errors[key] = `${label} is required.`;
    return null;
  }
  if (!isNum(value) || value < lo || value > hi) {
    errors[key] = `${label} must be between ${lo} and ${hi}.`;
    return null;
  }
  return value;
}

/**
 * Validate and normalise a rules object. Unsupported settings are forced to
 * their safe value. Returns { rules, errors } where errors is keyed by field.
 */
export function normalizeRules(input = {}, { startingCash } = {}) {
  const src = { ...RULE_DEFAULTS, ...(input && typeof input === 'object' ? input : {}) };
  const errors = {};
  const out = {};

  out.currency = 'USD';
  const cash = toNum(startingCash ?? src.startingCash);
  out.startingCash =
    inRange(errors, 'startingCash', cash, MIN_CASH, MAX_CASH, 'Starting cash') ??
    RULE_DEFAULTS.startingCash;
  out.practicePeriod = Boolean(src.practicePeriod);

  out.securities = { usEquities: true, usMutualFunds: false, usOtc: false, toronto: false };

  out.minBuyPrice =
    inRange(errors, 'minBuyPrice', toNum(src.minBuyPrice), 0, 1000, 'Minimum buy price') ?? 1;
  out.minShortPrice =
    inRange(errors, 'minShortPrice', toNum(src.minShortPrice), 0, 1000, 'Minimum short price') ?? 3;
  out.fractionalShares = Boolean(src.fractionalShares);

  const ot = src.orderTypes || {};
  out.orderTypes = { market: true, limit: ot.limit !== false, stop: ot.stop !== false };

  out.shortSelling = Boolean(src.shortSelling);
  out.shortCollateralPct =
    inRange(
      errors,
      'shortCollateralPct',
      toNum(src.shortCollateralPct),
      100,
      300,
      'Short collateral',
    ) ?? 150;
  out.borrowFeePct =
    inRange(errors, 'borrowFeePct', toNum(src.borrowFeePct), 0, 50, 'Borrow fee') ?? 0;

  out.margin = Boolean(src.margin);
  out.marginBorrowPct =
    inRange(errors, 'marginBorrowPct', toNum(src.marginBorrowPct), 0, 100, 'Margin borrow limit') ??
    100;
  out.marginRatePct =
    inRange(errors, 'marginRatePct', toNum(src.marginRatePct), 0, 30, 'Margin interest') ?? 8;
  out.marginCallPct =
    inRange(errors, 'marginCallPct', toNum(src.marginCallPct), 10, 90, 'Margin call level') ?? 30;

  out.dayTrading = src.dayTrading !== false;
  const mtd = toNum(src.maxTradesPerDay);
  out.maxTradesPerDay =
    mtd == null ? null : inRange(errors, 'maxTradesPerDay', mtd, 1, 500, 'Max trades per day');

  out.commissionType = src.commissionType === 'percent' ? 'percent' : 'flat';
  out.commissionValue =
    out.commissionType === 'percent'
      ? (inRange(errors, 'commissionValue', toNum(src.commissionValue), 0, 5, 'Commission %') ?? 0)
      : (inRange(errors, 'commissionValue', toNum(src.commissionValue), 0, 100, 'Commission') ?? 0);
  out.commissionValue = round2(out.commissionValue);

  out.positionLimitPct =
    inRange(errors, 'positionLimitPct', toNum(src.positionLimitPct), 1, 100, 'Position limit') ??
    100;
  out.sectorCapPct = null;
  out.minHoldings = null;

  out.resets = Boolean(src.resets);
  out.maxResets = inRange(errors, 'maxResets', toNum(src.maxResets), 1, 20, 'Reset limit') ?? 1;
  out.resetCutoff =
    typeof src.resetCutoff === 'string' && !Number.isNaN(Date.parse(src.resetCutoff))
      ? src.resetCutoff
      : null;

  out.tieBreak = 'drawdown';
  out.minTradesToRank =
    inRange(
      errors,
      'minTradesToRank',
      toNum(src.minTradesToRank),
      0,
      100,
      'Minimum trades to rank',
    ) ?? 1;

  return { rules: out, errors };
}

/** Commission for one fill, in dollars (2 dp). */
export function commissionFor(rules, gross) {
  if (!rules || !(rules.commissionValue > 0)) return 0;
  return rules.commissionType === 'percent'
    ? round2((Math.abs(gross) * rules.commissionValue) / 100)
    : round2(rules.commissionValue);
}

/** Rule keys that may not change once trading has started (they change results). */
export const LOCKED_AFTER_START = Object.freeze([
  'startingCash',
  'currency',
  'securities',
  'minBuyPrice',
  'minShortPrice',
  'fractionalShares',
  'shortSelling',
  'shortCollateralPct',
  'margin',
  'marginBorrowPct',
  'marginRatePct',
  'marginCallPct',
  'dayTrading',
  'maxTradesPerDay',
  'commissionType',
  'commissionValue',
  'positionLimitPct',
  'borrowFeePct',
  'practicePeriod',
]);

/** Keys whose value differs between two rule sets. */
export function changedRuleKeys(a = {}, b = {}) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
}

/** Plain-language lines describing a rule set, for game pages and reviews. */
export function describeRules(r) {
  const money = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const lines = [
    `Starting cash ${money(r.startingCash)} (${r.currency})`,
    'US stocks and ETFs',
    r.minBuyPrice > 0 ? `No stocks under ${money(r.minBuyPrice)}` : 'Any share price',
    r.commissionValue > 0
      ? r.commissionType === 'percent'
        ? `${r.commissionValue}% commission per trade`
        : `${money(r.commissionValue)} commission per trade`
      : 'No commission',
    r.positionLimitPct < 100
      ? `At most ${r.positionLimitPct}% of the portfolio in one stock`
      : 'No position limit',
    r.shortSelling
      ? `Short selling on (from ${money(r.minShortPrice)}, ${r.shortCollateralPct}% collateral)`
      : 'No short selling',
    r.margin
      ? `Margin on: borrow up to ${r.marginBorrowPct}% of starting cash at ${r.marginRatePct}% a year`
      : 'No margin',
    r.dayTrading ? 'Day trading allowed' : 'No day trading (hold overnight before selling)',
    r.maxTradesPerDay ? `Up to ${r.maxTradesPerDay} trades a day` : null,
    r.fractionalShares ? 'Fractional shares allowed' : 'Whole shares only',
    r.resets ? `Portfolio resets allowed (${r.maxResets})` : 'No portfolio resets',
    `Order types: ${['market', r.orderTypes.limit ? 'limit' : null, r.orderTypes.stop ? 'stop' : null].filter(Boolean).join(', ')}`,
    r.minTradesToRank > 0
      ? `At least ${r.minTradesToRank} trade${r.minTradesToRank === 1 ? '' : 's'} to be ranked`
      : null,
  ];
  return lines.filter(Boolean);
}
