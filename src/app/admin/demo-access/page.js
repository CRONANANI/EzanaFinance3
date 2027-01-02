'use client';

/**
 * /admin/demo-access: private demo links for prospects. Shown to whoever /api/admin/demo-access
 * answers; that route is the real gate (withAdmin). A link is shown once, when it is made.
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

const API = '/api/admin/demo-access';
const DAYS = ['7', '14', '30'].map((value) => ({ value, label: `${value} days` }));
const NEW = { name: '', company: '', note: '', days: '14' };
const call = (method, body) => adminFetch(API, { method, body: JSON.stringify(body) });

const status = (d) => {
  if (d.revoked_at) return ['Switched off', 'neutral'];
  if (Date.parse(d.expires_at) <= Date.now()) return ['Ended', 'neutral'];
  return d.opens ? ['In use', 'brand'] : ['Not opened yet', 'info'];
};

function NewDemo({ onClose, onMade }) {
  const [form, setForm] = useState(NEW);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState({});
  const [step, setStep] = useState(null);
  const [link, setLink] = useState(null);
  const [copied, setCopied] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const make = async () => {
    setBusy(true);
    setError({});
    const r = await call('POST', { ...form, days: Number(form.days) });
    setBusy(false);
    if (r.ok) {
      setLink(r.json.url);
      return onMade();
    }
    if (/^mfa_/.test(r.code || '')) return setStep(r.code);
    return setError({ text: r.json.error || 'Nothing was made. Try again.', ...r.json.fields });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  let body = (
    <>
      <Input
        id="demo-name"
        label="Who it is for"
        value={form.name}
        maxLength={120}
        error={error.name}
        onChange={set('name')}
      />
      <Input
        id="demo-company"
        label="Company or university (optional)"
        value={form.company}
        maxLength={120}
        onChange={set('company')}
      />
      <Input
        id="demo-note"
        label="Note to yourself (optional)"
        value={form.note}
        maxLength={500}
        onChange={set('note')}
      />
      <Select
        id="demo-days"
        label="Open for"
        value={form.days}
        options={DAYS}
        error={error.days}
        onChange={set('days')}
      />
      {error.text && <Alert tone="error">{error.text}</Alert>}
    </>
  );
  if (step) body = <SecondStep code={step} onPassed={() => setStep(null)} />;
  if (link)
    body = (
      <>
        <Alert tone="success">
          Copy the link now. It is not shown again. Whoever has it can open the demo, so send it to
          one person.
        </Alert>
        <Input
          id="demo-link"
          label="Private demo link"
          value={link}
          readOnly
          onFocus={(e) => e.target.select()}
        />
      </>
    );
  const footer = link ? (
    <>
      <Button variant="ghost" onClick={onClose}>
        Done
      </Button>
      <Button onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Button>
    </>
  ) : (
    <>
      <Button variant="ghost" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button onClick={make} loading={busy} disabled={form.name.trim().length < 2}>
        Make the link
      </Button>
    </>
  );
  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title="New demo link"
      footer={step ? null : footer}
    >
      <div className="sadm-form">{body}</div>
    </Modal>
  );
}

const CHANGES = {
  off: {
    title: (d) => `Switch off the demo for ${d.name}`,
    text: 'The link stops working and whoever is using the demo is signed out. This cannot be undone. You can make a new link.',
    button: 'Switch off',
    done: (d) => `The demo for ${d.name} is switched off.`,
  },
  reset: {
    title: (d) => `Start the demo for ${d.name} again`,
    text: 'Everything done in this demo is deleted. The same link then opens a fresh account, until the same day.',
    button: 'Start again',
    done: (d) => `The demo for ${d.name} starts fresh the next time it is opened.`,
  },
};

function ChangeDemo({ demo, action, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(null);
  const c = CHANGES[action];
  const send = async () => {
    setBusy(true);
    setError('');
    const r = await call('PATCH', { id: demo.id, action });
    setBusy(false);
    if (r.ok) return onDone(c.done(demo));
    if (/^mfa_/.test(r.code || '')) return setStep(r.code);
    return setError(r.json.error || 'Nothing was changed. Try again.');
  };
  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      title={c.title(demo)}
      footer={
        step ? null : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={send} loading={busy}>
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
          <p className="sadm-note">{c.text}</p>
          {error && <Alert tone="error">{error}</Alert>}
        </>
      )}
    </Modal>
  );
}

export default function DemoAccessPage() {
  const [state, setState] = useState({ status: 'loading' });
  const [making, setMaking] = useState(false);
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
  const opened = data?.demos.filter((d) => d.opens > 0).length || 0;

  return (
    <main id="main-content" className="sadm">
      <SecurityNav />
      <PageHeader
        title="Demo access"
        lead="Private links that open a demo account for one person. Demo accounts are never counted as members."
        actions={
          data?.ready ? <Button onClick={() => setMaking(true)}>New demo link</Button> : null
        }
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
          title="Could not load demo links"
          description={state.error || 'Nothing was changed.'}
          action={<Button onClick={load}>Try again</Button>}
        />
      )}
      {data && (
        <section className="sadm-section" aria-labelledby="sadm-demos">
          {notice && (
            <div role="status">
              <Alert tone="success">{notice}</Alert>
            </div>
          )}
          {!data.ready && (
            <Alert tone="warning">
              Demo links are not available until the database change for them has run.
            </Alert>
          )}
          {data.ready && !data.on && (
            <Alert tone="warning">Demo access is switched off for everyone on the server.</Alert>
          )}
          <Heading id="sadm-demos">Links</Heading>
          {data.ready && (
            <p className="sadm-note">
              {data.demos.length} made, {opened} opened.
            </p>
          )}
          {data.demos.length > 0 && (
            <div className="sadm-scroll" role="region" aria-labelledby="sadm-demos" tabIndex={0}>
              <Table>
                <THead>
                  <TR>
                    <TH>For</TH>
                    <TH>State</TH>
                    <TH>Visits</TH>
                    <TH>Last opened</TH>
                    <TH>Ends</TH>
                    <TH>Change</TH>
                  </TR>
                </THead>
                <TBody>
                  {data.demos.map((d) => {
                    const [label, tone] = status(d);
                    const open = label === 'In use' || label === 'Not opened yet';
                    return (
                      <TR key={d.id}>
                        <TD>
                          {d.name}
                          {d.company && <span className="sadm-sub">{d.company}</span>}
                          {d.note && <span className="sadm-sub">{d.note}</span>}
                        </TD>
                        <TD>
                          <Badge tone={tone}>{label}</Badge>
                        </TD>
                        <TD className="sadm-mono">{d.opens}</TD>
                        <TD className="sadm-mono">{when(d.last_opened_at)}</TD>
                        <TD className="sadm-mono">{when(d.expires_at)}</TD>
                        <TD>
                          {open && (
                            <span className="sadm-actions">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setChosen({ demo: d, action: 'off' })}
                              >
                                Switch off
                              </Button>
                              {d.user_id && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setChosen({ demo: d, action: 'reset' })}
                                >
                                  Start again
                                </Button>
                              )}
                            </span>
                          )}
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </div>
          )}
        </section>
      )}
      {making && <NewDemo onClose={() => setMaking(false)} onMade={load} />}
      {chosen && (
        <ChangeDemo
          demo={chosen.demo}
          action={chosen.action}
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
