/**
 * Hosted competitions: creating, editing and publishing games, the public
 * game view, joining, and sign-up from a game page. Server only.
 *
 * Each handler takes the service-role client and the verified user, and
 * returns { status, body }. Routes stay thin.
 */
import { httpUrlOrNull } from '@/lib/sanitize';
import { validatePassword } from '@/lib/auth/password-rules';
import {
  changedRuleKeys,
  describeRules,
  GROUP_TYPES,
  LOCKED_AFTER_START,
  normalizeRules,
} from './rules.js';
import { gamePhase, PHASE_LABEL, registrationOpen } from './phase.js';
import { hostStanding, isGameHost, isMissingSchema, NOT_ENABLED, requireHostedGame } from './access.js';
import { hashPassword, hashToken, looksLikeToken, makeSlug, verifyPassword } from './secrets.js';

const NAME_MAX = 80;
const DESC_MAX = 2000;
const JOIN_MODES = ['open', 'request', 'invite', 'password'];

const iso = (v) => {
  if (v == null || v === '') return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
};
const clean = (s, max) =>
  typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

export async function audit(db, gameId, actorId, action, detail = {}) {
  const { error } = await db
    .from('hosted_competition_audit_log')
    .insert({ competition_id: gameId, actor_user_id: actorId || null, action, detail });
  if (error) console.error('[hosted-competitions] audit failed:', action, error.message);
}

/**
 * Validate the editable game fields. Returns { fields, errors }.
 * `current` is the stored game when editing (for cross-field checks).
 */
export function validateGameInput(body = {}, current = null) {
  const errors = {};
  const f = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  if (!current || has('name')) {
    f.name = clean(body.name, NAME_MAX);
    if (f.name.length < 3) errors.name = 'Give the game a name of at least 3 characters.';
  }
  if (has('description')) f.description = clean(body.description, DESC_MAX) || null;
  if (has('groupType')) {
    const g = String(body.groupType || '');
    f.group_type = GROUP_TYPES.some((o) => o.value === g) ? g || null : null;
  }
  if (has('tags')) {
    f.tags = (Array.isArray(body.tags) ? body.tags : [])
      .map((t) => clean(String(t), 24).toLowerCase())
      .filter(Boolean)
      .slice(0, 5);
  }
  if (has('bannerUrl')) {
    const u = body.bannerUrl ? httpUrlOrNull(body.bannerUrl) : null;
    if (body.bannerUrl && !u) errors.bannerUrl = 'Use a full https:// image link.';
    f.banner_url = u;
  }
  if (has('expectedPlayers')) {
    const n = body.expectedPlayers === '' || body.expectedPlayers == null ? null : Number(body.expectedPlayers);
    if (n != null && (!Number.isInteger(n) || n < 1 || n > 100000)) errors.expectedPlayers = 'Enter a whole number of players.';
    f.expected_players = n;
  }
  if (has('capacity')) {
    const n = body.capacity === '' || body.capacity == null ? null : Number(body.capacity);
    if (n != null && (!Number.isInteger(n) || n < 2 || n > 10000)) errors.capacity = 'A player cap is between 2 and 10,000.';
    f.capacity = n;
  }
  if (has('visibility')) f.visibility = body.visibility === 'unlisted' ? 'unlisted' : 'public';
  if (has('joinMode')) {
    f.join_mode = JOIN_MODES.includes(body.joinMode) ? body.joinMode : 'open';
  }
  const mode = f.join_mode || current?.join_mode || 'open';
  if (has('password') && body.password) {
    const pw = String(body.password);
    if (pw.length < 6 || pw.length > 64) errors.password = 'A game password is 6 to 64 characters.';
    else f.password_hash = hashPassword(pw);
  }
  if (mode === 'password' && !f.password_hash && !current?.password_hash) {
    errors.password = 'Set a password for a password game.';
  }
  if (mode !== 'password' && has('joinMode')) f.password_hash = null;

  for (const [k, col] of [
    ['registrationStartsAt', 'registration_starts_at'],
    ['registrationEndsAt', 'registration_ends_at'],
    ['tradingStartsAt', 'trading_starts_at'],
    ['tradingEndsAt', 'trading_ends_at'],
  ]) {
    if (has(k)) {
      const v = iso(body[k]);
      if (v === undefined) errors[k] = 'Enter a valid date and time.';
      else f[col] = v;
    }
  }
  const pick = (col) => (col in f ? f[col] : current?.[col] ?? null);
  const rs = pick('registration_starts_at');
  const re = pick('registration_ends_at');
  const ts = pick('trading_starts_at');
  const te = pick('trading_ends_at');
  if (ts && te && Date.parse(te) <= Date.parse(ts)) errors.tradingEndsAt = 'Trading must end after it starts.';
  if (rs && ts && Date.parse(rs) > Date.parse(ts)) errors.registrationStartsAt = 'Registration must open before trading starts.';
  if (rs && re && Date.parse(re) < Date.parse(rs)) errors.registrationEndsAt = 'Registration must close after it opens.';
  if (re && te && Date.parse(re) > Date.parse(te)) errors.registrationEndsAt = 'Registration must close before trading ends.';

  if (!current || has('rules') || has('startingCash')) {
    const { rules, errors: rErr } = normalizeRules(
      { ...(current?.rules || {}), ...(body.rules || {}) },
      { startingCash: body.startingCash ?? body.rules?.startingCash ?? current?.starting_cash },
    );
    Object.assign(errors, rErr);
    f.rules = rules;
    f.starting_cash = rules.startingCash;
    f.currency = rules.currency;
  }
  return { fields: f, errors };
}

