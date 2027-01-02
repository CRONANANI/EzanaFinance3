/**
 * The professional profile: what may be in it, who sees which part, and the words for both.
 * Pure. Who may take a step is decided in the database (docs/security/sql/23_PROFESSIONAL_IDENTITY.md);
 * what a reader gets is decided by `viewOf`, on the server, and nowhere else.
 */

/** The wording a person agreed to. Change the text in VISIBILITY and this changes with it. */
export const CONSENT_WORDING = 'v2-2027-01';

export const VISIBILITY = [
  {
    scope: 'public',
    label: 'Public page',
    text: 'Anyone with the address can open your page, with no account. It is off until you turn it on. Search engines are asked not to list it.',
  },
  {
    scope: 'network',
    label: 'People signed in to Ezana',
    text: 'Signed-in members can open your page and see the parts you leave open to them. It does not show you to employers.',
  },
  {
    scope: 'employer',
    label: 'Employers approved by Ezana',
    text: 'Employers that Ezana has approved can find you, save you and write private notes about you. They read the parts open to signed-in members, and your career interests and graduation year unless those are marked Only me. They never see holdings, council records or anything you marked Only me. You do not need this to enter a competition or to have a page.',
  },
];
export const SCOPES = VISIBILITY.map((v) => v.scope);

/** Who is reading. A link you share by hand is its own audience, with the widest view after yours. */
export const AUDIENCES = ['public', 'network', 'employer', 'link', 'owner'];

export const SECTIONS = [
  { key: 'about', label: 'About' },
  { key: 'education', label: 'Education' },
  { key: 'experience', label: 'Experience' },
  { key: 'interests', label: 'Interests and specializations' },
  { key: 'career', label: 'Career interests and availability' },
  { key: 'links', label: 'Links' },
  { key: 'work', label: 'Body of work' },
  { key: 'credentials', label: 'Credentials' },
  { key: 'recommendations', label: 'Recommendations' },
];
/** The least open audience a section can be given. `link`: only people you send a link to. */
export const SECTION_LEVELS = [
  { value: 'public', label: 'Everyone' },
  { value: 'network', label: 'Signed in' },
  { value: 'link', label: 'Only by my link' },
  { value: 'owner', label: 'Only me' },
];
const DEFAULT_LEVEL = { career: 'link', links: 'network' };
export const levelOf = (sections, key) => {
  const v = sections?.[key];
  return SECTION_LEVELS.some((l) => l.value === v) ? v : DEFAULT_LEVEL[key] || 'public';
};
const RANK = { public: 0, network: 1, link: 2, owner: 3 };
/**
 * May this audience read something open to `level`? Unknown words read nothing. An employer reads
 * what signed-in members read, and no more: the one addition (career) is made in `viewOf`.
 */
export const mayRead = (audience, level) => {
  const as = audience === 'employer' ? 'network' : audience;
  return as in RANK && level in RANK && RANK[as] >= RANK[level];
};

export const SPECIALIZATIONS = [
  'Equity research',
  'Fundamental analysis',
  'Valuation',
  'Financial modelling',
  'Quantitative research',
  'Portfolio management',
  'Risk management',
  'Fixed income',
  'Macroeconomics',
  'Commodities',
  'Derivatives',
  'Alternative data',
  'Private markets',
  'Technology',
  'Health care',
  'Financials',
  'Energy',
  'Industrials',
  'Consumer',
  'Real estate',
];
export const CAREER_FIELDS = [
  'Asset management',
  'Equity research',
  'Quantitative research',
  'Investment banking',
  'Private equity',
  'Risk',
  'Sales and trading',
  'Economics and policy',
  'Financial technology',
];
export const AVAILABILITY = [
  { value: 'none', label: 'Not looking' },
  { value: 'internship', label: 'Open to internships' },
  { value: 'graduate', label: 'Open to graduate roles' },
  { value: 'role', label: 'Open to roles' },
  { value: 'mentoring', label: 'Open to mentoring' },
];

