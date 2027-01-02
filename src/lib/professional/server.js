import 'server-only';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { getAdminClient } from '@/lib/supabase';
import { isBlockedPair } from '@/lib/moderation/blocks';
import { insertNotificationAndPush } from '@/lib/push/fanout';
import { isValidUuid } from '@/lib/uuid';
import {
  CONSENT_WORDING,
  ROLE_NAMES,
  SCOPES,
  cleanProfile,
  cleanWork,
  credentialsFrom,
  text,
  viewOf,
} from './model';

/**
 * The server's side of the professional profile. Its tables answer only to the server's key, so
 * every query here names the person it is for. Steps that decide who sees something go through the
 * functions of docs/security/sql/23_PROFESSIONAL_IDENTITY.md, which check the person again.
 */

export class Refused extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const NOT_OPEN = () => new Refused('Professional profiles are not open yet.', 503);
const MISSING_TABLE = new Set(['42P01', 'PGRST205', 'PGRST202']);

/** Throws what a person may read. What the database said stays in the log. */
export function check(error, fallback = 'That did not work. Please try again.') {
  if (!error) return;
  if (MISSING_TABLE.has(error.code)) throw NOT_OPEN();
  if (error.code === '42501') throw new Refused('You cannot do that.', 403);
  if (error.code === 'P0002') throw new Refused('Not found.', 404);
  if (error.code === '22023') throw new Refused('That step is not possible now.', 409);
  if (error.code === '53400')
    throw new Refused('That is enough for today. Try again tomorrow.', 429);
  if (error.code === '23505') throw new Refused('That is already there.', 409);
  console.error('professional', error.code, error.message);
  throw new Refused(fallback, 500);
}
export function open() {
  if (process.env.PROFESSIONAL_PROFILES === 'off') throw NOT_OPEN();
  return getAdminClient();
}

/** Whether the profile is open at all: refuses with 503 until its tables are there. */
export async function isReady() {
  const { error } = await open().from('professional_profiles').select('user_id').limit(1);
  check(error);
  return { open: true };
}

/* ── Reading ─────────────────────────────────────────────────────────────── */

export const PROFILE =
  'user_id, handle, headline, about, location, graduation_year, details, sections, shown_credentials, public_on, network_on, employer_on';

/** Name and picture. Null for an account that is closed, so its page is gone with it. */
export async function personOf(db, userId) {
  const { data, error } = await db
    .from('profiles')
    .select('full_name, display_name, username, avatar_url, user_settings, is_disabled, deleted_at')
    .eq('id', userId)
    .maybeSingle();
  check(error);
  if (!data || data.is_disabled || data.deleted_at) return null;
  return { name: nameOf(data), photo: photoOf(data), username: data.username };
}
const nameOf = (p) =>
  text(
    p?.user_settings?.display_name || p?.display_name || p?.full_name || p?.username || '',
    80,
  ) || 'Ezana member';
const photoOf = (p) => {
  const url = p?.avatar_url || p?.user_settings?.avatar_url || '';
  return /^https:\/\//.test(url) ? url : null;
};
export async function namesOf(db, ids) {
  const want = [...new Set(ids.filter(Boolean))];
  if (!want.length) return new Map();
  const { data, error } = await db
    .from('profiles')
    .select('id, full_name, display_name, username, user_settings, is_disabled, deleted_at')
    .in('id', want);
  check(error);
  return new Map(
    (data || []).filter((p) => !p.is_disabled && !p.deleted_at).map((p) => [p.id, nameOf(p)]),
  );
}

async function membershipsOf(db, userId) {
  const { data, error } = await db
    .from('org_members')
    .select(
      'id, org_id, role, title, is_active, joined_at, departed_at, term_end, org:organizations (id, name, university_name, is_active)',
    )
    .eq('user_id', userId)
    .order('joined_at', { ascending: false });
  check(error);
  return (data || []).map((m) => ({ ...m, org: Array.isArray(m.org) ? m.org[0] : m.org }));
}

