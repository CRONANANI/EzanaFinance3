'use client';

/**
 * Community search: the shared page search over people and posts (five each, from
 * /api/community/search/all, debounced 250ms) and the topic list the page already holds.
 */
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SearchCombo } from '@/components/dashboard/kit';
import { Avatar, TopicMark, VerifiedBadge } from './primitives';
import { relativeTime } from '@/lib/community/redesign';

const NONE = { people: [], posts: [] };

export function CommunitySearch({ onOpenPost, topics = [], onTopic, className }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(NONE);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults(NONE);
      setBusy(false);
      return undefined;
    }
    setBusy(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/community/search/all?q=${encodeURIComponent(term)}`, {
          credentials: 'include',
          signal: ctrl.signal,
        });
        const d = await res.json().catch(() => ({}));
        setResults({ people: d.people || [], posts: d.posts || [] });
      } catch {
        /* aborted or offline: keep the last results */
      } finally {
        setBusy(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const topicHits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return topics
      .map((t, index) => ({ ...t, index }))
      .filter((t) => t.label.toLowerCase().includes(term))
      .slice(0, 5);
  }, [q, topics]);

  return (
    <SearchCombo
      className={className}
      label="Search the community"
      placeholder="Search for people, posts or topics"
      query={q}
      onQuery={setQ}
      busy={busy}
      groups={[
        {
          title: 'Topics',
          items: topicHits.map((t) => ({
            key: `t-${t.slug}`,
            lead: <TopicMark index={t.index} />,
            label: t.label,
            onSelect: () => {
              setQ('');
              onTopic?.(t.slug);
            },
          })),
        },
        {
          title: 'People',
          items: results.people.map((p) => ({
            key: `u-${p.id}`,
            lead: <Avatar src={p.avatar_url} name={p.name} size={28} />,
            label: p.name,
            extra: p.is_partner ? <VerifiedBadge /> : null,
            meta: p.username ? `@${p.username}` : null,
            onSelect: () =>
              router.push(
                p.username
                  ? `/profile/${encodeURIComponent(p.username)}`
                  : `/community/profile/${p.id}`,
              ),
          })),
        },
        {
          title: 'Posts',
          items: results.posts.map((p) => ({
            key: `p-${p.id}`,
            lead: <i className="bi bi-chat" aria-hidden="true" />,
            label: p.title,
            meta: `${p.author} · ${relativeTime(p.created_at)}`,
            onSelect: () => onOpenPost?.(p.id),
          })),
        },
      ]}
    />
  );
}
