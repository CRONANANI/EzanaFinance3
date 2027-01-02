import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { Refused, accountNamed, check, namesOf, open } from '@/lib/professional/server';
import { insertNotificationAndPush } from '@/lib/push/fanout';
import { isValidUuid } from '@/lib/uuid';
import { safeLink, text } from '@/lib/professional/model';
import {
  applicantStatus,
  cleanApplication,
  cleanListing,
  councilView,
  formIsOpen,
  listingLine,
} from './model';

/**
 * The Council Directory, claims, pilots and public applications. The tables answer only to the
 * server's key; each step is a function of docs/security/sql/25_COUNCIL_DIRECTORY.md that checks
 * the person again. A page shows what `councilView` lets through and nothing of Team Hub.
 */
function dir() {
  if (process.env.COUNCIL_DIRECTORY === 'off') throw new Refused('This is not open yet.', 503);
  return open();
}
const one = (x) => (Array.isArray(x) ? x[0] : x);
const digest = (v) => createHash('sha256').update(v).digest('hex');
const COLUMNS =
  'id, slug, org_id, name, university, country, region, website, about, mandate, fund_type, specializations, collaborating, sections, listed, suspended, verified_at, updated_at';
const notify = (db, user_id, title, content) =>
  insertNotificationAndPush(db, { user_id, title, content, type: 'community' }).catch(() => {});

/** Which of these listings someone speaks for, and what each linked council has open. */
async function withFacts(db, rows) {
  if (!rows.length) return [];
  const ids = rows.map((l) => l.id);
  const orgs = rows.map((l) => l.org_id).filter(Boolean);
  const none = { data: [], error: null };
  const [managers, executives, forms, teams] = await Promise.all([
    db
      .from('council_listing_managers')
      .select('listing_id')
      .eq('active', true)
      .in('listing_id', ids),
    orgs.length
      ? db
          .from('org_members')
          .select('org_id, org:organizations!inner (is_active)')
          .eq('role', 'executive')
          .eq('is_active', true)
          .eq('org.is_active', true)
          .in('org_id', orgs)
      : none,
    orgs.length
      ? db
          .from('org_application_forms')
          .select(
            'org_id, cohort_id, title, public_slug, is_open, public_page, opens_at, closes_at',
          )
          .eq('is_open', true)
          .eq('public_page', true)
          .in('org_id', orgs)
      : none,
    orgs.length
      ? db
          .from('pitch_teams')
          .select(
            'id, org_id, team_name, competition:pitch_competitions!inner (id, name, ends_at, results_visible)',
          )
          .eq('competition.results_visible', true)
          .in('org_id', orgs)
          .limit(500)
      : none,
  ]);
  for (const r of [managers, executives, forms, teams]) check(r.error);
  return rows.map((l) => {
    const mine = (list) => list.filter((x) => l.org_id && x.org_id === l.org_id);
    const openForms = mine(forms.data).filter((f) => formIsOpen(f));
    const played = mine(teams.data);
    return {
      ...l,
      claimed: managers.data.some((m) => m.listing_id === l.id) || mine(executives.data).length > 0,
      openForms,
      played,
      recruiting: openForms.length > 0 && l.sections?.recruitment !== 'off',
      competed: played.length > 0 && l.sections?.competitions !== 'off',
    };
  });
}

/** Everything in the directory. A rating or a history is not needed to be in it. */
export async function readDirectory() {
  const db = dir();
  const { data, error } = await db
    .from('council_listings')
    .select(COLUMNS)
    .eq('listed', true)
    .eq('suspended', false)
    .order('university')
    .limit(1000);
  check(error);
  return (await withFacts(db, data)).map(listingLine);
}

async function bySlug(db, slug) {
  if (!/^[a-z0-9-]{3,60}$/.test(slug || '')) return null;
  const { data, error } = await db
    .from('council_listings')
    .select(COLUMNS)
    .eq('slug', slug)
    .maybeSingle();
  check(error);
  return data ? (await withFacts(db, [data]))[0] : null;
}

