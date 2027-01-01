/**
 * Hosted competitions: invitation links and email invitations. Server only.
 *
 * A link's token is shown once and only its hash is kept. A lost link is replaced,
 * never looked up. An emailed invitation is for one address and works once.
 *
 * This is not a mailing tool: a daily limit for each host, a cap on each request, no
 * links in the personal message, and nobody is written to who bounced, complained or
 * asked not to be (email_suppressions). The limits hold inside the database.
 */
import { requireHostedGame } from './access.js';
import { audit } from './service-games.js';
import { drainMessages, newInviteMessage } from './messages.js';
import { gameInviteUrl, newToken } from './secrets.js';
import { allRows, PAGE_SIZE } from './service-host.js';

export const BULK_MAX = 200;
export const dailyLimit = () => {
  const n = Number(process.env.COMPETITION_INVITES_PER_DAY);
  return Number.isInteger(n) && n > 0 ? Math.min(n, 5000) : 200;
};
const EMAIL = /^[^\s@<>",;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const clean = (s, max) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const LINK =
  /(https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|info|biz|xyz|ly|me|app|world|ru|cn)\b)/i;
const inDays = (d, now) => new Date(now.getTime() + d * 86400000).toISOString();

/**
 * Read addresses from a paste or a CSV: "a@b.c", "Ada <a@b.c>", "Ada,a@b.c",
 * one per line or separated by commas or semicolons. Pure.
 * -> [{ email, name }] in the order given, duplicates and mistakes included.
 */
export function parseRecipients(text, max = 2000) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    if (out.length >= max) break;
    const cells = (line.match(/"(?:[^"]|"")*"|[^,;\t]+/g) || []).map((c) =>
      c.trim().replace(/^"|"$/g, '').replace(/""/g, '"').trim(),
    );
    const named = cells
      .map((c) => /^(.*)<([^<>]+)>$/.exec(c))
      .map((m) => m && { name: m[1].trim(), email: m[2].trim() });
    const isMail = (c) => c.includes('@');
    if (cells.filter(isMail).length === 1 && !named.some(Boolean)) {
      const email = cells.find(isMail);
      out.push({
        email,
        name: cells
          .filter((c) => c && !isMail(c))
          .slice(0, 2)
          .join(' '),
      });
      continue;
    }
    cells.forEach((c, i) => {
      if (!c) return;
      if (named[i]) out.push(named[i]);
      else if (isMail(c)) c.split(/\s+/).forEach((e) => out.push({ email: e, name: '' }));
      else if (!/^(e-?mail|name|first ?name|last ?name|full ?name)$/i.test(c))
        out.push({ email: c, name: '' });
    });
  }
  return out.slice(0, max);
}

/** Sort recipients before anything is sent. `known`: sets of lower-case addresses. Pure. */
export function planRecipients(
  list,
  { participants = new Set(), invited = new Set(), suppressed = new Set() } = {},
) {
  const seen = new Set();
  return list
    .filter((r) => r && typeof r === 'object')
    .map((r) => {
      const email = clean(r.email, 300).toLowerCase();
      const name = clean(r.name, 80);
      const status =
        !EMAIL.test(email) || email.length > 254
          ? 'invalid'
          : seen.has(email)
            ? 'duplicate'
            : participants.has(email)
              ? 'participant'
              : invited.has(email)
                ? 'already_invited'
                : suppressed.has(email)
                  ? 'suppressed'
                  : 'ready';
      seen.add(email);
      return { email, name, status };
    });
}

async function knownAddresses(db, id, emails) {
  const list = [...new Set(emails)];
  const [invited, suppressed, people] = [new Set(), new Set(), new Map()];
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    // eslint-disable-next-line no-await-in-loop
    const [a, b, c] = await Promise.all([
      db
        .from('hosted_competition_invites')
        .select('recipient_email')
        .eq('competition_id', id)
        .eq('kind', 'email')
        .is('revoked_at', null)
        .in('recipient_email', part),
      db.from('email_suppressions').select('email').in('email', part),
      db.from('profiles').select('id, email').in('email', part),
    ]);
    (a.data || []).forEach((r) => invited.add(r.recipient_email));
    (b.data || []).forEach((r) => suppressed.add(r.email));
    (c.data || []).forEach((r) => people.set(r.id, String(r.email).toLowerCase()));
  }
  const participants = new Set();
  const ids = [...people.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await db
      .from('hosted_competition_participants')
      .select('user_id')
      .eq('competition_id', id)
      .in('user_id', ids.slice(i, i + 100));
    (data || []).forEach((r) => participants.add(people.get(r.user_id)));
  }
  return { invited, suppressed, participants };
}

