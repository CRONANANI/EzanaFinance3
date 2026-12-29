'use client';

/**
 * Community right column (Dec 27 2026):
 *   OverviewCard      Members, Research Builds, Discussions (real counts; a figure that could
 *                     not be read says N/A, never zero)
 *   TrendingCard      the five topics with the most posts in the last 7 days, bars against the
 *                     busiest one shown
 *   EventsCard        the next scheduled community sessions, with a real RSVP (capacity and
 *                     start time checked on the server)
 *   BuildsCard        the three newest Research Builds, from the same feed as the section, so
 *                     only builds the viewer may already see
 *   ContributorsCard  30-day activity ranking, its formula in the info tip
 * Every card loads and fails on its own and shows nothing it cannot back.
 */
import { useState } from 'react';
import Link from 'next/link';
import s from '@/app/(dashboard)/community/community.module.css';
import { ActionButton } from '@/components/ds';
import { Card, InfoTip, Skeleton, k } from '@/components/dashboard/kit';
import { Avatar } from './primitives';
import { useCommunityResource, sendJson } from './useCommunityResource';
import { compactNumber, groupNumber, relativeTime } from '@/lib/community/redesign';
import { sessionDateParts, sessionWhen, SESSION_TYPES } from '@/lib/community/v3';

export function profileHrefFor(p) {
  if (p?.username) return `/profile/${encodeURIComponent(p.username)}`;
  return `/community/profile/${p?.user_id || p?.id}`;
}

function RailCard({ id, icon, title, extra, tools, res, rows = 3, children }) {
  return (
    <Card
      id={id}
      className={s.railCard}
      title={
        <>
          <i className={`bi ${icon}`} aria-hidden="true" />
          {title}
        </>
      }
      titleExtra={extra}
      tools={tools}
    >
      {res.loading ? <Skeleton rows={rows} height={16} gap={14} /> : null}
      {res.error ? (
        <p className={s.cardError} role="alert">
          Couldn&apos;t load this.
          <button type="button" className={s.textAct} onClick={res.reload}>
            Retry
          </button>
        </p>
      ) : null}
      {children}
    </Card>
  );
}

function ViewAll({ href, label }) {
  return (
    <Link href={href} scroll={false} className={k.link} aria-label={label}>
      View all <i className="bi bi-arrow-right" aria-hidden="true" />
    </Link>
  );
}

