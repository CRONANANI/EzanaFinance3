/**
 * Stage B of routing: an unfamiliar question compared by meaning with what each research
 * capability establishes (Dec 28 2026).
 *
 * The rules (research-intent.js) read words. Two rounds of adding words left first-attempt
 * results at half, so this stage reads meaning instead: the question, with its company named
 * only as "the company", and each capability's description go through the embedder the engine
 * already uses (gte-small, cached, no model call). A description says what a capability
 * establishes; it is not a list of sample questions.
 *
 * Raw similarity cannot be used directly. This embedder scores every finance sentence between
 * about 0.75 and 0.9, and some descriptions sit closer to everything than others. So each
 * capability is measured against its own usual similarity (calibration.js, from the routing
 * benchmark through the production embedder), and the result is a lift, never a probability.
 *
 * It can only return a listed capability. With no calibration for the current descriptions it
 * returns candidates for the record and decides nothing.
 */
import { cosine } from '../insight/semantic.js';
import {
  RESEARCH_CAPABILITIES,
  RESEARCH_CAPABILITY,
} from '../capabilities/research-capabilities.js';
import { CALIBRATION } from './calibration.js';

export const MATCH_VERSION = 'capability-match-v1';
/** The capabilities a question can be matched to. Unavailable ones too: they are understood and named. */
export const MATCHABLE = RESEARCH_CAPABILITIES.filter((c) => c.describes.length);

/** A stable fingerprint of the descriptions, so a changed one cannot use an old calibration. */
export function descriptionsKey(list = MATCHABLE) {
  let h = 2166136261;
  for (const ch of list.map((c) => `${c.id}:${c.describes.join('|')}`).join('\n')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The question as the embedder reads it: its subject is a company, whichever one it is. */
export function maskSubject(question, companies = []) {
  let q = String(question || '')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  const names = companies
    .flatMap((c) => [c?.surface, c?.name, c?.ticker])
    .filter((n) => n && String(n).length > 1)
    .sort((a, b) => b.length - a.length);
  /* One pass, so the first company named is the subject whatever its length. */
  if (names.length) {
    let n = 0;
    q = q.replace(
      new RegExp(`(?<![\\w])\\$?(?:${names.map(esc).join('|')})(?![\\w])`, 'gi'),
      () => {
        n += 1;
        return n === 1 ? 'the company' : 'the other company';
      },
    );
    q = q.replace(/\bthe the company\b/gi, 'the company');
  }
  return q.replace(/^[A-Z]{1,5}: /, '').replace(/^the company: /, '');
}

/** Raw similarities to lifts, best first. Pure: the calibration route and the tests use it too. */
export function liftsOf(similar, calibration = CALIBRATION) {
  return Object.entries(similar)
    .map(([id, s]) => {
      const u = calibration?.usual?.[id];
      return { id, similarity: +s.toFixed(4), lift: u ? +((s - u.mean) / u.sd).toFixed(3) : null };
    })
    .sort((a, b) => (b.lift ?? b.similarity) - (a.lift ?? a.similarity));
}

/** Best similarity to any of a capability's descriptions. */
export const similarTo = (q, vectors) =>
  Math.max(...vectors.filter(Boolean).map((v) => cosine(q, v)));

const memory = new Map();
const vectorOf = async (text, embed) => {
  if (!memory.has(text))
    memory.set(
      text,
      Promise.resolve(embed(text)).catch(() => null),
    );
  const v = await memory.get(text);
  if (!v) memory.delete(text);
  return v;
};
export const forgetDescriptions = () => memory.clear();

/**
 * @returns {Promise<null | { ranked: Array<{ id, objective, similarity, lift }>, calibrated: boolean, ms }>}
 *   null when the embedder is missing or slower than `timeoutMs`
 */
export async function matchCapabilities(
  question,
  { embed, companies = [], timeoutMs = 700, calibration = CALIBRATION, entities = null } = {},
) {
  if (typeof embed !== 'function' || !String(question || '').trim()) return null;
  const t0 = Date.now();
  const calibrated = calibration?.key === descriptionsKey();
  const work = (async () => {
    const [q, ...sets] = await Promise.all([
      Promise.resolve(embed(maskSubject(question, companies))).catch(() => null),
      ...MATCHABLE.map((c) => Promise.all(c.describes.map((d) => vectorOf(d, embed)))),
    ]);
    if (!Array.isArray(q)) return null;
    const similar = {};
    MATCHABLE.forEach((c, i) => {
      if (sets[i].some(Array.isArray)) similar[c.id] = similarTo(q, sets[i]);
    });
    const ranked = liftsOf(similar, calibrated ? calibration : null)
      .map((x) => ({ ...x, objective: RESEARCH_CAPABILITY[x.id].objective }))
      /* A question about a company is not about the reader's own holdings, and the reverse. */
      .filter(
        (x) =>
          !entities ||
          RESEARCH_CAPABILITY[x.id].entities.some((e) => e === 'any' || entities.includes(e)),
      );
    return { version: MATCH_VERSION, ranked, calibrated, ms: Date.now() - t0 };
  })();
  let timer;
  try {
    return await Promise.race([
      work,
      new Promise((r) => {
        timer = setTimeout(() => r(null), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * What the calibrated lifts settle.
 * @returns {{ lead: object|null, also: object[], reason: string }}
 */
export function decideMatch(match, calibration = CALIBRATION) {
  if (!match?.calibrated || !match.ranked.length)
    return { lead: null, also: [], reason: match ? 'not_calibrated' : 'no_vector' };
  const { accept, margin, also } = calibration.accept;
  const [top] = match.ranked;
  if (top.lift < accept) return { lead: null, also: [], reason: 'below_acceptance' };
  const rival = match.ranked.find((x) => x.objective !== top.objective);
  if (rival && top.lift - rival.lift < margin)
    return { lead: null, also: [], reason: 'too_close', between: [top.id, rival.id] };
  return {
    lead: top,
    also: match.ranked
      .slice(1)
      .filter((x) => x.lift >= also)
      .slice(0, 3),
    reason: 'accepted',
  };
}