/** Finished practice games, with the place the final standings gave. */
async function gamesOf(db, userId) {
  const { data } = await db
    .from('hosted_competition_participants')
    .select(
      'id, competition_id, status, game:hosted_competitions (id, name, ended_at, finalized_at)',
    )
    .eq('user_id', userId)
    .eq('status', 'approved')
    .limit(50);
  const mine = (data || [])
    .map((p) => ({ ...p, game: Array.isArray(p.game) ? p.game[0] : p.game }))
    .filter((p) => p.game?.finalized_at);
  if (!mine.length) return [];
  const { data: final } = await db
    .from('hosted_competition_standings')
    .select('competition_id, rows, as_of')
    .eq('kind', 'final')
    .in(
      'competition_id',
      mine.map((p) => p.competition_id),
    );
  return mine.map((p) => {
    const rows = (final || []).find((s) => s.competition_id === p.competition_id)?.rows;
    const row = Array.isArray(rows) ? rows.find((r) => r.participantId === p.id) : null;
    return {
      id: p.id,
      name: p.game.name,
      ended_at: p.game.ended_at || p.game.finalized_at,
      rank: Number.isInteger(row?.rank) ? row.rank : null,
      field: Array.isArray(rows) ? rows.length : null,
    };
  });
}

/** Pitch competitions whose results the host has published. */
async function pitchesOf(db, memberIds) {
  if (!memberIds.length) return [];
  const { data } = await db
    .from('pitch_team_members')
    .select(
      'id, team:pitch_teams (id, team_name, competition:pitch_competitions (id, name, ends_at, status, results_visible))',
    )
    .in('org_member_id', memberIds)
    .limit(50);
  const one = (x) => (Array.isArray(x) ? x[0] : x);
  const mine = (data || [])
    .map((m) => {
      const team = one(m.team);
      return { id: m.id, team, comp: one(team?.competition) };
    })
    .filter((m) => m.comp?.results_visible === true);
  if (!mine.length) return [];
  const { data: results } = await db
    .from('pitch_results')
    .select('competition_id, team_id, rank')
    .in(
      'competition_id',
      mine.map((m) => m.comp.id),
    );
  return mine.map((m) => {
    const all = (results || []).filter((r) => r.competition_id === m.comp.id);
    return {
      id: m.id,
      name: m.comp.name,
      team: m.team.team_name,
      ended_at: m.comp.ends_at,
      rank: all.find((r) => r.team_id === m.team.id)?.rank ?? null,
      field: all.length || null,
    };
  });
}

/** Works of one person, with the people who agreed to be named. */
async function worksOf(db, userId, { publishedOnly = false } = {}) {
  let q = db
    .from('professional_works')
    .select(
      'id, user_id, kind, title, summary, link, completed_on, roles, source_kind, source_id, org_id, visibility, featured, status, version, supersedes, published, published_at, updated_at, people:professional_work_people (user_id, roles, state)',
    )
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (publishedOnly) q = q.eq('status', 'published');
  const { data, error } = await q;
  check(error);
  const rows = data || [];
  const names = await namesOf(
    db,
    rows.flatMap((w) => w.people.map((p) => p.user_id)),
  );
  return rows.map((w) => {
    /* Credited in what was published, and the name not taken off since. */
    const credited = new Set((w.published?.people || []).map((p) => p.user_id));
    return {
      ...w,
      asked: w.people.map((p) => ({ name: names.get(p.user_id) || 'Former member', ...p })),
      people: w.people
        .filter((p) => p.state === 'accepted' && credited.has(p.user_id) && names.has(p.user_id))
        .map((p) => ({ name: names.get(p.user_id), roles: p.roles })),
    };
  });
}

async function recommendationsOf(db, userId) {
  const { data, error } = await db
    .from('professional_recommendations')
    .select(
      'id, about_id, author_id, relationship, org_id, author_role, note, body, state, written_at, created_at, org:organizations (name)',
    )
    .or(`about_id.eq.${userId},author_id.eq.${userId}`)
    .in('state', ['asked', 'written', 'shown', 'hidden'])
    .order('created_at', { ascending: false })
    .limit(100);
  check(error);
  const names = await namesOf(
    db,
    (data || []).flatMap((r) => [r.about_id, r.author_id]),
  );
  return (data || []).map((r) => ({
    ...r,
    org: (Array.isArray(r.org) ? r.org[0] : r.org)?.name || null,
    author: names.get(r.author_id) || null,
    about: names.get(r.about_id) || null,
  }));
}

