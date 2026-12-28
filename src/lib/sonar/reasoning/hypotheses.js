/**
 * Competing explanations and how the evidence bears on each (Phase V, Dec 28 2026).
 *
 * For a question about a cause, a risk or two figures that disagree, one explanation is not
 * enough: each candidate is written down with the way it would work, what would support it and
 * what would count against it, and is then tested on figures already calculated
 * (relationships.js) and events already read. The status follows from fixed rules:
 *
 *   supported              two or more findings for it, none against, nothing required missing
 *   partially_supported    something for it, with something against it or something not read
 *   contradicted           something against it and nothing for it
 *   unresolved             neither, or what it needs was not read
 *
 * "Supported" means the evidence is consistent with it. It never means the cause is proven, and
 * no number is put on how likely it is. A question that asks none of this gets none.
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
export const HYPOTHESES_VERSION = 'hypotheses-v1';
export const HYPOTHESIS_STATUS = {
  supported: 'Consistent with the evidence',
  partially_supported: 'Partly supported',
  contradicted: 'Evidence points against it',
  unresolved: 'Not settled',
};
const list = (x) => (Array.isArray(x) ? x : []);
const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const pct = (v) => `${(v * 100).toFixed(1)}%`;

const byReading =
  (id, supports, contradicts = []) =>
  ({ rel }) => {
    const r = rel(id);
    if (r?.status !== 'measured')
      return { missing: r?.why || 'a figure that was not read', of: id };
    const at = { text: r.says, from: id, panels: r.panels };
    if (supports.includes(r.reading)) return { for: at };
    if (contradicts.includes(r.reading)) return { against: at };
    return {};
  };
/* What the shares did beside the market over the move that was studied. */
const market = ({ panels, falling }) => {
  const c = panels.catalysts;
  const b = num(c?.benchmark?.return);
  const own = num(c?.return);
  if (b == null || own == null)
    return { missing: 'the market’s move over the same days', of: 'market' };
  const text = `The shares moved ${pct(own)} and the market ${pct(b)} over the same days.`;
  const at = { text, from: 'market', panels: ['catalysts'] };
  if (Math.sign(b) === (falling ? -1 : 1) && Math.abs(b) >= Math.abs(own) * 0.6) return { for: at };
  if (Math.abs(b) < Math.abs(own) * 0.3 || Math.sign(b) !== Math.sign(own)) return { against: at };
  return {};
};
/* An event dated inside the move with a reaction in its direction. Timing, not cause. */
const events =
  (kinds) =>
  ({ panels, falling }) => {
    const all = list(panels.catalysts?.catalysts);
    const hit = all.find(
      (c) =>
        (!kinds || kinds.test(`${c.type || ''} ${c.title || ''} ${c.event || ''}`)) &&
        (num(c.reaction) == null || Math.sign(num(c.reaction)) === (falling ? -1 : 1)),
    );
    if (hit)
      return {
        for: {
          text: `${hit.title || hit.event || 'A dated event'}${hit.date ? ` (${hit.date})` : ''} fell inside the move. That is timing and not proof of cause.`,
          from: 'event',
          panels: ['catalysts'],
        },
      };
    return panels.catalysts ? {} : { missing: 'dated events around the move', of: 'event' };
  };
const share = (panels, key) =>
  list(panels?.segments?.segments).sort((a, b) => b.share - a.share)[0]?.[key];

const H = (id, hypothesis, mechanism, x) => ({
  id,
  hypothesis,
  mechanism,
  tests: [],
  needs: [],
  ...x,
});
export const HYPOTHESES = [
  /* Why a price moved, or why it disagrees with results. */
  H(
    'margins_disappointed',
    'Profit per dollar of sales weakened',
    'Sales can grow while each sale earns less, and a share price follows expected profit.',
    {
      about: ['falling'],
      needs: ['revenue_vs_margin'],
      tests: [
        byReading('revenue_vs_margin', ['compressing', 'narrowing'], ['widening']),
        byReading('revenue_vs_operating_income', ['behind'], ['ahead']),
      ],
      limit: 'Reported margins look back. What investors expected is not read here.',
    },
  ),
  H(
    'spending_absorbed_cash',
    'Heavy capital spending reduced free cash',
    'Cash spent on long-lived assets is not available to shareholders until the assets earn it back.',
    {
      about: ['falling', 'risk'],
      needs: ['capex_vs_free_cash'],
      tests: [
        byReading('capex_vs_free_cash', ['squeezed'], ['absorbed']),
        byReading('capex_vs_operating_cash', ['rising', 'exceeds_cash'], ['falling']),
        byReading('capex_vs_later_revenue', ['not_yet']),
      ],
      limit: 'One or two fiscal years is short for assets that last many years.',
    },
  ),
  H(
    'price_led_expectations',
    'The price already assumed strong growth',
    'When a price pays for years of growth, good results can still be less than was assumed.',
    {
      about: ['falling', 'risk', 'expensive'],
      needs: ['multiple_vs_expected_growth'],
      tests: [byReading('multiple_vs_expected_growth', ['demanding', 'no_growth'], ['covered'])],
      limit: 'The multiple is today’s. The multiple before the move is not read in a standard run.',
    },
  ),
  H(
    'market_wide',
    'The whole market moved',
    'Shares often move with the market for reasons that have nothing to do with the company.',
    {
      about: ['falling', 'rising'],
      tests: [market],
      limit: 'The market is measured by one broad index fund.',
    },
  ),
  H(
    'company_event',
    'A dated company event changed views',
    'Results, guidance, agreements and officer changes give investors new information on a known day.',
    {
      about: ['falling', 'rising'],
      tests: [events(null)],
      limit: 'Daily closes only. Several things can happen on one day.',
    },
  ),
  H(
    'stronger_profit',
    'Profit per dollar of sales improved',
    'When profit grows faster than sales, each share is worth more for the same sales.',
    {
      about: ['rising'],
      needs: ['revenue_vs_margin'],
      tests: [
        byReading('revenue_vs_margin', ['widening'], ['compressing', 'narrowing']),
        byReading('revenue_vs_operating_income', ['ahead'], ['behind']),
      ],
      limit: 'Reported margins look back. What investors expected is not read here.',
    },
  ),
  /* What could go wrong. */
  H(
    'one_line_dependence',
    'Results depend on one line of business',
    'A setback in the largest segment cannot be made up elsewhere.',
    {
      about: ['risk'],
      needs: ['segment_vs_total'],
      tests: [
        ({ panels }) => {
          const s = num(share(panels, 'share'));
          if (s == null) return { missing: 'revenue by segment', of: 'segment_vs_total' };
          const at = {
            text: `${share(panels, 'segment')} is ${pct(s)} of segment revenue.`,
            from: 'segments',
            panels: ['segments'],
          };
          return s > 0.6 ? { for: at } : s < 0.4 ? { against: at } : {};
        },
      ],
      limit: 'Shares of revenue, not of profit.',
    },
  ),
  H(
    'trade_rules',
    'Trade rules could cut sales in one region',
    'Export limits stop sales that are otherwise wanted, and the revenue does not move elsewhere at once.',
    {
      about: ['risk'],
      needs: ['export_rules_vs_region'],
      tests: [byReading('export_rules_vs_region', ['large', 'moderate'])],
      limit: 'How much of the region’s revenue the rules cover is not known.',
    },
  ),
  H(
    'budget_dependence',
    'A cut in federal budgets would reach revenue',
    'Commitments made to the company fall when agencies are given less to spend.',
    {
      about: ['budget'],
      needs: ['obligations_vs_revenue', 'agency_concentration'],
      tests: [
        byReading('obligations_vs_revenue', ['large'], ['small']),
        byReading('agency_concentration', ['concentrated'], ['spread']),
      ],
      limit: 'Work already committed is paid over years, so a cut would show late.',
    },
  ),
];