/** Shape a game row for its host (never the password hash). */
export function hostGameView(game, now = new Date()) {
  const { password_hash: _pw, ...rest } = game;
  return {
    ...rest,
    has_password: Boolean(game.password_hash),
    phase: gamePhase(game, now),
    phase_label: PHASE_LABEL[gamePhase(game, now)],
    rule_lines: describeRules(game.rules || normalizeRules({}).rules),
  };
}

export async function createGame(db, user, body) {
  const standing = await hostStanding(db, user);
  if (!standing.enabled) return NOT_ENABLED;
  if (!standing.canHost) return { status: 403, body: { error: 'Your partner account does not have hosting turned on.' } };
  const { fields, errors } = validateGameInput(body, null);
  if (Object.keys(errors).length) return { status: 422, body: { error: 'Check the highlighted fields.', fields: errors } };

  const row = { ...fields, host_user_id: user.id, slug: makeSlug(fields.name), status: 'draft', rules_version: 1 };
  const { data: game, error } = await db.from('hosted_competitions').insert(row).select('*').single();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`create game: ${error.message}`);
  }
  await db.from('hosted_competition_rule_versions').insert({
    competition_id: game.id,
    version: 1,
    rules: game.rules,
    changed_by: user.id,
    change_note: 'Created',
  });
  await audit(db, game.id, user.id, 'created', { name: game.name });
  return { status: 201, body: { game: hostGameView(game) } };
}