export function OverviewCard() {
  const res = useCommunityResource('/api/community/overview');
  const d = res.data;
  const cells = [
    { key: 'members', label: 'Members' },
    { key: 'builds', label: 'Research Builds' },
    { key: 'discussions', label: 'Discussions' },
  ];
  return (
    <RailCard
      id="community-overview"
      icon="bi-people"
      title="Community overview"
      res={res}
      rows={2}
    >
      {d ? (
        <dl className={s.overview}>
          {cells.map((c) => (
            <div key={c.key}>
              <dt>{c.label}</dt>
              <dd title={d[c.key] == null ? 'Not available right now' : groupNumber(d[c.key])}>
                {d[c.key] == null ? 'N/A' : compactNumber(d[c.key])}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </RailCard>
  );
}

export function TrendingCard({ onTopic, demo }) {
  const res = useCommunityResource('/api/community/insights?view=trending-topics');
  const rows = (res.data?.rows || []).slice(0, 5);
  const max = Math.max(1, ...rows.map((r) => Number(r.posts) || 0));
  return (
    <RailCard
      id="community-trending"
      icon="bi-graph-up-arrow"
      title="Trending topics"
      tools={
        <>
          {demo && rows.length ? <span className={s.sampleTag}>Sample</span> : null}
          <span className={k.note}>Posts, 7 days</span>
        </>
      }
      res={res}
      rows={5}
    >
      {res.data && !rows.length ? <p className={s.empty}>No topic activity this week.</p> : null}
      {rows.length ? (
        <ol className={s.list}>
          {rows.map((r, i) => (
            <li key={r.slug}>
              <button
                type="button"
                className={s.trendRow}
                title={`${r.label}: ${groupNumber(r.posts)} posts in the last 7 days`}
                onClick={() => onTopic?.(r.slug)}
              >
                <span className={s.rank}>{i + 1}</span>
                <span>{r.label}</span>
                <span className={s.bar} aria-hidden="true">
                  <span style={{ width: `${Math.round(((Number(r.posts) || 0) / max) * 100)}%` }} />
                </span>
                <span className={s.figure}>{groupNumber(r.posts)}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </RailCard>
  );
}

/** One session row; also used by the Events tab. */
export function SessionRow({ session, onChanged, wide = false }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState(session.my_rsvp);
  const [count, setCount] = useState(session.rsvp_count);
  const { month, day } = sessionDateParts(session.starts_at, session.timezone);
  const started = Date.parse(session.starts_at) <= Date.now();
  const full = session.capacity != null && count >= session.capacity && !mine;
  const cancelled = session.status === 'cancelled';

  const toggle = async () => {
    setBusy(true);
    setErr('');
    try {
      const d = await sendJson('/api/community/sessions', {
        body: { session_id: session.id, going: !mine },
      });
      setMine(Boolean(d.going));
      setCount(d.rsvp_count);
      onChanged?.();
    } catch (e) {
      setErr(e.message || 'That did not save.');
    } finally {
      setBusy(false);
    }
  };

  let action = null;
  if (cancelled) action = <span className={s.cv3Tag}>Cancelled</span>;
  else if (started) action = <span className={s.cv3Tag}>Started</span>;
  else if (full) action = <span className={s.cv3Tag}>Full</span>;
  else
    action = (
      <ActionButton
        size="sm"
        icon={mine ? 'bi-check-lg' : undefined}
        loading={busy}
        onClick={toggle}
        aria-pressed={Boolean(mine)}
        aria-label={`${mine ? 'Cancel registration for' : 'Register for'} ${session.title}`}
      >
        {mine ? 'Going' : 'Register'}
      </ActionButton>
    );

  return (
    <div className={`${s.cv3Session} ${wide ? s.cv3SessionWide : ''}`}>
      <div className={s.cv3DateBlock} aria-hidden="true">
        <span>{month}</span>
        <strong className={s.num}>{day}</strong>
      </div>
      <div className={s.cv3SessionBody}>
        <p className={s.cv3SessionTitle} title={session.title}>
          {session.title}
        </p>
        <p className={s.cv3SessionMeta}>
          <time dateTime={session.starts_at}>
            {sessionWhen(session.starts_at, session.timezone)}
          </time>
        </p>
        <p className={s.cv3SessionMeta}>
          {SESSION_TYPES[session.session_type] || 'Session'}
          {session.capacity != null
            ? ` · ${count} of ${session.capacity} places`
            : count
              ? ` · ${count} going`
              : ''}
        </p>
        {wide && session.description ? (
          <p className={s.cv3SessionDesc}>{session.description}</p>
        ) : null}
        {mine && session.join_url ? (
          <a className={k.link} href={session.join_url} target="_blank" rel="noopener noreferrer">
            Join link <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
          </a>
        ) : null}
        {err ? (
          <p className={s.formError} role="alert">
            {err}
          </p>
        ) : null}
      </div>
      <div className={s.cv3SessionAction}>{action}</div>
    </div>
  );
}

export function EventsCard({ viewAllHref }) {
  const res = useCommunityResource('/api/community/sessions?scope=upcoming&limit=3');
  const rows = res.data?.rows || [];
  return (
    <RailCard
      id="community-events"
      icon="bi-calendar3"
      title="Upcoming events"
      tools={<ViewAll href={viewAllHref} label="View all events" />}
      res={res}
      rows={2}
    >
      {res.data && !rows.length ? (
        <p className={s.empty}>
          No upcoming events scheduled.
          <span>New events will appear here.</span>
        </p>
      ) : null}
      {rows.length ? (
        <ul className={s.list}>
          {rows.map((r) => (
            <li key={r.id}>
              <SessionRow session={r} />
            </li>
          ))}
        </ul>
      ) : null}
    </RailCard>
  );
}

/** A build opens its public share page; without one, its discussion. */
export function BuildsCard({ viewAllHref, postHref, refreshKey }) {
  const res = useCommunityResource(
    `/api/community/feed?sort=recent&builds=1&limit=3${refreshKey ? `&r=${refreshKey}` : ''}`,
    { refetchOnFocus: false },
  );
  const rows = (res.data?.posts || []).slice(0, 3);
  return (
    <RailCard
      id="community-builds"
      icon="bi-bar-chart-line"
      title="Recent research builds"
      tools={<ViewAll href={viewAllHref} label="View all research builds" />}
      res={res}
      rows={3}
    >
      {res.data && !rows.length ? (
        <p className={s.empty}>
          No research builds published yet.
          <span>Builds that members share will appear here.</span>
        </p>
      ) : null}
      {rows.length ? (
        <ul className={s.list}>
          {rows.map((p) => {
            const kind = [p.attachment?.depth, p.attachment?.ticker].filter(Boolean).join(', ');
            return (
              <li key={p.id}>
                <Link href={p.attachment?.url || postHref(p.id)} className={s.buildRow}>
                  <span className={s.tile} aria-hidden="true">
                    <i className="bi bi-bar-chart-line" />
                  </span>
                  <span className={s.buildText}>
                    <strong>{p.title || p.attachment?.title || 'Research build'}</strong>
                    {p.excerpt ? <span className={s.buildSub}>{p.excerpt}</span> : null}
                    <span className={s.cv3Note}>
                      {p.author?.name || 'Member'}, {relativeTime(p.created_at)}
                      {kind ? `. ${kind}` : ''}
                    </span>
                  </span>
                  <i className="bi bi-chevron-right" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </RailCard>
  );
}

export function ContributorsCard() {
  const res = useCommunityResource('/api/community/contributors?days=30&limit=5', {
    refetchOnFocus: false,
  });
  const rows = res.data?.rows || [];
  return (
    <RailCard
      id="community-contributors"
      icon="bi-award"
      title="Top contributors"
      extra={
        <InfoTip
          label="the activity score"
          text="Activity score: 3 per post (up to 5 a day), 1 per reply (up to 10 a day), 1 per other member who engaged. Self-engagement is excluded."
        />
      }
      tools={<span className={k.note}>Score, 30 days</span>}
      res={res}
      rows={5}
    >
      {res.data && !rows.length ? (
        <p className={s.empty}>
          {res.data.unavailable ? 'Rankings are not live yet.' : 'No activity in the last 30 days.'}
        </p>
      ) : null}
      {rows.length ? (
        <ol className={s.list}>
          {rows.map((r) => (
            <li key={r.user_id}>
              <Link
                href={profileHrefFor(r)}
                className={s.contribRow}
                title={`${r.posts} posts, ${r.replies} replies, ${r.engaged} members engaged`}
              >
                <span className={s.rank}>{r.rank}</span>
                <Avatar src={r.avatar_url} name={r.name} size={28} />
                <span className={s.ellipsis}>{r.name || r.username || 'Member'}</span>
                <span className={s.figure}>{groupNumber(r.score)}</span>
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
    </RailCard>
  );
}
