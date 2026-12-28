/**
 * The answer when everything a question asks for is data Ezana does not have (Dec 28 2026).
 *
 * It names the missing data, says what is not offered in its place and why, and suggests a
 * different question Sonar can answer, presented as a different question. No source is read, no
 * chart is drawn and no model is called. Pure.
 */
export const UNSUPPORTED_VERSION = 'unsupported-v1';
const join = (xs) =>
  xs.length < 2 ? xs[0] || '' : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

export function unsupportedReport(limits, { question = '', company = null } = {}) {
  const what = join(limits.map((l) => l.label));
  const name = company?.name || company?.ticker || null;
  const text = `Ezana does not have ${what}, so this question cannot be answered here.`;
  const refuses = limits.map((l) => l.refuses).filter(Boolean);
  return {
    question,
    unsupported: { version: UNSUPPORTED_VERSION, limits: limits.map((l) => l.id) },
    headline: `No ${what} on Ezana`,
    summary: text,
    executiveConclusion: { text, markers: [], evidenceIds: [] },
    keyFindings: refuses.length
      ? [
          {
            id: 'unsupported_1',
            title: 'What was not used instead',
            explanation: `Sonar will not answer with ${join(refuses)}.`,
            classification: 'definition',
            markers: [],
            evidenceIds: [],
          },
        ]
      : [],
    analysis: [],
    takeaways: [],
    related: [],
    limitations: ['No source was read and nothing was estimated for this answer.'],
    followOnResearch: name
      ? [...new Set(limits.map((l) => l.other).filter(Boolean))]
          .slice(0, 2)
          .map((q) => q.replace('@', name))
      : [],
    confidence: null,
    supportingFacts: [],
  };
}
