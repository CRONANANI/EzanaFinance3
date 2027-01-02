'use client';

/**
 * /admin/councils: what is in the Council Directory, who asked to speak for a council, the founding
 * pilots, and demonstration passes. /api/admin/councils is the real gate. Nothing inside a council
 * is shown here, and a prospect is never shown to anyone as a customer.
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
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  Textarea,
} from '@/components/ds';
import { SecondStep, SecurityNav, adminFetch, when } from '@/components/admin/shared';

const API = '/api/admin/councils';
const STAGES = ['invited', 'agreed', 'onboarding', 'active', 'ended', 'declined'].map((v) => ({
  value: v,
  label: v[0].toUpperCase() + v.slice(1),
}));
const SCENES = [
  ['council', 'Council operations'],
  ['host', 'Hosting a competition'],
  ['player', 'Playing in a competition'],
  ['card', 'Professional profile and card'],
  ['employer', 'Employer workspace'],
];

function Listing({ l, councils, send, busy }) {
  const p = l.pilot || {};
  const [pilot, setPilot] = useState({
    username: '',
    starts_on: p.starts_on || '',
    ends_on: p.ends_on || '',
    stage: p.stage || 'invited',
    entitlement: p.entitlement || '',
    notes: p.notes || '',
  });
  const [org, setOrg] = useState(l.org || '');
  const [reason, setReason] = useState('');
  const set = (k) => (e) => setPilot((x) => ({ ...x, [k]: e.target.value }));
  const step = (name, extra = {}) =>
    send({ kind: 'listing', id: l.id, step: name, reason, ...extra }, `${l.name}: saved.`);
  return (
    <div className="sadm-form">
      <div className="sadm-actions">
        {l.suspended ? (
          <Button size="sm" disabled={busy} onClick={() => step('restore')}>
            End the suspension
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => step(l.listed ? 'hide' : 'list')}
            >
              {l.listed ? 'Take out of the directory' : 'Put in the directory'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => step(l.state === 'verified' ? 'unverify' : 'verify')}
            >
              {l.state === 'verified' ? 'Take back verified' : 'Mark as verified'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || reason.trim().length < 3}
              onClick={() => step('suspend')}
            >
              Suspend
            </Button>
          </>
        )}
      </div>
      <Input
        id={`rs-${l.id}`}
        label="Reason, needed to suspend"
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      {l.managers.map((m) => (
        <p key={m.id} className="sadm-note">
          Kept by {m.name}.{' '}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => step('remove_manager', { user: m.id })}
          >
            Remove
          </Button>
        </p>
      ))}
      <Select
        id={`org-${l.id}`}
        label="Council workspace on Ezana"
        value={org}
        options={[
          { value: '', label: 'Not linked' },
          ...councils.map((c) => ({ value: c.id, label: c.name })),
        ]}
        onChange={(e) => setOrg(e.target.value)}
      />
      <div>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy || org === (l.org || '')}
          onClick={() => step('link', { org })}
        >
          Save the link
        </Button>
      </div>
      <Heading as="h3">Founding pilot</Heading>
      <p className="sadm-note">
        Dates and notes only, 90 days unless you say otherwise. It gives no licence and no plan, and
        it ends by itself. {p.by ? `Representative: ${p.by}.` : ''}
      </p>
      <div className="sadm-filters">
        <Input
          id={`ps-${l.id}`}
          label="Starts"
          type="date"
          value={pilot.starts_on}
          onChange={set('starts_on')}
        />
        <Input
          id={`pe-${l.id}`}
          label="Ends"
          type="date"
          value={pilot.ends_on}
          onChange={set('ends_on')}
        />
        <Select
          id={`pt-${l.id}`}
          label="Where it stands"
          value={pilot.stage}
          options={STAGES}
          onChange={set('stage')}
        />
        <Input
          id={`pu-${l.id}`}
          label="Representative’s username"
          value={pilot.username}
          onChange={set('username')}
        />
      </div>
      <Input
        id={`pl-${l.id}`}
        label="What was agreed"
        maxLength={300}
        value={pilot.entitlement}
        onChange={set('entitlement')}
      />
      <Textarea
        id={`pn-${l.id}`}
        label="Notes, for administrators"
        rows={3}
        value={pilot.notes}
        onChange={set('notes')}
      />
      <div>
        <Button
          size="sm"
          disabled={busy}
          onClick={() => send({ kind: 'pilot', id: l.id, ...pilot }, `${l.name}: pilot saved.`)}
        >
          Save the pilot
        </Button>
      </div>
    </div>
  );
}

function Claim({ c, listing, send, busy }) {
  const [reason, setReason] = useState('');
  const act = (step, done) => send({ kind: 'claim', id: c.id, step, reason }, done);
  return (
    <div className="sadm-form">
      <p className="sadm-note">
        {c.by}, {c.role}, asks to speak for {listing?.name || 'a council'}. {when(c.created_at)}.{' '}
        {c.state === 'review' ? 'Under review.' : ''}
      </p>
      <p>{c.evidence}</p>
      <Input
        id={`cr-${c.id}`}
        label="What you checked, kept on record"
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="sadm-actions">
        <Button
          disabled={busy || reason.trim().length < 3}
          onClick={() => act('approve', 'The claim is accepted.')}
        >
          Accept
        </Button>
        {c.state === 'requested' ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => act('review', 'Marked as under review.')}
          >
            Under review
          </Button>
        ) : null}
        <Button
          variant="secondary"
          disabled={busy || reason.trim().length < 3}
          onClick={() => act('reject', 'The claim is not accepted.')}
        >
          Do not accept
        </Button>
      </div>
    </div>
  );
}

const NEW = { name: '', university: '', country: 'Canada', region: '', website: '' };

export default function CouncilsAdminPage() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [step, setStep] = useState(null);
  const [open, setOpen] = useState(null);
  const [fresh, setFresh] = useState(NEW);
  const [pass, setPass] = useState({ label: '', scenes: ['card', 'employer'], days: '7' });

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
  const send = async (body, done) => {
    setBusy(true);
    setNote(null);
    const r = await adminFetch(API, { method: 'POST', body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) {
      setNote({
        tone: 'success',
        text: r.json.path
          ? `Copy the link now, it is not shown again: ${window.location.origin}${r.json.path}`
          : done,
      });
      await load();
      return true;
    }
    if (/^mfa_/.test(r.code || '')) setStep({ code: r.code, again: () => send(body, done) });
    else setNote({ tone: 'error', text: r.json.error || 'That did not work. Try again.' });
    return false;
  };
  const set = (k) => (e) => setFresh((x) => ({ ...x, [k]: e.target.value }));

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
            description={failed.json?.error || 'Nothing was changed.'}
            action={<Button onClick={load}>Try again</Button>}
          />
        )}
      </main>
    );
  return (
    <main id="main-content" className="sadm">
      <SecurityNav />
      <PageHeader
        title="Council directory"
        lead="Listings, claims, founding pilots and demonstration passes. A listing is not a customer until someone has joined."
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
      {note ? (
        <div role="status">
          <Alert tone={note.tone}>{note.text}</Alert>
        </div>
      ) : null}
      {!data ? <SkeletonTable rows={5} /> : null}
      {data?.claims.length ? (
        <section className="sadm-section">
          <Heading>Claims waiting</Heading>
          {data.claims.map((c) => (
            <Claim
              key={c.id + c.state}
              c={c}
              listing={data.listings.find((l) => l.id === c.listing_id)}
              send={send}
              busy={busy}
            />
          ))}
        </section>
      ) : null}
      {data ? (
        <>
          <section className="sadm-section">
            <Heading id="dir-list">Listings</Heading>
            {data.listings.length ? (
              <div className="sadm-scroll" role="region" aria-labelledby="dir-list" tabIndex={0}>
                <Table>
                  <THead>
                    <TR>
                      <TH>Council</TH>
                      <TH>State</TH>
                      <TH>In the directory</TH>
                      <TH>Pilot</TH>
                      <TH>Change</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {data.listings.map((l) => (
                      <TR key={l.id}>
                        <TD>
                          {l.name}
                          <span className="sadm-sub">{l.university}</span>
                        </TD>
                        <TD>
                          {l.suspended
                            ? 'Suspended'
                            : {
                                verified: 'Verified',
                                claimed: 'Claimed',
                                unclaimed: 'Not claimed',
                              }[l.state]}
                        </TD>
                        <TD>{l.listed ? 'Yes' : 'No'}</TD>
                        <TD>{l.pilot ? `${l.pilot.stage}, until ${l.pilot.ends_on}` : 'None'}</TD>
                        <TD>
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-expanded={open === l.id}
                            onClick={() => setOpen(open === l.id ? null : l.id)}
                          >
                            {open === l.id ? 'Close' : 'Open'}
                          </Button>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
            ) : (
              <p className="sadm-note">None yet. A new listing starts outside the directory.</p>
            )}
            {data.listings
              .filter((l) => l.id === open)
              .map((l) => (
                <div key={l.id + l.state + l.listed + l.org}>
                  <Heading as="h3">{l.name}</Heading>
                  <Listing l={l} councils={data.councils} send={send} busy={busy} />
                </div>
              ))}
          </section>
          <section className="sadm-section">
            <Heading>Add a listing</Heading>
            <div className="sadm-filters">
              <Input id="n-name" label="Council" value={fresh.name} onChange={set('name')} />
              <Input
                id="n-uni"
                label="University"
                value={fresh.university}
                onChange={set('university')}
              />
              <Input
                id="n-reg"
                label="Province or state"
                value={fresh.region}
                onChange={set('region')}
              />
              <Input id="n-cty" label="Country" value={fresh.country} onChange={set('country')} />
              <Input
                id="n-web"
                label="Website"
                placeholder="https://"
                value={fresh.website}
                onChange={set('website')}
              />
            </div>
            <Button
              disabled={busy || !fresh.name.trim() || !fresh.university.trim()}
              onClick={async () => {
                if (
                  await send(
                    { kind: 'create', ...fresh },
                    `${fresh.name} is added, outside the directory.`,
                  )
                )
                  setFresh(NEW);
              }}
            >
              Add
            </Button>
          </section>
          <section className="sadm-section">
            <Heading>Demonstration passes</Heading>
            <p className="sadm-note">
              A link for one prospect that ends by itself. It shows invented data only. It signs
              nobody in and can change, send or open nothing.
            </p>
            <div className="sadm-form">
              <Input
                id="dp-l"
                label="Who it is for (only administrators see this)"
                maxLength={80}
                value={pass.label}
                onChange={(e) => setPass((x) => ({ ...x, label: e.target.value }))}
              />
              {SCENES.map(([v, label]) => (
                <Checkbox
                  key={v}
                  label={label}
                  checked={pass.scenes.includes(v)}
                  onChange={() =>
                    setPass((x) => ({
                      ...x,
                      scenes: x.scenes.includes(v)
                        ? x.scenes.filter((y) => y !== v)
                        : [...x.scenes, v],
                    }))
                  }
                />
              ))}
              <Select
                id="dp-d"
                label="Works for"
                value={pass.days}
                options={['3', '7', '14', '30'].map((v) => ({ value: v, label: `${v} days` }))}
                onChange={(e) => setPass((x) => ({ ...x, days: e.target.value }))}
              />
              <div>
                <Button
                  disabled={busy || !pass.label.trim() || !pass.scenes.length}
                  onClick={() => send({ kind: 'pass', ...pass, days: Number(pass.days) }, '')}
                >
                  Make a link
                </Button>
              </div>
            </div>
            {data.passes.map((x) => {
              const over = x.revoked_at || Date.parse(x.expires_at) < Date.now();
              return (
                <p key={x.id} className="sadm-note">
                  {x.label}: {over ? 'ended' : `works until ${when(x.expires_at)}`}, opened{' '}
                  {x.opens} {x.opens === 1 ? 'time' : 'times'}.{' '}
                  {over ? null : (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => send({ kind: 'pass', end: x.id }, 'The link no longer works.')}
                    >
                      End it
                    </Button>
                  )}
                </p>
              );
            })}
          </section>
        </>
      ) : null}
    </main>
  );
}