export async function recordsOf(db, userId, works) {
  const memberships = await membershipsOf(db, userId);
  const [games, pitches] = await Promise.all([
    gamesOf(db, userId),
    pitchesOf(
      db,
      memberships.map((m) => m.id),
    ),
  ]);
  return { memberships, credentials: credentialsFrom({ memberships, games, pitches, works }) };
}

export async function pageOf(db, profile, audience, grant) {
  const userId = profile.user_id;
  const [person, works, recommendations] = await Promise.all([
    personOf(db, userId),
    worksOf(db, userId, { publishedOnly: true }),
    recommendationsOf(db, userId),
  ]);
  if (!person) return null;
  const { credentials } = await recordsOf(db, userId, works);
  return viewOf(
    {
      profile,
      person,
      works,
      credentials,
      /* An author whose account is closed is not quoted. */
      recommendations: recommendations.filter((r) => r.about_id === userId && r.author),
    },
    audience,
    grant,
  );
}

const digest = (token) => createHash('sha256').update(token).digest('hex');

/**
 * Someone's page by its address. Everything that is not open reads the same: not found.
 * @param {{ handle: string, viewerId?: string|null, token?: string|null }} q
 */
export async function readPage({ handle, viewerId = null, token = null }) {
  const db = open();
  if (!/^[a-z0-9]{12}$/.test(handle || '')) return null;
  const { data: profile, error } = await db
    .from('professional_profiles')
    .select(PROFILE)
    .eq('handle', handle)
    .maybeSingle();
  check(error);
  if (!profile) return null;
  if (
    viewerId &&
    viewerId !== profile.user_id &&
    (await isBlockedPair(db, viewerId, profile.user_id))
  )
    return null;
  let audience = viewerId ? 'network' : 'public';
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    const { data: link, error: e } = await db
      .from('professional_links')
      .select('id')
      .eq('digest', digest(token))
      .eq('user_id', profile.user_id)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();
    check(e);
    if (link) audience = 'link';
  }
  return pageOf(db, profile, audience);
}

/** The page as another audience would see it, for its owner. Switches that are off count as on. */
export async function previewPage(userId, as) {
  const db = open();
  const profile = await ownProfile(db, userId);
  if (!['public', 'network', 'employer', 'link'].includes(as))
    throw new Refused('Unknown audience.');
  return pageOf(db, { ...profile, public_on: true, network_on: true }, as, {
    employerMaySee: true,
  });
}

/* ── The owner's desk ────────────────────────────────────────────────────── */

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const newHandle = () =>
  Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export async function ownProfile(db, userId) {
  const { data, error } = await db
    .from('professional_profiles')
    .select(PROFILE)
    .eq('user_id', userId)
    .maybeSingle();
  check(error);
  if (!data) throw new Refused('Create your professional profile first.', 404);
  return data;
}

/** Everything the editor needs. `profile` is null until the person starts one. */
export async function readDesk(userId) {
  const db = open();
  const { data: profile, error } = await db
    .from('professional_profiles')
    .select(PROFILE)
    .eq('user_id', userId)
    .maybeSingle();
  check(error);
  const [person, works, recommendations, waiting, links] = await Promise.all([
    personOf(db, userId),
    worksOf(db, userId),
    recommendationsOf(db, userId),
    waitingFor(db, userId),
    db
      .from('professional_links')
      .select('id, label, expires_at, created_at')
      .eq('user_id', userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }),
  ]);
  check(links.error);
  const { memberships, credentials } = await recordsOf(db, userId, works);
  const suggestions = profile ? await suggestionsFor(db, memberships, works) : [];
  const { error: closed } =
    process.env.PROFESSIONAL_NETWORK === 'off'
      ? { error: true }
      : await db.from('professional_cards').select('id').limit(1);
  return {
    /* Cards and connections are offered once their tables are there. */
    network: !closed,
    profile: profile ? { ...cleanProfile(profile), ...pickFlags(profile) } : null,
    person,
    works: works.map(({ user_id: _u, source_id: _s, published: _p, ...w }) => ({
      ...w,
      asked: w.asked.map(({ user_id: _id, ...p }) => p),
    })),
    credentials,
    recommendations: recommendations.map(({ about_id, author_id: _a, ...r }) => ({
      ...r,
      mine: about_id === userId,
    })),
    waiting,
    links: links.data || [],
    suggestions,
  };
}
const pickFlags = (p) => ({
  handle: p.handle,
  public_on: p.public_on,
  network_on: p.network_on,
  employer_on: p.employer_on,
  shown_credentials: p.shown_credentials || [],
});

