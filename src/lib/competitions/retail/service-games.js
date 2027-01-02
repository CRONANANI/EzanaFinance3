/**
 * Hosted competitions: creating, editing and publishing games, the public
 * game view, joining, and sign-up from a game page. Server only.
 *
 * Each handler takes the service-role client and the verified user, and
 * returns { status, body }. Routes stay thin.
 */
import {
  changedRuleKeys,
  describeRules,
  GROUP_TYPES,
  LOCKED_AFTER_START,
  normalizeRules,
} from './rules.js';
import { gamePhase, PHASE_LABEL, registrationOpen } from './phase.js';
import {
  hostStanding,
  isGameHost,
  isMissingSchema,
  NOT_ENABLED,
  requireHostedGame,
} from './access.js';
import {
  gameInviteUrl,
  hashPassword,
  hashToken,
  looksLikeToken,
  makeSlug,
  newToken,
} from './secrets.js';
import {
  calendarCovers,
  CALENDAR_LAST_DAY,
  tradingDayKey,
  tradingDaysBetween,
} from './market-calendar.js';
import { isTimeZone, zonedLabel } from './timezone.js';
import { approvedUsers, hostNameOf, notify } from './messages.js';
import { cacheDel, cacheGetOrSet } from '@/lib/cache';

const NAME_MAX = 80;
const DESC_MAX = 2000;
const JOIN_MODES = ['open', 'request', 'invite', 'password'];
const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_LIST = 'hosted-competitions:public';

