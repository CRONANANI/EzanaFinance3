'use client';

/**
 * A competition, from its address. Someone who is not in it yet sees what it is and how to join;
 * a participant sees their workspace.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionButton, Alert, SkeletonText } from '@/components/ds';
import { SummaryMetricsSkeleton } from '@/components/ds/SummaryMetric';
import { Segmented } from '@/components/dashboard/kit';
import { useAuth } from '@/components/auth-context';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { api, timeLeft, when } from '@/components/competitions/retail/client';
import { Desk } from '@/components/competitions/retail/Desk';
import { Entry, Recovery } from '@/components/competitions/retail/Entry';
import {
  Facts,
  Faq,
  Hero,
  HostCard,
  HowItWorks,
  registrationLine,
  RulesList,
  Timeline,
} from '@/components/competitions/retail/Landing';
import { Leaderboard } from '@/components/competitions/retail/Leaderboard';
import { Confirm, Notice, Section, Status } from '@/components/competitions/retail/ui';

function Posts({ list }) {
  if (!list.length) return <p className="hc-muted">No announcements yet.</p>;
  return (
    <ul className="hc-posts">
      {list.map((a) => (
        <li key={a.id}>
          <p className="hc-muted">
            {when(a.created_at)}
            {a.kind === 'rule_change'
              ? ' · Change of rules or dates'
              : a.kind === 'reminder'
                ? ' · Reminder'
                : ''}
          </p>
          <p>{a.body}</p>
        </li>
      ))}
    </ul>
  );
}

/** Before joining. */
function LandingPage({ state, reload, slug }) {
  const { game, viewer, announcements } = state;
  const [open, setOpen] = useState(Boolean(viewer.signedIn));
  const entry = useRef(null);
  const p = viewer.participant;
  /* Where this person stands, before the form: their own entry first, then the competition's state. */
  const stop = p
    ? p.status
    : game.phase === 'cancelled'
      ? 'cancelled'
      : ['ended', 'finalized'].includes(game.phase)
        ? 'over'
        : game.phase === 'upcoming'
          ? 'not_open'
          : !game.registrationOpen
            ? 'closed'
            : game.full
              ? 'full'
              : null;
  const label =
    game.joinMode === 'request' && !viewer.invite?.autoApprove ? 'Ask to join' : 'Join competition';

  function join() {
    setOpen(true);
    api(`/api/retail-competitions/by-slug/${encodeURIComponent(slug)}`, {
      method: 'POST',
      body: { event: 'registration_started' },
    });
    requestAnimationFrame(() => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      entry.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      entry.current?.querySelector('input:not([readonly])')?.focus({ preventScroll: true });
    });
  }

  return (
    <div className="hc-landing">
      {viewer.isHost ? (
        <Alert tone="info">
          {game.status === 'draft'
            ? 'Preview of your draft. Only you can see it.'
            : 'You are hosting this competition. This is what participants see.'}{' '}
          <a
            className="hc-link"
            href={`/partner-dashboard/competitions/${game.id}${game.status === 'draft' ? '/edit' : ''}`}
          >
            {game.status === 'draft' ? 'Back to the draft' : 'Manage it'}
          </a>
        </Alert>
      ) : null}
      <Hero game={game}>
        <p className="hc-hero-state">{registrationLine(game)}</p>
        {!stop && !open ? (
          <div className="hc-actions">
            <ActionButton
              variant="primary"
              className="hc-join"
              onClick={join}
              disabled={game.status === 'draft'}
            >
              {label}
            </ActionButton>
            <span className="hc-muted">Free. 18 or older. No real money.</span>
          </div>
        ) : null}
      </Hero>

      {stop || open ? (
        <section ref={entry} id="join" className="hc-entry" aria-label="Registration">
          {stop ? (
            <Recovery
              code={stop}
              game={game}
              slug={slug}
              contactEmail={game.contactEmail}
              signedInAs={viewer.email}
            />
          ) : game.status === 'draft' ? (
            <p className="hc-muted">Registration appears here once you publish.</p>
          ) : (
            <Entry game={game} viewer={viewer} reload={reload} />
          )}
        </section>
      ) : null}

      <Facts game={game} />
      <Section id="how" title="How it works">
        <HowItWorks />
      </Section>
      <Section id="schedule" title="Schedule">
        <Timeline game={game} />
        <p className="hc-muted">Times are in your own time zone.</p>
      </Section>
      {['trading', 'ended', 'finalized'].includes(game.phase) && game.visibility === 'public' ? (
        <Section
          id="standings"
          title={game.phase === 'finalized' ? 'Final standings' : 'Standings'}
        >
          <Leaderboard gameId={game.id} tieRules={TIE_RULES} />
        </Section>
      ) : null}
      <section id="rules" className="hc-block">
        <details className="hc-more">
          <summary>
            All competition rules
            <i className="bi bi-chevron-down" aria-hidden="true" />
          </summary>
          <RulesList game={game} />
        </details>
      </section>
      {announcements.length ? (
        <Section id="news" title="From the host">
          <Posts list={announcements} />
        </Section>
      ) : null}
      <div className="hc-cols-2">
        <Section id="host" title="Your host">
          <HostCard host={game.host} contactEmail={game.contactEmail} />
        </Section>
        <Section id="faq" title="Questions">
          <Faq game={game} />
        </Section>
      </div>
      {!stop && !open && game.status !== 'draft' ? (
        <div className="hc-stickybar">
          <ActionButton variant="primary" className="hc-block-button" onClick={join}>
            {label}
          </ActionButton>
        </div>
      ) : null}
    </div>
  );
}

