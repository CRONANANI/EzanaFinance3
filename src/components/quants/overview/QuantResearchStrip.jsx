'use client';

/**
 * QuantResearchStrip: "My quant research" on the Quant Lab overview. A
 * secondary section under the strategy library: up to three dossiers most
 * relevant to the user, drawn as static folder thumbnails (no animation
 * here), and a link to the full library. The interactive folder appears only
 * when one dossier is opened.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { QuantSection } from '@/components/quants/shell/QuantLabShell';
import { DossierCoverThumb } from '@/components/ui/research-dossier-cover';
import { dossierApi } from '@/components/org/dossiers/dossier-api';
import { RelevanceLine, coverFor } from '@/components/org/dossiers/DossierParts';
import { fmtShortDate } from '@/lib/org-dossiers-model';
import '@/components/org/dossiers/dossiers.css';
import '@/components/ui/research-dossier-folder.css';

const LIB = '/for-the-quants/research-dossiers';

export function QuantResearchStrip() {
  const api = useMemo(() => dossierApi('/api/quants/dossiers'), []);
  const [state, setState] = useState({ status: 'loading', rows: [], fallback: false });
  useEffect(() => {
    let alive = true;
    api.list({ view: 'relevant', limit: '3' }).then((res) => {
      if (!alive) return;
      if (res.ok)
        setState({
          status: 'ready',
          rows: res.data.dossiers || [],
          fallback: Boolean(res.data.fallback),
        });
      else setState({ status: res.status === 402 ? 'plan' : 'error', rows: [], fallback: false });
    });
    return () => {
      alive = false;
    };
  }, [api]);

  if (state.status === 'plan') return null; // the page's plan notice already explains access
  return (
    <QuantSection
      title="My quant research"
      className="dsr-qstrip"
      actions={
        <Link className="dsr-link" href={LIB}>
          Research dossiers <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      }
    >
      {state.status === 'loading' ? (
        <div className="dsr-featured" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="dsr-skel dsr-skel--thumb" />
          ))}
        </div>
      ) : state.status === 'error' ? (
        <p className="dsr-note">Research dossiers are unavailable right now.</p>
      ) : state.rows.length === 0 ? (
        <p className="dsr-state">
          <span>
            Keep a strategy&apos;s methodology, saved backtests and notes together in a research
            dossier. Dossiers are private unless you share a copy.
          </span>
          <Link className="dsr-link" href={`${LIB}?new=1`}>
            Start a dossier <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        </p>
      ) : (
        <ul className="dsr-featured" aria-label="Your most relevant research dossiers">
          {state.rows.map((d) => (
            <li key={d.id}>
              <Link
                className="dsr-feature"
                href={`${LIB}?dossier=${d.id}`}
                aria-label={`Open dossier ${d.title}`}
              >
                <DossierCoverThumb cover={coverFor(d, d.deliverables, d.restrictedCount, 300)} />
              </Link>
              <div className="dsr-feature__meta">
                <RelevanceLine relevance={d.relevance} fallback={state.fallback} />
                <span className="dsr-feature__sub">
                  {d.scope === 'personal' ? 'Personal' : 'Organization'} ·{' '}
                  {fmtShortDate(d.updated_at)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </QuantSection>
  );
}

export default QuantResearchStrip;
