'use client';

/**
 * RelevantResearchSection: the Command Center's compact "Research needing
 * attention" list. Static rows with the reason each one is shown; no folder
 * animation here. Relevance is computed on the server over dossiers the
 * member can already read.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Section, SectionError, Skel, Empty } from '@/components/org/command-center/parts';
import { dossierApi } from './dossier-api';
import { DossierStatus, RelevanceLine } from './DossierParts';
import './dossiers.css';

const LIB = '/org-team-hub/research-library?view=dossiers';

export function RelevantResearchSection() {
  const api = useMemo(() => dossierApi('/api/org/dossiers'), []);
  const [state, setState] = useState({ status: 'loading', data: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', data: null });
    api.list({ view: 'relevant', limit: '5' }).then((res) => {
      if (alive)
        setState(res.ok ? { status: 'ready', data: res.data } : { status: 'error', data: null });
    });
    return () => {
      alive = false;
    };
  }, [api, attempt]);

  const rows = state.data?.dossiers || [];
  // Sample dossiers never count as work waiting on a member.
  const personal = rows.filter((d) => !d.sample && d.relevance?.reasons?.length);
  return (
    <Section
      id="tcc-dossiers"
      title="Research needing attention"
      aside={
        <Link href={LIB} className="tcc-link">
          All dossiers <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      }
    >
      {state.status === 'error' ? (
        <SectionError
          message="Could not load research dossiers."
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : state.status === 'loading' ? (
        <div aria-busy="true">
          <Skel w="80%" h={12} />
          <Skel w="60%" h={12} />
        </div>
      ) : personal.length === 0 ? (
        <Empty href={LIB} action="Browse dossiers">
          Nothing is waiting on you right now.
        </Empty>
      ) : (
        <ul className="dsr-attn">
          {personal.map((d) => (
            <li key={d.id}>
              <Link className="tcc-rowlink" href={`${LIB}&dossier=${d.id}`}>
                {d.title}
              </Link>
              <span className="dsr-attn__meta">
                <RelevanceLine relevance={d.relevance} max={1} />
                <DossierStatus status={d.status} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export default RelevantResearchSection;
