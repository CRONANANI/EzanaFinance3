/**
 * Demo accounts for prospects. SERVER ONLY. What one may open is in src/lib/auth/demo-scope.js;
 * the table is SQL 24; how to use it is docs/DEMO_ACCESS.md.
 *
 * - An administrator makes a link for one person. The link is shown once; only its digest is kept.
 * - Opening it makes the account, signs the browser in and counts the visit. There is no password:
 *   the link is the key until it ends or is switched off.
 * - The account is marked in app_metadata, which only the server writes, with the day it ends. It
 *   has no mailbox, is never counted as a member and is hidden from other members.
 * - DEMO_ACCESS=off in the server's environment closes every link and ends every demo account.
 */
import { DEMO_SCOPE, isDemoScoped } from '../auth/demo-scope.js';
import { hashToken, looksLikeToken, newToken, siteOrigin } from '../competitions/retail/secrets.js';
import { isMissingSchema } from '../community/v3.js';

export const DEMO_DAYS = { usual: 14, most: 30 };
/** No mailbox exists at this address and nothing is ever sent to it. */
const demoEmail = (id) => `demo-${id}@demo.ezana.world`;
const LIST =
  'id, name, company, note, user_id, created_at, expires_at, first_opened_at, last_opened_at, opens, resets, reset_at, revoked_at';

const DEAD = {
  status: 404,
  body: { ok: false, error: 'This demo link has ended. Ask the person who sent it for a new one.' },
};
const NOT_SET_UP = {
  status: 503,
  body: {
    ok: false,
    code: 'not_set_up',
    error: 'Demo links are not available until the database change for them has run.',
  },
};
const TRY_AGAIN = {
  status: 503,
  body: { ok: false, error: 'The demo could not be opened just now. Try again in a minute.' },
};
const answer = (status, body) => ({ status, body });
const line = (s, max) =>
  typeof s === 'string'
    ? s
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const fail = (what, error) => {
  throw new Error(`demo ${what}: ${error?.message || error}`);
};

export const demoAccessOn = () => process.env.DEMO_ACCESS !== 'off';
const live = (row, now) => Boolean(row) && !row.revoked_at && Date.parse(row.expires_at) > now;

/** { name, company?, note?, days? } -> the link, once. */
export async function createDemo(db, admin, body = {}, now = Date.now()) {
  const name = line(body.name, 120);
  const days = body.days === undefined ? DEMO_DAYS.usual : Number(body.days);
  const fields = {};
  if (name.length < 2) fields.name = 'Enter who the demo is for.';
  if (!Number.isInteger(days) || days < 1 || days > DEMO_DAYS.most)
    fields.days = `Choose between 1 and ${DEMO_DAYS.most} days.`;
  if (Object.keys(fields).length)
    return answer(422, { ok: false, error: 'Check the highlighted fields.', fields });
  const { token, hash } = newToken();
  const { data, error } = await db
    .from('demo_access')
    .insert({
      name,
      company: line(body.company, 120),
      note: line(body.note, 500),
      token_hash: hash,
      created_by: admin.id,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + days * 86400000).toISOString(),
    })
    .select(LIST)
    .single();
  if (isMissingSchema(error)) return NOT_SET_UP;
  if (error) fail('create', error);
  return answer(201, { ok: true, demo: data, url: `${siteOrigin()}/demo/open/${token}` });
}

export async function listDemos(db) {
  const { data, error } = await db
    .from('demo_access')
    .select(LIST)
    .order('created_at', { ascending: false })
    .limit(300);
  if (isMissingSchema(error))
    return answer(200, { ok: true, ready: false, on: demoAccessOn(), demos: [] });
  if (error) fail('list', error);
  return answer(200, { ok: true, ready: true, on: demoAccessOn(), demos: data || [] });
}

async function rowById(db, id) {
  const { data, error } = await db.from('demo_access').select(LIST).eq('id', id).maybeSingle();
  if (error && !isMissingSchema(error)) fail('read', error);
  return data || null;
}

/** The account of this link, or null. Any other account is never touched from here. */
async function demoAccount(db, userId, demoId) {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error && error.status !== 404) fail('account', error);
  const meta = data?.user?.app_metadata;
  return isDemoScoped(meta) && meta.demo_id === demoId ? data.user : null;
}

/** The link stops working and whoever is using the account is signed out. Repeating it is safe. */
export async function switchOffDemo(db, admin, id, now = Date.now()) {
  const row = await rowById(db, id);
  if (!row) return answer(404, { ok: false, error: 'No demo with that id.' });
  const at = new Date(now).toISOString();
  if (!row.revoked_at) {
    const { error } = await db
      .from('demo_access')
      .update({ revoked_at: at, revoked_by: admin.id })
      .eq('id', id);
    if (error) fail('switch off', error);
  }
  if (row.user_id && (await demoAccount(db, row.user_id, id))) {
    const lock = await db
      .from('profiles')
      .update({ is_disabled: true, disabled_reason: 'This demo has ended.', disabled_at: at })
      .eq('id', row.user_id);
    const out = await db.rpc('revoke_auth_sessions_for_user', { _user_id: row.user_id });
    if (lock.error || out.error) {
      console.error('[demo] sign-out failed', id, (lock.error || out.error).message);
      return answer(502, {
        ok: false,
        error: 'The link is off, but the open session could not be ended. Switch it off again.',
      });
    }
  }
  return answer(200, { ok: true });
}

