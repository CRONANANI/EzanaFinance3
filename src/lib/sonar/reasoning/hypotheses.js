/**
 * Competing explanations and how the evidence bears on each (Phase V, Dec 28 2026).
 *
 * For a question about a cause, a risk or two figures that disagree, one explanation is not
 * enough: each candidate is written down with the way it would work, what it assumes, what would
 * support it and what would count against it, and is then tested on figures already calculated
 * (relationships.js) and events already read.
 *
 * Each finding has a grade (Phase V-B):
 *   direct     bears on the claim itself: a dated event with a reaction beyond the market's, when the
 *              question is why a price moved; the exposure itself, when the question is a risk
 *   indirect   a related figure moved the way the explanation expects. Much else moves it too
 * A difference too small to matter is set aside and named, and counts for nothing.
 *
 * The status follows from fixed rules:
 *   supported              two findings from different records, one of them direct, none against, and
 *                          nothing it needs missing
 *   partially_supported    something for it, and less than that
 *   contradicted           something against it and nothing for it
 *   unresolved             neither, or what it needs was not read
 *
 * So one figure that moved the expected way never makes an explanation more than partly supported.
 * "Supported" means the evidence is consistent with it. It never means the cause is proven, and
 * no number is put on how likely it is. A question that asks none of this gets none.
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
export const HYPOTHESES_VERSION = 'hypotheses-v2';
export const HYPOTHESIS_STATUS = {
  supported: 'Consistent with the evidence',
  partially_supported: 'Partly supported',
  contradicted: 'Evidence points against it',
  unresolved: 'Not settled',
};
const list = (x) => (Array.isArray(x) ? x : []);
const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const pct = (v) => `${(v * 100).toFixed(1)}%`;

/* `direct` names the questions this figure answers by itself. */
const byReading =
  (id, supports, contradicts = [], { direct = [] } = {}) =>
  ({ rel, about }) => {
    const r = rel(id);
    if (r?.status !== 'measured')
      return { missing: r?.why || 'a figure that was not read', of: id };
    const for_ = supports.includes(r.reading);
    if (!for_ && !contradicts.includes(r.reading)) return {};
    if (r.material === false) return { small: r.says };
    const at = {
      text: r.says,
      from: id,
      panels: r.panels,
      period: r.right?.period || r.left?.period || null,
      grade: direct.some((d) => about.has(d)) ? 'direct' : 'indirect',
    };
    return for_ ? { for: at } : { against: at };
  };
/* What the shares did beside the market over the move that was studied. */
const market = ({ panels, falling }) => {
  const c = panels.catalysts;
  const b = num(c?.benchmark?.return);
  const own = num(c?.return);
  if (b == null || own == null)
    return { missing: 'the market’s move over the same days', of: 'market' };
  const at = {
    text: `The shares moved ${pct(own)} and the market ${pct(b)} over the same days.`,
    from: 'market',
    panels: ['catalysts'],
    period: c.window ? `${c.window.from} to ${c.window.to}` : null,
    grade: 'direct',
  };
  if (Math.sign(b) === (falling ? -1 : 1) && Math.abs(b) >= Math.abs(own) * 0.6) return { for: at };
  if (Math.abs(b) < Math.abs(own) * 0.3 || Math.sign(b) !== Math.sign(own)) return { against: at };
  return {};
};
/* An event dated inside the move with a reaction in its direction. Timing, not cause. */
const events =
  (kinds = null) =>
  ({ panels, falling }) => {
    const hit = list(panels.catalysts?.catalysts).find(
      (c) =>
        (!kinds || kinds.test(`${c.kind || ''} ${c.title || ''}`)) &&
        (num(c.reaction) == null || Math.sign(num(c.reaction)) === (falling ? -1 : 1)),
    );
    if (!hit)
      return panels.catalysts ? {} : { missing: 'dated events around the move', of: 'event' };
    /* Beyond the market's own move that day, or it is only a date. */
    const own = num(hit.abnormal);
    return {
      for: {
        text: `${hit.title || 'A dated event'}${hit.date ? ` (${hit.date})` : ''} fell inside the move${own != null ? `, with the shares ${pct(own)} apart from the market` : ''}. That is timing and not proof of cause.`,
        from: 'event',
        panels: ['catalysts'],
        period: hit.date || null,
        grade: own != null && Math.abs(own) >= 0.012 && hit.kind !== 'news' ? 'direct' : 'indirect',
      },
    };
  };
