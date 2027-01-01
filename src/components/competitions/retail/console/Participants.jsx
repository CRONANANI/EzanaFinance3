'use client';

import { useEffect, useState } from 'react';
import {
  ActionButton,
  Alert,
  Checkbox,
  Dropdown,
  EmptyState,
  Input,
  MenuItem,
  Modal,
  SkeletonTable,
  SkeletonText,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ds';
import { Pager, Segmented } from '@/components/dashboard/kit';
import { api, money, pct, qty, sendAll, SIDE_LABEL, STATUS_LABEL, tone, when } from '../client';
import { Confirm, Notice, Status } from '../ui';
import { usePage } from './usePage';

const SHOW = [
  ['all', 'Everyone'],
  ['pending', 'Waiting'],
  ['approved', 'In the competition'],
  ['rejected', 'Declined'],
  ['withdrawn', 'Left'],
  ['disqualified', 'Disqualified'],
  ['removed', 'Removed'],
];
const ASK = {
  remove: [
    'Remove',
    'They leave the standings and can no longer trade. Their open orders are cancelled. Their trades stay on record, and you can restore them.',
  ],
  disqualify: [
    'Disqualify',
    'They are listed as disqualified, without a rank. Their open orders are cancelled. Their trades stay on record, and you can restore them.',
  ],
  restore: ['Restore', 'They are back in the competition with their portfolio as it was.'],
};

function Portfolio({ gameId, id, onClose }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    if (id)
      api(`/api/retail-competitions/${gameId}/host/participants/${id}`).then((r) =>
        setD(r.ok ? r.data : { error: r.data.error }),
      );
  }, [gameId, id]);
  return (
    <Modal
      open={Boolean(id)}
      onClose={onClose}
      title={d?.participant?.displayName || 'Participant'}
      size={760}
    >
      {!d ? (
        <SkeletonText lines={6} />
      ) : d.error ? (
        <Alert tone="error">{d.error}</Alert>
      ) : (
        <div className="hc-stack-lg">
          <p className="hc-muted">
            {d.participant.email} · registered {when(d.participant.joinedAt)}
          </p>
          {d.account ? (
            <dl className="hc-facts">
              <div>
                <dt>Portfolio value</dt>
                <dd>{money(d.account.equity)}</dd>
              </div>
              <div>
                <dt>Return</dt>
                <dd className={tone(d.account.returnPct)}>{pct(d.account.returnPct)}</dd>
              </div>
              <div>
                <dt>Cash</dt>
                <dd>{money(d.account.cash)}</dd>
              </div>
            </dl>
          ) : (
            <p className="hc-muted">No portfolio yet: it opens with your approval.</p>
          )}
          {d.holdings.length ? (
            <div className="hc-table-wrap">
              <Table variant="finance">
                <THead>
                  <TR>
                    <TH>Holding</TH>
                    <TH numeric>Shares</TH>
                    <TH numeric>Price</TH>
                    <TH numeric>Value</TH>
                  </TR>
                </THead>
                <TBody>
                  {d.holdings.map((h) => (
                    <TR key={h.symbol}>
                      <TD>{h.symbol}</TD>
                      <TD numeric>{qty(h.quantity)}</TD>
                      <TD numeric>{money(h.price)}</TD>
                      <TD numeric>{money(h.value)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          ) : null}
          {d.fills.length ? (
            <div className="hc-table-wrap">
              <Table variant="finance">
                <THead>
                  <TR>
                    <TH>Trade</TH>
                    <TH>When</TH>
                    <TH numeric>Shares</TH>
                    <TH numeric>Price</TH>
                  </TR>
                </THead>
                <TBody>
                  {d.fills.map((f) => (
                    <TR key={f.id}>
                      <TD>
                        {SIDE_LABEL[f.side]} {f.symbol}
                      </TD>
                      <TD>{when(f.created_at)}</TD>
                      <TD numeric>{qty(f.quantity)}</TD>
                      <TD numeric>{money(f.price)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          ) : d.account ? (
            <p className="hc-muted">No trades yet.</p>
          ) : null}
          <p className="hc-muted">
            You can look, not change: balances and trades are fixed for everyone, including you.
          </p>
        </div>
      )}
    </Modal>
  );
}

export function Participants({ data, gameId, reload, openTab }) {
  const [status, setStatus] = useState(data.counts.pending ? 'pending' : 'all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState([]);
  const [ask, setAsk] = useState(null);
  const [view, setView] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = usePage(`/api/retail-competitions/${gameId}/host/participants`, { page, status, q });
  useEffect(() => {
    setPage(0);
    setPicked([]);
  }, [status, q]);

  async function decide(action, ids, reason) {
    setBusy(true);
    setMsg(null);
    const r = await api(`/api/retail-competitions/${gameId}/host/participants`, {
      method: 'POST',
      body: { action, participantIds: ids, reason },
    });
    setBusy(false);
    setAsk(null);
    if (r.ok) {
      const n = r.data.updated;
      const word = {
        approve: 'approved',
        reject: 'declined',
        remove: 'removed',
        disqualify: 'disqualified',
        restore: 'restored',
      }[action];
      setMsg({
        tone: r.data.note ? 'warning' : 'success',
        text: `${n} ${n === 1 ? 'participant' : 'participants'} ${word}.${r.data.note ? ` ${r.data.note}` : ''}`,
      });
      sendAll(gameId);
    } else setMsg({ text: r.data.error });
    setPicked([]);
    list.reload();
    reload();
  }

  const rows = list.data?.rows || [];
  const waiting = rows.filter((p) => p.status === 'pending');
  const over = ['finalized', 'cancelled'].includes(data.game.phase);
  return (
    <div className="hc-stack-md">
      <div className="hc-toolbar">
        <Input
          type="search"
          aria-label="Search participants"
          placeholder="Search name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Segmented
          words
          label="Show"
          value={status}
          onChange={setStatus}
          options={SHOW.map(([value, label]) => ({
            value,
            label:
              value === 'pending' && data.counts.pending
                ? `${label} (${data.counts.pending})`
                : label,
          }))}
        />
      </div>
      <Notice msg={msg} />
      {waiting.length ? (
        <div className="hc-bulk">
          <Checkbox
            label={
              picked.length
                ? `${picked.length} selected`
                : `Select all ${waiting.length} waiting on this page`
            }
            checked={picked.length === waiting.length}
            onChange={(e) => setPicked(e.target.checked ? waiting.map((p) => p.id) : [])}
          />
          <div className="hc-actions">
            <ActionButton
              size="sm"
              disabled={!picked.length || busy}
              onClick={() => decide('reject', picked)}
            >
              Decline
            </ActionButton>
            <ActionButton
              size="sm"
              variant="primary"
              disabled={!picked.length}
              loading={busy}
              onClick={() => decide('approve', picked)}
            >
              Approve {picked.length || ''}
            </ActionButton>
          </div>
        </div>
      ) : null}
      {list.error ? <Alert tone="error">{list.error}</Alert> : null}
      {!list.data && !list.error ? <SkeletonTable rows={6} /> : null}
      {list.data && !rows.length ? (
        <EmptyState
          icon="bi-people"
          title={q || status !== 'all' ? 'Nobody matches' : 'Nobody has registered yet'}
          description={
            q || status !== 'all'
              ? 'Try another name, or show everyone.'
              : 'Send invitations or share the competition page, and people appear here.'
          }
          action={
            q || status !== 'all' ? (
              <ActionButton
                onClick={() => {
                  setQ('');
                  setStatus('all');
                }}
              >
                Show everyone
              </ActionButton>
            ) : (
              <ActionButton
                variant="primary"
                icon="bi-person-plus"
                onClick={() => openTab('invitations')}
              >
                Invite participants
              </ActionButton>
            )
          }
        />
      ) : null}
      {rows.length ? (
        <div className="hc-table-wrap" aria-busy={list.loading}>
          <Table variant="finance">
            <THead>
              <TR>
                <TH>
                  <span className="sr-only">Select</span>
                </TH>
                <TH>Participant</TH>
                <TH>Status</TH>
                <TH>Came from</TH>
                <TH>Registered</TH>
                <TH>Last trade</TH>
                <TH>
                  <span className="sr-only">Actions</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id}>
                  <TD className="hc-check">
                    {p.status === 'pending' ? (
                      <Checkbox
                        aria-label={`Select ${p.displayName}`}
                        checked={picked.includes(p.id)}
                        onChange={(e) =>
                          setPicked((s) =>
                            e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id),
                          )
                        }
                      />
                    ) : null}
                  </TD>
                  <TD>
                    <strong>{p.displayName}</strong>
                    <div className="hc-muted">{p.email || 'Account deleted'}</div>
                  </TD>
                  <TD>
                    <Status state={p.status}>{STATUS_LABEL[p.status]}</Status>
                    {p.reason ? <div className="hc-muted">{p.reason}</div> : null}
                  </TD>
                  <TD>{p.source}</TD>
                  <TD>{when(p.joinedAt)}</TD>
                  <TD>{p.lastActivity ? when(p.lastActivity) : 'None yet'}</TD>
                  <TD>
                    <div className="hc-row-actions">
                      {p.status === 'pending' && !over ? (
                        <ActionButton
                          variant="row"
                          disabled={busy}
                          onClick={() => decide('approve', [p.id])}
                        >
                          Approve
                        </ActionButton>
                      ) : (
                        <ActionButton size="sm" onClick={() => setView(p.id)}>
                          View
                        </ActionButton>
                      )}
                      {!over ? (
                        <Dropdown
                          align="right"
                          trigger={
                            <span className="ds-act ds-act--secondary ds-act--sm ds-act--icon">
                              <i className="bi bi-three-dots" aria-hidden="true" />
                              <span className="sr-only">More for {p.displayName}</span>
                            </span>
                          }
                        >
                          <MenuItem icon="bi-briefcase" onClick={() => setView(p.id)}>
                            Portfolio and trades
                          </MenuItem>
                          {p.status === 'pending' ? (
                            <MenuItem icon="bi-x-circle" onClick={() => decide('reject', [p.id])}>
                              Decline
                            </MenuItem>
                          ) : null}
                          {p.status === 'approved' ? (
                            <MenuItem
                              icon="bi-slash-circle"
                              onClick={() => setAsk(['disqualify', p])}
                            >
                              Disqualify
                            </MenuItem>
                          ) : null}
                          {p.status === 'approved' ? (
                            <MenuItem
                              icon="bi-person-dash"
                              danger
                              onClick={() => setAsk(['remove', p])}
                            >
                              Remove
                            </MenuItem>
                          ) : null}
                          {['rejected', 'removed', 'withdrawn', 'disqualified'].includes(
                            p.status,
                          ) && p.email ? (
                            <MenuItem
                              icon="bi-arrow-counterclockwise"
                              onClick={() => setAsk(['restore', p])}
                            >
                              {p.status === 'rejected' ? 'Let in after all' : 'Restore'}
                            </MenuItem>
                          ) : null}
                        </Dropdown>
                      ) : null}
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      ) : null}
      <Pager
        page={page}
        count={Math.ceil((list.data?.total || 0) / (list.data?.pageSize || 50))}
        onPage={setPage}
        label="Participant pages"
      />
      <Portfolio gameId={gameId} id={view} onClose={() => setView(null)} />
      <Confirm
        open={Boolean(ask)}
        title={ask ? `${ASK[ask[0]][0]} ${ask[1].displayName}?` : ''}
        action={ask ? ASK[ask[0]][0] : ''}
        danger={ask?.[0] !== 'restore'}
        reason="Reason"
        busy={busy}
        onClose={() => setAsk(null)}
        onConfirm={(why) => decide(ask[0], [ask[1].id], why)}
      >
        <p className="hc-body">
          {ask ? ASK[ask[0]][1] : ''} The reason is kept in the record with your name.
        </p>
      </Confirm>
    </div>
  );
}
