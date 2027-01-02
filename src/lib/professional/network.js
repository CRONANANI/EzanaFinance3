import 'server-only';
import { isBlockedPair, blockedBothWays } from '@/lib/moderation/blocks';
import { insertNotificationAndPush } from '@/lib/push/fanout';
import { isValidUuid } from '@/lib/uuid';
import { randomInt } from 'node:crypto';
import { CONSENT_WORDING, safeLink, text } from './model';
import {
  CARD_CODE,
  CONNECTION_STEPS,
  cardOf,
  cardPath,
  cleanCard,
  cleanSearch,
  matches,
  summaryOf,
} from './card';
import {
  PROFILE,
  Refused,
  accountNamed,
  check,
  namesOf,
  open,
  ownProfile,
  pageOf,
  personOf,
  recordsOf,
} from './server';

/**
 * Cards, events, connections and employers. The tables answer only to the server's key, and each
 * step is a function of docs/security/sql/24_EMPLOYERS_CARDS_CONNECTIONS.md that checks the person
 * again. Consent is read from the database at each look, never kept here.
 */
function net() {
  if (process.env.PROFESSIONAL_NETWORK === 'off') throw new Refused('This is not open yet.', 503);
  return open();
}
const one = (x) => (Array.isArray(x) ? x[0] : x);
const notify = (db, user_id, title, content) =>
  insertNotificationAndPush(db, { user_id, title, content, type: 'community' }).catch(() => {});

