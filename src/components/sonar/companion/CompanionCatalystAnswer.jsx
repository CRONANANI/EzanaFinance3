'use client';

/**
 * CompanionCatalystAnswer (Nov 30 2026): the side widget's answer to "why did X rise/fall".
 * A sidebar-native layout, not a compressed dashboard:
 *
 *   A  header: ticker, window, the verified move, the benchmark, one concise answer
 *   B  numbered catalyst cards (expandable): date, strength, observed / market reaction /
 *      interpretation, the sources each claim rests on
 *   C  the shared price chart (SonarTimeSeries) with numbered event markers
 *   D  "What the evidence does not prove" (collapsed)
 *   E  "View N sources" (collapsed), each with provider, date and the claim it supports
 *   F  contextual follow-ups that keep the company in context
 *
 * Every value comes from the catalyst analysis (lib/sonar/catalysts/analysis.js); nothing here
 * computes a figure. Theme tokens only, so it follows the app's light or dark mode.
 */
import { useState } from 'react';
import { AnswerHead, ResearchActions, MainFigure } from '@/components/sonar/answer/AnswerParts';
import { SonarTimeSeries } from '@/components/sonar/charts/SonarTimeSeries';

const pct = (v, d = 2) =>
  Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d)}%` : 'n/a';
const shortDate = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};
const STRENGTH = { Strong: 'is-strong', Moderate: 'is-moderate', Tentative: 'is-tentative' };

/** The closes, read day by day (Jan 2 2027), with each catalyst marked under its own number. */
export function CatalystMiniChart({ series = [], catalysts = [], markers = [], ticker }) {
  if (series.length < 2) return null;
  const at = new Map(catalysts.map((c) => [c.rank, c]));
  return (
    <SonarTimeSeries
      compact
      height={130}
      judged
      unit="US$"
      basis="Daily close"
      label={`${ticker} daily closes`}
      lines={[
        { id: ticker, label: ticker, points: series.map((p) => ({ x: p.date, y: p.close })) },
      ]}
      events={markers.map((m) => ({
        id: `c${m.rank}`,
        n: m.rank,
        title: at.get(m.rank)?.title || `Catalyst ${m.rank}`,
        x: m.date,
        when: shortDate(m.eventDate || m.date),
        text: at.get(m.rank)?.marketReaction || null,
      }))}
    />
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
        catalysts={data.catalysts}
        markers={data.markers}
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
