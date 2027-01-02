/**
 * What leads an answer (Dec 31 2026): the figure drawn large, the chart drawn first, and how a
 * paragraph becomes a finding. Fixed rules over what the run returned. No model decides a layout
 * and no figure is worked out here. Pure. Tested in scripts/check-sonar-emphasis.mjs.
 */

import { ideasOf } from './ideas.js';

export { ideasOf };
const shared = (a, b) => [...a].filter((x) => b.has(x)).length;

/* A price or a value that went up or down. A larger debt, weight or beta is neither good nor bad. */
const DIRECTION = /\b(return|returned|price change|gain|loss)\b/i;
export function toneOf(m) {
  if (!m?.text || !(m.id === 'return' || DIRECTION.test(m.label || ''))) return null;
  if (/^[-−]/.test(m.text)) return 'neg';
  return /^\+/.test(m.text) ? 'pos' : null;
}

/* Kinds of question that a single figure can answer. A question about risks or a leader cannot be. */
const FIGURE_FIRST = new Set([
  'valuation',
  'technical',
  'price_move',
  'fundamentals',
  'government_dependency',
  'ownership',
  'quant_strategy',
]);

/**
 * The figure drawn large, or null. One the question names comes first; otherwise the first one,
 * for a question a figure can answer. It stays in the grid's own list, and is not drawn twice.
 */
