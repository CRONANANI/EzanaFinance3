'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { EXPLANATION_ID, useKeywordPopup } from './EchoKeywordContext';
import { getKeywordById } from '@/lib/echo-keywords';
import { usDatesDeep } from '@/lib/echo-dates';
import { stripVerifyDeep } from '@/lib/echo-sources';
import './echo-explanation.css';

/** A data hue lightened to show on the emerald. Dots only: the text is always bone. */
const onMetal = (color) => (color ? `color-mix(in srgb, ${color} 55%, white)` : 'currentColor');

/** Where the sidebar exists. Same width as the one-column rule in echo-article-layout.css. */
const SIDEBAR_QUERY = '(min-width: 1025px)';

/**
 * The explanation of a highlighted term (Dec 28 2026). One card, whichever term is chosen.
 *
 * With a sidebar, it sits in it, under Contents (#echo-explanation-slot): in the page, at the
 * sidebar's width, so it can cover neither the article nor Contents nor move the text. It
 * stays while the reader reads on, until they close it, press Escape or choose the term again.
 * Without a sidebar it is a sheet at the bottom of the screen, which also closes on a tap
 * outside it.
 *
 * Focus goes to the card when it opens and back to the term when it closes, without scrolling.
 * The shimmer is CSS on a layer of its own, and pauses when the card is off screen.
 */