async function dataOf(db, l) {
  if (!l.claimed || !l.org_id) return {};
  const [people, works, metrics, results] = await Promise.all([
    db.from('council_listing_people').select('user_id').eq('listing_id', l.id).eq('is_on', true),
    db
      .from('professional_works')
      .select('user_id, status, visibility, published, published_at')
      .eq('org_id', l.org_id)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(30),
    db
      .from('council_fund_metrics')
      .select(
        'roi_pct, sharpe, max_drawdown_pct, volatility_pct, benchmark_alpha_pct, period_label, self_reported, updated_at',
      )
      .eq('org_id', l.org_id)
      .maybeSingle(),
    l.played.length
      ? db
          .from('pitch_results')
          .select('competition_id, team_id, rank')
          .in(
            'competition_id',
            l.played.map((t) => one(t.competition).id),
          )
      : { data: [], error: null },
  ]);
  for (const r of [people, works, metrics, results]) check(r.error);
  /* Named only while they are a member, by the council's own record. */
  const { data: seats, error } = people.data.length
    ? await db
        .from('org_members')
        .select('user_id, title, role')
        .eq('org_id', l.org_id)
        .eq('is_active', true)
        .in(
          'user_id',
          people.data.map((p) => p.user_id),
        )
    : { data: [], error: null };
  check(error);
  const names = await namesOf(db, [
    ...seats.map((m) => m.user_id),
    ...works.data.map((w) => w.user_id),
  ]);
  const ROLE = {
    executive: 'Executive',
    portfolio_manager: 'Portfolio manager',
    analyst: 'Analyst',
  };
  return {
    people: seats
      .filter((m) => names.has(m.user_id))
      .map((m) => ({ name: names.get(m.user_id), title: m.title || ROLE[m.role] || 'Member' }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    works: works.data.map((w) => ({ ...w, author: names.get(w.user_id) || null })),
    metrics: metrics.data,
    results: l.played.map((t) => {
      const c = one(t.competition);
      const all = results.data.filter((r) => r.competition_id === c.id);
      return {
        name: c.name,
        team: t.team_name,
        rank: all.find((r) => r.team_id === t.id)?.rank ?? null,
        field: all.length || null,
        ended: c.ends_at,
      };
    }),
    forms: l.openForms.map((f) => ({
      title: f.title || 'Apply to this council',
      slug: f.public_slug,
      closes_at: f.closes_at,
    })),
  };
}

const canManage = async (db, userId, id) => {
  if (!userId) return false;
  const { data, error } = await db.rpc('council_listing_can_manage', {
    p_user: userId,
    p_listing: id,
  });
  check(error);
  return data === true;
};

/** One council's page for this reader, and what they may do on it. */
export async function readCouncil(slug, userId = null) {
  const db = dir();
  const l = await bySlug(db, slug);
  if (!l) return null;
  const manages = await canManage(db, userId, l.id);
  const view = councilView(l, await dataOf(db, l), userId ? 'network' : 'public');
  if (!view && !manages) return null;
  let me = null;
  let claim = null;
  if (userId) {
    const [seat, named, asked] = await Promise.all([
      l.org_id
        ? db
            .from('org_members')
            .select('id')
            .eq('org_id', l.org_id)
            .eq('user_id', userId)
            .eq('is_active', true)
            .maybeSingle()
        : { data: null },
      db
        .from('council_listing_people')
        .select('is_on')
        .eq('listing_id', l.id)
        .eq('user_id', userId)
        .maybeSingle(),
      db
        .from('council_claims')
        .select('id, state')
        .eq('listing_id', l.id)
        .eq('user_id', userId)
        .in('state', ['requested', 'review'])
        .maybeSingle(),
    ]);
    check(named.error);
    check(asked.error);
    if (seat.data) me = { named: named.data?.is_on === true };
    claim = asked.data || null;
  }
  return { id: l.id, view, manages, me, claim, suspended: l.suspended };
}

/** For the person who keeps the page: the words as stored, and the page as each reader gets it. */
export async function councilDesk(userId, slug) {
  const db = dir();
  const l = await bySlug(db, slug);
  if (!l || !(await canManage(db, userId, l.id))) throw new Refused('Not found.', 404);
  const data = await dataOf(db, l);
  const { listing } = cleanListing(l);
  return {
    id: l.id,
    slug: l.slug,
    name: l.name,
    university: l.university,
    listed: l.listed,
    suspended: l.suspended,
    linked: Boolean(l.org_id),
    listing,
    views: {
      public: councilView(l, data, 'public', { preview: true }),
      network: councilView(l, data, 'network', { preview: true }),
    },
  };
}

export async function saveListing(userId, id, raw) {
  if (!isValidUuid(id)) throw new Refused('Not found.', 404);
  const { listing, problem } = cleanListing(raw);
  if (problem) throw new Refused(problem);
  const { error } = await dir().rpc('council_listing_save', {
    p_actor: userId,
    p_listing: id,
    p_data: listing,
  });
  check(error);
}

/** { step: 'name_me' | 'claim' | 'withdraw' }, by a signed-in reader for themselves. */
export async function stepCouncil(userId, id, body) {
  const db = dir();
  if (!isValidUuid(id)) throw new Refused('Not found.', 404);
  let r;
  if (body.step === 'name_me')
    r = await db.rpc('council_listing_name_me', {
      p_user: userId,
      p_listing: id,
      p_on: body.on === true,
    });
  else if (body.step === 'claim') {
    const role = text(body.role, 120);
    const evidence = text(body.evidence, 1500);
    if (role.length < 2) throw new Refused('Say what you do at the council.');
    if (evidence.length < 20)
      throw new Refused('Say how Ezana can check it, in a sentence or two.');
    r = await db.rpc('council_claim_ask', {
      p_user: userId,
      p_listing: id,
      p_role: role,
      p_evidence: evidence,
    });
  } else if (body.step === 'withdraw' && isValidUuid(body.claim))
    r = await db.rpc('council_claim_act', {
      p_actor: userId,
      p_claim: body.claim,
      p_step: 'withdraw',
      p_reason: null,
    });
  else throw new Refused('Unknown step.');
  check(r.error);
}

/* ── Public applications ─────────────────────────────────────────────────── */

async function formOf(db, slug) {
  if (!/^[A-Za-z0-9-]{6,60}$/.test(slug || '')) return null;
  const { data, error } = await db
    .from('org_application_forms')
    .select(
      'id, cohort_id, title, intro, eligibility, fields, is_open, public_page, opens_at, closes_at, org:organizations!inner (id, name, university_name, is_active)',
    )
    .eq('public_slug', slug)
    .eq('public_page', true)
    .maybeSingle();
  check(error);
  return data && one(data.org).is_active ? { ...data, org: one(data.org) } : null;
}

/** The application page. A form without a page of its own reads as not there. */
export async function readForm(slug) {
  const f = await formOf(dir(), slug);
  if (!f) return null;
  return {
    title: f.title || `Apply to ${f.org.name}`,
    council: f.org.name,
    university: f.org.university_name,
    intro: f.intro || '',
    eligibility: f.eligibility || '',
    opens: f.opens_at,
    closes: f.closes_at,
    open: formIsOpen(f),
    fields: (f.fields || []).map(({ kind, label, required, options }) => ({
      kind,
      label,
      required: Boolean(required),
      options: options || [],
    })),
  };
}

export async function applyTo(slug, body) {
  const db = dir();
  const f = await formOf(db, slug);
  if (!f || !formIsOpen(f)) throw new Refused('This form is closed.', 409);
  /* A field no person sees. Filled in, it is answered like any other and kept nowhere. */
  if (body.company) return { key: randomBytes(32).toString('base64url') };
  const { application, email, problem } = cleanApplication(body, f.fields || []);
  if (problem) throw new Refused(problem);
  const key = randomBytes(32).toString('base64url');
  const { error } = await db.rpc('council_apply', {
    p_slug: slug,
    p_email_digest: digest(`${f.id}:${email}`),
    p_key_digest: digest(key),
    p_data: application,
  });
  if (error?.code === '23505')
    throw new Refused(
      'An application with this email address is already in. The council has it.',
      409,
    );
  if (error?.code === '22023') throw new Refused('This form is closed.', 409);
  check(error);
  return { key };
}

export async function followApplication(key) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(key || '')) throw new Refused('Not found.', 404);
  const { data, error } = await dir()
    .from('council_applications')
    .select('created_at, applicant:org_applicants!inner (stage)')
    .eq('key_digest', digest(key))
    .maybeSingle();
  check(error);
  if (!data) throw new Refused('Not found.', 404);
  return { status: applicantStatus(one(data.applicant).stage), sent: data.created_at };
}