export function mainFigure(items = [], { question = '', objectives = [] } = {}) {
  const list = items.filter((m) => m?.text && m.text !== 'N/A');
  if (!list.length) return null;
  const asked = ideasOf(question);
  const best = list
    .map((m, i) => ({ m, s: shared(asked, ideasOf(m.label)), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i)[0];
  if (best.s > 0) return best.m;
  return objectives.length === 1 && FIGURE_FIRST.has(objectives[0]) ? list[0] : null;
}

/* How well each kind reads in a narrow column. */
const NARROW = { series: 2, technical: 2, bars: 2, columns: 2, pairs: 1, share: 2, records: 1 };
/** How many values a chart holds: one or two points show no pattern. */
const amount = (c) =>
  c.rows?.length || c.columns?.length || c.points?.length || c.lines?.length || 0;

/** What a chart earns for this question. The order it came in is a small part of it. */
export function chartScore(c, { question = '', objectives = [], at = 0 } = {}) {
  const about = ideasOf(`${c.title || ''} ${c.id || ''}`);
  return (
    4 * shared(ideasOf(question), about) +
    2 * (shared(ideasOf(objectives.join(' ')), about) ? 1 : 0) +
    (NARROW[c.type] || 0) +
    (amount(c) >= 3 ? 1 : 0) -
    at * 0.5
  );
}

/**
 * The charts with the one that answers the question first. A chart is moved up only when it is
 * clearly more about the question; the rest keep the order the evidence came in, and one that
 * repeats another's title is dropped.
 */
export function orderCharts(list = [], ctx = {}) {
  const seen = new Set();
  const charts = list.filter((c) => {
    const key = `${c.type}:${String(c.title || c.id).toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (charts.length < 2) return charts;
  const scored = charts.map((c, at) => ({ c, s: chartScore(c, { ...ctx, at }) }));
  const best = scored.reduce((a, b) => (b.s > a.s ? b : a));
  if (best === scored[0] || best.s - scored[0].s < 4) return charts;
  return [best.c, ...charts.filter((c) => c !== best.c)];
}

/* The words of a statement that carry it, for telling one statement from another. */
const gist = (t) =>
  new Set(
    String(t || '')
      .toLowerCase()
      .match(/[a-z]{3,}|\d[\d.,]*\d|\d/g) || [],
  );
/**
 * Whether a statement says what another already said: nearly all its words are there, and no figure is new.
 * Short ones are never judged: too few words to tell.
 */
export function sameStatement(a, b) {
  const [x, y] = [gist(a), gist(b)];
  if (x.size < 5 || y.size < 5) return String(a || '').trim() === String(b || '').trim();
  if ([...x].some((w) => /\d/.test(w) && !y.has(w))) return false;
  return shared(x, y) / x.size >= 0.85;
}
/** Statements without those already made, in `said` or earlier in the list. */
export function distinctLines(list = [], said = [], text = (x) => x) {
  const before = said.filter(Boolean);
  return list.filter((x) => {
    const t = text(x);
    if (!t) return Boolean(x);
    if (before.some((b) => sameStatement(t, b))) return false;
    before.push(t);
    return true;
  });
}
/** Findings without a second one that states the same thing. One with more to explain is the one kept. */
export function distinctFindings(list = [], said = []) {
  const words = (f) => [f?.title || f?.text, f?.explanation].filter(Boolean).join(' ');
  return distinctLines(list, said, words);
}

/** A record once, however many parts of the answer cite it: one page is one source. */
export function distinctSources(list = []) {
  const seen = new Set();
  return list.filter((s) => {
    const url = String(s?.url || s?.href || '')
      .toLowerCase()
      .replace(/^https?:\/\/(?:www\.)?/, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '');
    /* Two records of one dataset page are two records: without a path of its own a link tells nothing. */
    const key = url.includes('/')
      ? `${url}|${String(s.title || s.label || '').toLowerCase()}`
      : null;
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const FIGURE = /[+\-−]?\$?\d[\d,]*(?:\.\d+)?%?/g;
const bare = (x) => x.replace(/^[+\-−]/, '').replace(/,/g, '');

/**
 * A calculated line without the sentences whose every figure is already on screen. A sentence
 * with no figure says something else and stays; so does one with a single figure it explains.
 * @param {Set<string>} shown  the figures drawn above, as printed
 */
export function withoutRepeats(text, shown) {
  return String(text || '')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/)
    .filter((s) => {
      const figures = [...s.matchAll(FIGURE)].map((m) => bare(m[0]));
      return figures.length < 2 || !figures.every((x) => shown.has(x));
    })
    .join(' ');
}
export const figuresIn = (texts) =>
  new Set(texts.flatMap((t) => [...String(t ?? '').matchAll(FIGURE)].map((m) => bare(m[0]))));

/**
 * A paragraph as a finding: its first sentence is the headline when it is short enough to be one,
 * the rest explains it. Works on answers written before findings had titles.
 */
export function findingOf(text) {
  const t = String(text || '').trim();
  const m = t.match(/^(.{12,110}?[.!?])\s+(?=[A-Z0-9“"])/);
  if (!m || /\b(?:vs|Mr|Ms|Dr|Inc|Corp|Co|No|U\.S)\.$/.test(m[1])) return { text: t };
  return { title: m[1].replace(/\.$/, ''), text: t.slice(m[0].length) };
}

/* ── how much to show ─────────────────────────────────────────────────── */

export const PRESENTATION_LEVELS = {
  1: { label: 'One figure', charts: 2 },
  2: { label: 'One subject', charts: 6 },
  3: { label: 'A comparison or an explanation', charts: 6 },
  4: { label: 'Several questions or a scenario', charts: 6 },
};
/* One figure: "what is" or "how much". "What are" and "who" ask for a list. */
const LOOKUP = /^\s*(?:what(?:['’]s| is| was)|how (?:much|many|big|large|high|low))\b/i;
const SCENARIO = /\b(what if|scenario|stress test|suppose|assum\w+)\b/i;
const EXPLAINS =
  /\b(why|compar\w*|versus|vs\.?|against|driv\w+|explain|relationship|correlat\w*|trade-?offs?|risks?|how (?:does|do|would|could|will))\b/i;

/**
 * How much an answer should show, from the question alone: a figure asked for gets the figure, and
 * a question in several parts gets room for each. It limits what is drawn and never what is read.
 */
export function presentationLevel(question = '') {
  const q = String(question).trim();
  const words = q.split(/\s+/).filter(Boolean).length;
  const parts = (q.match(/\?/g) || []).length;
  if (SCENARIO.test(q) || parts > 1 || words > 45) return 4;
  if (EXPLAINS.test(q)) return 3;
  return LOOKUP.test(q) && words <= 12 && !/\band\b|,/.test(q) ? 1 : 2;
}
