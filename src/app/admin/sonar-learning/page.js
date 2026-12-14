'use client';

/**
 * /admin/sonar-learning: a read-only view of the Sonar Continuous Learning Engine. The
 * active snapshot is what research runs use; lessons change only through a reviewed artifact
 * commit (sonar-learning/README.md), never from this page. Admins only; the API is the gate.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useIsAdmin } from '@/lib/admin-helpers-client';
import { supabase } from '@/lib/supabase-browser';
import { Badge, Table, THead, TBody, TR, TH, TD, Spinner, ErrorState } from '@/components/ds';
import './sonar-learning-admin.css';

async function load() {
  const { data } = await supabase.auth.getSession();
  const t = data?.session?.access_token;
  const res = await fetch('/api/admin/sonar/learning', {
    headers: t ? { Authorization: `Bearer ${t}` } : {},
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

export default function SonarLearningAdmin() {
  const { user, loading } = useAuth() || {};
  const { isAdmin: allowed, checking } = useIsAdmin(user);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!allowed) return;
    load().then(setData, (e) => setError(e.message));
  }, [allowed]);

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
