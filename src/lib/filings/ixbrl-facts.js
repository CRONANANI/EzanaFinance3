/**
 * Segment and debt figures from a 10-K or 10-Q's own tags (Phase VI-B, Dec 28 2026).
 *
 * A filing tags its figures in the document itself (inline XBRL). The tags that carry a dimension are not in the
 * SEC's company-wide data files, and they are the only place that says what each segment earned or what falls
 * due in each year. Nothing is read from prose here and no model is used. A figure keeps its concept, its
 * dates and its member as filed; two filings' members are never joined because their names look alike.
 *
 * Pure. Tested in scripts/check-filing-facts.mjs.
 */
import { ixNumber, memberLabel } from '../sec/xbrl.js';
import { withoutTags } from '../text/without-tags.js';

/* 2 (Dec 29 2026): customers with a share of revenue, and businesses bought, where the filing tags them. */
export const FILING_FACTS_VERSION = 2;

const DAY = 864e5;
const AXIS = {
  'us-gaap:StatementBusinessSegmentsAxis': 'segment',
  'srt:ProductOrServiceAxis': 'product',
  'srt:StatementGeographicalAxis': 'geography',
  'srt:MajorCustomersAxis': 'customer',
  'us-gaap:BusinessAcquisitionAxis': 'acquisition',
};
/* A customer's share says what it is a share of. Only a share of revenue is kept: one of receivables is not one. */
const SHARE_OF = 'us-gaap:ConcentrationRiskPercentage';
const BENCHMARK = 'us-gaap:ConcentrationRiskByBenchmarkAxis';
const RISK = 'us-gaap:ConcentrationRiskByTypeAxis';
const OF_REVENUE = /Revenue|Sales/;
const BOUGHT = {
  'us-gaap:BusinessCombinationConsiderationTransferred1': 'price',
  'us-gaap:BusinessCombinationPriceOfAcquisitionExpected': 'price_expected',
};
const CONSOLIDATION = 'srt:ConsolidationItemsAxis';
/* A segment's own figure, and the lines that take the segments to the company's total. */
const OPERATING = 'us-gaap:OperatingSegmentsMember';
const RECONCILING =
  /IntersegmentElimination|CorporateNonSegment|MaterialReconcilingItems|SegmentReconcilingItems|CorporateAndOther|CorporateReconcilingItems/;

const REVENUE = [
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'Revenues',
  'RevenueFromContractWithCustomerIncludingAssessedTax',
  'SalesRevenueNet',
];
const RESULT = [
  ...REVENUE.map((c, i) => [c, 'revenue', i]),
  ['OperatingIncomeLoss', 'operating_income', 0],
];
const RESULT_OF = Object.fromEntries(RESULT.map(([c, m, rank]) => [`us-gaap:${c}`, { m, rank }]));

/* Principal due, by year from the balance sheet date. Interim reports give the rest of the year. */
const DUE = 'LongTermDebtMaturitiesRepaymentsOfPrincipal';
const DEBT_OF = {
  [`${DUE}InNextTwelveMonths`]: 'due_year_1',
  [`${DUE}RemainderOfFiscalYear`]: 'due_remainder',
  [`${DUE}InYearTwo`]: 'due_year_2',
  [`${DUE}InYearThree`]: 'due_year_3',
  [`${DUE}InYearFour`]: 'due_year_4',
  [`${DUE}InYearFive`]: 'due_year_5',
  [`${DUE}AfterYearFive`]: 'due_later',
  LongTermDebt: 'long_term_debt',
  DebtInstrumentCarryingAmount: 'principal',
  DebtLongtermAndShorttermCombinedAmount: 'total_debt',
  ShortTermBorrowings: 'short_term_debt',
  CommercialPaper: 'commercial_paper',
  DebtWeightedAverageInterestRate: 'average_rate',
  LongtermDebtWeightedAverageInterestRate: 'average_rate',
  LongTermDebtWeightedAverageInterestRateAtPointInTime: 'average_rate',
  LongTermDebtPercentageBearingFixedInterestRateAmount: 'fixed_rate_debt',
  LongTermDebtPercentageBearingVariableInterestRateAmount: 'floating_rate_debt',
  LineOfCreditFacilityRemainingBorrowingCapacity: 'undrawn_credit',
  InterestExpense: 'interest_expense',
  InterestExpenseNonoperating: 'interest_expense',
  InterestExpenseDebt: 'interest_on_debt',
  InterestPaidNet: 'interest_paid',
  CashAndCashEquivalentsAtCarryingValue: 'cash',
  IncomeTaxExpenseBenefit: 'income_tax',
  IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest:
    'pretax_income',
};
const RATE = new Set(['average_rate']);