export const WORK_KINDS = [
  { value: 'research_report', label: 'Research report' },
  { value: 'investment_memo', label: 'Investment memorandum' },
  { value: 'financial_model', label: 'Financial model' },
  { value: 'valuation', label: 'Valuation' },
  { value: 'quant_strategy', label: 'Quantitative strategy' },
  { value: 'competition_entry', label: 'Competition entry' },
  { value: 'sector_analysis', label: 'Sector analysis' },
  { value: 'presentation', label: 'Presentation' },
  { value: 'portfolio_project', label: 'Portfolio project' },
  { value: 'other', label: 'Other' },
];
export const WORK_ROLES = [
  { value: 'lead_author', label: 'Lead author' },
  { value: 'analyst', label: 'Contributing analyst' },
  { value: 'modeller', label: 'Financial modeller' },
  { value: 'quant', label: 'Quantitative researcher' },
  { value: 'data', label: 'Data analyst' },
  { value: 'industry', label: 'Industry researcher' },
  { value: 'risk', label: 'Risk analyst' },
  { value: 'reviewer', label: 'Reviewer' },
  { value: 'project_lead', label: 'Project lead' },
];
export const RELATIONSHIPS = [
  { value: 'managed', label: 'Managed them' },
  { value: 'reported_to', label: 'Reported to them' },
  { value: 'worked_with', label: 'Worked with them' },
  { value: 'advised', label: 'Advised them' },
  { value: 'judged', label: 'Judged their work' },
  { value: 'other', label: 'Other' },
];
export const WORK_STATUS = {
  draft: 'Draft',
  requested: 'Waiting for approval',
  published: 'Published',
  withdrawn: 'Withdrawn',
  superseded: 'Replaced by a correction',
};
export const labelIn = (list, value) => list.find((x) => x.value === value)?.label || null;

/* ── What comes in ───────────────────────────────────────────────────────── */

const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
/** Plain text, as typed. React escapes it where it is shown; no markup is ever rendered from it. */
export const text = (v, max) =>
  typeof v === 'string' ? v.replace(CONTROL, '').trim().slice(0, max) : '';
const oneLine = (v, max) =>
  text(v, max * 2)
    .replace(/\s+/g, ' ')
    .slice(0, max);
const pick = (v, allowed, max) =>
  [...new Set(Array.isArray(v) ? v : [])].filter((x) => allowed.includes(x)).slice(0, max);
const year = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1950 && n <= 2100 ? n : null;
};

/** An https address and nothing that only looks like one. */
export function safeLink(v) {
  try {
    const u = new URL(text(v, 400));
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')
      ? u.href.slice(0, 400)
      : null;
  } catch {
    return null;
  }
}

/** The editable profile, cleaned. Everything here was typed by its owner and is shown as such. */
export function cleanProfile(raw = {}) {
  const d = raw.details && typeof raw.details === 'object' ? raw.details : {};
  const list = (v, max, fn) => (Array.isArray(v) ? v : []).slice(0, max).map(fn).filter(Boolean);
  return {
    headline: oneLine(raw.headline, 120),
    about: text(raw.about, 2000),
    location: oneLine(raw.location, 80),
    graduation_year: year(raw.graduation_year),
    details: {
      education: list(d.education, 6, (e) => {
        const school = oneLine(e?.school, 120);
        return school
          ? { school, program: oneLine(e?.program, 120), from: year(e?.from), to: year(e?.to) }
          : null;
      }),
      experience: list(d.experience, 12, (e) => {
        const role = oneLine(e?.role, 120);
        const at = oneLine(e?.at, 120);
        return role && at
          ? { role, at, from: year(e?.from), to: year(e?.to), note: text(e?.note, 500) }
          : null;
      }),
      links: list(d.links, 6, (l) => {
        const url = safeLink(l?.url);
        return url ? { url, label: oneLine(l?.label, 40) || new URL(url).hostname } : null;
      }),
      specializations: pick(d.specializations, SPECIALIZATIONS, 8),
      career: pick(d.career, CAREER_FIELDS, 6),
      regions: list(d.regions, 5, (r) => oneLine(r, 60) || null),
      availability: AVAILABILITY.some((a) => a.value === d.availability) ? d.availability : 'none',
      photo: d.photo !== false,
    },
    sections: Object.fromEntries(SECTIONS.map(({ key }) => [key, levelOf(raw.sections, key)])),
  };
}