export function EchoKeywordPopup() {
  const { activeKeywordId, anchorElement, closeKeyword } = useKeywordPopup();
  const cardRef = useRef(null);
  const lastAnchorRef = useRef(null);
  const [slot, setSlot] = useState(null);
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia(SIDEBAR_QUERY);
    const sync = () =>
      setSlot(mq.matches ? document.getElementById('echo-explanation-slot') : null);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!activeKeywordId) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeKeyword();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [activeKeywordId, closeKeyword]);

  /* preventScroll: neither move may pull the page away from the line being read. */
  useEffect(() => {
    if (activeKeywordId) {
      lastAnchorRef.current = anchorElement;
      const raf = requestAnimationFrame(() => cardRef.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(raf);
    }
    lastAnchorRef.current?.focus?.({ preventScroll: true });
    lastAnchorRef.current = null;
    return undefined;
  }, [activeKeywordId, anchorElement]);

  /* The sheet covers part of the article, so a tap on the article closes it. */
  useEffect(() => {
    if (!activeKeywordId || slot) return undefined;
    const onDown = (e) => {
      if (cardRef.current?.contains(e.target) || e.target.closest?.('.ekp-keyword-span')) return;
      closeKeyword();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [activeKeywordId, slot, closeKeyword]);

  useEffect(() => {
    const el = cardRef.current;
    if (!activeKeywordId || !el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [activeKeywordId, slot]);

  const raw = activeKeywordId ? getKeywordById(activeKeywordId) : null;
  if (!raw) return null;
  /* Dates in the definition and "In this article" read month first. */
  const keyword = stripVerifyDeep(usDatesDeep(raw));

  const card = (
    <aside
      ref={cardRef}
      id={EXPLANATION_ID}
      className={`ekp ${slot ? 'ekp--side' : 'ekp--sheet'}${onScreen ? '' : ' is-offscreen'}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="ekp-title"
      tabIndex={-1}
    >
      <span className="ekp-shimmer" aria-hidden="true" />
      <button
        type="button"
        data-native-button
        className="ekp-close"
        onClick={closeKeyword}
        aria-label="Close explanation"
      >
        <i className="bi bi-x-lg" aria-hidden="true" />
      </button>
      <div className="ekp-body" key={activeKeywordId}>
        <div className="ekp-eyebrow">In context</div>
        <h3 className="ekp-title" id="ekp-title">
          {keyword.term}
        </h3>
        <p className="ekp-definition">{keyword.definition}</p>

        <div className="ekp-template">
          <KeywordTemplate template={keyword.template} data={keyword.templateData} />
        </div>

        {keyword.realWorld && (
          <div className="ekp-realworld">
            <div className="ekp-realworld-label">
              <i className="bi bi-lightbulb" /> In this article
            </div>
            <p className="ekp-realworld-text">{keyword.realWorld}</p>
          </div>
        )}

        {keyword.courseId && (
          <Link
            href={`/learning-center/course/${keyword.courseId}`}
            className="ekp-course-link"
            onClick={closeKeyword}
          >
            <div className="ekp-course-icon">
              <i className="bi bi-mortarboard-fill" />
            </div>
            <div className="ekp-course-text">
              <div className="ekp-course-eyebrow">Learning Academy</div>
              <div className="ekp-course-title">{keyword.courseTitle || 'Take the course'}</div>
            </div>
            <i className="bi bi-arrow-right ekp-course-arrow" />
          </Link>
        )}
      </div>
    </aside>
  );
  return slot ? createPortal(card, slot) : card;
}

function KeywordTemplate({ template, data }) {
  if (!data) return null;
  switch (template) {
    case 'timeline':
      return <TimelineTemplate data={data} />;
    case 'comparison':
      return <ComparisonTemplate data={data} />;
    case 'formula':
      return <FormulaTemplate data={data} />;
    case 'schema':
      return <SchemaTemplate data={data} />;
    default:
      return null;
  }
}

function TimelineTemplate({ data }) {
  return (
    <div className="ekp-timeline">
      {data.title && <div className="ekp-template-title">{data.title}</div>}
      <ol className="ekp-timeline-list">
        {data.events.map((event, i) => (
          <li key={i} className="ekp-timeline-event">
            <span className="ekp-timeline-year">{event.year}</span>
            <div className="ekp-timeline-content">
              <div className="ekp-timeline-label">{event.label}</div>
              {event.detail && <div className="ekp-timeline-detail">{event.detail}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function ComparisonTemplate({ data }) {
  return (
    <div className="ekp-comparison">
      {data.title && <div className="ekp-template-title">{data.title}</div>}
      <div className="ekp-comparison-table">
        {data.rows.map((row, i) => (
          <div key={i} className="ekp-comparison-row">
            <div className="ekp-comparison-cell ekp-comparison-label">{row.label}</div>
            {row.cells.map((cell, j) => (
              <div key={j} className="ekp-comparison-cell">
                {data.headers?.[j + 1] ? <span>{data.headers[j + 1]}</span> : null}
                {cell}
              </div>
            ))}
          </div>
        ))}
      </div>
      {data.footnote && <div className="ekp-comparison-footnote">{data.footnote}</div>}
    </div>
  );
}

function FormulaTemplate({ data }) {
  return (
    <div className="ekp-formula">
      <div className="ekp-formula-equation">{data.formula}</div>
      {data.example && (
        <div className="ekp-formula-example">
          <div className="ekp-formula-example-label">{data.example.title}</div>
          <div className="ekp-formula-example-eq">{data.example.substitution}</div>
        </div>
      )}
      {data.tiers && data.tiers.length > 0 && (
        <div className="ekp-formula-tiers">
          {data.tiers.map((tier, i) => (
            <div key={i} className="ekp-formula-tier">
              <span className="ekp-formula-tier-dot" style={{ background: onMetal(tier.color) }} />
              <span className="ekp-formula-tier-label">{tier.label}</span>
              <span className="ekp-formula-tier-value">{tier.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SchemaTemplate({ data }) {
  return (
    <div className="ekp-schema">
      {data.title && <div className="ekp-template-title">{data.title}</div>}
      <div className="ekp-schema-grid">
        {data.nodes.map((node, i) => (
          <div key={i} className="ekp-schema-node">
            <div className="ekp-schema-node-label">
              <span
                className="ekp-schema-dot"
                style={{ background: onMetal(node.color) }}
                aria-hidden="true"
              />
              {node.label}
            </div>
            <div className="ekp-schema-node-items">
              {node.sectors?.map((s, j) => (
                <span key={j} className="ekp-schema-pill">
                  {s}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
