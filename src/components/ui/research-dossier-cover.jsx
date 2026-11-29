'use client';

/**
 * The front of a Research Dossier: what the folder contains, before it opens.
 *
 * Hierarchy: desk or sector (top), dossier title and subject (middle), a
 * numbered contents manifest, then status, deliverable count and the desk
 * (bottom). Built from coverModel() in src/lib/org-dossiers-model.js, so the
 * cover, the contents panel and the detail view list the same items in the
 * same saved order.
 *
 * Used inside the interactive ResearchDossierFolder and on its own as the
 * static thumbnail in lists (variant="thumb"), where nothing animates.
 */

export function DossierCoverFace({ cover, variant = 'folder', onShowAll }) {
  if (!cover) return null;
  const tone = cover.status?.tone || 'muted';
  return (
    <div className={`rdc-face rdc-face--${variant}`}>
      <div className="rdc-top">
        <p className="rdc-eyebrow">{cover.eyebrow}</p>
        {cover.tickers?.length ? (
          <p className="rdc-tickers">
            {cover.tickers.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </p>
        ) : null}
      </div>

      <div className="rdc-mid">
        <h3 className="rdc-title">{cover.title}</h3>
        {cover.subtitle ? <p className="rdc-sub">{cover.subtitle}</p> : null}
      </div>

      <div className="rdc-contents">
        <p className="rdc-label">Contents</p>
        {cover.empty ? (
          <p className="rdc-emptyline">No deliverables yet</p>
        ) : (
          <ol className="rdc-list">
            {cover.items.map((it) => (
              <li key={it.id} className={it.restricted ? 'is-restricted' : undefined}>
                <span className="rdc-n">{it.n}</span>
                <span className="rdc-item">
                  {it.restricted ? (
                    <>
                      <i className="bi bi-lock" aria-hidden="true" /> {it.label}
                    </>
                  ) : (
                    it.label
                  )}
                </span>
              </li>
            ))}
          </ol>
        )}
        {cover.more > 0 ? (
          onShowAll ? (
            <button
              type="button"
              className="rdc-more"
              onClick={(e) => {
                e.stopPropagation();
                onShowAll();
              }}
            >
              +{cover.more} more
            </button>
          ) : (
            <p className="rdc-more">+{cover.more} more</p>
          )
        ) : null}
      </div>

      <div className="rdc-foot">
        <div className="rdc-foot__row">
          <span className="rdc-count">{cover.countLabel}</span>
          <span className={`rdc-status rdc-status--${tone}`}>{cover.status?.label}</span>
        </div>
        <div className="rdc-foot__row rdc-foot__row--meta">
          <span>{cover.desk || 'Research Dossier'}</span>
          <span className="rdc-mark">
            EZANA{cover.revisionLabel ? ` · ${cover.revisionLabel}` : ''}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Static folder thumbnail for lists and the Command Center: the cover face on
 * a frosted card with a spine and a clip. Pure CSS, no animation loop.
 */
export function DossierCoverThumb({ cover, size = 'md', className = '' }) {
  return (
    <div className={`rdc-thumb rdc-thumb--${size} ${className}`.trim()} aria-hidden="true">
      <span className="rdc-thumb__back" />
      <span className="rdc-thumb__paper" />
      <span className="rdc-thumb__cover">
        <DossierCoverFace cover={cover} variant="thumb" />
      </span>
      <span className="rdc-thumb__spine" />
      <span className="rdc-thumb__clip" />
    </div>
  );
}

export default DossierCoverFace;
