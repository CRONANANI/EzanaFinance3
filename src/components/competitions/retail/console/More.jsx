'use client';

/** The console's shorter views: standings, activity, rules, announcements, reports, co-hosts, settings. */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ActionButton,
  Alert,
  Checkbox,
  EmptyState,
  Input,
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
import { ORDER_ERRORS } from '@/lib/competitions/retail/engine';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { api, money, qty, sendAll, SIDE_LABEL, when } from '../client';
import { Leaderboard } from '../Leaderboard';
import { Confirm, DownloadButton, Notice, Section } from '../ui';
import { auditWord } from './Overview';
import { usePage } from './usePage';

export function Standings({ data, gameId, reload }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const r = data.results;
  async function publish() {
    setBusy(true);
    const res = await api(`/api/retail-competitions/${gameId}/host/results`, { method: 'POST' });
    setBusy(false);
    setAsk(false);
    if (res.ok) {
      sendAll(gameId);
      reload();
    } else setMsg({ text: res.data.error });
  }
  return (
    <div className="hc-stack-lg">
      {r ? (
        <Alert tone="info" title={r.ready ? 'The results are ready' : 'Waiting for closing prices'}>
          {r.ready
            ? r.autoAt
              ? `There are findings to review under Trading activity. Publish when you are done, or the results become final by themselves on ${when(r.autoAt)}.`
              : 'They become final by themselves within a few hours. You can also publish them now.'
            : 'As soon as every stock held has a confirmed closing price for the last trading day, the final ranking is worked out.'}{' '}
          {r.ready && data.isOwner ? (
            <button type="button" className="hc-inline" onClick={() => setAsk(true)}>
              Publish results
            </button>
          ) : null}
        </Alert>
      ) : null}
      <Notice msg={msg} />
      <Leaderboard gameId={gameId} tieRules={TIE_RULES} host />
      <Confirm
        open={ask}
        busy={busy}
        title="Publish the final results?"
        action="Publish results"
        onClose={() => setAsk(false)}
        onConfirm={publish}
      >
        <p className="hc-body">
          Participants get an email with their result. After this, nobody can be disqualified or
          restored, and the results stay as they are.
        </p>
      </Confirm>
    </div>
  );
}

