/**
 * Management guidance beside results (Phase VI-B, Dec 28 2026).
 *
 * The statements come from the company's own results releases (filings/guidance.js). This places each in time,
 * says which is in force and, where the period has been reported on the same basis, what the result was. An
 * adjusted figure is never set beside a reported one. Pure.
 */
import { inForce } from '../../filings/guidance.js';
import { figure, money, ok, pct, share, signed } from './figures.js';

export const GUIDED_VERSION = 'management-guidance-v1';
const DAY = 864e5;
export const METRIC_LABEL = {
  revenue: 'Revenue',
  gross_margin: 'Gross margin',
  operating_margin: 'Operating margin',
  operating_income: 'Operating income',
  eps: 'Earnings a share',
  capex: 'Capital spending',
  free_cash_flow: 'Free cash flow',
  operating_cash_flow: 'Operating cash flow',
  adjusted_ebitda: 'Adjusted EBITDA',
  operating_expenses: 'Operating expenses',
  deliveries: 'Deliveries',
  all: 'All guidance',
};
const STATUS = {
  initial: 'First given',
  raised: 'Raised',
  lowered: 'Lowered',
  narrowed: 'Narrowed',
  reaffirmed: 'Reaffirmed',
  withdrawn: 'Withdrawn',
};
const BASIS = { non_gaap: 'adjusted', gaap: 'GAAP' };

/** The day a fiscal period ends, counted from one whose end the company stated. */
export function endOf(period, calendar) {
  const m = /^(?:Q([1-4]) )?FY(\d{4})$/.exec(period || '');
  if (!m || !calendar?.end) return null;
  const q = (p, fy) => fy * 4 + p;
  const from = q(
    calendar.period === 'FY' ? 4 : Number(calendar.period.slice(1)),
    calendar.fiscalYear,
  );
  const to = q(m[1] ? Number(m[1]) : 4, Number(m[2]));
  if (Math.abs(to - from) > 20) return null;
  return new Date(Date.parse(calendar.end) + (to - from) * 91.3105 * DAY)
    .toISOString()
    .slice(0, 10);
}
const nearDay = (a, b, d = 20) => Math.abs(Date.parse(a) - Date.parse(b)) <= d * DAY;

const textOf = (r, v) =>
  r.unit === 'share'
    ? pct(v)
    : r.unit === 'per_share'
      ? share(v, r.currency)
      : r.unit === 'count'
        ? Number(v).toLocaleString('en-US')
        : money(v, r.currency);
export const rangeText = (r) =>
  r.low == null
    ? 'no figure'
    : `${r.growth ? 'growth of ' : ''}${r.low === r.high ? textOf(r, r.low) : `${textOf(r, r.low)} to ${textOf(r, r.high)}`}`;

/** The reported figure for the same metric and period, only where the basis is the same. */
export function resultFor(r, panels, calendar) {
  const end = endOf(r.period, calendar);
  if (!end || r.growth || r.basis === 'non_gaap') return null;
  const rows = /^FY/.test(r.period) ? panels?.financials?.years : panels?.financials?.quarters;
  const cash = /^FY/.test(r.period) ? panels?.capex?.years : panels?.capex?.quarters;
  const at = (xs) => (xs || []).find((x) => x.periodEnd && nearDay(x.periodEnd, end));
  const row = { ...(at(cash) || {}), ...(at(rows) || {}) };
  if (!row.periodEnd) return null;
  const n = (k) => (row[k] == null ? null : Number(row[k]));
  const of = (k) => (ok(n(k)) && n('revenue') > 0 ? n(k) / n('revenue') : null);
  const value = {
    revenue: n('revenue'),
    operating_income: n('operating_income'),
    capex: ok(n('capex')) ? Math.abs(n('capex')) : null,
    operating_cash_flow: n('operating_cash_flow'),
    /* A margin with no basis stated may be an adjusted one, so only a GAAP one is compared. */
    gross_margin: r.basis === 'gaap' ? of('gross_profit') : null,
    operating_margin: r.basis === 'gaap' ? of('operating_income') : null,
  }[r.metric];
  if (!ok(value)) return null;
  const slack = Math.max(Math.abs(value) * 0.0005, 1e-9);
  return {
    value,
    text: textOf(r, value),
    periodEnd: row.periodEnd,
    against: value > r.high + slack ? 'above' : value < r.low - slack ? 'below' : 'within',
  };
}

/**
 * Growth the company itself guides to for the fiscal year after the last one reported.
 * @returns {{ value, text, publishedAt }|null}
 */
