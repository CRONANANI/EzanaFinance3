/**
 * Sonar query-evidence-answer contract (P0, Nov 30 2026).
 *
 * Every Sonar route answers the question it was asked, from evidence that bears on that
 * question, or says plainly that it cannot. This module is the one place that decides:
 *
 *   questionContract(q)   what the question needs: its family, whether it is a computed
 *                         analysis (a screen, a comparison, a dependence read) that only the
 *                         Composer can answer, the conditions a screen must evaluate, and
 *                         whether official macro series are admissible at all
 *   admitEvidence(c, it)  splits retrieved items into used and rejected, with a reason for
 *                         every rejection (a macro series for a company screen is rejected)
 *   answerOutcome(...)    valid / partial / clarification / insufficient / mismatched; a
 *                         mismatched answer is never shown as a success
 *   normalizeScreenText   deterministic wording repair for the Compose suggestions ("chip
 *                         makers" -> semiconductor companies, "twenty five" -> 25, "funds
 *                         buying more" -> rising 13F holder count, not shares held)
 *
 * Root cause this closes: "increasing" contains "easing", so the macro router read a
 * company screen as a monetary-policy question and ranked national policy rates as the
 * answer; and an open question that named an industry shared one cache key with every
 * other question naming it. Both are fixed at the source (macro/catalog.js, macro/route.js,
 * canonical-ping.js); this contract is the guard that keeps any future misroute from
 * reaching the reader as an answer.
 *
 * Pure, deterministic, client-safe. No figures are produced here; the screen's values come
 * from the Composer's dataset reads (composer/analytics-server.js runScreen).
 */
import { canonicalIntent } from '@/lib/sonar/semantic/canonical-intent';
import { inferComposition } from '@/lib/sonar/composer/intents';
import { routeMacro, isMacroRelevant, isCompanyScreenText } from '@/lib/sonar/macro/route';

export const CONTRACT_VERSION = 'answer-contract-v1';

/** Families whose answer is a calculation over datasets, run by the Composer. */
export const COMPUTED_FAMILIES = {
  multi_stage_screen: 'financial-screen',
  company_comparison: 'company-comparison',
  government_contract_dependency: 'government-dependence',
};

export const OUTCOMES = ['valid', 'partial', 'clarification', 'insufficient', 'mismatched'];

/* ── wording repair ─────────────────────────────────────────────────────── */

const REWRITES = [
  [/\bchip ?makers?\b|\bchip (?:companies|stocks|firms)\b|\bsemis\b/gi, 'semiconductor companies'],
  [/\btwenty[- ]five\b/gi, '25'],
  [/\bthirty\b/gi, '30'],
  [/\bfifteen\b/gi, '15'],
  [/\bten\b(?=\s*(?:%|percent|per cent))/gi, '10'],
  [/(\d+(?:\.\d+)?)\s*(?:percent|per cent|pct)\b/gi, '$1%'],
  [/\b(?:over|more than|greater than|higher than|at least)\s+(?=\d)/gi, 'above '],
  [/\b(?:under|less than|lower than|below)\s+(?=\d)/gi, 'below '],
  [
    /\b(?:more|rising|growing|increasing) (?:funds|institutions|managers|hedge funds) (?:buying|holding|owning|piling in)(?: more)?\b|\bfunds (?:buying|piling in|adding)(?: more)?\b/gi,
    'increasing institutional ownership breadth',
  ],
];

/**
 * The question in the wording the Composer reads, with a note for every reading that
 * changes meaning, so the reader can see and undo it.
 */
export function normalizeScreenText(text = '') {
  let out = String(text || '');
  const notes = [];
  for (const [re, to] of REWRITES) {
    if (re.test(out)) {
      re.lastIndex = 0;
      if (/institutional ownership breadth/.test(to)) {
        notes.push(
          'Read "funds buying" as more 13F managers holding the stock (holder count), not more shares held.',
        );
      }
      out = out.replace(re, to);
    }
  }
  /* "margins" with no kind is read as operating margin, and said so. */
  if (
    /\bmargins?\b/i.test(out) &&
    !/\b(?:operating|gross|net|ebitda|profit)\s+margins?\b/i.test(out)
  ) {
    out = out.replace(/\bmargins?\b/i, (m) => `operating ${m}`);
    notes.push('Read "margins" as operating margin (operating income / revenue).');
  }
  out = out.replace(/\s{2,}/g, ' ').trim();
  return { text: out, changed: out !== String(text || '').trim(), notes };
}

