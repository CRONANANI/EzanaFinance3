/**
 * Hosted competitions: the host console. Players, approvals, invite links,
 * announcements, co-hosts, activity, integrity flags and exports. Server only.
 *
 * Every handler starts with requireHostedGame(), which checks that the caller
 * owns or co-hosts the game AND still holds hosting rights. Hosts see their
 * own players' emails (as on HTMW, for running the game) and nothing about
 * players outside their games. Hosts can't change balances, trades or scores.
 */
import { requireHostedGame } from './access.js';
import { audit, hostGameView } from './service-games.js';
import { computeStandings } from './service-trading.js';
import { gameInviteUrl, newToken } from './secrets.js';
import { hostStanding } from './access.js';

const clean = (s, max) =>
  typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

/** Spreadsheet-safe CSV cell (no formula injection). */
export function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header, rows) {
  return [header.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');
}

async function emailsFor(db, userIds) {
  const out = {};
  for (const id of userIds) {
    const { data } = await db.auth.admin.getUserById(id);
    out[id] = data?.user?.email || null;
  }
  return out;
}

/**
 * Pairs of players whose fills match symbol, side and day at least five times
 * and make up most of their trading: a sign of one person running two
 * accounts. A flag for the host to look at, never an automatic action.
 */
export function lockstepFlags(fills = [], names = {}) {
  const byPlayer = {};
  for (const f of fills) {
    (byPlayer[f.participant_id] = byPlayer[f.participant_id] || new Set()).add(`${f.trading_day}|${f.symbol}|${f.side}`);
  }
  const ids = Object.keys(byPlayer);
  const flags = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = byPlayer[ids[i]];
      const b = byPlayer[ids[j]];
      let shared = 0;
      for (const k of a) if (b.has(k)) shared += 1;
      const ratio = shared / Math.min(a.size, b.size);
      if (shared >= 5 && ratio >= 0.8) {
        flags.push({
          players: [names[ids[i]] || ids[i], names[ids[j]] || ids[j]],
          shared,
          note: `${shared} identical trades (same stock, side and day).`,
        });
      }
    }
  }
  return flags;
}

export async function getHostConsole(db, user, id) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const game = got.game;
  const [{ data: parts }, { data: invites }, { data: announcements }, { data: auditRows }, { data: versions }, { data: cohosts }, { data: fills }, { data: rejected }] =
    await Promise.all([
      db.from('hosted_competition_participants').select('id, user_id, display_name, status, created_at, decided_at, removed_reason, invite_id').eq('competition_id', id).order('created_at'),
      db.from('hosted_competition_invites').select('id, label, auto_approve, max_uses, uses, expires_at, revoked_at, created_at').eq('competition_id', id).order('created_at', { ascending: false }),
      db.from('hosted_competition_announcements').select('id, kind, body, created_at').eq('competition_id', id).order('created_at', { ascending: false }).limit(50),
      db.from('hosted_competition_audit_log').select('id, action, detail, created_at, actor_user_id').eq('competition_id', id).order('id', { ascending: false }).limit(100),
      db.from('hosted_competition_rule_versions').select('version, change_note, created_at').eq('competition_id', id).order('version', { ascending: false }),
      db.from('hosted_competition_cohosts').select('user_id, created_at').eq('competition_id', id),
      db.from('hosted_competition_fills').select('participant_id, symbol, side, quantity, price, gross, commission, trading_day, created_at').eq('competition_id', id).order('created_at', { ascending: false }).limit(1000),
      db.from('hosted_competition_orders').select('participant_id, symbol, side, quantity, reject_reason, created_at').eq('competition_id', id).eq('status', 'rejected').order('created_at', { ascending: false }).limit(100),
    ]);
  const players = parts || [];
  const emails = await emailsFor(db, players.map((p) => p.user_id));
  const names = Object.fromEntries(players.map((p) => [p.id, p.display_name]));
  const cohostNames = {};
  for (const c of cohosts || []) {
    const { data } = await db.from('partners').select('display_name').eq('user_id', c.user_id).maybeSingle();
    cohostNames[c.user_id] = data?.display_name || 'Partner';
  }
  const standings = game.status === 'draft' ? { rows: [], unpriced: [], delayed: [] } : await computeStandings(db, game);
  return {
    status: 200,
    body: {
      game: hostGameView(game),
      isOwner: game.host_user_id === user.id,
      counts: {
        approved: players.filter((p) => p.status === 'approved').length,
        pending: players.filter((p) => p.status === 'pending').length,
        rejected: players.filter((p) => p.status === 'rejected').length,
        removed: players.filter((p) => p.status === 'removed').length,
        trades: (fills || []).length,
      },
      players: players.map((p) => ({
        id: p.id,
        displayName: p.display_name,
        email: emails[p.user_id],
        status: p.status,
        joinedAt: p.created_at,
        decidedAt: p.decided_at,
        removedReason: p.removed_reason,
        viaInvite: Boolean(p.invite_id),
      })),
      invites: invites || [],
      announcements: announcements || [],
      audit: (auditRows || []).map(({ actor_user_id: _a, ...r }) => r),
      ruleVersions: versions || [],
      cohosts: (cohosts || []).map((c) => ({ userId: c.user_id, name: cohostNames[c.user_id], addedAt: c.created_at })),
      trades: (fills || []).slice(0, 300).map((f) => ({ ...f, player: names[f.participant_id] || 'Player' })),
      rejectedOrders: (rejected || []).map((o) => ({ ...o, player: names[o.participant_id] || 'Player' })),
      flags: lockstepFlags(fills || [], names),
      standings: standings.rows,
      prices: { unpriced: standings.unpriced, delayed: standings.delayed },
    },
  };
}

