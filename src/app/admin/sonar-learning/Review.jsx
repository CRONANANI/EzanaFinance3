'use client';

/**
 * Sorting feedback, proposing a weakness a person found, and what was measured (Phase VIII-B, Dec 29 2026). Used by
 * Governance.jsx. A reviewer sees no question, no reader and no note here. Sorting changes no lesson.
 */
import { useState } from 'react';
import { Badge, Button, Input, TR, TD } from '@/components/ds';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { NOT, Rows, pct, words } from './parts';

const of = (x) => (x ? `${x[0]} of ${x[1]}` : NOT);

function Sort({ f, classes, move }) {
  const [to, setTo] = useState(classes[0]?.id || '');
  const [reason, setReason] = useState('');
  const [state, setState] = useState({ busy: false, error: null });
  const send = async () => {
    setState({ busy: true, error: null });
    setState({ busy: false, error: await move({ kind: 'feedback', id: f.id, to, reason }) });
  };
  return (
    <div className="scle-step">
      <EzDropdown
        label="What it turned out to be"
        size="sm"
        value={to}
        onChange={setTo}
        options={classes.map((c) => ({ value: c.id, label: c.label }))}
      />
      <Input
        aria-label="Reason"
        placeholder="Reason"
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
      />
      <Button
        size="sm"
        variant="secondary"
        disabled={state.busy || reason.trim().length < 10}
        onClick={send}
      >
        Save
      </Button>
      {state.error ? (
        <p className="scle-small" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

export function FeedbackReview({ f, move }) {
  return (
    <>
      <h2 className="scle-h2">Feedback to sort</h2>
      <p className="scle-note">
        The newest reports, without their question, their reader or what the reader wrote. A
        confirmed weakness changes nothing by itself: propose it below if it should be worked on.
      </p>
      <Rows
        head={['Day', 'Kind', 'About', 'State', 'Sort']}
        empty={f.sortable ? 'None yet.' : 'It could not be read, or it is not set up yet.'}
      >
        {f.rows.map((x) => (
          <TR key={x.id}>
            <TD className="scle-small">{x.on}</TD>
            <TD>{words(x.kind)}</TD>
            <TD className="scle-small">
              {x.finding ? 'One finding' : 'The whole answer'}
              {x.noted ? ', with a note' : ''}
            </TD>
            <TD>
              <Badge tone={x.state === 'confirmed_weakness' ? 'negative' : 'neutral'}>
                {x.label}
              </Badge>
              {x.reason ? <div className="scle-small">{x.reason}</div> : null}
            </TD>
            <TD>
              <Sort
                key={x.state}
                f={x}
                classes={f.classes.filter((c) => c.id !== x.state)}
                move={move}
              />
            </TD>
          </TR>
        ))}
      </Rows>
    </>
  );
}

const FIELDS = [
  ['about', 'What it is about, in a few words', 60],
  ['change', 'What should change', 400],
  ['risk', 'What the change could break', 300],
  ['reference', 'The test, document or case that shows it', 200],
  ['reason', 'Why now', 500],
];
export function ProposeWeakness({ author, move }) {
  const start = { weakness: author.weaknesses[0]?.id, basis: author.basis[0]?.id };
  const [form, setForm] = useState(start);
  const [state, setState] = useState({ busy: false, error: null });
  const set = (k) => (v) => setForm({ ...form, [k]: v });
  const send = async () => {
    setState({ busy: true, error: null });
    const error = await move({ kind: 'authored', ...form });
    setState({ busy: false, error });
    if (!error) setForm(start);
  };
  const pick = (xs) => xs.map((x) => ({ value: x.id, label: x.label }));
  return (
    <>
      <h2 className="scle-h2">Propose a weakness you found</h2>
      <p className="scle-note">
        It is kept apart from the ones counted in use and shows no counts. It passes the same
        evaluation and approval. Leave out questions, people and holdings.
      </p>
      <div className="scle-step">
        <EzDropdown
          label="Weakness"
          size="sm"
          value={form.weakness}
          onChange={set('weakness')}
          options={pick(author.weaknesses)}
        />
        <EzDropdown
          label="How it was found"
          size="sm"
          value={form.basis}
          onChange={set('basis')}
          options={pick(author.basis)}
        />
        {FIELDS.map(([k, label, max]) => (
          <Input
            key={k}
            aria-label={label}
            placeholder={label}
            value={form[k] || ''}
            maxLength={max}
            onChange={(e) => set(k)(e.target.value)}
          />
        ))}
        <Button size="sm" variant="secondary" disabled={state.busy} onClick={send}>
          Propose
        </Button>
        {state.error ? (
          <p className="scle-small" role="alert">
            {state.error}
          </p>
        ) : null}
      </div>
    </>
  );
}

export function Measured({ s }) {
  const t = s.prepared.trial;
  return (
    <>
      <h2 className="scle-h2">How questions are read now</h2>
      <p className="scle-note">
        Measured on {s.measured.measured}. Rules alone and rules with the meaning match are two
        figures and are never added. Every set was written by the author of the reading, so none is
        independent: that result is {s.independent ? pct(s.independent) : NOT}.
      </p>
      <Rows
        head={[
          'Set',
          'Main objective, rules',
          'Method, rules',
          'Method, with meaning',
          'Sure and wrong, rules',
          'Sure and wrong, with meaning',
          'Missing data named',
          'Asked back without need',
        ]}
        empty=""
      >
        {s.measured.sets.map((x) => (
          <TR key={x.id}>
            <TD>
              {x.id}
              <div className="scle-small">{x.use}</div>
            </TD>
            {[
              x.rules.primary,
              x.rules.method,
              x.meaning?.method,
              x.rules.sureAndWrong,
              x.meaning?.sureAndWrong,
              x.rules.missingData,
              x.rules.askedBack,
            ].map((v, i) => (
              <TD key={i} className="scle-small">
                {of(v)}
              </TD>
            ))}
          </TR>
        ))}
      </Rows>
      {t ? (
        <p className="scle-note">
          The {s.prepared.count} prepared descriptions were tried on {t.fittedOn} questions: right{' '}
          {pct(t.right.inForce)} with the ones in use and {pct(t.right.all)} with all added, sure
          and wrong {pct(t.sureAndWrong.inForce)} and {pct(t.sureAndWrong.all)}. {t.decision}
        </p>
      ) : null}
    </>
  );
}

const usd = (micros) => `$${(Number(micros || 0) / 1e6).toFixed(2)}`;
export function StageC({ c, usage }) {
  const p = c.proposed;
  return (
    <>
      <p className="scle-note">
        Put to the owner, and not set: {p.mode} mode for {p.readers}, {p.days} days,{' '}
        {p.intent.daily_requests} calls a day, {p.intent.user_daily} for one person,{' '}
        {usd(p.intent.daily_cost_micros)} a day for it and {usd(p.all.daily_cost_micros)} a day for
        every model call.{' '}
        {c.comparisons
          ? `${c.comparisons.answered} comparisons are kept.`
          : 'No comparison is kept yet.'}
      </p>
      <Rows head={['Before it may be used', 'Has to reach', 'Questions', 'Now']} empty="">
        {c.promotion.rows.map((r) => (
          <TR key={r.id}>
            <TD>{r.label}</TD>
            <TD className="scle-small">
              {r.up ? 'at least' : 'at most'} {pct(r.need)}, at the weak end of the range
            </TD>
            <TD className="scle-small">{r.least} or more</TD>
            <TD className="scle-small">{NOT}</TD>
          </TR>
        ))}
      </Rows>
      <h2 className="scle-h2">Model calls today</h2>
      <Rows
        head={['Purpose', 'Sent', 'Failed', 'Cost']}
        empty={usage ? 'None today.' : 'The count could not be read.'}
      >
        {(usage?.rows || []).map((u) => (
          <TR key={u.purpose}>
            <TD>{words(u.purpose)}</TD>
            <TD className="scle-small">{u.requests}</TD>
            <TD className="scle-small">{u.failed}</TD>
            <TD className="scle-small">{usd(u.confirmed_micros)}</TD>
          </TR>
        ))}
      </Rows>
    </>
  );
}

const FRESH = {
  file: 'The reviewed files decide: there is no release table here.',
  unknown: 'The permission to run lessons could not be read, so none runs.',
  fresh: 'Read within the last minute.',
  cached: 'Read a few minutes ago and still valid.',
  expired: 'Too old to rely on, so no lesson runs until it can be read again.',
};
export function Together({ g }) {
  const { combined: c, release: r } = g;
  const worse = c.benchmarks.filter((b) => b.worse.length);
  return (
    <p className="scle-note">
      Permission to run: {FRESH[r.state]} It is relied on for {r.lastsMinutes} minutes at most. All{' '}
      {c.lessons} lessons together were run on {c.benchmarks.length} benchmarks:{' '}
      {worse.length
        ? `${worse.map((b) => b.benchmark).join(', ')} got worse`
        : 'none got worse than with its own lessons alone'}
      . {c.conflicts.map((x) => x.why).join(' ')}
    </p>
  );
}