/** A work as its owner describes it, or what is missing. */
export function cleanWork(raw = {}) {
  const title = oneLine(raw.title, 160);
  const roles = pick(
    raw.roles,
    WORK_ROLES.map((r) => r.value),
    6,
  );
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw.completed_on || '') ? raw.completed_on : null;
  const problem =
    title.length < 3
      ? 'Give the work a title.'
      : !WORK_KINDS.some((k) => k.value === raw.kind)
        ? 'Choose what kind of work it is.'
        : !roles.length
          ? 'Say what you did on it.'
          : raw.link && !safeLink(raw.link)
            ? 'A link starts with https://'
            : day && Number.isNaN(Date.parse(`${day}T00:00:00Z`))
              ? 'That date does not exist.'
              : null;
  if (problem) return { problem };
  return {
    work: {
      title,
      roles,
      kind: raw.kind,
      summary: text(raw.summary, 4000),
      link: raw.link ? safeLink(raw.link) : null,
      completed_on: day,
      visibility: raw.visibility === 'public' ? 'public' : 'network',
    },
  };
}

/* ── What goes out ───────────────────────────────────────────────────────── */

const MONTH = (v) => {
  const t = Date.parse(v);
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : null;
};

/**
 * The credentials a person can show, worked out from Ezana's own records each time. None is stored,
 * so none can be forged, and one whose record is corrected or removed is gone with it.
 * @param {{ memberships?: object[], games?: object[], pitches?: object[], works?: object[] }} records
 */