export async function updateGame(db, user, id, body, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const current = got.game;
  const phase = gamePhase(current, now);
  if (['finalized', 'cancelled', 'ended'].includes(phase)) {
    return { status: 409, body: { error: 'This game is over and can no longer be edited.' } };
  }
  const { fields, errors } = validateGameInput(body, current);
  if (Object.keys(errors).length) return { status: 422, body: { error: 'Check the highlighted fields.', fields: errors } };

  const started = phase === 'trading';
  const ruleChanges = fields.rules ? changedRuleKeys(current.rules, fields.rules) : [];
  if (started) {
    const locked = ruleChanges.filter((k) => LOCKED_AFTER_START.includes(k));
    const dateLocks = ['trading_starts_at', 'registration_starts_at'].filter(
      (c) => c in fields && fields[c] !== current[c],
    );
    if ('trading_ends_at' in fields && Date.parse(fields.trading_ends_at) < Date.parse(current.trading_ends_at)) {
      dateLocks.push('trading_ends_at (can only be extended)');
    }
    if (locked.length || dateLocks.length) {
      return {
        status: 409,
        body: {
          error: 'These settings are locked while the game runs, because changing them would change results.',
          locked: [...locked, ...dateLocks],
        },
      };
    }
  }
  if ('capacity' in fields && fields.capacity != null) {
    const { count } = await db
      .from('hosted_competition_participants')
      .select('id', { count: 'exact', head: true })
      .eq('competition_id', id)
      .in('status', ['approved', 'pending']);
    if ((count || 0) > fields.capacity) {
      return { status: 409, body: { error: `The cap can't be below the ${count} players already in the game.` } };
    }
  }

  const patch = { ...fields, updated_at: now.toISOString() };
  if (!ruleChanges.length) delete patch.rules;
  else patch.rules_version = current.rules_version + 1;

  const { data: game, error } = await db.from('hosted_competitions').update(patch).eq('id', id).select('*').single();
  if (error) throw new Error(`update game: ${error.message}`);

  if (ruleChanges.length) {
    await db.from('hosted_competition_rule_versions').insert({
      competition_id: id,
      version: game.rules_version,
      rules: game.rules,
      changed_by: user.id,
      change_note: clean(body.changeNote, 300) || `Changed: ${ruleChanges.join(', ')}`,
    });
  }
  const changed = Object.keys(fields).filter((k) => JSON.stringify(fields[k]) !== JSON.stringify(current[k]) && k !== 'password_hash');
  if (fields.password_hash) changed.push('password');
  await audit(db, id, user.id, 'updated', { fields: changed, rules: ruleChanges });

  /* Players are told about any change to rules or dates once the game is public. */
  const visibleChange = ruleChanges.length || changed.some((k) => k.endsWith('_at'));
  if (current.status !== 'draft' && visibleChange) {
    const lines = [];
    if (ruleChanges.length) lines.push(`Rules updated: ${ruleChanges.join(', ')}.`);
    if (changed.includes('trading_ends_at')) lines.push(`Trading now ends ${new Date(game.trading_ends_at).toUTCString()}.`);
    if (changed.includes('registration_ends_at') && game.registration_ends_at) {
      lines.push(`Registration now closes ${new Date(game.registration_ends_at).toUTCString()}.`);
    }
    if (lines.length) {
      await db.from('hosted_competition_announcements').insert({
        competition_id: id,
        author_user_id: user.id,
        kind: 'rule_change',
        body: lines.join(' '),
      });
    }
  }
  return { status: 200, body: { game: hostGameView(game, now) } };
}

export async function changeGameStatus(db, user, id, action, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const game = got.game;
  /* Ending or cancelling a game cannot be undone: the owner only, as the console shows. */
  if ((action === 'cancel' || action === 'end') && game.host_user_id !== user.id) {
    return { status: 403, body: { error: 'Only the game owner can end or cancel this game.' } };
  }
  const patch = { updated_at: now.toISOString() };
  if (action === 'publish') {
    if (game.status !== 'draft') return { status: 409, body: { error: 'Only a draft can be published.' } };
    const missing = [];
    if (!game.trading_starts_at) missing.push('trading start');
    if (!game.trading_ends_at) missing.push('trading end');
    if (missing.length) return { status: 422, body: { error: `Set the ${missing.join(' and ')} before publishing.` } };
    if (Date.parse(game.trading_ends_at) <= now.getTime()) {
      return { status: 422, body: { error: 'Trading must end in the future.' } };
    }
    patch.status = 'published';
    patch.published_at = now.toISOString();
  } else if (action === 'cancel') {
    if (['finalized', 'cancelled'].includes(game.status)) return { status: 409, body: { error: 'This game is already over.' } };
    patch.status = 'cancelled';
    patch.cancelled_at = now.toISOString();
  } else if (action === 'end') {
    if (gamePhase(game, now) !== 'trading') return { status: 409, body: { error: 'Only a running game can be ended early.' } };
    patch.status = 'ended';
    patch.trading_ends_at = now.toISOString();
    patch.ended_at = now.toISOString();
  } else {
    return { status: 400, body: { error: 'Unknown action.' } };
  }
  const { data, error } = await db.from('hosted_competitions').update(patch).eq('id', id).select('*').single();
  if (error) throw new Error(`status change: ${error.message}`);
  if (action === 'cancel' || action === 'end') {
    await db
      .from('hosted_competition_orders')
      .update({ status: 'expired', cancelled_at: now.toISOString(), reject_reason: `game_${action}` })
      .eq('competition_id', id)
      .eq('status', 'open');
  }
  await audit(db, id, user.id, action, {});
  if (action !== 'publish') {
    await db.from('hosted_competition_announcements').insert({
      competition_id: id,
      author_user_id: user.id,
      kind: 'announcement',
      body: action === 'cancel' ? 'The host cancelled this game.' : 'The host ended trading early. Final standings follow.',
    });
  }
  return { status: 200, body: { game: hostGameView(data, now) } };
}

