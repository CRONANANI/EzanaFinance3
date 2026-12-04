'use client';

/**
 * Market Analysis city news drawer (Dec 4 2026).
 *
 * Opens from a financial-centre marker (and from /market-analysis?city=<id>, which is where city
 * news notifications land). Three sections that are never presented as the same geographic
 * evidence: City-specific news, Regional market coverage and Related companies. Every card
 * shows the publisher, the publication time (or GDELT's first-seen time, labelled "first seen"),
 * the topic, the relationship and the reason it was placed here, and links to the original.
 * Nothing is invented: an empty section says so.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RELATIONSHIP_LABELS, TOPIC_LABELS, TOPICS } from '@/lib/city-news/labels';
import { FollowCity } from './FollowCity';
import { useCitySubscriptions } from './useCitySubscriptions';
import { FREQUENCY_LABELS } from '@/lib/city-news/subscriptions';
import './city-news-drawer.css';

const SECTIONS = [
  { key: 'city', title: 'City-specific news' },
  { key: 'regional', title: 'Regional market coverage' },
  { key: 'company', title: 'Related companies' },
];

export function ago(iso, nowMs = Date.now()) {
  if (!iso) return null;
  const m = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

function ArticleRow({ a }) {
  const when = ago(a.time);
  const timeText = when
    ? a.timeKind === 'seen'
      ? `first seen ${when}`
      : when
    : 'time not reported';
  const absolute = a.time ? new Date(a.time).toUTCString() : '';
  return (
    <li className="cnd-item">
      <a className="cnd-item-link" href={a.url} target="_blank" rel="noopener noreferrer">
        <span className="cnd-eyebrow">
          {a.official ? 'Official release' : RELATIONSHIP_LABELS[a.relationship]}
          <span aria-hidden> · </span>
          {TOPIC_LABELS[a.topic] || a.topic}
        </span>
        <span className="cnd-title">{a.title}</span>
        {a.description ? <span className="cnd-desc">{a.description}</span> : null}
        <span className="cnd-src">
          <span>{a.publisher || hostOf(a.url)}</span>
          <span aria-hidden> · </span>
          <time
            dateTime={a.time || undefined}
            title={a.timeKind === 'seen' ? `First indexed by GDELT ${absolute}` : absolute}
          >
            {timeText}
          </time>
          <i className="bi bi-box-arrow-up-right" aria-hidden />
          <span className="sr-only">(opens the publisher in a new tab)</span>
        </span>
        {a.reason ? <span className="cnd-why">{a.reason}</span> : null}
      </a>
    </li>
  );
}

function Skeleton() {
  return (
    <ul className="cnd-list" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="cnd-item cnd-item--skeleton">
          <span className="cnd-skel cnd-skel--eyebrow" />
          <span className="cnd-skel cnd-skel--title" />
          <span className="cnd-skel cnd-skel--src" />
        </li>
      ))}
    </ul>
  );
}

export function CityNewsDrawerView({
  data,
  loading,
  error,
  onRetry,
  topic,
  setTopic,
  onClose,
  cityId,
  nowMs,
  followSlot,
  subscription,
}) {
  const city = data?.city;
  const filtered = useMemo(() => {
    const out = { city: [], regional: [], company: [] };
    for (const s of SECTIONS) {
      const list = data?.sections?.[s.key] || [];
      out[s.key] =
        topic === 'all' ? list : list.filter((a) => (a.topics || [a.topic]).includes(topic));
    }
    return out;
  }, [data, topic]);
  const total = filtered.city.length + filtered.regional.length + filtered.company.length;
  const coverage = data?.coverage;

  return (
    <div
      className="ma-city-panel cnd"
      role="dialog"
      aria-label={city ? `${city.name} market news` : 'City market news'}
    >
      <header className="cnd-head">
        <div className="cnd-id">
          <i className="bi bi-geo-alt cnd-pin" aria-hidden />
          <div className="cnd-id-text">
            <h3 className="cnd-name">{city?.name || '…'}</h3>
            {city ? (
              <span className="cnd-meta">
                {[city.country, city.exchange, city.region].filter(Boolean).join(' · ')}
              </span>
            ) : null}
          </div>
        </div>
        <div className="cnd-actions">
          {followSlot}
          <button
            type="button"
            className="cnd-icon-btn"
            onClick={onClose}
            aria-label="Close city news"
          >
            <i className="bi bi-x-lg" aria-hidden />
          </button>
        </div>
      </header>

      <div className="cnd-body">
        <div className="cnd-stats">
          <div className="cnd-stat">
            <span className="cnd-stat-label">City-specific</span>
            <span className="cnd-stat-value">
              {loading
                ? '…'
                : `${data?.sections?.city?.length || 0} ${data?.sections?.city?.length === 1 ? 'story' : 'stories'}`}
            </span>
          </div>
          <div className="cnd-stat">
            <span className="cnd-stat-label">Coverage</span>
            <span className={`cnd-stat-value${coverage?.stale ? ' cnd-stat-value--warn' : ''}`}>
              {loading
                ? '…'
                : coverage?.updatedAt
                  ? `${coverage.stale ? 'Stale, updated' : 'Updated'} ${ago(coverage.updatedAt, nowMs)}`
                  : 'Not updated yet'}
            </span>
          </div>
        </div>

        {!loading && coverage?.unavailable ? (
          <p className="cnd-alert" role="status">
            News sources are not responding right now. These are the last stored stories.
          </p>
        ) : null}
        {!loading && data?.mode === 'live' ? (
          <p className="cnd-alert" role="status">
            Showing official central-bank releases only while the news store is unavailable.
          </p>
        ) : null}

        <div className="cnd-topics" role="group" aria-label="Filter by topic">
          {['all', ...TOPICS].map((t) => (
            <button
              key={t}
              type="button"
              className={`cnd-topic${topic === t ? ' is-active' : ''}`}
              aria-pressed={topic === t}
              onClick={() => setTopic(t)}
            >
              {t === 'all' ? 'All' : TOPIC_LABELS[t]}
            </button>
          ))}
        </div>

        {error ? (
          <div className="cnd-error-block" role="alert">
            <span>{error}</span>
            <button type="button" className="cnd-text-btn" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : null}

        {SECTIONS.map((s) => {
          const list = filtered[s.key];
          if (!loading && !error && s.key !== 'city' && !list.length) return null;
          return (
            <section key={s.key} className="cnd-section" aria-labelledby={`cnd-${cityId}-${s.key}`}>
              <h4 id={`cnd-${cityId}-${s.key}`} className="cnd-section-title">
                {s.title}
                {!loading && list.length ? <span className="cnd-count">{list.length}</span> : null}
              </h4>
              {loading ? (
                <Skeleton />
              ) : list.length ? (
                <ul className="cnd-list">
                  {list.map((a) => (
                    <ArticleRow key={`${s.key}-${a.id}`} a={a} />
                  ))}
                </ul>
              ) : error ? null : (
                <p className="cnd-empty">
                  {topic === 'all'
                    ? 'No recent financial news found for this city.'
                    : `No recent ${TOPIC_LABELS[topic].toLowerCase()} news found for this city.`}
                  {total > 0 ? ' Regional coverage is below.' : ''}
                </p>
              )}
            </section>
          );
        })}

        {subscription ? (
          <section
            className="cnd-section cnd-subscription"
            aria-label={`Your ${city?.name} subscription`}
          >
            <h4 className="cnd-section-title">
              <i className="bi bi-bell" aria-hidden /> Your {city?.name} news subscription
            </h4>
            <p className="cnd-sub-line">
              {subscription.enabled ? 'Active' : 'Paused'} ·{' '}
              {FREQUENCY_LABELS[subscription.frequency]} ·{' '}
              {(subscription.channels || [])
                .map((c) => (c === 'push' ? 'push' : 'in-app'))
                .join(' and ')}
            </p>
          </section>
        ) : null}

        {data?.sources?.length ? (
          <section className="cnd-section" aria-labelledby={`cnd-${cityId}-pubs`}>
            <h4 id={`cnd-${cityId}-pubs`} className="cnd-section-title">
              Regional publications
            </h4>
            <ul className="cnd-pubs">
              {data.sources.map((p) => (
                <li key={p.url}>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cnd-pub-link"
                  >
                    {p.name} <i className="bi bi-box-arrow-up-right" aria-hidden />
                  </a>
                  {p.focus ? <span className="cnd-pub-focus">{p.focus}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <footer className="cnd-foot">
          <p>
            Headlines link to the original publisher. Placement in a section is classified by Ezana
            from the headline and summary, not a verified location.
          </p>
          {data?.attribution?.length ? (
            <p>
              Sources:{' '}
              {data.attribution.map((s, i) => (
                <span key={s.url}>
                  {i ? ', ' : ''}
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                </span>
              ))}
            </p>
          ) : null}
        </footer>
      </div>
    </div>
  );
}

export function CityNewsDrawer({ cityId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [topic, setTopic] = useState('all');
  const [tick, setTick] = useState(0);
  const subs = useCitySubscriptions({ enabled: false });
  const subscription = subs.list.find((s) => s.city_id === cityId) || null;

  const load = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    setTopic('all');
    fetch(`/api/market-data/city-news?city=${encodeURIComponent(cityId)}`)
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!live) return;
        if (!r.ok || !body) {
          setError(body?.error || 'News is unavailable right now.');
          setData(body);
        } else setData(body);
      })
      .catch(() => live && setError('News is unavailable right now.'))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [cityId, tick]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('.cnd-popover')) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <CityNewsDrawerView
      cityId={cityId}
      data={data}
      loading={loading}
      error={error}
      onRetry={load}
      topic={topic}
      setTopic={setTopic}
      onClose={onClose}
      subscription={subscription}
      followSlot={<FollowCity cityId={cityId} cityName={data?.city?.name || ''} />}
    />
  );
}
