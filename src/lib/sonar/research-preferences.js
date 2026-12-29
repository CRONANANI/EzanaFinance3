/**
 * How one reader likes research written (Phase VIII, Dec 29 2026).
 *
 * Six choices the reader makes, sees and can clear. They are kept on the reader's own device with the other Sonar
 * preferences and sent with a question. Nothing is worked out from what they asked or hold, nothing is stored on the
 * server beyond the run they shaped, and none of it reaches shared learning (learning/domains.js).
 *
 * They change words and emphasis. They do not change a figure, a source, a check or what the plan includes, and they
 * say nothing about what would suit the reader as an investor. An unknown value is the default. Pure.
 */
export const PREFERENCES_KEY = 'ezana:sonar:research-preferences:v1';
const O = (value, label, directive = '') => ({ value, label, directive });
export const RESEARCH_PREFERENCES = {
  detail: {
    label: 'Detail',
    options: [
      O('standard', 'Standard'),
      O(
        'brief',
        'Brief',
        'Keep it short: the answer, the two or three figures that carry it, and the main limit.',
      ),
      O('full', 'Full', 'Explain the reasoning step by step, with what speaks against it.'),
    ],
  },
  terms: {
    label: 'Financial terms',
    options: [
      O('standard', 'Standard'),
      O(
        'plain',
        'Explain them',
        'Explain each financial term in a few plain words where it is first used.',
      ),
      O('technical', 'Use them freely', 'Use financial terms without explaining them.'),
    ],
  },
  lead: {
    label: 'Start with',
    options: [
      O('answer', 'The answer'),
      O(
        'numbers',
        'The numbers',
        'After the direct answer, give the figures before the interpretation.',
      ),
      O(
        'risks',
        'What could be wrong',
        'After the direct answer, give what speaks against it before what supports it.',
      ),
    ],
  },
  benchmark: {
    label: 'Compare with',
    options: [
      O('any', 'No preference'),
      O(
        'industry',
        'Its industry',
        'Where the evidence has it, set the company beside others in its industry.',
      ),
      O(
        'own_history',
        'Its own past',
        'Where the evidence has it, set each figure beside the company’s own past.',
      ),
    ],
  },
  horizon: {
    label: 'Time horizon',
    options: [
      O('any', 'No preference'),
      O('short', 'Months', 'Where the question names no period, weigh the next months more.'),
      O('long', 'Years', 'Where the question names no period, weigh the next years more.'),
    ],
  },
  method: {
    label: 'Method notes',
    options: [
      O('standard', 'Standard'),
      O(
        'shown',
        'Show how it was worked out',
        'Say in one line how each calculated figure was worked out.',
      ),
    ],
  },
};
export const DEFAULT_PREFERENCES = Object.fromEntries(
  Object.entries(RESEARCH_PREFERENCES).map(([k, p]) => [k, p.options[0].value]),
);

export function cleanPreferences(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(
    Object.entries(RESEARCH_PREFERENCES).map(([k, p]) => [
      k,
      p.options.some((o) => o.value === r[k]) ? r[k] : DEFAULT_PREFERENCES[k],
    ]),
  );
}
export const isDefaultPreferences = (x) => {
  const c = cleanPreferences(x);
  return Object.keys(c).every((k) => c[k] === DEFAULT_PREFERENCES[k]);
};

/* What can be asked of an answer about a portfolio. Its benchmark and period are chosen on the page and are part of
   the calculation, so a taste does not reach them. */
const FOR_PORTFOLIO = ['detail', 'terms', 'lead', 'method'];
/** The same for the reader's own portfolio, or an empty string. */
export const portfolioDirective = (x) => preferencesDirective(x, FOR_PORTFOLIO);

/** The instruction for the writer, from fixed text only. The question’s own words come first. */
export function preferencesDirective(x, only = Object.keys(RESEARCH_PREFERENCES)) {
  const c = cleanPreferences(x);
  const said = Object.entries(RESEARCH_PREFERENCES)
    .filter(([k]) => only.includes(k))
    .map(([k, p]) => p.options.find((o) => o.value === c[k]).directive)
    .filter(Boolean);
  return said.length
    ? `How this reader likes research written: ${said.join(' ')} Follow the question itself where it asks for something else. Never leave out a limit, a source or evidence against the answer to fit this.`
    : '';
}