export async function listHostGames(db, user) {
  const standing = await hostStanding(db, user);
  if (!standing.enabled) return { status: 200, body: { standing, games: [] } };
  if (!standing.isPartner) return { status: 403, body: { error: 'Partners only.' } };
  const { data: own, error } = await db
    .from('hosted_competitions')
    .select('*')
    .eq('host_user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    if (isMissingSchema(error)) return { status: 200, body: { standing: { ...standing, enabled: false }, games: [] } };
    throw new Error(`list games: ${error.message}`);
  }
  const { data: co } = await db.from('hosted_competition_cohosts').select('competition_id').eq('user_id', user.id);
  let cohosted = [];
  if (co?.length) {
    const { data } = await db.from('hosted_competitions').select('*').in('id', co.map((r) => r.competition_id));
    cohosted = data || [];
  }
  const games = [...(own || []), ...cohosted];
  const ids = games.map((g) => g.id);
  const counts = {};
  if (ids.length) {
    const { data: parts } = await db
      .from('hosted_competition_participants')
      .select('competition_id, status')
      .in('competition_id', ids);
    for (const p of parts || []) {
      counts[p.competition_id] = counts[p.competition_id] || { approved: 0, pending: 0 };
      if (p.status === 'approved') counts[p.competition_id].approved += 1;
      if (p.status === 'pending') counts[p.competition_id].pending += 1;
    }
  }
  return {
    status: 200,
    body: {
      standing,
      games: games.map((g) => ({
        ...hostGameView(g),
        cohost: g.host_user_id !== user.id,
        players: counts[g.id]?.approved || 0,
        pending: counts[g.id]?.pending || 0,
      })),
    },
  };
}

async function hostProfile(db, userId) {
  const { data: p } = await db
    .from('partners')
    .select('display_name, username, bio, avatar_url')
    .eq('user_id', userId)
    .maybeSingle();
  return {
    name: p?.display_name || 'Ezana partner',
    username: p?.username || null,
    bio: p?.bio || null,
    avatarUrl: p?.avatar_url || null,
  };
}

/** Public game directory: published public games still open or running. */
export async function listPublicGames(db, now = new Date()) {
  const { data, error } = await db
    .from('hosted_competitions')
    .select('id, slug, name, description, host_user_id, trading_starts_at, trading_ends_at, registration_starts_at, registration_ends_at, status, rules, join_mode, capacity, tags, group_type')
    .eq('visibility', 'public')
    .in('status', ['published', 'active'])
    .order('trading_starts_at', { ascending: true })
    .limit(60);
  if (error) {
    if (isMissingSchema(error)) return { status: 200, body: { games: [], enabled: false } };
    throw new Error(`public games: ${error.message}`);
  }
  const games = [];
  for (const g of data || []) {
    const host = await hostProfile(db, g.host_user_id);
    const { count } = await db
      .from('hosted_competition_participants')
      .select('id', { count: 'exact', head: true })
      .eq('competition_id', g.id)
      .eq('status', 'approved');
    games.push({
      slug: g.slug,
      name: g.name,
      description: g.description,
      host: host.name,
      phase: gamePhase(g, now),
      phaseLabel: PHASE_LABEL[gamePhase(g, now)],
      tradingStartsAt: g.trading_starts_at,
      tradingEndsAt: g.trading_ends_at,
      joinMode: g.join_mode,
      players: count || 0,
      capacity: g.capacity,
      startingCash: g.rules?.startingCash,
      tags: g.tags || [],
    });
  }
  return { status: 200, body: { games, enabled: true } };
}

/**
 * The game page: what anyone with the link may see, plus the viewer's own
 * state. A draft is visible to its hosts only.
 */
