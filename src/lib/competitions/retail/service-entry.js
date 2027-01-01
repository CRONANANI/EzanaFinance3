/**
 * Hosted competitions: signing up, joining, leaving, and the aggregate funnel.
 * Server only.
 *
 * hosted_competition_register() decides every registration in one transaction
 * (src: supabase/migrations/20261231200000_*). This file brings it the person, the
 * invitation and the password check, and keeps a registration that is not finished
 * (hosted_competition_registrations), so confirming an email later, or on another
 * device, picks up where it stopped.
 *
 * Three different secrets, never interchangeable:
 *   competition invitation  who may join. It never signs anyone in.
 *   the account             who someone is: password, then the emailed code.
 *   partner invitation      partner onboarding only (partner-invites.js).
 */
import { validatePassword } from '@/lib/auth/password-rules';
import { isMissingSchema, NOT_ENABLED } from './access.js';
import { entryRefusal } from './entry-copy.js';
import { notify } from './messages.js';
import { hashToken, looksLikeToken, verifyPassword } from './secrets.js';
import { describeInvite } from './service-games.js';

const clean = (s, max) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const hashOf = (token) => (looksLikeToken(token) ? hashToken(token) : null);

/* ── The funnel: counts per day, no person ───────────────────── */

const VISITOR_EVENTS = new Set(['landing_view', 'registration_started']);

export async function countEvent(db, gameId, event, source = 'direct') {
  const { error } = await db.rpc('hosted_competition_count_event', {
    p_competition: gameId,
    p_event: event,
    p_source: source,
  });
  if (error) console.warn('[hosted-competitions] funnel:', event, error.message);
}

/** A page view or a click on Join, sent by the page itself (so a link preview never counts). */
export async function recordVisit(db, slug, event, inviteToken) {
  if (!VISITOR_EVENTS.has(event)) return { status: 400, body: { error: 'Unknown event.' } };
  const { data: game } = await db
    .from('hosted_competitions')
    .select('id, status')
    .eq('slug', String(slug).slice(0, 80))
    .maybeSingle();
  if (!game || game.status === 'draft') return { status: 200, body: { ok: true } };
  const invite = inviteToken ? await describeInvite(db, game.id, { token: inviteToken }) : null;
  await countEvent(db, game.id, event, invite?.kind || 'direct');
  return { status: 200, body: { ok: true } };
}

/* ── Joining ─────────────────────────────────────────────────── */

async function register(db, args) {
  const { data, error } = await db.rpc('hosted_competition_register', {
    p_competition: args.gameId,
    p_user: args.userId || null,
    p_display_name: args.displayName || null,
    p_rules_ack: args.rules === true,
    p_invite_hash: args.inviteHash || null,
    p_invite_id: args.inviteId || null,
    p_password_ok: args.passwordOk === true,
    p_email: args.email || null,
  });
  if (!error) return data;
  /* Two people asked for the same name at the same moment. */
  if (error.code === '23505') return { ok: false, code: 'name_taken' };
  throw new Error(`register: ${error.message}`);
}

/**
 * Join, or finish joining. Safe to repeat: it answers with the entry that exists.
 * With no body it finishes the saved registration.
 */
