/**
 * Council listings: what they say, who reads which part, and how words that come in are cleaned.
 * Pure. Who may take a step is decided in the database (docs/security/sql/25_COUNCIL_DIRECTORY.md);
 * what a reader gets is decided by `councilView`, on the server, and nowhere else.
 */
import { SPECIALIZATIONS, WORK_KINDS, labelIn, safeLink, text } from '../professional/model.js';

export const FUND_TYPES = [
  { value: 'equity', label: 'Equity fund' },
  { value: 'multi_asset', label: 'Multi-asset fund' },
  { value: 'fixed_income', label: 'Fixed income fund' },
  { value: 'quantitative', label: 'Quantitative fund' },
  { value: 'impact', label: 'Impact fund' },
  { value: 'club', label: 'Investment club' },
  { value: 'other', label: 'Other' },
];

/** The parts of a council's page. Figures and names are never open until someone opens them. */
export const PARTS = [
  {
    key: 'people',
    label: 'People',
    note: 'Only members who chose to be named here.',
    start: 'network',
  },
  {
    key: 'research',
    label: 'Research',
    note: 'Work an executive of the council approved for publication.',
    start: 'public',
  },
  {
    key: 'competitions',
    label: 'Competitions',
    note: 'Pitch competitions whose results the host published.',
    start: 'public',
  },
  {
    key: 'performance',
    label: 'Performance',
    note: 'The ratios the council reports for its ranking. Never amounts or holdings.',
    start: 'off',
  },
  {
    key: 'recruitment',
    label: 'Recruitment',
    note: 'Application pages that are open.',
    start: 'public',
  },
];
export const LEVELS = [
  { value: 'public', label: 'Everyone' },
  { value: 'network', label: 'Signed in' },
  { value: 'off', label: 'Nobody' },
];
export const levelOf = (sections, key) =>
  LEVELS.some((l) => l.value === sections?.[key])
    ? sections[key]
    : PARTS.find((p) => p.key === key)?.start || 'off';

export const STATES = {
  verified: { label: 'Verified', text: 'Ezana checked who speaks for this council.' },
  claimed: {
    label: 'Claimed',
    text: 'A representative keeps this page. Ezana has not verified it yet.',
  },
  unclaimed: {
    label: 'Not claimed',
    text: 'Ezana added this listing from public information. The council has not joined, and this is not a partnership.',
  },
};
export const stateOf = (l) => (l.verified_at ? 'verified' : l.claimed ? 'claimed' : 'unclaimed');

const line = (v, max) =>
  text(v, max * 2)
    .replace(/\s+/g, ' ')
    .slice(0, max);

/** A listing as the person who keeps it typed it, cleaned, or what is wrong with it. */
export function cleanListing(raw = {}) {
  if (raw.website && !safeLink(raw.website)) return { problem: 'A website starts with https://' };
  return {
    listing: {
      website: raw.website ? safeLink(raw.website) : '',
      about: text(raw.about, 2000),
      mandate: text(raw.mandate, 600),
      country: line(raw.country, 60),
      region: line(raw.region, 60),
      fund_type: FUND_TYPES.some((f) => f.value === raw.fund_type) ? raw.fund_type : '',
      specializations: [...new Set(Array.isArray(raw.specializations) ? raw.specializations : [])]
        .filter((x) => SPECIALIZATIONS.includes(x))
        .slice(0, 8),
      collaborating: raw.collaborating === true,
      sections: Object.fromEntries(PARTS.map(({ key }) => [key, levelOf(raw.sections, key)])),
      ...(typeof raw.listed === 'boolean' ? { listed: raw.listed } : {}),
    },
  };
}

/** One line of the directory. */
export const listingLine = (l) => ({
  slug: l.slug,
  name: l.name,
  university: l.university,
  country: l.country,
  region: l.region,
  state: stateOf(l),
  /* What nobody from the council wrote is not said in its name. */
  ...(l.claimed
    ? {
        fund: labelIn(FUND_TYPES, l.fund_type),
        mandate: l.mandate,
        specializations: l.specializations || [],
        collaborating: Boolean(l.collaborating),
      }
    : { fund: null, mandate: '', specializations: [], collaborating: false }),
  recruiting: Boolean(l.recruiting),
  competed: Boolean(l.competed),
});

const has = (a, b) =>
  String(a || '')
    .toLowerCase()
    .includes(b);