export async function getGameBySlug(db, user, slug, now = new Date()) {
  const s = String(slug || '').slice(0, 80);
  const { data: game, error } = await db.from('hosted_competitions').select('*').eq('slug', s).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`game by slug: ${error.message}`);
  }
  if (!game) return { status: 404, body: { error: 'Game not found.' } };
  const isHost = user?.id ? await isGameHost(db, game, user.id) : false;
  if (game.status === 'draft' && !isHost) return { status: 404, body: { error: 'Game not found.' } };

  const host = await hostProfile(db, game.host_user_id);
  const { count: players } = await db
    .from('hosted_competition_participants')
    .select('id', { count: 'exact', head: true })
    .eq('competition_id', game.id)
    .eq('status', 'approved');
  let participant = null;
  let emailVerified = null;
  if (user?.id) {
    const { data: p } = await db
      .from('hosted_competition_participants')
      .select('id, status, display_name')
      .eq('competition_id', game.id)
      .eq('user_id', user.id)
      .maybeSingle();
    participant = p || null;
    const { data: prof } = await db.from('profiles').select('email_verified').eq('id', user.id).maybeSingle();
    emailVerified = prof?.email_verified === true;
  }
  const { data: announcements } = await db
    .from('hosted_competition_announcements')
    .select('id, kind, body, created_at')
    .eq('competition_id', game.id)
    .order('created_at', { ascending: false })
    .limit(participant?.status === 'approved' || isHost ? 20 : 3);
  const phase = gamePhase(game, now);
  return {
    status: 200,
    body: {
      game: {
        id: game.id,
        slug: game.slug,
        name: game.name,
        description: game.description,
        bannerUrl: game.banner_url,
        groupType: game.group_type,
        tags: game.tags || [],
        host,
        phase,
        phaseLabel: PHASE_LABEL[phase],
        status: game.status,
        registrationStartsAt: game.registration_starts_at,
        registrationEndsAt: game.registration_ends_at,
        tradingStartsAt: game.trading_starts_at,
        tradingEndsAt: game.trading_ends_at,
        joinMode: game.join_mode,
        visibility: game.visibility,
        capacity: game.capacity,
        players: players || 0,
        full: game.capacity != null && (players || 0) >= game.capacity,
        registrationOpen: registrationOpen(game, now),
        rules: game.rules,
        ruleLines: describeRules(game.rules),
        rated: false,
      },
      viewer: {
        signedIn: Boolean(user?.id),
        isHost,
        participant,
        emailVerified,
      },
      announcements: announcements || [],
    },
  };
}

async function findGameInvite(db, gameId, token) {
  if (!looksLikeToken(token)) return null;
  const { data } = await db
    .from('hosted_competition_invites')
    .select('*')
    .eq('token_hash', hashToken(token))
    .eq('competition_id', gameId)
    .maybeSingle();
  if (!data || data.revoked_at) return null;
  if (data.expires_at && Date.parse(data.expires_at) < Date.now()) return null;
  if (data.max_uses != null && data.uses >= data.max_uses) return null;
  return data;
}

/**
 * Join a game. Enforces registration window, capacity, the join mode, one
 * entry per player and a verified email. The account opens only when the
 * entry is approved, exactly once (hosted_competition_open_account).
 */