const TABS = [
  ['desk', 'Portfolio'],
  ['standings', 'Standings'],
  ['news', 'Announcements'],
  ['rules', 'Rules'],
];

/** One line: what is going on now, and until when. */
function Countdown({ game }) {
  const line =
    game.phase === 'practice'
      ? `Practice until ${when(game.tradingStartsAt)}. Then every portfolio starts again.`
      : ['registration', 'upcoming'].includes(game.phase)
        ? `Trading starts in ${timeLeft(game.tradingStartsAt)}, on ${when(game.tradingStartsAt)}.`
        : game.phase === 'trading'
          ? `Ends in ${timeLeft(game.tradingEndsAt) || 'moments'}, on ${when(game.tradingEndsAt)}.`
          : game.phase === 'ended'
            ? 'Trading has ended. The final standings follow once closing prices are confirmed.'
            : game.phase === 'finalized'
              ? 'The results are final.'
              : 'The host cancelled this competition.';
  return <span>{line}</span>;
}

function Workspace({ state, reload }) {
  const { game, viewer, announcements } = state;
  const [tab, setTab] = useState(
    ['ended', 'finalized'].includes(game.phase) ? 'standings' : 'desk',
  );
  const [leave, setLeave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [asked, setAsked] = useState(false);
  const over = ['ended', 'finalized', 'cancelled'].includes(game.phase);

  async function leaveNow() {
    setBusy(true);
    const r = await api(`/api/retail-competitions/${game.id}/leave`, { method: 'POST' });
    setBusy(false);
    setLeave(false);
    if (r.ok) reload();
    else setMsg({ text: r.data.error });
  }
  async function fullAccess() {
    const r = await api(`/api/retail-competitions/${game.id}/full-access`, { method: 'POST' });
    if (r.ok) setAsked(true);
    else setMsg({ text: r.data.error });
  }
  const latest = announcements[0];
  const fresh = latest && Date.now() - Date.parse(latest.created_at) < 7 * 86400000;
  return (
    <div className="hc-workspace">
      <header className="hc-console-head">
        <div className="hc-console-name">
          <h1 className="hc-page-title">{game.name}</h1>
          <p className="hc-muted">
            <Status state={game.phase}>{game.phaseLabel}</Status>
            <Countdown game={game} />
          </p>
        </div>
      </header>
      {fresh && tab !== 'news' ? (
        <button type="button" className="hc-latest" onClick={() => setTab('news')}>
          <i className="bi bi-megaphone" aria-hidden="true" />
          <span>
            <strong>From the host: </strong>
            {latest.body.length > 140 ? `${latest.body.slice(0, 140)}…` : latest.body}
          </span>
        </button>
      ) : null}
      <div className="hc-tabs">
        <Segmented
          words
          tabs="hc-work"
          label="Competition"
          value={tab}
          onChange={setTab}
          options={TABS.map(([value, label]) => ({ value, label }))}
        />
      </div>
      <Notice msg={msg} />
      <div role="tabpanel" id={`hc-work-panel-${tab}`} aria-labelledby={`hc-work-tab-${tab}`}>
        {tab === 'desk' ? <Desk gameId={game.id} /> : null}
        {tab === 'standings' ? (
          <Leaderboard gameId={game.id} tieRules={TIE_RULES} record={game} />
        ) : null}
        {tab === 'news' ? <Posts list={announcements} /> : null}
        {tab === 'rules' ? (
          <div className="hc-stack-lg">
            <RulesList game={game} />
            <Section id="wk-time" title="Schedule">
              <Timeline game={game} />
            </Section>
            <Section id="wk-host" title="Your host">
              <HostCard host={game.host} contactEmail={game.contactEmail} />
            </Section>
            {!over ? (
              <div>
                <ActionButton size="sm" className="hc-danger" onClick={() => setLeave(true)}>
                  Leave this competition
                </ActionButton>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {viewer.competitionOnly ? (
        <aside className="hc-more-ezana">
          <p>
            <strong>Want more than the competition?</strong> Ezana also has company research, market
            data and an AI analyst.{' '}
            {asked || viewer.fullAccessAsked ? (
              'You asked for access. We email you when it is ready.'
            ) : (
              <button type="button" className="hc-inline" onClick={fullAccess}>
                Ask for full access
              </button>
            )}
          </p>
        </aside>
      ) : null}
      <Confirm
        open={leave}
        danger
        busy={busy}
        title="Leave this competition?"
        action="Leave"
        onClose={() => setLeave(false)}
        onConfirm={leaveNow}
      >
        <p className="hc-body">
          You can no longer trade, and you drop out of the ranking. Your open orders are cancelled.
          Only the host can bring you back.
        </p>
      </Confirm>
    </div>
  );
}

export function GameClient({ slug }) {
  const { user } = useAuth() || {};
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const counted = useRef(false);
  const path = `/api/retail-competitions/by-slug/${encodeURIComponent(slug)}`;

  const load = useCallback(async () => {
    const r = await api(path);
    if (r.ok) {
      setState(r.data);
      setError(null);
      /* One visit in the day's count. A link preview runs no script, so it is never counted. */
      if (!counted.current && !r.data.viewer?.isHost && !r.data.viewer?.participant) {
        counted.current = true;
        api(path, { method: 'POST', body: { event: 'landing_view' } });
      }
    } else setError(r.data.code === 'not_found' ? 'not_found' : 'unavailable');
  }, [path]);
  useEffect(() => {
    load();
  }, [load, user?.id]);

  if (error) return <Recovery code={error} slug={slug} onRetry={load} />;
  if (!state)
    return (
      <div className="hc-stack-lg" aria-busy="true">
        <SkeletonText lines={3} />
        <SummaryMetricsSkeleton count={4} label="Loading the competition" />
      </div>
    );
  if (state.locked)
    return (
      <div className="hc-stack-lg">
        <p className="hc-muted">Private competition</p>
        <Recovery
          code={state.code}
          slug={slug}
          sentTo={state.viewer.invite?.sentTo}
          signedInAs={state.viewer.email}
        />
      </div>
    );
  return state.viewer.participant?.status === 'approved' ? (
    <Workspace state={state} reload={load} />
  ) : (
    <LandingPage state={state} reload={load} slug={slug} />
  );
}
