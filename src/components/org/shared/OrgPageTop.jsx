'use client';

/**
 * The top of every council page that has key figures: one slim toolbar, then one row of figures
 * that can be folded away. docs/EZANA_DESIGN_SYSTEM.md, section 18.
 *
 *   <OrgPageTop page="grades" label="Grade figures" busy={loading} actions={<>…</>}>
 *     <OrgKpi label="Graded members">12/14</OrgKpi>
 *   </OrgPageTop>
 *
 * page      a key from KPI_PAGES (src/lib/org-workspace/prefs.js); the choice is kept for it
 * label     the accessible name of the row of figures
 * busy      figures are loading
 * actions   the page's own controls. `tcc-actions__context` inside it (sample data, scope) goes left
 * alert     what must stay on screen while the figures are folded away: a breach, a warning
 * children  OrgKpi elements
 *
 * Folding the figures away keeps them mounted, so nothing is fetched again.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useKpisEverywhere, useKpisShown } from './useOrgWorkspace';
import './org-workspace.css';

const cx = (...c) => c.filter(Boolean).join(' ');

/** Shows or hides one page's figures. Once a page differs from the rest, its choice can be given to all of them. */
export function OrgKpiToggle({ page, controls }) {
  const [shown, setShown] = useKpisShown(page);
  const [everywhere, setEverywhere] = useKpisEverywhere();
  return (
    <>
      <button
        type="button"
        className="okpi-toggle"
        aria-expanded={shown}
        aria-controls={controls}
        onClick={() => setShown(!shown)}
      >
        <i className={`bi ${shown ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
        {shown ? 'Hide figures' : 'Show figures'}
      </button>
      {shown !== everywhere ? (
        <button type="button" className="okpi-toggle is-all" onClick={() => setEverywhere(shown)}>
          {shown ? 'Show on every page' : 'Hide on every page'}
        </button>
      ) : null}
    </>
  );
}

/**
 * The figures themselves: always one row. Columns are as wide as their words. Where they do not
 * fit, the row (never the page) scrolls sideways, and its edge fades to say so.
 */
export function OrgKpiStrip({ page, label, busy, id, className, children }) {
  const [shown] = useKpisShown(page);
  const ref = useRef(null);
  const [edge, setEdge] = useState({ start: false, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => {
      const start = el.scrollLeft > 1;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdge((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    read();
    el.addEventListener('scroll', read, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', read);
      ro?.disconnect();
    };
  }, []);

  const scrolls = edge.start || edge.end;
  return (
    <div id={id} className={cx('okpi', !shown && 'is-folded', className)}>
      <div className="okpi__clip">
        <div
          ref={ref}
          className="okpi__scroll"
          data-start={edge.start || undefined}
          data-end={edge.end || undefined}
          role={scrolls ? 'group' : undefined}
          aria-label={scrolls ? `${label}, scrolls sideways` : undefined}
          tabIndex={scrolls && shown ? 0 : undefined}
        >
          <div
            className="ds-smetrics okpi__row"
            role="list"
            aria-label={label}
            aria-busy={busy || undefined}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrgPageTop({ page, label, busy, actions, alert, className, children }) {
  const id = useId();
  const [shown] = useKpisShown(page);
  return (
    <div className={cx('otop', className)}>
      <div className="otop__bar">
        <OrgKpiToggle page={page} controls={id} />
        {!shown && alert ? (
          <span className="otop__alert">
            <i className="bi bi-exclamation-triangle" aria-hidden="true" />
            {alert}
          </span>
        ) : null}
        {actions ? <div className="otop__actions">{actions}</div> : null}
      </div>
      <OrgKpiStrip page={page} label={label} busy={busy} id={id}>
        {children}
      </OrgKpiStrip>
    </div>
  );
}

/** The same top while the page loads: the toolbar and, unless folded away, the row of figures. */
export function OrgPageTopSkeleton({ page, count = 5 }) {
  const [shown] = useKpisShown(page);
  return (
    <div className="otop" aria-hidden="true">
      <div className="otop__bar">
        <span className="otop__skel" />
      </div>
      {shown ? (
        <div className="okpi__scroll">
          <div className="ds-smetrics okpi__row">
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className="ds-smetric">
                <span className="ds-smetric__label">
                  <span className="ds-smetric__skel is-label" />
                </span>
                <span className="ds-smetric__skel" />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