/** Every context: its dates and its dimensions. */
export function contextsOf(html) {
  const out = new Map();
  const re = /<(?:\w+:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?context\s*>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const at = (t) => new RegExp(`<(?:\\w+:)?${t}>\\s*([\\d-]+)`).exec(m[2])?.[1] || null;
    const instant = at('instant');
    const dims = {};
    for (const d of m[2].matchAll(
      /<(?:\w+:)?explicitMember\b[^>]*dimension="([^"]+)"[^>]*>\s*([^<]+?)\s*</g,
    ))
      dims[d[1]] = d[2];
    /* A typed member is a dimension too, so a figure that has one is not a company total. */
    if (/typedMember/.test(m[2])) dims.typed = 'typed';
    out.set(m[1], {
      start: at('startDate'),
      end: at('endDate') || instant,
      instant: Boolean(instant),
      dims,
    });
  }
  return out;
}

const spanOf = (c) => {
  if (c.instant || !c.start) return 'instant';
  const days = Math.round((Date.parse(c.end) - Date.parse(c.start)) / DAY);
  if (days >= 350 && days <= 380) return 'year';
  if (days >= 80 && days <= 100) return 'quarter';
  /* Six and nine months overlap the quarters, so they are not kept. */
  return null;
};
const label = (member) =>
  (memberLabel(member) || '')
    .replace(/\s+(?:Segment|Reportable Segment|Reporting Segment)$/i, '')
    .replace(/\bAnd\b/g, 'and')
    .replace(/\bOf\b/g, 'of')
    .trim();

/** What a context says a figure is about, or null when it is about something finer than is kept. */
function subjectOf(dims) {
  const axes = Object.keys(dims);
  if (!axes.length) return { kind: 'total', axis: null, member: '' };
  const main = axes.filter((a) => AXIS[a]);
  const side = dims[CONSOLIDATION];
  const known = main.length + (side ? 1 : 0);
  if (known !== axes.length || main.length > 1) return null;
  if (!main.length)
    return RECONCILING.test(side)
      ? { kind: 'reconciling', axis: CONSOLIDATION, member: side }
      : null;
  if (side && side !== OPERATING) return null;
  return { kind: AXIS[main[0]], axis: main[0], member: dims[main[0]] };
}

/**
 * @param {string} html  the main document of a 10-K or 10-Q
 * @returns {{ facts: object[], calendar: object|null, notes: string[] }}
 *   facts: { kind, metric, axis, member, label, value, unit, span, start, end, concept }
 *   calendar: the fiscal year and quarter this filing says it covers, and when that ended
 */
