'use client';

/**
 * The employer workspace (/employer). For people Ezana has verified at an approved employer. Every
 * list here is people who said yes, read again from the database each time: someone who takes it
 * back is gone at the next look. Nobody is scored or ranked.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Input, Select, Textarea, VisuallyHidden } from '@/components/ds';
import { EmptyState, ErrorState, Segmented, Skeleton, k } from '@/components/dashboard/kit';
import { AVAILABILITY, SPECIALIZATIONS } from '@/lib/professional/model';
import { ProfessionalView } from '@/components/professional/ProfessionalView';
import { ConnectForm } from '@/components/professional/ConnectForm';
import { ConnectionsTab } from '@/components/professional/ConnectionsTab';
import s from '@/components/professional/professional.module.css';
import '@/styles/home-canvas.css';

async function call(path, method = 'GET', body) {
  const res = await fetch(`/api/employer${path}`, {
    method,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) || {};
  if (!res?.ok) throw new Error(data.error || 'That did not work. Please try again.');
  return data;
}
const Problem = ({ text }) =>
  text ? (
    <p className={s.error} role="alert">
      {text}
    </p>
  ) : null;

const TABS = [
  { value: 'talent', label: 'Talent' },
  { value: 'saved', label: 'Saved' },
  { value: 'events', label: 'Events' },
  { value: 'connections', label: 'Connections' },
  { value: 'company', label: 'Company' },
];

/** One line for one person. Opening it is counted and shown to nobody else. */
function People({ list, onOpen, empty }) {
  if (!list.length) return <EmptyState icon="bi-people" message={empty} />;
  return (
    <ul className={s.list}>
      {list.map((p) => (
        <li key={p.ref} className={s.row}>
          <div>
            <h3 className={s.itemTitle}>{p.name}</h3>
            {p.headline ? <p className={s.prose}>{p.headline}</p> : null}
            <p className={s.muted}>
              {[
                ...p.schools,
                p.graduation && `Graduates in ${p.graduation}`,
                p.availability,
                p.work && `${p.work} published ${p.work === 1 ? 'work' : 'works'}`,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            {p.label || p.note ? (
              <p className={s.muted}>{[p.label, p.note].filter(Boolean).join(': ')}</p>
            ) : null}
          </div>
          <div className={s.actions}>
            <ActionButton size="sm" onClick={() => onOpen(p.ref)}>
              Open
            </ActionButton>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Person({ seat, person, onBack }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({ label: '', note: '' });
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () =>
      call(`/${seat.id}/people`, 'POST', { ref: person }).then(
        (x) => {
          setD(x);
          setForm({ label: x.saved?.label || '', note: x.saved?.note || '' });
        },
        (e) => setError(e.message),
      ),
    [seat.id, person],
  );
  useEffect(() => {
    load();
  }, [load]);
  const run = async (method, body) => {
    setBusy(true);
    setError(null);
    try {
      await call(`/${seat.id}/saved`, method, { ref: person, ...body });
      setD((x) => ({ ...x, saved: method === 'DELETE' ? null : body }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.view}>
      <div>
        <ActionButton size="sm" icon="bi-arrow-left" onClick={onBack}>
          Back
        </ActionButton>
      </div>
      <Problem text={error} />
      {!d && !error ? <Skeleton rows={5} height={32} /> : null}
      {d ? (
        <>
          <p className={s.muted}>
            {d.why === 'event'
              ? 'You see this page because they said yes to employers at an event you were let into.'
              : 'You see this page because they said yes to employers approved by Ezana.'}{' '}
            Use it for recruiting only.
          </p>
          <ProfessionalView page={d.page} as="h2" />
          <div className={s.cols}>
            <section>
              <h2 className={s.title}>Your employer’s note</h2>
              <form
                className={s.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  run('POST', form);
                }}
              >
                <Input
                  id="c-label"
                  label="List"
                  maxLength={40}
                  value={form.label}
                  onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                />
                <Textarea
                  id="c-note"
                  label="Note, read only by your colleagues here"
                  rows={4}
                  maxLength={2000}
                  value={form.note}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                />
                <div className={s.actions}>
                  <ActionButton type="submit" variant="primary" loading={busy}>
                    {d.saved ? 'Save the note' : 'Save this person'}
                  </ActionButton>
                  {d.saved ? (
                    <ActionButton disabled={busy} onClick={() => run('DELETE')}>
                      Remove from saved
                    </ActionButton>
                  ) : null}
                </div>
              </form>
            </section>
            <section>
              <h2 className={s.title}>Connect</h2>
              {d.connection ? (
                <p className={s.note}>
                  {d.connection.state === 'accepted'
                    ? 'You are connected.'
                    : 'A request is waiting for an answer.'}
                </p>
              ) : (
                <ConnectForm target={{ page: person }} employer={seat.id} />
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

const EMPTY = {
  text: '',
  university: '',
  interest: '',
  availability: '',
  graduation: '',
  with: '',
};

function Talent({ seat, event = null, onOpen }) {
  const [q, setQ] = useState(EMPTY);
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (key) => (e) => setQ((x) => ({ ...x, [key]: e.target.value }));
  const search = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setFound(await call(`/${seat.id}/people`, 'POST', { search: { ...q, event } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const any = (label) => ({ value: '', label });
  return (
    <div className={s.view}>
      <form className={s.form} style={{ maxWidth: 'none' }} onSubmit={search}>
        <div className={s.pair}>
          <Input
            id="t-text"
            label="Words"
            placeholder="Name, topic or title"
            value={q.text}
            onChange={set('text')}
          />
          <Input id="t-uni" label="University" value={q.university} onChange={set('university')} />
          <Select
            id="t-interest"
            label="Specialization"
            value={q.interest}
            options={[any('Any'), ...SPECIALIZATIONS.map((x) => ({ value: x, label: x }))]}
            onChange={set('interest')}
          />
          <Select
            id="t-av"
            label="Looking for"
            value={q.availability}
            options={[any('Anything'), ...AVAILABILITY.filter((a) => a.value !== 'none')]}
            onChange={set('availability')}
          />
          <Input
            id="t-grad"
            label="Graduates in"
            inputMode="numeric"
            maxLength={4}
            value={q.graduation}
            onChange={set('graduation')}
          />
          <Select
            id="t-with"
            label="With"
            value={q.with}
            options={[
              any('Anything'),
              { value: 'work', label: 'Published work' },
              { value: 'council', label: 'A council role' },
              { value: 'competition', label: 'A competition result' },
            ]}
            onChange={set('with')}
          />
        </div>
        <div>
          <ActionButton type="submit" variant="primary" icon="bi-search" loading={busy}>
            Search
          </ActionButton>
        </div>
      </form>
      <Problem text={error} />
      {found ? (
        <section>
          <h2 className={s.title}>
            {found.people.length} {found.people.length === 1 ? 'person' : 'people'}
          </h2>
          <People
            list={found.people}
            onOpen={onOpen}
            empty="Nobody who said yes to employers fits this. Try fewer words."
          />
          {found.more ? (
            <p className={s.muted}>There may be more. Narrow the search to see them.</p>
          ) : null}
        </section>
      ) : (
        <p className={s.muted}>
          Only people who said yes to employers are found here. Results are alphabetical.
        </p>
      )}
    </div>
  );
}

function Loaded({ load, children }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const again = useCallback(() => load().then(setD, (e) => setError(e.message)), [load]);
  useEffect(() => {
    again();
  }, [again]);
  if (error) return <ErrorState message={error} onRetry={() => (setError(null), again())} />;
  return d ? children(d, again) : <Skeleton rows={4} height={36} />;
}

function Company({ seat, d, again }) {
  const [form, setForm] = useState({ website: d.website || '', about: d.about || '' });
  const [invite, setInvite] = useState({ username: '', role: 'recruiter' });
  const [state, setState] = useState({});
  const admin = d.role === 'admin';
  const run = async (method, body, done) => {
    setState({ busy: true });
    try {
      await call(`/${seat.id}/company`, method, body);
      await again();
      setState({ done });
    } catch (e) {
      setState({ error: e.message });
    }
  };
  return (
    <div className={s.view}>
      <Problem text={state.error} />
      {state.done ? (
        <p className={s.note} role="status">
          {state.done}
        </p>
      ) : null}
      <section>
        <h2 className={s.title}>{d.name}</h2>
        {admin ? (
          <form
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault();
              run('PUT', form, 'Saved.');
            }}
          >
            <Input
              id="co-web"
              label="Website"
              value={form.website}
              onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
            />
            <Textarea
              id="co-about"
              label="About"
              rows={4}
              maxLength={1000}
              value={form.about}
              onChange={(e) => setForm((f) => ({ ...f, about: e.target.value }))}
            />
            <div>
              <ActionButton type="submit" loading={state.busy}>
                Save
              </ActionButton>
            </div>
          </form>
        ) : (
          <p className={s.prose}>{d.about || d.website}</p>
        )}
      </section>
      <section>
        <h2 className={s.title}>People here</h2>
        <ul className={s.list}>
          {d.members.map((m) => (
            <li key={m.username || m.name} className={s.row}>
              <div>
                <h3 className={s.itemTitle}>{m.name}</h3>
                <p className={s.muted}>
                  {m.role === 'admin' ? 'Administrator' : 'Recruiter'}
                  {m.state === 'invited' ? ', has not answered yet' : ''}
                </p>
              </div>
              {(admin || m.me) && m.username ? (
                <div className={s.actions}>
                  <ActionButton
                    size="sm"
                    disabled={state.busy}
                    onClick={() =>
                      run('POST', { step: 'remove', username: m.username }, 'Removed.')
                    }
                  >
                    {m.me ? 'Leave' : 'Remove'}
                  </ActionButton>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        {admin ? (
          <form
            className={s.form}
            style={{ marginTop: 20 }}
            onSubmit={(e) => {
              e.preventDefault();
              run('POST', { step: 'invite', ...invite }, 'Invited. They have to accept.');
            }}
          >
            <div className={s.pair}>
              <Input
                id="co-user"
                label="Colleague’s Ezana username"
                value={invite.username}
                onChange={(e) => setInvite((f) => ({ ...f, username: e.target.value }))}
              />
              <Select
                id="co-role"
                label="As"
                value={invite.role}
                options={[
                  { value: 'recruiter', label: 'Recruiter' },
                  { value: 'admin', label: 'Administrator' },
                ]}
                onChange={(e) => setInvite((f) => ({ ...f, role: e.target.value }))}
              />
            </div>
            <div>
              <ActionButton type="submit" loading={state.busy}>
                Invite
              </ActionButton>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}

function Events({ seat, onOpen }) {
  const [at, setAt] = useState(null);
  const load = useCallback(() => call(`/${seat.id}/company`), [seat.id]);
  return (
    <Loaded load={load}>
      {(d) =>
        d.events.length ? (
          <div className={s.view}>
            <Segmented
              words
              label="Event"
              options={d.events.map((e) => ({ value: e.id, label: e.name }))}
              value={at || d.events[0].id}
              onChange={setAt}
            />
            <Talent
              key={at || d.events[0].id}
              seat={seat}
              event={at || d.events[0].id}
              onOpen={onOpen}
            />
          </div>
        ) : (
          <EmptyState
            icon="bi-calendar-event"
            message="No event yet. Ezana lets an employer into each competition, and its players choose whether to be seen."
          />
        )
      }
    </Loaded>
  );
}

function Ask({ desk, again }) {
  const [f, setF] = useState({ name: '', website: '', role: '', about: '' });
  const [state, setState] = useState({});
  const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target.value }));
  const waiting = desk.requests.find((r) => r.state === 'pending');
  return (
    <div className={s.view}>
      {desk.requests.length ? (
        <section>
          <h2 className={s.title}>Your requests</h2>
          <ul className={s.list}>
            {desk.requests.map((r) => (
              <li key={r.created_at}>
                <h3 className={s.itemTitle}>{r.name}</h3>
                <p className={s.muted}>
                  {
                    {
                      pending: 'Waiting for Ezana to check it',
                      rejected: 'Not approved',
                      suspended: 'Suspended',
                      revoked: 'Ended',
                    }[r.state]
                  }
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {waiting ? null : (
        <section>
          <h2 className={s.title}>Ask for an employer account</h2>
          <p className={s.note}>
            Ezana checks each employer and who speaks for it before anything opens. Hosting, judging
            or sponsoring a competition is a separate thing and does not include this.
          </p>
          <form
            className={s.form}
            style={{ marginTop: 16 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setState({ busy: true });
              try {
                await call('', 'POST', f);
                await again();
                setState({});
              } catch (err) {
                setState({ error: err.message });
              }
            }}
          >
            <div className={s.pair}>
              <Input
                id="a-name"
                label="Employer"
                maxLength={120}
                value={f.name}
                onChange={set('name')}
              />
              <Input
                id="a-web"
                label="Its website"
                placeholder="https://"
                value={f.website}
                onChange={set('website')}
              />
              <Input
                id="a-role"
                label="What you do there"
                maxLength={120}
                value={f.role}
                onChange={set('role')}
              />
            </div>
            <Textarea
              id="a-about"
              label="What you would use it for"
              rows={3}
              maxLength={1000}
              value={f.about}
              onChange={set('about')}
            />
            <Problem text={state.error} />
            <div>
              <ActionButton type="submit" variant="primary" loading={state.busy}>
                Send the request
              </ActionButton>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function Workspace({ desk }) {
  const [seat, setSeat] = useState(desk.seats[0]);
  const [tab, setTab] = useState('talent');
  const [person, setPerson] = useState(null);
  const saved = useCallback(() => call(`/${seat.id}/saved`), [seat.id]);
  const company = useCallback(() => call(`/${seat.id}/company`), [seat.id]);
  const open = (ref) => setPerson(ref);
  return (
    <>
      <div className={s.head}>
        <Segmented
          tabs="emp"
          words
          large
          label="Employer workspace"
          options={TABS}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setPerson(null);
          }}
        />
        {desk.seats.length > 1 ? (
          <Select
            id="seat"
            label="Employer"
            value={seat.id}
            options={desk.seats.map((x) => ({ value: x.id, label: x.name }))}
            onChange={(e) => {
              setSeat(desk.seats.find((x) => x.id === e.target.value));
              setPerson(null);
            }}
          />
        ) : (
          <p className={s.muted}>{seat.name}, approved by Ezana</p>
        )}
      </div>
      <div id={`emp-panel-${tab}`} role="tabpanel" aria-labelledby={`emp-tab-${tab}`} key={seat.id}>
        {person ? <Person seat={seat} person={person} onBack={() => setPerson(null)} /> : null}
        {/* Kept while a person is open, so a search is still there on the way back. */}
        <div hidden={Boolean(person)}>
          {tab === 'talent' ? <Talent seat={seat} onOpen={open} /> : null}
          {tab === 'events' ? <Events seat={seat} onOpen={open} /> : null}
          {tab === 'connections' ? <ConnectionsTab recruiting /> : null}
        </div>
        {tab === 'saved' && !person ? (
          <Loaded load={saved}>
            {(d) => (
              <People
                list={d.people}
                onOpen={open}
                empty="Nobody saved. Someone who takes back their yes to employers leaves this list at once."
              />
            )}
          </Loaded>
        ) : null}
        {tab === 'company' ? (
          <Loaded load={company}>
            {(d, again) => <Company seat={seat} d={d} again={again} />}
          </Loaded>
        ) : null}
      </div>
    </>
  );
}

export function EmployerDesk() {
  const load = useCallback(() => call(''), []);
  return (
    <div className="ez-canvas">
      <div className={k.page}>
        <VisuallyHidden>
          <h1>Employer workspace</h1>
        </VisuallyHidden>
        <Loaded load={load}>
          {(desk, again) => (
            <>
              {desk.invites.map((i) => (
                <div key={i.id} className={s.row}>
                  <p className={s.note}>{i.name} invited you to its employer account.</p>
                  <div className={s.actions}>
                    {['accept', 'decline'].map((step) => (
                      <ActionButton
                        key={step}
                        size="sm"
                        variant={step === 'accept' ? 'primary' : 'secondary'}
                        onClick={() =>
                          call(`/${i.id}/company`, 'POST', { step }).then(again, again)
                        }
                      >
                        {step === 'accept' ? 'Accept' : 'Decline'}
                      </ActionButton>
                    ))}
                  </div>
                </div>
              ))}
              {desk.seats.length ? <Workspace desk={desk} /> : <Ask desk={desk} again={again} />}
            </>
          )}
        </Loaded>
      </div>
    </div>
  );
}