/* The company's own outlook raised or lowered while the shares moved (Phase VI-B). A date and a direction. */
const near = (a, b, n) => Math.abs(Date.parse(a) - Date.parse(b)) <= n * 864e5;
const outlook = ({ panels, falling }) => {
  const h = list(panels.guidance?.history);
  if (!h.length) return { missing: 'numerical guidance from the company', of: 'guidance' };
  const w = panels.catalysts?.window || panels.performance?.window || null;
  const during = h.filter((g) =>
    w?.from && w?.to
      ? g.publishedAt >= w.from.slice(0, 10) &&
        Date.parse(g.publishedAt) <= Date.parse(w.to) + 864e5
      : near(g.publishedAt, new Date(), 365),
  );
  const at = (status) => during.find((g) => g.status === status && g.before);
  const down = at('lowered') || during.find((g) => g.status === 'withdrawn');
  const up = at('raised');
  if (!down === !up) return {};
  const g = down || up;
  const move = list(panels.catalysts?.catalysts).find(
    (c) => c.date && near(c.date, g.publishedAt, 2) && Math.abs(num(c.abnormal) ?? 0) >= 0.012,
  );
  const finding = {
    text: `The company ${g.status} its own ${String(g.metric).replace(/_/g, ' ')} outlook${g.period ? ` for ${g.period}` : ''} on ${g.publishedAt}.`,
    from: 'guidance',
    panels: ['guidance'],
    period: g.publishedAt,
    grade: move ? 'direct' : 'indirect',
  };
  return Boolean(down) === falling ? { for: finding } : { against: finding };
};
const largest = (panels) =>
  [...list(panels?.segments?.segments)].sort((a, b) => b.share - a.share)[0] || null;
const RESULTS = /earnings|results|guidance|outlook/i;