export async function joinGame(
  db,
  user,
  id,
  body = {},
  { inviteToken = null, now = new Date() } = {},
) {
  if (!user?.id) return { status: 401, body: { error: 'Sign in to join.', code: 'signin' } };
  const { data: game, error } = await db
    .from('hosted_competitions')
    .select('id, slug, status, password_hash, join_mode')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`join lookup: ${error.message}`);
  }
  if (!game || game.status === 'draft') return entryRefusal('not_found');

  const { data: kept } = await db
    .from('hosted_competition_registrations')
    .select('*')
    .eq('competition_id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  const saved = kept && Date.parse(kept.expires_at) > now.getTime() ? kept : null;
  const displayName = clean(body.displayName, 30) || saved?.display_name || '';
  const rules = body.acknowledgeRules === true || Boolean(saved?.rules_acknowledged_at);
  const passwordOk =
    Boolean(saved?.password_ok) ||
    (game.join_mode === 'password' &&
      Boolean(body.gamePassword) &&
      verifyPassword(String(body.gamePassword), game.password_hash));
  const r = await register(db, {
    gameId: id,
    userId: user.id,
    displayName,
    rules,
    inviteHash: hashOf(inviteToken),
    inviteId: saved?.invite_id,
    passwordOk,
  });

  if (!r.ok) {
    if (r.code === 'verify_email') {
      /* Keep what they typed: the code may be confirmed elsewhere, or tomorrow. */
      const invite = await describeInvite(db, id, {
        token: inviteToken,
        inviteId: saved?.invite_id,
        email: user.email,
      });
      await saveRegistration(db, {
        competition_id: id,
        user_id: user.id,
        invite_id: invite?.code === 'ok' ? invite.id : saved?.invite_id || null,
        display_name: displayName || null,
        rules_acknowledged_at: rules ? saved?.rules_acknowledged_at || now.toISOString() : null,
        password_ok: passwordOk,
      });
    }
    return entryRefusal(r.code);
  }
  if (!r.replayed) {
    await Promise.all([
      tagWaitlist(db, user, game.slug),
      notify(
        db,
        id,
        [{ userId: user.id, kind: r.status === 'approved' ? 'registered' : 'requested' }],
        { limit: 2 },
      ),
      /* A saved registration was waiting for the address to be confirmed. */
      saved ? countEvent(db, id, 'email_verified') : null,
    ]);
  }
  return {
    status: r.replayed ? 200 : 201,
    body: { participant: { id: r.participant_id, status: r.status }, already: Boolean(r.replayed) },
  };
}

async function saveRegistration(db, row) {
  const { error } = await db
    .from('hosted_competition_registrations')
    .upsert(
      { ...row, expires_at: new Date(Date.now() + 30 * 86400000).toISOString() },
      { onConflict: 'competition_id,user_id' },
    );
  if (error) throw new Error(`save registration: ${error.message}`);
}

