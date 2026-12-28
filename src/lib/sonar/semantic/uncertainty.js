/**
 * What is unclear about a question, and what to do about it (Phase V, Dec 28 2026).
 *
 * When no objective was accepted, the two nearest capabilities used to be read whatever they
 * were. That filled an answer with evidence nobody asked for. Now the kind of uncertainty decides:
 *
 *   general       asks what the company is or does: an overview, nothing to clear up
 *   tentative     one objective leads and one of its own capabilities stands out: that evidence is
 *                 read, and the answer says how the question was read
 *   several       two or more capabilities stand out on their own: they are combined
 *   objective     materially different readings remain: one short question, nothing is read
 *   entity        no company, fund or portfolio could be identified
 *   none          nothing to decide here
 *
 * The scores are places on a scale fitted to this embedder. They are never shown and are not the
 * chance of being right. Pure.
 */
import { RESEARCH_CAPABILITY } from '../capabilities/research-capabilities.js';
import { CALIBRATION } from './calibration.js';

export const UNCERTAINTY_VERSION = 'uncertainty-v1';
/* An objective leads a tentative reading from here, when its own capability agrees. */
const LEADS = 0.3;
const AGREES = 1;
const CONTENDS = 0.15;

/* The question each reading would be, for the reader to choose from. */
export const AS_QUESTION = {
  valuation: (n) => `Is ${n} expensive for what it earns?`,
  fundamentals: (n) => `How strong are the results and finances of ${n}?`,
  technical: (n) => `What does the price trend say about ${n}?`,
  price_move: (n) => `What moved the shares of ${n} recently?`,
  company_risk: (n) => `What are the main risks for ${n}?`,
  leadership: (n) => `Who runs ${n}, and is a change under way?`,
  ownership: (n) => `Who owns ${n}, and how has that changed?`,
  government_dependency: (n) => `How much does ${n} depend on government contracts?`,
  political_regulatory: (n) => `Which rules and policies matter most for ${n}?`,
  geopolitical_exposure: (n) => `How exposed is ${n} to other countries?`,
};

const GENERAL =
  /\b(?:tell me about|overview|summar(?:y|ise|ize)|introduc\w+|what (?:does|do|is|are) the company(?: (?:do|make|sell|known for))?\s*\??$|good company|how is the company doing|research the company|analy[sz]e the company)\b/i;
const FILLER =
  /\b(?:the|company|other|a|an|and|of|on|for|please|me|show|give|look|at|into|some|any|info(?:rmation)?|about|stock|shares?|what|s|is|now|today)\b|[^\w\s]/gi;

/** Whether the question, with its company masked, asks for anything in particular. */
export const isGeneral = (masked) =>
  GENERAL.test(masked) || !String(masked).replace(FILLER, ' ').trim();

/**
 * @param {{ match: object|null, masked: string, subject: string, named: boolean }} q
 *   match   semantic/capability-match.js, calibrated
 *   named   a company was resolved
 * @returns {{ kind, objective?, capabilities?, options?: string[] }}
 */
export function uncertaintyOf({ match, masked, subject, named }) {
  if (!named) return { kind: subject === 'unknown' ? 'entity' : 'none' };
  if (isGeneral(masked)) return { kind: 'general' };
  if (!match?.calibrated || !match.objectives?.length) return { kind: 'none' };
  const share = (id) => match.objectives.find((o) => o.id === id)?.share ?? 0;
  const [top] = match.objectives;
  const nearest = match.ranked.slice(0, 3);
  const own = nearest.find((c) => c.objective === top.id && c.lift >= AGREES);
  const stands = match.ranked.filter(
    (c) =>
      c.lift >= CALIBRATION.alsoLift && share(c.objective) >= CONTENDS && AS_QUESTION[c.objective],
  );
  if (top.share >= LEADS && own)
    return {
      kind: 'tentative',
      objective: top.id,
      capabilities: [own.id, ...stands.map((c) => c.id).filter((id) => id !== own.id)].slice(0, 3),
    };
  if (new Set(stands.map((c) => c.objective)).size > 1)
    return { kind: 'several', capabilities: stands.map((c) => c.id).slice(0, 3) };
  const options = match.objectives
    .filter((o) => o.share >= CONTENDS && AS_QUESTION[o.id])
    .map((o) => o.id)
    .slice(0, 3);
  return options.length > 1 ? { kind: 'objective', options } : { kind: 'none' };
}

/** "Read as a question about valuation" for a tentative reading. */
export const readingNote = (label) =>
  `Read as a question about ${label.toLowerCase()}. Ask again in other words if you meant something else.`;

/** The answer that asks which reading was meant. No source is read and no model is called. */
export function clarifyReport(options, { question = '', company = null } = {}) {
  const name = company?.name || company?.ticker || 'this company';
  const asks = options.map((id) => AS_QUESTION[id](name));
  const text = `This could mean more than one thing about ${name}. Choose the closest question below, or ask it in other words.`;
  return {
    question,
    clarification: { version: UNCERTAINTY_VERSION, options },
    headline: `What would you like to know about ${name}?`,
    summary: text,
    executiveConclusion: { text, markers: [], evidenceIds: [] },
    keyFindings: [],
    analysis: [],
    takeaways: [],
    related: [],
    limitations: ['Nothing was read or estimated yet. This does not count toward your questions.'],
    followOnResearch: asks,
    confidence: null,
    supportingFacts: [],
  };
}
export const capabilityLabels = (ids) =>
  ids.map((id) => RESEARCH_CAPABILITY[id]?.label).filter(Boolean);
