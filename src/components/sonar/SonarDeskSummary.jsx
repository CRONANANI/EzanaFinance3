'use client';

/**
 * SonarDeskSummary (Sonar research workspace, Nov 13 2026): the one answer card every Sonar
 * board opens with (the ping board, the country board, the research board), so the three
 * stay identical. Each board feeds it its own answer; nothing here invents a field.
 *
 *   header   icon tile, "Desk summary", "Data as of" when the data has its own date, and
 *            `actions` (Save, Share and More) in a compact area on the same row.
 *   body     one full-width column (Dec 13 2026): the notice, the headline, the summary
 *            (citation markers jump to the sources), a short Key takeaways list (two or more,
 *            else none), anything the board keeps under it, then Market Context for one
 *            listed company.
 *   footer   the board's own actions (deep research, remaining pings).
 *   evidence the "Evidence & sources (N)" control sits in the header (Dec 14 2026; N is the
 *            deduplicated count the board passes). It opens the evidence list on demand,
 *            under the card; "View all sources" jumps to the full section. With no sources
 *            the header says so in one line.
 *
 * Dec 13 2026 (universal Desk Summary): the persistent right-hand evidence column (32% of
 * the card) is gone on every viewport, so the headline and the summary span the card. Also
 * exports the suggested follow-ups row and the loading
 * skeleton. Styles: sonar-desk-summary.css (sds-).
 */

import { useId, useState } from 'react';
import dynamic from 'next/dynamic';
import { VisuallyHidden } from '@/components/ds';
import { splitCitations } from '@/lib/sonar/ping-board';
import { dayLabel, takeawayStatus } from '@/lib/sonar/desk-summary';
import './sonar-desk-summary.css';

/* Below the headline: loaded on demand, its height reserved by .sds-mc-slot. */
const SonarMarketContext = dynamic(() => import('./SonarMarketContext'), {
  ssr: false,
  loading: () => <div className="sds-mc-wait" aria-hidden="true" />,
});

/** Citation markers as small links to the sources section. */
export function Cited({ text }) {
  return splitCitations(text).map((p, i) =>
    p.cite ? (
      <a key={i} className="sds-cite" href="#sa-sources" aria-label={`Source ${p.cite}`}>
        {p.cite}
      </a>
    ) : (
      <span key={i}>{p.text}</span>
    ),
  );
}

