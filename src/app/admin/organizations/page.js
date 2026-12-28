'use client';

/**
 * /admin/organizations: which councils are open, and the only screen that archives one. Shown to
 * whoever /api/admin/organizations answers; that route is the real gate (withAdmin). It shows
 * nothing that is inside a council.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Heading,
  Input,
  Modal,
  PageHeader,
  SkeletonTable,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from '@/components/ds';
import { SecondStep, SecurityNav, adminFetch, when } from '@/components/admin/shared';

const API = '/api/admin/organizations';

/* The four changes: what the dialog says and what it sends. */
const CHANGES = {
  archive: {
    title: (o) => `Archive ${o.name}`,
    text: (o) =>
      `Its ${o.members} members lose access at once, also on pages they have open. Nothing is deleted, and their roles are kept.`,
    button: 'Archive',
    done: (o) => `${o.name} is archived.`,
    url: API,
    body: { archived: true },
  },
  open: {
    title: (o) => `Open ${o.name} again`,
    text: () =>
      'Each active member gets back what they had before, and nothing more. A legal hold stays.',
    button: 'Open again',
    done: (o) => `${o.name} is open again.`,
    url: API,
    body: { archived: false },
  },
  hold: {
    title: (o) => `Put ${o.name} on legal hold`,
    text: () =>
      'Its records cannot be deleted until the hold ends. Nothing changes for its members.',
    button: 'Put on hold',
    done: (o) => `${o.name} is on legal hold.`,
    url: `${API}/hold`,
    body: { hold: true },
  },
  release: {
    title: (o) => `End the legal hold on ${o.name}`,
    text: () => 'Nothing is deleted. Deleting its records still needs a separate approval.',
    button: 'End the hold',
    done: (o) => `The legal hold on ${o.name} has ended.`,
    url: `${API}/hold`,
    body: { hold: false },
  },
};

function ChangeDialog({ org, change, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(null);
  const c = CHANGES[change];

  const send = async () => {
    setBusy(true);
    setError('');
    const r = await adminFetch(c.url, {
      method: 'POST',
      body: JSON.stringify({ organizationId: org.id, ...c.body, reason: reason.trim() }),
    });
    setBusy(false);
    if (r.ok) return onDone(c.done(org));
    if (/^mfa_/.test(r.code || '')) return setStep(r.code);
    return setError(r.json.error || 'Nothing was changed. Try again.');
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title={c.title(org)}
      footer={
        step ? null : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={change === 'archive' ? 'danger' : 'primary'}
              onClick={send}
              disabled={busy || reason.trim().length < 5}
            >
              {c.button}
            </Button>
          </>
        )
      }
    >
      {step ? (
        <SecondStep code={step} onPassed={() => setStep(null)} />
      ) : (
        <>
          <p className="sadm-note">{c.text(org)}</p>
          <Input
            label="Reason"
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
          />
          {error && <Alert tone="error">{error}</Alert>}
        </>
      )}
    </Modal>
  );
}

export default function OrganizationsPage() {
  const [state, setState] = useState({ status: 'loading' });
  const [chosen, setChosen] = useState(null);
  const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    const r = await adminFetch(API);
    if (r.ok) setState({ status: 'ready', data: r.json });
    else if (r.status === 401 || r.status === 403) setState({ status: 'closed', code: r.code });
    else setState({ status: 'error', error: r.json.error });
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const { data } = state;

  return (
    <main id="main-content" className="sadm">
      <SecurityNav />
      <PageHeader
        title="Organizations"
        lead="Which councils are open. An administrator never sees what is inside one."
      />
      {state.status === 'loading' && <SkeletonTable rows={4} />}
      {state.status === 'closed' &&
        (/^mfa_/.test(state.code || '') ? (
          <SecondStep code={state.code} onPassed={load} />
        ) : (
          <EmptyState
            icon="bi-shield-lock"
            title="Not available"
            description="Only an administrator can see this page."
          />
        ))}
      {state.status === 'error' && (
        <ErrorState
          title="Could not load organizations"
          description={state.error || 'Nothing was changed.'}
          action={<Button onClick={load}>Try again</Button>}
        />
      )}
      {data && (
        <section className="sadm-section" aria-labelledby="sadm-orgs">
          {notice && (
            <div role="status">
              <Alert tone="success">{notice}</Alert>
            </div>
          )}
          {!data.ready && (
            <Alert tone="warning">
              Archiving is not available until the database change for it has run.
            </Alert>
          )}
          <Heading id="sadm-orgs">Councils</Heading>
          <div className="sadm-scroll" role="region" aria-labelledby="sadm-orgs" tabIndex={0}>
            <Table>
              <THead>
                <TR>
                  <TH>Organization</TH>
                  <TH>State</TH>
                  <TH>Active members</TH>
                  <TH>Change</TH>
                </TR>
              </THead>
              <TBody>
                {data.organizations.map((o) => (
                  <TR key={o.id}>
                    <TD>{o.name}</TD>
                    <TD>
                      <Badge tone={o.archived ? 'warning' : 'brand'}>
                        {o.archived ? 'Archived' : 'Open'}
                      </Badge>
                      {o.archivedAt && (
                        <span className="sadm-sub">
                          Since {when(o.archivedAt)}. Records kept until at least{' '}
                          {when(o.keepUntil)}.
                        </span>
                      )}
                      {o.legalHold && <span className="sadm-sub">On legal hold.</span>}
                    </TD>
                    <TD className="sadm-mono">{o.members}</TD>
                    <TD>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!data.ready}
                        onClick={() =>
                          setChosen({ org: o, change: o.archived ? 'open' : 'archive' })
                        }
                      >
                        {o.archived ? 'Open again' : 'Archive'}
                      </Button>{' '}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!data.ready}
                        onClick={() =>
                          setChosen({ org: o, change: o.legalHold ? 'release' : 'hold' })
                        }
                      >
                        {o.legalHold ? 'End legal hold' : 'Legal hold'}
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
        </section>
      )}
      {chosen && (
        <ChangeDialog
          org={chosen.org}
          change={chosen.change}
          onClose={() => setChosen(null)}
          onDone={(text) => {
            setNotice(text);
            setChosen(null);
            load();
          }}
        />
      )}
    </main>
  );
}
