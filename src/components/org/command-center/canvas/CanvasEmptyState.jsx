'use client';

/**
 * Empty state for the Command Center canvas, adapted from the Affect UI
 * "Empty State" (clean style): an icon on a soft tile, a title, one line on
 * what will show up here, and the first step. Framed in a quiet drop area, or
 * bare inside a panel. Bootstrap Icons and theme tokens only.
 */
export function CanvasEmptyState({
  title,
  text,
  action,
  icon = 'bi-grid-1x2',
  bare = false,
  tall = false,
  className,
  ...rest
}) {
  return (
    <div
      className={['occ-empty', className].filter(Boolean).join(' ')}
      data-bare={bare || undefined}
      data-tall={tall || undefined}
      {...rest}
    >
      {icon ? (
        <span className="occ-empty__icon" aria-hidden="true">
          <i className={`bi ${icon}`} />
        </span>
      ) : null}
      <p className="occ-empty__title">{title}</p>
      {text ? <p className="occ-empty__text">{text}</p> : null}
      {action ? <div className="occ-empty__action">{action}</div> : null}
    </div>
  );
}

export default CanvasEmptyState;