export function credentialsFrom({ memberships = [], games = [], pitches = [], works = [] } = {}) {
  const out = [];
  for (const m of memberships) {
    if (!m.org?.name || !m.role) continue;
    const current = m.is_active === true;
    const end = current ? null : m.departed_at || m.term_end || null;
    out.push({
      key: `member:${m.id}`,
      kind: 'council_role',
      title: m.title || ROLE_NAMES[m.role] || 'Member',
      issuer: m.org.name,
      detail: [m.org.university_name, current ? 'Current' : 'Former'].filter(Boolean).join(', '),
      period: [MONTH(m.joined_at), current ? 'now' : MONTH(end)].filter(Boolean).join(' to '),
      verifiedBy: 'council',
      date: m.joined_at || null,
    });
  }
  for (const g of games) {
    out.push({
      key: `game:${g.id}`,
      kind: 'competition',
      title: g.rank ? `Finished ${g.rank} of ${g.field}` : 'Took part',
      issuer: g.name,
      detail: 'Practice portfolio, virtual cash',
      period: MONTH(g.ended_at),
      verifiedBy: 'platform',
      date: g.ended_at || null,
    });
  }
  for (const p of pitches) {
    out.push({
      key: `pitch:${p.id}`,
      kind: 'competition',
      title: p.rank ? `Ranked ${p.rank} of ${p.field}` : 'Took part',
      issuer: p.name,
      detail: p.team ? `Team ${p.team}` : 'Pitch competition',
      period: MONTH(p.ended_at),
      verifiedBy: 'host',
      date: p.ended_at || null,
    });
  }
  for (const w of works) {
    if (w.status !== 'published' || !w.org_id || !w.published?.org) continue;
    out.push({
      key: `work:${w.id}`,
      kind: 'research',
      title: `Approved author: ${w.published.title}`,
      issuer: w.published.org,
      detail: 'Publication approved by an executive of the council',
      period: MONTH(w.published_at),
      verifiedBy: 'council',
      date: w.published_at,
    });
  }
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
export const ROLE_NAMES = {
  executive: 'Executive',
  portfolio_manager: 'Portfolio Manager',
  analyst: 'Analyst',
};
export const VERIFIED_BY = {
  council: 'Confirmed by the council’s records',
  host: 'Confirmed by the host’s results',
  platform: 'Confirmed by Ezana’s records',
};

/**
 * The profile as one audience may read it. Sections that are closed to it are not in the answer at
 * all, not even as a name. `null` when the whole page is closed to it.
 */
export function viewOf(
  { profile, person, works = [], credentials = [], recommendations = [] },
  audience,
  { employerMaySee = false } = {},
) {
  if (!profile || !AUDIENCES.includes(audience)) return null;
  if (audience === 'public' && !profile.public_on) return null;
  if (audience === 'network' && !profile.network_on && !profile.public_on) return null;
  /* Said by the database for this employer and this person, now (employer_can_see, SQL 24). */
  if (audience === 'employer' && employerMaySee !== true) return null;
  const open = (key) => {
    const level = levelOf(profile.sections, key);
    if (audience === 'employer' && key === 'career') return level !== 'owner';
    return mayRead(audience, level);
  };
  const d = profile.details || {};
  const view = {
    handle: profile.handle,
    name: person?.name || 'Ezana member',
    photo: d.photo !== false ? person?.photo || null : null,
    headline: profile.headline || '',
    location: open('about') ? profile.location || '' : '',
  };
  const put = (key, value) => {
    const empty = Array.isArray(value)
      ? !value.length
      : !value || (typeof value === 'object' && Object.values(value).every((x) => !x || !x.length));
    if (open(key) && !empty) view[key] = value;
  };
  put('about', profile.about);
  put('education', d.education || []);
  put('experience', d.experience || []);
  put('links', d.links || []);
  put('interests', d.specializations || []);
  put('career', {
    fields: d.career || [],
    regions: d.regions || [],
    availability:
      d.availability && d.availability !== 'none' ? labelIn(AVAILABILITY, d.availability) : '',
    graduation: profile.graduation_year ? String(profile.graduation_year) : '',
  });
  put(
    'work',
    works
      .filter((w) => w.status === 'published' && mayRead(audience, w.visibility))
      .sort(
        (a, b) =>
          Number(b.featured) - Number(a.featured) ||
          String(b.published_at).localeCompare(String(a.published_at)),
      )
      .map(publicWork),
  );
  const shown = new Set(profile.shown_credentials || []);
  put(
    'credentials',
    credentials.filter((c) => shown.has(c.key)).map(({ key: _key, date: _date, ...c }) => c),
  );
  put(
    'recommendations',
    recommendations
      .filter((r) => r.state === 'shown' && r.body)
      .map((r) => ({
        body: r.body,
        author: r.author || 'Ezana member',
        relationship: labelIn(RELATIONSHIPS, r.relationship),
        role: r.author_role || null,
        together: r.org || null,
        written: r.written_at,
      })),
  );
  return view;
}

/** What was approved, read from the copy made at that moment. */
function publicWork(w) {
  const p = w.published || {};
  return {
    title: p.title,
    kind: labelIn(WORK_KINDS, p.kind) || 'Other',
    summary: p.summary || '',
    link: safeLink(p.link),
    completed: p.completed_on || null,
    roles: (p.roles || []).map((r) => labelIn(WORK_ROLES, r)).filter(Boolean),
    council: p.org || null,
    people: (w.people || []).map((x) => ({
      name: x.name,
      roles: (x.roles || []).map((r) => labelIn(WORK_ROLES, r)).filter(Boolean),
    })),
    version: p.version || 1,
    published: w.published_at,
    featured: Boolean(w.featured),
  };
}
