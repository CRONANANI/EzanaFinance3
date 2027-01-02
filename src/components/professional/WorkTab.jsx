'use client';

import { useState } from 'react';
import { ActionButton, Checkbox, Input, Modal, Select, Textarea } from '@/components/ds';
import { EmptyState } from '@/components/dashboard/kit';
import { WORK_KINDS, WORK_ROLES, WORK_STATUS, labelIn } from '@/lib/professional/model';
import s from './professional.module.css';

const NEW = {
  title: '',
  kind: 'research_report',
  summary: '',
  link: '',
  completed_on: '',
  roles: ['lead_author'],
  visibility: 'network',
};
const roleNames = (roles) => roles.map((r) => labelIn(WORK_ROLES, r)).join(', ');

function Roles({ value, onChange, legend }) {
  return (
    <fieldset className={s.group}>
      <legend>{legend}</legend>
      <div className={s.checks}>
        {WORK_ROLES.map((r) => (
          <Checkbox
            key={r.value}
            label={r.label}
            checked={value.includes(r.value)}
            onChange={() =>
              onChange(
                value.includes(r.value) ? value.filter((x) => x !== r.value) : [...value, r.value],
              )
            }
          />
        ))}
      </div>
    </fieldset>
  );
}

function WorkForm({ start, onClose, run, busy }) {
  const [w, setW] = useState({
    ...NEW,
    ...start,
    link: start.link || '',
    completed_on: start.completed_on || '',
  });
  const set = (key) => (e) => setW((x) => ({ ...x, [key]: e.target.value }));
  const council = Boolean(start.source_kind && start.source_kind !== 'own');
  const save = async (e) => {
    e.preventDefault();
    const {
      id,
      title,
      kind,
      summary,
      link,
      completed_on,
      roles,
      visibility,
      source_kind,
      source_id,
    } = w;
    const body = { title, kind, summary, link, completed_on, roles, visibility };
    const out = id
      ? await run(`works/${id}`, 'PUT', body, 'Draft saved.')
      : await run('works', 'POST', { ...body, source_kind, source_id }, 'Draft saved.');
    if (out) onClose();
  };
  return (
    <Modal open onClose={onClose} title={w.id ? 'Edit the draft' : 'Add a work'} size={640}>
      <form className={s.form} onSubmit={save}>
        {council ? (
          <p className={s.note}>
            This becomes public wording, written by you. The council&rsquo;s own record stays
            private and is not linked. Another executive of the council approves it before it is
            published.
          </p>
        ) : null}
        <Input
          id="w-title"
          label="Title"
          maxLength={160}
          required
          value={w.title}
          onChange={set('title')}
        />
        <div className={s.pair}>
          <Select
            id="w-kind"
            label="Kind"
            options={WORK_KINDS}
            value={w.kind}
            onChange={set('kind')}
          />
          <Input
            id="w-date"
            type="date"
            label="Completed (optional)"
            value={w.completed_on}
            onChange={set('completed_on')}
          />
        </div>
        <Textarea
          id="w-summary"
          label="Summary"
          rows={6}
          maxLength={4000}
          value={w.summary}
          onChange={set('summary')}
        />
        <Input
          id="w-link"
          label="Link to the work (optional)"
          hint="Only an address that is already public, starting with https://"
          maxLength={400}
          value={w.link}
          onChange={set('link')}
        />
        <Roles
          legend="What you did on it"
          value={w.roles}
          onChange={(roles) => setW((x) => ({ ...x, roles }))}
        />
        <Select
          id="w-visibility"
          label="Who may see it, once published"
          options={[
            { value: 'network', label: 'People signed in to Ezana' },
            { value: 'public', label: 'Everyone who can open my page' },
          ]}
          value={w.visibility}
          onChange={set('visibility')}
        />
        <div className={s.actions}>
          <ActionButton variant="primary" type="submit" loading={busy}>
            Save the draft
          </ActionButton>
          <ActionButton onClick={onClose}>Cancel</ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function PersonForm({ work, onClose, run, busy }) {
  const [username, setUsername] = useState('');
  const [roles, setRoles] = useState(['analyst']);
  const save = async (e) => {
    e.preventDefault();
    const ok = await run(
      'people',
      'POST',
      { work: work.id, username, roles },
      'Added. They are asked when you request publication.',
    );
    if (ok) onClose();
  };
  return (
    <Modal open onClose={onClose} title="Credit someone" size={560}>
      <form className={s.form} onSubmit={save}>
        <p className={s.note}>
          They are shown only if they agree, and can take their name off later.
        </p>
        <Input
          id="p-user"
          label="Their Ezana username"
          maxLength={60}
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <Roles legend="What they did on it" value={roles} onChange={setRoles} />
        <div className={s.actions}>
          <ActionButton variant="primary" type="submit" loading={busy}>
            Add them
          </ActionButton>
          <ActionButton onClick={onClose}>Cancel</ActionButton>
        </div>
      </form>
    </Modal>
  );
}

function Waiting({ items, run, busy }) {
  const act = (w, step, done) => run(`works/${w.id}`, 'POST', { step }, done);
  return (
    <section>
      <h2 className={s.title}>Waiting for you</h2>
      <ul className={s.list}>
        {items.map((w) => (
          <li key={w.kind + w.id} className={s.row}>
            <div>
              <h3 className={s.itemTitle}>{w.title}</h3>
              <p className={s.muted}>
                {w.kind === 'credit'
                  ? `${w.by} credits you as ${roleNames(w.roles)}`
                  : `${w.by} asks ${w.council} to approve this publication, ${w.visibility === 'public' ? 'for everyone' : 'for signed-in members'}`}
              </p>
              {w.summary ? <p className={s.prose}>{w.summary}</p> : null}
              {w.link ? <p className={s.muted}>Links to {w.link}</p> : null}
            </div>
            <div className={s.actions}>
              {w.kind === 'credit' ? (
                <>
                  <ActionButton
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    onClick={() => act(w, 'accept', 'You are credited on it.')}
                  >
                    Accept
                  </ActionButton>
                  <ActionButton
                    size="sm"
                    disabled={busy}
                    onClick={() => act(w, 'decline', 'Your name is not on it.')}
                  >
                    Decline
                  </ActionButton>
                </>
              ) : (
                <>
                  <ActionButton
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    onClick={() => act(w, 'council_approve', 'Approved for the council.')}
                  >
                    Approve
                  </ActionButton>
                  <ActionButton
                    size="sm"
                    disabled={busy}
                    onClick={() => act(w, 'council_return', 'Sent back to its author.')}
                  >
                    Send back
                  </ActionButton>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function WorkTab({ desk, run, busy, onlyWaiting = false }) {
  const [form, setForm] = useState(null);
  const [credit, setCredit] = useState(null);
  const step = (w, name, done) => run(`works/${w.id}`, 'POST', { step: name }, done);
  const waiting = desk.waiting.length ? (
    <Waiting items={desk.waiting} run={run} busy={busy} />
  ) : null;
  if (onlyWaiting) return <div style={{ marginTop: 32 }}>{waiting}</div>;
  const actions = (w) => {
    const b = (label, onClick, primary) => (
      <ActionButton
        key={label}
        size="sm"
        variant={primary ? 'primary' : 'secondary'}
        disabled={busy}
        onClick={onClick}
      >
        {label}
      </ActionButton>
    );
    if (w.status === 'draft')
      return [
        b(
          'Publish',
          () =>
            step(
              w,
              'request',
              w.org_id || w.asked.length
                ? 'Asked. It is published once everyone agrees.'
                : 'Published.',
            ),
          true,
        ),
        b('Edit', () => setForm(w)),
        b('Credit someone', () => setCredit(w)),
        w.asked.length
          ? b('Clear credits', () => run('people', 'DELETE', { work: w.id }, 'Credits cleared.'))
          : null,
        b(
          'Delete',
          () =>
            window.confirm('Delete this draft?') &&
            run(`works/${w.id}`, 'DELETE', {}, 'Draft deleted.'),
        ),
      ];
    if (w.status === 'requested')
      return [b('Take back to edit', () => step(w, 'recall', 'It is a draft again.'))];
    if (w.status === 'published')
      return [
        b(w.featured ? 'Stop featuring' : 'Feature', () =>
          run(`works/${w.id}`, 'PUT', { featured: !w.featured }),
        ),
        b('Correct', () =>
          step(w, 'correct', 'A new draft was made. The published one stays until it replaces it.'),
        ),
        b(
          'Withdraw',
          () =>
            window.confirm('Withdraw this work from your page?') &&
            step(w, 'withdraw', 'Withdrawn. It is no longer on your page.'),
        ),
      ];
    return [];
  };
  return (
    <div className={s.view}>
      {waiting}
      <section>
        <div className={s.head} style={{ marginBottom: 16 }}>
          <h2 className={s.title} style={{ margin: 0 }}>
            Your work
          </h2>
          <ActionButton variant="primary" icon="bi-plus-lg" onClick={() => setForm({})}>
            Add a work
          </ActionButton>
        </div>
        {desk.works.length ? (
          <ul className={s.list}>
            {desk.works.map((w) => (
              <li key={w.id} className={s.row}>
                <div>
                  <h3 className={s.itemTitle}>{w.title}</h3>
                  <p className={s.muted}>
                    {[
                      WORK_STATUS[w.status],
                      labelIn(WORK_KINDS, w.kind),
                      w.version > 1 && `version ${w.version}`,
                      w.featured && 'featured',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {w.asked.map((p) => (
                    <p key={p.name + p.roles.join()} className={s.muted}>
                      {p.name}: {roleNames(p.roles)} ({p.state})
                    </p>
                  ))}
                </div>
                <div className={s.actions}>{actions(w)}</div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="bi-journal-text"
            message="No work yet. Add a report, a model or a pitch you want to be known for."
          />
        )}
      </section>
      {desk.suggestions.length ? (
        <section>
          <h2 className={s.title}>Finished work you could add</h2>
          <p className={s.muted}>
            From your own council work. Only you see this list, and nothing is copied from it.
          </p>
          <ul className={s.list}>
            {desk.suggestions.slice(0, 8).map((x) => (
              <li key={x.source_id} className={s.row}>
                <div>
                  <h3 className={s.itemTitle}>{x.title}</h3>
                  <p className={s.muted}>{x.council}</p>
                </div>
                <ActionButton
                  size="sm"
                  onClick={() =>
                    setForm({
                      source_kind: x.source_kind,
                      source_id: x.source_id,
                      kind: x.kind,
                      title: x.title,
                    })
                  }
                >
                  Write a public version
                </ActionButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {form ? <WorkForm start={form} onClose={() => setForm(null)} run={run} busy={busy} /> : null}
      {credit ? (
        <PersonForm work={credit} onClose={() => setCredit(null)} run={run} busy={busy} />
      ) : null}
    </div>
  );
}
