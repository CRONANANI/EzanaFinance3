'use client';

/**
 * CompanionCatalystAnswer (Nov 30 2026): the side widget's answer to "why did X rise/fall".
 * A sidebar-native layout, not a compressed dashboard:
 *
 *   A  header: ticker, window, the verified move, the benchmark, one concise answer
 *   B  numbered catalyst cards (expandable): date, strength, observed / market reaction /
 *      interpretation, the sources each claim rests on
 *   C  a mini price chart with the shared chart system's gradient and numbered event markers
 *   D  "What the evidence does not prove" (collapsed)
 *   E  "View N sources" (collapsed), each with provider, date and the claim it supports
 *   F  contextual follow-ups that keep the company in context
 *
 * Every value comes from the catalyst analysis (lib/sonar/catalysts/analysis.js); nothing here
 * computes a figure. Theme tokens only, so it follows the app's light or dark mode.
 */
import { useId, useState } from 'react';
import { AnswerHead, ResearchActions, MainFigure } from '@/components/sonar/answer/AnswerParts';
import { SONAR_CHART, fillStops, leadColor, toneOf } from '@/lib/sonar/chart-system';

const pct = (v, d = 2) =>
  Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%` : 'n/a';
const shortDate = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};
const STRENGTH = { Strong: 'is-strong', Moderate: 'is-moderate', Tentative: 'is-tentative' };

/** A compact area chart: closes, gradient fill, numbered markers on the reaction sessions. */
export function CatalystMiniChart({ series = [], markers = [], ticker }) {
  const gid = useId().replace(/:/g, '');
  if (series.length < 2) return null;
  const W = 320;
  const H = 120;
  const pad = { t: 14, r: 8, b: 18, l: 8 };
  const closes = series.map((p) => p.close);
  const lo = Math.min(...closes);
  const hi = Math.max(...closes);
  const span = hi - lo || 1;
  const x = (i) => pad.l + (i / (series.length - 1)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - lo) / span) * (H - pad.t - pad.b);
  const line = series
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.close).toFixed(1)}`)
    .join('');
  const area = `${line}L${x(series.length - 1).toFixed(1)},${H - pad.b}L${x(0).toFixed(1)},${H - pad.b}Z`;
  const tone = toneOf(closes[0], closes[closes.length - 1]);
  const stroke = leadColor(tone);
  const idx = new Map(series.map((p, i) => [p.date, i]));
  return (
    <figure className="scc-cat-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${ticker} daily closes ${series[0].date} to ${series[series.length - 1].date}, with ${markers.length} catalyst marker${markers.length === 1 ? '' : 's'}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
            {fillStops(stroke).map((s) => (
              <stop key={s.offset} offset={s.offset} stopColor={s.color} stopOpacity={s.opacity} />
            ))}
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#g${gid})`} />
        <path
          d={line}
          fill="none"
          stroke={stroke}
          strokeWidth={SONAR_CHART.leadStrokeWidth}
          vectorEffect="non-scaling-stroke"
        />
        {markers.map((m) => {
          const i = idx.get(m.date);
          if (i == null) return null;
          const cx = x(i);
          const cy = y(series[i].close);
          return (
            <g key={m.rank} className="scc-cat-marker">
              <line x1={cx} x2={cx} y1={pad.t - 6} y2={H - pad.b} strokeDasharray="2 3" />
              <circle cx={cx} cy={cy} r="7" />
              <text x={cx} y={cy + 3} textAnchor="middle">
                {m.rank}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span>{shortDate(series[0].date)}</span>
        <span>{shortDate(series[series.length - 1].date)}</span>
      </figcaption>
    </figure>
  );
}

function CatalystCard({ c, sources, open, onToggle }) {
  const cited = c.sourceIds.map((id) => sources.find((s) => s.id === id)).filter(Boolean);
  const bodyId = `scc-cat-body-${c.rank}`;
  return (
    <li className={`scc-cat-card${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="scc-cat-head"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
      >
        <span className="scc-cat-num" aria-hidden="true">
          {c.rank}
        </span>
        <span className="scc-cat-title">
          <span className="scc-cat-name">{c.title}</span>
          <span className="scc-cat-meta">
            {shortDate(c.date)} ·{' '}
            {c.abnormal != null ? `${pct(c.abnormal, 1)} vs market` : pct(c.reaction, 1)}
          </span>
        </span>
        <span className={`scc-cat-strength ${STRENGTH[c.strength] || ''}`}>{c.strength}</span>
        <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
      </button>
      {open ? (
        <div id={bodyId} className="scc-cat-body">
          <dl>
            <div>
              <dt>Observed</dt>
              <dd>
                {c.observed.map((o) => (
                  <p key={o}>{o}</p>
                ))}
              </dd>
            </div>
            <div>
              <dt>Market reaction</dt>
              <dd className="is-mono">{c.marketReaction}</dd>
            </div>
            <div>
              <dt>Interpretation</dt>
              <dd>{c.interpretation}</dd>
            </div>
          </dl>
          {cited.length ? (
            <p className="scc-cat-cites">
              {cited.map((s) =>
                s.url ? (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="scc-cat-cite"
                  >
                    {s.provider}
                  </a>
                ) : (
                  <span key={s.id} className="scc-cat-cite">
                    {s.provider}
                  </span>
                ),
              )}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function CompanionCatalystAnswer({ data, onAsk, onOpenFull }) {
  const [open, setOpen] = useState(1);
  if (!data || data.status !== 'ok') return null;
  const up = data.return >= 0;
  /* '3 months' -> '3-month', 'year to date' stays as it is. */
  const label = String(data.window?.label || 'Window').replace(/^(\d+) ([a-z]+?)s?$/i, '$1-$2');
  return (
    <article className="sda scc-cat" aria-label={`${data.ticker} price move catalysts`}>
      <AnswerHead category="Market research" title={`Why ${data.ticker} moved`}>
        {data.stated && !data.stated.agrees ? (
          <p className="sda-coverage" role="note">
            <i className="bi bi-info-circle" aria-hidden="true" />
            <span>{data.stated.note}</span>
          </p>
        ) : null}
      </AnswerHead>
      <MainFigure
        m={{
          label: `${data.ticker}, ${label}`,
          text: pct(data.return),
          tone: up ? 'pos' : 'neg',
          period: `Close ${shortDate(data.window.from)} to close ${shortDate(data.window.to)}`,
          beside: data.benchmark
            ? [{ label: data.benchmark.symbol, text: pct(data.benchmark.return, 1) }]
            : [],
        }}
      />
      {/* The move and its dated events first, the words that explain them after. */}
      <CatalystMiniChart
        series={data.series}
        markers={data.markers.map((m) => ({ rank: m.rank, date: m.date }))}
        ticker={data.ticker}
      />
      <p>{data.answer}</p>

      {data.catalysts.length ? (
        <ol className="scc-cat-list" aria-label="Catalysts">
          {data.catalysts.map((c) => (
            <CatalystCard
              key={c.rank}
              c={c}
              sources={data.sources}
              open={open === c.rank}
              onToggle={() => setOpen((o) => (o === c.rank ? 0 : c.rank))}
            />
          ))}
        </ol>
      ) : (
        <p className="scc-muted">
          {data.marketWide
            ? 'The move tracks the broad market; no company-specific catalyst stands out.'
            : 'No dated event in the record meets the evidence bar for a catalyst.'}
        </p>
      )}

      <details className="scc-cat-fold">
        <summary>What the evidence does not prove</summary>
        <ul>
          {[...data.doesNotProve, ...data.limitations].map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </details>

      <details className="scc-cat-fold">
        <summary>
          View {data.sources.length} source{data.sources.length === 1 ? '' : 's'}
        </summary>
        <ul className="scc-cat-sources">
          {data.sources.map((s) => (
            <li key={s.id}>
              <span className="scc-cat-src-label">
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                ) : (
                  s.label
                )}
              </span>
              <span className="scc-cat-src-meta">
                {s.provider} · {s.date}
                {s.supports ? ` · ${s.supports}` : ''}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <ResearchActions
        actions={data.followUps.map((q) => ({
          id: q,
          icon: 'bi-search',
          title: q,
          text: null,
          question: q,
        }))}
        onAsk={onAsk}
      />
      {onOpenFull ? (
        <button type="button" className="scc-link" onClick={onOpenFull}>
          Open in Full Sonar
        </button>
      ) : null}
    </article>
  );
}

export default CompanionCatalystAnswer;