export async function decideParticipant(db, user, id, body = {}, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const ids = (Array.isArray(body.participantIds) ? body.participantIds : [body.participantId])
    .filter((x) => /^[0-9a-f-]{36}$/i.test(String(x || '')))
    .slice(0, 500);
  const action = body.action;
  if (!ids.length || !['approve', 'reject', 'remove'].includes(action)) {
    return { status: 400, body: { error: 'Choose players and an action.' } };
  }
  const reason = clean(body.reason, 300) || null;
  if (action === 'remove' && !reason) return { status: 422, body: { error: 'Give a reason for removing a player.' } };

  const { data: rows } = await db
    .from('hosted_competition_participants')
    .select('id, status')
    .eq('competition_id', id)
    .in('id', ids);
  let done = 0;
  for (const p of rows || []) {
    if (action === 'approve') {
      if (p.status !== 'pending') continue;
      if (got.game.capacity != null) {
        const { count } = await db
          .from('hosted_competition_participants')
          .select('id', { count: 'exact', head: true })
          .eq('competition_id', id)
          .eq('status', 'approved');
        if ((count || 0) >= got.game.capacity) break;
      }
      const { error } = await db.rpc('hosted_competition_open_account', { p_participant: p.id, p_decided_by: user.id });
      if (error) throw new Error(`approve: ${error.message}`);
    } else if (action === 'reject') {
      if (p.status !== 'pending') continue;
      await db
        .from('hosted_competition_participants')
        .update({ status: 'rejected', decided_by: user.id, decided_at: now.toISOString() })
        .eq('id', p.id);
    } else {
      if (p.status !== 'approved') continue;
      await db
        .from('hosted_competition_participants')
        .update({ status: 'removed', removed_reason: reason, decided_by: user.id, decided_at: now.toISOString() })
        .eq('id', p.id);
      await db
        .from('hosted_competition_orders')
        .update({ status: 'cancelled', cancelled_at: now.toISOString(), reject_reason: 'player_removed' })
        .eq('participant_id', p.id)
        .eq('status', 'open');
    }
    done += 1;
  }
  await audit(db, id, user.id, `participants_${action}`, { count: done, reason });
  return { status: 200, body: { updated: done } };
}

export async function createGameInvite(db, user, id, body = {}, now = new Date()) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const maxUses = body.maxUses === '' || body.maxUses == null ? null : Number(body.maxUses);
  if (maxUses != null && (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 10000)) {
    return { status: 422, body: { error: 'Uses must be a whole number from 1 to 10,000.' } };
  }
  const days = body.expiresInDays === '' || body.expiresInDays == null ? null : Number(body.expiresInDays);
  if (days != null && (!Number.isInteger(days) || days < 1 || days > 365)) {
    return { status: 422, body: { error: 'Expiry is 1 to 365 days.' } };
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
      expires_at: days ? new Date(now.getTime() + days * 86400000).toISOString() : null,
      created_by: user.id,
    })
    .select('id, label, auto_approve, max_uses, uses, expires_at, created_at')
    .single();
  if (error) throw new Error(`invite: ${error.message}`);
  await audit(db, id, user.id, 'invite_created', { inviteId: data.id, label: data.label });
  /* The raw token is shown once; only its hash is stored. */
  return { status: 201, body: { invite: data, url: gameInviteUrl(got.game.slug, token) } };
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
  if (!data) return { status: 404, body: { error: 'Invite not found.' } };
  await audit(db, id, user.id, 'invite_revoked', { inviteId });
  return { status: 200, body: { revoked: inviteId } };
}