/** The account and all it did is deleted; the same link then opens a fresh one. */
export async function resetDemo(db, id, now = Date.now()) {
  const row = await rowById(db, id);
  if (!row) return answer(404, { ok: false, error: 'No demo with that id.' });
  if (!live(row, now))
    return answer(409, { ok: false, error: 'This demo has ended. Make a new link instead.' });
  if (!row.user_id) return answer(200, { ok: true });
  if (await demoAccount(db, row.user_id, id)) {
    /* Not tied to the account in the database, so they would outlive it. */
    const [runs, asked] = await Promise.all([
      db.from('sonar_research_runs').delete().eq('user_id', row.user_id).is('org_id', null),
      db.from('sonar_mode_events').delete().eq('user_id', row.user_id),
    ]);
    if (runs.error || asked.error) fail('reset research', runs.error || asked.error);
    await db.rpc('revoke_auth_sessions_for_user', { _user_id: row.user_id });
    const { error } = await db.auth.admin.deleteUser(row.user_id);
    if (error) fail('reset account', error);
  }
  const { error } = await db
    .from('demo_access')
    .update({ user_id: null, resets: row.resets + 1, reset_at: new Date(now).toISOString() })
    .eq('id', id);
  if (error) fail('reset', error);
  return answer(200, { ok: true });
}

/** A demo is the Personal version with every plan limit that is not about money or other people
    taken off: nothing in it asks for a payment, a setup or an address. */
const PROFILE = {
  is_demo: true,
  legacy_user: false,
  legacy_number: null,
  full_name: 'Demo account',
  email_verified: true,
  investor_questionnaire_completed: true,
  onboarding_completed: true,
  has_seen_tutorial: true,
  subscription_status: 'free',
  subscription_plan: 'personal_advanced_annual',
  privacy_show_portfolio: false,
  privacy_show_trades: false,
  privacy_show_holdings: false,
  privacy_show_activity: false,
  privacy_show_watchlist: false,
  privacy_show_on_leaderboard: false,
  user_settings: { privacy_show_profile: false, privacy_show_on_leaderboard: false },
};

/** Makes the account of a link, or picks up one that a failed first try left half made. */
async function makeAccount(db, row) {
  const email = demoEmail(row.id);
  const { data, error } = await db.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: 'Demo account' },
    app_metadata: { access_scope: DEMO_SCOPE, demo_id: row.id, demo_until: row.expires_at },
  });
  let id = data?.user?.id || null;
  if (!id) {
    const { data: left } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
    if (!left || !(await demoAccount(db, left.id, row.id))) fail('new account', error);
    id = left.id;
  }
  const { data: profile, error: pErr } = await db
    .from('profiles')
    .update(PROFILE)
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (pErr || !profile) fail('profile', pErr || 'missing');
  const { error: lErr } = await db.from('demo_access').update({ user_id: id }).eq('id', row.id);
  if (lErr) fail('link account', lErr);
  return id;
}

/**
 * Opens a link. `signedIn` is the account this browser uses now, if any: a member is asked first,
 * because opening the demo signs them out here. Returns the one-time key that the route exchanges
 * for a session on this browser; the key never leaves the server.
 */
export async function openDemo(db, token, { signedIn = null, replace = false } = {}) {
  const now = Date.now();
  if (!demoAccessOn() || !looksLikeToken(token)) return DEAD;
  const { data: row, error } = await db
    .from('demo_access')
    .select(LIST)
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (isMissingSchema(error)) return DEAD;
  if (error) fail('open', error);
  if (!live(row, now)) return DEAD;
  if (signedIn && !isDemoScoped(signedIn.app_metadata) && !replace)
    return answer(409, {
      ok: false,
      code: 'signed_in',
      error: 'You are signed in to Ezana in this browser. Opening the demo signs you out here.',
    });
  const userId = row.user_id || (await makeAccount(db, row));
  if (!(await demoAccount(db, userId, row.id))) fail('open', 'account does not match');
  const { data: key, error: kErr } = await db.auth.admin.generateLink({
    type: 'magiclink',
    email: demoEmail(row.id),
  });
  if (kErr || key?.user?.id !== userId || !key?.properties?.hashed_token)
    fail('key', kErr || 'none');
  const at = new Date(now).toISOString();
  const { error: cErr } = await db
    .from('demo_access')
    .update({
      opens: row.opens + 1,
      last_opened_at: at,
      ...(row.first_opened_at ? {} : { first_opened_at: at }),
    })
    .eq('id', row.id);
  if (cErr) console.error('[demo] visit not counted', row.id, cErr.message);
  return { ...answer(200, { ok: true, next: '/home' }), key: key.properties.hashed_token, userId };
}

export const DEMO_TRY_AGAIN = TRY_AGAIN;
