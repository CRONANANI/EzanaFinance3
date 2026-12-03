'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { usePublishTicker } from '@/components/datasets/ticker-slot';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import { dimensionForPath } from '@/components/datasets/ezanaql-popup/EzanaQLPopup';
import { DatasetTable } from './DatasetTable';

/**
 * DatasetDashboard — the shared composition for every public /datasets
 * dimension page: hero → optional search row (client-side filters the table)
 * → optional highlight/leaderboard callout → primary DatasetTable (with an
 * honest "sample" label) → source attribution → CTA into the app.
 *
 * Each page passes a `config` object; the data lives in co-located
 * `*-sample.js` modules so it is unmistakably static sample data.
 */
export function DatasetDashboard({ config, children }) {
  const {
    title,
    searches = [],
    highlight,
    table,
    tableLink,
    sampleNote,
    source,
    cta,
    onRowClick,
    getRowLabel,
    isRowClickable, // optional: every row interactive, not only awardId rows
    rowClassName, // optional: per-row class (e.g. a searched-country highlight)
    queryHref, // optional: where the EzanaQL row points (default: the hub)
    activeCategory, // taxonomy dimension id, e.g. 'titans' — highlights the nav
    activeItem, // taxonomy item label, e.g. 'Institutional'
    ticker, // optional: { items, onSelect?, ariaLabel? } — omitted → no strip
  } = config;

  const [terms, setTerms] = useState({});

  const filteredRows = useMemo(() => {
    if (!table) return [];
    return table.rows.filter((row) =>
      searches.every((s) => {
        const term = (terms[s.id] || '').trim().toLowerCase();
        if (!term) return true;
        return s.keys.some((k) =>
          String(row[k] ?? '')
            .toLowerCase()
            .includes(term),
        );
      }),
    );
  }, [table, searches, terms]);

  const HighlightIcon = highlight?.icon;
  const pathname = usePathname();
  const queryDimension = activeCategory || dimensionForPath(pathname);

  /* The strip is drawn by the layout chrome, so it and the category bar are one
     green block; this shell only forwards whatever its config supplies. The
     config object is built per page, so its fields are already stable for as
     long as the page is. */
  usePublishTicker({
    items: ticker?.items,
    onSelect: ticker?.onSelect,
    ariaLabel: ticker?.ariaLabel,
  });

  return (
    <div className="dsx-page">
      <div className="dsx-main">
        {/* Dec 3, 2026: no visible eyebrow, title or description (the title stays
            for screen readers); the action row opens EzanaQL in a popup scoped to
            this page's dimension, named by the config or found from the path. */}
        <div className="mkt-hero">
          <h1 className="mkt-h1 sr-only">{title}</h1>
        </div>

        {queryDimension ? <HubQueryLink dimension={queryDimension} href={queryHref} /> : null}

        {searches.length > 0 && (
          <div className="mkt-ds-search-row" role="search">
            {searches.map((s) => {
              const Icon = s.icon;
              return (
                <label key={s.id} className="mkt-ds-search">
                  <span className="mkt-ds-search-label">{s.label}</span>
                  <span className="mkt-ds-search-field ds-search">
                    {Icon ? <Icon size={16} aria-hidden /> : null}
                    <input
                      type="text"
                      className="mkt-ds-input ds-search-input"
                      placeholder={s.placeholder}
                      value={terms[s.id] || ''}
                      onChange={(e) => setTerms((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      aria-label={s.label}
                    />
                  </span>
                </label>
              );
            })}
          </div>
        )}

        {highlight && (
          <div className="mkt-card mkt-ds-highlight">
            <div className="mkt-ds-highlight-head">
              {highlight.badge ? <span className="mkt-ds-badge-new">{highlight.badge}</span> : null}
              <span className="mkt-ds-highlight-title">
                {HighlightIcon ? <HighlightIcon size={18} aria-hidden /> : null}
                {highlight.title}
              </span>
            </div>
            {highlight.desc ? <p className="mkt-ds-highlight-desc">{highlight.desc}</p> : null}
            {highlight.items && !highlight.items.length && highlight.emptyText ? (
              <p className="mkt-ds-sample-note">{highlight.emptyText}</p>
            ) : null}
            {highlight.items?.length ? (
              <ol className="mkt-ds-leader">
                {highlight.items.map((it, i) => {
                  // Opt-in: a `highlight.onItemClick` handler makes each row an
                  // accessible button that opens the shared detail popup. Pages
                  // that don't provide it keep static, non-interactive rows.
                  const clickable = typeof highlight.onItemClick === 'function';
                  return (
                    <li
                      key={it.name ?? i}
                      className={`mkt-ds-leader-row${clickable ? ' mkt-ds-leader-row--clickable' : ''}`}
                      role={clickable ? 'button' : undefined}
                      tabIndex={clickable ? 0 : undefined}
                      aria-label={clickable ? `View details for ${it.name}` : undefined}
                      onClick={clickable ? () => highlight.onItemClick(it) : undefined}
                      onKeyDown={
                        clickable
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                highlight.onItemClick(it);
                              }
                            }
                          : undefined
                      }
                    >
                      <span className="mkt-ds-leader-rank">{i + 1}</span>
                      <span className="mkt-ds-leader-main">
                        <span className="mkt-ds-leader-name">{it.name}</span>
                        {it.meta ? <span className="mkt-ds-leader-meta">{it.meta}</span> : null}
                      </span>
                      <span
                        className={`mkt-ds-leader-value mkt-ds-mono${
                          it.tone === 'pos' ? ' mkt-ds-pos' : it.tone === 'neg' ? ' mkt-ds-neg' : ''
                        }`}
                      >
                        {it.value}
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </div>
        )}

        {/* A page with nothing to tabulate yet (Global Empire Rankings before
            its first load) passes no table and says so in its children. */}
        {table ? (
          <section className="mkt-ds-section" id={table.id || undefined}>
            {table.caption ? <h2 className="mkt-section-title">{table.caption}</h2> : null}
            {sampleNote ? <p className="mkt-ds-sample-note">{sampleNote}</p> : null}
            <DatasetTable
              columns={table.columns}
              rows={filteredRows}
              emptyText={table.rows.length === 0 && table.emptyText ? table.emptyText : undefined}
              onRowClick={onRowClick}
              getRowLabel={getRowLabel}
              isRowClickable={isRowClickable}
              rowClassName={rowClassName}
              ariaLabel={table.ariaLabel}
            />
            {tableLink ? (
              <p className="mkt-ds-table-link">
                <Link href={tableLink.href}>
                  {tableLink.label}
                  <ArrowRight size={15} aria-hidden />
                </Link>
              </p>
            ) : null}
          </section>
        ) : null}

        {children ? <section className="mkt-ds-section">{children}</section> : null}

        {source && (
          <section className="mkt-ds-section">
            <h2 className="mkt-section-title">{source.title || 'How we source it'}</h2>
            <div className="mkt-card">
              {(Array.isArray(source.body) ? source.body : [source.body]).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
            {source.note ? (
              <p className="mkt-ds-sample-note mkt-ds-source-note">{source.note}</p>
            ) : null}
          </section>
        )}

        <div className="mkt-cta-block">
          <Link href={cta?.href || '/auth/login'} className="mkt-cta-btn">
            {cta?.label || 'Explore in the app'}
            <ArrowRight size={18} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