function customerShare(c) {
  const { [BENCHMARK]: of, [RISK]: risk, ...rest } = c.dims;
  if (!OF_REVENUE.test(of || '') || (risk && !/Customer/.test(risk))) return null;
  const s = subjectOf(rest);
  return s?.kind === 'customer' ? s : null;
}
export function factsOf(html) {
  const doc = String(html || '');
  const ctx = contextsOf(doc);
  const best = new Map();
  const units = new Map();
  for (const m of doc.matchAll(
    /<(?:\w+:)?unit\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?unit\s*>/g,
  )) {
    const parts = [...m[2].matchAll(/<(?:\w+:)?measure>\s*(?:\w+:)?([^<\s]+)/g)].map((x) => x[1]);
    units.set(m[1], parts.join('/'));
  }
  const conflicts = new Set();
  for (const m of doc.matchAll(/<ix:nonFraction\b([^>]*)>([\s\S]*?)<\/ix:nonFraction\s*>/g)) {
    const attr = (n) => new RegExp(`\\b${n}="([^"]+)"`).exec(m[1])?.[1] || '';
    const name = attr('name');
    const result = RESULT_OF[name];
    const debt = name.startsWith('us-gaap:') ? DEBT_OF[name.slice(8)] : null;
    const other = name === SHARE_OF ? 'share_of_revenue' : BOUGHT[name] || null;
    if (!result && !debt && !other) continue;
    const c = ctx.get(attr('contextRef'));
    if (!c?.end) continue;
    const span = spanOf(c);
    if (!span) continue;
    const subject = name === SHARE_OF ? customerShare(c) : subjectOf(c.dims);
    if (!subject || (debt && !result && subject.kind !== 'total')) continue;
    if (BOUGHT[name] && subject.kind !== 'acquisition') continue;
    if (!BOUGHT[name] && subject.kind === 'acquisition') continue;
    const value = ixNumber(m[2], m[1]);
    if (value == null) continue;
    const unit = units.get(attr('unitRef')) || null;
    const metric = result ? result.m : debt || other;
    if (metric === 'share_of_revenue') {
      if (!(value > 0 && value <= 1)) continue;
    } else if (RATE.has(metric) ? !(value > 0 && value < 0.3) : unit !== 'USD') continue;
    const kind = result || other ? subject.kind : 'debt';
    const key = [kind, metric, subject.member, span, c.start || '', c.end].join('|');
    const had = best.get(key);
    const rank = result ? result.rank : 0;
    if (had && had.rank < rank) continue;
    if (had && had.rank === rank) {
      /* The same figure in a table and in a note is one figure. Two different ones are neither. */
      if (Math.abs(had.value - value) > Math.abs(value) * 0.005) conflicts.add(key);
      continue;
    }
    best.set(key, {
      rank,
      kind,
      metric,
      axis: subject.axis,
      member: subject.member,
      label: subject.member ? label(subject.member) : null,
      value,
      unit: RATE.has(metric) ? 'rate' : metric === 'share_of_revenue' ? 'share' : 'USD',
      span,
      start: c.start,
      end: c.end,
      concept: name,
    });
  }
  for (const k of conflicts) best.delete(k);
  const dei = (n) =>
    withoutTags(
      new RegExp(`<ix:nonNumeric\\b[^>]*name="dei:${n}"[^>]*>([\\s\\S]*?)</ix:nonNumeric`).exec(
        doc,
      )?.[1],
      '',
    ).trim() || null;
  const fy = Number(dei('DocumentFiscalYearFocus'));
  const fp = dei('DocumentFiscalPeriodFocus');
  /* The visible date can be in words, so it is taken from the context of a tagged document fact. */
  const own = ctx.get(
    /<ix:nonNumeric\b[^>]*name="dei:DocumentFiscalPeriodFocus"[^>]*contextRef="([^"]+)"/.exec(
      doc,
    )?.[1] ||
      /<ix:nonNumeric\b[^>]*contextRef="([^"]+)"[^>]*name="dei:DocumentFiscalPeriodFocus"/.exec(
        doc,
      )?.[1] ||
      '',
  );
  return {
    facts: [...best.values()].map(({ rank, ...f }) => f),
    calendar:
      fy > 2000 && /^(?:Q[1-3]|FY)$/.test(fp || '') && own?.end
        ? { fiscalYear: fy, period: fp, end: own.end }
        : null,
    notes: conflicts.size
      ? [`${conflicts.size} figures were tagged with two values and left out.`]
      : [],
  };
}