export function guidedGrowth(guidance, base) {
  const last = base?.lastYear;
  if (!last?.periodEnd || !(last.revenue > 0) || !guidance?.calendar) return null;
  const r = inForce(guidance.history || []).find((x) => {
    if (x.metric !== 'revenue' || !/^FY/.test(x.period || '') || x.basis === 'non_gaap')
      return false;
    const end = endOf(x.period, guidance.calendar);
    const d = end ? (Date.parse(end) - Date.parse(last.periodEnd)) / DAY : 0;
    return d > 340 && d < 390;
  });
  if (!r) return null;
  const mid = r.point ?? (r.low + r.high) / 2;
  return {
    value: r.growth ? mid : mid / last.revenue - 1,
    text: rangeText(r),
    period: r.period,
    publishedAt: r.publishedAt,
  };
}

export function guidanceStudy({ guidance, panels, base, ticker }) {
  const title = 'Management guidance and what was reported';
  const h = guidance?.history || [];
  const usable = h.filter((r) => r.status !== 'unresolved');
  if (!usable.length)
    return {
      id: 'guidance_history',
      title,
      status: 'none',
      entity: ticker || null,
      why:
        guidance?.why ||
        (h.length
          ? 'The company’s results releases hold forward figures, but the period each is for could not be told.'
          : 'No numerical guidance was found in the results releases that were read. Many companies give none.'),
    };
  const lines = usable.slice(0, 12).map((r, i) => {
    const got = resultFor(r, panels, guidance.calendar);
    return { r, got, i };
  });
  const now = inForce(h).filter((r) => {
    const end = endOf(r.period, guidance.calendar);
    return !end || !base?.period?.end || end > base.period.end;
  });
  const lead = now.find((r) => r.metric === 'revenue') || now[0] || usable[0];
  const name = (r) =>
    `${METRIC_LABEL[r.metric]}${BASIS[r.basis] ? ` (${BASIS[r.basis]})` : ''}, ${r.period || 'period not named'}`;
  const compared = lines.filter((x) => x.got);
  const outputs = lines.flatMap(({ r, got, i }) => [
    ...(r.low == null
      ? []
      : [
          figure(`guided_${i}`, r.point ?? (r.low + r.high) / 2, 'estimated', {
            label: name(r),
            text: rangeText(r),
            unit: r.unit === 'share' ? 'share' : r.unit === 'count' ? 'count' : 'USD',
            currency: r.currency || null,
            date: r.publishedAt,
            panels: ['guidance'],
          }),
        ]),
    ...(got
      ? [
          figure(`reported_${i}`, got.value, /margin/.test(r.metric) ? 'calculated' : 'observed', {
            label: `${METRIC_LABEL[r.metric]} reported`,
            text: got.text,
            unit: r.unit === 'share' ? 'share' : 'USD',
            date: got.periodEnd,
            panels: base?.panels?.length ? base.panels : ['financials'],
          }),
        ]
      : []),
  ]);
  const cut = h.length - usable.length;
  return {
    id: 'guidance_history',
    title,
    status: 'ok',
    entity: ticker,
    says: `${now.length ? 'In force' : 'Last given'}: ${name(lead)}, ${rangeText(lead)}, ${STATUS[lead.status].toLowerCase()} on ${lead.publishedAt}.`,
    horizon: lead.period || 'as stated',
    assumptions: [],
    inputs: [],
    outputs,
    records: lines.map(({ r, got, i }) => ({
      id: `g${i}`,
      label: name(r),
      text: `${rangeText(r)}, published ${r.publishedAt}.${r.before && ['raised', 'lowered', 'narrowed'].includes(r.status) ? ` Before: ${rangeText({ ...r, ...r.before })}.` : ''}${got ? ` Reported: ${got.text}, ${got.against === 'within' ? 'inside the range' : `${got.against} the range`}${r.low === r.high && r.low ? ` (${signed(got.value / r.low - 1)})` : ''}.` : ''}`,
      status: STATUS[r.status],
      state: r.status,
      url: r.url || null,
    })),
    method:
      'Figures and periods are read by rule from the company’s results releases. Raised and lowered compare the middle of each range with the company’s own earlier one for the same metric, period and basis.',
    version: GUIDED_VERSION,
    limits: [
      'Guidance is the company’s own statement and not a result. Analysts’ estimates are not in this list.',
      `${guidance.read || 0} results ${guidance.read === 1 ? 'release was' : 'releases were'} read, from ${guidance.from || 'the last year'}. Guidance given only on a call is not seen.`,
      ...(compared.length
        ? []
        : ['No guided period has been reported yet on the same basis, so none is compared.']),
      'A figure that starts or stops being adjusted, or changes period, is listed as new and not as raised or lowered.',
      ...(cut
        ? [
            `${cut} forward ${cut === 1 ? 'statement was' : 'statements were'} left out because the period could not be told.`,
          ]
        : []),
    ],
    panels: [...new Set(['guidance', ...(compared.length ? base?.panels || ['financials'] : [])])],
  };
}