const recipientsOf = (body) =>
  (Array.isArray(body.recipients) ? body.recipients : parseRecipients(body.text)).slice(0, 2000);

/** The review step: who would be written to, and who would not and why. Nothing is saved. */
export async function reviewRecipients(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const list = recipientsOf(body);
  if (!list.length) return { status: 422, body: { error: 'Add at least one email address.' } };
  const known = await knownAddresses(
    db,
    id,
    list.map((r) => clean(r.email, 300).toLowerCase()).filter((e) => EMAIL.test(e)),
  );
  const rows = planRecipients(list, known);
  const { count } = await db
    .from('hosted_competition_messages')
    .select('id', { count: 'exact', head: true })
    .eq('kind', 'invitation')
    .eq('created_by', user.id)
    .gt('created_at', new Date(Date.now() - 86400000).toISOString());
  const summary = rows.reduce((s, r) => ({ ...s, [r.status]: (s[r.status] || 0) + 1 }), {});
  return {
    status: 200,
    body: { rows, summary, max: BULK_MAX, leftToday: Math.max(0, dailyLimit() - (count || 0)) },
  };
}

const canInvite = (game) =>
  ['published', 'active'].includes(game.status)
    ? null
    : {
        status: 409,
        body: {
          error:
            game.status === 'draft'
              ? 'Publish the competition before inviting people.'
              : 'This competition is over.',
        },
      };

/** Send email invitations. The host has confirmed the list: `confirmed` must be true. */
export async function sendInvitations(db, user, id, body = {}, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const no = canInvite(got.game);
  if (no) return no;
  if (!process.env.RESEND_API_KEY)
    return {
      status: 503,
      body: { error: 'Email is not available right now. Share an invitation link instead.' },
    };
  if (body.confirmed !== true)
    return { status: 422, body: { error: 'Review the recipients and confirm first.' } };
  const message = clean(body.message, 500);
  if (LINK.test(message))
    return {
      status: 422,
      body: {
        error: 'Leave web addresses out of the message. The invitation already has its own button.',
        fields: { message: 'No web addresses.' },
      },
    };
  const days = Number(body.expiresInDays) || 14;
  if (!Number.isInteger(days) || days < 1 || days > 90)
    return { status: 422, body: { error: 'Expiry is 1 to 90 days.' } };
  const plan = planRecipients(recipientsOf(body));
  const ready = plan.filter((r) => r.status === 'ready');
  if (!ready.length)
    return { status: 422, body: { error: 'There is no valid address to send to.' } };
  if (ready.length > BULK_MAX)
    return { status: 422, body: { error: `Send up to ${BULK_MAX} invitations at a time.` } };
  const { data, error } = await db.rpc('hosted_competition_queue_invites', {
    p_competition: id,
    p_actor: user.id,
    p_rows: ready.map((r) => {
      const { messageId, tokenHash } = newInviteMessage();
      return {
        email: r.email,
        name: r.name,
        message,
        message_id: messageId,
        token_hash: tokenHash,
      };
    }),
    p_expires_at: inDays(days, now),
    p_auto_approve: body.autoApprove !== false,
    p_daily_cap: dailyLimit(),
  });
  if (error) throw new Error(`queue invitations: ${error.message}`);
  const summary = (data || []).reduce((s, r) => ({ ...s, [r.status]: (s[r.status] || 0) + 1 }), {});
  await audit(db, id, user.id, 'invitations_queued', summary);
  const sending = summary.queued ? await drainMessages(db, { competitionId: id }) : null;
  return { status: 201, body: { results: data, summary, sending } };
}

