'use client';

/**
 * /admin/network: employers that asked to recruit, the events each is let into, and the rights of
 * partners. /api/admin/network is the real gate. Nobody's profile, search or note is shown here.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  EmptyState,
  ErrorState,
  Heading,
  Input,
  PageHeader,
  Select,
  SkeletonTable,
} from '@/components/ds';
import { SecondStep, SecurityNav, adminFetch, when } from '@/components/admin/shared';

const API = '/api/admin/network';
const STEPS = {
  pending: [
    ['approve', 'Approve'],
    ['reject', 'Do not approve'],
  ],
  approved: [
    ['suspend', 'Suspend'],
    ['revoke', 'End for good'],
  ],
  suspended: [
    ['restore', 'Open again'],
    ['revoke', 'End for good'],
  ],
};
const STATE = {
  pending: 'Waiting',
  approved: 'Approved',
  rejected: 'Not approved',
  suspended: 'Suspended',
  revoked: 'Ended',
};
const RIGHTS = [
  { value: 'judging', label: 'Judging' },
  { value: 'sponsorship', label: 'Sponsorship' },
  { value: 'academic', label: 'Academic partnership' },
];

function Employer({ e, games, send, busy }) {
  const [reason, setReason] = useState('');
  return (
    <section className="sadm-section">
      <Heading as="h2">{e.name}</Heading>
      <p className="sadm-note">
        {STATE[e.state]}. Asked by {e.by}
        {e.requester_role ? `, ${e.requester_role}` : ''}, {when(e.created_at)}.{' '}
        {e.website ? (
          <a href={e.website} target="_blank" rel="noopener noreferrer nofollow">
            {e.website}
          </a>
        ) : null}
      </p>
      {e.about ? <p className="sadm-note">{e.about}</p> : null}
      {STEPS[e.state] ? (
        <div className="sadm-form">
          <Input
            id={`r-${e.id}`}
            label="Reason, kept on record"
            value={reason}
            maxLength={500}
            onChange={(x) => setReason(x.target.value)}
          />
          <div className="sadm-actions">
            {STEPS[e.state].map(([step, label]) => (
              <Button
                key={step}
                variant={['approve', 'restore'].includes(step) ? 'primary' : 'secondary'}
                disabled={busy || reason.trim().length < 3}
                onClick={() => send('POST', { id: e.id, step, reason }, `${e.name}: done.`)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {e.state === 'approved' && games.length ? (
        <fieldset style={{ border: 0, margin: '16px 0 0', padding: 0 }}>
          <legend>Competitions it is let into</legend>
          {games.map((g) => (
            <Checkbox
              key={g.id}
              label={g.name}
              checked={e.events.includes(g.id)}
              disabled={busy}
              onChange={(x) =>
                send(
                  'PUT',
                  { kind: 'event', employer: e.id, event: g.id, on: x.target.checked },
                  `${e.name}: saved.`,
                )
              }
            />
          ))}
        </fieldset>
      ) : null}
    </section>
  );
}

export default function NetworkAdminPage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [step, setStep] = useState(null);
  const [right, setRight] = useState({ username: '', capability: 'judging', reason: '' });

  const load = useCallback(async () => {
    const r = await adminFetch(API);
    if (r.ok) {
      setData(r.json);
      setFailed(null);
    } else setFailed(r);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const send = async (method, body, done) => {
    setBusy(true);
    setNote(null);
    const r = await adminFetch(API, { method, body: JSON.stringify(body) });
    if (r.ok) {
      setNote({ tone: 'success', text: done });
      await load();
    } else if (/^mfa_/.test(r.code || ''))
      setStep({ code: r.code, again: () => send(method, body, done) });
    else setNote({ tone: 'error', text: r.json.error || 'That did not work. Try again.' });
    setBusy(false);
  };

  if (failed)
    return (
      <main id="main-content" className="sadm">
        {/^mfa_/.test(failed.code || '') ? (
          <SecondStep code={failed.code} onPassed={load} />
        ) : failed.status === 401 || failed.status === 403 ? (
          <EmptyState icon="bi-shield-lock" title="Administrators only" />
        ) : (
          <ErrorState
            title="Could not load this page"
            description="Nothing was changed."
            action={<Button onClick={load}>Try again</Button>}
          />
        )}
      </main>
    );
  return (
    <main id="main-content" className="sadm">
      <SecurityNav />
      <PageHeader
        title="Network"
        lead="Who may recruit, at which competitions, and what each partner may do. None of these follows from another."
      />
      {step ? (
        <SecondStep
          code={step.code}
          onPassed={() => {
            setStep(null);
            step.again();
          }}
        />
      ) : null}
      {note ? <Alert tone={note.tone}>{note.text}</Alert> : null}
      {!data ? <SkeletonTable rows={4} /> : null}
      {data && !data.employers.length ? (
        <EmptyState icon="bi-building" title="No employer has asked yet" />
      ) : null}
      {data?.employers.map((e) => (
        <Employer key={e.id + e.state} e={e} games={data.games} send={send} busy={busy} />
      ))}
      {data ? (
        <section className="sadm-section">
          <Heading as="h2">Partner rights</Heading>
          <p className="sadm-note">
            Hosting is turned on with a partner invite. None of these opens people who look for
            work.
          </p>
          <ul>
            {data.capabilities.map((c) => (
              <li key={c.name + c.capability}>
                {c.name}: {RIGHTS.find((r) => r.value === c.capability)?.label}
              </li>
            ))}
          </ul>
          <div className="sadm-form">
            <Input
              id="n-user"
              label="Ezana username"
              value={right.username}
              onChange={(e) => setRight((x) => ({ ...x, username: e.target.value }))}
            />
            <Select
              id="n-right"
              label="Right"
              value={right.capability}
              options={RIGHTS}
              onChange={(e) => setRight((x) => ({ ...x, capability: e.target.value }))}
            />
            <Input
              id="n-reason"
              label="Reason, kept on record"
              value={right.reason}
              onChange={(e) => setRight((x) => ({ ...x, reason: e.target.value }))}
            />
            <div className="sadm-actions">
              {[true, false].map((on) => (
                <Button
                  key={String(on)}
                  variant={on ? 'primary' : 'secondary'}
                  disabled={busy || !right.username.trim()}
                  onClick={() => send('PUT', { kind: 'capability', ...right, on }, 'Saved.')}
                >
                  {on ? 'Give' : 'Take away'}
                </Button>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
