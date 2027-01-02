'use client';

/** Two to five decided pitches side by side: one line a question, one column a pitch. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { orgRequest } from '@/lib/org-request';
import { Empty, Section, SectionError, Skel } from '@/components/org/command-center/parts';
import {
  COMPARE_MAX,
  COMPARE_MIN,
  compareHref,
  compareRows,
  decidedOn,
} from '@/lib/org-pitch-archive';
import { toneOfFigure } from '@/lib/format/financial';
import '@/components/org/command-center/command-center.css';
import '@/styles/home-canvas.css';
import './pitch-pipeline.css';
import './pitch-archive.css';

export function ArchiveCompare({ ids }) {
  const router = useRouter();
  const key = ids.join(',');
  const [state, setState] = useState({ key: null, status: 'loading', pitches: [] });
  const [all, setAll] = useState([]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    orgRequest('/api/org/archive')
      .then((d) => alive && setAll(d.pitches || []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    const list = key ? key.split(',') : [];
    if (list.length < COMPARE_MIN) {
      setState({ key, status: 'short', pitches: [] });
      return undefined;
    }
    let alive = true;
    setState((s) => ({ ...s, status: 'loading' }));
    orgRequest('/api/org/archive/compare', { method: 'POST', json: { pitch_ids: list } })
      .then((d) => alive && setState({ key, status: 'ready', pitches: d.pitches || [] }))
      .catch(() => alive && setState({ key, status: 'error', pitches: [] }));
    return () => {
      alive = false;
    };
  }, [key, attempt]);

  const go = (next) => router.replace(compareHref(next), { scroll: false });
  const rest = all.filter((p) => !ids.includes(p.id));
  const { pitches, status } = state;
  const rows = compareRows(pitches);

  return (
    <Section
      id="opa-compare"
      title="Pitches side by side"
      aside={
        ids.length < COMPARE_MAX && rest.length ? (
          <select
            className="ds-select"
            value=""
            aria-label="Add a pitch"
            onChange={(e) => e.target.value && go([...ids, e.target.value])}
          >
            <option value="">Add a pitch</option>
            {rest.map((p) => (
              <option key={p.id} value={p.id}>
                {p.ticker}, {decidedOn(p)}
              </option>
            ))}
          </select>
        ) : null
      }
    >
      {status === 'short' ? (
        <Empty href="/org-team-hub/pitch-archive" action="Choose from the archive">
          {ids.length ? 'Add one more pitch to compare.' : 'Choose two to five decided pitches.'}
        </Empty>
      ) : status === 'loading' ? (
        <div className="opa-skel" aria-busy="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skel key={i} h={14} />
          ))}
        </div>
      ) : status === 'error' ? (
        <SectionError
          message="Could not load those pitches."
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : pitches.length === 0 ? (
        <Empty href="/org-team-hub/pitch-archive" action="Choose from the archive">
          Those pitches are not in your council’s archive.
        </Empty>
      ) : (
        <>
          <div className="opp-scroll">
            <table className="opp-table opa-compare" style={{ '--opa-cols': pitches.length }}>
              <thead>
                <tr>
                  <th scope="col">Measure</th>
                  {pitches.map((p) => (
                    <th scope="col" key={p.id}>
                      <Link href={`/org-team-hub/pitches/${p.id}`} className="tcc-link tcc-mono">
                        {p.ticker}
                      </Link>
                      <button
                        type="button"
                        className="tcc-textbtn opa-drop"
                        onClick={() => go(ids.filter((x) => x !== p.id))}
                      >
                        Remove
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="opp-static">
                    <th scope="row">{r.label}</th>
                    {r.cells.map((c, i) => {
                      const tone = r.tone ? toneOfFigure(r.tone(pitches[i]), 1) : null;
                      return (
                        <td
                          key={pitches[i].id}
                          className={[
                            r.number ? 'tcc-mono' : '',
                            r.prose ? 'opa-prose' : '',
                            tone ? `tcc-${tone}` : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          {c || 'N/A'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="opp-note">
            Market is SPY over the same days as each pitch, so the columns can cover different
            periods. Excess return is the gap between the two returns, not adjusted for risk.
          </p>
        </>
      )}
    </Section>
  );
}