/* ── For administrators ──────────────────────────────────────────────────── */

export async function adminCouncils() {
  const db = dir();
  const [listings, claims, pilots, passes, orgs, managers] = await Promise.all([
    db.from('council_listings').select(COLUMNS).order('university').limit(1000),
    db
      .from('council_claims')
      .select('id, listing_id, user_id, role, evidence, state, created_at')
      .in('state', ['requested', 'review'])
      .order('created_at'),
    db
      .from('council_pilots')
      .select('listing_id, representative, starts_on, ends_on, stage, entitlement, notes'),
    db
      .from('demo_passes')
      .select('id, label, scenes, expires_at, revoked_at, opens, last_opened_at')
      .order('created_at', { ascending: false })
      .limit(100),
    db
      .from('organizations')
      .select('id, name, university_name')
      .eq('is_active', true)
      .order('university_name')
      .limit(500),
    db.from('council_listing_managers').select('listing_id, user_id').eq('active', true),
  ]);
  for (const r of [listings, claims, pilots, passes, orgs, managers]) check(r.error);
  const names = await namesOf(db, [
    ...claims.data.map((c) => c.user_id),
    ...pilots.data.map((p) => p.representative),
    ...managers.data.map((m) => m.user_id),
  ]);
  const name = (id) => names.get(id) || 'Former member';
  return {
    listings: (await withFacts(db, listings.data)).map((l) => ({
      ...listingLine(l),
      id: l.id,
      org: l.org_id,
      website: l.website,
      listed: l.listed,
      suspended: l.suspended,
      managers: managers.data
        .filter((m) => m.listing_id === l.id)
        .map((m) => ({ id: m.user_id, name: name(m.user_id) })),
      pilot:
        pilots.data
          .filter((p) => p.listing_id === l.id)
          .map(({ representative, ...p }) => ({
            ...p,
            by: representative ? name(representative) : '',
          }))[0] || null,
    })),
    claims: claims.data.map(({ user_id, ...c }) => ({ ...c, by: name(user_id) })),
    passes: passes.data,
    councils: orgs.data.map((o) => ({ id: o.id, name: `${o.university_name}, ${o.name}` })),
  };
}

