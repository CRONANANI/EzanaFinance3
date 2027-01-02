/**
 * Every email a hosted competition sends, and the outbox behind them. Server only.
 *
 * enqueue() writes a row with a dedupe key, so a repeated job or a double click
 * never sends twice. drainMessages() takes rows that are due (the database hands
 * each row to one sender), sends them through Resend and records what happened.
 *
 * "sent" means the provider accepted the message. "delivered" and "bounced" come
 * only from the provider's own report (/api/webhooks/resend).
 *
 * Two classes (docs/EMAIL_RULES.md):
 *   operational  needed by someone who asked to join: registration, approval, a
 *                change of rules or dates, cancellation, results. Always sent.
 *   optional     reminders, announcements, weekly standings. They carry an
 *                unsubscribe link and follow the account's switch.
 * An invitation goes to someone without an account, so it carries its own link to
 * say no, kept in email_suppressions and checked before every send.
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { emailFooterHtml, emailFooterText } from '@/lib/email/footer';
import { shouldSendEmail } from '@/lib/email/preferences';
import { listUnsubscribeHeaders, unsubscribeUrl } from '@/lib/email/unsubscribe';
import { escapeHtml } from '@/lib/sanitize';
import { senderAddress } from '@/lib/waitlist/invite';
import { gameInviteUrl, hashToken, siteOrigin } from './secrets.js';
import { zonedLabel } from './timezone.js';

export const MAX_ATTEMPTS = 5;
export const SEND_BATCH = 20;
const PAGE = 1000;

/** Kinds someone may switch off. Everything else is operational. */
export const OPTIONAL = new Set([
  'starting',
  'ending',
  'announcement',
  'weekly',
  'registration_reminder',
]);

const secret = () => {
  const s = process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error('No secret configured for competition invitations.');
  return s;
};
const sign = (what) => createHmac('sha256', secret()).update(what).digest('base64url');

/* ── Tokens ─────────────────────────────────────────────────── */

/**
 * The token of an emailed invitation. It is never stored: it is worked out again
 * from the message when that message is sent, so a retry sends the same link, and
 * the database holds only its hash.
 */
export const inviteTokenFor = (messageId) => sign(`hc-invite:${messageId}`);
export function newInviteMessage() {
  const messageId = randomUUID();
  return { messageId, tokenHash: hashToken(inviteTokenFor(messageId)) };
}

export function inviteOptOutToken(email) {
  const payload = Buffer.from(String(email).toLowerCase()).toString('base64url');
  return `${payload}.${sign(`hc-optout:${payload}`)}`;
}
export function emailFromOptOutToken(token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const a = Buffer.from(sign(`hc-optout:${payload}`));
  const b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return Buffer.from(payload, 'base64url').toString('utf8');
}
const optOutUrl = (email) =>
  `${siteOrigin()}/api/retail-competitions/invitations/opt-out?token=${encodeURIComponent(inviteOptOutToken(email))}`;

/* ── Words ──────────────────────────────────────────────────── */

const money = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
const firstName = (s) =>
  String(s || '')
    .trim()
    .split(/\s+/)[0] || null;

/**
 * { subject, lines, button, facts, quote } for one message. Plain data, so the
 * host's preview, the HTML and the text version are always the same words.
 */
