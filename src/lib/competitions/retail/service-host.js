/**
 * Hosted competitions: the host console. Participants, approvals, announcements,
 * co-hosts, trading activity, integrity findings, results and exports. Server only.
 * Invitations: service-invites.js.
 *
 * Every handler starts with requireHostedGame(), which checks that the caller
 * owns or co-hosts the game AND still holds hosting rights. Hosts see their
 * own players' emails (for running the game) and nothing about players outside
 * their games. Hosts can't change balances, trades or scores.
 */
import { requireHostedGame, hostStanding } from './access.js';
import { audit, countsOf, freshGame, hostGameView, publishProblems } from './service-games.js';
import { computeStandings, liveStandings } from './service-trading.js';
import { valueAccount, totalReturnPct } from './engine.js';
import { competitionPrices, priceMap } from './pricing.js';
import {
  approvedUsers,
  composeMessage,
  drainMessages,
  hostNameOf,
  notify,
  OPTIONAL,
} from './messages.js';
import { finalizeGame, finalSnapshot, openFindings, reviewUntil } from './results.js';
import { tradingDayKey } from './market-calendar.js';

export { lockstepFlags } from './integrity.js';

export const PAGE_SIZE = 50;
const UUID = /^[0-9a-f-]{36}$/i;
const clean = (s, max) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const pageOf = (v) => Math.max(0, Math.min(10000, Number.parseInt(v, 10) || 0));
/** A search word as a LIKE pattern: its own % and _ mean themselves. */
const like = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Spreadsheet-safe CSV cell (no formula injection). */
export function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header, rows) {
  return [header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');
}

/** { userId: email }, a hundred at a time. */
export async function emailsFor(db, userIds) {
  const ids = [...new Set(userIds.filter(Boolean))];
  const out = {};
  for (let i = 0; i < ids.length; i += 100) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await db
      .from('profiles')
      .select('id, email')
      .in('id', ids.slice(i, i + 100));
    for (const r of data || []) out[r.id] = r.email;
  }
  return out;
}

