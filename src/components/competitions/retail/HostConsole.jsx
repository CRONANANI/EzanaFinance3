'use client';

/** Running one competition. The open view is in the address (?tab=), so a link leads straight to it. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Alert, SkeletonTable } from '@/components/ds';
import { SummaryMetricsSkeleton } from '@/components/ds/SummaryMetric';
import { Segmented } from '@/components/dashboard/kit';
import { zonedLabel } from '@/lib/competitions/retail/timezone';
import { api, sendAll } from './client';
import { Invitations } from './console/Invitations';
import {
  Activity,
  Announcements,
  Cohosts,
  Reports,
  Rules,
  Settings,
  Standings,
} from './console/More';
import { Overview } from './console/Overview';
import { Participants } from './console/Participants';
import { Banner, Notice, Status } from './ui';

const TABS = [
  ['overview', 'Overview', Overview],
  ['participants', 'Participants', Participants],
  ['invitations', 'Invitations', Invitations],
  ['standings', 'Standings', Standings],
  ['activity', 'Trading activity', Activity],
  ['rules', 'Rules', Rules],
  ['announcements', 'Announcements', Announcements],
  ['reports', 'Reports', Reports],
  ['cohosts', 'Co-hosts', Cohosts],
  ['settings', 'Settings', Settings],
];

export function HostConsole({ gameId }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('overview');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api(`/api/retail-competitions/${gameId}/host`);
    if (r.ok) {
      setData(r.data);
      setError(null);
    } else setError(r.data.error || 'This competition could not be loaded.');
  }, [gameId]);
  useEffect(() => {
    load();
    const want = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(([k]) => k === want)) setTab(want);
  }, [load]);

  const openTab = useCallback((k) => {
    setTab(k);
    setMsg(null);
    window.history.replaceState(
      null,
      '',
      k === 'overview' ? window.location.pathname : `?tab=${k}`,
    );
  }, []);

  async function act(action) {
    setBusy(true);
    setMsg(null);
    const r =
      action === 'duplicate'
        ? await api(`/api/retail-competitions/${gameId}/duplicate`, { method: 'POST' })
        : await api(`/api/retail-competitions/${gameId}/status`, {
            method: 'POST',
            body: { action },
          });
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.data.error || 'That did not work. Try again.' });
    if (action === 'duplicate')
      return router.push(`/partner-dashboard/competitions/${r.data.game.id}/edit`);
    if (action === 'cancel') sendAll(gameId);
    return load();
  }

  if (error)
    return (
      <div className="hc-stack">
        <Alert tone="error">{error}</Alert>
        <div>
          <ActionButton icon="bi-arrow-clockwise" onClick={load}>
            Try again
          </ActionButton>
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="hc-stack-lg">
        <SummaryMetricsSkeleton count={4} label="Loading the figures" />
        <SkeletonTable rows={6} />
      </div>
    );

  const g = data.game;
  const View = TABS.find(([k]) => k === tab)[2];
  const over = ['ended', 'finalized', 'cancelled'].includes(g.phase);
  const count = { participants: data.counts.pending, activity: data.findings.length };
  return (
    <div className="hc-console">
      <header className="hc-console-head">
        <Banner url={g.banner_url} name={g.name} className="hc-console-banner" />
        <div className="hc-console-name">
          <h1 className="hc-page-title">{g.name}</h1>
          <p className="hc-muted">
            <Status state={g.phase}>
              {g.phase === 'ended' ? 'Results pending' : g.phase_label}
            </Status>
            {g.trading_starts_at ? (
              <span>
                Trading {zonedLabel(g.trading_starts_at, g.time_zone)} to{' '}
                {zonedLabel(g.trading_ends_at, g.time_zone)}
              </span>
            ) : (
              <span>Dates not set</span>
            )}
          </p>
        </div>
        <div className="hc-actions">
          <ActionButton icon="bi-eye" href={`/c/${g.slug}`} target="_blank">
            Participant page
          </ActionButton>
          {g.status === 'draft' ? (
            <ActionButton variant="primary" href={`/partner-dashboard/competitions/${g.id}/edit`}>
              Continue setup
            </ActionButton>
          ) : !over && tab !== 'invitations' ? (
            <ActionButton
              variant="primary"
              icon="bi-person-plus"
              onClick={() => openTab('invitations')}
            >
              Invite participants
            </ActionButton>
          ) : null}
        </div>
      </header>
      <div className="hc-tabs">
        <Segmented
          words
          tabs="hc-console"
          label="Manage this competition"
          value={tab}
          onChange={openTab}
          options={TABS.map(([value, label]) => ({
            value,
            label: count[value] ? `${label} (${count[value]})` : label,
          }))}
        />
      </div>
      <Notice msg={msg} />
      <div role="tabpanel" id={`hc-console-panel-${tab}`} aria-labelledby={`hc-console-tab-${tab}`}>
        <View data={data} gameId={gameId} reload={load} openTab={openTab} act={act} busy={busy} />
      </div>
    </div>
  );
}
