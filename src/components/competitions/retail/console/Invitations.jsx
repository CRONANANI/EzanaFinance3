'use client';

import { useEffect, useRef, useState } from 'react';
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
  Table,
  Textarea,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ds';
import { Pager, Segmented } from '@/components/dashboard/kit';
import { api, sendAll, when } from '../client';
import { Confirm, DownloadButton, LinkPanel, Notice, Status } from '../ui';
import { usePage } from './usePage';

const DELIVERY = {
  queued: 'Queued',
  sending: 'Sending',
  sent: 'Sent',
  delivered: 'Delivered',
  bounced: 'Bounced',
  complained: 'Marked as spam',
  failed: 'Not sent',
  suppressed: 'Not allowed',
};
const STATE = {
  active: 'Active',
  used_up: 'Used up',
  waiting: 'Not registered yet',
  registered: 'Registered',
  pending_approval: 'Waiting for your approval',
  accepted: 'In the competition',
  expired: 'Expired',
  revoked: 'Revoked',
};
const REVIEW = {
  ready: 'will be invited',
  duplicate: 'listed twice',
  invalid: 'not a valid address',
  participant: 'already in the competition',
  already_invited: 'already invited',
  suppressed: 'bounced or asked not to be invited',
};

function EmailPreview({ gameId, message, name }) {
  const [p, setP] = useState(null);
  useEffect(() => {
    const t = setTimeout(
      () =>
        api(`/api/retail-competitions/${gameId}/host/messages/preview`, {
          method: 'POST',
          body: { kind: 'invitation', personalMessage: message, name },
        }).then((r) => r.ok && setP(r.data.preview)),
      400,
    );
    return () => clearTimeout(t);
  }, [gameId, message, name]);
  if (!p) return null;
  return (
    <div className="hc-mail" aria-label="Preview of the email">
      <p className="hc-mail-subject">{p.subject}</p>
      {p.lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      {p.quote ? <blockquote>{p.quote}</blockquote> : null}
      <dl>
        {p.facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <span className="ds-act ds-act--primary" aria-hidden="true">
        {p.button}
      </span>
      {p.after.map((l) => (
        <p key={l} className="hc-muted">
          {l}
        </p>
      ))}
      <p className="hc-muted">Our address and a link to stop competition invitations follow.</p>
    </div>
  );
}

function NewLink({ gameId, onMade }) {
  const [f, setF] = useState({ label: '', maxUses: '', expiresInDays: '', autoApprove: true });
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api(`/api/retail-competitions/${gameId}/host/invites`, {
      method: 'POST',
      body: { ...f, maxUses: f.maxUses || null, expiresInDays: f.expiresInDays || null },
    });
    setBusy(false);
    setFields(r.data.fields || {});
    if (r.ok) {
      setF({ label: '', maxUses: '', expiresInDays: '', autoApprove: true });
      onMade(r.data.url);
    } else setMsg({ text: r.data.error });
  }
  return (
    <form onSubmit={create} className="hc-form">
      <div className="hc-wide">
        <p className="hc-body">
          One link for many people: post it in a class page, a group chat or a newsletter. Whoever
          has it can register.
        </p>
      </div>
      <Input
        id="iv-label"
        label="Name of this link"
        value={f.label}
        onChange={(e) => setF({ ...f, label: e.target.value })}
        placeholder="Tuesday section"
        hint="Only you see it. It tells you where people came from."
        maxLength={80}
      />
      <div />
      <Input
        id="iv-days"
        label="Expires after (days)"
        type="number"
        min="1"
        max="365"
        value={f.expiresInDays}
        onChange={(e) => setF({ ...f, expiresInDays: e.target.value })}
        error={fields.expiresInDays}
        hint="Empty: it does not expire."
      />
      <Input
        id="iv-max"
        label="Most people who can use it"
        type="number"
        min="1"
        value={f.maxUses}
        onChange={(e) => setF({ ...f, maxUses: e.target.value })}
        error={fields.maxUses}
        hint="Empty: no limit."
      />
      <div className="hc-wide">
        <Checkbox
          label="Let people in as soon as they register"
          checked={f.autoApprove}
          onChange={(e) => setF({ ...f, autoApprove: e.target.checked })}
        />
      </div>
      <div className="hc-wide hc-actions">
        <ActionButton type="submit" variant="primary" icon="bi-link-45deg" loading={busy}>
          Create link
        </ActionButton>
      </div>
      {msg ? (
        <div className="hc-wide">
          <Notice msg={msg} />
        </div>
      ) : null}
    </form>
  );
}

function EmailInvites({ gameId, bulk, onSent, emailReady }) {
  const [one, setOne] = useState({ name: '', email: '' });
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [days, setDays] = useState('14');
  const [autoApprove, setAuto] = useState(true);
  const [review, setReview] = useState(null);
  const [progress, setProgress] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const file = useRef(null);
  const source = bulk ? { text } : { recipients: [one] };
  const path = `/api/retail-competitions/${gameId}/host/invites/email`;

  async function look(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api(path, { method: 'POST', body: { ...source, review: true } });
    setBusy(false);
    if (r.ok) setReview(r.data);
    else setMsg({ text: r.data.error });
  }
  async function send() {
    setBusy(true);
    const r = await api(path, {
      method: 'POST',
      body: { ...source, message, expiresInDays: Number(days), autoApprove, confirmed: true },
    });
    if (!r.ok) {
      setBusy(false);
      setReview(null);
      return setMsg({ text: r.data.error });
    }
    const total = r.data.summary.queued || 0;
    const first = r.data.sending || {};
    setProgress({ done: (first.sent || 0) + (first.failed || 0), total });
    const rest = await sendAll(gameId, (p) =>
      setProgress({
        done: Math.min(total, (first.sent || 0) + (first.failed || 0) + p.sent + p.failed),
        total,
      }),
    );
    setBusy(false);
    setReview(null);
    setProgress(null);
    setText('');
    setOne({ name: '', email: '' });
    const sent = (first.sent || 0) + rest.sent;
    const limit = r.data.summary.daily_limit;
    const late = Math.max(0, total - sent - (first.failed || 0) - rest.failed);
    setMsg({
      tone: limit || late || first.failed || rest.failed ? 'warning' : 'success',
      text: [
        `${sent} ${sent === 1 ? 'invitation' : 'invitations'} sent.`,
        late ? `${late} are still queued and go out by themselves.` : null,
        (first.failed || 0) + rest.failed
          ? `${(first.failed || 0) + rest.failed} could not be sent: see the table below.`
          : null,
        limit ? `${limit} are over today’s limit. Send them tomorrow, or share a link.` : null,
      ]
        .filter(Boolean)
        .join(' '),
    });
    onSent();
    return undefined;
  }
  async function load(f) {
    if (!f) return;
    if (f.size > 500_000)
      return setMsg({ text: 'That file is too large. Use a list of up to 2,000 addresses.' });
    setText(await f.text());
    if (file.current) file.current.value = '';
    return undefined;
  }
  const s = review?.summary || {};
  const ready = Math.min(s.ready || 0, review?.max || 0);
  const names = bulk ? null : one.name;
  return (
    <>
      <form onSubmit={look} className="hc-invite-grid">
        <div className="hc-form hc-form--one">
          {!emailReady ? (
            <Alert tone="warning">
              Email is not switched on right now. Share an invitation link instead.
            </Alert>
          ) : null}
          {bulk ? (
            <>
              <p className="hc-body">
                Each person gets their own invitation, which works once and only for their address.
              </p>
              <Textarea
                id="iv-list"
                label="Email addresses"
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={'ada@example.edu\nGrace Hopper, grace@example.edu'}
                hint="One on each line, or separated by commas. Names are optional."
              />
              <div className="hc-actions">
                <input
                  ref={file}
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  className="sr-only"
                  aria-label="CSV file with names and emails"
                  onChange={(e) => load(e.target.files?.[0])}
                />
                <ActionButton icon="bi-upload" onClick={() => file.current?.click()}>
                  Upload a CSV file
                </ActionButton>
              </div>
            </>
          ) : (
            <>
              <p className="hc-body">
                An invitation for one person. It works once, and only for their address.
              </p>
              <Input
                id="iv-email"
                label="Email"
                type="email"
                value={one.email}
                onChange={(e) => setOne({ ...one, email: e.target.value })}
                required
              />
              <Input
                id="iv-name"
                label="Name"
                value={one.name}
                onChange={(e) => setOne({ ...one, name: e.target.value })}
                maxLength={80}
                hint="Optional. Used in the greeting."
              />
            </>
          )}
          <Textarea
            id="iv-msg"
            label="Personal message"
            rows={3}
            maxLength={500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            hint="Optional. No web addresses: the invitation has its own button."
          />
          <Input
            id="iv-exp"
            label="Expires after (days)"
            type="number"
            min="1"
            max="90"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
          <Checkbox
            label="Let them in as soon as they register"
            checked={autoApprove}
            onChange={(e) => setAuto(e.target.checked)}
          />
          <div className="hc-actions">
            <ActionButton
              type="submit"
              variant="primary"
              loading={busy && !review}
              disabled={!emailReady || (bulk ? !text.trim() : !one.email.trim())}
            >
              Review {bulk ? 'recipients' : 'and send'}
            </ActionButton>
          </div>
          <Notice msg={msg} />
        </div>
        <EmailPreview gameId={gameId} message={message} name={names} />
      </form>
      <Modal
        open={Boolean(review)}
        onClose={() => !busy && setReview(null)}
        title="Check before sending"
        size={600}
        footer={
          <div className="hc-actions hc-actions--end">
            <ActionButton disabled={busy} onClick={() => setReview(null)}>
              Back
            </ActionButton>
            <ActionButton
              variant="primary"
              loading={busy}
              disabled={!ready || ready > (review?.leftToday ?? 0) + (s.ready || 0)}
              onClick={send}
            >
              Send {ready} {ready === 1 ? 'invitation' : 'invitations'}
            </ActionButton>
          </div>
        }
      >
        {review ? (
          <div className="hc-stack">
            <ul className="hc-rows">
              {Object.entries(REVIEW)
                .filter(([k]) => s[k])
                .map(([k, label]) => (
                  <li key={k}>
                    <span>{label.charAt(0).toUpperCase() + label.slice(1)}</span>
                    <strong>{s[k]}</strong>
                  </li>
                ))}
            </ul>
            {(s.ready || 0) > review.max ? (
              <Alert tone="warning">
                Up to {review.max} can be sent at a time. Shorten the list, then send the rest.
              </Alert>
            ) : null}
            {(s.ready || 0) > review.leftToday ? (
              <Alert tone="warning">
                You can send {review.leftToday} more today. The rest will not be sent: try again
                tomorrow, or share a link.
              </Alert>
            ) : null}
            {progress ? (
              <div role="status">
                <progress className="hc-progress" max={progress.total || 1} value={progress.done} />
                <p className="hc-muted">
                  {progress.done} of {progress.total} sent. Keep this open until it finishes; if you
                  close it, the rest is sent later.
                </p>
              </div>
            ) : null}
            <ul className="hc-recipients">
              {review.rows.slice(0, 200).map((r, i) => (
                <li key={`${r.email}-${i}`} data-ok={r.status === 'ready' ? '' : undefined}>
                  <span>
                    {r.email || '(empty)'}
                    {r.name ? ` (${r.name})` : ''}
                  </span>
                  <span className="hc-muted">{REVIEW[r.status]}</span>
                </li>
              ))}
            </ul>
            <p className="hc-muted">
              Only write to people who would expect to hear from you about this competition.
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}

const METHODS = [
  ['link', 'Invitation link', 'bi-link-45deg'],
  ['one', 'Email one person', 'bi-envelope'],
  ['many', 'Email many people', 'bi-people'],
];

export function Invitations({ data, gameId, reload }) {
  const [method, setMethod] = useState('link');
  const [made, setMade] = useState(null);
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [ask, setAsk] = useState(null);
  const [people, setPeople] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = usePage(`/api/retail-competitions/${gameId}/host/invites`, {
    page,
    kind,
    status,
    q,
  });
  useEffect(() => setPage(0), [kind, status, q]);
  const again = () => {
    list.reload();
    reload();
  };
  const g = data.game;
  const draft = g.status === 'draft';
  const over = ['ended', 'finalized', 'cancelled'].includes(g.phase);

  async function act(action, i) {
    setBusy(true);
    setMsg(null);
    const path = `/api/retail-competitions/${gameId}/host/invites`;
    const r =
      action === 'revoke'
        ? await api(`${path}?inviteId=${i.id}`, { method: 'DELETE' })
        : await api(path, { method: 'PATCH', body: { inviteId: i.id, action } });
    setBusy(false);
    setAsk(null);
    if (!r.ok) return setMsg({ text: r.data.error });
    if (action === 'replace') {
      setMade(r.data.url);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else
      setMsg({
        tone: 'success',
        text:
          action === 'resend'
            ? 'The invitation is on its way again. The link in the earlier email no longer works.'
            : 'The invitation no longer works.',
      });
    if (action === 'resend') sendAll(gameId).then(list.reload);
    return again();
  }

  const rows = list.data?.rows || [];
  return (
    <div className="hc-stack-lg">
      {draft ? (
        <Alert tone="info">Publish the competition first. Then you can invite people.</Alert>
      ) : null}
      {over ? (
        <Alert tone="info">This competition is over, so nobody can be invited any more.</Alert>
      ) : null}
      {!draft && !over ? (
        <section className="hc-stack-lg" aria-label="Invite participants">
          <Segmented
            words
            tabs="hc-inv"
            label="How to invite"
            value={method}
            onChange={(m) => {
              setMethod(m);
              setMade(null);
            }}
            options={METHODS.map(([value, label, icon]) => ({ value, label, icon }))}
          />
          <div
            role="tabpanel"
            id={`hc-inv-panel-${method}`}
            aria-labelledby={`hc-inv-tab-${method}`}
          >
            {method === 'link' ? (
              made ? (
                <div className="hc-stack">
                  <h2 className="hc-section-title">Your new invitation link</h2>
                  <LinkPanel url={made} title={`Invitation to ${g.name}`} secret />
                  <div className="hc-actions">
                    <ActionButton icon="bi-eye" href={`/c/${g.slug}`} target="_blank">
                      Preview the page
                    </ActionButton>
                    <ActionButton onClick={() => setMade(null)}>Make another</ActionButton>
                  </div>
                </div>
              ) : (
                <NewLink
                  gameId={gameId}
                  onMade={(u) => {
                    setMade(u);
                    again();
                  }}
                />
              )
            ) : (
              <EmailInvites
                key={method}
                gameId={gameId}
                bulk={method === 'many'}
                emailReady={data.emailReady}
                onSent={again}
              />
            )}
          </div>
        </section>
      ) : null}

      <section className="hc-stack" aria-labelledby="iv-all">
        <div className="hc-block-head">
          <h2 id="iv-all" className="hc-section-title">
            Invitations
          </h2>
          <DownloadButton href={`/api/retail-competitions/${gameId}/host/export?kind=invitations`}>
            Export
          </DownloadButton>
        </div>
        <div className="hc-toolbar">
          <Input
            type="search"
            aria-label="Search invitations"
            placeholder="Search name, label or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Segmented
            words
            label="Type"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'All' },
              { value: 'link', label: 'Links' },
              { value: 'email', label: 'Emails' },
            ]}
          />
          <Segmented
            words
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'Any status' },
              { value: 'waiting', label: 'Not registered' },
              { value: 'registered', label: 'Registered' },
              { value: 'expired', label: 'Expired' },
              { value: 'revoked', label: 'Revoked' },
            ]}
          />
        </div>
        <Notice msg={msg} />
        {list.error ? <Alert tone="error">{list.error}</Alert> : null}
        {!list.data && !list.error ? <SkeletonTable rows={5} /> : null}
        {list.data && !rows.length ? (
          <EmptyState
            icon="bi-envelope-open"
            title="No invitations here"
            description={
              q || kind !== 'all' || status !== 'all'
                ? 'Nothing matches these filters.'
                : 'Links and emails you send appear here, with who registered through them.'
            }
          />
        ) : null}
        {rows.length ? (
          <div className="hc-table-wrap" aria-busy={list.loading}>
            <Table variant="finance">
              <THead>
                <TR>
                  <TH>Invitation</TH>
                  <TH>Sent or created</TH>
                  <TH>Delivery</TH>
                  <TH>Registration</TH>
                  <TH numeric>Used</TH>
                  <TH>Expires</TH>
                  <TH>
                    <span className="sr-only">Actions</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((i) => {
                  const email = i.kind === 'email';
                  const ended = Boolean(i.revoked_at);
                  return (
                    <TR key={i.id}>
                      <TD>
                        <strong>
                          {email
                            ? i.recipient_name || i.recipient_email
                            : i.label || 'Invitation link'}
                        </strong>
                        <div className="hc-muted">
                          {email
                            ? i.recipient_name
                              ? i.recipient_email
                              : 'Email invitation'
                            : i.auto_approve
                              ? 'Link, joins at once'
                              : 'Link, you approve'}
                        </div>
                      </TD>
                      <TD>
                        {when(i.sent_at || i.created_at)}
                        {i.sends > 1 ? <div className="hc-muted">sent {i.sends} times</div> : null}
                      </TD>
                      <TD>
                        {email ? (
                          <Status state={i.delivery}>{DELIVERY[i.delivery]}</Status>
                        ) : (
                          <span className="hc-muted">Shared by you</span>
                        )}
                      </TD>
                      <TD>
                        <Status state={i.state}>{STATE[i.state]}</Status>
                      </TD>
                      <TD numeric>
                        {i.participants.length ? (
                          <button type="button" className="hc-inline" onClick={() => setPeople(i)}>
                            {i.uses}
                            {i.max_uses ? ` / ${i.max_uses}` : ''}
                          </button>
                        ) : (
                          <>
                            {i.uses}
                            {i.max_uses ? ` / ${i.max_uses}` : ''}
                          </>
                        )}
                      </TD>
                      <TD>{i.expires_at ? when(i.expires_at, false) : 'Never'}</TD>
                      <TD>
                        {!ended && !over ? (
                          <div className="hc-row-actions">
                            <Dropdown
                              align="right"
                              trigger={
                                <span className="ds-act ds-act--secondary ds-act--sm ds-act--icon">
                                  <i className="bi bi-three-dots" aria-hidden="true" />
                                  <span className="sr-only">
                                    Actions for {i.label || i.recipient_email || 'this link'}
                                  </span>
                                </span>
                              }
                            >
                              {email && !i.uses ? (
                                <MenuItem icon="bi-send" onClick={() => act('resend', i)}>
                                  Send again
                                </MenuItem>
                              ) : null}
                              {!email ? (
                                <MenuItem
                                  icon="bi-arrow-repeat"
                                  onClick={() => setAsk(['replace', i])}
                                >
                                  Replace with a new link
                                </MenuItem>
                              ) : null}
                              {i.participants.length ? (
                                <MenuItem icon="bi-people" onClick={() => setPeople(i)}>
                                  Who registered
                                </MenuItem>
                              ) : null}
                              {!i.uses || !email ? (
                                <MenuItem
                                  icon="bi-slash-circle"
                                  danger
                                  onClick={() => setAsk(['revoke', i])}
                                >
                                  Revoke
                                </MenuItem>
                              ) : null}
                            </Dropdown>
                          </div>
                        ) : null}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </div>
        ) : null}
        <Pager
          page={page}
          count={Math.ceil((list.data?.total || 0) / (list.data?.pageSize || 50))}
          onPage={setPage}
          label="Invitation pages"
        />
        <p className="hc-muted">
          &quot;Sent&quot; means the email service accepted the message. &quot;Delivered&quot;
          appears only when it confirms that the message arrived.
        </p>
      </section>
      <Confirm
        open={Boolean(ask)}
        busy={busy}
        danger={ask?.[0] === 'revoke'}
        title={ask?.[0] === 'replace' ? 'Replace this link?' : 'Revoke this invitation?'}
        action={ask?.[0] === 'replace' ? 'Replace' : 'Revoke'}
        onClose={() => setAsk(null)}
        onConfirm={() => act(ask[0], ask[1])}
      >
        <p className="hc-body">
          {ask?.[0] === 'replace'
            ? 'You get a new link with the same settings. The old one stops working at once. People who already registered stay in.'
            : 'It stops working at once. People who already registered stay in.'}
        </p>
      </Confirm>
      <Modal
        open={Boolean(people)}
        onClose={() => setPeople(null)}
        title={`Registered through ${people?.label || people?.recipient_name || people?.recipient_email || 'this link'}`}
      >
        <ul className="hc-rows">
          {(people?.participants || []).map((p) => (
            <li key={p.id}>
              <span>{p.displayName}</span>
              <span className="hc-muted">
                {p.status === 'approved'
                  ? 'In the competition'
                  : p.status === 'pending'
                    ? 'Waiting for approval'
                    : p.status}
              </span>
            </li>
          ))}
        </ul>
        {people && people.uses > people.participants.length ? (
          <p className="hc-muted">
            And {people.uses - people.participants.length} more. See Participants.
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