/** The directory's own filters. */
export function filterListings(list, q) {
  const words = String(q.text || '')
    .trim()
    .toLowerCase();
  return list.filter(
    (l) =>
      (!words ||
        [l.name, l.university, l.mandate, l.region, ...l.specializations].some((x) =>
          has(x, words),
        )) &&
      (!q.country || l.country === q.country) &&
      (!q.region || l.region === q.region) &&
      (!q.fund || l.fund === q.fund) &&
      (!q.specialization || l.specializations.includes(q.specialization)) &&
      (!q.only ||
        (q.only === 'recruiting' && l.recruiting) ||
        (q.only === 'collaborating' && l.collaborating) ||
        (q.only === 'competed' && l.competed) ||
        (q.only === 'verified' && l.state === 'verified')),
  );
}

/**
 * A council's page as one reader may see it: 'public' or 'network'. A closed part is not in the
 * answer. `null` when the listing is hidden or suspended. Inside Team Hub nothing of this is used.
 */
export function councilView(listing, data = {}, audience = 'public', { preview = false } = {}) {
  if (!listing || listing.suspended || (!listing.listed && !preview)) return null;
  if (!['public', 'network'].includes(audience)) return null;
  const view = {
    ...listingLine(listing),
    website: safeLink(listing.website),
    about: listing.claimed ? listing.about : '',
    mandate: listing.claimed ? listing.mandate : '',
  };
  if (!listing.claimed) return view;
  const open = (key) => {
    const level = levelOf(listing.sections, key);
    return level === 'public' || (level === 'network' && audience === 'network');
  };
  const put = (key, v) => {
    if (open(key) && v && (!Array.isArray(v) || v.length)) view[key] = v;
  };
  put(
    'people',
    (data.people || []).map(({ name, title }) => ({ name, title })),
  );
  put(
    'research',
    (data.works || [])
      .filter(
        (w) =>
          w.status === 'published' &&
          w.published &&
          (w.visibility === 'public' || audience === 'network'),
      )
      .map((w) => ({
        title: w.published.title,
        kind: labelIn(WORK_KINDS, w.published.kind) || 'Other',
        summary: w.published.summary || '',
        link: safeLink(w.published.link),
        author: w.author || null,
        published: w.published_at,
      })),
  );
  put('competitions', data.results || []);
  put('performance', data.metrics || null);
  put(
    'recruitment',
    (data.forms || []).map(({ title, slug, closes_at }) => ({
      title,
      slug,
      closes: closes_at || null,
    })),
  );
  /* A line must not say what the page keeps closed. */
  view.recruiting = Boolean(view.recruitment);
  view.competed = Boolean(view.competitions);
  return view;
}

/* ── Public applications ─────────────────────────────────────────────────── */

const MAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
/** Is this form taking applications now? */
export const formIsOpen = (f, now = Date.now()) =>
  Boolean(f?.is_open && f.public_page && f.cohort_id) &&
  (!f.opens_at || Date.parse(f.opens_at) <= now) &&
  (!f.closes_at || Date.parse(f.closes_at) > now);

/** An application as sent, cleaned against the form's own questions, or the first thing missing. */
export function cleanApplication(raw = {}, fields = []) {
  const name = line(raw.name, 160);
  const email = text(raw.email, 200).toLowerCase();
  if (name.length < 2) return { problem: 'Give your name.' };
  if (!MAIL.test(email)) return { problem: 'Give an email address the council can write to.' };
  for (const [k, label] of [
    ['resume', 'résumé'],
    ['sample', 'sample of your work'],
  ])
    if (raw[k] && !safeLink(raw[k]))
      return { problem: `The link to your ${label} starts with https://` };
  const responses = {};
  for (const [i, f] of fields.entries()) {
    const given = raw.answers?.[i];
    const v =
      f.kind === 'dropdown'
        ? (f.options || []).includes(given)
          ? given
          : ''
        : f.kind === 'file'
          ? safeLink(given) || ''
          : text(given, f.kind === 'long_text' ? 4000 : 400);
    if (f.kind === 'file' && given && !v)
      return { problem: `${f.label}: a link starts with https://` };
    if (f.required && !v) return { problem: `Answer: ${f.label}` };
    if (v) responses[f.label] = v;
  }
  return {
    email,
    application: {
      name,
      email,
      program: line(raw.program, 160),
      year: line(raw.year, 40),
      resume: raw.resume ? safeLink(raw.resume) : null,
      sample: raw.sample ? safeLink(raw.sample) : null,
      responses,
    },
  };
}

/** What an applicant is told. A decision is the council's to tell, so its outcome is not shown. */
export const applicantStatus = (stage) =>
  ({
    applied: 'Received',
    screened: 'Being read',
    interview: 'In interviews',
    pitch: 'In interviews',
  })[stage] || 'The council has decided and will write to you';
