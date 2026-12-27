/**
 * What the reader wants, what they want to keep, and what they do not want (Dec 27 2026).
 *
 * "My portfolio moves like SPY, but I want less downside risk" is an observation plus one
 * goal; "diversify without giving up my technology exposure" is a goal plus a constraint.
 * Goals are kept apart because they are not interchangeable: a change that lowers volatility
 * can raise correlation with the index. Nothing is inferred that the words do not say.
 *
 * Pure, deterministic, client-safe.
 */
import { SECTOR_WORDS } from './vocabulary.js';

/** id: [label, the figure that measures it (lower is better unless noted), pattern] */
export const GOALS = {
  correlation: {
    label: 'move less like the benchmark',
    metric: 'correlation',
    re: /\b((moves?|moving|behaves?) (just |almost |exactly )?like|less (like|correlated|tied)|lower\w* (the )?(benchmark )?correlation|mirror\w*|independent of the (market|index)|move differently|track\w* (it )?less)\b/i,
  },
  volatility: {
    label: 'swing less',
    metric: 'volatility',
    re: /\b(volatil\w+|smoother|steadier|calmer|swings?|lower[- ]risk|less risk(y)?|defensive)\b/i,
  },
  drawdown: {
    label: 'fall less in a sell-off',
    metric: 'maxDrawdown',
    re: /\b(downside|draw-?downs?|losses|sell-?offs?|crash(es)?|fall less|lose less)\b/i,
  },
  beta: {
    label: 'be less sensitive to the market',
    metric: 'beta',
    re: /\b(beta|market sensitivity)\b/i,
  },
  position: {
    label: 'rely less on one company',
    metric: 'largest',
    re: /\b(single[- ](stock|company|name)|one (stock|company|position)|largest (position|holding)|position (size|concentration))\b/i,
  },
  sector: {
    label: 'rely less on one sector',
    metric: 'topSector',
    re: /\b(sector concentration|one (sector|industry)|too much \w+ exposure|sector exposure)\b/i,
  },
  geography: {
    label: 'reach other economies',
    metric: null,
    re: /\b(international\w*|abroad|overseas|global\w*|geograph\w*|foreign|emerging|developed markets|outside the (us|u\.s\.|united states))\b/i,
  },
  assets: {
    label: 'add other asset classes',
    metric: null,
    re: /\b(asset[- ]class\w*|bonds?|fixed income|commodit\w+|gold|real estate|reits?|alternatives?|multi-asset)\b/i,
  },
  income: {
    label: 'earn income',
    metric: null,
    re: /\b(income|dividends?|yield)\b/i,
  },
  preservation: {
    label: 'protect capital',
    metric: 'maxDrawdown',
    re: /\b(capital preservation|preserv\w+ (my )?(capital|money|wealth)|protect (my )?(capital|money|savings|wealth))\b/i,
  },
  distinct: {
    label: 'own genuinely different economic exposures',
    metric: 'independence',
    re: /\b(different (economic|kinds? of|sources?)|economic exposures?|independent (risks?|sources?|bets)|truly divers\w+|uncorrelated|unrelated)\b/i,
  },
};

const KEEP =
  /\b(?:without (?:giving up|losing|reducing|selling|cutting|sacrificing|touching|leaving)|while (?:still )?(?:maintaining|keeping|preserving|retaining|holding(?: on to)?)|(?:but|and) (?:still )?(?:keep|maintain|preserve|retain|hold on to)|still (?:keep|maintain|hold|have)|(?:keep|maintain|preserve|retain)(?:ing)?)\s+(?:(?:my|our|the|a|an|its|some|most of|that)\s+)*(.{3,60}?)(?=[,.;?!]|$|\b(?:but|while|without|and then)\b)/gi;
