'use client';

/**
 * /admin/access: who administers Ezana, and the only screen that changes it. Super Admin only.
 * Shown to whoever /api/admin/roles answers; that route is the real gate (withAdmin), asks for a
 * recent authenticator code for every change and refuses a change to one's own role.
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
  Select,
  SkeletonTable,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from '@/components/ds';
import { SecondStep, SecurityNav, adminFetch, when } from '@/components/admin/shared';

const API = '/api/admin/roles';
const ATTENTION = {
  no_second_step: 'No two-step sign-in',
  locked: 'Account locked',
  address_not_confirmed: 'Email not confirmed',
  not_seen_90_days: 'Not seen in the last 90 days',
};

function ChangeDialog({ mode, person, roles, onClose, onDone }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(person?.role || 'staff');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(null);
  const label = person ? person.name || person.email || 'this account' : '';
  const removing = mode === 'remove';
  const ready = reason.trim().length >= 5 && (person || email.includes('@'));

  const send = async () => {
    setBusy(true);
    setError('');
    const who = person ? { userId: person.user_id } : { email: email.trim() };
    const r = await adminFetch(API, {
      method: removing ? 'DELETE' : 'POST',
      body: JSON.stringify({ ...who, reason: reason.trim(), ...(removing ? {} : { role }) }),
    });
    setBusy(false);
    if (r.ok) return onDone();
    if (/^mfa_/.test(r.code || '')) return setStep(r.code);
    return setError(r.json.error || 'Nothing was changed. Try again.');
  };

  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title={
        removing
          ? `Remove ${label}'s role`
          : person
            ? `Change ${label}'s role`
            : 'Add an administrator'
      }
      footer={
        step ? null : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={removing ? 'danger' : 'primary'}
              onClick={send}
              loading={busy}
              disabled={!ready}
            >
              {removing ? 'Remove role' : person ? 'Change role' : 'Give role'}
            </Button>
          </>
        )
      }
    >
      {step ? (
        <SecondStep
          code={step}
          onPassed={() => {
            setStep(null);
            send();
          }}
        />
      ) : (
        <div className="sadm-form">
          {!person && (
            <Input
              id="sadm-email"
              label="Email of an existing account"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
          {removing ? (
            <p className="sadm-note">
              They lose every admin tool on their next request. Their own account, plan, partner
              access and councils stay as they are.
            </p>
          ) : (
            <>
              <Select
                id="sadm-role"
                label="Role"
                value={role}
                options={roles.map((r) => ({ value: r.id, label: r.label }))}
                onChange={(e) => setRole(e.target.value)}
              />
              <p className="sadm-note">
                This opens platform tools only. It does not open anyone&rsquo;s portfolio,
                conversations or council, and does not make them a partner.
              </p>
            </>
          )}
          <Input
            id="sadm-reason"
            label="Reason"
            hint="Kept with the role, for whoever reviews it later."
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
          />
          {error && <Alert tone="error">{error}</Alert>}
        </div>
      )}
    </Modal>
  );
}

export default function AdminAccessPage() {
  const [state, setState] = useState({ status: 'loading' });
  const [dialog, setDialog] = useState(null);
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
  const active = (data?.people || []).filter((p) => p.status === 'active');
  const ended = (data?.people || []).filter((p) => p.status !== 'active');
  const roleOf = (id) => data?.roles.find((r) => r.id === id)?.label || id;
  const pending = active.flatMap((p) => p.attention.map((a) => ({ p, a })));

  return (
    <main id="main-content" className="sadm">
      <SecurityNav />
      <PageHeader
        title="Administrators"
        lead="Who runs the platform. Separate from partner access and council membership, which a role never gives."
        actions={
          data && (
            <Button variant="primary" onClick={() => setDialog({ mode: 'add' })}>
              Add an administrator
            </Button>
          )
        }
      />
      {state.status === 'loading' && <SkeletonTable rows={3} />}
      {state.status === 'closed' &&
        (/^mfa_/.test(state.code || '') ? (
          <SecondStep code={state.code} onPassed={load} />
        ) : (
          <EmptyState
            icon="bi-shield-lock"
            title="Not available"
            description="Only a Super Admin can see this page."
          />
        ))}
      {state.status === 'error' && (
        <ErrorState
          title="Could not load administrators"
          description={state.error || 'Nothing was changed.'}
          action={<Button onClick={load}>Try again</Button>}
        />
      )}
      {data && (
        <>
          {notice && (
            <div role="status">
              <Alert tone="success">{notice}</Alert>
            </div>
          )}
          {pending.length > 0 && (
            <section className="sadm-section" aria-labelledby="sadm-pending">
              <Heading id="sadm-pending">Needs attention</Heading>
              <ul className="sadm-note">
                {pending.map(({ p, a }) => (
                  <li key={`${p.user_id}-${a}`}>
                    {p.name || p.email || 'An account'}
                    {p.self ? ' (you)' : ''}: {ATTENTION[a]}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="sadm-section" aria-labelledby="sadm-people">
            <Heading id="sadm-people">People with a role</Heading>
            <div className="sadm-scroll" role="region" aria-labelledby="sadm-people" tabIndex={0}>
              <Table>
                <THead>
                  <TR>
                    <TH>Account</TH>
                    <TH>Role</TH>
                    <TH>Two-step sign-in</TH>
                    <TH>Last sign-in</TH>
                    <TH>Given</TH>
                    <TH>Change</TH>
                  </TR>
                </THead>
                <TBody>
                  {active.map((p) => (
                    <TR key={p.user_id}>
                      <TD>
                        {p.name || p.email || p.user_id}
                        {p.self ? ' (you)' : ''}
                        {p.name && p.email && <span className="sadm-sub">{p.email}</span>}
                      </TD>
                      <TD>
                        <span className="sadm-badges">
                          <Badge tone={p.role === 'super_admin' ? 'gold' : 'brand'}>
                            {roleOf(p.role)}
                          </Badge>
                          {p.locked && <Badge tone="warning">Locked</Badge>}
                        </span>
                        {p.extra_capabilities?.length > 0 && (
                          <span className="sadm-sub">
                            Also:{' '}
                            {p.extra_capabilities.map((c) => data.capabilities[c] || c).join(', ')}
                          </span>
                        )}
                      </TD>
                      <TD>
                        {p.secondStep == null ? 'Could not check' : p.secondStep ? 'On' : 'Off'}
                      </TD>
                      <TD className="sadm-mono">{when(p.lastSignIn)}</TD>
                      <TD>
                        <span className="sadm-mono">
                          {p.granted_at ? when(p.granted_at) : 'Date not kept'}
                        </span>
                        <span className="sadm-sub">
                          {p.granted_by_name ? `by ${p.granted_by_name}` : 'at setup'}
                          {p.reason ? `: ${p.reason}` : ''}
                        </span>
                      </TD>
                      <TD>
                        {p.self ? (
                          <span className="sadm-sub">Another Super Admin changes yours</span>
                        ) : (
                          <span className="sadm-actions">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setDialog({ mode: 'change', person: p })}
                            >
                              Change
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDialog({ mode: 'remove', person: p })}
                            >
                              Remove
                            </Button>
                          </span>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          </section>

          <section className="sadm-section" aria-labelledby="sadm-roles">
            <Heading id="sadm-roles">What each role may do</Heading>
            <div className="sadm-roles">
              {data.roles.map((r) => (
                <div key={r.id}>
                  <Heading level="card">{r.label}</Heading>
                  <ul className="sadm-caps">
                    {r.capabilities.map((c) => (
                      <li key={c}>{data.capabilities[c]}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="sadm-section" aria-labelledby="sadm-history">
            <Heading id="sadm-history">Changes</Heading>
            {data.history.length === 0 && ended.length === 0 ? (
              <p className="sadm-note">
                No role has been changed here yet. The first one was set up in the database.
              </p>
            ) : (
              <ul className="sadm-note">
                {data.history.map((h) => (
                  <li key={h.id}>
                    <span className="sadm-mono">{when(h.at)}</span>{' '}
                    {h.change === 'removed'
                      ? `${h.who || 'An account'} lost their role`
                      : `${h.who || 'An account'} became ${roleOf(h.change)}`}
                    {h.by ? `, by ${h.by}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {dialog && (
        <ChangeDialog
          {...dialog}
          roles={data.roles}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setNotice('Saved. It applies on their next request.');
            load();
          }}
        />
      )}
    </main>
  );
}