function scrollToSources(e) {
  const el = typeof document !== 'undefined' ? document.getElementById('sa-sources') : null;
  if (!el) return;
  e.preventDefault();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

function Takeaways({ items }) {
  const id = useId();
  if (!items || items.length < 2) return null;
  return (
    <section className="sds-card sds-card--takeaways" aria-labelledby={id}>
      <h3 id={id} className="sds-label">
        <i className="bi bi-lightbulb" aria-hidden="true" />
        Key takeaways
      </h3>
      <ul className="sds-takeaways">
        {items.map((t, i) => (
          <li key={i} data-status={takeawayStatus(t)}>
            <Cited text={t} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SourceList({ rows }) {
  return (
    <ul className="sds-sources">
      {rows.map((r) => {
        const inner = (
          <>
            <span
              className={`sds-src-tile source-badge source-badge--${r.type || 'ezana'}`}
              aria-hidden="true"
            >
              {r.initial}
            </span>
            <span className="sds-src-text">
              <span className="sds-src-name">{r.name}</span>
              {r.descriptor ? <span className="sds-src-desc">{r.descriptor}</span> : null}
            </span>
            {r.date ? <span className="sds-src-date">{r.date}</span> : null}
            {r.href && r.external ? (
              <i className="bi bi-box-arrow-up-right sds-src-out" aria-hidden="true" />
            ) : null}
          </>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <a
                className="sds-src"
                href={r.href}
                {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {inner}
                {r.external ? <VisuallyHidden> (opens in a new tab)</VisuallyHidden> : null}
              </a>
            ) : (
              <span className="sds-src">{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* Dec 13 2026: evidence on demand. A compact control in the footer with the true count; the
   list opens under the footer (no reserved column), and "View all sources" jumps to the
   full Evidence and sources section. With nothing cited the control is a plain statement. */
function EvidenceControl({ rows, count, open, onToggle, panelId }) {
  if (!count)
    return (
      <span className="sds-ev sds-ev--none">
        <i className="bi bi-journal-x" aria-hidden="true" />
        No supporting source was returned for this answer
      </span>
    );
  if (!rows.length)
    return (
      <a className="sds-ev" href="#sa-sources" onClick={scrollToSources}>
        <i className="bi bi-journal-text" aria-hidden="true" />
        Evidence &amp; sources <span className="sds-count">({count})</span>
      </a>
    );
  return (
    <button
      type="button"
      className="sds-ev"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
    >
      <i className="bi bi-journal-text" aria-hidden="true" />
      Evidence &amp; sources <span className="sds-count">({count})</span>
      <i className={`bi bi-chevron-${open ? 'up' : 'down'} sds-ev-caret`} aria-hidden="true" />
    </button>
  );
}

/**
 * mode        'quick' | 'standard' | 'deep'
 * answeredAt  ISO timestamp the answer was produced (never the render time)
 * dataAsOf    the data's own as-of date (YYYY-MM-DD), shown apart from answeredAt
 * meta        extra meta items (strings), e.g. the research controls a run used
 * actions     slot for Save, Share and More
 * subhead     a line above the headline (a company's identity, "Follow-up to: ...")
 * notice      the "showing results for" notice
 * headline    the answer's headline; `question` titles the card when there is none
 * summary     paragraphs (strings, citations rendered) ...
 * body        ... or the host's own rendered paragraphs (an older answer's fallback)
 * more        paragraphs kept behind "More from the brief"
 * after       anything the board keeps under the summary (limits, a details block)
 * footer      the board's actions row (deep research, charts link, remaining pings)
 * takeaways   strings; fewer than two renders no card
 * sources     rows from deskSourceRows(); sourceCount the true (deduplicated) total
 * market      { symbol, benchmark: { symbol, label } } for one listed company, else null
 */
export function SonarDeskSummary({
  mode = 'quick',
  answeredAt = null,
  dataAsOf = null,
  meta = [],
  actions = null,
  subhead = null,
  notice = null,
  headline = null,
  question = null,
  leadFirst = false,
  summary = [],
  body = null,
  more = [],
  after = null,
  footer = null,
  takeaways = [],
  sources = [],
  sourceCount = 0,
  market = null,
  eyebrow = null,
  keyTakeaway = null,
}) {
  const id = useId();
  const panelId = useId();
  const [evOpen, setEvOpen] = useState(false);
  const asOf = dayLabel(dataAsOf);
  const title = headline || question || 'Research answer';
  return (
    <article className="sds" aria-labelledby={id}>
      {/* Dec 13 2026 (universal Desk Summary): one full-width column. Header row (label,
          data date, Save / Share / More), then the headline, the summary and the takeaways
          across the whole card, then a compact footer with the evidence control and the
          board's actions. Evidence opens on demand; no column is reserved for it. */}
      <div className="sds-body">
        <header className="sds-head">
          <span className="sds-tile" aria-hidden="true">
            <i className="bi bi-broadcast" />
          </span>
          {/* Dec 14 2026: the research classification (for example "Industry research ·
              Apparel and textiles") replaces the generic label when the board has one. */}
          <span className="sds-eyebrow">
            {eyebrow || 'Desk summary'}
            {eyebrow ? <span className="sxb-sr"> (desk summary)</span> : null}
          </span>
          {/* Nov 21: no "Quick ping, date, pings left" line on any answer. Dec 14 2026: the
              evidence control sits in the header beside the date and the actions. */}
          <div className="sds-meta">
            {asOf ? (
              <span className="sds-asof">{eyebrow ? asOf : `Data as of ${asOf}`}</span>
            ) : null}
            <EvidenceControl
              rows={sources}
              count={sourceCount}
              open={evOpen}
              onToggle={() => setEvOpen((v) => !v)}
              panelId={panelId}
            />
          </div>
        </header>
        {actions ? <div className="sds-actions">{actions}</div> : null}
        <div className="sds-main">
          {notice}
          {subhead ? <div className="sds-subhead">{subhead}</div> : null}
          <h2 id={id} className={`sds-headline${headline ? '' : ' sds-headline--q'}`}>
            {title}
          </h2>
          {body ||
            (summary.length ? (
              <div className="sds-summary">
                {summary.map((p, i) => (
                  <p key={i} className={leadFirst && i === 0 ? 'sds-lead' : undefined}>
                    <Cited text={p} />
                  </p>
                ))}
              </div>
            ) : null)}
          {more.length ? (
            <details className="sds-more">
              <summary>More from the brief</summary>
              {more.map((p, i) => (
                <p key={i}>
                  <Cited text={p} />
                </p>
              ))}
            </details>
          ) : null}
          {keyTakeaway ? (
            <p className="sds-keytake">
              <span>Key takeaway:</span> {keyTakeaway}
            </p>
          ) : null}
          {after}
          <Takeaways items={takeaways} />
          {market?.symbol ? (
            <div className="sds-mc-slot">
              <SonarMarketContext symbol={market.symbol} benchmark={market.benchmark} />
            </div>
          ) : null}
        </div>
        {footer ? (
          <div className="sds-foot">
            <div className="sds-footer">{footer}</div>
          </div>
        ) : null}
        {sourceCount && sources.length ? (
          <section
            id={panelId}
            className="sds-evpanel"
            hidden={!evOpen}
            aria-label="Evidence and sources"
          >
            <SourceList rows={sources} />
            <a className="sds-all" href="#sa-sources" onClick={scrollToSources}>
              {sourceCount > sources.length
                ? `View all ${sourceCount} sources`
                : 'Go to Evidence and sources'}
              <i className="bi bi-arrow-down-short" aria-hidden="true" />
            </a>
          </section>
        ) : null}
      </div>
    </article>
  );
}

/**
 * Suggested follow-ups (Nov 21, was "Explore related questions"): up to three follow-on
 * questions, directly under the query bar on every Sonar answer. Choosing one runs it
 * through the host's own ping path (auth, quota and research controls unchanged). Nothing
 * to show: nothing rendered.
 */
export function SonarRelatedQuestions({ questions = [], onAsk = null }) {
  const id = useId();
  const list = (Array.isArray(questions) ? questions : []).filter(Boolean).slice(0, 3);
  if (!list.length || typeof onAsk !== 'function') return null;
  const ask = (q) => {
    if (typeof window !== 'undefined') {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    }
    onAsk(q);
  };
  return (
    <section className="sds-related" aria-labelledby={id}>
      {/* Nov 21: no visible label or icon; the row is named for screen readers. */}
      <VisuallyHidden as="h2" id={id}>
        Suggested follow-ups
      </VisuallyHidden>
      <ul className="sds-related-row">
        {list.map((q) => (
          <li key={q}>
            <button type="button" className="sds-related-q" onClick={() => ask(q)}>
              <span className="sds-related-text">{q}</span>
              <i className="bi bi-arrow-right sds-related-go" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The card's loading state, shaped like the full-width card: header, headline, three lines
 * of summary and the footer row (Dec 13 2026: no evidence column). */
export function SonarDeskSummarySkeleton() {
  return (
    <div className="sds sds--wait" role="status" aria-label="Loading the answer">
      <div className="sds-body">
        <div className="sds-head">
          <span className="sds-tile" aria-hidden="true" />
          <span className="sds-bone sds-bone--eyebrow" />
        </div>
        <div className="sds-main">
          <span className="sds-bone sds-bone--headline" />
          <span className="sds-bone sds-bone--line" />
          <span className="sds-bone sds-bone--line" />
          <span className="sds-bone sds-bone--line sds-bone--short" />
        </div>
        <div className="sds-foot">
          <span className="sds-bone sds-bone--control" />
          <span className="sds-bone sds-bone--control sds-bone--narrow" />
        </div>
      </div>
    </div>
  );
}

export default SonarDeskSummary;