/** What others need from this person: a credit to agree to, or a council publication to decide. */
async function waitingFor(db, userId) {
  const { data: credits, error } = await db
    .from('professional_work_people')
    .select(
      'roles, state, work:professional_works!inner (id, user_id, title, summary, link, status, org_id)',
    )
    .eq('user_id', userId)
    .eq('state', 'asked')
    .eq('work.status', 'requested')
    .limit(50);
  check(error);
  const { data: seats, error: e2 } = await db
    .from('org_members')
    .select('org_id, org:organizations!inner (name, is_active)')
    .eq('user_id', userId)
    .eq('is_active', true)
    .eq('role', 'executive')
    .eq('org.is_active', true);
  check(e2);
  let council = [];
  if (seats?.length) {
    const { data, error: e3 } = await db
      .from('professional_works')
      .select('id, user_id, title, summary, link, org_id, visibility')
      .in(
        'org_id',
        seats.map((s) => s.org_id),
      )
      .eq('status', 'requested')
      .is('org_approved_by', null)
      .neq('user_id', userId)
      .limit(50);
    check(e3);
    council = data || [];
  }
  const one = (x) => (Array.isArray(x) ? x[0] : x);
  const named = (credits || []).map((c) => ({ roles: c.roles, ...one(c.work) }));
  const names = await namesOf(
    db,
    [...named, ...council].map((w) => w.user_id),
  );
  const item = (kind, w) => ({
    kind,
    id: w.id,
    title: w.title,
    summary: w.summary,
    link: w.link,
    by: names.get(w.user_id) || 'A member',
    roles: w.roles || [],
    visibility: w.visibility || null,
    council: one(seats?.find((s) => s.org_id === w.org_id)?.org)?.name || null,
  });
  return [...named.map((w) => item('credit', w)), ...council.map((w) => item('council', w))];
}

/** Finished council work of the person's own, offered by title only. Nothing is copied from it. */
async function suggestionsFor(db, memberships, works) {
  const active = memberships.filter((m) => m.is_active && m.org?.is_active);
  if (!active.length) return [];
  const ids = active.map((m) => m.id);
  const [notes, pitches] = await Promise.all([
    db
      .from('org_research_notes')
      .select('id, org_id, title, published_at, author_id')
      .in('author_id', ids)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(20),
    db
      .from('org_pitches')
      .select('id, org_id, ticker, company_name, decision_at, analyst_member_id')
      .in('analyst_member_id', ids)
      .eq('decision', 'accepted')
      .order('decision_at', { ascending: false })
      .limit(20),
  ]);
  const used = new Set(
    works.filter((w) => !['withdrawn'].includes(w.status)).map((w) => w.source_id),
  );
  const org = (id) => active.find((m) => m.org_id === id)?.org?.name || null;
  return [
    ...(notes.data || []).map((n) => ({
      source_kind: 'council_note',
      source_id: n.id,
      kind: 'research_report',
      title: n.title,
      council: org(n.org_id),
      date: n.published_at,
    })),
    ...(pitches.data || []).map((p) => ({
      source_kind: 'council_pitch',
      source_id: p.id,
      kind: 'investment_memo',
      title: `${p.company_name || p.ticker} investment pitch`,
      council: org(p.org_id),
      date: p.decision_at,
    })),
  ].filter((s) => !used.has(s.source_id));
}

export async function startProfile(userId) {
  const db = open();
  for (let i = 0; i < 4; i += 1) {
    const { error } = await db
      .from('professional_profiles')
      .insert({ user_id: userId, handle: newHandle() });
    if (!error) return;
    if (error.code !== '23505') check(error);
    const { data } = await db
      .from('professional_profiles')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (data) return;
  }
  throw new Refused('That did not work. Please try again.', 500);
}