/* ── the contract ───────────────────────────────────────────────────────── */

const UNIVERSE_LABEL = (id) => {
  if (!id) return null;
  const w = String(id).replace(/[-_]/g, ' ').replace(/s$/, '');
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} companies`;
};

/* Where a condition is first asked in the question, so conditions read in its order. */
function askedAt(q, label) {
  const lower = q.toLowerCase();
  const hits = String(label || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 4)
    .map((w) => lower.indexOf(w.slice(0, 6)))
    .filter((i) => i >= 0);
  return hits.length ? Math.min(...hits) : Number.MAX_SAFE_INTEGER;
}

/**
 * What the question needs. `computed` questions are answered by the Composer's calculation
 * (standard research); a Quick answer cannot evaluate them and says so instead of writing
 * from whatever retrieval returned.
 */
export function questionContract(question = '') {
  const raw = String(question || '').trim();
  const norm = normalizeScreenText(raw);
  const q = norm.text;
  let family = null;
  try {
    family = canonicalIntent(q)?.family || null;
  } catch {
    family = null;
  }
  let screen = null;
  if (family === 'multi_stage_screen' || isCompanyScreenText(q)) {
    try {
      const att = inferComposition(q).attachments.find((a) => a.capability === 'financial-screen');
      if (att) {
        const reqs = att.params?.requirements || [];
        screen = {
          universe: att.params?.sector || null,
          universeLabel: UNIVERSE_LABEL(att.params?.sector),
          conditions: reqs
            .filter((r) => r.kind === 'condition')
            .map((r) => ({
              id: r.id,
              label: r.label,
              metric: r.metric,
              op: r.op,
              value: r.value,
              resolution: r.resolution || 'exact',
              note: r.note || null,
            }))
            .sort((a, b) => askedAt(q, a.label) - askedAt(q, b.label)),
          unsupported: reqs.filter((r) => r.kind === 'unsupported').map((r) => r.label),
          status: att.status,
        };
        if (!family) family = 'multi_stage_screen';
      }
    } catch {
      screen = null;
    }
  }
  if (
    family === 'multi_stage_screen' &&
    !screen &&
    CORRELATION_RE.test(q) &&
    !isCompanyScreenText(q)
  )
    family = 'correlation';
  const capability = COMPUTED_FAMILIES[family] || null;
  let macroAdmissible = false;
  try {
    macroAdmissible = isMacroRelevant(routeMacro(q), { text: q });
  } catch {
    macroAdmissible = false;
  }
  return {
    version: CONTRACT_VERSION,
    question: raw,
    normalized: norm.changed ? q : null,
    readingNotes: norm.notes,
    family,
    computed: Boolean(capability),
    capability,
    screen,
    macroAdmissible,
    companyScreen: isCompanyScreenText(q),
    families: queryFamilies(raw, { canonical: family }),
  };
}

/* ── query families and their contracts (Sonar 6.7 stabilization, Nov 30 2026) ───────
   Deterministic, multi-label: a question can belong to several families, and none of its
   requirements is dropped by forcing one label. Each family's contract names the corpora
   whose evidence may support it, the dashboard cards it requires and recommends, and the
   cards it disallows. Retrieval admission uses the union of the question's families;
   echo and the reader's own research notes are always admissible. */

/* Co-movement of prices or returns, a quantitative-relationship question (benchmark 02). */
export const CORRELATION_RE =
  /\b(correlat\w*|mov(?:e|es|ed|ing) together|moved (?:most )?alike|co-?mov\w*|tracked each other|in lockstep|decoupl\w*)\b/i;

const FAMILY_CUES = [
  ['correlation', CORRELATION_RE],
  [
    'valuation',
    /\b(dcf|discounted cash|intrinsic|valuations?|fair value|price target|undervalued|overvalued|wacc|terminal value)\b/i,
  ],
  [
    'technical',
    /\b(technical(?:ly)?|rsi|macd|moving averages?|support|resistance|chart pattern|momentum|overbought|oversold|candlestick)\b|\b(?:the|its|price|stock|share price|\w+['’]s)\s+chart\s+(?:saying|say|says|show|shows|showing|tell|tells|telling|look|looks|looking|now)\b|\bchart (?:read|setup|pattern)s?\b/i,
  ],
  ['ownership', /\b(institutional|13f|hedge funds?|fund managers?|holders?|who owns|ownership)\b/i],
  ['comparison', /\b(compare|comparison|versus|vs\.?|relative to|against (?:its )?peers)\b/i],
  [
    'government',
    /\b(government contracts?|federal contracts?|contract awards?|usaspending|dependen\w* on (?:the )?government|department of defense|\bdod\b|agenc(?:y|ies))\b/i,
  ],
  ['lobbying', /\b(lobby\w*|ld-?2|political influence)\b/i],
  [
    'politician_trading',
    /\b(congress\w*|senators?|representatives?|politicians?|members of congress|stock act|pelosi)\b/i,
  ],
  [
    'supply_chain',
    /\b(supply chains?|suppliers?|customers? concentration|sourcing|single[- ]source)\b/i,
  ],
  [
    'geopolitical',
    /\b(geopolitic\w*|sanctions?|taiwan strait|export controls?|tariffs?|war|conflict|invasion)\b/i,
  ],
  [
    'macro',
    /\b(interest rates?|policy rates?|central banks?|monetary policy|inflation|\bcpi\b|\bgdp\b|recession|exchange rates?|currenc\w*|yield curve|\bfed\b|federal reserve)\b/i,
  ],
  [
    'leadership',
    /\b(ceo|cfo|succession|successor|leadership|executives?|board of directors|management team)\b/i,
  ],
  [
    'industry',
    /\b(industry|industries|sector landscape|market structure|competitive landscape|value chain|layout of)\b/i,
  ],
];

const FROM_CANONICAL = {
  multi_stage_screen: 'screen',
  company_comparison: 'comparison',
  portfolio_comparison: 'comparison',
  government_contract_dependency: 'government',
  fundamental_analysis: 'valuation',
  currency_pressure: 'macro',
};

const ALWAYS = ['echo', 'research_notes'];
export const FAMILY_CONTRACTS = {
  screen: {
    corpora: [],
    required: [
      'kpis',
      'desk_summary',
      'ranked_measure',
      'funnel',
      'results_table',
      'checks',
      'coverage',
      'followups',
    ],
    recommended: ['breadth_flows', 'condition_scatter'],
    disallowed: ['macro_series', 'generic_dataset_cards'],
  },
  correlation: {
    corpora: ['markets'],
    required: ['kpis', 'desk_summary', 'correlation_matrix', 'relationship_scatter', 'followups'],
    recommended: ['scope_panel', 'return_comparison', 'rebased_lines', 'pair_ranking'],
    disallowed: ['screen_funnel', 'macro_series'],
  },
  valuation: {
    corpora: [],
    required: ['kpis', 'desk_summary', 'fcf_history', 'assumptions', 'methodology', 'followups'],
    recommended: [
      'capex_intensity',
      'sensitivity',
      'scenarios',
      'valuation_bridge',
      'terminal_value',
    ],
    disallowed: ['macro_series'],
  },
  technical: {
    corpora: [],
    required: ['desk_summary', 'price_chart', 'indicators', 'methodology', 'followups'],
    recommended: ['volume', 'support_resistance'],
    disallowed: ['macro_series', 'synthetic_ohlc'],
  },
  ownership: {
    corpora: [],
    required: ['kpis', 'desk_summary', 'holder_trend', 'top_holders', 'methodology', 'followups'],
    recommended: ['position_changes', 'concentration'],
    disallowed: ['macro_series'],
  },
  comparison: {
    corpora: ['contracts', 'congress', 'lobbying'],
    required: [
      'kpis',
      'desk_summary',
      'ranked_measure',
      'comparison_table',
      'methodology',
      'followups',
    ],
    recommended: ['deltas'],
    disallowed: [],
  },
  government: {
    corpora: ['contracts', 'lobbying', 'congress'],
    required: [
      'kpis',
      'desk_summary',
      'obligations_trend',
      'agency_concentration',
      'coverage',
      'followups',
    ],
    recommended: ['revenue_context'],
    disallowed: ['obligations_as_revenue'],
  },
  lobbying: {
    corpora: ['lobbying', 'congress', 'contracts'],
    required: ['kpis', 'desk_summary', 'spend_trend', 'filings', 'coverage', 'followups'],
    recommended: ['issue_concentration', 'cross_dataset'],
    disallowed: [],
  },
  politician_trading: {
    corpora: ['congress', 'lobbying', 'contracts'],
    required: [
      'kpis',
      'desk_summary',
      'transaction_timeline',
      'issuer_ranking',
      'coverage',
      'followups',
    ],
    recommended: ['cross_dataset'],
    disallowed: ['exact_trade_size_from_ranges'],
  },
  supply_chain: {
    corpora: ['contracts', 'sanctions', 'macro', 'markets'],
    required: ['desk_summary', 'exposure', 'coverage', 'followups'],
    recommended: ['geography', 'concentration', 'monitoring'],
    disallowed: [],
  },
  geopolitical: {
    corpora: ['sanctions', 'macro', 'markets', 'contracts'],
    required: ['desk_summary', 'exposure', 'events', 'coverage', 'followups'],
    recommended: ['geography', 'scenarios'],
    disallowed: [],
  },
  macro: {
    corpora: ['macro', 'markets', 'sanctions'],
    required: ['kpis', 'desk_summary', 'series', 'methodology', 'followups'],
    recommended: ['country_comparison', 'drivers'],
    disallowed: [],
  },
  leadership: {
    corpora: [],
    required: ['desk_summary', 'events', 'followups'],
    recommended: ['timeline'],
    disallowed: ['macro_series'],
  },
  industry: {
    corpora: ['contracts', 'congress', 'lobbying'],
    required: ['desk_summary', 'composition', 'followups'],
    recommended: ['ranking', 'geography'],
    disallowed: [],
  },
  cross_dataset: {
    corpora: ['contracts', 'congress', 'lobbying', 'sanctions', 'markets', 'macro'],
    required: ['desk_summary', 'relationship_view', 'coverage', 'followups'],
    recommended: [],
    disallowed: [],
  },
};

/** The question's families, most specific first (deterministic, multi-label). */
export function queryFamilies(question = '', { canonical = null } = {}) {
  const q = normalizeScreenText(String(question || '')).text;
  const out = [];
  const add = (f) => {
    if (f && !out.includes(f)) out.push(f);
  };
  let fam = canonical;
  if (fam == null) {
    try {
      fam = canonicalIntent(q)?.family || null;
    } catch {
      fam = null;
    }
  }
  /* A co-movement question the canonical intent reads as a screen is not a screen unless it
     also screens companies on a measure. */
  const corrNotScreen =
    CORRELATION_RE.test(q) && fam === 'multi_stage_screen' && !isCompanyScreenText(q);
  if (!corrNotScreen) add(FROM_CANONICAL[fam]);
  if (
    isCompanyScreenText(q) &&
    /\b(above|below|over|under|more than|less than|at least)\s+\$?\d|\b(increasing|decreasing|rising|falling)\b/i.test(
      q,
    )
  )
    add('screen');
  for (const [f, re] of FAMILY_CUES) if (re.test(q)) add(f);
  /* A company screen names "ownership" or "margins" as conditions, not as its own family;
     macro words in a company screen are only a family when the macro router agrees. */
  if (out.includes('macro')) {
    let ok = true;
    try {
      ok = isMacroRelevant(routeMacro(q), { text: q });
    } catch {
      ok = true;
    }
    if (!ok) out.splice(out.indexOf('macro'), 1);
  }
  const datasets = ['government', 'lobbying', 'politician_trading', 'ownership'].filter((f) =>
    out.includes(f),
  );
  if (datasets.length >= 2) add('cross_dataset');
  return out;
}

/** Corpora a set of families admits (null: no family, every corpus is admissible). */
export function admissibleCorpora(families = []) {
  if (!families.length) return null;
  return new Set([...ALWAYS, ...families.flatMap((f) => FAMILY_CONTRACTS[f]?.corpora || [])]);
}

/* ── evidence admission ─────────────────────────────────────────────────── */

/**
 * Split retrieved items into used and rejected. A rejected item is never cited, ranked as a
 * top match or written from; it is listed with its reason so the reader can audit it.
 */
export function admitEvidence(contract, items = []) {
  const used = [];
  const rejected = [];
  const allowed = admissibleCorpora(contract?.families || []);
  for (const it of items || []) {
    if (it?.corpus === 'macro' && contract && !contract.macroAdmissible) {
      rejected.push({ item: it, reason: 'macro_not_asked' });
      continue;
    }
    if (
      allowed &&
      it?.corpus &&
      !allowed.has(it.corpus) &&
      !(it.corpus === 'macro' && contract?.macroAdmissible)
    ) {
      rejected.push({ item: it, reason: 'outside_contract' });
      continue;
    }
    used.push(it);
  }
  return { used, rejected };
}

export const REJECTION_TEXT = {
  outside_contract:
    'Not used: this dataset does not bear on the kind of question asked (its answer contract).',
  macro_not_asked:
    'An official macro series, not used: the question asks about companies, not a country or the economy.',
};

/* ── answer outcome ─────────────────────────────────────────────────────── */

/**
 * The outcome a route shows. `answer` is the written answer (or null); `used` the admitted
 * evidence; `computedRows` the count of rows a Composer calculation produced (0 when none
 * ran). A mismatched or insufficient outcome is shown as such, never as an answer.
 */
export function answerOutcome({
  contract,
  answer = null,
  used = [],
  rejected = [],
  computedRows = 0,
} = {}) {
  if (!contract) return { outcome: answer ? 'valid' : 'insufficient', reasons: [] };
  const reasons = [];
  if (contract.computed && contract.screen?.status === 'conditional') {
    return { outcome: 'clarification', reasons: ['The screen needs a value before it can run.'] };
  }
  if (contract.computed && !computedRows) {
    reasons.push(
      `This question is a ${contract.capability === 'financial-screen' ? 'screen' : 'calculation'} over filed figures. It is answered by running it, not from retrieved passages.`,
    );
    return { outcome: answer && used.length ? 'mismatched' : 'insufficient', reasons };
  }
  if (answer && !used.length && rejected.length) {
    reasons.push('Every passage retrieved was off-topic for this question.');
    return { outcome: 'mismatched', reasons };
  }
  if (!answer) return { outcome: 'insufficient', reasons };
  const partial = (contract.screen?.conditions || []).some((c) => c.resolution === 'proxy');
  return { outcome: partial ? 'partial' : 'valid', reasons };
}

/**
 * Deterministic next steps for a contract, in the order a reader would take them. Each is
 * an action the shell can run, never a decorative suggestion.
 */
export function contractNextSteps(contract) {
  if (!contract) return [];
  const out = [];
  if (contract.computed) {
    out.push({
      id: 'run-computed',
      label:
        contract.capability === 'financial-screen'
          ? 'Run the screen as research'
          : 'Run the calculation as research',
      action: 'standard',
    });
  }
  if (contract.normalized) {
    out.push({
      id: 'use-reading',
      label: `Ask it as: ${contract.normalized}`,
      action: 'rephrase',
      query: contract.normalized,
    });
  }
  if (contract.screen?.universeLabel) {
    out.push({
      id: 'universe',
      label: `See the ${contract.screen.universeLabel.toLowerCase()} universe`,
      action: 'ping',
      query: `${contract.screen.universeLabel} list`,
    });
  }
  return out;
}

/**
 * The Compose dropdown's suggested Subject and Instruction for a question (deterministic).
 * null when the question is not a screen.
 */
export function composeSuggestion(question = '') {
  const c = questionContract(question);
  if (!c.screen) return null;
  const conds = c.screen.conditions.map((x) => x.label.replace(/^./, (m) => m.toLowerCase()));
  const instruction = conds.length
    ? `Screen for ${conds.join(' and ')}.`
    : 'Screen the universe on the measures in the question.';
  return {
    subject: c.screen.universeLabel || 'Companies named in the question',
    instruction,
    notes: [...c.readingNotes, ...c.screen.conditions.filter((x) => x.note).map((x) => x.note)],
    unsupported: c.screen.unsupported,
    normalized: c.normalized,
  };
}
