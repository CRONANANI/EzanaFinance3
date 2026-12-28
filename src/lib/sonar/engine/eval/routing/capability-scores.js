/**
 * How closely the production embedder places each routing question to each capability
 * description. Run by /api/sonar/semantic-calibration?set=capabilities on the fixed question sets
 * only, never on anyone's text, and turned into semantic/calibration.js by hand-run script
 * scripts/sonar-capability-calibrate.mjs. Similarities only, never vectors.
 */
import {
  MATCHABLE,
  descriptionsKey,
  maskSubject,
  similarTo,
} from '../../../semantic/capability-match.js';
import { companiesNamed } from '../../../semantic/companies-named.js';
import { COMPOSED } from './composed.js';
import { DEVELOPMENT } from './development.js';
import { VALIDATION_SET } from './validation.js';
import { HELDOUT_1 } from './heldout-1.js';
import { HELDOUT_2 } from './heldout-2.js';
import { HELDOUT_3 } from './heldout-3.js';
import { HELDOUT_4 } from './heldout-4.js';
import { HELDOUT_5 } from './heldout-5.js';
import { INVESTOR_LANGUAGE } from './investor-language.js';

export const SCORED_SETS = {
  dev: DEVELOPMENT,
  val: VALIDATION_SET,
  h1: HELDOUT_1,
  h2: HELDOUT_2,
  h3: HELDOUT_3,
  h4: HELDOUT_4,
  h5: HELDOUT_5,
  il: INVESTOR_LANGUAGE,
  mix: COMPOSED,
};

/** Every text to embed: the questions with their subject masked, and the descriptions. */
export const scoredQuestions = () =>
  Object.entries(SCORED_SETS).flatMap(([set, cases]) =>
    cases.map((k, i) => ({ id: `${set}:${i}`, text: maskSubject(k.q, companiesNamed(k.q)) })),
  );
export const descriptionTexts = () => MATCHABLE.flatMap((c) => c.describes);

/** One row of similarities (x 10,000) for each question, in the order of `capabilities`. */
export function scoreRows(vecs) {
  return {
    key: descriptionsKey(),
    capabilities: MATCHABLE.map((c) => c.id),
    rows: Object.fromEntries(
      scoredQuestions()
        .filter((x) => vecs.has(x.text))
        .map((x) => [
          x.id,
          MATCHABLE.map((c) =>
            Math.round(
              similarTo(
                vecs.get(x.text),
                c.describes.map((d) => vecs.get(d)),
              ) * 1e4,
            ),
          ),
        ]),
    ),
  };
}