export async function postAnnouncement(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const text = clean(body.body, 4000);
  if (!text) return { status: 422, body: { error: 'Write the announcement first.' } };
  const kind = body.kind === 'reminder' ? 'reminder' : 'announcement';
  const { data, error } = await db
    .from('hosted_competition_announcements')
    .insert({ competition_id: id, author_user_id: user.id, kind, body: text })
    .select('id, kind, body, created_at')
    .single();
  if (error) throw new Error(`announcement: ${error.message}`);
  await audit(db, id, user.id, 'announcement', { id: data.id });
  return { status: 201, body: { announcement: data } };
}

/** Add a co-host: another partner with hosting on, found by their email. Owner only. */
export async function addCohost(db, user, id, body = {}) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  if (got.game.host_user_id !== user.id) return { status: 403, body: { error: 'Only the game owner can add co-hosts.' } };
  const email = String(body.email || '').trim().toLowerCase();
  if (!email) return { status: 422, body: { error: 'Enter the partner\'s email.' } };
  const { data: prof } = await db.from('profiles').select('id').ilike('email', email).maybeSingle();
  if (!prof) return { status: 404, body: { error: 'No partner with hosting found for that email.' } };
  const standing = await hostStanding(db, { id: prof.id, app_metadata: {} });
  if (!standing.canHost) return { status: 404, body: { error: 'No partner with hosting found for that email.' } };
  if (prof.id === user.id) return { status: 409, body: { error: 'You already own this game.' } };
  const { error } = await db
    .from('hosted_competition_cohosts')
    .upsert({ competition_id: id, user_id: prof.id, added_by: user.id }, { onConflict: 'competition_id,user_id' });
  if (error) throw new Error(`cohost: ${error.message}`);
  await audit(db, id, user.id, 'cohost_added', {});
  return { status: 201, body: { ok: true } };
}

export async function exportGameCsv(db, user, id, kind) {
  const got = await requireHostedGame(db, user, id);
  if (!got.game) return got;
  const { data: parts } = await db
    .from('hosted_competition_participants')
    .select('id, user_id, display_name, status, created_at')
    .eq('competition_id', id);
  const names = Object.fromEntries((parts || []).map((p) => [p.id, p.display_name]));
  if (kind === 'trades') {
    const { data: fills } = await db
      .from('hosted_competition_fills')
      .select('participant_id, created_at, trading_day, symbol, side, quantity, price, gross, commission, cash_after')
      .eq('competition_id', id)
      .order('created_at');
    return {
      csv: toCsv(
        ['Player', 'Time (UTC)', 'Trading day', 'Symbol', 'Side', 'Quantity', 'Price', 'Gross', 'Commission', 'Cash after'],
        (fills || []).map((f) => [names[f.participant_id], f.created_at, f.trading_day, f.symbol, f.side, f.quantity, f.price, f.gross, f.commission, f.cash_after]),
      ),
      filename: `${got.game.slug}-trades.csv`,
    };
  }
  if (kind === 'players') {
    const emails = await emailsFor(db, (parts || []).map((p) => p.user_id));
    return {
      csv: toCsv(
        ['Player', 'Email', 'Status', 'Joined (UTC)'],
        (parts || []).map((p) => [p.display_name, emails[p.user_id], p.status, p.created_at]),
      ),
      filename: `${got.game.slug}-players.csv`,
    };
  }
  const standings = await computeStandings(db, got.game);
  return {
    csv: toCsv(
      ['Rank', 'Player', 'Portfolio value', 'Total return on starting cash %', 'Trades', 'Max drawdown %', 'Ranked', 'Price note'],
      standings.rows.map((r) => [r.rank ?? '', r.displayName, r.equity, r.returnPct, r.trades, Math.round(r.maxDrawdown * 10000) / 100, r.eligible ? 'Yes' : 'No (below minimum trades)', r.priceNote || '']),
    ),
    filename: `${got.game.slug}-standings.csv`,
  };
}
