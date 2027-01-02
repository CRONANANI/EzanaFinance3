'use client';

/** A council's public application. The key to follow it is shown once, in the browser of whoever applied. */
import { useEffect, useState } from 'react';
import { ActionButton, Input, Select, Textarea } from '@/components/ds';
import { shareLink } from '@/lib/share';
import p from '@/components/professional/professional.module.css';
import s from './councils.module.css';

const send = async (body) => {
  const res = await fetch('/api/councils/apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) || {};
  if (!res?.ok)
    throw new Error(data.error || 'That did not work. Nothing was sent. Please try again.');
  return data;
};

export function ApplyForm({ slug, form, closed }) {
  const [f, setF] = useState({
    name: '',
    email: '',
    program: '',
    year: '',
    resume: '',
    sample: '',
    company: '',
  });
  const [answers, setAnswers] = useState({});
  const [st, setSt] = useState({});
  const [status, setStatus] = useState(null);

  useEffect(() => {
    const key = new URLSearchParams(window.location.hash.slice(1)).get('k');
    if (!key) return;
    window.history.replaceState(null, '', window.location.pathname);
    send({ key }).then(setStatus, () => setStatus({ missing: true }));
  }, []);

  if (status)
    return (
      <section>
        <h2 className={p.title}>Your application</h2>
        <p className={p.note} role="status">
          {status.missing
            ? 'This link is not one of ours, or the council has removed the application.'
            : status.status}
        </p>
      </section>
    );
  if (st.key) {
    const url = `${window.location.origin}/apply/${slug}#k=${st.key}`;
    return (
      <section>
        <h2 className={p.title}>Your application is in</h2>
        <p className={p.note} role="status">
          {form.council} has it. Keep this link to see how it stands. It is shown only now.
        </p>
        <div className={p.form} style={{ marginTop: 16 }}>
          <Input
            id="ap-link"
            label="Your link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <div>
            <ActionButton
              icon="bi-share"
              onClick={() => shareLink({ title: 'My application', url })}
            >
              Keep the link
            </ActionButton>
          </div>
        </div>
      </section>
    );
  }
  if (closed) return <p className={p.note}>{closed}</p>;
  const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target.value }));
  const field = (x, i) => {
    const props = {
      id: `ap-${i}`,
      label: x.required ? `${x.label} (required)` : x.label,
      value: answers[i] || '',
      onChange: (e) => setAnswers((a) => ({ ...a, [i]: e.target.value })),
    };
    if (x.kind === 'long_text') return <Textarea key={i} {...props} rows={5} maxLength={4000} />;
    if (x.kind === 'dropdown')
      return (
        <Select
          key={i}
          {...props}
          options={[
            { value: '', label: 'Choose' },
            ...x.options.map((o) => ({ value: o, label: o })),
          ]}
        />
      );
    return (
      <Input
        key={i}
        {...props}
        maxLength={400}
        placeholder={
          x.kind === 'file'
            ? 'https:// link to the file'
            : x.kind === 'ticker'
              ? 'For example MSFT'
              : undefined
        }
      />
    );
  };
  return (
    <form
      className={p.form}
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setSt({ busy: true });
        try {
          setSt({ key: (await send({ slug, ...f, answers })).key });
        } catch (err) {
          setSt({ error: err.message });
        }
      }}
    >
      <h2 className={p.title} style={{ margin: 0 }}>
        Your application
      </h2>
      <div className={p.pair}>
        <Input
          id="ap-name"
          label="Full name (required)"
          autoComplete="name"
          maxLength={160}
          value={f.name}
          onChange={set('name')}
        />
        <Input
          id="ap-mail"
          label="Email (required)"
          type="email"
          autoComplete="email"
          value={f.email}
          onChange={set('email')}
        />
        <Input
          id="ap-prog"
          label="Program"
          maxLength={160}
          value={f.program}
          onChange={set('program')}
        />
        <Input id="ap-year" label="Year" maxLength={40} value={f.year} onChange={set('year')} />
        <Input
          id="ap-cv"
          label="Link to your résumé"
          placeholder="https://"
          value={f.resume}
          onChange={set('resume')}
        />
        <Input
          id="ap-sample"
          label="Link to a sample of your work"
          placeholder="https://"
          value={f.sample}
          onChange={set('sample')}
        />
      </div>
      {form.fields.map(field)}
      <label className={s.trap} aria-hidden="true">
        Company
        <input tabIndex={-1} autoComplete="off" value={f.company} onChange={set('company')} />
      </label>
      <p className={p.muted}>
        {form.council} reads this to choose its members. It is not shown to employers or to anyone
        else on Ezana, and it does not make an account.
      </p>
      {st.error ? (
        <p className={p.error} role="alert">
          {st.error}
        </p>
      ) : null}
      <div>
        <ActionButton type="submit" variant="primary" loading={st.busy}>
          Send
        </ActionButton>
      </div>
    </form>
  );
}
