'use client';

/**
 * Candidates, lessons in force and what is measured about them (Phase VIII, Dec 29 2026). An administrator can move
 * a candidate one step or hold back a reviewed lesson, always with a reason. The server decides whether a step is
 * allowed. Nothing here writes a lesson. What was not measured says so.
 */
import { useState } from 'react';
import { Badge, Button, Input, TR, TD } from '@/components/ds';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { FeedbackReview, Measured, ProposeWeakness, StageC, Together } from './Review';
import { NOT, Rows, pct, words } from './parts';

const TONE = {
  active: 'positive',
  approved: 'positive',
  suspended: 'negative',
  evaluation_failed: 'negative',
  rejected: 'negative',
};

/* One step, its reason, and for an evaluation the result of each check. */
function Step({ steps, checks, onMove, label }) {
  const [to, setTo] = useState(steps[0]?.id || '');
  const [reason, setReason] = useState('');
  const [results, setResults] = useState({});
  const [benchmark, setBenchmark] = useState('');
  const [state, setState] = useState({ busy: false, error: null });
  if (!steps.length) return <span className="scle-small">Closed</span>;
  const send = async () => {
    setState({ busy: true, error: null });
    const error = await onMove({
      to,
      reason,
      ...(to === 'evaluated' ? { evaluation: { results, benchmark } } : {}),
    });
    setState({ busy: false, error });
  };
  return (
    <div className="scle-step">
      <EzDropdown
        label={`Next step for ${label}`}
        size="sm"
        value={to}
        onChange={setTo}
        options={steps.map((s) => ({ value: s.id, label: s.label }))}
      />
      {to === 'evaluated' ? (
        <>
          {checks.map((c) => (
            <EzDropdown
              key={c.id}
              label={c.label}
              size="sm"
              value={results[c.id] || ''}
              onChange={(v) => setResults({ ...results, [c.id]: v || undefined })}
              options={[
                { value: '', label: 'Not done' },
                { value: 'pass', label: 'Passed' },
                { value: 'fail', label: 'Failed' },
              ]}
            />
          ))}
          <Input
            aria-label="Benchmark and version"
            placeholder="Benchmark and version"
            value={benchmark}
            maxLength={80}
            onChange={(e) => setBenchmark(e.target.value)}
          />
        </>
      ) : null}
      <Input
        aria-label={`Reason, for ${label}`}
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
        Save step
      </Button>
      {state.error ? (
        <p className="scle-small" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

const ALL = 'all';
function Candidates({ g, move }) {
  const [state, setState] = useState(ALL);
  const [domain, setDomain] = useState(ALL);
  const [open, setOpen] = useState(null);
  const list = g.candidates.filter(
    (c) => (state === ALL || c.state === state) && (domain === ALL || c.domain === domain),
  );
  const options = (key, name) => [
    { value: ALL, label: 'All' },
    ...[...new Map(g.candidates.map((c) => [c[key], c[name]]))].map(([value, label]) => ({
      value,
      label,
    })),
  ];
  return (
    <>
      <h2 className="scle-h2">Candidate lessons</h2>
      <p className="scle-note">
        Recorded once a day from personal runs on public data. One reader counts once a day for a
        pattern, and five counted runs from three readers make a candidate. The count says what to
        look at first and not whether the change is right. An approved candidate still has to be
        written as a reviewed lesson.
      </p>
      {g.ready ? (
        <div className="scle-filters">
          <EzDropdown
            label="State"
            size="sm"
            value={state}
            onChange={setState}
            options={options('state', 'label')}
          />
          <EzDropdown
            label="Domain"
            size="sm"
            value={domain}
            onChange={setDomain}
            options={options('domain', 'domainLabel')}
          />
        </div>
      ) : (
        <p className="scle-note">The records are not set up, so nothing is kept yet.</p>
      )}
      <Rows
        head={['Weakness', 'Domain', 'Certainty', 'Runs, readers', 'State', 'Next step']}
        empty="No candidate matches."
      >
        {list.map((c) => (
          <TR key={c.id}>
            <TD>
              <button
                type="button"
                className="scle-open"
                aria-expanded={open === c.id}
                onClick={() => setOpen(open === c.id ? null : c.id)}
              >
                {c.weaknessLabel}
              </button>
              <div className="scle-small">{c.proposed_change}</div>
              {open === c.id ? (
                <dl className="scle-detail">
                  <dt>Seen</dt>
                  <dd>
                    {c.origin === 'authored'
                      ? `Proposed by a reviewer on ${c.created_on}. ${c.basisLabel || ''}: ${c.reference}.`
                      : `${c.observations
                          .map((o) => `${words(o.signal)}: ${o.runs} of ${o.of} runs`)
                          .join('. ')}. First on ${c.created_on}, last on ${c.last_seen_on}.`}
                  </dd>
                  <dt>Applies to</dt>
                  <dd>
                    {[...c.objectives, ...c.capabilities].map(words).join(', ') || 'Not known'}
                  </dd>
                  <dt>Limits</dt>
                  <dd>{c.limitations.join(' ')}</dd>
                  <dt>Could break</dt>
                  <dd>{c.risks.join(' ')}</dd>
                  <dt>Has to pass</dt>
                  <dd>
                    {c.evaluation.checks
                      .map((x) => `${x.label}${x.paid ? ' (needs an approved paid run)' : ''}`)
                      .join('. ')}
                    .
                  </dd>
                  <dt>Result</dt>
                  <dd>
                    {c.evaluation_result
                      ? `${words(c.evaluation_result.state)}. Failed: ${c.evaluation_result.failed.map(words).join(', ') || 'none'}. Open: ${c.evaluation_result.open.map(words).join(', ') || 'none'}.`
                      : 'Not evaluated'}
                  </dd>
                </dl>
              ) : null}
            </TD>
            <TD className="scle-small">
              {c.domainLabel}, {c.evaluation.level} impact
            </TD>
            <TD className="scle-small">{c.certainty}</TD>
            <TD className="scle-small">
              {c.origin === 'authored' ? 'Not counted' : `${c.observation_count}, ${c.readers}`}
            </TD>
            <TD>
              <Badge tone={TONE[c.state] || 'neutral'}>{c.label}</Badge>
            </TD>
            <TD>
              <Step
                key={c.state}
                steps={c.steps}
                checks={c.evaluation.checks}
                label={c.weaknessLabel}
                onMove={(x) => move({ kind: 'candidate', id: c.id, ...x })}
              />
            </TD>
          </TR>
        ))}
      </Rows>
    </>
  );
}

function Lessons({ g, move }) {
  const seen = new Map(g.monitoring.map((m) => [`${m.id}@${m.version}`, m]));
  return (
    <>
      <h2 className="scle-h2">Reviewed lessons and whether they run</h2>
      <p className="scle-note">
        Every version that passed its gate. Suspending one stops it for everyone within about a
        minute, staging holds it for administrators, and making an earlier version active puts it
        back. A benchmark compares the same questions. A trend compares different ones and is never
        an improvement by itself.
      </p>
      <Rows
        head={['Lesson', 'State', 'Benchmark, before and after', 'Trend in use', 'Next step']}
        empty="No lesson has been approved."
      >
        {g.lessons.map((l) => {
          const m = seen.get(`${l.id}@${l.version}`);
          return (
            <TR key={`${l.id}@${l.version}`}>
              <TD>
                <div>{l.title}</div>
                <div className="scle-small">
                  {l.id}, version {l.version}
                </div>
              </TD>
              <TD>
                <Badge tone={TONE[l.state] || 'neutral'}>{l.label}</Badge>
                {l.reason ? <div className="scle-small">{l.reason}</div> : null}
              </TD>
              <TD className="scle-small">
                {m?.benchmark.before == null
                  ? NOT
                  : `${m.benchmark.before}, ${m.benchmark.after}. ${m.benchmark.why}`}
              </TD>
              <TD className="scle-small">
                {!m
                  ? 'Not running'
                  : m.trend.state === 'not_measured'
                    ? `${NOT}: ${m.trend.with} runs with it. ${m.trend.why}`
                    : m.trend.rows
                        .map((r) => `${r.label}: ${pct(r.before)} to ${pct(r.after)}, ${r.reads}`)
                        .join('. ')}
              </TD>
              <TD>
                <Step
                  key={l.state}
                  steps={g.ready ? l.steps : []}
                  checks={[]}
                  label={l.title}
                  onMove={(x) => move({ kind: 'release', id: l.id, version: l.version, ...x })}
                />
              </TD>
            </TR>
          );
        })}
      </Rows>
      <Together g={g} />
      {g.overlaps.length ? (
        <p className="scle-note">
          Lessons that may pull on the same questions:{' '}
          {g.overlaps.map((o) => `${o.a} and ${o.b}. ${o.why}`).join(' ')}
        </p>
      ) : null}
      <h2 className="scle-h2">Steps taken</h2>
      <Rows head={['Day', 'Subject', 'Step', 'Reason']} empty="No step has been recorded.">
        {g.history.map((h, i) => (
          <TR key={`${h.subject}-${h.to}-${i}`}>
            <TD className="scle-small">{h.on}</TD>
            <TD className="scle-small">{h.subject}</TD>
            <TD className="scle-small">{h.from ? `${h.from} to ${h.to}` : h.to}</TD>
            <TD className="scle-small">{h.reason}</TD>
          </TR>
        ))}
      </Rows>
    </>
  );
}

const share = (n, of) => (n == null || !of ? NOT : `${n} of ${of}`);
export function Governance({ g, move }) {
  const o = g.outcomes;
  const s = g.semantic;
  const c = g.stageC;
  return (
    <>
      <h2 className="scle-h2">Research outcomes, last 30 days</h2>
      <p className="scle-note">
        From {o.records} personal runs on public data that kept a full record. A run that finished
        is not necessarily right.
      </p>
      <Rows head={['Measure', 'Runs']} empty="No record yet.">
        {o.records
          ? [
              ['Finished', share(o.completion.find((x) => x.id === 'complete')?.n || 0, o.records)],
              ['Asked the reader back', share(o.clarified, o.records)],
              ['Left a gap open', share(o.withGaps, o.records)],
              ['A calculation failed', share(o.calculationFailed, o.records)],
              ['A check corrected the text', share(o.corrected, o.records)],
              ['Middle time', o.medianMs == null ? NOT : `${(o.medianMs / 1000).toFixed(1)} s`],
              [
                'Sources that did not answer',
                o.failedSources.map((x) => `${words(x.id)} ${x.n}`).join(', ') || 'none',
              ],
              ['Correct answers', NOT],
            ].map(([a, b]) => (
              <TR key={a}>
                <TD>{a}</TD>
                <TD className="scle-small">{b}</TD>
              </TR>
            ))
          : null}
      </Rows>
      <h2 className="scle-h2">Weaknesses by kind</h2>
      <Rows
        head={['Weakness', 'Certainty', 'About', 'Runs']}
        empty="Nothing has come up often enough to be a pattern."
      >
        {g.distribution.map((d, i) => (
          <TR key={`${d.weakness}-${d.about}-${i}`}>
            <TD>{d.weakness}</TD>
            <TD className="scle-small">{d.certainty}</TD>
            <TD className="scle-small">{words(d.about)}</TD>
            <TD className="scle-small">{share(d.runs, d.of)}</TD>
          </TR>
        ))}
      </Rows>
      <Candidates g={g} move={move} />
      <ProposeWeakness author={g.author} move={move} />
      <Lessons g={g} move={move} />
      <h2 className="scle-h2">Learning domains</h2>
      <Rows head={['Domain', 'Shown by', 'Not shown by', 'Open candidates']} empty="">
        {g.domains.map((d) => (
          <TR key={d.id}>
            <TD>{d.label}</TD>
            <TD className="scle-small">{d.shows}</TD>
            <TD className="scle-small">{d.notFrom}</TD>
            <TD className="scle-small">{d.candidates ?? NOT}</TD>
          </TR>
        ))}
      </Rows>
      <h2 className="scle-h2">Understanding the question</h2>
      <p className="scle-note">
        First run of each set, before the reading had seen it. The aim is {pct(s.target)} on a set
        by someone else, which does not exist yet. {s.nearDuplicates} questions appear in more than
        one set. {s.inForce.count} descriptions are in use and{' '}
        {s.inForce.calibrated ? 'calibrated' : 'not calibrated'}. {s.prepared.count} more were
        prepared, tried and left out.
      </p>
      <Rows head={['Set', 'Used for', 'Questions', 'Right on the first run']} empty="">
        {s.sets.map((x) => (
          <TR key={x.id}>
            <TD>{x.id}</TD>
            <TD className="scle-small">{x.use}</TD>
            <TD className="scle-small">{x.questions}</TD>
            <TD className="scle-small">
              {x.firstRun ? `${x.firstRun.ok} of ${x.firstRun.n}, ${x.firstRun.by}` : 'not kept'}
            </TD>
          </TR>
        ))}
      </Rows>
      <Measured s={s} />
      <h2 className="scle-h2">Reading questions with a model</h2>
      <p className="scle-note">
        {c.running ? 'Running.' : 'Off.'}{' '}
        {c.known ? `${c.open} decisions are open.` : 'Its settings could not be read.'} In place:{' '}
        {c.safeguards.map((x) => x.label.toLowerCase()).join('; ')}.
      </p>
      <Rows head={['Decision', 'Set']} empty="">
        {c.decisions.map((d) => (
          <TR key={d.id}>
            <TD>{d.label}</TD>
            <TD className="scle-small">{d.done ? 'Yes' : 'No'}</TD>
          </TR>
        ))}
      </Rows>
      <StageC c={c} usage={g.usage} />
      <h2 className="scle-h2">Reader feedback</h2>
      <p className="scle-note">
        A sign of where to look. It confirms nothing by itself, and approving an answer does not
        make its figures right.
      </p>
      <Rows
        head={['Kind', 'Received', 'Checked and accepted', 'Points to']}
        empty={g.feedback.readable ? 'None yet.' : 'It could not be read.'}
      >
        {g.feedback.kinds.map((f) => (
          <TR key={f.kind}>
            <TD>{words(f.kind)}</TD>
            <TD className="scle-small">{f.n}</TD>
            <TD className="scle-small">{f.accepted}</TD>
            <TD className="scle-small">{f.about || 'nothing'}</TD>
          </TR>
        ))}
      </Rows>
      <FeedbackReview f={g.feedback} move={move} />
      <h2 className="scle-h2">Research data</h2>
      <p className="scle-note">
        The state is what a reader can rely on. Collection is whether its jobs work. A source that
        publishes months later is late by design, and a job without its key is waiting, not broken.
      </p>
      <Rows
        head={['Dataset', 'State', 'Newest', 'Collection', 'Last good run']}
        empty="It could not be read."
      >
        {(g.readiness?.datasets || []).map((d) => (
          <TR key={d.id}>
            <TD>{d.label || d.id}</TD>
            <TD className="scle-small">{d.says}</TD>
            <TD className="scle-small">{d.latest || 'none'}</TD>
            <TD className="scle-small">
              {d.health?.says || NOT}
              {(d.health?.jobs || []).map((j) => (
                <div key={j.job}>
                  {j.job}: {words(j.state)}
                  {j.note ? `. ${j.note}` : ''}
                </div>
              ))}
            </TD>
            <TD className="scle-small">{d.health?.lastSuccess?.slice(0, 10) || 'none'}</TD>
          </TR>
        ))}
      </Rows>
    </>
  );
}
