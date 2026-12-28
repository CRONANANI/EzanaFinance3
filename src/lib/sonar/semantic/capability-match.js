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

/**
 * A question's similarities as shares of the objectives, and each capability's lift over its own
 * usual place. Every similarity is first compared with the question's others. Pure: the tests
 * run it on scores measured in production.
 */
export function readScores(similar, calibration = CALIBRATION) {
  const ids = calibration.capabilities;
  const raw = ids.map((id) => similar[id]);
  if (!ids.length || raw.some((v) => !Number.isFinite(v))) return { objectives: [], ranked: [] };
  const mean = raw.reduce((a, v) => a + v, 0) / raw.length;
  const sd = Math.sqrt(raw.reduce((a, v) => a + (v - mean) ** 2, 0) / raw.length) || 1;
  const z = raw.map((v, i) => ((v - mean) / sd - calibration.mean[i]) / calibration.sd[i]);
  const logits = calibration.weights.map(
    (w, k) => calibration.bias[k] + w.reduce((a, x, i) => a + x * z[i], 0),
  );
  const top = Math.max(...logits);
  const e = logits.map((l) => Math.exp(l - top));
  const sum = e.reduce((a, v) => a + v, 0);
  return {
    objectives: calibration.objectives
      .map((id, k) => ({ id, share: +(e[k] / sum).toFixed(3) }))
      .sort((a, b) => b.share - a.share),
    ranked: ids
      .map((id, i) => ({ id, similarity: +raw[i].toFixed(4), lift: +z[i].toFixed(2) }))
      .sort((a, b) => b.lift - a.lift),
  };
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

const withObjective = (x) => ({ ...x, objective: RESEARCH_CAPABILITY[x.id].objective });
/** Scores as a match: what fits the kind of subject, with uncalibrated scores marked as such. */
export function matchOf(similar, { calibration = CALIBRATION, entities = null, ms = 0 } = {}) {
  const calibrated = calibration?.key === descriptionsKey();
  /* A question about a company is not about the reader's own holdings, and the reverse. */
  const fits = (id) =>
    !entities || RESEARCH_CAPABILITY[id].entities.some((e) => e === 'any' || entities.includes(e));
  const read = calibrated
    ? readScores(similar, calibration)
    : {
        objectives: [],
        ranked: Object.entries(similar)
          .map(([id, v]) => ({ id, similarity: +v.toFixed(4), lift: null }))
          .sort((a, b) => b.similarity - a.similarity),
      };
  return {
    version: MATCH_VERSION,
    calibrated,
    objectives: read.objectives,
    ranked: read.ranked.filter((x) => fits(x.id)).map(withObjective),
    ms,
  };
}

/**
 * @returns {Promise<null | { ranked, objectives, calibrated, ms }>}
 *   null when the embedder is missing or slower than `timeoutMs`
 */
export async function matchCapabilities(
  question,
  { embed, companies = [], timeoutMs = 700, calibration = CALIBRATION, entities = null } = {},
) {
  if (typeof embed !== 'function' || !String(question || '').trim()) return null;
  const t0 = Date.now();
  const work = (async () => {
    const [q, ...sets] = await Promise.all([
      Promise.resolve(embed(maskSubject(question, companies))).catch(() => null),
      ...MATCHABLE.map((c) => Promise.all(c.describes.map((d) => vectorOf(d, embed)))),
    ]);
    if (!Array.isArray(q)) return null;
    const similar = {};
    MATCHABLE.forEach((c, i) => {
      if (sets[i].every(Array.isArray)) similar[c.id] = similarTo(q, sets[i]);
    });
    return matchOf(similar, { calibration, entities, ms: Date.now() - t0 });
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
 * What the calibrated scores settle: the objective, once its share reaches the accepted value,
 * and the capabilities that stand out, those of that objective first. `against`: the rules hold a
 * specific reading of their own, so more is asked before it is replaced.
 * @returns {{ objective: string|null, lead: object|null, also: object[], reason: string }}
 */
export function decideMatch(match, calibration = CALIBRATION, { against = false } = {}) {
  const none = (reason) => ({ objective: null, lead: null, also: [], reason });
  if (!match) return none('no_vector');
  if (!match.calibrated || !match.objectives.length) return none('not_calibrated');
  const [top] = match.objectives;
  /* Another capability joins only when it stands out and its objective is a real contender. */
  const standout = (skip) =>
    match.ranked
      .filter(
        (x) =>
          x.id !== skip &&
          x.lift >= calibration.alsoLift &&
          (match.objectives.find((o) => o.id === x.objective)?.share ?? 0) >= 0.1,
      )
      .slice(0, 2);
  if (top.share < (against ? calibration.acceptAgainst : calibration.accept))
    return { ...none('below_acceptance'), also: standout(null) };
  const lead = match.ranked.find((x) => x.objective === top.id);
  if (!lead) return none('wrong_kind_of_subject');
  return {
    objective: top.id,
    share: top.share,
    lead,
    also: standout(lead.id),
    reason: 'accepted',
  };
}
