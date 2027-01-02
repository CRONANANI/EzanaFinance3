'use client';

import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Checkbox,
  EmptyState,
  Input,
  Modal,
  SkeletonStatStrip,
  SkeletonTable,
  Textarea,
} from '@/components/ds';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { PriceNotice } from './PriceNotice';
import { api, money, qty, SIDE_LABEL, STATUS_LABEL, when } from './client';
import { Leaderboard } from './Leaderboard';

const TABS = [
  ['overview', 'Overview'],
  ['players', 'Players'],
  ['invites', 'Invites'],
  ['rules', 'Rules and history'],
  ['activity', 'Activity'],
  ['standings', 'Standings'],
  ['messages', 'Messages'],
  ['reports', 'Reports'],
  ['cohosts', 'Co-hosts'],
];

function Players({ data, gameId, reload }) {
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState([]);
  const [removeFor, setRemoveFor] = useState(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState(null);
  const rows = data.players.filter((p) => filter === 'all' || p.status === filter);

  async function decide(action, ids, why) {
    const r = await api(`/api/retail-competitions/${gameId}/host/participants`, {
      method: 'POST',
      body: { action, participantIds: ids, reason: why },
    });
    if (r.ok) {
      setMsg({
        tone: 'success',
        text: `${r.data.updated} player${r.data.updated === 1 ? '' : 's'} updated.`,
      });
      setSelected([]);
      reload();
    } else setMsg({ tone: 'error', text: r.data.error });
  }

  const pendingSelected = selected.filter(
    (id) => data.players.find((p) => p.id === id)?.status === 'pending',
  );
  return (
    <div>
      <div className="hc-actions" style={{ justifyContent: 'space-between' }}>
        <EzDropdown
          label="Show"
          options={[
            { value: 'all', label: `All (${data.players.length})` },
            { value: 'pending', label: `Waiting (${data.counts.pending})` },
            { value: 'approved', label: `Approved (${data.counts.approved})` },
            { value: 'rejected', label: 'Declined' },
            { value: 'removed', label: 'Removed' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className="hc-actions">
          <button
            type="button"
            className="hc-btn hc-btn--text"
            disabled={!pendingSelected.length}
            onClick={() => decide('reject', pendingSelected)}
          >
            Decline selected
          </button>
          <button
            type="button"
            className="hc-btn hc-btn--primary"
            disabled={!pendingSelected.length}
            onClick={() => decide('approve', pendingSelected)}
          >
            Approve selected ({pendingSelected.length})
          </button>
        </div>
      </div>
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      {rows.length ? (
        <div className="hc-table-wrap">
          <table className="hc-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Select</span>
                </th>
                <th scope="col">Player</th>
                <th scope="col">Email</th>
                <th scope="col">Status</th>
                <th scope="col">Joined</th>
                <th scope="col" className="hc-num">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.status === 'pending' ? (
                      <Checkbox
                        aria-label={`Select ${p.displayName}`}
                        checked={selected.includes(p.id)}
                        onChange={(e) =>
                          setSelected((s) =>
                            e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id),
                          )
                        }
                      />
                    ) : null}
                  </td>
                  <td>
                    {p.displayName}
                    {p.viaInvite ? <span className="hc-muted"> (invite)</span> : null}
                  </td>
                  <td className="hc-muted">{p.email}</td>
                  <td>
                    {STATUS_LABEL[p.status] || p.status}
                    {p.removedReason ? <div className="hc-muted">{p.removedReason}</div> : null}
                  </td>
                  <td>{when(p.joinedAt)}</td>
                  <td className="hc-num">
                    {p.status === 'pending' ? (
                      <button
                        type="button"
                        className="hc-btn hc-btn--text"
                        onClick={() => decide('approve', [p.id])}
                      >
                        Approve
                      </button>
                    ) : null}
                    {p.status === 'approved' ? (
                      <button
                        type="button"
                        data-native-button
                        className="hc-btn hc-btn--danger"
                        onClick={() => setRemoveFor(p)}
                      >
                        Remove
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon="bi-people"
          title="No players here yet"
          description="Share the game link or an invite link."
        />
      )}
      <Modal
        open={Boolean(removeFor)}
        onClose={() => setRemoveFor(null)}
        title={`Remove ${removeFor?.displayName || 'player'}?`}
        footer={
          <div className="hc-actions" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="hc-btn hc-btn--text"
              onClick={() => setRemoveFor(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="hc-btn hc-btn--primary"
              disabled={!reason.trim()}
              onClick={() => {
                decide('remove', [removeFor.id], reason.trim());
                setRemoveFor(null);
                setReason('');
              }}
            >
              Remove player
            </button>
          </div>
        }
      >
        <p className="hc-body">
          Their open orders are cancelled and they leave the standings. Their trades stay on record.
          The reason is logged.
        </p>
        <Textarea
          id="rm-reason"
          label="Reason"
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}

function Invites({ data, gameId, reload }) {
  const [label, setLabel] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [days, setDays] = useState('');
  const [autoApprove, setAutoApprove] = useState(true);
  const [created, setCreated] = useState(null);
  const [msg, setMsg] = useState(null);

  async function create(e) {
    e.preventDefault();
    const r = await api(`/api/retail-competitions/${gameId}/host/invites`, {
      method: 'POST',
      body: { label, maxUses: maxUses || null, expiresInDays: days || null, autoApprove },
    });
    if (r.ok) {
      setCreated(r.data.url);
      setLabel('');
      reload();
    } else setMsg(r.data.error);
  }
  async function revoke(inviteId) {
    const r = await api(
      `/api/retail-competitions/${gameId}/host/invites?inviteId=${encodeURIComponent(inviteId)}`,
      { method: 'DELETE' },
    );
    if (r.ok) reload();
    else setMsg(r.data.error);
  }
  return (
    <div>
      <form onSubmit={create} className="hc-form">
        <Input
          id="iv-label"
          label="Label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          hint="For you, e.g. Tuesday section."
          maxLength={80}
        />
        <Input
          id="iv-max"
          label="Max uses"
          type="number"
          min="1"
          value={maxUses}
          onChange={(e) => setMaxUses(e.target.value)}
          hint="Optional."
        />
        <Input
          id="iv-days"
          label="Expires after (days)"
          type="number"
          min="1"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          hint="Optional."
        />
        <Checkbox
          label="Approve players who use this link automatically"
          checked={autoApprove}
          onChange={(e) => setAutoApprove(e.target.checked)}
        />
        <div className="hc-wide hc-actions">
          <button type="submit" className="hc-btn hc-btn--primary">
            Create invite link
          </button>
        </div>
      </form>
      {created ? (
        <Alert tone="success">
          Copy this link now; it is shown once: <span className="hc-code">{created}</span>
        </Alert>
      ) : null}
      {msg ? <Alert tone="error">{msg}</Alert> : null}
      <div className="hc-table-wrap" style={{ marginTop: 16 }}>
        <table className="hc-table">
          <thead>
            <tr>
              <th scope="col">Label</th>
              <th scope="col" className="hc-num">
                Used
              </th>
              <th scope="col">Expires</th>
              <th scope="col">Approval</th>
              <th scope="col">Status</th>
              <th scope="col" className="hc-num">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.invites.map((i) => (
              <tr key={i.id}>
                <td>{i.label || 'Invite link'}</td>
                <td className="hc-num">
                  {i.uses}
                  {i.max_uses ? ` / ${i.max_uses}` : ''}
                </td>
                <td>{i.expires_at ? when(i.expires_at) : 'Never'}</td>
                <td>{i.auto_approve ? 'Automatic' : 'You approve'}</td>
                <td>{i.revoked_at ? 'Revoked' : 'Active'}</td>
                <td className="hc-num">
                  {!i.revoked_at ? (
                    <button
                      type="button"
                      data-native-button
                      className="hc-btn hc-btn--danger"
                      onClick={() => revoke(i.id)}
                    >
                      Revoke
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Messages({ data, gameId, reload }) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState('announcement');
  const [msg, setMsg] = useState(null);
  async function post(e) {
    e.preventDefault();
    const r = await api(`/api/retail-competitions/${gameId}/host/announcements`, {
      method: 'POST',
      body: { body: text, kind },
    });
    if (r.ok) {
      setText('');
      reload();
    } else setMsg(r.data.error);
  }
  return (
    <div className="hc-split">
      <div className="hc-main">
        {data.announcements.length ? (
          data.announcements.map((a) => (
            <div key={a.id} className="hc-announce">
              <div className="hc-announce-meta">
                {when(a.created_at)} · {a.kind.replace('_', ' ')}
              </div>
              <p className="hc-body" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                {a.body}
              </p>
            </div>
          ))
        ) : (
          <p className="hc-muted">No messages yet.</p>
        )}
      </div>
      <aside className="hc-side">
        <form onSubmit={post} style={{ display: 'grid', gap: 12 }}>
          <EzDropdown
            label="Type"
            options={[
              { value: 'announcement', label: 'Announcement' },
              { value: 'reminder', label: 'Reminder' },
            ]}
            value={kind}
            onChange={setKind}
          />
          <Textarea
            id="an-body"
            label="Message to players"
            rows={5}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="hc-actions">
            <button type="submit" className="hc-btn hc-btn--primary" disabled={!text.trim()}>
              Post
            </button>
          </div>
          <p className="hc-muted">Posts appear on the game page. Email delivery is planned.</p>
          {msg ? <Alert tone="error">{msg}</Alert> : null}
        </form>
      </aside>
    </div>
  );
}

function Cohosts({ data, gameId, reload }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState(null);
  async function add(e) {
    e.preventDefault();
    const r = await api(`/api/retail-competitions/${gameId}/host/cohosts`, {
      method: 'POST',
      body: { email },
    });
    if (r.ok) {
      setEmail('');
      setMsg({ tone: 'success', text: 'Co-host added.' });
      reload();
    } else setMsg({ tone: 'error', text: r.data.error });
  }
  return (
    <div>
      <p className="hc-body">
        A co-host must be an Ezana partner with hosting turned on. For this game only, they can edit
        settings, publish, manage players and invite links, and post messages. Only the owner can
        add co-hosts, end trading early or cancel the game.
      </p>
      {data.cohosts.length ? (
        <ul className="hc-list">
          {data.cohosts.map((c) => (
            <li key={c.userId}>
              {c.name} (added {when(c.addedAt, false)})
            </li>
          ))}
        </ul>
      ) : (
        <p className="hc-muted">No co-hosts.</p>
      )}
      {data.isOwner ? (
        <form onSubmit={add} className="hc-form" style={{ marginTop: 12 }}>
          <Input
            id="ch-email"
            label="Partner email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <div className="hc-actions" style={{ alignSelf: 'end' }}>
            <button type="submit" className="hc-btn hc-btn--primary">
              Add co-host
            </button>
          </div>
        </form>
      ) : null}
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
    </div>
  );
}

function TradesTable({ trades }) {
  if (!trades.length) return <p className="hc-muted">No trades yet.</p>;
  return (
    <div className="hc-table-wrap">
      <table className="hc-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Player</th>
            <th scope="col">Trade</th>
            <th scope="col" className="hc-num">
              Shares
            </th>
            <th scope="col" className="hc-num">
              Price
            </th>
            <th scope="col" className="hc-num">
              Value
            </th>
          </tr>
        </thead>
        <tbody>
          {trades.map((t, i) => (
            <tr key={`${t.created_at}-${i}`}>
              <td>{when(t.created_at || t.day)}</td>
              <td>{t.player}</td>
              <td>
                {SIDE_LABEL[t.side]} {t.symbol}
              </td>
              <td className="hc-num">{qty(t.quantity)}</td>
              <td className="hc-num">{money(t.price)}</td>
              <td className="hc-num">{money(t.gross)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HostConsole({ gameId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('overview');
  const [confirm, setConfirm] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const r = await api(`/api/retail-competitions/${gameId}/host`);
    if (r.ok) {
      setData(r.data);
      setError(null);
    } else setError(r.data.error || 'The host console could not be loaded.');
  }, [gameId]);

  useEffect(() => {
    load();
  }, [load]);

  async function status(action) {
    setConfirm(null);
    const r = await api(`/api/retail-competitions/${gameId}/status`, {
      method: 'POST',
      body: { action },
    });
    if (r.ok) {
      setMsg(null);
      load();
    } else setMsg(r.data.error);
  }

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) {
    return (
      <div>
        <SkeletonStatStrip />
        <SkeletonTable rows={6} />
      </div>
    );
  }
  const g = data.game;
  const link =
    typeof window !== 'undefined' ? `${window.location.origin}/c/${g.slug}` : `/c/${g.slug}`;
  const canEdit = !['ended', 'finalized', 'cancelled'].includes(g.phase);

  return (
    <>
      <div className="hc-head">
        <div>
          <span className="hc-label">{g.phase_label}</span>
          <h1 className="hc-title">{g.name}</h1>
          <p className="hc-sub">
            <span>
              Trading {when(g.trading_starts_at)} to {when(g.trading_ends_at)}
            </span>
            <span>Rules version {g.rules_version}</span>
          </p>
        </div>
        <div className="hc-actions">
          <Link className="hc-link" href={`/c/${g.slug}`}>
            View game page
          </Link>
          {canEdit ? (
            <Link className="hc-link" href={`/partner-dashboard/competitions/${g.id}/edit`}>
              Edit settings
            </Link>
          ) : null}
          {g.status === 'draft' ? (
            <button
              type="button"
              className="hc-btn hc-btn--primary"
              onClick={() => status('publish')}
            >
              Publish
            </button>
          ) : null}
          {['published', 'active'].includes(g.status) && data.isOwner ? (
            <>
              {g.phase === 'trading' ? (
                <button
                  type="button"
                  className="hc-btn hc-btn--text"
                  onClick={() => setConfirm('end')}
                >
                  End trading now
                </button>
              ) : null}
              <button
                type="button"
                data-native-button
                className="hc-btn hc-btn--danger"
                onClick={() => setConfirm('cancel')}
              >
                Cancel game
              </button>
            </>
          ) : null}
        </div>
      </div>
      {msg ? <Alert tone="error">{msg}</Alert> : null}
      <PriceNotice
        unpriced={data.prices?.unpriced}
        delayed={data.prices?.delayed}
        audience="host"
      />
      <SummaryMetrics label="Competition figures">
        {[
          ['Players', data.counts.approved],
          ['Waiting', data.counts.pending],
          ['Trades', data.counts.trades],
          ['Starting cash', money(g.starting_cash)],
          ['Flags', data.flags.length],
        ].map(([label, v]) => (
          <SummaryMetric key={label} label={label}>
            {v}
          </SummaryMetric>
        ))}
      </SummaryMetrics>
      <div className="hc-tabs" role="tablist" aria-label="Host console">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="hc-tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
            {id === 'players' && data.counts.pending ? (
              <span className="hc-tab-count">{data.counts.pending}</span>
            ) : null}
          </button>
        ))}
      </div>
      <div className="hc-section">
        {tab === 'overview' ? (
          <div className="hc-grid-3">
            <div>
              <h3 className="hc-section-title">Share</h3>
              <p className="hc-code">{link}</p>
              <p className="hc-muted" style={{ marginTop: 8 }}>
                {g.visibility === 'public'
                  ? 'Listed in the public game directory.'
                  : 'Unlisted: only people with the link see it.'}
              </p>
            </div>
            <div>
              <h3 className="hc-section-title">Rules</h3>
              <ul className="hc-list">
                {g.rule_lines.slice(0, 7).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="hc-section-title">Top of the standings</h3>
              {data.standings.length ? (
                <ol className="hc-list">
                  {data.standings.slice(0, 5).map((s) => (
                    <li key={s.participantId}>
                      {s.displayName}{' '}
                      <span className="hc-muted">{Number(s.returnPct).toFixed(2)}%</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="hc-muted">Standings start when players join.</p>
              )}
            </div>
          </div>
        ) : null}
        {tab === 'players' ? <Players data={data} gameId={gameId} reload={load} /> : null}
        {tab === 'invites' ? <Invites data={data} gameId={gameId} reload={load} /> : null}
        {tab === 'rules' ? (
          <div className="hc-split">
            <div className="hc-main">
              <ul className="hc-list">
                {g.rule_lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
            <aside className="hc-side">
              <h3 className="hc-section-title">Version history</h3>
              {data.ruleVersions.map((v) => (
                <div key={v.version} className="hc-announce">
                  <div className="hc-announce-meta">
                    Version {v.version} · {when(v.created_at)}
                  </div>
                  <div className="hc-body">{v.change_note}</div>
                </div>
              ))}
            </aside>
          </div>
        ) : null}
        {tab === 'activity' ? (
          <div>
            <h3 className="hc-section-title">Integrity flags</h3>
            {data.flags.length ? (
              <ul className="hc-list">
                {data.flags.map((f) => (
                  <li key={f.players.join('|')}>
                    {f.players.join(' and ')}: {f.note}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hc-muted">No players are trading in lockstep.</p>
            )}
            <h3 className="hc-section-title" style={{ marginTop: 24 }}>
              Recent trades
            </h3>
            <TradesTable trades={data.trades} />
            <h3 className="hc-section-title" style={{ marginTop: 24 }}>
              Rejected orders
            </h3>
            {data.rejectedOrders.length ? (
              <ul className="hc-list">
                {data.rejectedOrders.slice(0, 30).map((o, i) => (
                  <li key={`${o.created_at}-${i}`}>
                    {when(o.created_at)}: {o.player}, {SIDE_LABEL[o.side]} {o.symbol} (
                    {o.reject_reason})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hc-muted">None.</p>
            )}
            <h3 className="hc-section-title" style={{ marginTop: 24 }}>
              Audit log
            </h3>
            <ul className="hc-list">
              {data.audit.map((a) => (
                <li key={a.id}>
                  {when(a.created_at)}: {a.action.replace(/_/g, ' ')}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {tab === 'standings' ? <Leaderboard rows={data.standings} tieRules={TIE_RULES} /> : null}
        {tab === 'messages' ? <Messages data={data} gameId={gameId} reload={load} /> : null}
        {tab === 'reports' ? (
          <div>
            <p className="hc-body">
              Download CSV files for grading or your own records. Every file is built from the
              immutable trade ledger.
            </p>
            <div className="hc-actions" style={{ marginTop: 12 }}>
              {[
                ['standings', 'Standings'],
                ['players', 'Players'],
                ['trades', 'All trades'],
              ].map(([k, label]) => (
                <a
                  key={k}
                  className="hc-link"
                  href={`/api/retail-competitions/${gameId}/host/export?kind=${k}`}
                >
                  <i className="bi bi-download" aria-hidden /> {label}
                </a>
              ))}
            </div>
          </div>
        ) : null}
        {tab === 'cohosts' ? <Cohosts data={data} gameId={gameId} reload={load} /> : null}
      </div>
      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm === 'cancel' ? 'Cancel this game?' : 'End trading now?'}
        footer={
          <div className="hc-actions" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="hc-btn hc-btn--text" onClick={() => setConfirm(null)}>
              Keep it running
            </button>
            <button
              type="button"
              className="hc-btn hc-btn--primary"
              onClick={() => status(confirm)}
            >
              {confirm === 'cancel' ? 'Cancel game' : 'End trading'}
            </button>
          </div>
        }
      >
        <p className="hc-body">
          {confirm === 'cancel'
            ? 'Players are told the game was cancelled. Open orders expire. This cannot be undone.'
            : 'Open orders expire and final standings are computed at the next close. This cannot be undone.'}
        </p>
      </Modal>
    </>
  );
}
