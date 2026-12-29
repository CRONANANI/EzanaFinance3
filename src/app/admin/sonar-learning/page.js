'use client';

/**
 * /admin/sonar-learning: a view of the Sonar Continuous Learning Engine. The
 * active snapshot is what research runs use; lessons change only through a reviewed artifact
 * commit (sonar-learning/README.md), never from this page. A reviewed lesson can be held back here
 * and candidates worked on (Governance.jsx). Also the suggested questions'
 * coverage and results (Dec 27 2026). Admins only; the API is the gate.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useIsAdmin } from '@/lib/admin-helpers-client';
import { supabase } from '@/lib/supabase-browser';
import { Badge, Table, THead, TBody, TR, TH, TD, Spinner, ErrorState } from '@/components/ds';
import { Governance } from './Governance';
import './sonar-learning-admin.css';

async function load(body = null) {
  const { data } = await supabase.auth.getSession();
  const t = data?.session?.access_token;
  const res = await fetch('/api/admin/sonar/learning', {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || `HTTP ${res.status}`);
  return d;
}

const fmt = (v) => (v == null ? 'n/a' : String(v));

function Kpi({ label, value }) {
  return (
    <div>
      <div className="scle-kpi-label">{label}</div>
      <div className="scle-kpi-value">{value}</div>
    </div>
  );
}

const share = (n, of) => (of ? `${Math.round((100 * n) / of)}%` : 'n/a');

/* Patterns to look at. None of them changes an answer. */
function Weaknesses({ w }) {
  if (!w) return null;
  return (
    <>
      <h2 className="scle-h2">Recurring weaknesses</h2>
      <p className="scle-note">
        Counted over {w.counted} recent personal runs made from public data. Council work, attached
        files and portfolios are never counted. A candidate is a place to look: it changes nothing
        until a person writes a lesson, its tests pass and it is approved.
      </p>
      {w.candidates.length ? (
        <div className="scle-table-wrap">
          <Table>
            <THead>
              <TR>
                <TH>Kind</TH>
                <TH>Pattern</TH>
                <TH>About</TH>
                <TH numeric>Runs</TH>
                <TH numeric>Share</TH>
                <TH>Where to look</TH>
              </TR>
            </THead>
            <TBody>
              {w.candidates.map((c) => (
                <TR key={`${c.category}-${c.signal}-${c.about}`}>
                  <TD>{w.categories[c.category]}</TD>
                  <TD className="scle-small">{c.signal.replace(/_/g, ' ')}</TD>
                  <TD className="scle-small">{c.about.replace(/_/g, ' ')}</TD>
                  <TD numeric>{c.runs}</TD>
                  <TD numeric>{share(c.runs, c.of)}</TD>
                  <TD className="scle-small">{c.look}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      ) : (
        <p className="scle-note">Nothing has come up often enough to be a pattern.</p>
      )}
    </>
  );
}

/* Suggested questions: where they can appear, what each needs, and what came of them. */
function SuggestedQuestions({ q }) {
  if (!q) return null;
  const v = q.visits;
  const flagged = q.templates.filter((t) => t.disabled);
  return (
    <>
      <h2 className="scle-h2">Suggested questions</h2>
      <p className="scle-note">
        Last {q.rules.days} days, counted from the widget&apos;s own events. Ranking{' '}
        {q.ranking.version}, findings {q.signals.version}, usefulness {q.version}. A question is
        switched off when at least {q.rules.disable.finished} finished runs from{' '}
        {q.rules.disable.readers} or more readers were unanswered half the time; raising its
        revision after a correction turns it back on. Complete means the answer came back with
        figures or sources, not that it was checked. Outages and missing data are not counted
        against a question.
      </p>
      {q.readable ? null : (
        <p className="scle-note">The event counts could not be read, so they show as zero.</p>
      )}
      <div className="scle-kpis">
        <Kpi label="Visits with a question to ask" value={v.eligible} />
        <Kpi label="Visits where one was seen" value={share(v.visible, v.eligible)} />
        <Kpi label="Questions seen" value={v.questions} />
        <Kpi label="Visits ending in a click" value={v.clicked} />
        <Kpi label="Dismissed" value={v.dismissed} />
        <Kpi label="Turned off in preferences" value={v.turnedOff} />
        <Kpi label="Switched off, awaiting correction" value={flagged.length} />
      </div>
      <div className="scle-table-wrap">
        <Table>
          <THead>
            <TR>
              <TH>Page family</TH>
              <TH numeric>Questions</TH>
              <TH numeric>Foundational</TH>
              <TH numeric>Intermediate</TH>
              <TH numeric>Advanced</TH>
              <TH numeric>Visits</TH>
              <TH numeric>Seen</TH>
            </TR>
          </THead>
          <TBody>
            {q.families.map((f) => (
              <TR key={f.id}>
                <TD>{f.label}</TD>
                <TD numeric>{f.questions}</TD>
                <TD numeric>{f.levels.foundational}</TD>
                <TD numeric>{f.levels.intermediate}</TD>
                <TD numeric>{f.levels.advanced}</TD>
                <TD numeric>{f.eligible}</TD>
                <TD numeric>{share(f.visible, f.eligible)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <h2 className="scle-h2">What each finding shows</h2>
      <div className="scle-table-wrap">
        <Table>
          <THead>
            <TR>
              <TH>Finding</TH>
              <TH>Kind</TH>
              <TH>Shows</TH>
              <TH>Does not show</TH>
            </TR>
          </THead>
          <TBody>
            {q.signals.list.map((x) => (
              <TR key={x.id}>
                <TD>{x.id}</TD>
                <TD className="scle-small">{x.kind.replace('_', ' ')}</TD>
                <TD className="scle-small">{x.shows}</TD>
                <TD className="scle-small">{x.notShown}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <h2 className="scle-h2">Research capabilities behind the questions</h2>
      <p className="scle-note">
        {q.contracts.version}. The level says how far a capability is proven. It is separate from
        plans and switches nothing off. Written answers and full validation need an approved
        evaluation run and a person&apos;s review.
      </p>
      <div className="scle-table-wrap">
        <Table>
          <THead>
            <TR>
              <TH>Capability</TH>
              <TH>Proven to</TH>
              <TH>Next proof</TH>
              <TH>Data</TH>
              <TH>Calculation</TH>
              <TH>Written answer</TH>
              <TH>Validated end to end</TH>
            </TR>
          </THead>
          <TBody>
            {q.contracts.list.map((x) => (
              <TR key={x.id}>
                <TD>
                  <div>{x.label}</div>
                  <div className="scle-small">{x.id}</div>
                </TD>
                <TD className="scle-small">
                  {x.maturity.level}. {x.maturity.label}
                </TD>
                <TD className="scle-small">{x.maturity.next}</TD>
                <TD>{x.status.data ? 'Yes' : 'Partial'}</TD>
                <TD>
                  {x.status.calculation == null
                    ? 'Cites records'
                    : x.status.calculation
                      ? 'Yes'
                      : 'No'}
                </TD>
                <TD>{x.status.written}</TD>
                <TD>{x.status.endToEnd ? 'Yes' : 'No'}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <h2 className="scle-h2">Question templates</h2>
      <div className="scle-table-wrap">
        <Table>
          <THead>
            <TR>
              <TH>Question</TH>
              <TH>Answered by</TH>
              <TH>Needs</TH>
              <TH numeric>Seen</TH>
              <TH numeric>Clicked</TH>
              <TH numeric>Complete</TH>
              <TH numeric>No data</TH>
              <TH numeric>Unanswered</TH>
              <TH numeric>Outage</TH>
              <TH numeric>Usefulness</TH>
            </TR>
          </THead>
          <TBody>
            {[...q.templates]
              .sort((a, b) => b.disabled - a.disabled || b.counts.shown - a.counts.shown)
              .map((t) => (
                <TR key={t.id}>
                  <TD>
                    <div>{t.text}</div>
                    <div className="scle-small">
                      {t.id}, revision {t.rev}, {t.levels.join(' and ')}
                    </div>
                    {t.disabled ? <Badge tone="negative">Switched off</Badge> : null}
                  </TD>
                  <TD className="scle-small">{t.evidence.replace(':', ': ')}</TD>
                  <TD className="scle-small">
                    {[...t.needs, t.signal].filter(Boolean).join(', ') || 'nothing'}
                  </TD>
                  <TD numeric>{t.counts.shown}</TD>
                  <TD numeric>{t.counts.clicked}</TD>
                  <TD numeric>{t.counts.answered}</TD>
                  <TD numeric>{t.counts.no_data}</TD>
                  <TD numeric>{t.counts.unsupported}</TD>
                  <TD numeric>{t.counts.degraded + t.counts.failed}</TD>
                  <TD numeric>{t.usefulness ?? 'not enough data'}</TD>
                </TR>
              ))}
          </TBody>
        </Table>
      </div>
    </>
  );
}

export default function SonarLearningAdmin() {
  const { user, loading } = useAuth() || {};
  const { isAdmin: allowed, checking } = useIsAdmin(user);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!allowed) return;
    load().then(setData, (e) => setError(e.message));
  }, [allowed]);

  /* One step, then the page as it now stands. Returns what went wrong, or null. */
  const move = async (body) => {
    try {
      await load(body);
      setData(await load());
      return null;
    } catch (e) {
      return e.message;
    }
  };

  if (loading || checking)
    return (
      <div className="scle-page">
        <Spinner />
      </div>
    );
  if (!allowed)
    return (
      <div className="scle-page">
        <ErrorState
          title="Admins only"
          description="This page is restricted to Ezana administrators."
        />
      </div>
    );
  if (error)
    return (
      <div className="scle-page">
        <ErrorState title="Could not load" description={error} />
      </div>
    );
  if (!data)
    return (
      <div className="scle-page">
        <Spinner />
      </div>
    );

  const regTotal = Object.values(data.registry).every((v) => v == null)
    ? 'not created'
    : Object.values(data.registry).reduce((a, b) => a + (b || 0), 0);

  return (
    <div className="scle-page">
      <div className="scle-kpis">
        <Kpi label="Learning" value={data.enabled ? 'On' : 'Off'} />
        <Kpi label="Domain lifts" value={data.boosts ? 'On' : 'Off'} />
        <Kpi label="Snapshot" value={data.snapshot.version} />
        <Kpi label="Active lessons" value={data.snapshot.lessons.length} />
        <Kpi
          label="Runs with lessons (30 days)"
          value={`${fmt(data.runs30d.withLearning)} of ${fmt(data.runs30d.total)}`}
        />
        <Kpi label="Registry rows" value={regTotal} />
      </div>

      <h2 className="scle-h2">Active lessons</h2>
      <p className="scle-note">
        What research runs receive. Each lesson came from a reviewed artifact and passed the
        champion-challenger gate.
      </p>
      <div className="scle-table-wrap">
        <Table>
          <THead>
            <TR>
              <TH>Lesson</TH>
              <TH>Layer</TH>
              <TH>Applies to</TH>
              <TH numeric>Confidence</TH>
            </TR>
          </THead>
          <TBody>
            {data.snapshot.lessons.map((l) => (
              <TR key={l.id}>
                <TD>
                  <div>{l.title}</div>
                  <div className="scle-small">{l.principle}</div>
                </TD>
                <TD>
                  <Badge tone="neutral">{l.layer.replace('_', ' ')}</Badge>
                </TD>
                <TD className="scle-small">
                  {[...l.scenarios, ...l.domains].join(', ')}
                  {l.industries.length ? `; industries ${l.industries.join(', ')}` : ''}
                </TD>
                <TD numeric>{l.confidence}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <h2 className="scle-h2">Gate results</h2>
      <div className="scle-table-wrap">
        <Table>
          <THead>
            <TR>
              <TH>Artifact</TH>
              <TH>Result</TH>
              {['train', 'dev', 'heldout', 'control'].map((s) => (
                <TH key={s} numeric>
                  {s} (before, after)
                </TH>
              ))}
            </TR>
          </THead>
          <TBody>
            {data.evaluations.map((e) => (
              <TR key={e.artifact}>
                <TD>
                  <div>{e.artifact}</div>
                  <div className="scle-small">{e.benchmark}</div>
                </TD>
                <TD>
                  <Badge
                    tone={e.passed ? 'positive' : 'negative'}
                    icon={e.passed ? 'bi-check2' : 'bi-x'}
                  >
                    {e.passed ? 'Passed' : 'Failed'}
                  </Badge>
                </TD>
                {['train', 'dev', 'heldout', 'control'].map((s) => (
                  <TD key={s} numeric>
                    {fmt(e.champion?.[s]?.mean)}, {fmt(e.challenger?.[s]?.mean)}
                  </TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      {data.governance ? <Governance g={data.governance} move={move} /> : null}
      <Weaknesses w={data.weaknesses} />
      <SuggestedQuestions q={data.questions} />

      <h2 className="scle-h2">Protected principles</h2>
      <p className="scle-note">Fixed in code. No artifact can add to or change them.</p>
      <div className="scle-table-wrap">
        <Table>
          <TBody>
            {data.principles.map((p) => (
              <TR key={p.id}>
                <TD className="scle-small">{p.id}</TD>
                <TD>{p.text}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
    </div>
  );
}