const H = (id, hypothesis, mechanism, x) => ({
  id,
  hypothesis,
  mechanism,
  assumes: [],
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
      assumes: ['Investors had expected margins to hold', 'The change is not a one-time cost'],
      needs: ['revenue_vs_margin'],
      tests: [
        byReading('revenue_vs_margin', ['compressing', 'narrowing'], ['widening']),
        byReading('revenue_vs_operating_income', ['behind'], ['ahead']),
        events(RESULTS),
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
      assumes: ['The spending does not earn its cost back soon'],
      needs: ['capex_vs_free_cash'],
      tests: [
        byReading('capex_vs_free_cash', ['squeezed'], ['absorbed'], { direct: ['risk'] }),
        byReading('capex_vs_operating_cash', ['rising', 'exceeds_cash'], ['falling']),
        byReading('capex_vs_later_revenue', ['not_yet']),
        ({ about, ...x }) => (about.has('falling') ? events(RESULTS)(x) : {}),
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
      assumes: ['The price followed expected earnings and not only the market'],
      needs: ['multiple_vs_expected_growth'],
      tests: [
        /* A multiple that fell while earnings did not is what this looks like in the price itself. */
        ({ about, rel, ...x }) =>
          about.has('falling')
            ? byReading('price_made_of', ['multiple_fell'], ['earnings_led'], {
                direct: ['falling'],
              })({ about, rel, ...x })
            : {},
        byReading('multiple_vs_expected_growth', ['demanding', 'no_growth'], ['covered'], {
          direct: ['risk', 'expensive'],
        }),
        byReading('valuation_vs_history', ['above'], ['below'], { direct: ['risk', 'expensive'] }),
        byReading('free_cash_yield', ['low', 'negative'], ['high']),
      ],
      limit:
        'The forecasts are today’s. What was expected before the move is not in the data, so they are not used to explain it.',
    },
  ),
  H(
    'earnings_fell',
    'Earnings themselves fell',
    'A share is a claim on earnings, so lower earnings are worth less at the same multiple.',
    {
      about: ['falling'],
      needs: ['price_made_of'],
      tests: [
        ({ rel }) => {
          const r = rel('price_made_of');
          if (r?.status !== 'measured')
            return { missing: r?.why || 'trailing earnings at both dates', of: 'price_made_of' };
          const at = {
            text: `Trailing earnings a share changed ${r.left.text} between the two dates.`,
            from: 'price_made_of',
            panels: r.panels,
            period: r.right.period,
            grade: 'direct',
          };
          if (r.left.value < -0.02) return { for: at };
          return r.left.value > 0.02 ? { against: at } : {};
        },
        byReading('revenue_vs_operating_income', ['behind'], ['ahead']),
      ],
      limit: 'Reported earnings only. One-time items are not taken out.',
    },
  ),
  H(
    'debt_weighed',
    'Debt weighs on the shares',
    'Lenders are paid first, so a company with much debt gives shareholders less room when results or rates turn.',
    {
      about: ['falling', 'risk'],
      assumes: ['Debt has to be renewed at a cost the business feels'],
      needs: ['debt_vs_operating_cash'],
      tests: [
        byReading('debt_vs_operating_cash', ['heavy'], ['light'], { direct: ['risk'] }),
        byReading('capex_vs_operating_cash', ['exceeds_cash']),
      ],
      limit: 'When the debt falls due and at what rate is not read.',
    },
  ),
  H(
    'market_wide',
    'The whole market moved',
    'Shares often move with the market for reasons that have nothing to do with the company.',
    {
      about: ['falling', 'rising'],
      tests: [market],
      limit: 'The market is measured by one broad index fund. The company’s own sector is not.',
    },
  ),
  H(
    'company_event',
    'A dated company event changed views',
    'Results, guidance, agreements and officer changes give investors new information on a known day.',
    {
      about: ['falling', 'rising'],
      tests: [events()],
      limit: 'Daily closes only. Several things can happen on one day.',
    },
  ),
  H(
    'outlook_changed',
    'The company changed its own outlook',
    'New figures from the company change what the coming years are expected to earn.',
    {
      about: ['falling', 'rising'],
      /* Asked only where guidance was looked for. */
      when: (panels) => Boolean(panels.guidance),
      assumes: ['Investors had relied on the earlier figures'],
      tests: [outlook, events(RESULTS)],
      limit: 'Only figures in results releases. Whether analysts expected them is not read.',
    },
  ),
  H(
    'stronger_profit',
    'Profit per dollar of sales improved',
    'When profit grows faster than sales, each share is worth more for the same sales.',
    {
      about: ['rising'],
      assumes: ['Investors had not expected it already'],
      needs: ['revenue_vs_margin'],
      tests: [
        byReading('revenue_vs_margin', ['widening'], ['compressing', 'narrowing']),
        byReading('revenue_vs_operating_income', ['ahead'], ['behind']),
        events(RESULTS),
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
          const s = largest(panels);
          if (num(s?.share) == null)
            return { missing: 'revenue by segment', of: 'segment_vs_total' };
          const at = {
            text: `${s.segment} is ${pct(s.share)} of segment revenue.`,
            from: 'segments',
            panels: ['segments'],
            period: panels.segments.date || null,
            grade: 'direct',
          };
          return s.share > 0.6 ? { for: at } : s.share < 0.4 ? { against: at } : {};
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
      assumes: ['The rules cover what the company sells there'],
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
      assumes: ['A cut reaches the programs this company works on'],
      needs: ['obligations_vs_revenue', 'agency_concentration'],
      tests: [
        /* The company's own figure is the measure. Contract totals only show scale. */
        byReading('government_revenue_reported', ['large'], ['small'], { direct: ['budget'] }),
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

const asked = (about) => HYPOTHESES.filter((h) => h.about.some((a) => about.has(a)));
/** Relationship ids the explanations would need, so they are calculated or named as gaps. */
export const relationsFor = (about) => [
  ...new Set([
    ...asked(about).flatMap((h) => h.needs),
    ...(about.has('falling') || about.has('rising') ? ['price_made_of'] : []),
    ...(about.has('budget') ? ['government_revenue_reported'] : []),
  ]),
];

/** @returns {Array} each explanation with its findings, what is missing and a status */
export function testHypotheses(about, { panels = {}, relations = [] } = {}) {
  if (!about.size) return [];
  const rel = (id) => relations.find((r) => r.id === id);
  const order = ['partially_supported', 'supported', 'contradicted', 'unresolved'];
  const done = asked(about)
    .filter((h) => !h.when || h.when(panels))
    .map((h) => {
      const found = h.tests.map((t) => t({ rel, panels, about, falling: about.has('falling') }));
      const supporting = found.map((f) => f.for).filter(Boolean);
      const against = found.map((f) => f.against).filter(Boolean);
      const unavailable = [
        ...new Map(found.filter((f) => f.missing).map((f) => [f.missing, f])).values(),
      ];
      const missingNeed = h.needs.some((n) => unavailable.some((u) => u.of === n));
      /* Two readings of one record are one finding. */
      const records = new Set(supporting.map((f) => f.from));
      const status =
        records.size >= 2 &&
        supporting.some((f) => f.grade === 'direct') &&
        !against.length &&
        !missingNeed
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
        assumptions: h.assumes,
        required: h.needs,
        supporting,
        against,
        unavailable: unavailable.map((u) => u.missing),
        immaterial: found.map((f) => f.small).filter(Boolean),
        limitation: h.limit,
        status,
      };
    });
  return done
    .map((h) => ({
      ...h,
      /* What else the evidence is consistent with. */
      alternatives: done
        .filter((x) => x.id !== h.id && x.supporting.length)
        .map((x) => x.hypothesis),
    }))
    .sort(
      (a, b) =>
        Math.min(1, order.indexOf(a.status)) - Math.min(1, order.indexOf(b.status)) ||
        b.supporting.length - a.supporting.length ||
        order.indexOf(a.status) - order.indexOf(b.status),
    )
    .slice(0, 7);
}