export async function joinGame(db, user, id, body = {}, now = new Date()) {
  if (!user?.id) return { status: 401, body: { error: 'Sign in to join.' } };
  const { data: game, error } = await db.from('hosted_competitions').select('*').eq('id', id).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`join lookup: ${error.message}`);
  }
  if (!game || game.status === 'draft') return { status: 404, body: { error: 'Game not found.' } };
  if (!registrationOpen(game, now)) return { status: 409, body: { error: 'Registration for this game is closed.' } };

  const { data: existing } = await db
    .from('hosted_competition_participants')
    .select('id, status')
    .eq('competition_id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (existing) {
    if (existing.status === 'rejected' || existing.status === 'removed') {
      return { status: 403, body: { error: 'You cannot join this game.' } };
    }
    return { status: 200, body: { participant: existing, already: true } };
  }

  const { data: prof } = await db.from('profiles').select('email_verified').eq('id', user.id).maybeSingle();
  if (prof?.email_verified !== true) {
    return { status: 403, body: { error: 'Confirm your email before joining.', code: 'verify_email' } };
  }
  if (body.acknowledgeRules !== true) {
    return { status: 422, body: { error: 'Read and accept the game rules to join.', fields: { acknowledgeRules: 'Required.' } } };
  }
  const displayName = clean(body.displayName, 30);
  if (displayName.length < 2) {
    return { status: 422, body: { error: 'Choose a leaderboard name of 2 to 30 characters.', fields: { displayName: 'Required.' } } };
  }

  if (game.capacity != null) {
    const { count } = await db
      .from('hosted_competition_participants')
      .select('id', { count: 'exact', head: true })
      .eq('competition_id', id)
      .in('status', ['approved', 'pending']);
    if ((count || 0) >= game.capacity) return { status: 409, body: { error: 'This game is full.' } };
  }

  let status = 'approved';
  let invite = null;
  if (body.invite) invite = await findGameInvite(db, id, String(body.invite));
  if (game.join_mode === 'invite') {
    if (!invite) return { status: 403, body: { error: 'This game needs a valid invite link.' } };
    status = invite.auto_approve ? 'approved' : 'pending';
  } else if (game.join_mode === 'request') {
    status = invite?.auto_approve ? 'approved' : 'pending';
  } else if (game.join_mode === 'password') {
    if (!invite && !verifyPassword(body.password || '', game.password_hash)) {
      return { status: 403, body: { error: 'That password is not right.', fields: { password: 'Incorrect.' } } };
    }
  }

  const { data: participant, error: insErr } = await db
    .from('hosted_competition_participants')
    .insert({
      competition_id: id,
      user_id: user.id,
      display_name: displayName,
      status: 'pending',
      invite_id: invite?.id || null,
      rules_acknowledged_at: now.toISOString(),
      hide_holdings: body.hideHoldings === true,
    })
    .select('id, status, display_name')
    .single();
  if (insErr) {
    if (insErr.code === '23505') return { status: 200, body: { already: true } };
    throw new Error(`join insert: ${insErr.message}`);
  }
  if (invite) {
    await db.from('hosted_competition_invites').update({ uses: invite.uses + 1 }).eq('id', invite.id);
  }
  if (status === 'approved') {
    const { error: openErr } = await db.rpc('hosted_competition_open_account', {
      p_participant: participant.id,
      p_decided_by: null,
    });
    if (openErr) throw new Error(`open account: ${openErr.message}`);
    participant.status = 'approved';
  }
  await audit(db, id, user.id, 'joined', { status: participant.status, invite: Boolean(invite) });
  return { status: 201, body: { participant } };
}

/**
 * Create an account from a game page: a competition-only account that skips
 * the general waitlist for this game. The new player is added to the waitlist
 * tagged with the game. Email ownership is confirmed by the existing code
 * flow (/api/auth/send-verification, /api/auth/verify-code) before joining.
 */
export async function signupForGame(db, body = {}, meta = {}) {
  const slug = String(body.slug || '').slice(0, 80);
  const { data: game, error } = await db
    .from('hosted_competitions')
    .select('id, slug, status, registration_starts_at, registration_ends_at, trading_starts_at, trading_ends_at, rules')
    .eq('slug', slug)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`signup lookup: ${error.message}`);
  }
  if (!game || game.status === 'draft' || !registrationOpen(game)) {
    return { status: 409, body: { error: 'Registration for this game is closed.' } };
  }
  const email = String(body.email || '').trim().toLowerCase();
  const firstName = clean(body.firstName, 60);
  const lastName = clean(body.lastName, 60);
  const fields = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fields.email = 'Enter a valid email.';
  if (!firstName) fields.firstName = 'Required.';
  if (!lastName) fields.lastName = 'Required.';
  if (body.ageConfirmed !== true) fields.ageConfirmed = 'You must be 18 or older.';
  const pwErrors = validatePassword(String(body.password || ''));
  if (pwErrors.length) fields.password = `Password must contain: ${pwErrors.join(', ')}`;
  if (Object.keys(fields).length) return { status: 422, body: { error: 'Check the highlighted fields.', fields } };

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
    if (/already.*(registered|exists)/i.test(msg) || createErr?.code === 'email_exists') {
      return { status: 409, body: { error: 'An account already exists for this email. Sign in to join.', code: 'exists' } };
    }
    throw new Error(`signup createUser: ${msg}`);
  }
  /* Waitlist entry tagged with the game; an existing entry is left alone. */
  const { data: wl } = await db.from('waitlist').select('id').eq('email', email).maybeSingle();
  if (!wl) {
    const { error: wlErr } = await db.from('waitlist').insert({
      email,
      full_name: `${firstName} ${lastName}`,
      referral_source: 'competition',
      ip_address: meta.ip || 'unknown',
      user_agent: String(meta.userAgent || 'unknown').slice(0, 400),
      status: 'pending',
      metadata: { first_name: firstName, last_name: lastName, source: 'competition', competition_slug: game.slug },
    });
    if (wlErr) console.error('[hosted-competitions] waitlist tag failed:', wlErr.message);
  }
  return { status: 201, body: { ok: true, email } };
}
