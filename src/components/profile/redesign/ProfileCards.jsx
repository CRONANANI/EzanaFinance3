'use client';

/** The profile's sections. Each reads one real source and says so plainly when it is empty. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ActionButton, AssetLogo } from '@/components/ds';
import { Card, EmptyState, ErrorState, Signed, Skeleton } from '@/components/dashboard/kit';
import { fmtMoney, fmtSignedPct } from '@/lib/dashboard/derive';
import { supabase } from '@/lib/supabase-browser';
import { trackName } from '@/lib/learning/hub-model';
import { TIER_LIST, getTier } from '@/lib/elo-tier-colors';
import s from './profile.module.css';

const words = (v) =>
  v
    ? String(v)
        .replace(/[_-]+/g, ' ')
        .replace(/^./, (c) => c.toUpperCase())
    : null;

/** Only a web address becomes a link; anything else a member typed is shown as words. */
function webLink(raw, base = '') {
  const v = String(raw || '').trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `${base || 'https://'}${v.replace(/^@/, '')}`);
    if (!/^https?:$/.test(u.protocol)) return null;
    return { href: u.href, text: base ? `@${v.replace(/^@|^.*\//g, '')}` : u.hostname };
  } catch {
    return null;
  }
}

export function AboutCard({ profile, isOwn }) {
  const links = [
    ['Website', webLink(profile.website)],
    ['X', webLink(profile.twitter, 'https://x.com/')],
    ['LinkedIn', webLink(profile.linkedin, 'https://www.linkedin.com/in/')],
  ].filter(([, l]) => l);
  const facts = [
    ['Investor type', words(profile.investor_type)],
    ['Experience', words(profile.experience_level)],
  ].filter(([, v]) => v);
  const empty = !profile.bio && !facts.length && !links.length;
  if (empty && !isOwn) return null;
  return (
    <Card
      title="About"
      tools={
        isOwn && !profile.bio ? (
          <ActionButton size="sm" href="/settings">
            Add a bio
          </ActionButton>
        ) : null
      }
    >
      <p className={s.bio}>
        {profile.bio || (isOwn ? 'Tell other members how you invest and what you follow.' : null)}
      </p>
      {facts.length || links.length ? (
        <dl className={s.about}>
          {facts.map(([label, v]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          {links.map(([label, l]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <a href={l.href} target="_blank" rel="noopener noreferrer nofollow ugc">
                  {l.text}
                </a>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Card>
  );
}

export function TopHoldingsCard({ data, loading }) {
  const rows = [...(data?.holdings ?? [])].sort((a, b) => b.value - a.value).slice(0, 5);
  return (
    <Card
      title="Top holdings"
      tools={
        <ActionButton size="sm" href="/home-dashboard">
          View all
        </ActionButton>
      }
    >
      {loading ? (
        <Skeleton rows={5} height={36} />
      ) : rows.length ? (
        <ul className={s.rows}>
          {rows.map((h) => (
            <li key={h.ticker}>
              <Link className={s.row} href={`/company-research?q=${encodeURIComponent(h.ticker)}`}>
                <AssetLogo ticker={h.ticker} size={32} />
                <span className={s.rowMain}>
                  <span className={s.rowTitle}>{h.ticker}</span>
                  {h.company ? <span className={s.rowSub}>{h.company}</span> : null}
                </span>
                <span className={s.rowEnd}>
                  {fmtMoney(h.value)}
                  <small>
                    {h.unrealizedPnlPct == null ? (
                      'N/A'
                    ) : (
                      <Signed value={h.unrealizedPnlPct}>{fmtSignedPct(h.unrealizedPnlPct)}</Signed>
                    )}
                  </small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="bi-briefcase" message="No holdings yet." />
      )}
    </Card>
  );
}

export function LearningCard() {
  const [state, setState] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    fetch('/api/learning/courses')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => live && setState({ status: 'ready', tracks: d.tracks || [] }))
      .catch(() => live && setState({ status: 'error' }));
    return () => {
      live = false;
    };
  }, [attempt]);
  return (
    <Card
      title="Learning"
      tools={
        <ActionButton size="sm" href="/learning-center">
          Continue
        </ActionButton>
      }
    >
      {state.status === 'loading' ? (
        <Skeleton rows={5} height={36} />
      ) : state.status === 'error' ? (
        <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <ul className={s.rows}>
          {state.tracks.map((t) => {
            const { completed, total, pct } = t.summary;
            return (
              <li key={t.id} className={s.row}>
                <span className={s.rowMain}>
                  <span className={s.rowTitle}>{trackName(t.id)}</span>
                  <span className={s.track} aria-hidden="true">
                    <span style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <span className={s.rowEnd}>
                  {completed} / {total}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function PostsCard({ userId, isOwn }) {
  const [state, setState] = useState({ status: 'loading', posts: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    supabase
      .from('community_posts')
      .select('id, title, content, created_at')
      .eq('user_id', userId)
      .is('parent_post_id', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data, error }) => {
        if (live) setState({ status: error ? 'error' : 'ready', posts: data || [] });
      });
    return () => {
      live = false;
    };
  }, [userId, attempt]);
  if (!isOwn && state.status === 'ready' && !state.posts.length) return null;
  return (
    <Card
      title="Recent posts"
      tools={
        isOwn ? (
          <ActionButton size="sm" href="/community">
            Write a post
          </ActionButton>
        ) : null
      }
    >
      {state.status === 'loading' ? (
        <Skeleton rows={3} height={36} />
      ) : state.status === 'error' ? (
        <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
      ) : state.posts.length ? (
        <ul className={s.rows}>
          {state.posts.map((p) => (
            <li key={p.id}>
              <Link className={s.row} href={`/community?post=${encodeURIComponent(p.id)}`}>
                <span className={s.rowMain}>
                  <span className={s.rowTitle}>{p.title || p.content}</span>
                  <span className={s.rowSub}>
                    {new Date(p.created_at).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </span>
                <i className="bi bi-chevron-right" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="bi-chat-square-text" message="You have not posted yet." />
      )}
    </Card>
  );
}

export function RatingCard({ user }) {
  const tier = getTier(user.tier);
  const next = TIER_LIST[TIER_LIST.findIndex((t) => t.key === user.tier) + 1];
  const h = user.ratingHistory || [];
  const [lo, hi] = [Math.min(...h), Math.max(...h)];
  const path =
    h.length > 1
      ? h
          .map((v, i) => {
            const x = (i / (h.length - 1)) * 300;
            const y = 52 - ((v - lo) / (hi - lo || 1)) * 48;
            /* A rating changes only on an event, so the line steps. */
            return i ? `H ${x.toFixed(1)} V ${y.toFixed(1)}` : `M ${x} ${y.toFixed(1)}`;
          })
          .join(' ')
      : null;
  const pct = next
    ? Math.max(0, Math.min(100, ((user.rating - tier.min) / (next.min - tier.min)) * 100))
    : 100;
  return (
    <Card
      title="ELO rating"
      tools={
        <ActionButton size="sm" href="/leaderboard/elo">
          Leaderboard
        </ActionButton>
      }
    >
      <div className={s.rating}>
        <span className={s.ratingValue}>{Number(user.rating || 0).toLocaleString()}</span>
        {user.weeklyDelta ? (
          <Signed value={user.weeklyDelta}>
            {user.weeklyDelta > 0 ? '+' : ''}
            {user.weeklyDelta} this week
          </Signed>
        ) : null}
      </div>
      <span className={s.track} aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </span>
      <p className={s.note}>
        {next
          ? `${Math.max(0, next.min - user.rating).toLocaleString()} to ${next.label}. `
          : 'Top tier. '}
        Peak {Number(user.peak || 0).toLocaleString()}.
      </p>
      {path ? (
        <svg
          className={s.spark}
          viewBox="0 0 300 56"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Rating history, from ${h[0].toLocaleString()} to ${h.at(-1).toLocaleString()}`}
        >
          <path
            d={path}
            fill="none"
            stroke="var(--emerald)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : null}
    </Card>
  );
}

export function NextStepsCard({ steps }) {
  if (!steps.length) return null;
  return (
    <Card title="Ways to improve">
      <ul className={s.rows}>
        {steps.map((q) => (
          <li key={q.key}>
            <Link className={s.row} href={q.ctaHref}>
              <span className={s.rowMain}>
                <span className={s.rowTitle}>{q.title}</span>
                <span className={s.rowSub}>{q.description}</span>
              </span>
              <i className="bi bi-chevron-right" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