export async function saveProfile(userId, body) {
  const db = open();
  await ownProfile(db, userId);
  const { error } = await db
    .from('professional_profiles')
    .update({ ...cleanProfile(body), updated_at: new Date().toISOString() })
    .eq('user_id', userId);
  check(error);
}

/** Only credentials that Ezana's records support now can be chosen. */
export async function chooseCredentials(userId, keys) {
  const db = open();
  await ownProfile(db, userId);
  const works = await worksOf(db, userId, { publishedOnly: true });
  const { credentials } = await recordsOf(db, userId, works);
  const real = new Set(credentials.map((c) => c.key));
  const shown = [...new Set(Array.isArray(keys) ? keys : [])]
    .filter((k) => real.has(k))
    .slice(0, 60);
  const { error } = await db
    .from('professional_profiles')
    .update({ shown_credentials: shown, updated_at: new Date().toISOString() })
    .eq('user_id', userId);
  check(error);
}

export async function setVisibility(userId, scope, on) {
  if (!SCOPES.includes(scope) || typeof on !== 'boolean') throw new Refused('Unknown choice.');
  const { error } = await open().rpc('professional_set_visibility', {
    p_user: userId,
    p_scope: scope,
    p_on: on,
    p_wording: CONSENT_WORDING,
  });
  check(error);
}

/** A new address. The old one stops working at once. */
export async function changeAddress(userId) {
  const { error } = await open()
    .from('professional_profiles')
    .update({ handle: newHandle(), updated_at: new Date().toISOString() })
    .eq('user_id', userId);
  check(error);
}

/* ── Links shared by hand ────────────────────────────────────────────────── */

const LINK_DAYS = [7, 30, 90, 365];
export async function makeLink(userId, { label, days }) {
  const db = open();
  const profile = await ownProfile(db, userId);
  if (!LINK_DAYS.includes(days)) throw new Refused('Choose how long the link works.');
  const { count, error: e } = await db
    .from('professional_links')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString());
  check(e);
  if (count >= 20) throw new Refused('Turn off a link you no longer use first.', 409);
  const token = randomBytes(32).toString('base64url');
  const { error } = await db.from('professional_links').insert({
    user_id: userId,
    digest: digest(token),
    label: text(label, 60),
    expires_at: new Date(Date.now() + days * 86400000).toISOString(),
  });
  check(error);
  /* After the hash, so it is never sent to a server, kept in a log or passed on as a referrer. */
  return { path: `/p/${profile.handle}#k=${token}` };
}
export async function endLink(userId, id) {
  if (!isValidUuid(id)) throw new Refused('Not found.', 404);
  const { error } = await open()
    .from('professional_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', id);
  check(error);
}

/* ── Works ───────────────────────────────────────────────────────────────── */

async function ownWork(db, userId, id) {
  if (!isValidUuid(id)) throw new Refused('Not found.', 404);
  const { data, error } = await db
    .from('professional_works')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  check(error);
  if (!data) throw new Refused('Not found.', 404);
  return data;
}

/** The council record behind a work, if it is this person's own and finished. */
async function sourceOf(db, userId, { source_kind: kind, source_id: id }) {
  if (!kind || kind === 'own') return {};
  if (!['council_note', 'council_pitch'].includes(kind) || !isValidUuid(id))
    throw new Refused('Not found.', 404);
  const suggestions = await suggestionsFor(db, await membershipsOf(db, userId), []);
  const found = suggestions.find((s) => s.source_kind === kind && s.source_id === id);
  if (!found) throw new Refused('Not found.', 404);
  const table = kind === 'council_note' ? 'org_research_notes' : 'org_pitches';
  const { data, error } = await db.from(table).select('org_id').eq('id', id).maybeSingle();
  check(error);
  return { source_kind: kind, source_id: id, org_id: data.org_id };
}

export async function addWork(userId, body) {
  const db = open();
  await ownProfile(db, userId);
  const { work, problem } = cleanWork(body);
  if (problem) throw new Refused(problem);
  const { count, error: e } = await db
    .from('professional_works')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('status', ['draft', 'requested', 'published']);
  check(e);
  if (count >= 60) throw new Refused('A profile holds up to 60 works.', 409);
  const source = await sourceOf(db, userId, body);
  const { data, error } = await db
    .from('professional_works')
    .insert({ user_id: userId, ...work, ...source })
    .select('id')
    .single();
  check(error);
  return data;
}