const LISTING_STEPS = [
  'list',
  'hide',
  'verify',
  'unverify',
  'suspend',
  'restore',
  'link',
  'remove_manager',
];
export const DEMO_SCENES = ['council', 'host', 'player', 'card', 'employer'];

/** One change by an administrator: { kind: 'create' | 'listing' | 'claim' | 'pilot' | 'pass', … }. */
export async function changeCouncils(adminId, b) {
  const db = dir();
  let r;
  let out = {};
  if (b.kind === 'create') {
    const name = text(b.name, 120);
    const university = text(b.university, 120);
    if (name.length < 2 || university.length < 2)
      throw new Refused('Give the council and its university.');
    if (b.website && !safeLink(b.website)) throw new Refused('A website starts with https://');
    const slug = `${name}`
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/, '');
    r = await db.rpc('council_listing_admin', {
      p_admin: adminId,
      p_listing: null,
      p_step: 'create',
      p_data: {
        slug,
        name,
        university,
        country: text(b.country, 60),
        region: text(b.region, 60),
        website: b.website ? safeLink(b.website) : '',
      },
    });
    if (r.error?.code === '23505')
      throw new Refused('A council with that name is already there.', 409);
  } else if (b.kind === 'pass') {
    if (b.end)
      r = await db.rpc('demo_pass_act', { p_admin: adminId, p_step: 'end', p_data: { id: b.end } });
    else {
      const scenes = (Array.isArray(b.scenes) ? b.scenes : []).filter((s) =>
        DEMO_SCENES.includes(s),
      );
      if (text(b.label, 80).length < 2 || !scenes.length)
        throw new Refused('Say who it is for and what it shows.');
      if (![3, 7, 14, 30].includes(b.days)) throw new Refused('Choose how long it works.');
      const token = randomBytes(32).toString('base64url');
      r = await db.rpc('demo_pass_act', {
        p_admin: adminId,
        p_step: 'make',
        p_data: { digest: digest(token), label: text(b.label, 80), scenes, days: b.days },
      });
      out = { path: `/demo#k=${token}` };
    }
  } else {
    if (!isValidUuid(b.id)) throw new Refused('Not found.', 404);
    if (b.kind === 'claim') {
      const { data: c } = await db
        .from('council_claims')
        .select('user_id')
        .eq('id', b.id)
        .maybeSingle();
      r = await db.rpc('council_claim_act', {
        p_actor: adminId,
        p_claim: b.id,
        p_step: String(b.step),
        p_reason: text(b.reason, 500),
      });
      if (!r.error && c && ['approve', 'reject'].includes(b.step))
        await notify(
          db,
          c.user_id,
          b.step === 'approve' ? 'Your claim was accepted' : 'Your claim was not accepted',
          b.step === 'approve'
            ? 'You can now keep the council’s page in the Council Directory.'
            : 'Contact Ezana support to ask about it.',
        );
    } else if (b.kind === 'pilot') {
      const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
      r = await db.rpc('council_pilot_save', {
        p_admin: adminId,
        p_listing: b.id,
        p_data: {
          representative: b.username ? await accountNamed(db, null, b.username) : '',
          starts_on: day(b.starts_on),
          ends_on: day(b.ends_on),
          stage: String(b.stage || 'invited'),
          entitlement: text(b.entitlement, 300),
          notes: text(b.notes, 4000),
        },
      });
      if (r.error?.code === '23514')
        throw new Refused('A pilot ends within 120 days of its start.', 409);
    } else if (b.kind === 'listing' && LISTING_STEPS.includes(b.step)) {
      if (b.org && !isValidUuid(b.org)) throw new Refused('Not found.', 404);
      r = await db.rpc('council_listing_admin', {
        p_admin: adminId,
        p_listing: b.id,
        p_step: b.step,
        p_data: {
          org: b.org || '',
          user: isValidUuid(b.user) ? b.user : null,
          reason: text(b.reason, 500),
        },
      });
      if (r.error?.code === '22023')
        throw new Refused('Nobody speaks for this council yet, so it cannot be verified.', 409);
      if (r.error?.code === '23505') throw new Refused('That council already has a listing.', 409);
    } else throw new Refused('Unknown step.');
  }
  check(r.error);
  return out;
}

/** What a demonstration pass opens, or null once it has ended. It reads no account and no council. */
export async function openDemo(token) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token || '')) return null;
  const { data, error } = await dir().rpc('demo_pass_act', {
    p_admin: null,
    p_step: 'open',
    p_data: { digest: digest(token) },
  });
  check(error);
  return Array.isArray(data) && data.length ? data : null;
}