export async function resendInvitation(db, user, id, inviteId, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const no = canInvite(got.game);
  if (no) return no;
  const { messageId, tokenHash } = newInviteMessage();
  const { data, error } = await db.rpc('hosted_competition_resend_invite', {
    p_competition: id,
    p_invite: inviteId,
    p_actor: user.id,
    p_message_id: messageId,
    p_token_hash: tokenHash,
    p_expires_at: inDays(14, now),
    p_daily_cap: dailyLimit(),
  });
  if (error) throw new Error(`resend: ${error.message}`);
  const why = {
    not_found: [404, 'Invitation not found.'],
    used: [409, 'This person has already registered.'],
    too_soon: [429, 'This invitation was sent less than an hour ago.'],
    too_many: [409, 'This invitation has been sent four times. Share a link with them instead.'],
    suppressed: [409, 'This address bounced or asked not to receive invitations.'],
    daily_limit: [429, 'You have reached today’s limit for email invitations.'],
  }[data];
  if (why) return { status: why[0], body: { error: why[1], code: data } };
  await audit(db, id, user.id, 'invitation_resent', { inviteId });
  return {
    status: 200,
    body: { ok: true, sending: await drainMessages(db, { competitionId: id, limit: 5 }) },
  };
}

/* ── Links ──────────────────────────────────────────────────── */

export async function createGameInvite(db, user, id, body = {}, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (got.game.status !== 'draft') {
    const no = canInvite(got.game);
    if (no) return no;
  }
  const maxUses = body.maxUses === '' || body.maxUses == null ? null : Number(body.maxUses);
  if (maxUses != null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000)) {
    return {
      status: 422,
      body: {
        error: 'Uses must be a whole number from 1 to 10,000.',
        fields: { maxUses: '1 to 10,000.' },
      },
    };
  }
  const days =
    body.expiresInDays === '' || body.expiresInDays == null ? null : Number(body.expiresInDays);
  if (days != null && (!Number.isInteger(days) || days < 1 || days > 365)) {
    return {
      status: 422,
      body: { error: 'Expiry is 1 to 365 days.', fields: { expiresInDays: '1 to 365 days.' } },
    };
  }
  const { token, hash } = newToken();
  const { data, error } = await db
    .from('hosted_competition_invites')
    .insert({
      competition_id: id,
      label: clean(body.label, 80) || null,
      token_hash: hash,
      auto_approve: body.autoApprove !== false,
      max_uses: maxUses,
      expires_at: days ? inDays(days, now) : null,
      created_by: user.id,
    })
    .select('id, label, auto_approve, max_uses, uses, expires_at, created_at')
    .single();
  if (error) throw new Error(`invite: ${error.message}`);
  await audit(db, id, user.id, 'invite_created', { inviteId: data.id, label: data.label });
  /* The raw token is shown once; only its hash is stored. */
  return { status: 201, body: { invite: data, url: gameInviteUrl(got.game.slug, token) } };
}

/** A new link with the same settings, and the old one stops working. */
export async function replaceGameInvite(db, user, id, inviteId, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const { data: old } = await db
    .from('hosted_competition_invites')
    .select('id, label, auto_approve, max_uses, uses, expires_at, created_at')
    .eq('id', inviteId)
    .eq('competition_id', id)
    .eq('kind', 'link')
    .is('revoked_at', null)
    .maybeSingle();
  if (!old) return { status: 404, body: { error: 'Invitation not found.' } };
  const days = old.expires_at
    ? Math.max(1, Math.round((Date.parse(old.expires_at) - Date.parse(old.created_at)) / 86400000))
    : null;
  const left = old.max_uses != null ? Math.max(1, old.max_uses - old.uses) : null;
  const made = await createGameInvite(
    db,
    user,
    id,
    { label: old.label, autoApprove: old.auto_approve, maxUses: left, expiresInDays: days },
    now,
  );
  if (made.status !== 201) return made;
  await db
    .from('hosted_competition_invites')
    .update({ revoked_at: now.toISOString(), replaced_by: made.body.invite.id })
    .eq('id', old.id);
  await audit(db, id, user.id, 'invite_replaced', { inviteId: old.id, by: made.body.invite.id });
  return made;
}