export function composeMessage(kind, { game, host, name, payload = {}, personalMessage = null }) {
  const tz = game.time_zone || 'America/New_York';
  const at = (iso) => zonedLabel(iso, tz);
  const page = `${siteOrigin()}/c/${game.slug}`;
  const dates = [
    ['Trading', `${at(game.trading_starts_at)} to ${at(game.trading_ends_at)}`],
    ...(game.registration_ends_at ? [['Register by', at(game.registration_ends_at)]] : []),
  ];
  const open = { label: 'Open the competition', href: page };
  const hi = firstName(name) ? `Hi ${firstName(name)},` : 'Hello,';
  const rank =
    payload.rank != null
      ? `You are ranked ${payload.rank} of ${payload.players}, with a return of ${payload.returnPct}%.`
      : 'You are not ranked yet: place the minimum number of trades to appear in the ranking.';
  const k = {
    invitation: {
      subject: `${host} invited you to ${game.name}`,
      lines: [
        hi,
        `${host} invited you to ${game.name}, an investment competition on Ezana.`,
        `Everyone starts with ${money(game.starting_cash)} of virtual cash, trades US stocks and ETFs at market prices, and is ranked by return. No real money is involved, and joining is free.`,
      ],
      quote: personalMessage,
      facts: dates,
      button: { label: 'Join competition', href: null },
      after: [
        'This invitation is personal: it works once, for this email address. You need to be 18 or older to take part.',
      ],
    },
    registered: {
      subject: `You are in: ${game.name}`,
      lines: [
        hi,
        `Your registration for ${game.name}, hosted by ${host}, is confirmed. Your portfolio starts with ${money(game.starting_cash)} of virtual cash.`,
      ],
      facts: dates,
      button: open,
    },
    requested: {
      subject: `Your request to join ${game.name}`,
      lines: [
        hi,
        `${host} approves each participant in ${game.name}. Your request is with them, and we will email you as soon as they decide.`,
      ],
      facts: dates,
    },
    approved: {
      subject: `Approved: ${game.name}`,
      lines: [
        hi,
        `${host} approved your request. Your portfolio is open, with ${money(game.starting_cash)} of virtual cash.`,
      ],
      facts: dates,
      button: open,
    },
    rejected: {
      subject: `Your request to join ${game.name}`,
      lines: [
        hi,
        `${host} did not approve your request to join ${game.name}. If you think this is a mistake, contact them directly.`,
      ],
    },
    registration_reminder: {
      subject: `Registration for ${game.name} closes soon`,
      lines: [
        hi,
        `${host} invited you to ${game.name}, and registration closes ${at(game.registration_ends_at)}. The link in your invitation email still works.`,
      ],
      facts: dates,
    },
    starting: {
      subject: `${game.name} starts soon`,
      lines: [
        hi,
        `Trading in ${game.name} opens ${at(game.trading_starts_at)}.`,
        ...(game.rules?.practicePeriod
          ? ['Practice ends then: every portfolio goes back to its starting cash.']
          : []),
      ],
      facts: dates,
      button: open,
    },
    announcement: {
      subject: `${game.name}: a message from ${host}`,
      lines: [hi, `${host} posted this in ${game.name}:`],
      quote: payload.body,
      button: open,
    },
    rule_change: {
      subject: `${game.name}: a change to the rules or dates`,
      lines: [hi, `${host} changed something that affects you:`],
      quote: payload.body,
      button: open,
    },
    ending: {
      subject: `${game.name} ends soon`,
      lines: [
        hi,
        `Trading in ${game.name} closes ${at(game.trading_ends_at)}. Orders still open then expire, and holdings are valued at the final close.`,
      ],
      button: open,
    },
    cancelled: {
      subject: `${game.name} was cancelled`,
      lines: [
        hi,
        `${host} cancelled ${game.name}. No results will be published, and there is nothing you need to do.`,
      ],
    },
    results: {
      subject: `Final results: ${game.name}`,
      lines: [
        hi,
        `The results of ${game.name} are final.`,
        payload.rank != null
          ? `You finished ${payload.rank} of ${payload.players}, with a return of ${payload.returnPct}%.`
          : 'You finished unranked: you placed fewer trades than the rules ask for.',
      ],
      button: { label: 'See the final standings', href: page },
    },
    weekly: {
      subject: `${game.name}: your week`,
      lines: [hi, rank],
      button: { label: 'See the standings', href: page },
    },
  }[kind];
  return k ? { ...k, lines: k.lines.filter(Boolean) } : null;
}

const P = 'font-size:15px;line-height:1.6;margin:0 0 16px;color:#374151;';