/** Banners come from our own storage only: an outside image would show its owner who looked. */
export function isOwnBanner(url, base = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  return Boolean(
    base &&
    typeof url === 'string' &&
    url.startsWith(`${base.replace(/\/$/, '')}/storage/v1/object/public/competition-banners/`) &&
    !/[?#"'\s\\]|\.\./.test(url),
  );
}

const iso = (v) => {
  if (v == null || v === '') return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
};
const clean = (s, max) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : '';

export async function audit(db, gameId, actorId, action, detail = {}) {
  const { error } = await db
    .from('hosted_competition_audit_log')
    .insert({ competition_id: gameId, actor_user_id: actorId || null, action, detail });
  if (error) console.error('[hosted-competitions] audit failed:', action, error.message);
}

/** What stands between a draft and its publication, by field. Empty: it can be published. */
export function publishProblems(game, now = new Date()) {
  const p = {};
  const t = (v) => (v ? Date.parse(v) : null);
  if (!game.name || game.name === UNTITLED) p.name = 'Name the competition.';
  if (!t(game.trading_starts_at)) p.tradingStartsAt = 'Choose when trading starts.';
  else if (t(game.trading_starts_at) <= now.getTime())
    p.tradingStartsAt = 'Trading must start in the future.';
  if (!t(game.trading_ends_at)) p.tradingEndsAt = 'Choose when trading ends.';
  else if (!calendarCovers(tradingDayKey(new Date(game.trading_ends_at))))
    p.tradingEndsAt = `Competitions can run until ${CALENDAR_LAST_DAY} for now.`;
  if (t(game.registration_ends_at) && t(game.registration_ends_at) <= now.getTime())
    p.registrationEndsAt = 'Registration would already be closed.';
  if (game.join_mode === 'password' && !game.password_hash)
    p.password = 'Set the competition password.';
  return p;
}

export const UNTITLED = 'Untitled competition';
/* Form field -> column, to keep a half-finished draft without its mistakes. */
const COLUMN = {
  name: 'name',
  bannerUrl: 'banner_url',
  contactEmail: 'contact_email',
  timeZone: 'time_zone',
  expectedPlayers: 'expected_players',
  capacity: 'capacity',
  password: 'password_hash',
  registrationStartsAt: 'registration_starts_at',
  registrationEndsAt: 'registration_ends_at',
  tradingStartsAt: 'trading_starts_at',
  tradingEndsAt: 'trading_ends_at',
};

/** Autosave: everything that is right is kept, what is not stays as it was. */
function keepValid(fields, errors, current) {
  const f = { ...fields };
  for (const key of Object.keys(errors)) {
    if (COLUMN[key]) delete f[COLUMN[key]];
    else if (f.rules) {
      const was = normalizeRules(current?.rules || {}, {
        startingCash: current?.starting_cash,
      }).rules;
      f.rules = { ...f.rules, [key]: was[key] };
      if (key === 'startingCash') f.starting_cash = was.startingCash;
    }
  }
  return f;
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
    if (body.bannerUrl && !isOwnBanner(body.bannerUrl)) errors.bannerUrl = 'Upload the image here.';
    else f.banner_url = body.bannerUrl || null;
  }
  if (has('hostDisplayName')) f.host_display_name = clean(body.hostDisplayName, 60) || null;
  if (has('hostOrganization')) f.host_organization = clean(body.hostOrganization, 100) || null;
  if (has('contactEmail')) {
    const e = clean(body.contactEmail, 254).toLowerCase();
    if (e && !EMAIL.test(e)) errors.contactEmail = 'Enter a valid email.';
    else f.contact_email = e || null;
  }
  if (has('timeZone')) {
    if (isTimeZone(body.timeZone)) f.time_zone = body.timeZone;
    else errors.timeZone = 'Choose a time zone.';
  }
  if (has('weeklySummary')) f.weekly_summary = body.weeklySummary === true;
  if (has('studioStep'))
    f.studio_step = Math.min(5, Math.max(0, Number.parseInt(body.studioStep, 10) || 0));
  if (has('inviteDefaults')) {
    const d = body.inviteDefaults || {};
    const int = (v, lo, hi) =>
      Number.isInteger(Number(v)) && v !== '' && v != null && v >= lo && v <= hi ? Number(v) : null;
    f.invite_defaults = {
      expiresInDays: int(d.expiresInDays, 1, 365),
      maxUses: int(d.maxUses, 1, 10000),
      autoApprove: d.autoApprove !== false,
    };
  }
  if (has('expectedPlayers')) {
    const n =
      body.expectedPlayers === '' || body.expectedPlayers == null
        ? null
        : Number(body.expectedPlayers);
    if (n != null && (!Number.isInteger(n) || n < 1 || n > 100000))
      errors.expectedPlayers = 'Enter a whole number of players.';
    f.expected_players = n;
  }
  if (has('capacity')) {
    const n = body.capacity === '' || body.capacity == null ? null : Number(body.capacity);
    if (n != null && (!Number.isInteger(n) || n < 2 || n > 10000))
      errors.capacity = 'A player cap is between 2 and 10,000.';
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
  const pick = (col) => (col in f ? f[col] : (current?.[col] ?? null));
  const rs = pick('registration_starts_at');
  const re = pick('registration_ends_at');
  const ts = pick('trading_starts_at');
  const te = pick('trading_ends_at');
  if (ts && te && Date.parse(te) <= Date.parse(ts))
    errors.tradingEndsAt = 'Trading must end after it starts.';
  else if (ts && te && !tradingDaysBetween(ts, te))
    errors.tradingEndsAt =
      'There is no market day between these dates. US markets open Monday to Friday, except holidays.';
  if (rs && ts && Date.parse(rs) > Date.parse(ts))
    errors.registrationStartsAt = 'Registration must open before trading starts.';
  if (rs && re && Date.parse(re) < Date.parse(rs))
    errors.registrationEndsAt = 'Registration must close after it opens.';
  if (re && te && Date.parse(re) > Date.parse(te))
    errors.registrationEndsAt = 'Registration must close before trading ends.';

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
    problems: game.status === 'draft' ? publishProblems(game, now) : {},
    phase: gamePhase(game, now),
    phase_label: PHASE_LABEL[gamePhase(game, now)],
    rule_lines: describeRules(game.rules || normalizeRules({}).rules),
  };
}

