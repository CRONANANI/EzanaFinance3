'use client';

/* Wikipedia attention panel for /datasets/alternative (Consumer Whispers,
   Dec 3 2026). Observed page views only: an incomplete 28-day window shows
   N/A rather than a guessed figure. */
import { useMemo, useState } from 'react';
import { useSonarPageFacts } from '@/components/sonar/companion/SonarCompanionContext';
import { attentionFacts } from '@/lib/sonar/companion/page-findings';
import { attentionChange } from '@/lib/sonar/engine/native-datasets';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import './wikipedia-attention.css';

const num = (v) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const integer = (v) => new Intl.NumberFormat('en-US').format(v);
const pct = (v) => {
  if (v == null) return 'Not comparable';
  const r = Math.round(v * 10) / 10;
  if (r === 0) return '0.0%';
  return `${r > 0 ? '+' : ''}${r.toFixed(1)}%`;
};
const VIEWS = {
  company: {
    tab: 'Company attention',
    eyebrow: 'COMPANY ATTENTION',
    countLabel: 'Companies tracked',
    rankTitle: 'Public companies',
    note: "Views of each publicly traded company's own Wikipedia article.",
  },
  brand: {
    tab: 'Brand & service attention',
    eyebrow: 'BRAND & SERVICE ATTENTION',
    countLabel: 'Brands & services tracked',
    rankTitle: 'Brands & services',
    note: 'Views of product and service articles owned by tracked companies, kept separate from company articles.',
  },
};
const CATEGORY_ORDER = [
  'Technology',
  'Entertainment',
  'Retail',
  'Consumer Brands',
  'Mobility & Travel',
];
const categoryRank = (c) => {
  const i = CATEGORY_ORDER.indexOf(c);
  return i === -1 ? CATEGORY_ORDER.length : i;
};
const sum = (a) => a.reduce((v, p) => v + p.views, 0);
function analysis(topic) {
  const ps = topic.points;
  const latest = ps.at(-1)?.date;
  if (!latest) return null;
  // Periods are calendar days, not a count of observed rows. No filling missing days with zero.
  const day = (d, offset) =>
    new Date(Date.parse(d + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
  const window = (start, end) => ps.filter((p) => p.date >= start && p.date <= end);
  const recent = window(day(latest, -27), latest);
  const prior = window(day(latest, -55), day(latest, -28));
  const ready = recent.length === 28 && prior.length === 28;
  const recentViews = ready ? sum(recent) : null;
  const change = ready && sum(prior) > 0 ? (recentViews / sum(prior) - 1) * 100 : null;
  return { latest, recentViews, change, ready, total: recent.length };
}

function AttentionChart({ points, title }) {
  const data = points.slice(-90);
  if (data.length < 2) return <p className="wa-note">Not enough observations for a chart.</p>;
  const w = 950,
    h = 245,
    pad = { l: 52, r: 22, t: 16, b: 34 };
  const max = Math.max(...data.map((p) => p.views), 1);
  const left = pad.l,
    right = w - pad.r,
    top = pad.t,
    bottom = h - pad.b;
  const x = (i) => left + ((right - left) * i) / Math.max(1, data.length - 1);
  const y = (v) => bottom - ((bottom - top) * v) / max;
  const path = data
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.views).toFixed(1)}`)
    .join(' ');
  const area = `${path} L${right},${bottom} L${left},${bottom} Z`;
  return (
    <div className="wa-chart-scroll">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`${title}: daily Wikipedia article page views, last ${data.length} observations`}
      >
        <defs>
          <linearGradient id="wa-attention-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--emerald)" stopOpacity=".24" />
            <stop offset="1" stopColor="var(--emerald)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <g key={v}>
            <line
              x1={left}
              x2={right}
              y1={y(v * max)}
              y2={y(v * max)}
              stroke="currentColor"
              strokeOpacity=".12"
              strokeDasharray="3 6"
            />
            <text
              x={left - 9}
              y={y(v * max) + 4}
              textAnchor="end"
              fontSize="12"
              fill="currentColor"
              opacity=".65"
            >
              {num(v * max)}
            </text>
          </g>
        ))}
        <path d={area} fill="url(#wa-attention-fill)" />
        <path
          d={path}
          stroke="var(--emerald)"
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {[0, Math.floor((data.length - 1) / 2), data.length - 1].map((i) => (
          <text
            key={i}
            x={x(i)}
            y={h - 8}
            fontSize="12"
            textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
            fill="currentColor"
            opacity=".7"
          >
            {data[i].date}
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function WikipediaAttentionClient({ data, error = false }) {
  const all = useMemo(() => data?.topics || [], [data]);
  useSonarPageFacts(
    useMemo(
      () =>
        attentionFacts(
          all.map((t) => ({
            id: t.id,
            name: t.label,
            /* A product's article is not its owner's revenue. */
            ticker: t.attention_type === 'brand' ? null : t.ticker,
            ...attentionChange(t),
          })),
        ),
      [all],
    ),
  );
  const hasBrands = all.some((t) => t.attention_type === 'brand');
  const [view, setView] = useState('company');
  const [id, setId] = useState(null);
  const [category, setCategory] = useState('All');
  const [filter, setFilter] = useState('');
  const viewInfo = VIEWS[view] || VIEWS.company;
  // Company and brand series are separate entities; one view never mixes them.
  const topics = all.filter((t) => (t.attention_type || 'company') === view);
  const switchView = (next) => {
    setView(next);
    setId(null);
    setCategory('All');
  };
  const categories = [
    'All',
    ...[...new Set(topics.map((t) => t.category))].sort(
      (a, b) => categoryRank(a) - categoryRank(b) || a.localeCompare(b),
    ),
  ];
  const shown = topics.filter(
    (t) =>
      (category === 'All' || t.category === category) &&
      `${t.label} ${t.ticker || ''}`.toLowerCase().includes(filter.toLowerCase()),
  );
  const sorted = [...shown].sort(
    (a, b) => (analysis(b)?.recentViews ?? -1) - (analysis(a)?.recentViews ?? -1),
  );
  const active = sorted.find((t) => t.id === id) || sorted[0];
  const activeStats = active && analysis(active);
  const recentTotal = topics.reduce((v, t) => v + (analysis(t)?.recentViews || 0), 0);
  return (
    <main className="wa-page">
      <h1 className="sr-only">Consumer Attention: Wikipedia Article Views</h1>
      <div className="wa-topline">
        <span>{data?.through ? `Data through ${data.through} UTC` : 'No data received'}</span>
      </div>
      <HubQueryLink dimension="whispers" />
      {hasBrands ? (
        <div className="wa-view" role="group" aria-label="Attention type">
          {Object.entries(VIEWS).map(([key, v]) => (
            <button
              type="button"
              data-native-button
              key={key}
              aria-pressed={view === key}
              className={view === key ? 'active' : ''}
              onClick={() => switchView(key)}
            >
              {v.tab}
            </button>
          ))}
        </div>
      ) : null}
      <p className="wa-view-note">{viewInfo.note}</p>
      <section className="wa-overview" aria-label="Attention overview">
        <div className="wa-metric">
          <span>{viewInfo.countLabel}</span>
          <strong>{integer(topics.length)}</strong>
          <small>Verified Wikipedia articles</small>
        </div>
        <div className="wa-metric">
          <span>28-day article views</span>
          <strong>{topics.some((t) => analysis(t)?.ready) ? num(recentTotal) : 'N/A'}</strong>
          <small>Tracked articles with complete periods</small>
        </div>
        <div className="wa-metric">
          <span>Source</span>
          <strong className="wa-metric-text">Wikipedia</strong>
          <small>English-language article page views</small>
        </div>
        <div className="wa-metric">
          <span>Update frequency</span>
          <strong className="wa-metric-text">Daily</strong>
          <small>Latest complete observed date</small>
        </div>
      </section>
      {error ? (
        <div className="wa-message" role="alert">
          Wikipedia attention data could not be loaded. Please try again later.
        </div>
      ) : !topics.length ? (
        <div className="wa-message">
          No verified Wikipedia articles have been ingested yet. The dataset will show real
          observations once the scheduled feed is connected and article mappings are approved.
        </div>
      ) : (
        <>
          <div className="wa-grid">
            <section className="wa-card wa-main" aria-label="Article attention trend">
              <div className="wa-card-head">
                <div>
                  <span className="wa-eyebrow">{viewInfo.eyebrow}</span>
                  <h2>{active?.label || 'Select an article'}</h2>
                  <p>
                    {active ? `Article: ${active.article_title} · ` : ''}Daily views · English
                    Wikipedia · human-classified user traffic
                  </p>
                </div>
                {active?.ticker && active?.verified_mapping ? (
                  <span className="wa-tag">{active.ticker}</span>
                ) : null}
              </div>
              {active ? (
                <>
                  <div className="wa-main-stats">
                    <strong>
                      {activeStats?.recentViews == null ? 'N/A' : integer(activeStats.recentViews)}
                    </strong>
                    <span>Last 28 complete days</span>
                    <span className={activeStats?.change >= 0 ? 'wa-positive' : 'wa-negative'}>
                      {pct(activeStats?.change)} vs previous 28 days
                    </span>
                  </div>
                  <AttentionChart points={active.points} title={active.label} />
                  <div className="wa-caption">
                    Wikipedia article traffic is an attention proxy; it is not search query volume,
                    customer demand, sales or investment sentiment.
                  </div>
                </>
              ) : null}
            </section>
            <section className="wa-card wa-rank" aria-label="Tracked article ranking">
              <div className="wa-card-head">
                <div>
                  <span className="wa-eyebrow">ATTENTION RANKING</span>
                  <h2>{viewInfo.rankTitle}</h2>
                  <p>Observed views, not company revenue</p>
                </div>
              </div>
              <input
                className="wa-search"
                aria-label="Find tracked article"
                placeholder="Search topic or ticker"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <div className="wa-filter" role="group" aria-label="Filter category">
                {categories.map((c) => (
                  <button
                    type="button"
                    data-native-button
                    aria-pressed={c === category}
                    className={c === category ? 'active' : ''}
                    key={c}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="wa-ranking">
                {sorted.map((topic, i) => {
                  const st = analysis(topic);
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      data-native-button
                      className={`wa-rank-row${active?.id === topic.id ? ' active' : ''}`}
                      onClick={() => setId(topic.id)}
                    >
                      <span className="wa-rank-index">{i + 1}</span>
                      <span className="wa-rank-name">
                        {topic.label}
                        <small>
                          {view === 'brand' && topic.company_name
                            ? `${topic.ticker} · ${topic.company_name}`
                            : topic.ticker || topic.project}
                        </small>
                      </span>
                      <span className="wa-rank-num">
                        {st?.recentViews == null ? 'N/A' : num(st.recentViews)}
                        <small>{pct(st?.change)}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
          <section className="wa-card" aria-label="Coverage and methodology">
            <div className="wa-card-head">
              <div>
                <span className="wa-eyebrow wa-muted">METHOD / COVERAGE</span>
                <h2>What these signals measure</h2>
              </div>
            </div>
            <div className="wa-method">
              <p>
                <strong>Metric:</strong> Daily views of verified articles on en.wikipedia.org,
                all-access and user-classified traffic.
              </p>
              <p>
                <strong>Comparison:</strong> Rolling 28 complete calendar days against the preceding
                28 days. Incomplete windows display unavailable rather than guessed zeros.
              </p>
              <p>
                <strong>Mapping:</strong> A Wikipedia page is not automatically a listed company.
                Ticker links require explicit identity review.
              </p>
              <p>
                <strong>Company vs brand:</strong> Company attention follows the company&apos;s own
                article (for example Netflix, Inc.). Brand and service attention follows a product
                or service article owned by a tracked company (for example Netflix, the streaming
                service). They are separate series and are never combined.
              </p>
              <p>
                <strong>Limitations:</strong> Article views reflect interest or awareness; breaking
                news, events, seasonal attention and media coverage can drive spikes. Page views are
                not unique visitors or search volume.
              </p>
            </div>
          </section>
        </>
      )}
      <footer className="wa-footer">
        Source:{' '}
        <a
          href="https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Wikimedia Analytics API
        </a>{' '}
        (CC0 1.0). Series are ingested on a schedule. Data freshness and source coverage are shown
        above. Additional Consumer Whispers feeds (web traffic, app rankings, retail spending)
        remain separate previews until connected.
      </footer>
    </main>
  );
}
