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

function ChangeDialog({ org, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(null);
  const archiving = !org.archived;

  const send = async () => {
    setBusy(true);
    setError('');
    const r = await adminFetch(API, {
      method: 'POST',
      body: JSON.stringify({ organizationId: org.id, archived: archiving, reason: reason.trim() }),
    });
    setBusy(false);
    if (r.ok) return onDone(archiving);
    if (/^mfa_/.test(r.code || '')) return setStep(r.code);
    return setError(r.json.error || 'Nothing was changed. Try again.');
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title={archiving ? `Archive ${org.name}` : `Open ${org.name} again`}
      footer={
        step ? null : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={archiving ? 'danger' : 'primary'}
              onClick={send}
              disabled={busy || reason.trim().length < 5}
            >
              {archiving ? 'Archive' : 'Open again'}
            </Button>
          </>
        )
      }
    >
      {step ? (
        <SecondStep code={step} onPassed={() => setStep(null)} />
      ) : (
        <>
          <p className="sadm-note">
            {archiving
              ? `Its ${org.members} members lose access at once, also on pages they have open. Nothing is deleted, and their roles are kept.`
              : 'Each active member gets back what they had before, and nothing more.'}
          </p>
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
                          {when(o.keepUntil)}
                          {o.legalHold ? ', on legal hold' : ''}.
                        </span>
                      )}
                    </TD>
                    <TD className="sadm-mono">{o.members}</TD>
                    <TD>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={!data.ready}
                        onClick={() => setChosen(o)}
                      >
                        {o.archived ? 'Open again' : 'Archive'}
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
          org={chosen}
          onClose={() => setChosen(null)}
          onDone={(archived) => {
            setNotice(`${chosen.name} is ${archived ? 'archived' : 'open again'}.`);
            setChosen(null);
            load();
          }}
        />
      )}
    </main>
  );
}