export async function saveWork(userId, id, body) {
  const db = open();
  const was = await ownWork(db, userId, id);
  if (typeof body.featured === 'boolean' && Object.keys(body).length === 1) {
    if (was.status !== 'published')
      throw new Refused('Only a published work can be featured.', 409);
    const { error } = await db
      .from('professional_works')
      .update({ featured: body.featured, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);
    return check(error);
  }
  const { work, problem } = cleanWork(body);
  if (problem) throw new Refused(problem);
  if (was.status !== 'draft') throw new Refused('Only a draft can be changed.', 409);
  const { error } = await db
    .from('professional_works')
    .update({ ...work, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .eq('status', 'draft');
  check(error);
}

export async function dropDraft(userId, id) {
  const db = open();
  const was = await ownWork(db, userId, id);
  if (was.status !== 'draft') throw new Refused('Only a draft can be deleted.', 409);
  const { error } = await db
    .from('professional_works')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .eq('status', 'draft');
  check(error);
}

/** A correction: a new draft that takes the place of the published one when it goes out. */
export async function correctWork(userId, id) {
  const db = open();
  const w = await ownWork(db, userId, id);
  if (w.status !== 'published') throw new Refused('Only a published work can be corrected.', 409);
  const { data, error } = await db
    .from('professional_works')
    .insert({
      user_id: userId,
      kind: w.kind,
      title: w.title,
      summary: w.summary,
      link: w.link,
      completed_on: w.completed_on,
      roles: w.roles,
      visibility: w.visibility,
      source_kind: w.source_kind,
      source_id: w.source_id,
      org_id: w.org_id,
      version: w.version + 1,
      supersedes: w.id,
    })
    .select('id')
    .single();
  check(error);
  const { data: people } = await db
    .from('professional_work_people')
    .select('user_id, roles')
    .eq('work_id', id)
    .eq('state', 'accepted');
  if (people?.length) {
    const { error: e } = await db
      .from('professional_work_people')
      .insert(people.map((p) => ({ ...p, work_id: data.id })));
    check(e);
  }
  return data;
}

/** An account by its exact username. A person who blocked the asker reads as not there. */
export async function accountNamed(db, userId, username) {
  const name = text(username, 60).replace(/^@/, '');
  if (!name) throw new Refused('Enter their Ezana username.');
  const { data, error } = await db
    .from('profiles')
    .select('id, is_disabled, deleted_at')
    .ilike('username', name.replace(/[%_\\]/g, '\\$&'))
    .limit(1)
    .maybeSingle();
  check(error);
  if (!data || data.is_disabled || data.deleted_at || (await isBlockedPair(db, userId, data.id)))
    throw new Refused('No member has that username.', 404);
  if (data.id === userId) throw new Refused('That is you.');
  return data.id;
}

export async function namePerson(userId, id, { username, roles }) {
  const db = open();
  const was = await ownWork(db, userId, id);
  if (was.status !== 'draft') throw new Refused('People are named while it is a draft.', 409);
  const { work } = cleanWork({ title: 'abc', kind: 'other', roles });
  if (!work) throw new Refused('Say what they did on it.');
  const person = await accountNamed(db, userId, username);
  const { error } = await db
    .from('professional_work_people')
    .insert({ work_id: id, user_id: person, roles: work.roles });
  check(error);
}
export async function unnamePeople(userId, id) {
  const db = open();
  const was = await ownWork(db, userId, id);
  if (was.status !== 'draft') throw new Refused('People are named while it is a draft.', 409);
  const { error } = await db.from('professional_work_people').delete().eq('work_id', id);
  check(error);
}

const STEPS = [
  'request',
  'recall',
  'accept',
  'decline',
  'council_approve',
  'council_return',
  'withdraw',
];
export async function stepWork(userId, id, step, reason) {
  const db = open();
  if (!isValidUuid(id) || !STEPS.includes(step)) throw new Refused('Not found.', 404);
  const { data: status, error } = await db.rpc('professional_work_act', {
    p_work: id,
    p_actor: userId,
    p_step: step,
    p_reason: text(reason, 500) || null,
  });
  check(error);
  await tellAbout(db, id, step, userId, status);
  return { status };
}

/** Says that something waits, never what it is called: a notice can be read on a locked phone. */
async function tellAbout(db, id, step, actor, status) {
  try {
    const { data: w } = await db
      .from('professional_works')
      .select('user_id, org_id, people:professional_work_people (user_id, state)')
      .eq('id', id)
      .maybeSingle();
    if (!w) return;
    const tell = (to, title) =>
      to && to !== actor
        ? insertNotificationAndPush(db, {
            user_id: to,
            title,
            content: 'Open your professional profile to see it.',
            type: 'community',
          })
        : null;
    if (step === 'request') {
      await Promise.all(
        w.people
          .filter((p) => p.state === 'asked')
          .map((p) => tell(p.user_id, 'You were named on a piece of work')),
      );
      if (w.org_id) {
        const { data: execs } = await db
          .from('org_members')
          .select('user_id')
          .eq('org_id', w.org_id)
          .eq('role', 'executive')
          .eq('is_active', true)
          .limit(12);
        await Promise.all(
          (execs || []).map((x) => tell(x.user_id, 'A publication is waiting for your council')),
        );
      }
    } else if (step === 'council_return')
      await tell(w.user_id, 'A publication was sent back to you');
    else if (status === 'published') await tell(w.user_id, 'Your work is published');
    else if (step === 'withdraw') await tell(w.user_id, 'Your council withdrew a publication');
  } catch (e) {
    console.error('professional notice', e?.message);
  }
}

/* ── Recommendations ─────────────────────────────────────────────────────── */

const RELATIONSHIP = ['managed', 'reported_to', 'worked_with', 'advised', 'judged', 'other'];

export async function askRecommendation(userId, { username, relationship, note }) {
  const db = open();
  await ownProfile(db, userId);
  if (!RELATIONSHIP.includes(relationship)) throw new Refused('Say how they know your work.');
  const author = await accountNamed(db, userId, username);
  const since = new Date(Date.now() - 86400000).toISOString();
  const { count, error: e } = await db
    .from('professional_recommendations')
    .select('id', { count: 'exact', head: true })
    .eq('about_id', userId)
    .gt('created_at', since);
  check(e);
  if (count >= 10) throw new Refused('You can ask ten people a day.', 429);
  /* Asked once and declined, or taken back: not asked again for a while. */
  const { data: before } = await db
    .from('professional_recommendations')
    .select('id')
    .eq('about_id', userId)
    .eq('author_id', author)
    .in('state', ['declined', 'withdrawn', 'removed'])
    .gt('updated_at', new Date(Date.now() - 90 * 86400000).toISOString())
    .limit(1);
  if (before?.length) throw new Refused('You asked them recently.', 409);
  /* The council both belong to, and the author's role in it, from the council's own records. */
  const [mine, theirs] = await Promise.all([membershipsOf(db, userId), membershipsOf(db, author)]);
  const shared = theirs.find((t) => t.org && mine.some((m) => m.org_id === t.org_id));
  const { error } = await db.from('professional_recommendations').insert({
    about_id: userId,
    author_id: author,
    relationship,
    note: text(note, 300),
    org_id: shared?.org_id || null,
    author_role: shared
      ? text(`${shared.title || ROLE_NAMES[shared.role] || 'Member'}, ${shared.org.name}`, 120)
      : null,
  });
  check(error);
  await insertNotificationAndPush(db, {
    user_id: author,
    title: 'Someone asked you for a recommendation',
    content: 'Open your professional profile to answer.',
    type: 'community',
  }).catch(() => {});
}

export async function stepRecommendation(userId, id, step, body) {
  const db = open();
  if (!isValidUuid(id)) throw new Refused('Not found.', 404);
  const words = text(body, 1500);
  if (step === 'write' && words.length < 20) throw new Refused('Write at least a sentence.');
  const { data, error } = await db.rpc('professional_recommendation_act', {
    p_id: id,
    p_actor: userId,
    p_step: String(step),
    p_body: step === 'write' ? words : null,
  });
  check(error);
  return { state: data };
}
