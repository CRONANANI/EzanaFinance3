/**
 * Descriptions prepared for the meaning match, tried, and not in use (Phase VIII and VIII-B, Dec 29 2026).
 *
 * The match compares a question with what each capability establishes, and only against a calibration measured for
 * exactly the descriptions in force (capability-match.js, calibration.js). Adding one moves every other, so none of
 * these is on a capability yet. Turning a set on takes three steps, in order:
 *
 *   1. its descriptions go on the capabilities and the scores are measured again with the production embedder
 *   2. every locked set is run before and after, and no capability that is read well today gets worse
 *   3. the new calibration is committed with its key
 *
 * A description says what a capability establishes and what it does not. It names no company and copies no question.
 * Pure: nothing that answers a reader imports this.
 */
export const DESCRIPTIONS_NEXT = {
  version: 'descriptions-next-v1',
  status: 'tried_and_left_out',
  replaces: 'e9b6bac1',
  prepared: '2026-12-29',
  /* Measured on 220 questions the calibration may read, each left out of its own fit, and then once on three sets that
     decide nothing (docs/sonar/evaluation/descriptions-trial-2026-12-29.json). */
  trial: {
    measured: '2026-12-29',
    fittedOn: 220,
    right: { inForce: 0.714, all: 0.723, best: 0.724 },
    sureAndWrong: { inForce: 0.119, all: 0.13, best: 0.114 },
    best: ['guidance_change', 'commodity_sensitivity'],
    outside: { questions: 81, inForce: 45, all: 47, best: 44 },
    decision:
      'None is in use. The differences are smaller than chance, all of them together are wrong with confidence more often, and the best two did worse on questions the fit had not read.',
  },
  list: {
    consumer_attention:
      'How much the public looks up or reads about the company, its brands or its products over time, and whether that interest is rising. Interest is not sales',
    event_expectations:
      'The odds that traders in a prediction market give to a future event, and how those odds have moved. A price is not an official forecast',
    group_comparison:
      'How several named companies, an industry or a list compare with each other on the same measure for the same period',
    group_screening: 'Which companies in a group meet a stated condition on their reported figures',
    materiality:
      'Whether an event, a contract or a purchase is large enough to matter against the size of the company it happened to',
    divergence:
      'Two measures of the same company that used to agree and now point in different directions',
    shared_dependency:
      'What several holdings or companies all rely on, such as one customer, supplier or government program',
    guidance_change:
      'How management’s own published outlook for a period was raised, lowered or kept, and how results came out against it',
    refinancing:
      'When the company’s debt falls due, what replacing it could cost and what cash is there to meet it',
    segment_results:
      'Which parts of the business the revenue and profit come from, and which part is growing',
    customer_concentration:
      'How much of the company’s revenue depends on a few customers, as the company itself reports it',
    commodity_sensitivity:
      'How the price of a raw material the company buys or sells reaches its costs, margins and revenue',
    capital_spending_payback:
      'What a company gets back, and when, for the money it puts into plants, chips or data centers',
    point_in_time:
      'What was publicly known about the company or the economy on a past day, before later revisions',
  },
};

const words = (s) =>
  new Set(
    String(s)
      .toLowerCase()
      .match(/[a-z]{4,}/g) || [],
  );
/**
 * What can be checked without the embedder: length, copies of each other, and copies of the ones in force.
 * @param {Array<{ id, describes: string[] }>} inForce
 */
export function checkDescriptions(next = DESCRIPTIONS_NEXT, inForce = []) {
  const out = [];
  const all = Object.entries(next.list);
  const share = (a, b) => {
    const [x, y] = [words(a), words(b)];
    return [...x].filter((w) => y.has(w)).length / Math.max(6, Math.min(x.size, y.size));
  };
  all.forEach(([id, text], i) => {
    if (text.length < 40 || text.length > 200) out.push(`${id}: length`);
    for (const [other, t] of all.slice(i + 1))
      if (share(text, t) > 0.6) out.push(`${id}: close to ${other}`);
    for (const c of inForce)
      for (const t of c.describes || [])
        if (c.id !== id && share(text, t) > 0.7) out.push(`${id}: close to ${c.id} in force`);
  });
  return out;
}