/* ── The card ────────────────────────────────────────────────────────────── */

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const newCode = () =>
  Array.from({ length: 20 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

async function activeCard(db, by, value) {
  const { data, error } = await db
    .from('professional_cards')
    .select('user_id, code, shows, created_at')
    .eq(by, value)
    .is('revoked_at', null)
    .maybeSingle();
  check(error);
  return data;
}

/** The owner's card, as others see it, with what could be put on it. */
export async function myCard(userId) {
  const db = net();
  const [profile, person, card] = await Promise.all([
    ownProfile(db, userId),
    personOf(db, userId),
    activeCard(db, 'user_id', userId),
  ]);
  const { credentials } = await recordsOf(db, userId, await publishedWorks(db, userId));
  const shows = cleanCard(card?.shows, credentials);
  return {
    on: Boolean(card),
    path: card ? cardPath(card.code) : null,
    since: card?.created_at || null,
    shows,
    card: cardOf({ profile, person, credentials, shows }),
    choices: credentials.map(({ key, kind, title, issuer }) => ({ key, kind, title, issuer })),
  };
}
async function publishedWorks(db, userId) {
  const { data, error } = await db
    .from('professional_works')
    .select('id, status, org_id, published, published_at')
    .eq('user_id', userId)
    .eq('status', 'published');
  check(error);
  return data || [];
}

export async function stepCard(userId, step) {
  if (!['on', 'replace', 'off'].includes(step)) throw new Refused('Unknown step.');
  const { error } = await net().rpc('professional_card_act', {
    p_user: userId,
    p_step: step,
    p_code: step === 'off' ? null : newCode(),
    p_wording: CONSENT_WORDING,
  });
  check(error);
}

export async function chooseCard(userId, raw) {
  const db = net();
  const { credentials } = await recordsOf(db, userId, await publishedWorks(db, userId));
  const { error } = await db
    .from('professional_cards')
    .update({ shows: cleanCard(raw, credentials) })
    .eq('user_id', userId)
    .is('revoked_at', null);
  check(error);
}

/** A scanned card. Turned off, replaced, unknown and blocked all read the same: null. */
export async function readCard(code, viewerId = null) {
  const db = net();
  if (!CARD_CODE.test(code || '')) return null;
  const card = await activeCard(db, 'code', code);
  if (!card) return null;
  const userId = card.user_id;
  if (viewerId && viewerId !== userId && (await isBlockedPair(db, viewerId, userId))) return null;
  const [profile, person, works] = await Promise.all([
    ownProfile(db, userId),
    personOf(db, userId),
    publishedWorks(db, userId),
  ]);
  if (!person) return null;
  const { credentials } = await recordsOf(db, userId, works);
  const readable = profile.public_on || (Boolean(viewerId) && profile.network_on);
  const mine = viewerId === userId;
  return {
    card: cardOf({ profile, person, credentials, shows: card.shows }),
    page: readable || mine ? `/p/${profile.handle}` : null,
    mine,
    connection: viewerId && !mine ? await between(db, viewerId, userId) : null,
    employers: viewerId && !mine ? await seatsOf(db, viewerId) : [],
  };
}

/* ── Connections ─────────────────────────────────────────────────────────── */

async function between(db, a, b) {
  const { data, error } = await db
    .from('professional_connections')
    .select('id, from_id, state')
    .or(`and(from_id.eq.${a},to_id.eq.${b}),and(from_id.eq.${b},to_id.eq.${a})`)
    .in('state', ['requested', 'accepted'])
    .limit(1);
  check(error);
  const c = data?.[0];
  return c ? { id: c.id, state: c.state, incoming: c.from_id !== a } : null;
}

/** The person behind a card, a page address or an employer's result, if this viewer may reach them. */
async function personBehind(db, viewerId, { card, page, employer }) {
  if (card) {
    const c = CARD_CODE.test(card) ? await activeCard(db, 'code', card) : null;
    if (!c) throw new Refused('That card is no longer in use.', 404);
    return c.user_id;
  }
  const { data, error } = await db
    .from('professional_profiles')
    .select('user_id, public_on, network_on')
    .eq('handle', String(page || ''))
    .maybeSingle();
  check(error);
  if (!data) throw new Refused('Not found.', 404);
  if (!data.public_on && !data.network_on && !(await maySee(db, viewerId, employer, data.user_id)))
    throw new Refused('Not found.', 404);
  return data.user_id;
}

export async function connect(userId, body) {
  const db = net();
  const employer = isValidUuid(body.employer) ? body.employer : null;
  const to = await personBehind(db, userId, { card: body.card, page: body.page, employer });
  if (to === userId) throw new Refused('That is you.');
  await ownProfile(db, userId); /* so the other person can see who asks */
  const { error } = await db.rpc('professional_connect', {
    p_from: userId,
    p_to: to,
    p_note: text(body.note, 300),
    p_employer: employer,
    p_competition: null,
  });
  if (error?.code === '22023') throw new Refused('You asked them recently.', 409);
  check(error);
  await notify(
    db,
    to,
    'Someone asked to connect',
    'Open Connections on your professional profile to answer.',
  );
}

export async function connectionsOf(userId) {
  const db = net();
  const { data, error } = await db
    .from('professional_connections')
    .select(
      'id, from_id, to_id, note, state, created_at, decided_at, employer:employers (name, state)',
    )
    .or(`from_id.eq.${userId},to_id.eq.${userId}`)
    .in('state', ['requested', 'accepted'])
    .order('created_at', { ascending: false })
    .limit(300);
  check(error);
  const other = (c) => (c.from_id === userId ? c.to_id : c.from_id);
  const ids = (data || []).map(other);
  const [names, blocked, pages] = await Promise.all([
    namesOf(db, ids),
    blockedBothWays(db, userId),
    ids.length
      ? db
          .from('professional_profiles')
          .select('user_id, handle, headline, public_on, network_on')
          .in('user_id', ids)
      : { data: [] },
  ]);
  check(pages.error);
  const page = new Map((pages.data || []).map((p) => [p.user_id, p]));
  return (data || [])
    .filter((c) => names.has(other(c)) && !blocked.has(other(c)))
    .map((c) => {
      const p = page.get(other(c));
      const readable = p && (p.public_on || p.network_on);
      return {
        id: c.id,
        name: names.get(other(c)),
        headline: readable || c.state === 'accepted' || c.to_id === userId ? p?.headline || '' : '',
        page: readable ? `/p/${p.handle}` : null,
        incoming: c.to_id === userId,
        state: c.state,
        note: c.note,
        /* Only an employer that is approved now is named as one. */
        employer: one(c.employer)?.state === 'approved' ? one(c.employer).name : null,
        since: c.decided_at || c.created_at,
      };
    });
}

export async function stepConnection(userId, id, step) {
  const db = net();
  if (!isValidUuid(id) || !(CONNECTION_STEPS.includes(step) || step === 'message'))
    throw new Refused('Not found.', 404);
  const { data: c, error: e } = await db
    .from('professional_connections')
    .select('from_id, to_id, state')
    .eq('id', id)
    .or(`from_id.eq.${userId},to_id.eq.${userId}`)
    .maybeSingle();
  check(e);
  if (!c) throw new Refused('Not found.', 404);
  const other = c.from_id === userId ? c.to_id : c.from_id;
  if (step === 'message') return { conversation: await conversation(db, userId, other, c.state) };
  if (step === 'block') {
    const { error } = await db
      .from('user_blocks')
      .upsert(
        { blocker_id: userId, blocked_id: other },
        { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true },
      );
    check(error);
    step = c.state === 'accepted' ? 'remove' : c.to_id === userId ? 'decline' : 'withdraw';
  }
  const { data, error } = await db.rpc('professional_connection_act', {
    p_id: id,
    p_actor: userId,
    p_step: step,
  });
  check(error);
  if (data === 'accepted')
    await notify(
      db,
      other,
      'Your request to connect was accepted',
      'Open Connections on your professional profile.',
    );
  return { state: data };
}

/** A chat in the app's own inbox, opened straight away between two people who are connected. */
async function conversation(db, userId, other, state) {
  if (state !== 'accepted' || (await isBlockedPair(db, userId, other)))
    throw new Refused('Connect first.', 403);
  const [a, b] = userId < other ? [userId, other] : [other, userId];
  const find = () =>
    db
      .from('conversations')
      .select('id, status')
      .eq('participant_a', a)
      .eq('participant_b', b)
      .maybeSingle();
  let { data: c, error } = await find();
  check(error);
  if (!c) {
    const made = await db
      .from('conversations')
      .insert({
        participant_a: a,
        participant_b: b,
        status: 'active',
        last_message_at: new Date().toISOString(),
      })
      .select('id, status')
      .single();
    if (made.error?.code === '23505') c = (await find()).data;
    else {
      check(made.error);
      c = made.data;
    }
  } else if (c.status !== 'active') {
    ({ error } = await db
      .from('conversations')
      .update({ status: 'active', responded_at: new Date().toISOString() })
      .eq('id', c.id));
    check(error);
  }
  return c.id;
}

/* ── Events ──────────────────────────────────────────────────────────────── */

/** The games this person plays in, whether employers may see them there, and which are let in. */
export async function myEvents(userId, slug = null) {
  const db = net();
  let q = db
    .from('hosted_competition_participants')
    .select(
      'competition_id, game:hosted_competitions!inner (id, slug, name, status, ended_at, trading_ends_at)',
    )
    .eq('user_id', userId)
    .eq('status', 'approved')
    .neq('game.status', 'cancelled')
    .limit(50);
  if (slug) q = q.eq('game.slug', slug);
  const { data, error } = await q;
  check(error);
  const ids = (data || []).map((p) => p.competition_id);
  if (!ids.length) return [];
  const [mine, let_in] = await Promise.all([
    db
      .from('professional_event_people')
      .select('competition_id, is_on')
      .eq('user_id', userId)
      .in('competition_id', ids),
    db
      .from('event_employers')
      .select('competition_id, employer:employers!inner (name, state)')
      .eq('admitted', true)
      .eq('employer.state', 'approved')
      .in('competition_id', ids),
  ]);
  check(mine.error);
  check(let_in.error);
  return (data || []).map((p) => ({
    id: p.competition_id,
    name: one(p.game).name,
    on: mine.data.some((m) => m.competition_id === p.competition_id && m.is_on),
    employers: let_in.data
      .filter((e) => e.competition_id === p.competition_id)
      .map((e) => one(e.employer).name),
  }));
}

export async function chooseEvent(userId, id, on) {
  if (!isValidUuid(id) || typeof on !== 'boolean') throw new Refused('Unknown choice.');
  const { error } = await net().rpc('professional_event_choose', {
    p_user: userId,
    p_competition: id,
    p_on: on,
    p_wording: CONSENT_WORDING,
  });
  if (error?.code === 'P0002') throw new Refused('Start your professional profile first.', 409);
  check(error);
}

/* ── Employers ───────────────────────────────────────────────────────────── */

async function seatsOf(db, userId) {
  const { data, error } = await db
    .from('employer_members')
    .select('role, employer:employers!inner (id, name, state)')
    .eq('user_id', userId)
    .eq('state', 'active')
    .eq('employer.state', 'approved');
  check(error);
  return (data || []).map((m) => ({
    id: one(m.employer).id,
    name: one(m.employer).name,
    role: m.role,
  }));
}
async function maySee(db, viewerId, employerId, subject) {
  if (!isValidUuid(employerId)) return null;
  const { data, error } = await db.rpc('employer_can_see', {
    p_viewer: viewerId,
    p_employer: employerId,
    p_subject: subject,
  });
  check(error);
  return data || null;
}
/** This person's seat at this employer now, or a refusal. */
async function seatAt(db, userId, employerId) {
  const seat = isValidUuid(employerId)
    ? (await seatsOf(db, userId)).find((s) => s.id === employerId)
    : null;
  if (!seat) throw new Refused('Not found.', 404);
  return seat;
}

/** What /employer opens with: seats, invitations and requests of this account. */
export async function employerDesk(userId) {
  const db = net();
  const [seats, invites, requests] = await Promise.all([
    seatsOf(db, userId),
    db
      .from('employer_members')
      .select('employer:employers!inner (id, name, state)')
      .eq('user_id', userId)
      .eq('state', 'invited')
      .eq('employer.state', 'approved'),
    db
      .from('employers')
      .select('name, state, created_at')
      .eq('requested_by', userId)
      .in('state', ['pending', 'rejected', 'suspended', 'revoked'])
      .order('created_at', { ascending: false })
      .limit(5),
  ]);
  check(invites.error);
  check(requests.error);
  return {
    seats,
    invites: invites.data.map((i) => ({ id: one(i.employer).id, name: one(i.employer).name })),
    requests: requests.data,
  };
}

export async function requestEmployer(userId, body) {
  const name = text(body.name, 120);
  const website = body.website ? safeLink(body.website) : null;
  if (name.length < 2) throw new Refused('Give the employer’s name.');
  if (!website) throw new Refused('Give the employer’s own website, starting with https://');
  if (text(body.role, 120).length < 2) throw new Refused('Say what you do there.');
  const { error } = await net().rpc('employer_request', {
    p_user: userId,
    p_name: name,
    p_website: website,
    p_about: text(body.about, 1000),
    p_role: text(body.role, 120),
  });
  if (error?.code === '23505') throw new Refused('You already have a request waiting.', 409);
  check(error);
}

const handleToUser = async (db, handle) => {
  const { data, error } = await db
    .from('professional_profiles')
    .select(PROFILE)
    .eq('handle', String(handle || ''))
    .maybeSingle();
  check(error);
  if (!data) throw new Refused('Not found.', 404);
  return data;
};
async function act(db, viewer, employer, action, extra = {}) {
  const { data, error } = await db.rpc('employer_act', {
    p_viewer: viewer,
    p_employer: employer,
    p_action: action,
    p_subject: null,
    p_label: null,
    p_note: null,
    p_competition: null,
    ...extra,
  });
  check(error);
  return data;
}
const employerView = (db, profile) => pageOf(db, profile, 'employer', { employerMaySee: true });

/** How many pages one search reads, and how many people it can choose from. */
export const SEARCH_READS = 60;
const SEARCH_POOL = 400;

/**
 * People who can be found by this employer now: everyone who said yes to approved employers, or
 * with `event`, the players of one event who said yes there. Alphabetical, never ranked.
 */
export async function searchPeople(userId, employerId, raw) {
  const db = net();
  await seatAt(db, userId, employerId);
  await act(db, userId, employerId, 'search');
  const q = cleanSearch(raw);
  let pool = db.from('professional_profiles').select(PROFILE).limit(SEARCH_POOL);
  if (raw.event) {
    if (!isValidUuid(raw.event)) throw new Refused('Not found.', 404);
    const { data: admitted, error: e1 } = await db
      .from('event_employers')
      .select('competition_id')
      .eq('competition_id', raw.event)
      .eq('employer_id', employerId)
      .eq('admitted', true)
      .maybeSingle();
    check(e1);
    if (!admitted) throw new Refused('Not found.', 404);
    const { data: people, error: e2 } = await db
      .from('professional_event_people')
      .select('user_id')
      .eq('competition_id', raw.event)
      .eq('is_on', true)
      .limit(SEARCH_POOL);
    check(e2);
    if (!people.length) return { people: [], more: false };
    pool = pool.in(
      'user_id',
      people.map((p) => p.user_id),
    );
  } else pool = pool.eq('employer_on', true);
  const { data, error } = await pool;
  check(error);
  /* What the profile's own columns can rule out, before the whole page is read. */
  const likely = data.filter((p) => {
    const d = p.details || {};
    return (
      (!q.interest || (d.specializations || []).includes(q.interest)) &&
      (!q.availability || d.availability === q.availability) &&
      (!q.graduation || p.graduation_year === q.graduation)
    );
  });
  const reads = likely.slice(0, SEARCH_READS);
  const found = [];
  for (let i = 0; i < reads.length; i += 10) {
    const views = await Promise.all(
      reads
        .slice(i, i + 10)
        .map(async (p) =>
          (await maySee(db, userId, employerId, p.user_id)) ? employerView(db, p) : null,
        ),
    );
    found.push(...views.filter((v) => matches(v, q)));
  }
  return {
    people: found.map(summaryOf).sort((a, b) => a.name.localeCompare(b.name)),
    more: likely.length > SEARCH_READS || data.length === SEARCH_POOL,
  };
}

/** One person, as this employer may read them, with this employer's own note. */
export async function viewPerson(userId, employerId, ref) {
  const db = net();
  await seatAt(db, userId, employerId);
  const profile = await handleToUser(db, ref);
  const why = await act(db, userId, employerId, 'view', { p_subject: profile.user_id });
  const [page, saved, connection] = await Promise.all([
    employerView(db, profile),
    db
      .from('employer_candidates')
      .select('label, note')
      .eq('employer_id', employerId)
      .eq('user_id', profile.user_id)
      .maybeSingle(),
    between(db, userId, profile.user_id),
  ]);
  check(saved.error);
  if (!page) throw new Refused('Not found.', 404);
  return { page, why, saved: saved.data || null, connection };
}

export async function savePerson(userId, employerId, { ref, card, label, note }) {
  const db = net();
  await seatAt(db, userId, employerId);
  const subject = card
    ? await personBehind(db, userId, { card })
    : (await handleToUser(db, ref)).user_id;
  const { error } = await db.rpc('employer_act', {
    p_viewer: userId,
    p_employer: employerId,
    p_action: 'save',
    p_subject: subject,
    p_label: typeof label === 'string' ? text(label, 40) : null,
    p_note: typeof note === 'string' ? text(note, 2000) : null,
    p_competition: null,
  });
  if (error?.code === 'P0002')
    throw new Refused(
      'This person has not said yes to employers. You can ask to connect instead.',
      403,
    );
  check(error);
}

export async function dropPerson(userId, employerId, ref) {
  const db = net();
  await seatAt(db, userId, employerId);
  const { error } = await db
    .from('employer_candidates')
    .delete()
    .eq('employer_id', employerId)
    .eq('user_id', (await handleToUser(db, ref)).user_id);
  check(error);
}

/** Saved people whose yes still stands. Someone who took it back is not in the answer, by any name. */
export async function savedPeople(userId, employerId) {
  const db = net();
  await seatAt(db, userId, employerId);
  const { data, error } = await db
    .from('employer_candidates')
    .select('user_id, label, note, updated_at')
    .eq('employer_id', employerId)
    .order('updated_at', { ascending: false })
    .limit(200);
  check(error);
  if (!data.length) return [];
  const { data: profiles, error: e } = await db
    .from('professional_profiles')
    .select(PROFILE)
    .in(
      'user_id',
      data.map((c) => c.user_id),
    );
  check(e);
  const rows = await Promise.all(
    data.map(async (c) => {
      const p = profiles.find((x) => x.user_id === c.user_id);
      if (!p || !(await maySee(db, userId, employerId, c.user_id))) return null;
      const view = await employerView(db, p);
      return view ? { ...summaryOf(view), label: c.label, note: c.note } : null;
    }),
  );
  return rows.filter(Boolean);
}

export async function companyOf(userId, employerId) {
  const db = net();
  const seat = await seatAt(db, userId, employerId);
  const [{ data: e, error }, members, events] = await Promise.all([
    db.from('employers').select('name, website, about').eq('id', employerId).single(),
    db
      .from('employer_members')
      .select('user_id, role, state')
      .eq('employer_id', employerId)
      .neq('state', 'removed'),
    db
      .from('event_employers')
      .select('game:hosted_competitions (id, name, status, trading_ends_at)')
      .eq('employer_id', employerId)
      .eq('admitted', true),
  ]);
  check(error);
  check(members.error);
  check(events.error);
  const names = await namesOf(
    db,
    members.data.map((m) => m.user_id),
  );
  const { data: users, error: e2 } = await db
    .from('profiles')
    .select('id, username')
    .in(
      'id',
      members.data.map((m) => m.user_id),
    );
  check(e2);
  return {
    ...e,
    role: seat.role,
    members: members.data.map((m) => ({
      name: names.get(m.user_id) || 'Former member',
      username: users.find((x) => x.id === m.user_id)?.username || null,
      role: m.role,
      state: m.state,
      me: m.user_id === userId,
    })),
    events: events.data.map((x) => one(x.game)).filter((g) => g && g.status !== 'cancelled'),
  };
}

export async function saveCompany(userId, employerId, body) {
  const db = net();
  if ((await seatAt(db, userId, employerId)).role !== 'admin')
    throw new Refused('You cannot do that.', 403);
  const website = safeLink(body.website);
  if (!website) throw new Refused('A website starts with https://');
  const { error } = await db
    .from('employers')
    .update({ website, about: text(body.about, 1000), updated_at: new Date().toISOString() })
    .eq('id', employerId);
  check(error);
}

/** A colleague is invited, answers, leaves or is removed. The database decides who may. */
export async function stepMember(userId, employerId, { step, username, role }) {
  const db = net();
  if (!isValidUuid(employerId)) throw new Refused('Not found.', 404);
  let subject = userId;
  if (step === 'invite' || (step === 'remove' && username)) {
    await seatAt(db, userId, employerId);
    subject = await accountNamed(db, step === 'invite' ? userId : null, username);
  }
  const { error } = await db.rpc('employer_member_act', {
    p_employer: employerId,
    p_actor: userId,
    p_user: subject,
    p_step: String(step),
    p_role: role === 'admin' ? 'admin' : 'recruiter',
  });
  check(error);
  if (step === 'invite')
    await notify(
      db,
      subject,
      'You were invited to an employer account',
      'Open the employer workspace to answer.',
    );
}

/* ── For administrators ──────────────────────────────────────────────────── */

export async function adminNetwork() {
  const db = net();
  const [employers, events, games, rights] = await Promise.all([
    db
      .from('employers')
      .select(
        'id, name, website, about, state, requested_by, requester_role, created_at, decided_at',
      )
      .order('created_at', { ascending: false })
      .limit(200),
    db.from('event_employers').select('competition_id, employer_id').eq('admitted', true),
    db
      .from('hosted_competitions')
      .select('id, name, status')
      .in('status', ['published', 'active', 'ended', 'finalized'])
      .order('created_at', { ascending: false })
      .limit(100),
    db.from('partner_capabilities').select('user_id, capability').eq('granted', true),
  ]);
  for (const r of [employers, events, games, rights]) check(r.error);
  const names = await namesOf(db, [
    ...employers.data.map((e) => e.requested_by),
    ...rights.data.map((r) => r.user_id),
  ]);
  return {
    employers: employers.data.map(({ requested_by, ...e }) => ({
      ...e,
      by: names.get(requested_by) || 'Former member',
      events: events.data.filter((x) => x.employer_id === e.id).map((x) => x.competition_id),
    })),
    games: games.data,
    capabilities: rights.data.map((r) => ({
      name: names.get(r.user_id) || 'Former member',
      capability: r.capability,
    })),
  };
}
export async function decideEmployer(adminId, { id, step, reason }) {
  if (!isValidUuid(id)) throw new Refused('Not found.', 404);
  const db = net();
  const { data, error } = await db.rpc('employer_decide', {
    p_admin: adminId,
    p_employer: id,
    p_step: String(step),
    p_reason: text(reason, 500),
  });
  if (error?.code === '22023')
    throw new Refused('Give a reason. The step may also not be possible now.', 409);
  check(error);
  const { data: e } = await db
    .from('employers')
    .select('name, requested_by')
    .eq('id', id)
    .maybeSingle();
  if (e?.requested_by && ['approve', 'reject'].includes(step))
    await notify(
      db,
      e.requested_by,
      step === 'approve'
        ? 'Your employer account is approved'
        : 'Your employer account was not approved',
      step === 'approve'
        ? 'Open the employer workspace to begin.'
        : 'Contact Ezana support to ask about it.',
    );
  return { state: data };
}
export async function grantNetwork(
  adminId,
  { kind, employer, event, username, capability, on, reason },
) {
  const db = net();
  const event_ = kind === 'event';
  if (event_ && !(isValidUuid(employer) && isValidUuid(event)))
    throw new Refused('Not found.', 404);
  const { error } = await db.rpc('network_grant', {
    p_admin: adminId,
    p_kind: event_ ? 'event' : 'capability',
    p_to: event_ ? employer : await accountNamed(db, adminId, username),
    p_what: event_ ? event : String(capability),
    p_on: on === true,
    p_reason: text(reason, 500),
  });
  check(error);
}
