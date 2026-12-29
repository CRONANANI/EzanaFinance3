/**
 * How one observation bears on one question (Phase VII, Dec 29 2026).
 *
 * An answer that joins datasets needs more than a list of records. Each observation says which way it points,
 * how directly, when it happened, when anyone could read it and what it cannot show. The conclusion follows from
 * those by fixed rules. No score is given, and the number of sources is never a reason to believe something: two
 * records with one origin are one observation.
 *
 * Pure. Tested in scripts/check-sonar-cross.mjs.
 */
export const EVIDENCE_LINK_VERSION = 'evidence-link-v1';
export const RELATIONS = {
  direct: 'Directly supports',
  indirect: 'Indirectly supports',
  against: 'Points the other way',
  exposure: 'Shows exposure',
  precedes: 'Came first',
  association: 'Moved together',
  alternative: 'Another explanation',
  context: 'Background',
  insufficient: 'Too little to tell',
  unavailable: 'Not available',
};
const ORDER = Object.keys(RELATIONS);
const day = (x) => (/^\d{4}-\d{2}-\d{2}/.test(String(x || '')) ? String(x).slice(0, 10) : null);

/**
 * @param {string} relation  a key of RELATIONS
 * @param {{ id, text, panel, entity, observed?, publicAt?, period?, metric?, unit?, value?, method?,
 *   assumptions?, limit?, origin?, url? }} x
 *   `origin`: the filing, rule or record this comes from. A second observation with the same one is a repeat.
 */
export function observe(relation, x) {
  if (!RELATIONS[relation]) throw new Error(`Unknown relation ${relation}`);
  if (!x.id || !x.text) throw new Error('An observation needs an id and its words');
  return {
    relation,
    relationLabel: RELATIONS[relation],
    id: x.id,
    text: x.text,
    label: x.label || null,
    panel: x.panel || null,
    entity: x.entity || null,
    observed: day(x.observed),
    publicAt: day(x.publicAt),
    period: x.period || null,
    metric: x.metric || null,
    unit: x.unit || null,
    value: Number.isFinite(x.value) ? x.value : null,
    method: x.method || 'As reported',
    assumptions: x.assumptions || [],
    limit: x.limit || null,
    origin: x.origin || null,
    url: x.url || null,
  };
}

/** One observation an origin and relation, the first kept. Returns how many repeats were set aside. */
export function distinct(observations) {
  const seen = new Set();
  let repeats = 0;
  const kept = observations.filter((o) => {
    if (!o.origin) return true;
    const k = `${o.origin}:${o.relation}`;
    if (seen.has(k)) {
      repeats += 1;
      return false;
    }
    seen.add(k);
    return true;
  });
  return { kept, repeats };
}

/**
 * What the observations allow, in words. The strongest reading needs a direct finding with nothing against it.
 * Exposure alone never becomes an effect, and two things that moved together never become a cause.
 */
export function conclude(observations, theme = null) {
  const own = theme?.concludes?.(observations);
  if (own) return own;
  const has = (r) => observations.some((o) => o.relation === r);
  if (has('direct') && has('against'))
    return { state: 'mixed', says: 'The evidence points both ways.' };
  if (has('direct'))
    return { state: 'supported', says: 'The link is stated or measured directly in the records.' };
  if (has('against') && !has('indirect') && !has('association'))
    return { state: 'against', says: 'What was found points against the link.' };
  if (has('against')) return { state: 'mixed', says: 'The evidence points both ways.' };
  if (has('exposure'))
    return {
      state: 'exposure_only',
      says: 'The exposure is there. An effect on results is not shown by these records.',
    };
  if (has('indirect') || has('association'))
    return {
      state: 'indirect_only',
      says: 'Only indirect signs of a link. They have other possible reasons.',
    };
  return { state: 'not_established', says: 'These records do not establish the link.' };
}
export const inOrder = (xs) =>
  [...xs].sort((a, b) => ORDER.indexOf(a.relation) - ORDER.indexOf(b.relation));

/** Observations by the day they could be read, or the day they happened where that is not stored. */
export const chronology = (xs) =>
  xs
    .filter((o) => o.publicAt || o.observed)
    .map((o) => ({ ...o, at: o.publicAt || o.observed, basis: o.publicAt ? 'public' : 'observed' }))
    .sort((a, b) => a.at.localeCompare(b.at));