export function renderEmail(m, { footer = {} } = {}) {
  const esc = (s) => escapeHtml(String(s));
  const button = m.button?.href
    ? `<p style="margin:24px 0;"><a href="${esc(m.button.href)}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 24px;border-radius:8px;">${esc(m.button.label)}</a></p>`
    : '';
  const facts = m.facts?.length
    ? `<table role="presentation" style="border-collapse:collapse;margin:0 0 16px;">${m.facts
        .map(
          ([a, b]) =>
            `<tr><td style="padding:4px 16px 4px 0;font-size:14px;color:#6b7280;vertical-align:top;">${esc(a)}</td><td style="padding:4px 0;font-size:14px;color:#111827;">${esc(b)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const quote = m.quote
    ? `<p style="${P}padding-left:14px;border-left:3px solid #d1d5db;white-space:pre-wrap;">${esc(m.quote)}</p>`
    : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;"><div style="max-width:560px;margin:0 auto;padding:32px 20px;"><p style="font-size:18px;font-weight:700;color:#047857;margin:0 0 24px;">Ezana Finance</p>${m.lines
    .map((l) => `<p style="${P}">${esc(l)}</p>`)
    .join(
      '',
    )}${quote}${facts}${button}${(m.after || []).map((l) => `<p style="${P}font-size:13px;color:#6b7280;">${esc(l)}</p>`).join('')}${emailFooterHtml(footer)}</div></body></html>`;
  const text =
    [
      ...m.lines,
      m.quote || null,
      m.facts?.length ? m.facts.map(([a, b]) => `${a}: ${b}`).join('\n') : null,
      m.button?.href ? `${m.button.label}: ${m.button.href}` : null,
      ...(m.after || []),
    ]
      .filter(Boolean)
      .join('\n\n') + emailFooterText(footer);
  return { subject: m.subject.replace(/[\r\n]+/g, ' ').slice(0, 180), html, text };
}

/* ── Who hosts it, in an email ──────────────────────────────── */

export async function hostNameOf(db, game) {
  if (game.host_display_name) return game.host_display_name;
  const { data } = await db
    .from('partners')
    .select('display_name')
    .eq('user_id', game.host_user_id)
    .maybeSingle();
  return data?.display_name || 'Your host';
}

/* ── The outbox ─────────────────────────────────────────────── */

/** Queue one message per row. rows: [{ userId | inviteId, kind, ref?, payload? }]. */
export async function enqueue(db, gameId, rows, { createdBy = null } = {}) {
  let queued = 0;
  const list = rows
    .filter((r) => r.userId || r.inviteId)
    .map((r) => ({
      competition_id: gameId,
      user_id: r.userId || null,
      invite_id: r.inviteId || null,
      kind: r.kind,
      dedupe_key: [r.kind, gameId, r.userId || r.inviteId, r.ref].filter(Boolean).join(':'),
      payload: r.payload || {},
      created_by: createdBy,
    }));
  for (let i = 0; i < list.length; i += 500) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await db
      .from('hosted_competition_messages')
      .upsert(list.slice(i, i + 500), { onConflict: 'dedupe_key', ignoreDuplicates: true })
      .select('id');
    if (error) throw new Error(`queue messages: ${error.message}`);
    queued += data?.length || 0;
  }
  return queued;
}

/** Everyone in a competition, past the database's page size. */
export async function approvedUsers(db, gameId) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await db
      .from('hosted_competition_participants')
      .select('id, user_id, display_name')
      .eq('competition_id', gameId)
      .eq('status', 'approved')
      .not('user_id', 'is', null)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`participants: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < PAGE) return out;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function resendClient() {
  if (!process.env.RESEND_API_KEY) return null;
  const { Resend } = await import('resend');
  return new Resend(process.env.RESEND_API_KEY);
}

async function settle(db, id, patch) {
  const { error } = await db.from('hosted_competition_messages').update(patch).eq('id', id);
  if (error) console.error('[competition-messages] not recorded:', error.message);
}

/**
 * Send what is due. `client` is for tests. Returns { sent, failed, suppressed, retry, remaining }.
 */