export async function createGame(db, user, body) {
  const standing = await hostStanding(db, user);
  if (!standing.enabled) return NOT_ENABLED;
  if (!standing.canHost)
    return {
      status: 403,
      body: { error: 'Your partner account does not have hosting turned on.' },
    };
  const draftId = UUID.test(String(body.clientDraftId || '')) ? body.clientDraftId : null;
  if (draftId) {
    /* The same draft sent twice is the same competition. */
    const { data: same } = await db
      .from('hosted_competitions')
      .select('*')
      .eq('host_user_id', user.id)
      .eq('client_draft_id', draftId)
      .maybeSingle();
    if (same) return { status: 200, body: { game: hostGameView(same), already: true } };
  }
  const auto = body.autosave === true;
  const input = auto && !clean(body.name, NAME_MAX) ? { ...body, name: UNTITLED } : body;
  const { fields, errors } = validateGameInput(input, null);
  if (Object.keys(errors).length && !auto)
    return { status: 422, body: { error: 'Check the highlighted fields.', fields: errors } };
  const row = {
    ...(auto ? keepValid(fields, errors, null) : fields),
    host_user_id: user.id,
    status: 'draft',
    rules_version: 1,
    client_draft_id: draftId,
  };
  if (!row.name) row.name = UNTITLED;
  return insertGame(db, user, row, { note: 'Created', fields: auto ? errors : undefined });
}

async function insertGame(db, user, row, { note, fields, detail = {} }) {
  const { data: game, error } = await db
    .from('hosted_competitions')
    .insert({ ...row, slug: makeSlug(row.name) })
    .select('*')
    .single();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    if (error.code === '23505' && row.client_draft_id) {
      const { data: same } = await db
        .from('hosted_competitions')
        .select('*')
        .eq('host_user_id', user.id)
        .eq('client_draft_id', row.client_draft_id)
        .maybeSingle();
      if (same) return { status: 200, body: { game: hostGameView(same), already: true } };
    }
    throw new Error(`create game: ${error.message}`);
  }
  await db.from('hosted_competition_rule_versions').insert({
    competition_id: game.id,
    version: 1,
    rules: game.rules,
    changed_by: user.id,
    change_note: note,
  });
  await audit(db, game.id, user.id, 'created', { name: game.name, ...detail });
  return { status: 201, body: { game: hostGameView(game), ...(fields ? { fields } : {}) } };
}

/** A new draft with the same settings. Nobody and nothing that happened is copied. */
export async function duplicateGame(db, user, id) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const g = got.game;
  const keep = [
    'description',
    'group_type',
    'tags',
    'banner_url',
    'host_display_name',
    'host_organization',
    'contact_email',
    'time_zone',
    'expected_players',
    'capacity',
    'visibility',
    'weekly_summary',
    'invite_defaults',
    'starting_cash',
    'currency',
  ];
  const row = Object.fromEntries(keep.map((k) => [k, g[k]]));
  const { rules } = normalizeRules(
    { ...g.rules, resetCutoff: null },
    { startingCash: g.starting_cash },
  );
  return insertGame(
    db,
    user,
    {
      ...row,
      /* A password is not carried over: the host sets a new one. */
      join_mode: g.join_mode,
      rules,
      name: `${g.name.slice(0, NAME_MAX - 7)} (copy)`,
      host_user_id: user.id,
      status: 'draft',
      rules_version: 1,
      duplicated_from: g.id,
    },
    { note: `Copied from ${g.name}`, detail: { from: g.id } },
  );
}

