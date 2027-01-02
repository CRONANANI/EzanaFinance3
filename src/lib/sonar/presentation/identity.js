/**
 * What a component of an answer says, as an identity two drawings can share (Jan 2 2027).
 *
 * A table of the five largest producers and a bar chart of the same five are one finding. So are two charts of one
 * benchmark's monthly average, whatever each is called. A month's average and a day's close of the same benchmark are
 * not: they measure different things and stand beside each other when the question needs both.
 *
 * The identity is read from the data: what is measured, of what, in which unit, how often, over which period and after
 * which transformation. Two with one `finding` are never both shown. Two with one `market` and one `basis` are the same
 * history told on neighbouring benchmarks, and the one the answer chose is enough. Pure.
 * Tested in scripts/check-sonar-refinement.mjs.
 */
import { COMMODITY, commoditiesIn } from '../commodity/universe.js';
import { basisOf } from './value-text.js';

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(
      /\b(?:the|of|by|and|in|for|highest|largest|most|top|latest|total|rank(?:ing)?)\b/g,
      ' ',
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const CHANGE = /\b(?:change|growth|return|yoy|year on year|index(?:ed)?|rebased)\b/i;

const TREND = ['line', 'series', 'technical'];
const RANK = ['bars', 'leaderboard', 'ranking'];

/** @param {object} c  a visualization of the analysis step, or a component of the answer */
export function identityOf(c) {
  if (!c) return null;
  const unit = norm(c.unit).replace(/^(?:us|usd|us dollars|dollars)\b/, 'usd');
  const title = `${c.title || ''} ${c.entity || ''}`;
  if (TREND.includes(c.type)) {
    const points = c.series || c.points || c.lines?.[0]?.points || [];
    const basis = c.basis || basisOf({ ...c, points });
    const about = commoditiesIn(title);
    const id = about.length === 1 && !CHANGE.test(title) ? about[0] : null;
    const what = id || norm(c.metric || c.title);
    return {
      shape: 'trend',
      finding: ['trend', what, basis || unit, CHANGE.test(title) ? 'change' : 'level'].join('|'),
      market: id ? `${COMMODITY[id].group}|${basis}` : null,
    };
  }
  if (RANK.includes(c.type)) {
    const rows = (c.rows || []).filter((r) => r?.label);
    /* The same leaders on the same measure: how many are listed does not make it another finding. */
    const who = rows
      .slice(0, 3)
      .map((r) => norm(r.label))
      .join(',');
    return {
      shape: 'rank',
      finding: ['rank', who, unit, norm(c.metric || c.title)].join('|'),
      market: null,
    };
  }
  return { shape: c.type, finding: `${c.type}|${norm(c.title || c.id)}|${unit}`, market: null };
}

/** Whether `c` adds nothing to what is already shown. */
export function saidAlready(c, shown = []) {
  const a = identityOf(c);
  if (!a) return false;
  return shown.some((s) => {
    const b = identityOf(s);
    return b && (b.finding === a.finding || (a.market && a.market === b.market));
  });
}

/* ── words ─────────────────────────────────────────────────────────────── */

const SMALL = new Set(
  'about above after also although among around because been before being below between both but can could does from have having into itself more most much nor not only other over same should since some such than that their them then there these they this those through under until very was were what when where which while who whose will with within without would your its are and the for has had how our out per via did may might'.split(
    ' ',
  ),
);
const stem = (w) =>
  w.replace(/(?:ations?|ments?|ingly|edly|ing|ies|ied|ed|es|s|ly)$/, '').slice(0, 9);
const gist = (t) => ({
  words: new Set(
    (
      String(t)
        .toLowerCase()
        .match(/[a-z]{3,}/g) || []
    )
      .filter((w) => !SMALL.has(w))
      .map(stem),
  ),
  figures: new Set((String(t).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((x) => x.replace(/,/g, ''))),
});
/* A sentence that limits or turns what was said is never a repetition, however alike its words. */
const TURNS =
  /\b(?:but|however|although|despite|except|unless|not|cannot|no evidence|missing|unknown|instead|rather than|only if|limit\w*|caution|uncertain\w*)\b/i;
const SENTENCES = /(?<=[.!?](?:\s?\[S?\d+\])*)\s+(?=[A-Z“"(])/;

/**
 * A paragraph without the sentences that say again what was said. One that brings a figure, a condition or words of
 * its own stays. `said` grows with what is kept.
 * @param {string} text
 * @param {string[]} said  sentences and paragraphs already on the page
 */
export function newInText(text, said) {
  const known = said
    .flatMap((s) => String(s || '').split(SENTENCES))
    .filter(Boolean)
    .map(gist);
  const kept = [];
  for (const s of String(text || '')
    .split(SENTENCES)
    .filter(Boolean)) {
    const g = gist(s);
    const again =
      g.words.size >= 5 &&
      !TURNS.test(s) &&
      known.some((k) => {
        const both = [...g.words].filter((w) => k.words.has(w)).length;
        return both / g.words.size >= 0.6 && [...g.figures].every((f) => k.figures.has(f));
      });
    if (again) continue;
    kept.push(s);
    known.push(g);
  }
  return kept.join(' ');
}
/** Statements with only what each adds, and without those that add nothing. */
export function onlyNew(list, said = []) {
  const seen = [...said].filter(Boolean);
  const out = [];
  for (const x of list || []) {
    const text = newInText(typeof x === 'string' ? x : x.text, seen);
    if (!text) continue;
    seen.push(text);
    out.push(typeof x === 'string' ? text : { ...x, text });
  }
  return out;
}
