/**
 * The conditions a view on a company rests on, each held against the record (Phase VI, Dec 28 2026).
 *
 * A condition is a figure, a direction and a threshold. The reader's own come from the question, word for
 * word. When the reader gives none, Sonar offers some, says that they are suggestions, and never writes them
 * down as the reader's view.
 *
 *   supported      the latest figure is on the right side, with room
 *   approaching    on the right side, and close to the threshold
 *   breached       on the wrong side in the latest period
 *   contradicted   on the wrong side in the latest period and the one before it
 *   unresolved     read, and it does not settle the condition
 *   insufficient   not read
 *
 * Nothing here trades or changes a holding. Pure.
 */
import { ok, pct, points, signed, times, money } from './figures.js';

export const THESIS_VERSION = 'thesis-v1';
export const CONDITION_STATES = {
  supported: 'Supported',
  approaching: 'Close to the threshold',
  breached: 'Threshold passed',
  contradicted: 'Evidence against',
  unresolved: 'Not settled',
  insufficient: 'Not enough evidence',
};

const M = (id, label, unit, words, read, x = {}) => ({
  id,
  label,
  unit,
  words,
  read,
  near: 0.01,
  ...x,
});
const two = (rows) => rows.slice(0, 2);
/* `read` gives the latest value and, where there is one, the period before. `near`: how close is close. */
export const METRICS = [
  M(
    'revenue_growth',
    'Revenue growth',
    'pct',
    'revenue growth|sales growth|(?:revenues?|sales|top line) (?:keeps? |stays? |is |are )?grow\\w*|growth',
    (b) => two(b.revenueGrowth),
    { near: 0.02 },
  ),
  M('gross_margin', 'Gross margin', 'pct', 'gross margins?', (b) =>
    ok(b.grossMargin) ? [{ end: b.period.end, value: b.grossMargin }] : [],
  ),
  M('operating_margin', 'Operating margin', 'pct', '(?:operating |ebit )?margins?', (b) =>
    two(b.marginHistory),
  ),
  M(
    'capex_share',
    'Capital spending over revenue',
    'pct',
    'capex|capital (?:spending|expenditures?)',
    (b) => (ok(b.capex) ? [{ end: b.period.end, value: b.capex / b.revenue }] : []),
    { near: 0.02 },
  ),
  M('fcf', 'Free cash flow', 'money', '(?:free )?cash flow|fcf', (b) =>
    ok(b.fcf) ? [{ end: b.period.end, value: b.fcf }] : [],
  ),
  M(
    'dividend_cover',
    'Free cash flow over dividends',
    'times',
    'dividend(?: cover(?:age)?)?',
    (b) =>
      b.dividends > 0 && ok(b.fcf) ? [{ end: b.period.end, value: b.fcf / b.dividends }] : [],
    { near: 0.2 },
  ),
  M(
    'net_debt',
    'Debt less cash over operating income',
    'times',
    'debt|leverage',
    (b) =>
      ok(b.debt) && ok(b.cash) && b.operatingIncome > 0
        ? [{ end: b.balanceDate, value: (b.debt - b.cash) / b.operatingIncome }]
        : [],
    { near: 0.3, panels: ['balanceSheet'] },
  ),
  M(
    'pe',
    'Price to earnings',
    'times',
    'p\\/?e|multiple|price to earnings',
    (b) => (b.pe ? [{ end: b.priceAsOf, value: b.pe }] : []),
    { near: 2, panels: ['expectations'] },
  ),
];
const METRIC = Object.fromEntries(METRICS.map((m) => [m.id, m]));
const say = (m, v) => (m.unit === 'pct' ? pct(v) : m.unit === 'times' ? times(v) : money(v));