const AVOID =
  /\b(?:without (?:holding|adding|buying|using|owning|having|moving (?:in)?to|going (?:in)?to|raising)|(?:do not|don['’]t|not) want(?: to (?:hold|own|add|buy))?|(?:avoid(?:ing)?|exclud(?:e|ing)|no more|not using|no))\s+(?:(?:too much|much|more|any|a lot of|my|the)\s+)*(.{3,50}?)(?=[,.;?!]|$|\b(?:but|while|without|and)\b)/gi;
/* What follows "I want" is the goal; what came before it is what the reader observed. */
const WANT =
  /\b(?:i|we)(?:['’]d| would)? (?:want|need|like|prefer|am looking for|are looking for)\b|\bi['’]m looking for\b|\b(?:my|our) goal is\b|\bcan (?:i|we|you)\b|\bhow (?:can|could|do|should|would) (?:i|we)\b/i;

const AVOIDABLE = [
  ['cash', /\bcash\b/i],
  ['bonds', /\b(bonds?|fixed income|treasur\w+)\b/i],
  ['commodities', /\b(commodit\w+|gold|oil)\b/i],
  ['international', /\b(international|foreign|overseas|emerging)\b/i],
  ['funds', /\b(etfs?|funds?)\b/i],
  ['selling', /\bsell\w*\b/i],
];

function readKeep(text, { tickers, names }) {
  const sector = SECTOR_WORDS.find(([re]) => re.test(text))?.[1];
  const ticker = findTicker(text, { tickers, names });
  if (ticker) return { kind: 'ticker', value: ticker, label: `your ${ticker} position` };
  if (/\bgrowth\b/i.test(text)) return { kind: 'growth', value: 'growth', label: 'a growth tilt' };
  if (/\b(income|dividends?|yield)\b/i.test(text))
    return { kind: 'income', value: 'income', label: 'dividend income' };
  if (/\bthes[ie]s|conviction\b/i.test(text))
    return { kind: 'thesis', value: 'thesis', label: 'your investment thesis' };
  if (sector) return { kind: 'sector', value: sector, label: `${sector} exposure` };
  if (/\b(equit\w+|stocks|shares)\b/i.test(text))
    return { kind: 'equity', value: 'equity', label: 'an all-equity approach' };
  return null;
}

/** A held ticker, or a holding named by the first word of its company name. */
export function findTicker(text, { tickers = [], names = {} } = {}) {
  const q = String(text || '');
  return (
    tickers.find((t) => new RegExp(`(^|[^A-Za-z])${t.replace('.', '\\.')}([^A-Za-z]|$)`).test(q)) ||
    tickers.find((t) => {
      const first = String(names[t] || '')
        .split(/[\s,.]+/)[0]
        .replace(/[^A-Za-z]/g, '');
      return first.length > 3 && new RegExp(`\\b${first}\\b`, 'i').test(q);
    }) ||
    null
  );
}

const uniqBy = (xs, key) => [...new Map(xs.map((x) => [key(x), x])).values()];

/**
 * @param {string} question
 * @param {{ tickers?: string[], names?: Record<string,string>, previous?: object|null }} opts
 *   previous: the objectives the last portfolio answer used; its constraints carry over, its
 *   goals only when this question names none. change: whether the question asks for a change;
 *   a question that only asks for a figure states no goal.
 * @returns {{ goals: string[], observed: string[], keep: {kind,value,label}[], avoid: string[],
 *   maxCash: number|null, stated: boolean, carried: boolean }}
 */
export function readObjectives(
  question,
  { tickers = [], names = {}, previous = null, change = true } = {},
) {
  const q = String(question || '');
  const keep = [];
  const avoid = [];
  let rest = q;
  for (const m of q.matchAll(AVOID)) {
    const hit = AVOIDABLE.filter(([, re]) => re.test(m[1])).map(([id]) => id);
    if (!hit.length) continue;
    avoid.push(...hit);
    rest = rest.replace(m[0], ' ');
  }
  for (const m of rest.matchAll(KEEP)) {
    const k = readKeep(m[1], { tickers, names });
    if (!k) continue;
    keep.push(k);
    rest = rest.replace(m[0], ' ');
  }
  const cash = q.match(
    /\b(\d{1,2})\s?% (?:in )?cash\b|\bcash (?:under|below|at most|to) (\d{1,2})\s?%/i,
  );
  const maxCash = cash ? Number(cash[1] || cash[2]) / 100 : avoid.includes('cash') ? 0.1 : null;
  const at = rest.search(WANT);
  const wanted = at >= 0 ? rest.slice(at) : rest;
  const before = at > 0 ? rest.slice(0, at) : '';
  const read = (t) =>
    Object.entries(GOALS)
      .filter(([, g]) => g.re.test(t))
      .map(([id]) => id);
  let goals = read(wanted);
  let observed = read(before);
  /* "It mirrors the index. Can you help me diversify?": the only thing named is what the
     reader is unhappy with, so it is the goal. */
  if (
    !goals.length &&
    observed.length &&
    /\b(diversif|strateg|improv|chang|fix)\w*/i.test(wanted)
  ) {
    goals = observed;
    observed = [];
  }
  if (!change) goals = [];
  if (goals.includes('preservation')) goals = goals.filter((g) => g !== 'drawdown');
  const own = goals.length + keep.length + avoid.length > 0;
  const prev = previous && typeof previous === 'object' ? previous : null;
  return {
    goals: goals.length ? goals : (prev?.goals || []).filter((g) => GOALS[g]),
    observed: observed.filter((g) => !goals.includes(g)),
    keep: uniqBy([...(prev?.keep || []), ...keep], (k) => `${k.kind}:${k.value}`).slice(0, 4),
    avoid: [...new Set([...(prev?.avoid || []), ...avoid])].slice(0, 6),
    maxCash: maxCash ?? prev?.maxCash ?? null,
    stated: goals.length > 0,
    carried: Boolean(prev && (!own || prev.keep?.length || prev.avoid?.length)),
  };
}

/** "move less like the benchmark, keeping Information Technology exposure and without cash" */
export function objectivesText(o) {
  const and = (xs) =>
    xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
  const parts = [];
  if (o.goals.length) parts.push(and(o.goals.map((g) => GOALS[g].label)));
  if (o.keep.length) parts.push(`keep ${and(o.keep.map((k) => k.label))}`);
  if (o.avoid.length)
    parts.push(
      `avoid ${and(o.avoid.map((a) => (a === 'cash' ? 'a large cash balance' : a === 'selling' ? 'selling' : a)))}`,
    );
  return parts.join('; ');
}