export async function drainMessages(
  db,
  { competitionId = null, limit = SEND_BATCH, client, deadline = Infinity } = {},
) {
  const report = { sent: 0, failed: 0, suppressed: 0, retry: 0, configured: true };
  const mail = client || (await resendClient());
  if (!mail) return { ...report, configured: false };
  const { data: claimed, error } = await db.rpc('hosted_competition_claim_messages', {
    p_limit: limit,
    p_competition: competitionId,
  });
  if (error) throw new Error(`claim messages: ${error.message}`);
  const list = claimed || [];
  if (!list.length) return report;

  const ids = (k) => [...new Set(list.map((m) => m[k]).filter(Boolean))];
  const [{ data: games }, { data: invites }, { data: people }] = await Promise.all([
    db.from('hosted_competitions').select('*').in('id', ids('competition_id')),
    db.from('hosted_competition_invites').select('*').in('id', ids('invite_id')),
    db.from('profiles').select('id, email, full_name, user_settings').in('id', ids('user_id')),
  ]);
  const by = (rows) => Object.fromEntries((rows || []).map((r) => [r.id, r]));
  const G = by(games);
  const I = by(invites);
  const U = by(people);
  const hosts = {};
  for (const g of games || []) hosts[g.id] = await hostNameOf(db, g); // eslint-disable-line no-await-in-loop
  const to = (m) =>
    (m.invite_id ? I[m.invite_id]?.recipient_email : U[m.user_id]?.email)?.toLowerCase() || null;
  const { data: no } = await db
    .from('email_suppressions')
    .select('email, reason')
    .in('email', list.map(to).filter(Boolean));
  const refused = Object.fromEntries((no || []).map((r) => [r.email, r.reason]));

  let halted = false;
  /* eslint-disable no-await-in-loop -- one at a time keeps to the provider's rate */
  for (const m of list) {
    const now = () => new Date().toISOString();
    if (halted || Date.now() > deadline) {
      await settle(db, m.id, {
        status: 'queued',
        attempts: Math.max(0, m.attempts - 1),
        next_attempt_at: now(),
      });
      report.retry += 1;
      continue;
    }
    const game = G[m.competition_id];
    const invite = m.invite_id ? I[m.invite_id] : null;
    const user = m.user_id ? U[m.user_id] : null;
    const email = to(m);
    const gone = !game || !email || (m.invite_id && (!invite || invite.revoked_at));
    /* Asking not to be invited covers invitations, not a competition someone joined. */
    const stopped =
      (refused[email] && (refused[email] !== 'unsubscribed' || m.invite_id)) ||
      (!m.invite_id &&
        OPTIONAL.has(m.kind) &&
        !shouldSendEmail(user?.user_settings, 'competitions'));
    if (gone || stopped) {
      await settle(db, m.id, {
        status: gone ? 'failed' : 'suppressed',
        error: gone ? 'no_recipient' : refused[email] || 'switched_off',
        settled_at: now(),
      });
      report[gone ? 'failed' : 'suppressed'] += 1;
      continue;
    }
    const msg = composeMessage(m.kind, {
      game,
      host: hosts[game.id],
      name: invite ? invite.recipient_name : user?.full_name,
      payload: m.payload,
      personalMessage: invite?.personal_message,
    });
    if (m.kind === 'invitation') msg.button.href = gameInviteUrl(game.slug, inviteTokenFor(m.id));
    const stop = m.invite_id
      ? {
          unsubscribeUrl: optOutUrl(email),
          unsubscribeLabel: 'Do not send me competition invitations',
        }
      : OPTIONAL.has(m.kind)
        ? { unsubscribeUrl: unsubscribeUrl(m.user_id, 'competitions') }
        : {};
    const mailOut = {
      from: senderAddress(),
      to: email,
      ...renderEmail(msg, { footer: stop }),
      ...(game.contact_email ? { replyTo: game.contact_email } : {}),
      ...(stop.unsubscribeUrl ? { headers: listUnsubscribeHeaders(stop.unsubscribeUrl) } : {}),
    };
    let res = null;
    for (let t = 0; t < 3; t += 1) {
      /* The same key for every try: the provider sends a message once, whatever we were told. */
      // email-category: competitions (operational and optional kinds, see OPTIONAL above)
      res = await mail.emails
        .send(mailOut, { idempotencyKey: `hc/${m.id}` })
        .catch((e) => ({ error: { name: 'network', message: String(e?.message || e) } }));
      if (res?.error?.name !== 'rate_limit_exceeded') break;
      await sleep(client ? 0 : 1100);
    }
    if (!res?.error) {
      await settle(db, m.id, {
        status: 'sent',
        sent_at: now(),
        provider_id: res?.data?.id || null,
        error: null,
      });
      report.sent += 1;
      continue;
    }
    const why = String(res.error.name || 'error').slice(0, 60);
    console.error('[competition-messages] send failed:', m.kind, why);
    const quota = /quota|rate_limit/.test(why);
    const permanent = /validation|invalid|missing|not_found|restricted/.test(why);
    if (permanent || (!quota && m.attempts >= MAX_ATTEMPTS)) {
      await settle(db, m.id, { status: 'failed', error: why, settled_at: now() });
      report.failed += 1;
    } else {
      const wait = quota && /quota/.test(why) ? 6 * 3600000 : 60000 * 2 ** m.attempts;
      await settle(db, m.id, {
        status: 'queued',
        error: why,
        attempts: quota ? m.attempts - 1 : m.attempts,
        next_attempt_at: new Date(Date.now() + wait).toISOString(),
      });
      report.retry += 1;
      if (quota) halted = true;
    }
  }
  /* eslint-enable no-await-in-loop */
  return report;
}

/** Queue something and try to send it now. Never fails the request it belongs to. */
export async function notify(db, gameId, rows, opts = {}) {
  try {
    const queued = await enqueue(db, gameId, rows, opts);
    if (!queued) return { queued: 0 };
    const sent = await drainMessages(db, { competitionId: gameId, limit: opts.limit ?? 5 });
    return { queued, ...sent };
  } catch (err) {
    console.error('[competition-messages]', err?.message || err);
    return { queued: 0, error: true };
  }
}
