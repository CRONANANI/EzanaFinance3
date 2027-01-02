'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActionButton,
  Alert,
  Dropdown,
  EmptyState,
  Input,
  MenuDivider,
  MenuItem,
  Modal,
  SkeletonTable,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ds';
import {
  SummaryMetric,
  SummaryMetrics,
  SummaryMetricsSkeleton,
} from '@/components/ds/SummaryMetric';
import { Pager, Segmented } from '@/components/dashboard/kit';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { PRESETS } from '@/lib/competitions/retail/rules';
import { zonedLabel } from '@/lib/competitions/retail/timezone';
import { api, copyText, money, when } from './client';
import { Leaderboard } from './Leaderboard';
import { Banner, Confirm, Notice, Status } from './ui';

const BASE = '/partner-dashboard/competitions';
const PAGE = 12;

const FILTERS = [
  ['all', 'All', (g) => !g.archived_at],
  ['drafts', 'Drafts', (g) => !g.archived_at && g.phase === 'draft'],
  ['upcoming', 'Upcoming', (g) => !g.archived_at && g.phase === 'upcoming'],
  [
    'open',
    'Registration open',
    (g) => !g.archived_at && ['registration', 'practice'].includes(g.phase),
  ],
  ['active', 'Active', (g) => !g.archived_at && g.phase === 'trading'],
  ['pending', 'Results pending', (g) => !g.archived_at && g.phase === 'ended'],
  ['done', 'Completed', (g) => !g.archived_at && g.phase === 'finalized'],
  ['cancelled', 'Cancelled', (g) => !g.archived_at && g.phase === 'cancelled'],
  ['archived', 'Archived', (g) => Boolean(g.archived_at)],
];

const day = (iso, g) => (iso ? zonedLabel(iso, g.time_zone, { time: false }) : null);
const span = (a, b, g) =>
  a || b ? `${day(a, g) || 'On publication'} to ${day(b, g) || 'the end'}` : 'Not set';

/** The one thing a host most likely wants next from a row. */
function primary(g) {
  if (g.phase === 'draft') return ['Continue', `${BASE}/${g.id}/edit`];
  if (g.pending) return ['Review requests', `${BASE}/${g.id}?tab=participants`];
  if (g.phase === 'finalized') return ['Results', `${BASE}/${g.id}?tab=standings`];
  return ['Manage', `${BASE}/${g.id}`];
}