const ABOVE = String.raw`(?:above|over|at least|more than|no less than|north of|higher than|exceeds?)`;
const BELOW = String.raw`(?:below|under|at most|less than|no more than|lower than)`;
const HOLD = String.raw`(?:(?:stays?|remains?|keeps?|holds?|is|are|be|staying|remaining|holding|growing|will be|does not fall|doesn't fall|do not fall|don't fall|not fall)\s+)*`;
const TREND = String.raw`(keeps? (?:rising|growing|expanding|improving|falling|shrinking)|continues? to (?:rise|grow|expand|improve|fall|shrink)|(?:rises?|expands?|improves?|falls?|shrinks?) further)`;

/** The conditions a question states: [{ metric, side, threshold, text }]. */
export function readConditions(question) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 700);
  const out = [];
  const taken = [];
  for (const m of METRICS) {
    const level = new RegExp(
      String.raw`\b(?:${m.words})\s+(?:rate\s+)?${HOLD}(${ABOVE}|${BELOW})\s+(-?\d{1,3}(?:\.\d+)?)\s?(%|percent|x|times)?`,
      'i',
    );
    const x = q.match(level);
    const free = (i) => !taken.some(([a, b]) => i >= a && i < b);
    if (x && free(x.index) && (m.unit !== 'pct' || /%|percent/.test(x[3] || ''))) {
      taken.push([x.index, x.index + x[0].length]);
      const notFall = /(?:not|n't) fall/i.test(x[0]);
      const below = new RegExp(`^${BELOW}$`, 'i').test(x[1]);
      out.push({
        metric: m.id,
        side: below && !notFall ? 'below' : 'above',
        threshold: Number(x[2]) / (m.unit === 'pct' ? 100 : 1),
        text: x[0].trim(),
      });
      continue;
    }
    const t = q.match(new RegExp(String.raw`\b(?:${m.words})\s+${TREND}`, 'i'));
    if (t && free(t.index)) {
      taken.push([t.index, t.index + t[0].length]);
      out.push({
        metric: m.id,
        side: /fall|shrink/i.test(t[1]) ? 'falling' : 'rising',
        threshold: null,
        text: t[0].trim(),
      });
      continue;
    }
    if (m.id === 'fcf' && /cash flow (?:stays?|remains?|is) positive/i.test(q))
      out.push({
        metric: 'fcf',
        side: 'above',
        threshold: 0,
        text: 'free cash flow stays positive',
      });
  }
  return out;
}

/** Conditions worth watching for this company, set from its own latest figures. */
export function suggestConditions(b) {
  const out = [];
  const g = b.revenueGrowth[0]?.value;
  if (g > 0.02)
    out.push({
      metric: 'revenue_growth',
      side: 'above',
      threshold: Math.round((g / 2) * 100) / 100,
    });
  if (b.margin > 0.03)
    out.push({
      metric: 'operating_margin',
      side: 'above',
      threshold: Math.round(b.margin * 0.9 * 100) / 100,
    });
  if (b.fcf > 0 && b.dividends > 0)
    out.push({ metric: 'dividend_cover', side: 'above', threshold: 1 });
  else if (b.fcf > 0) out.push({ metric: 'fcf', side: 'above', threshold: 0 });
  if (ok(b.capex))
    out.push({
      metric: 'capex_share',
      side: 'below',
      threshold: Math.round((b.capex / b.revenue) * 1.25 * 100) / 100,
    });
  if (b.pe) out.push({ metric: 'pe', side: 'below', threshold: Math.round(b.pe * 1.25) });
  return out.slice(0, 5);
}