/** Leave a competition. The portfolio is kept, and the host can restore it. */
export async function leaveGame(db, user, id) {
  if (!user?.id) return { status: 401, body: { error: 'Sign in first.' } };
  const { data: p } = await db
    .from('hosted_competition_participants')
    .select('id')
    .eq('competition_id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!p) return { status: 404, body: { error: 'You are not in this competition.' } };
  const { data, error } = await db.rpc('hosted_competition_decide', {
    p_competition: id,
    p_participant: p.id,
    p_action: 'withdraw',
    p_actor: user.id,
    p_reason: null,
  });
  if (error) throw new Error(`leave: ${error.message}`);
  if (!data?.ok) return { status: 409, body: { error: 'This entry cannot be withdrawn now.' } };
  return { status: 200, body: { status: 'withdrawn' } };
}

/* ── A new account from a competition page ───────────────────── */

/** The waitlist entry of someone who came through a competition. Safe to repeat; an existing one is left alone. */
async function tagWaitlist(db, user, slug, { names, meta = {} } = {}) {
  const email = String(user.email || '').toLowerCase();
  if (!email || (!names && user.app_metadata?.access_scope !== 'competition')) return;
  const { data: has } = await db.from('waitlist').select('id').eq('email', email).maybeSingle();
  if (has) return;
  const first = names?.firstName || user.user_metadata?.first_name || '';
  const last = names?.lastName || user.user_metadata?.last_name || '';
  const { error } = await db.from('waitlist').insert({
    email,
    full_name: `${first} ${last}`.trim() || null,
    referral_source: 'competition',
    ip_address: meta.ip || 'unknown',
    user_agent: String(meta.userAgent || 'unknown').slice(0, 400),
    status: 'pending',
    metadata: { first_name: first, last_name: last, source: 'competition', competition_slug: slug },
  });
  /* Not a reason to stop: joining tries again. */
  if (error && error.code !== '23505')
    console.error('[hosted-competitions] waitlist tag failed:', error.message);
}

/**
 * Create a competition-only account. Whether this person could join is checked
 * first, in the same words as joining itself, so nobody gets an account for a
 * private competition they cannot enter. Their email is not confirmed by this: the
 * six-digit code does that (/api/auth/send-verification, /api/auth/verify-code).
 */
export async function signupForGame(db, body = {}, meta = {}) {
  const slug = String(body.slug || '').slice(0, 80);
  const { data: game, error } = await db
    .from('hosted_competitions')
    .select('id, slug, status, join_mode, password_hash')
    .eq('slug', slug)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`signup lookup: ${error.message}`);
  }
  if (!game || game.status === 'draft') return entryRefusal('not_found');

  const email = String(body.email || '')
    .trim()
    .toLowerCase();
  const firstName = clean(body.firstName, 60);
  const lastName = clean(body.lastName, 60);
  const displayName = clean(body.displayName, 30);
  const fields = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    fields.email = 'Enter a valid email.';
  if (!firstName) fields.firstName = 'Enter your first name.';
  if (!lastName) fields.lastName = 'Enter your last name.';
  if (displayName.length < 2) fields.displayName = 'Use 2 to 30 characters.';
  if (body.ageConfirmed !== true) fields.ageConfirmed = 'You need to be 18 or older to take part.';
  if (body.acknowledgeRules !== true)
    fields.acknowledgeRules = 'Accept the rules and terms to continue.';
  const pwErrors = validatePassword(String(body.password || ''));
  if (pwErrors.length) fields.password = `The password needs: ${pwErrors.join(', ')}.`;
  if (Object.keys(fields).length)
    return { status: 422, body: { error: 'Check the highlighted fields.', fields } };

  const passwordOk =
    game.join_mode === 'password' &&
    Boolean(body.gamePassword) &&
    verifyPassword(String(body.gamePassword), game.password_hash);
  const check = await register(db, {
    gameId: game.id,
    displayName,
    email,
    inviteHash: hashOf(meta.inviteToken),
    passwordOk,
  });
  if (!check.ok) return entryRefusal(check.code);

  const { data: created, error: createErr } = await db.auth.admin.createUser({
    email,
    password: String(body.password),
    email_confirm: true,
    app_metadata: { access_scope: 'competition', competition_slug: game.slug },
    user_metadata: {
      full_name: `${firstName} ${lastName}`,
      first_name: firstName,
      last_name: lastName,
      age_confirmed: true,
      age_confirmed_at: new Date().toISOString(),
      signup_source: 'competition',
    },
  });
  if (createErr || !created?.user) {
    const msg = String(createErr?.message || '');
    if (/already.*(registered|exists)/i.test(msg) || createErr?.code === 'email_exists')
      return entryRefusal('exists');
    throw new Error(`signup createUser: ${msg}`);
  }
  await saveRegistration(db, {
    competition_id: game.id,
    user_id: created.user.id,
    invite_id: check.invite_id || null,
    display_name: displayName,
    rules_acknowledged_at: new Date().toISOString(),
    password_ok: passwordOk,
  });
  await Promise.all([
    tagWaitlist(db, { email }, game.slug, { names: { firstName, lastName }, meta }),
    countEvent(db, game.id, 'account_created', meta.source || 'direct'),
  ]);
  return { status: 201, body: { ok: true, email } };
}

/** A participant would like the rest of Ezana. One click, once; nothing about the competition changes. */
export async function requestFullAccess(db, user, id) {
  if (user?.app_metadata?.access_scope !== 'competition')
    return { status: 200, body: { ok: true, already: true } };
  const email = String(user.email || '').toLowerCase();
  const { data: wl } = await db
    .from('waitlist')
    .select('id, metadata')
    .eq('email', email)
    .maybeSingle();
  if (!wl)
    return {
      status: 409,
      body: { error: 'We could not find your place on the waitlist. Contact support@ezana.world.' },
    };
  if (wl.metadata?.full_access_requested_at)
    return { status: 200, body: { ok: true, already: true } };
  const { error } = await db
    .from('waitlist')
    .update({
      metadata: { ...(wl.metadata || {}), full_access_requested_at: new Date().toISOString() },
    })
    .eq('id', wl.id);
  if (error) throw new Error(`full access: ${error.message}`);
  if (/^[0-9a-f-]{36}$/i.test(String(id || ''))) await countEvent(db, id, 'full_access_request');
  return { status: 200, body: { ok: true } };
}