export async function revokeGameInvite(db, user, id, inviteId, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const { data } = await db
    .from('hosted_competition_invites')
    .update({ revoked_at: now.toISOString() })
    .eq('id', inviteId)
    .eq('competition_id', id)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle();
  if (!data) return { status: 404, body: { error: 'Invitation not found.' } };
  await audit(db, id, user.id, 'invite_revoked', { inviteId });
  return { status: 200, body: { revoked: inviteId } };
}

/* ── The table ──────────────────────────────────────────────── */

/** One word for where an invitation stands. Delivery is only ever what the provider reported. Pure. */
export function inviteState(i, message, participant, now = new Date()) {
  if (participant)
    return participant.status === 'pending'
      ? 'pending_approval'
      : participant.status === 'approved'
        ? 'accepted'
        : 'registered';
  if (i.revoked_at) return 'revoked';
  if (i.expires_at && Date.parse(i.expires_at) < now.getTime()) return 'expired';
  if (i.kind === 'link') return i.max_uses != null && i.uses >= i.max_uses ? 'used_up' : 'active';
  return 'waiting';
}

export async function listInvites(
  db,
  user,
  id,
  { page = 0, kind = 'all', q = '', status = 'all' } = {},
) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const p = Math.max(0, Number.parseInt(page, 10) || 0);
  const word = clean(q, 80).replace(/[,()"\\%_*]/g, '');
  let query = db
    .from('hosted_competition_invites')
    .select(
      'id, kind, label, recipient_name, recipient_email, auto_approve, max_uses, uses, sends, expires_at, revoked_at, replaced_by, created_at',
      { count: 'exact' },
    )
    .eq('competition_id', id);
  if (['link', 'email'].includes(kind)) query = query.eq('kind', kind);
  const nowIso = new Date().toISOString();
  if (status === 'open')
    query = query.is('revoked_at', null).or(`expires_at.is.null,expires_at.gt.${nowIso}`);
  if (status === 'registered') query = query.gt('uses', 0);
  if (status === 'waiting')
    query = query
      .eq('uses', 0)
      .is('revoked_at', null)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`);
  if (status === 'revoked') query = query.not('revoked_at', 'is', null);
  if (status === 'expired') query = query.is('revoked_at', null).lte('expires_at', nowIso);
  if (word)
    query = query.or(
      `label.ilike.%${word}%,recipient_name.ilike.%${word}%,recipient_email.ilike.%${word}%`,
    );
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE - 1);
  if (error) throw new Error(`invites: ${error.message}`);
  const rows = data || [];
  const ids = rows.map((r) => r.id);
  const [{ data: messages }, people] = await Promise.all([
    ids.length
      ? db
          .from('hosted_competition_messages')
          .select('invite_id, status, sent_at, created_at, error')
          .eq('kind', 'invitation')
          .in('invite_id', ids)
          .order('created_at', { ascending: false })
      : { data: [] },
    ids.length
      ? allRows(
          (a, b) =>
            db
              .from('hosted_competition_participants')
              .select('id, invite_id, status, display_name')
              .in('invite_id', ids)
              .order('created_at')
              .range(a, b),
          5000,
        )
      : [],
  ]);
  const last = {};
  for (const m of messages || []) last[m.invite_id] = last[m.invite_id] || m;
  const joined = {};
  for (const x of people) (joined[x.invite_id] = joined[x.invite_id] || []).push(x);
  return {
    status: 200,
    body: {
      page: p,
      pageSize: PAGE_SIZE,
      total: count || 0,
      rows: rows.map((i) => ({
        ...i,
        delivery: i.kind === 'email' ? last[i.id]?.status || 'queued' : null,
        sent_at: last[i.id]?.sent_at || null,
        state: inviteState(i, last[i.id], i.kind === 'email' ? joined[i.id]?.[0] : null),
        participants: (joined[i.id] || [])
          .slice(0, 20)
          .map((x) => ({ id: x.id, displayName: x.display_name, status: x.status })),
      })),
    },
  };
}