export async function updateGame(db, user, id, body, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const current = got.game;
  const phase = gamePhase(current, now);
  if (['finalized', 'cancelled', 'ended'].includes(phase)) {
    return { status: 409, body: { error: 'This game is over and can no longer be edited.' } };
  }
  const auto = body.autosave === true;
  /* A published competition changes only when its host says so, never by itself. */
  if (auto && current.status !== 'draft')
    return {
      status: 409,
      body: { error: 'Save the changes to a published competition yourself.' },
    };
  const input =
    auto && 'name' in body && clean(body.name, NAME_MAX).length < 3
      ? { ...body, name: current.name }
      : body;
  const { fields: checked, errors } = validateGameInput(input, current);
  if (Object.keys(errors).length && !auto)
    return { status: 422, body: { error: 'Check the highlighted fields.', fields: errors } };
  const fields = auto ? keepValid(checked, errors, current) : checked;

  const started = phase === 'trading';
  const ruleChanges = fields.rules ? changedRuleKeys(current.rules, fields.rules) : [];
  if (started) {
    const locked = ruleChanges.filter((k) => LOCKED_AFTER_START.includes(k));
    const dateLocks = ['trading_starts_at', 'registration_starts_at'].filter(
      (c) => c in fields && fields[c] !== current[c],
    );
    if (
      'trading_ends_at' in fields &&
      Date.parse(fields.trading_ends_at) < Date.parse(current.trading_ends_at)
    ) {
      dateLocks.push('trading_ends_at (can only be extended)');
    }
    if (locked.length || dateLocks.length) {
      return {
        status: 409,
        body: {
          error:
            'These settings are locked while the game runs, because changing them would change results.',
          locked: [...locked, ...dateLocks],
        },
      };
    }
  }
  if (
    'starting_cash' in fields &&
    Number(fields.starting_cash) !== Number(current.starting_cash) &&
    current.status !== 'draft'
  ) {
    const { count: accounts } = await db
      .from('hosted_competition_accounts')
      .select('participant_id', { count: 'exact', head: true })
      .eq('competition_id', id);
    if (accounts) {
      return {
        status: 409,
        body: {
          error:
            'Starting cash is fixed once someone has joined, so that everyone starts with the same amount.',
          fields: { startingCash: 'Fixed since the first participant joined.' },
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
      return {
        status: 409,
        body: { error: `The cap can't be below the ${count} players already in the game.` },
      };
    }
  }

  const patch = { ...fields, updated_at: now.toISOString() };
  if (!ruleChanges.length) delete patch.rules;
  else if (current.status !== 'draft') patch.rules_version = current.rules_version + 1;

  const { data: game, error } = await db
    .from('hosted_competitions')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(`update game: ${error.message}`);

  if (ruleChanges.length && !(auto || current.status === 'draft')) {
    await db.from('hosted_competition_rule_versions').insert({
      competition_id: id,
      version: game.rules_version,
      rules: game.rules,
      changed_by: user.id,
      change_note: clean(body.changeNote, 300) || `Changed: ${ruleChanges.join(', ')}`,
    });
  }
  const changed = Object.keys(fields).filter(
    (k) => JSON.stringify(fields[k]) !== JSON.stringify(current[k]) && k !== 'password_hash',
  );
  if (fields.password_hash) changed.push('password');
  /* Autosave runs every few seconds; the history keeps what the host decided. */
  if (!auto) await audit(db, id, user.id, 'updated', { fields: changed, rules: ruleChanges });
  if (current.status !== 'draft') await cacheDel(PUBLIC_LIST);

  /* Players are told about any change to rules or dates once the game is public. */
  const visibleChange = ruleChanges.length || changed.some((k) => k.endsWith('_at'));
  if (current.status !== 'draft' && visibleChange) {
    const lines = [];
    const at = (v) => zonedLabel(v, game.time_zone);
    if (ruleChanges.length) {
      const was = new Set(describeRules(current.rules));
      const now_ = describeRules(game.rules).filter((l) => !was.has(l));
      lines.push(
        now_.length ? `New rules: ${now_.join('. ')}.` : 'The trading rules were updated.',
      );
    }
    if (changed.includes('trading_starts_at'))
      lines.push(`Trading now starts ${at(game.trading_starts_at)}.`);
    if (changed.includes('trading_ends_at'))
      lines.push(`Trading now ends ${at(game.trading_ends_at)}.`);
    if (changed.includes('registration_ends_at') && game.registration_ends_at)
      lines.push(`Registration now closes ${at(game.registration_ends_at)}.`);
    const note = clean(body.changeNote, 300);
    if (note) lines.push(note);
    if (lines.length) {
      await db.from('hosted_competition_announcements').insert({
        competition_id: id,
        author_user_id: user.id,
        kind: 'rule_change',
        body: lines.join(' '),
      });
      const people = await approvedUsers(db, id);
      await notify(
        db,
        id,
        people.map((p) => ({
          userId: p.user_id,
          kind: 'rule_change',
          ref: patch.updated_at,
          payload: { body: lines.join(' ') },
        })),
      );
    }
  }
  return {
    status: 200,
    body: { game: hostGameView(game, now), ...(auto ? { fields: errors } : {}) },
  };
}

export async function changeGameStatus(db, user, id, action, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const game = got.game;
  /* Ending or cancelling a game cannot be undone: the owner only, as the console shows. */
  if ((action === 'cancel' || action === 'end') && game.host_user_id !== user.id) {
    return { status: 403, body: { error: 'Only the game owner can end or cancel this game.' } };
  }
  const nowIso = now.toISOString();
  const patch = { updated_at: nowIso };
  let from = [game.status];
  if (action === 'publish') {
    /* A second click, or a retry after a lost answer, is the same publication. */
    if (['published', 'active'].includes(game.status))
      return { status: 200, body: { game: hostGameView(game, now), already: true } };
    if (game.status !== 'draft')
      return { status: 409, body: { error: 'Only a draft can be published.' } };
    const problems = publishProblems(game, now);
    if (Object.keys(problems).length)
      return {
        status: 422,
        body: { error: 'A few things are missing before this can be published.', fields: problems },
      };
    Object.assign(patch, { status: 'published', published_at: nowIso, archived_at: null });
  } else if (action === 'cancel') {
    if (['finalized', 'cancelled', 'draft'].includes(game.status))
      return { status: 409, body: { error: 'There is nothing to cancel.' } };
    Object.assign(patch, { status: 'cancelled', cancelled_at: nowIso });
  } else if (action === 'end') {
    if (gamePhase(game, now) !== 'trading')
      return { status: 409, body: { error: 'Only a running competition can be ended early.' } };
    from = ['published', 'active'];
    Object.assign(patch, { status: 'ended', trading_ends_at: nowIso, ended_at: nowIso });
  } else if (action === 'archive' || action === 'unarchive') {
    if (action === 'archive' && !['draft', 'finalized', 'cancelled'].includes(game.status))
      return { status: 409, body: { error: 'A competition can be archived once it is over.' } };
    patch.archived_at = action === 'archive' ? nowIso : null;
  } else {
    return { status: 400, body: { error: 'Unknown action.' } };
  }
  const { data, error } = await db
    .from('hosted_competitions')
    .update(patch)
    .eq('id', id)
    .in('status', from)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(`status change: ${error.message}`);
  if (!data) {
    /* Someone else moved it first. */
    const { data: fresh } = await db.from('hosted_competitions').select('*').eq('id', id).single();
    return action === 'publish' && fresh?.status === 'published'
      ? { status: 200, body: { game: hostGameView(fresh, now), already: true } }
      : { status: 409, body: { error: 'This competition just changed. Reload the page.' } };
  }
  await cacheDel(PUBLIC_LIST);
  if (action === 'cancel' || action === 'end') {
    await db
      .from('hosted_competition_orders')
      .update({ status: 'expired', cancelled_at: nowIso, reject_reason: `game_${action}` })
      .eq('competition_id', id)
      .eq('status', 'open');
    await db.from('hosted_competition_announcements').insert({
      competition_id: id,
      author_user_id: user.id,
      kind: 'announcement',
      body:
        action === 'cancel'
          ? 'The host cancelled this competition.'
          : 'The host ended trading early. Final standings follow.',
    });
  }
  await audit(db, id, user.id, action, {});
  const out = { game: hostGameView(data, now) };
  if (action === 'cancel') {
    const people = await approvedUsers(db, id);
    await notify(
      db,
      id,
      people.map((p) => ({ userId: p.user_id, kind: 'cancelled' })),
    );
  }
  if (action === 'publish' && data.join_mode === 'invite')
    out.inviteUrl = await firstInvite(db, user, data, now);
  return { status: 200, body: out };
}

/** An invite-only competition is published with its first link, so the host can share it at once. */
async function firstInvite(db, user, game, now) {
  const d = game.invite_defaults || {};
  const { token, hash } = newToken();
  const { error } = await db.from('hosted_competition_invites').insert({
    competition_id: game.id,
    label: 'First invitation link',
    token_hash: hash,
    auto_approve: d.autoApprove !== false,
    max_uses: d.maxUses || null,
    expires_at: d.expiresInDays
      ? new Date(now.getTime() + d.expiresInDays * 86400000).toISOString()
      : null,
    created_by: user.id,
  });
  if (error) {
    console.error('[hosted-competitions] first invite:', error.message);
    return null;
  }
  await audit(db, game.id, user.id, 'invite_created', { label: 'First invitation link' });
  return gameInviteUrl(game.slug, token);
}

/** { id: { approved, pending, trades, traders, last_activity } } in one query. */
export async function countsOf(db, ids) {
  if (!ids.length) return {};
  const { data, error } = await db.rpc('hosted_competition_counts', { p_ids: ids });
  if (error) throw new Error(`counts: ${error.message}`);
  return Object.fromEntries(
    (data || []).map((r) => [
      r.competition_id,
      {
        ...r,
        approved: Number(r.approved),
        pending: Number(r.pending),
        trades: Number(r.trades),
        traders: Number(r.traders),
      },
    ]),
  );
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
    if (isMissingSchema(error))
      return { status: 200, body: { standing: { ...standing, enabled: false }, games: [] } };
    throw new Error(`list games: ${error.message}`);
  }
  const { data: co } = await db
    .from('hosted_competition_cohosts')
    .select('competition_id')
    .eq('user_id', user.id);
  let cohosted = [];
  if (co?.length) {
    const { data } = await db
      .from('hosted_competitions')
      .select('*')
      .in(
        'id',
        co.map((r) => r.competition_id),
      );
    cohosted = data || [];
  }
  const games = [...(own || []), ...cohosted];
  const ids = games.map((g) => g.id);
  const counts = await countsOf(db, ids);
  return {
    status: 200,
    body: {
      standing,
      games: games.map((g) => ({
        ...hostGameView(g),
        cohost: g.host_user_id !== user.id,
        players: counts[g.id]?.approved || 0,
        pending: counts[g.id]?.pending || 0,
        trades: counts[g.id]?.trades || 0,
        last_activity: counts[g.id]?.last_activity || g.updated_at,
      })),
    },
  };
}

async function hostProfile(db, game) {
  const { data: p } = await db
    .from('partners')
    .select('display_name, username, bio, avatar_url')
    .eq('user_id', game.host_user_id)
    .maybeSingle();
  return {
    name: game.host_display_name || p?.display_name || 'Ezana partner',
    organization: game.host_organization || null,
    username: p?.username || null,
    bio: p?.bio || null,
    avatarUrl: p?.avatar_url || null,
  };
}

/** Public game directory: published public games still open or running. Shared for a minute. */
export async function listPublicGames(db, now = new Date()) {
  const games = await cacheGetOrSet(PUBLIC_LIST, 60, () => readPublicGames(db));
  if (!games) return { status: 200, body: { games: [], enabled: false } };
  return {
    status: 200,
    body: {
      enabled: true,
      games: games
        .map(({ dates, ...g }) => ({
          ...g,
          phase: gamePhase(dates, now),
          phaseLabel: PHASE_LABEL[gamePhase(dates, now)],
          registrationOpen: registrationOpen(dates, now),
        }))
        .filter((g) => !['ended', 'finalized', 'cancelled'].includes(g.phase)),
    },
  };
}

async function readPublicGames(db) {
  const { data, error } = await db
    .from('hosted_competitions')
    .select(
      'id, slug, name, description, banner_url, host_user_id, host_display_name, time_zone, trading_starts_at, trading_ends_at, registration_starts_at, registration_ends_at, status, rules, join_mode, capacity, tags, group_type',
    )
    .eq('visibility', 'public')
    .in('status', ['published', 'active'])
    .order('trading_starts_at', { ascending: true })
    .limit(60);
  if (error) {
    if (isMissingSchema(error)) return null;
    throw new Error(`public games: ${error.message}`);
  }
  const list = data || [];
  const [counts, { data: hosts }] = await Promise.all([
    countsOf(
      db,
      list.map((g) => g.id),
    ),
    db
      .from('partners')
      .select('user_id, display_name')
      .in('user_id', [...new Set(list.map((g) => g.host_user_id))]),
  ]);
  const nameOf = Object.fromEntries((hosts || []).map((h) => [h.user_id, h.display_name]));
  return list.map((g) => ({
    slug: g.slug,
    name: g.name,
    description: g.description,
    bannerUrl: g.banner_url,
    host: g.host_display_name || nameOf[g.host_user_id] || 'Ezana partner',
    tradingStartsAt: g.trading_starts_at,
    tradingEndsAt: g.trading_ends_at,
    joinMode: g.join_mode,
    players: counts[g.id]?.approved || 0,
    capacity: g.capacity,
    startingCash: g.rules?.startingCash,
    tags: g.tags || [],
    dates: {
      status: g.status,
      registration_starts_at: g.registration_starts_at,
      registration_ends_at: g.registration_ends_at,
      trading_starts_at: g.trading_starts_at,
      trading_ends_at: g.trading_ends_at,
      rules: { practicePeriod: Boolean(g.rules?.practicePeriod) },
    },
  }));
}

/** The competitions someone is in, for their own list. */
export async function listJoinedGames(db, user, now = new Date()) {
  const { data: parts, error } = await db
    .from('hosted_competition_participants')
    .select('competition_id, status')
    .eq('user_id', user.id)
    .in('status', ['approved', 'pending'])
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(`joined: ${error.message}`);
  const ids = (parts || []).map((p) => p.competition_id);
  if (!ids.length) return { status: 200, body: { games: [] } };
  const { data: games } = await db.from('hosted_competitions').select('*').in('id', ids);
  const byId = Object.fromEntries((games || []).map((g) => [g.id, g]));
  return {
    status: 200,
    body: {
      games: parts
        .filter((p) => byId[p.competition_id])
        .map((p) => {
          const g = byId[p.competition_id];
          return {
            slug: g.slug,
            name: g.name,
            bannerUrl: g.banner_url,
            entry: p.status,
            phase: gamePhase(g, now),
            phaseLabel: PHASE_LABEL[gamePhase(g, now)],
            tradingStartsAt: g.trading_starts_at,
            tradingEndsAt: g.trading_ends_at,
          };
        }),
    },
  };
}

const maskEmail = (e) => {
  const [a, b] = String(e || '').split('@');
  return b ? `${a.slice(0, 1)}${'*'.repeat(Math.max(3, a.length - 1))}@${b}` : null;
};

/**
 * What an invitation is worth to this visitor: { code, kind, ... }. code 'ok' is usable.
 * Whoever holds a real link learns why it no longer works; any other value is 'invite_invalid'.
 */
export async function describeInvite(db, gameId, { token, inviteId, email } = {}) {
  let q = db.from('hosted_competition_invites').select('*').eq('competition_id', gameId);
  if (token) {
    if (!looksLikeToken(token)) return { code: 'invite_invalid' };
    q = q.eq('token_hash', hashToken(token));
  } else if (inviteId) q = q.eq('id', inviteId);
  else return null;
  const { data: i } = await q.maybeSingle();
  if (!i) return { code: 'invite_invalid' };
  const out = { id: i.id, kind: i.kind, autoApprove: i.auto_approve };
  if (i.revoked_at) return { ...out, code: 'invite_revoked' };
  if (i.expires_at && Date.parse(i.expires_at) < Date.now())
    return { ...out, code: 'invite_expired' };
  if (i.max_uses != null && i.uses >= i.max_uses) return { ...out, code: 'invite_used' };
  if (i.kind === 'email') {
    if (email && email.toLowerCase() !== i.recipient_email)
      return { ...out, code: 'invite_wrong_recipient', sentTo: maskEmail(i.recipient_email) };
    return {
      ...out,
      code: 'ok',
      recipientName: i.recipient_name,
      recipientEmail: i.recipient_email,
      expiresAt: i.expires_at,
    };
  }
  return { ...out, code: 'ok', expiresAt: i.expires_at };
}

/** Read a game, moving it on first when its start or end has passed. */
export async function freshGame(db, game, now = new Date()) {
  const past = (v) => v && Date.parse(v) <= now.getTime();
  const due =
    (game.status === 'published' && past(game.trading_starts_at)) ||
    (game.status === 'active' && past(game.trading_ends_at));
  if (!due) return game;
  const { error } = await db.rpc('hosted_competition_advance', { p_competition: game.id });
  if (error) {
    console.error('[hosted-competitions] advance:', error.message);
    return game;
  }
  const { data } = await db.from('hosted_competitions').select('*').eq('id', game.id).maybeSingle();
  return data || game;
}

/**
 * The game page: what this visitor may see, and where they stand. A draft is
 * visible to its hosts only. An unlisted competition by invitation says nothing
 * about itself, not even its name, to someone without a working invitation.
 */
export async function getGameBySlug(db, user, slug, { inviteToken = null, now = new Date() } = {}) {
  const s = String(slug || '').slice(0, 80);
  const { data: found, error } = await db
    .from('hosted_competitions')
    .select('*')
    .eq('slug', s)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`game by slug: ${error.message}`);
  }
  const missing = {
    status: 404,
    body: { error: 'This competition could not be found.', code: 'not_found' },
  };
  if (!found) return missing;
  const isHost = user?.id ? await isGameHost(db, found, user.id) : false;
  if (found.status === 'draft' && !isHost) return missing;
  const game = await freshGame(db, found, now);

  let participant = null;
  let profile = null;
  let registration = null;
  if (user?.id) {
    const [a, b, c] = await Promise.all([
      db
        .from('hosted_competition_participants')
        .select('id, status, display_name')
        .eq('competition_id', game.id)
        .eq('user_id', user.id)
        .maybeSingle(),
      db
        .from('profiles')
        .select('email, email_verified, full_name')
        .eq('id', user.id)
        .maybeSingle(),
      db
        .from('hosted_competition_registrations')
        .select('*')
        .eq('competition_id', game.id)
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);
    participant = a.data || null;
    profile = b.data || null;
    registration = c.data && Date.parse(c.data.expires_at) > now.getTime() ? c.data : null;
  }
  const email = profile?.email || user?.email || null;
  const invite = participant
    ? null
    : await describeInvite(db, game.id, {
        token: inviteToken,
        inviteId: registration?.invite_id,
        email,
      });

  const phase = gamePhase(game, now);
  const viewer = {
    signedIn: Boolean(user?.id),
    isHost,
    participant,
    email: user?.id ? email : null,
    emailVerified: user?.id ? profile?.email_verified === true : null,
    registration: registration
      ? {
          displayName: registration.display_name,
          ready: Boolean(registration.display_name && registration.rules_acknowledged_at),
        }
      : null,
    invite,
    competitionOnly: user?.app_metadata?.access_scope === 'competition',
  };
  const inside = isHost || Boolean(participant);
  if (
    game.join_mode === 'invite' &&
    game.visibility === 'unlisted' &&
    !inside &&
    invite?.code !== 'ok'
  ) {
    return {
      status: 200,
      body: {
        locked: true,
        code: invite?.code || 'invite_required',
        viewer: {
          signedIn: viewer.signedIn,
          email: viewer.email,
          invite: invite ? { code: invite.code, sentTo: invite.sentTo } : null,
        },
      },
    };
  }

  const member = isHost || participant?.status === 'approved';
  const [host, counts, { data: announcements }] = await Promise.all([
    hostProfile(db, game),
    countsOf(db, [game.id]),
    member || game.visibility === 'public'
      ? db
          .from('hosted_competition_announcements')
          .select('id, kind, body, created_at')
          .eq('competition_id', game.id)
          .order('created_at', { ascending: false })
          .limit(member ? 50 : 3)
      : { data: [] },
  ]);
  const c = counts[game.id] || {};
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
        contactEmail:
          inside || invite?.code === 'ok' || game.visibility === 'public'
            ? game.contact_email
            : null,
        timeZone: game.time_zone,
        phase,
        phaseLabel: PHASE_LABEL[phase],
        status: game.status,
        registrationStartsAt: game.registration_starts_at,
        registrationEndsAt: game.registration_ends_at,
        tradingStartsAt: game.trading_starts_at,
        tradingEndsAt: game.trading_ends_at,
        tradingDays:
          game.trading_starts_at && game.trading_ends_at
            ? tradingDaysBetween(game.trading_starts_at, game.trading_ends_at)
            : null,
        joinMode: game.join_mode,
        visibility: game.visibility,
        capacity: game.capacity,
        players: c.approved || 0,
        full: game.capacity != null && (c.approved || 0) + (c.pending || 0) >= game.capacity,
        registrationOpen: registrationOpen(game, now),
        rules: game.rules,
        ruleLines: describeRules(game.rules),
        rated: false,
      },
      viewer,
      announcements: announcements || [],
    },
  };
}

export { hostNameOf };