function Templates({ open, onClose, games, onDuplicate, busy }) {
  const past = games.filter((g) => g.phase !== 'draft').slice(0, 8);
  return (
    <Modal open={open} onClose={onClose} title="Start from a template" size={640}>
      <div className="hc-stack">
        <ul className="hc-pick">
          {Object.entries(PRESETS).map(([key, p]) => (
            <li key={key}>
              <Link href={`${BASE}/new?preset=${key}`}>
                <strong>{p.label}</strong>
                <span>{p.hint}</span>
                <i className="bi bi-chevron-right" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        {past.length ? (
          <>
            <h3 className="hc-sub-title">Your earlier competitions</h3>
            <p className="hc-muted">
              Copies the settings into a new draft. People, trades, results and invitation links
              stay behind.
            </p>
            <ul className="hc-pick">
              {past.map((g) => (
                <li key={g.id}>
                  <button type="button" disabled={busy} onClick={() => onDuplicate(g)}>
                    <strong>{g.name}</strong>
                    <span>{span(g.trading_starts_at, g.trading_ends_at, g)}</span>
                    <i className="bi bi-copy" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

function RowMenu({ g, onAction }) {
  const live = g.status !== 'draft';
  const over = ['finalized', 'cancelled'].includes(g.phase);
  return (
    <Dropdown
      align="right"
      trigger={
        <span className="ds-act ds-act--secondary ds-act--sm ds-act--icon" title="More actions">
          <i className="bi bi-three-dots" aria-hidden="true" />
          <span className="sr-only">More actions for {g.name}</span>
        </span>
      }
    >
      <MenuItem icon="bi-sliders" onClick={() => onAction('manage', g)}>
        Manage
      </MenuItem>
      {!over && g.phase !== 'ended' ? (
        <MenuItem icon="bi-pencil" onClick={() => onAction('edit', g)}>
          Edit
        </MenuItem>
      ) : null}
      <MenuItem icon="bi-eye" onClick={() => onAction('preview', g)}>
        Preview participant page
      </MenuItem>
      {live ? (
        <MenuItem icon="bi-list-ol" onClick={() => onAction('standings', g)}>
          View standings
        </MenuItem>
      ) : null}
      {live && !over && g.phase !== 'ended' ? (
        <MenuItem icon="bi-person-plus" onClick={() => onAction('invite', g)}>
          Invite people
        </MenuItem>
      ) : null}
      {live && g.join_mode !== 'invite' ? (
        <MenuItem icon="bi-link-45deg" onClick={() => onAction('copy', g)}>
          Copy page link
        </MenuItem>
      ) : null}
      <MenuItem icon="bi-copy" onClick={() => onAction('duplicate', g)}>
        Duplicate as a new draft
      </MenuItem>
      {live ? (
        <MenuItem icon="bi-download" onClick={() => onAction('export', g)}>
          {g.phase === 'finalized' ? 'Export results' : 'Export standings'}
        </MenuItem>
      ) : null}
      {(over || g.phase === 'draft') && !g.cohost ? (
        <>
          <MenuDivider />
          <MenuItem
            icon="bi-archive"
            onClick={() => onAction(g.archived_at ? 'unarchive' : 'archive', g)}
          >
            {g.archived_at ? 'Move out of the archive' : 'Archive'}
          </MenuItem>
        </>
      ) : null}
    </Dropdown>
  );
}

/** Before a first competition: what a running one looks like, on invented people and prices. */
function Example() {
  const [demo, setDemo] = useState(null);
  useEffect(() => {
    api('/api/retail-competitions/demo').then((r) => setDemo(r.ok ? r.data.demo : null));
  }, []);
  if (!demo) return null;
  return (
    <section className="hc-block hc-stack" aria-labelledby="hc-demo-title">
      <div>
        <h2 id="hc-demo-title" className="hc-section-title">
          What a running competition looks like
        </h2>
        <p className="hc-muted">
          {demo.label}. People, trades and dates are invented. {demo.pricesNote}
        </p>
      </div>
      <Leaderboard rows={demo.standings.slice(0, 8)} kind="provisional" tieRules={TIE_RULES} />
    </section>
  );
}

export function HostedCompetitionsList() {
  const router = useRouter();
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [templates, setTemplates] = useState(false);
  const [archive, setArchive] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api('/api/retail-competitions/mine');
    if (r.ok) {
      setState(r.data);
      setError(null);
    } else setError(r.data.error || 'Your competitions could not be loaded.');
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => setPage(0), [filter, q]);

  const canHost = state?.standing?.canHost;
  const games = useMemo(() => state?.games || [], [state]);
  const test = FILTERS.find(([k]) => k === filter)[2];
  const word = q.trim().toLowerCase();
  const rows = games.filter(
    (g) =>
      test(g) && (!word || `${g.name} ${(g.tags || []).join(' ')}`.toLowerCase().includes(word)),
  );
  const count = (key) => games.filter(FILTERS.find(([k]) => k === key)[2]).length;
  const kept = games.filter((g) => !g.archived_at);
  const sum = (k) => kept.reduce((n, g) => n + (g[k] || 0), 0);

  async function duplicate(g) {
    setBusy(true);
    const r = await api(`/api/retail-competitions/${g.id}/duplicate`, { method: 'POST' });
    setBusy(false);
    if (r.ok) router.push(`${BASE}/${r.data.game.id}/edit`);
    else {
      setTemplates(false);
      setMsg({ text: r.data.error || 'The copy could not be made.' });
    }
  }
  async function setStatus(g, action) {
    setBusy(true);
    const r = await api(`/api/retail-competitions/${g.id}/status`, {
      method: 'POST',
      body: { action },
    });
    setBusy(false);
    setArchive(null);
    if (r.ok) load();
    else setMsg({ text: r.data.error });
  }
  async function onAction(action, g) {
    setMsg(null);
    const go = {
      manage: `${BASE}/${g.id}`,
      edit: `${BASE}/${g.id}/edit`,
      standings: `${BASE}/${g.id}?tab=standings`,
      invite: `${BASE}/${g.id}?tab=invitations`,
    }[action];
    if (go) router.push(go);
    else if (action === 'preview') window.open(`/c/${g.slug}`, '_blank', 'noopener');
    else if (action === 'export')
      window.location.assign(
        `/api/retail-competitions/${g.id}/host/export?kind=${g.phase === 'finalized' ? 'results' : 'standings'}`,
      );
    else if (action === 'copy') {
      const ok = await copyText(`${window.location.origin}/c/${g.slug}`);
      setMsg(
        ok
          ? { tone: 'success', text: 'The page link is copied.' }
          : { text: 'The link could not be copied.' },
      );
    } else if (action === 'duplicate') duplicate(g);
    else if (action === 'archive') setArchive(g);
    else if (action === 'unarchive') setStatus(g, 'unarchive');
  }

  if (error)
    return (
      <div className="hc-stack">
        <Alert tone="error">{error}</Alert>
        <ActionButton icon="bi-arrow-clockwise" onClick={load}>
          Try again
        </ActionButton>
      </div>
    );
  if (state && !canHost)
    return (
      <EmptyState
        icon="bi-trophy"
        title={
          state.standing?.enabled === false
            ? 'Hosting is being switched on'
            : 'Hosting is not turned on for your account yet'
        }
        description="Write to partners@ezana.world and we will turn it on. Nothing else about your partner account changes."
      />
    );

  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  return (
    <>
      <div className="hc-bar">
        <h1 className="hc-page-title">Competitions</h1>
        <div className="hc-actions">
          <ActionButton icon="bi-collection" onClick={() => setTemplates(true)}>
            Competition templates
          </ActionButton>
          <ActionButton variant="primary" icon="bi-plus-lg" href={`${BASE}/new`}>
            Create competition
          </ActionButton>
        </div>
      </div>
      <Notice msg={msg} />
      {!state ? (
        <SummaryMetricsSkeleton count={4} label="Loading your figures" />
      ) : (
        <SummaryMetrics label="Your competitions" edges>
          <SummaryMetric label="Active" context="trading now">
            {count('active')}
          </SummaryMetric>
          <SummaryMetric label="Upcoming" context="published, not started">
            {count('upcoming') + count('open')}
          </SummaryMetric>
          <SummaryMetric label="Participants" context="across all competitions">
            {sum('players').toLocaleString('en-US')}
          </SummaryMetric>
          <SummaryMetric
            label="Waiting for approval"
            tone={sum('pending') ? 'warn' : undefined}
            context={sum('pending') ? 'need your decision' : 'nothing to decide'}
          >
            {sum('pending')}
          </SummaryMetric>
        </SummaryMetrics>
      )}

      {!state ? <SkeletonTable rows={5} /> : null}
      {state && !games.length ? (
        <EmptyState
          icon="bi-trophy"
          title="Create your first competition"
          description="Name it, choose the dates and rules, then invite people. It takes about five minutes, and nothing is public until you publish."
          action={
            <>
              <ActionButton variant="primary" icon="bi-plus-lg" href={`${BASE}/new`}>
                Create competition
              </ActionButton>
              <ActionButton href="/partner-dashboard/welcome?replay=1">Take the tour</ActionButton>
            </>
          }
        />
      ) : null}
      {state && !games.length ? <Example /> : null}

      {games.length ? (
        <section className="hc-block" aria-label="All competitions">
          <div className="hc-toolbar">
            <Input
              type="search"
              aria-label="Search your competitions"
              placeholder="Search competitions"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Segmented
              words
              label="Show"
              value={filter}
              onChange={setFilter}
              options={FILTERS.filter(([k]) => k === 'all' || k === filter || count(k)).map(
                ([value, label]) => ({
                  value,
                  label: value === 'all' ? label : `${label} (${count(value)})`,
                }),
              )}
            />
          </div>
          {shown.length ? (
            <div className="hc-table-wrap">
              <Table variant="finance">
                <THead>
                  <TR>
                    <TH>Competition</TH>
                    <TH>Status</TH>
                    <TH>Registration</TH>
                    <TH>Trading</TH>
                    <TH numeric>Participants</TH>
                    <TH>Last activity</TH>
                    <TH>
                      <span className="sr-only">Actions</span>
                    </TH>
                  </TR>
                </THead>
                <TBody>
                  {shown.map((g) => {
                    const [label, href] = primary(g);
                    return (
                      <TR key={g.id}>
                        <TD>
                          <Link
                            href={g.phase === 'draft' ? `${BASE}/${g.id}/edit` : `${BASE}/${g.id}`}
                            className="hc-name-cell"
                          >
                            <Banner url={g.banner_url} name={g.name} className="hc-thumb" />
                            <span>
                              <strong>{g.name}</strong>
                              <span className="hc-muted">
                                {g.cohost
                                  ? 'You are a co-host'
                                  : `${money(g.starting_cash).replace('.00', '')} starting cash`}
                              </span>
                            </span>
                          </Link>
                        </TD>
                        <TD>
                          <Status state={g.phase}>
                            {g.phase === 'ended'
                              ? 'Results pending'
                              : g.phase === 'finalized'
                                ? 'Completed'
                                : g.phase_label}
                          </Status>
                        </TD>
                        <TD>
                          {span(
                            g.registration_starts_at,
                            g.registration_ends_at || g.trading_ends_at,
                            g,
                          )}
                        </TD>
                        <TD>{span(g.trading_starts_at, g.trading_ends_at, g)}</TD>
                        <TD numeric>
                          {g.players}
                          {g.capacity ? ` / ${g.capacity}` : ''}
                          {g.pending ? <div className="hc-muted">{g.pending} waiting</div> : null}
                        </TD>
                        <TD>{when(g.last_activity, false)}</TD>
                        <TD>
                          <div className="hc-row-actions">
                            <ActionButton variant="row" href={href}>
                              {label}
                            </ActionButton>
                            <RowMenu g={g} onAction={onAction} />
                          </div>
                        </TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
            </div>
          ) : (
            <EmptyState
              icon="bi-search"
              title="Nothing here"
              description={
                word ? 'No competition matches your search.' : 'No competition has this status.'
              }
            />
          )}
          <Pager
            page={page}
            count={Math.ceil(rows.length / PAGE)}
            onPage={setPage}
            label="Competition pages"
          />
        </section>
      ) : null}
      {games.length ? (
        <p className="hc-muted">
          New to hosting?{' '}
          <Link href="/partner-dashboard/welcome?replay=1" className="hc-link">
            Take the tour again
          </Link>
        </p>
      ) : null}
      <Templates
        open={templates}
        onClose={() => setTemplates(false)}
        games={games}
        onDuplicate={duplicate}
        busy={busy}
      />
      <Confirm
        open={Boolean(archive)}
        title={`Archive ${archive?.name || ''}?`}
        action="Archive"
        busy={busy}
        onClose={() => setArchive(null)}
        onConfirm={() => setStatus(archive, 'archive')}
      >
        <p className="hc-body">
          It moves out of your list. Nothing is deleted, and you can bring it back at any time.
        </p>
      </Confirm>
    </>
  );
}