/** One condition against the record. */
export function testCondition(c, base) {
  const m = METRIC[c.metric];
  const [now, before] = m.read(base);
  const want =
    c.threshold == null
      ? `keeps ${c.side}`
      : `${c.side === 'above' ? 'at or above' : 'at or below'} ${say(m, c.threshold)}`;
  const done = (state, text) => ({
    ...c,
    label: `${m.label} ${want}`,
    state,
    status: CONDITION_STATES[state],
    text,
    value: now?.value ?? null,
    period: now?.end || null,
    panels: [...base.panels, ...(m.panels || [])],
  });
  if (!now || !ok(now.value))
    return done('insufficient', `${m.label} was not read for this answer.`);
  const at = `${say(m, now.value)}${now.end ? ` (to ${now.end})` : ''}`;
  if (c.threshold == null) {
    if (!before) return done('unresolved', `${at}. One period does not show a direction.`);
    const d = now.value - before.value;
    const flat = Math.abs(d) < m.near / 4;
    const right = c.side === 'rising' ? d > 0 : d < 0;
    const moved = m.unit === 'pct' ? points(d) : signed(d / Math.abs(before.value || 1));
    return done(
      flat ? 'unresolved' : right ? 'supported' : 'contradicted',
      `${at}, ${moved} from ${say(m, before.value)} the period before.`,
    );
  }
  const room = c.side === 'above' ? now.value - c.threshold : c.threshold - now.value;
  if (room >= 0)
    return done(
      room <= m.near ? 'approaching' : 'supported',
      `${at}. ${m.unit === 'pct' ? points(room).replace('+', '') : m.unit === 'times' ? `${room.toFixed(1)}x` : money(room)} of room.`,
    );
  const wasRight =
    before && (c.side === 'above' ? before.value >= c.threshold : before.value <= c.threshold);
  return done(
    before && !wasRight ? 'contradicted' : 'breached',
    `${at}, past the threshold${before ? `. The period before: ${say(m, before.value)}` : ''}.`,
  );
}

const ORDER = [
  'contradicted',
  'breached',
  'approaching',
  'unresolved',
  'insufficient',
  'supported',
];

export function thesisStudy(base, { question = '' } = {}) {
  const id = 'thesis_conditions';
  if (!base)
    return {
      id,
      title: 'What the view rests on',
      status: 'none',
      why: 'A year of reported results was not read.',
      entity: null,
    };
  const own = readConditions(question);
  const list = own.length ? own : suggestConditions(base);
  if (!list.length)
    return {
      id,
      title: 'What the view rests on',
      status: 'none',
      why: 'Too few figures were read to set a condition.',
      entity: base.ticker,
    };
  const rows = list
    .map((c) => testCondition(c, base))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const n = (s) => rows.filter((r) => s.includes(r.state)).length;
  const against = n(['contradicted', 'breached']);
  return {
    id,
    title: own.length ? 'Your conditions against the record' : 'Conditions worth watching',
    status: 'ok',
    entity: base.ticker,
    yours: own.length > 0,
    says: own.length
      ? `Of your ${rows.length === 1 ? 'one condition' : `${rows.length} conditions`}, ${n(['supported', 'approaching'])} hold on the latest figures${against ? ` and ${against} ${against === 1 ? 'does' : 'do'} not` : ''}.`
      : `You gave no conditions, so these ${rows.length} are suggestions set from ${base.name}’s own latest figures. ${against ? `${against} already fail.` : 'All hold today.'}`,
    horizon: 'the next report',
    assumptions: [],
    inputs: [],
    outputs: [],
    records: rows.map((r, i) => ({
      id: `${r.metric}_${i}`,
      label: r.label,
      text: r.text,
      status: r.status,
      state: r.state,
    })),
    conditions: rows,
    method: own.length
      ? 'Each condition is read from the question and compared with the latest reported period and the one before.'
      : 'Thresholds are set by one rule for every company: half of the latest growth, nine tenths of the margin, and a quarter above today’s spending and multiple.',
    version: THESIS_VERSION,
    limits: [
      ...(own.length
        ? []
        : ['These are analytical suggestions. They are not your view and are not saved as one.']),
      'A condition that holds does not make the investment a good one.',
      'The next quarterly report is the next time most of these can change.',
    ],
    panels: [...new Set(rows.flatMap((r) => r.panels))],
  };
}