/** Every row of a query, past the database's page size. build(from, to) returns the query. */
export async function allRows(build, max = 50000) {
  const out = [];
  for (let from = 0; from < max; from += 1000) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(`read: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/* ── Overview ───────────────────────────────────────────────── */

/** What needs the host's attention, in order of weight. */
export function healthOf({
  game,
  counts,
  standings,
  mismatches,
  bounced,
  findings,
  snapshot,
  now = new Date(),
}) {
  const out = [];
  const left = (v) => (v ? Date.parse(v) - now.getTime() : null);
  const add = (tone, title, text, tab) => out.push({ tone, title, text, tab });
  if (mismatches)
    add(
      'error',
      'An account does not match its records',
      'Contact Ezana support before results are published.',
      'activity',
    );
  if (game.status === 'ended' && !snapshot)
    add(
      'warning',
      'Results are waiting for closing prices',
      'They are worked out as soon as every stock held has a confirmed closing price. Nothing is published on a guess.',
      'standings',
    );
  if (standings?.unpriced?.length)
    add(
      'warning',
      'Some prices are missing',
      `${standings.unpriced.slice(0, 6).join(', ')}: shown at purchase cost for now.`,
      'standings',
    );
  else if (standings?.delayed?.length)
    add(
      'warning',
      'Some prices are late',
      `${standings.delayed
        .slice(0, 6)
        .map((d) => d.symbol)
        .join(', ')}: using the last known price.`,
      'standings',
    );
  if (findings.length)
    add(
      'warning',
      `${findings.length} ${findings.length === 1 ? 'finding' : 'findings'} to review`,
      findings[0].details?.note || 'See Trading activity.',
      'activity',
    );
  if (bounced)
    add(
      'warning',
      `${bounced} ${bounced === 1 ? 'email' : 'emails'} did not arrive`,
      'Check the addresses under Invitations.',
      'invitations',
    );
  if (counts.pending)
    add(
      'info',
      `${counts.pending} ${counts.pending === 1 ? 'person is' : 'people are'} waiting for your approval`,
      'They cannot trade until you decide.',
      'participants',
    );
  const start = left(game.trading_starts_at);
  if (game.status === 'published' && start > 0 && start < 7 * 86400000 && counts.approved < 2)
    add(
      'info',
      'Trading starts soon and few people have joined',
      'Share the link or send email invitations.',
      'invitations',
    );
  return out;
}

export async function getHostConsole(db, user, id, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const game = await freshGame(db, got.game, now);
  const from = (t, cols) =>
    db.from(`hosted_competition_${t}`).select(cols).eq('competition_id', id);
  const head = (t, build) =>
    build(
      db
        .from(`hosted_competition_${t}`)
        .select('*', { count: 'exact', head: true })
        .eq('competition_id', id),
    );
  const live = game.status === 'draft' ? null : await liveStandings(db, game).catch(() => null);
  const [
    countMap,
    announcements,
    auditRows,
    versions,
    cohosts,
    funnel,
    findings,
    mismatches,
    bounced,
    invitesSent,
    invitesOpen,
    snapshot,
    queued,
  ] = await Promise.all([
    countsOf(db, [id]),
    from('announcements', 'id, kind, body, created_at')
      .order('created_at', { ascending: false })
      .limit(50),
    from('audit_log', 'id, action, detail, created_at').order('id', { ascending: false }).limit(60),
    from('rule_versions', 'version, change_note, created_at')
      .order('version', { ascending: false })
      .limit(50),
    from('cohosts', 'user_id, created_at'),
    from('funnel', 'event, source, n').limit(1000),
    openFindings(db, id),
    head('audit_log', (q) => q.eq('action', 'reconciliation_mismatch')),
    head('messages', (q) =>
      q.in('status', ['bounced', 'failed']).or('error.is.null,error.neq.replaced'),
    ),
    head('invites', (q) => q.eq('kind', 'email')),
    head('invites', (q) => q.eq('kind', 'link').is('revoked_at', null)),
    game.status === 'ended' ? finalSnapshot(db, game) : null,
    head('messages', (q) => q.in('status', ['queued', 'sending'])),
  ]);
  const counts = countMap[id] || { approved: 0, pending: 0, trades: 0, traders: 0 };
  const coIds = (cohosts.data || []).map((c) => c.user_id);
  const { data: coNames } = coIds.length
    ? await db.from('partners').select('user_id, display_name').in('user_id', coIds)
    : { data: [] };
  const nameOf = Object.fromEntries((coNames || []).map((r) => [r.user_id, r.display_name]));
  const sum = (event) =>
    (funnel.data || []).filter((r) => r.event === event).reduce((s, r) => s + r.n, 0);
  return {
    status: 200,
    body: {
      game: hostGameView(game, now),
      isOwner: game.host_user_id === user.id,
      counts: {
        approved: counts.approved,
        pending: counts.pending,
        trades: counts.trades,
        traders: counts.traders,
      },
      health: healthOf({
        game,
        counts,
        standings: live,
        mismatches: mismatches.count || 0,
        bounced: bounced.count || 0,
        findings,
        snapshot,
        now,
      }),
      funnel: {
        invitationsSent: invitesSent.count || 0,
        visits: sum('landing_view'),
        started: sum('registration_started'),
        accounts: sum('account_created'),
        registered: counts.approved + counts.pending,
        traded: counts.traders,
        fullAccess: sum('full_access_request'),
      },
      openLinks: invitesOpen.count || 0,
      queuedEmails: queued.count || 0,
      emailReady: Boolean(process.env.RESEND_API_KEY),
      announcements: announcements.data || [],
      audit: auditRows.data || [],
      ruleVersions: versions.data || [],
      cohosts: (cohosts.data || []).map((c) => ({
        userId: c.user_id,
        name: nameOf[c.user_id] || 'Partner',
        addedAt: c.created_at,
      })),
      findings,
      standings: (live?.rows || []).slice(0, 5),
      results:
        game.status === 'ended'
          ? {
              ready: Boolean(snapshot),
              asOf: snapshot?.day || null,
              autoAt: findings.length ? reviewUntil(game).toISOString() : null,
            }
          : null,
    },
  };
}

/* ── Participants ───────────────────────────────────────────── */

const STATUSES = ['pending', 'approved', 'rejected', 'removed', 'withdrawn', 'disqualified'];

export async function listParticipants(db, user, id, { page = 0, status = 'all', q = '' } = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const p = pageOf(page);
  const word = clean(q, 80);
  let query = db
    .from('hosted_competition_participants')
    .select(
      'id, user_id, display_name, status, created_at, decided_at, removed_reason, invite_id',
      { count: 'exact' },
    )
    .eq('competition_id', id);
  if (STATUSES.includes(status)) query = query.eq('status', status);
  if (word.includes('@')) {
    const { data: hits } = await db
      .from('profiles')
      .select('id')
      .ilike('email', like(word))
      .limit(100);
    query = query.in(
      'user_id',
      (hits || []).map((h) => h.id),
    );
  } else if (word) query = query.ilike('display_name', like(word));
  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE - 1);
  if (error) throw new Error(`participants: ${error.message}`);
  const rows = data || [];
  const ids = rows.map((r) => r.id);
  const inviteIds = [...new Set(rows.map((r) => r.invite_id).filter(Boolean))];
  const [emails, { data: invites }, { data: accounts }] = await Promise.all([
    emailsFor(
      db,
      rows.map((r) => r.user_id),
    ),
    inviteIds.length
      ? db.from('hosted_competition_invites').select('id, kind, label').in('id', inviteIds)
      : { data: [] },
    ids.length
      ? db
          .from('hosted_competition_accounts')
          .select('participant_id, updated_at, created_at')
          .in('participant_id', ids)
      : { data: [] },
  ]);
  const inv = Object.fromEntries((invites || []).map((i) => [i.id, i]));
  const acc = Object.fromEntries((accounts || []).map((a) => [a.participant_id, a]));
  return {
    status: 200,
    body: {
      page: p,
      pageSize: PAGE_SIZE,
      total: count || 0,
      rows: rows.map((r) => ({
        id: r.id,
        displayName: r.display_name,
        email: emails[r.user_id] || null,
        status: r.status,
        joinedAt: r.created_at,
        decidedAt: r.decided_at,
        reason: r.removed_reason,
        source: r.invite_id
          ? inv[r.invite_id]?.kind === 'email'
            ? 'Email invitation'
            : inv[r.invite_id]?.label || 'Invitation link'
          : 'Competition page',
        lastActivity:
          acc[r.id] && acc[r.id].updated_at !== acc[r.id].created_at ? acc[r.id].updated_at : null,
      })),
    },
  };
}

/** One participant's portfolio and trades, for a host of that competition. Read only. */
export async function getParticipant(db, user, id, participantId) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (!UUID.test(String(participantId)))
    return { status: 404, body: { error: 'Participant not found.' } };
  const { data: p } = await db
    .from('hosted_competition_participants')
    .select('id, user_id, display_name, status, created_at, removed_reason')
    .eq('competition_id', id)
    .eq('id', participantId)
    .maybeSingle();
  if (!p) return { status: 404, body: { error: 'Participant not found.' } };
  const mine = (t, cols) =>
    db.from(`hosted_competition_${t}`).select(cols).eq('participant_id', p.id);
  const [emails, { data: a }, { data: hs }, { data: fills }] = await Promise.all([
    emailsFor(db, [p.user_id]),
    mine('accounts', 'cash, starting_cash, resets_used').maybeSingle(),
    mine('holdings', 'symbol, quantity, avg_cost'),
    mine('fills', 'id, symbol, side, quantity, price, gross, commission, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);
  const holdings = (hs || []).map((h) => ({
    symbol: h.symbol,
    quantity: Number(h.quantity),
    avgCost: Number(h.avg_cost),
  }));
  const { quotes } = await competitionPrices(
    db,
    holdings.map((h) => h.symbol),
  );
  const v = a ? valueAccount({ cash: Number(a.cash), holdings, prices: priceMap(quotes) }) : null;
  return {
    status: 200,
    body: {
      participant: {
        id: p.id,
        displayName: p.display_name,
        email: emails[p.user_id] || null,
        status: p.status,
        joinedAt: p.created_at,
        reason: p.removed_reason,
      },
      account: v
        ? {
            equity: v.equity,
            cash: v.cash,
            returnPct: totalReturnPct(v.equity, a.starting_cash),
            resetsUsed: a.resets_used,
            unpriced: v.unpriced,
          }
        : null,
      holdings: v
        ? v.positions.map((x) => ({
            symbol: x.symbol,
            quantity: x.quantity,
            price: x.price,
            value: x.value,
          }))
        : [],
      fills: fills || [],
    },
  };
}

const ACTIONS = ['approve', 'reject', 'remove', 'disqualify', 'restore'];
const WHY_NOT = {
  full: 'The participant limit is reached. Raise it under Settings to let more people in.',
  over: 'This competition is over, so entries can no longer change.',
  reason_required: 'Give a reason. It is kept in the record.',
  not_possible: 'That is not possible for this entry any more.',
};

export async function decideParticipant(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const ids = [
    ...new Set(Array.isArray(body.participantIds) ? body.participantIds : [body.participantId]),
  ]
    .filter((x) => UUID.test(String(x || '')))
    .slice(0, 200);
  const action = body.action;
  if (!ids.length || !ACTIONS.includes(action))
    return { status: 400, body: { error: 'Choose participants and an action.' } };
  const reason = clean(body.reason, 300) || null;
  const done = [];
  let stopped = null;
  for (const participantId of ids) {
    // eslint-disable-next-line no-await-in-loop -- each waits for the same competition row
    const { data, error } = await db.rpc('hosted_competition_decide', {
      p_competition: id,
      p_participant: participantId,
      p_action: action,
      p_actor: user.id,
      p_reason: reason,
    });
    if (error) throw new Error(`decide: ${error.message}`);
    if (data?.ok) done.push(data);
    else stopped = data?.code || 'not_possible';
    if (['full', 'over', 'reason_required'].includes(stopped)) break;
  }
  if (!done.length)
    return {
      status: stopped === 'reason_required' ? 422 : 409,
      body: { error: WHY_NOT[stopped] || WHY_NOT.not_possible, code: stopped },
    };
  const kind = { approve: 'approved', reject: 'rejected', restore: 'approved' }[action];
  if (kind)
    await notify(
      db,
      id,
      done
        .filter((d) => d.user_id)
        .map((d) => ({
          userId: d.user_id,
          kind,
          ref: action === 'restore' ? String(Date.now()) : undefined,
        })),
      { limit: 10 },
    );
  return {
    status: 200,
    body: {
      updated: done.length,
      skipped: ids.length - done.length,
      note: stopped ? WHY_NOT[stopped] : null,
    },
  };
}

/* ── Announcements ──────────────────────────────────────────── */

export const EMAILED_PER_DAY = 3;

export async function postAnnouncement(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (got.game.status === 'draft')
    return { status: 409, body: { error: 'Publish the competition first.' } };
  const text = clean(body.body, 4000);
  if (!text) return { status: 422, body: { error: 'Write the announcement first.' } };
  const kind = body.kind === 'reminder' ? 'reminder' : 'announcement';
  const email = body.email === true;
  if (email) {
    const { count } = await db
      .from('hosted_competition_audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('competition_id', id)
      .eq('action', 'announcement')
      .contains('detail', { email: true })
      .gt('created_at', new Date(Date.now() - 86400000).toISOString());
    if ((count || 0) >= EMAILED_PER_DAY)
      return {
        status: 429,
        body: {
          error: `You can email ${EMAILED_PER_DAY} announcements a day. Post this one without email, or send it tomorrow.`,
        },
      };
  }
  const { data, error } = await db
    .from('hosted_competition_announcements')
    .insert({ competition_id: id, author_user_id: user.id, kind, body: text })
    .select('id, kind, body, created_at')
    .single();
  if (error) throw new Error(`announcement: ${error.message}`);
  await audit(db, id, user.id, 'announcement', { id: data.id, email });
  let sending = null;
  if (email) {
    const people = await approvedUsers(db, id);
    sending = await notify(
      db,
      id,
      people.map((p) => ({
        userId: p.user_id,
        kind: 'announcement',
        ref: data.id,
        payload: { body: text },
      })),
      { createdBy: user.id, limit: 20 },
    );
  }
  return { status: 201, body: { announcement: data, sending } };
}

/** The words of an email as it will be sent, before anything is sent. */
export async function previewMessage(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const m = composeMessage(String(body.kind || ''), {
    game: got.game,
    host: await hostNameOf(db, got.game),
    name: clean(body.name, 80) || 'Alex Morgan',
    payload: { body: clean(body.body, 4000), rank: 4, players: 25, returnPct: '3.20' },
    personalMessage: clean(body.personalMessage, 500) || null,
  });
  if (!m) return { status: 400, body: { error: 'Unknown message.' } };
  return {
    status: 200,
    body: {
      preview: {
        subject: m.subject,
        lines: m.lines,
        quote: m.quote || null,
        facts: m.facts || [],
        button: m.button?.label || null,
        after: m.after || [],
      },
      optional: OPTIONAL.has(body.kind),
    },
  };
}

/** Send the next few queued emails of one competition. The console calls it until nothing is left. */
export async function sendQueued(db, user, id) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const r = await drainMessages(db, { competitionId: id });
  const { count } = await db
    .from('hosted_competition_messages')
    .select('id', { count: 'exact', head: true })
    .eq('competition_id', id)
    .eq('status', 'queued')
    .lte('next_attempt_at', new Date().toISOString());
  return { status: 200, body: { ...r, remaining: count || 0 } };
}

/* ── Co-hosts ───────────────────────────────────────────────── */

/** Add a co-host: another partner with hosting on, found by their email. Owner only. */
export async function addCohost(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (got.game.host_user_id !== user.id)
    return { status: 403, body: { error: 'Only the owner can add co-hosts.' } };
  const email = String(body.email || '')
    .trim()
    .toLowerCase();
  if (!email) return { status: 422, body: { error: "Enter the partner's email." } };
  const none = { status: 404, body: { error: 'No partner with hosting found for that email.' } };
  const { data: prof } = await db
    .from('profiles')
    .select('id')
    .ilike(
      'email',
      email.replace(/[\\%_]/g, (c) => `\\${c}`),
    )
    .limit(1)
    .maybeSingle();
  if (!prof) return none;
  const standing = await hostStanding(db, { id: prof.id, app_metadata: {} });
  if (!standing.canHost) return none;
  if (prof.id === user.id)
    return { status: 409, body: { error: 'You already own this competition.' } };
  const { error } = await db
    .from('hosted_competition_cohosts')
    .upsert(
      { competition_id: id, user_id: prof.id, added_by: user.id },
      { onConflict: 'competition_id,user_id' },
    );
  if (error) throw new Error(`cohost: ${error.message}`);
  await audit(db, id, user.id, 'cohost_added', { userId: prof.id });
  return { status: 201, body: { ok: true } };
}

export async function removeCohost(db, user, id, userId) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (got.game.host_user_id !== user.id && userId !== user.id)
    return { status: 403, body: { error: 'Only the owner can remove co-hosts.' } };
  if (!UUID.test(String(userId))) return { status: 404, body: { error: 'Co-host not found.' } };
  const { data } = await db
    .from('hosted_competition_cohosts')
    .delete()
    .eq('competition_id', id)
    .eq('user_id', userId)
    .select('user_id')
    .maybeSingle();
  if (!data) return { status: 404, body: { error: 'Co-host not found.' } };
  await audit(db, id, user.id, 'cohost_removed', { userId });
  return { status: 200, body: { ok: true } };
}

/* ── Trading activity and findings ──────────────────────────── */

async function namesOf(db, ids) {
  const list = [...new Set(ids)];
  if (!list.length) return {};
  const { data } = await db
    .from('hosted_competition_participants')
    .select('id, display_name')
    .in('id', list);
  return Object.fromEntries((data || []).map((r) => [r.id, r.display_name]));
}

export async function listActivity(db, user, id, { page = 0, kind = 'trades', symbol = '' } = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const p = pageOf(page);
  const sym = /^[A-Z][A-Z0-9.]{0,9}$/.test(String(symbol).toUpperCase())
    ? String(symbol).toUpperCase()
    : null;
  const rejected = kind === 'rejected';
  let q = rejected
    ? db
        .from('hosted_competition_orders')
        .select('id, participant_id, symbol, side, quantity, reject_reason, created_at', {
          count: 'exact',
        })
        .eq('status', 'rejected')
    : db
        .from('hosted_competition_fills')
        .select('id, participant_id, symbol, side, quantity, price, gross, created_at', {
          count: 'exact',
        });
  q = q.eq('competition_id', id);
  if (sym) q = q.eq('symbol', sym);
  const { data, count, error } = await q
    .order('created_at', { ascending: false })
    .range(p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE - 1);
  if (error) throw new Error(`activity: ${error.message}`);
  const names = await namesOf(
    db,
    (data || []).map((r) => r.participant_id),
  );
  return {
    status: 200,
    body: {
      page: p,
      pageSize: PAGE_SIZE,
      total: count || 0,
      rows: (data || []).map(({ participant_id: pid, ...r }) => ({
        ...r,
        player: names[pid] || 'Participant',
      })),
    },
  };
}

export async function reviewFinding(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (!UUID.test(String(body.findingId || '')))
    return { status: 404, body: { error: 'Finding not found.' } };
  const note = clean(body.note, 300);
  if (!note)
    return { status: 422, body: { error: 'Say what you found. It is kept in the record.' } };
  const { data } = await db
    .from('hosted_competition_integrity_flags')
    .update({
      status: body.actioned === true ? 'actioned' : 'dismissed',
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', body.findingId)
    .eq('competition_id', id)
    .eq('status', 'open')
    .select('id')
    .maybeSingle();
  if (!data) return { status: 404, body: { error: 'Finding not found.' } };
  await audit(db, id, user.id, 'finding_reviewed', { findingId: data.id, note });
  return { status: 200, body: { ok: true } };
}

/** The host publishes the results now instead of waiting. Owner only. */
export async function publishResults(db, user, id) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const game = await freshGame(db, got.game);
  if (game.host_user_id !== user.id)
    return { status: 403, body: { error: 'Only the owner can publish the results.' } };
  if (game.status === 'finalized') return { status: 200, body: { ok: true, already: true } };
  if (game.status !== 'ended')
    return { status: 409, body: { error: 'Results can be published once trading has ended.' } };
  const r = await finalizeGame(db, game, { actor: user.id });
  if (r.done) return { status: 200, body: { ok: true } };
  return {
    status: 409,
    body: {
      error:
        'Results are waiting for confirmed closing prices. They publish by themselves as soon as those are in.',
    },
  };
}

/* ── Reports ────────────────────────────────────────────────── */

export const EXPORTS = [
  'registrations',
  'participants',
  'standings',
  'trades',
  'performance',
  'results',
  'invitations',
];

/** A time for a spreadsheet, always in UTC, whatever offset the database answered in. */
const utc = (t) => (t ? new Date(t).toISOString() : '');

export async function exportGameCsv(db, user, id, kind) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (!EXPORTS.includes(kind)) return { status: 400, body: { error: 'Unknown report.' } };
  const { game } = got;
  const table = (t, cols, order) =>
    allRows((a, b) =>
      db
        .from(`hosted_competition_${t}`)
        .select(cols)
        .eq('competition_id', id)
        .order(order)
        .range(a, b),
    );
  const file = (header, rows) => ({
    csv: toCsv(header, rows),
    filename: `${game.slug}-${kind}.csv`,
  });
  /* Who took which personal data out, and when. */
  await audit(db, id, user.id, 'export', { kind });

  if (kind === 'invitations') {
    const rows = await table(
      'invites',
      'id, kind, label, recipient_name, recipient_email, uses, max_uses, expires_at, revoked_at, created_at',
      'created_at',
    );
    return file(
      [
        'Type',
        'Label or name',
        'Email',
        'Created (UTC)',
        'Expires (UTC)',
        'Uses',
        'Most uses',
        'Revoked (UTC)',
      ],
      rows.map((i) => [
        i.kind,
        i.kind === 'email' ? i.recipient_name : i.label,
        i.recipient_email,
        utc(i.created_at),
        utc(i.expires_at),
        i.uses,
        i.max_uses,
        utc(i.revoked_at),
      ]),
    );
  }
  const parts = await table(
    'participants',
    'id, user_id, display_name, status, created_at, decided_at, removed_reason',
    'created_at',
  );
  const names = Object.fromEntries(parts.map((p) => [p.id, p.display_name]));
  if (kind === 'registrations' || kind === 'participants') {
    const list = kind === 'participants' ? parts.filter((p) => p.status === 'approved') : parts;
    const emails = await emailsFor(
      db,
      list.map((p) => p.user_id),
    );
    return file(
      ['Participant', 'Email', 'Status', 'Registered (UTC)', 'Decided (UTC)', 'Reason'],
      list.map((p) => [
        p.display_name,
        emails[p.user_id],
        p.status,
        utc(p.created_at),
        utc(p.decided_at),
        p.removed_reason,
      ]),
    );
  }
  if (kind === 'trades') {
    const fills = await table(
      'fills',
      'participant_id, created_at, trading_day, symbol, side, quantity, price, gross, commission, cash_after',
      'created_at',
    );
    return file(
      [
        'Participant',
        'Time (UTC)',
        'Trading day',
        'Symbol',
        'Side',
        'Quantity',
        'Price',
        'Gross',
        'Commission',
        'Cash after',
        'Counts',
      ],
      fills.map((f) => [
        names[f.participant_id],
        utc(f.created_at),
        f.trading_day,
        f.symbol,
        f.side,
        f.quantity,
        f.price,
        f.gross,
        f.commission,
        f.cash_after,
        Date.parse(f.created_at) >= Date.parse(game.trading_starts_at) ? 'Yes' : 'No (practice)',
      ]),
    );
  }
  if (kind === 'performance') {
    const since = game.trading_starts_at ? tradingDayKey(new Date(game.trading_starts_at)) : '';
    const vals = await table(
      'valuations',
      'participant_id, as_of, cash, long_value, short_value, equity, return_pct',
      'as_of',
    );
    return file(
      [
        'Trading day',
        'Participant',
        'Portfolio value',
        'Total return %',
        'Cash',
        'Long positions',
        'Short positions',
      ],
      vals
        .filter((v) => v.as_of >= since)
        .map((v) => [
          v.as_of,
          names[v.participant_id],
          v.equity,
          v.return_pct,
          v.cash,
          v.long_value,
          v.short_value,
        ]),
    );
  }
  let rows;
  if (game.status === 'finalized') {
    const { data } = await db
      .from('hosted_competition_standings')
      .select('rows')
      .eq('competition_id', id)
      .eq('kind', 'final')
      .order('as_of', { ascending: false })
      .limit(1)
      .maybeSingle();
    rows = data?.rows || [];
  } else if (kind === 'results')
    return { status: 409, body: { error: 'The results are not final yet.' } };
  else {
    const s = await computeStandings(db, game);
    rows = [...s.rows, ...s.outside];
  }
  return file(
    [
      'Rank',
      'Participant',
      'Portfolio value',
      'Total return on starting cash %',
      'Trades',
      'Max drawdown %',
      'Note',
    ],
    rows.map((r) => [
      r.rank ?? '',
      r.displayName,
      r.equity,
      r.returnPct,
      r.trades,
      r.maxDrawdown == null ? '' : Math.round(r.maxDrawdown * 10000) / 100,
      r.status ? r.status : r.eligible ? r.priceNote || '' : 'Below the minimum trades',
    ]),
  );
}

export { publishProblems };