function Findings({ data, gameId, reload }) {
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function close(note) {
    setBusy(true);
    const r = await api(`/api/retail-competitions/${gameId}/host/findings`, {
      method: 'POST',
      body: { findingId: ask.id, note },
    });
    setBusy(false);
    setAsk(null);
    if (r.ok) reload();
    else setMsg({ text: r.data.error });
  }
  return (
    <Section id="ac-find" title="Findings">
      <Notice msg={msg} />
      {data.findings.length ? (
        <ul className="hc-rows">
          {data.findings.map((f) => (
            <li key={f.id}>
              <span>
                {f.details?.players ? <strong>{f.details.players.join(' and ')}: </strong> : null}
                {f.details?.note}
              </span>
              <ActionButton size="sm" onClick={() => setAsk(f)}>
                Mark as reviewed
              </ActionButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hc-muted">
          Nothing unusual. We look for accounts that trade in step, and for prices that jump like a
          stock split.
        </p>
      )}
      <Confirm
        open={Boolean(ask)}
        busy={busy}
        title="Mark as reviewed"
        action="Save"
        reason="What you found"
        onClose={() => setAsk(null)}
        onConfirm={close}
      >
        <p className="hc-body">
          This closes the finding and changes nothing else. To take someone out of the ranking, use
          Participants.
        </p>
      </Confirm>
    </Section>
  );
}

export function Activity({ data, gameId, reload }) {
  const [allAudit, setAllAudit] = useState(false);
  const [kind, setKind] = useState('trades');
  const [symbol, setSymbol] = useState('');
  const [page, setPage] = useState(0);
  const list = usePage(`/api/retail-competitions/${gameId}/host/activity`, { page, kind, symbol });
  useEffect(() => setPage(0), [kind, symbol]);
  const rows = list.data?.rows || [];
  return (
    <div className="hc-stack-lg">
      <Findings data={data} gameId={gameId} reload={reload} />
      <section className="hc-stack" aria-label="Trades">
        <div className="hc-toolbar">
          <Input
            type="search"
            aria-label="Filter by ticker"
            placeholder="Search a ticker"
            value={symbol}
            maxLength={10}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          />
          <Segmented
            words
            label="Show"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'trades', label: 'Trades' },
              { value: 'rejected', label: 'Refused orders' },
            ]}
          />
        </div>
        {list.error ? <Alert tone="error">{list.error}</Alert> : null}
        {!list.data && !list.error ? <SkeletonTable rows={6} /> : null}
        {list.data && !rows.length ? (
          <EmptyState
            icon="bi-graph-up"
            title={kind === 'trades' ? 'No trades yet' : 'No refused orders'}
          />
        ) : null}
        {rows.length ? (
          <div className="hc-table-wrap" aria-busy={list.loading}>
            <Table variant="finance">
              <THead>
                <TR>
                  <TH>Participant</TH>
                  <TH>Order</TH>
                  <TH>When</TH>
                  <TH numeric>Shares</TH>
                  {kind === 'trades' ? (
                    <>
                      <TH numeric>Price</TH>
                      <TH numeric>Value</TH>
                    </>
                  ) : (
                    <TH>Why</TH>
                  )}
                </TR>
              </THead>
              <TBody>
                {rows.map((t) => (
                  <TR key={t.id}>
                    <TD>{t.player}</TD>
                    <TD>
                      {SIDE_LABEL[t.side]} {t.symbol}
                    </TD>
                    <TD>{when(t.created_at)}</TD>
                    <TD numeric>{qty(t.quantity)}</TD>
                    {kind === 'trades' ? (
                      <>
                        <TD numeric>{money(t.price)}</TD>
                        <TD numeric>{money(t.gross)}</TD>
                      </>
                    ) : (
                      <TD>{ORDER_ERRORS[t.reject_reason] || 'Not possible at that moment.'}</TD>
                    )}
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
          label="Activity pages"
        />
      </section>
      <Section id="ac-audit" title="Record of what was done">
        <ul className="hc-rows">
          {data.audit.slice(0, allAudit ? undefined : 10).map((a) => (
            <li key={a.id}>
              <span>
                {auditWord(a)}
                {a.detail?.reason || a.detail?.note ? (
                  <span className="hc-muted">: {a.detail.reason || a.detail.note}</span>
                ) : null}
              </span>
              <span className="hc-muted">{when(a.created_at)}</span>
            </li>
          ))}
        </ul>
        {data.audit.length > 10 ? (
          <button type="button" className="hc-inline" onClick={() => setAllAudit((v) => !v)}>
            {allAudit ? 'Show fewer' : `Show all ${data.audit.length}`}
          </button>
        ) : null}
      </Section>
    </div>
  );
}

export function Rules({ data }) {
  const g = data.game;
  return (
    <div className="hc-cols-2">
      <Section
        id="ru-now"
        title="Rules in force"
        tools={
          !['ended', 'finalized', 'cancelled'].includes(g.phase) ? (
            <ActionButton
              size="sm"
              icon="bi-pencil"
              href={`/partner-dashboard/competitions/${g.id}/edit`}
            >
              Edit
            </ActionButton>
          ) : null
        }
      >
        <ul className="hc-list">
          {g.rule_lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Section>
      <Section id="ru-hist" title="Changes">
        <ul className="hc-rows">
          {data.ruleVersions.map((v) => (
            <li key={v.version}>
              <span>
                <strong>Version {v.version}</strong> {v.change_note}
              </span>
              <span className="hc-muted">{when(v.created_at)}</span>
            </li>
          ))}
        </ul>
        <p className="hc-muted">Each trade is stored with the version it was made under.</p>
      </Section>
    </div>
  );
}

export function Announcements({ data, gameId, reload }) {
  const [text, setText] = useState('');
  const [email, setEmail] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const n = data.counts.approved;
  async function post(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api(`/api/retail-competitions/${gameId}/host/announcements`, {
      method: 'POST',
      body: { body: text, email },
    });
    if (r.ok) {
      const rest = email ? await sendAll(gameId) : null;
      setText('');
      setEmail(false);
      const sent = (r.data.sending?.sent || 0) + (rest?.sent || 0);
      setMsg({
        tone: 'success',
        text: email
          ? `Posted, and emailed to ${sent} ${sent === 1 ? 'person' : 'people'}.${rest?.remaining ? ' The rest go out by themselves.' : ''}`
          : 'Posted. Participants see it in the competition.',
      });
      reload();
    } else setMsg({ text: r.data.error });
    setBusy(false);
  }
  return (
    <div className="hc-stack-lg">
      {data.game.status === 'draft' ? (
        <Alert tone="info">Publish the competition first.</Alert>
      ) : (
        <form onSubmit={post} className="hc-stack hc-narrow">
          <Textarea
            id="an-body"
            label="New announcement"
            rows={5}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Welcome to week two. A reminder that..."
          />
          <Checkbox
            label={`Also send it by email to ${n} ${n === 1 ? 'participant' : 'participants'}`}
            checked={email}
            disabled={!n || !data.emailReady}
            onChange={(e) => setEmail(e.target.checked)}
          />
          <p className="hc-field-hint">
            Up to three a day by email. It goes to everyone in the competition who has not switched
            these emails off.
          </p>
          <div className="hc-actions">
            <ActionButton type="submit" variant="primary" loading={busy} disabled={!text.trim()}>
              {email ? 'Post and email' : 'Post'}
            </ActionButton>
          </div>
          <Notice msg={msg} />
        </form>
      )}
      <Section id="an-all" title="Posted">
        {data.announcements.length ? (
          <ul className="hc-posts">
            {data.announcements.map((a) => (
              <li key={a.id}>
                <p className="hc-muted">
                  {when(a.created_at)}
                  {a.kind === 'rule_change'
                    ? ' · Change of rules or dates'
                    : a.kind === 'reminder'
                      ? ' · Reminder'
                      : ''}
                </p>
                <p>{a.body}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hc-muted">Nothing posted yet.</p>
        )}
      </Section>
    </div>
  );
}

const REPORTS = [
  ['registrations', 'Registrations', 'Everyone who registered, with email, status and dates.'],
  ['participants', 'Participants', 'Everyone in the competition, with email.'],
  ['standings', 'Standings', 'The ranking as it is now.'],
  ['trades', 'Trades', 'Every trade, with price, commission and cash after it.'],
  ['performance', 'Daily performance', 'The value of each portfolio at every market close.'],
  ['results', 'Final results', 'The final ranking. Available once results are final.'],
  ['invitations', 'Invitations', 'Every link and email invitation, and how often it was used.'],
];
export function Reports({ data, gameId }) {
  const final = data.game.phase === 'finalized';
  return (
    <div className="hc-stack">
      <ul className="hc-reports">
        {REPORTS.map(([k, t, d]) => {
          const off = k === 'results' && !final;
          return (
            <li key={k}>
              <div>
                <strong>{t}</strong>
                <p className="hc-muted">{d}</p>
              </div>
              {off ? (
                <span className="hc-muted">Not final yet</span>
              ) : (
                <DownloadButton href={`/api/retail-competitions/${gameId}/host/export?kind=${k}`}>
                  Download
                </DownloadButton>
              )}
            </li>
          );
        })}
      </ul>
      <p className="hc-muted">
        CSV files for Excel, Numbers or Google Sheets. Some hold email addresses: keep them safe and
        use them only to run this competition. Each download is noted in the record.
      </p>
    </div>
  );
}

export function Cohosts({ data, gameId, reload }) {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const path = `/api/retail-competitions/${gameId}/host/cohosts`;
  async function add(e) {
    e.preventDefault();
    setBusy(true);
    const r = await api(path, { method: 'POST', body: { email } });
    setBusy(false);
    if (r.ok) {
      setEmail('');
      setMsg({ tone: 'success', text: 'Co-host added. The competition is now in their list.' });
      reload();
    } else setMsg({ text: r.data.error });
  }
  async function remove() {
    setBusy(true);
    const r = await api(`${path}?userId=${ask.userId}`, { method: 'DELETE' });
    setBusy(false);
    setAsk(null);
    if (r.ok) reload();
    else setMsg({ text: r.data.error });
  }
  return (
    <div className="hc-stack-lg hc-narrow">
      <p className="hc-body">
        A co-host is another Ezana partner with hosting turned on. In this competition they can
        change settings, approve people, invite and post. Only you can end or cancel it, publish the
        results, or choose co-hosts.
      </p>
      {data.cohosts.length ? (
        <ul className="hc-rows">
          {data.cohosts.map((c) => (
            <li key={c.userId}>
              <span>{c.name}</span>
              <span className="hc-muted">since {when(c.addedAt, false)}</span>
              {data.isOwner ? (
                <ActionButton size="sm" onClick={() => setAsk(c)}>
                  Remove
                </ActionButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hc-muted">You are running this on your own.</p>
      )}
      {data.isOwner ? (
        <form onSubmit={add} className="hc-inline-form">
          <Input
            id="ch-email"
            label="Partner’s email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <ActionButton type="submit" variant="primary" loading={busy && !ask}>
            Add co-host
          </ActionButton>
        </form>
      ) : null}
      <Notice msg={msg} />
      <Confirm
        open={Boolean(ask)}
        busy={busy}
        danger
        title={`Remove ${ask?.name || ''}?`}
        action="Remove"
        onClose={() => setAsk(null)}
        onConfirm={remove}
      >
        <p className="hc-body">They lose access to this competition at once.</p>
      </Confirm>
    </div>
  );
}

export function Settings({ data, act, busy }) {
  const g = data.game;
  const [ask, setAsk] = useState(null);
  const over = ['ended', 'finalized', 'cancelled'].includes(g.phase);
  const ASK = {
    end: [
      'End trading now?',
      'End trading',
      'Open orders expire, and the final ranking uses the next market close. This cannot be undone.',
    ],
    cancel: [
      'Cancel this competition?',
      'Cancel competition',
      'Participants are told by email, open orders expire, and there will be no results. This cannot be undone.',
    ],
    archive: [
      'Archive this competition?',
      'Archive',
      'It moves out of your list. Nothing is deleted, and you can bring it back.',
    ],
  };
  return (
    <div className="hc-stack-lg hc-narrow">
      <ul className="hc-reports">
        {!over ? (
          <li>
            <div>
              <strong>Details, dates, rules and access</strong>
              <p className="hc-muted">Participants are told about changes to the rules or dates.</p>
            </div>
            <ActionButton
              size="sm"
              icon="bi-pencil"
              href={`/partner-dashboard/competitions/${g.id}/edit`}
            >
              Edit
            </ActionButton>
          </li>
        ) : null}
        <li>
          <div>
            <strong>Run it again</strong>
            <p className="hc-muted">
              A new draft with the same settings. People, trades and links are not copied.
            </p>
          </div>
          <ActionButton size="sm" icon="bi-copy" loading={busy} onClick={() => act('duplicate')}>
            Duplicate
          </ActionButton>
        </li>
        {data.isOwner && g.phase === 'trading' ? (
          <li>
            <div>
              <strong>End trading early</strong>
              <p className="hc-muted">Before the planned end, {when(g.trading_ends_at)}.</p>
            </div>
            <ActionButton size="sm" className="hc-danger" onClick={() => setAsk('end')}>
              End trading
            </ActionButton>
          </li>
        ) : null}
        {data.isOwner && !over && g.status !== 'draft' ? (
          <li>
            <div>
              <strong>Cancel the competition</strong>
              <p className="hc-muted">For good. Everyone is told.</p>
            </div>
            <ActionButton size="sm" className="hc-danger" onClick={() => setAsk('cancel')}>
              Cancel
            </ActionButton>
          </li>
        ) : null}
        {['draft', 'finalized', 'cancelled'].includes(g.phase) ? (
          <li>
            <div>
              <strong>{g.archived_at ? 'Bring back from the archive' : 'Archive'}</strong>
              <p className="hc-muted">Keeps everything, out of your way.</p>
            </div>
            <ActionButton
              size="sm"
              icon="bi-archive"
              onClick={() => (g.archived_at ? act('unarchive') : setAsk('archive'))}
            >
              {g.archived_at ? 'Bring back' : 'Archive'}
            </ActionButton>
          </li>
        ) : null}
      </ul>
      <p className="hc-muted">
        Need help?{' '}
        <a className="hc-link" href="mailto:partners@ezana.world">
          partners@ezana.world
        </a>
        , or read{' '}
        <Link className="hc-link" href="/help-center">
          the help center
        </Link>
        .
      </p>
      <Confirm
        open={Boolean(ask)}
        busy={busy}
        danger={ask !== 'archive'}
        title={ask ? ASK[ask][0] : ''}
        action={ask ? ASK[ask][1] : ''}
        onClose={() => setAsk(null)}
        onConfirm={async () => {
          await act(ask);
          setAsk(null);
        }}
      >
        <p className="hc-body">{ask ? ASK[ask][2] : ''}</p>
      </Confirm>
    </div>
  );
}