const CAUSE =
  /\b(?:why|because|cause[sd]?|reasons?|explain\w*|what (?:drove|moved|is behind)|due to|despite|even though|although|while)\b/i;
const DOUBT =
  /\b(?:risks?|threat\w*|uncertain\w*|bear case|go wrong|danger\w*|vulnerab\w*|depend\w*|overpay\w*|too (?:high|expensive|optimistic)|justif\w+|priced in|pay(?:ing)? off|worth it|sustainab\w*)\b/i;

/** Which explanations a question calls for, or none. */
export function aboutOf({ question = '', objectives = [], relations = [], panels = {} }) {
  const about = new Set();
  const of = (id) => relations.find((r) => r.id === id && r.status === 'measured');
  const div = of('growth_vs_price');
  const move = num(panels.catalysts?.return) ?? num(div?.right?.value);
  const wantsCause =
    objectives[0] === 'price_move' || (CAUSE.test(question) && (div || panels.catalysts));
  if (wantsCause || div?.reading === 'diverging') {
    if (objectives.includes('price_move') || div?.reading === 'diverging')
      if (move != null && Math.abs(move) >= 0.01) about.add(move < 0 ? 'falling' : 'rising');
  }
  if (objectives.includes('company_risk')) about.add('risk');
  if (objectives.includes('valuation') && DOUBT.test(question)) about.add('expensive');
  if (objectives.includes('fundamentals') && DOUBT.test(question)) about.add('risk');
  if (
    objectives.includes('government_dependency') &&
    (DOUBT.test(question) || CAUSE.test(question))
  )
    about.add('budget');
  return about;
}

/** Relationship ids the explanations would need, so they are calculated or named as gaps. */
export const relationsFor = (about) => [
  ...new Set(HYPOTHESES.filter((h) => h.about.some((a) => about.has(a))).flatMap((h) => h.needs)),
];

/** @returns {Array} each explanation with its findings, what is missing and a status */
export function testHypotheses(about, { panels = {}, relations = [] } = {}) {
  if (!about.size) return [];
  const rel = (id) => relations.find((r) => r.id === id);
  const order = ['partially_supported', 'supported', 'contradicted', 'unresolved'];
  return HYPOTHESES.filter((h) => h.about.some((a) => about.has(a)))
    .map((h) => {
      const found = h.tests.map((t) => t({ rel, panels, falling: about.has('falling') }));
      const supporting = found.map((f) => f.for).filter(Boolean);
      const against = found.map((f) => f.against).filter(Boolean);
      const unavailable = [
        ...new Map(found.filter((f) => f.missing).map((f) => [f.missing, f])).values(),
      ];
      const missingNeed = h.needs.some((n) => unavailable.some((u) => u.of === n));
      const status =
        supporting.length >= 2 && !against.length && !missingNeed
          ? 'supported'
          : supporting.length
            ? 'partially_supported'
            : against.length
              ? 'contradicted'
              : 'unresolved';
      return {
        id: h.id,
        hypothesis: h.hypothesis,
        mechanism: h.mechanism,
        required: h.needs,
        supporting,
        against,
        unavailable: unavailable.map((u) => u.missing),
        limitation: h.limit,
        status,
      };
    })
    .sort(
      (a, b) =>
        Math.min(1, order.indexOf(a.status)) - Math.min(1, order.indexOf(b.status)) ||
        b.supporting.length - a.supporting.length ||
        order.indexOf(a.status) - order.indexOf(b.status),
    )
    .slice(0, 5);
}
