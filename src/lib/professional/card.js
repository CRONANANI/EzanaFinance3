/**
 * The Ezana Card, the connections and the words an employer search goes by. Pure.
 * What a card shows is chosen by its owner and worked out from the profile each time it is opened.
 */
import { AVAILABILITY, SPECIALIZATIONS, labelIn } from './model.js';

export const CARD_CODE = /^[a-z0-9]{20}$/;
export const cardPath = (code) => `/card/${code}`;

/** What the owner chose to put on the card, cleaned. Only keys of their own credentials count. */
export function cleanCard(raw, credentials) {
  const own = new Set(credentials.map((c) => c.key));
  const roles = new Set(credentials.filter((c) => c.kind === 'council_role').map((c) => c.key));
  return {
    affiliation: roles.has(raw?.affiliation) ? raw.affiliation : null,
    credentials: [...new Set(Array.isArray(raw?.credentials) ? raw.credentials : [])]
      .filter((k) => own.has(k))
      .slice(0, 4),
    headline: raw?.headline !== false,
    photo: raw?.photo !== false,
  };
}

/** The card as anyone who scans it sees it. No account, address or contact detail is in it. */
export function cardOf({ profile, person, credentials = [], shows }) {
  if (!profile || !person) return null;
  const s = cleanCard(shows, credentials);
  const role = credentials.find((c) => c.key === s.affiliation);
  return {
    name: person.name,
    photo: s.photo && profile.details?.photo !== false ? person.photo || null : null,
    headline: s.headline ? profile.headline || '' : '',
    affiliation: role ? { title: role.title, at: role.issuer, detail: role.detail } : null,
    credentials: credentials
      .filter((c) => s.credentials.includes(c.key))
      .map(({ title, issuer, period, verifiedBy }) => ({ title, issuer, period, verifiedBy })),
  };
}

export const CONNECTION_STEPS = ['accept', 'decline', 'withdraw', 'remove', 'block'];

const has = (hay, needle) =>
  String(hay || '')
    .toLowerCase()
    .includes(needle);
const line = (v, max = 80) => (typeof v === 'string' ? v.trim().toLowerCase().slice(0, max) : '');

/** An employer's question, cleaned. */
export function cleanSearch(raw = {}) {
  const graduation = Number(raw.graduation);
  return {
    text: line(raw.text),
    university: line(raw.university),
    interest: SPECIALIZATIONS.includes(raw.interest) ? raw.interest : null,
    availability: AVAILABILITY.some((a) => a.value === raw.availability && a.value !== 'none')
      ? raw.availability
      : null,
    graduation:
      Number.isInteger(graduation) && graduation >= 1950 && graduation <= 2100 ? graduation : null,
    with: ['work', 'council', 'competition'].includes(raw.with) ? raw.with : null,
  };
}

/**
 * Does this page answer the question? It is asked of the page an employer may read (viewOf), so a
 * part that is closed to them can neither be found nor guessed from a result.
 */
export function matches(view, q) {
  if (!view) return false;
  const creds = view.credentials || [];
  if (q.interest && !(view.interests || []).includes(q.interest)) return false;
  if (q.availability && view.career?.availability !== labelIn(AVAILABILITY, q.availability))
    return false;
  if (q.graduation && view.career?.graduation !== String(q.graduation)) return false;
  if (
    q.university &&
    !(view.education || []).some((e) => has(e.school, q.university)) &&
    !creds.some(
      (c) =>
        c.kind === 'council_role' && (has(c.detail, q.university) || has(c.issuer, q.university)),
    )
  )
    return false;
  if (q.with === 'work' && !view.work?.length) return false;
  if (q.with === 'council' && !creds.some((c) => c.kind === 'council_role')) return false;
  if (q.with === 'competition' && !creds.some((c) => c.kind === 'competition')) return false;
  if (!q.text) return true;
  return [
    view.name,
    view.headline,
    view.about,
    ...(view.interests || []),
    ...(view.career?.fields || []),
    ...(view.work || []).flatMap((w) => [w.title, w.summary]),
    ...(view.experience || []).flatMap((e) => [e.role, e.at]),
  ].some((x) => has(x, q.text));
}

/** One line of a result. Alphabetical: people are not scored or ranked. */
export const summaryOf = (view) => ({
  ref: view.handle,
  name: view.name,
  photo: view.photo,
  headline: view.headline,
  schools: (view.education || []).map((e) => e.school).slice(0, 2),
  interests: (view.interests || []).slice(0, 4),
  availability: view.career?.availability || null,
  graduation: view.career?.graduation || null,
  work: view.work?.length || 0,
  credentials: view.credentials?.length || 0,
});
