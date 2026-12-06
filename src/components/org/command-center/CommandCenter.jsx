'use client';

/**
 * Command Center: the Team Hub home (/org-team-hub).
 *
 * Dec 2026: the Command Center is a canvas each member builds. It opens blank
 * with one empty-state card; the plus button opens a picker of component cards
 * grouped by Team Hub page (Command Center, Fund Analytics, Assignments, Org
 * Chart). Placed cards can be moved and resized, and the layout is kept per
 * council and per member. See canvas/CommandCanvas.jsx.
 *
 * Roles and permissions decide what each member gets, as before: the picker
 * lists only the cards the member's role may place (fund data health and the
 * team attention map need analytics access, the workload board a manager
 * role), and every card reads the same server routes as its page, which scope
 * the data to the member. The server checks every request again.
 *
 * The page renders inside TeamHubShell (the shared sidebar), which the layout
 * provides. It never draws the sidebar itself.
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Dropdown, MenuItem, VisuallyHidden } from '@/components/ds';
import { OrganizationAvatar } from '@/components/ds/Avatar';
import { useOrg } from '@/contexts/OrgContext';
import { CommandCanvas } from './canvas/CommandCanvas';
import { allowedCards } from './canvas/cards';
import './command-center.css';
import '@/components/org/fund-analytics/fund-analytics.css';
import '@/components/org/assignments/assignments.css';
import '@/components/org/org-chart/org-chart.css';
import '@/styles/home-canvas.css';

/** Council switcher: only for members of two or more councils. Choosing one
 *  reloads the app against that council. */
function CouncilSwitcher() {
  const { memberships, switchOrg } = useOrg();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (!Array.isArray(memberships) || memberships.length < 2) return null;
  const current = memberships.find((m) => m.current) || memberships[0];

  const choose = async (orgId) => {
    if (!orgId || orgId === current.orgId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await switchOrg(orgId);
    } catch {
      setError('Could not switch organization. Try again.');
      setBusy(false);
    }
  };

  return (
    <span className="tcc-switch">
      <Dropdown
        align="right"
        trigger={
          <span className="tcc-textbtn tcc-switch__trigger" aria-busy={busy || undefined}>
            <VisuallyHidden>Organization: </VisuallyHidden>
            {current.name}
            <i className="bi bi-chevron-down" aria-hidden="true" />
          </span>
        }
      >
        {memberships.map((m) => (
          <MenuItem
            key={m.orgId}
            className="tcc-switch__item"
            aria-current={m.orgId === current.orgId ? 'true' : undefined}
            onClick={() => choose(m.orgId)}
          >
            {/* Dec 6: the council's own mark (ds/Avatar), from the server-verified membership. */}
            <OrganizationAvatar org={{ id: m.orgId, name: m.name }} size={20} />
            <span className="tcc-switch__name">{m.name}</span>
            {m.orgId === current.orgId ? (
              <i className="bi bi-check-lg tcc-switch__check" aria-hidden="true" />
            ) : null}
          </MenuItem>
        ))}
      </Dropdown>
      {error && (
        <span className="tcc-switch__error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

export function CommandCenter({ sampleViewer = false }) {
  const { isOrgUser, orgRole, orgData, isLoading, canManage, hasPermission, memberships } =
    useOrg();
  const member = orgData?.member || null;
  const canSeeAnalytics = orgRole === 'executive' || Boolean(hasPermission?.('view_analytics'));

  /* Never leave a member on a silent wait: after 10 seconds, say so and
     offer a retry. */
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(t);
  }, []);

  const cards = useMemo(
    () => allowedCards({ orgRole, canManage, canSeeAnalytics }),
    [orgRole, canManage, canSeeAnalytics],
  );
  const currentOrgId =
    (Array.isArray(memberships) && memberships.find((m) => m.current)?.orgId) ||
    member?.org_id ||
    null;
  const layoutId =
    member?.user_id || currentOrgId ? `${currentOrgId || 'org'}:${member?.user_id || 'me'}` : null;
  const multiCouncil = Array.isArray(memberships) && memberships.length > 1;

  if (isLoading) {
    return (
      <div className="dashboard-page-inset ez-canvas tcc-page">
        <p className="tcc-state" role="status">
          {slow ? (
            <>
              <span>Team Hub is taking longer than expected to load.</span>
              <button type="button" className="tcc-btn" onClick={() => window.location.reload()}>
                Retry
              </button>
            </>
          ) : (
            <span>Loading Team Hub</span>
          )}
        </p>
      </div>
    );
  }
  if (!isOrgUser) {
    return (
      <div className="dashboard-page-inset ez-canvas tcc-page">
        <p className="tcc-state">
          <span>This page is for members of an investment council.</span>
          <Link href="/home" className="tcc-link">
            Go to home <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="dashboard-page-inset ez-canvas tcc-page occ-page">
      <VisuallyHidden>
        <h1>Command Center</h1>
      </VisuallyHidden>
      <CommandCanvas
        cards={cards}
        layoutId={layoutId}
        enabled={Boolean(isOrgUser && !isLoading)}
        wantHealth={canSeeAnalytics}
        sampleViewer={sampleViewer}
        switcher={multiCouncil ? <CouncilSwitcher /> : null}
      />
    </div>
  );
}

export default CommandCenter;
