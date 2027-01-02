/**
 * Summary metric (Dec 28 2026): the one compact figure used in a row at the top of a dashboard.
 * Label, value and one line of context, centred, on the page itself. Sizes live
 * in ds.css under "Summary metrics". Rules: docs/EZANA_DESIGN_SYSTEM.md, section 9.
 *
 *   <SummaryMetrics label="Portfolio summary">
 *     <SummaryMetric label="Market value" context="9 holdings">$4.92M</SummaryMetric>
 *   </SummaryMetrics>
 *
 * Four kinds, and no fifth without a reason written in section 9:
 *   standard       the row at the top of a page (the default)
 *   institutional  a council page's one row that folds: OrgPageTop and OrgKpi, which draw this same component
 *   analytical     figures inside a section, a dialog or a research answer: from the left, smaller, as many
 *                  columns as fit. <SummaryMetrics variant="analytical">
 *   featured       the one figure a page is about. <SummaryMetric variant="featured">
 *
 * No hooks and no client code, so server components can use it too.
 */
const cx = (...c) => c.filter(Boolean).join(' ');
const TONES = { pos: 'is-pos', neg: 'is-neg', warn: 'is-warn', muted: 'is-muted' };

/**
 * Equal columns, 24px apart. The row picks its columns from how many metrics it holds.
 * `edges`: the first figure starts on the row's left edge and the last ends on its right one, for a
 * row that sits directly above a table or chart of the same width.
 */
export function SummaryMetrics({
  label,
  busy = false,
  edges = false,
  variant = 'standard',
  className,
  children,
  ...rest
}) {
  return (
    <div
      className={cx(
        'ds-smetrics',
        edges && 'ds-smetrics--edges',
        variant === 'analytical' && 'ds-smetrics--analytical',
        className,
      )}
      role="list"
      aria-label={label}
      aria-busy={busy || undefined}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * label      what the figure is
 * children   the figure, already formatted. A missing one reads N/A (`na`), never zero
 * context    one short line: a count, a basis, a comparison
 * tone       'pos' | 'neg' | 'warn' | 'muted'. The sign is always in the text as well
 * info       an InfoTip beside the label
 * icon       a small Bootstrap Icon before the label (optional)
 * visual     a small chart under the context (the "with chart" variant)
 * full       the exact figure, when the one shown is shortened ($4.92M): read on hover and by a screen reader
 * words      the value is words, not a number, so it is set in the text face
 * loading    a placeholder of the same height
 */
export function SummaryMetric({
  label,
  children,
  context,
  tone,
  info,
  icon,
  visual,
  title,
  full,
  variant = 'standard',
  words = false,
  na = false,
  loading = false,
  className,
  valueClassName,
}) {
  return (
    <div
      className={cx('ds-smetric', variant === 'featured' && 'ds-smetric--featured', className)}
      role="listitem"
      title={title || full}
    >
      <span className="ds-smetric__label">
        {icon ? <i className={cx('bi', icon)} aria-hidden="true" /> : null}
        <span>{label}</span>
        {info || null}
      </span>
      {loading ? (
        <span className="ds-smetric__skel" aria-label="Loading" role="img" />
      ) : (
        <span
          className={cx(
            'ds-smetric__value',
            words && 'is-words',
            TONES[na ? 'muted' : tone],
            valueClassName,
          )}
        >
          {full && full !== children ? (
            <>
              <span aria-hidden="true">{children}</span>
              <span className="ds-sr-only">{full}</span>
            </>
          ) : (
            children
          )}
        </span>
      )}
      {context && !loading ? <span className="ds-smetric__context">{context}</span> : null}
      {visual && !loading ? <span className="ds-smetric__visual">{visual}</span> : null}
    </div>
  );
}

/** A row of placeholders while the figures load. */
export function SummaryMetricsSkeleton({
  count = 4,
  label = 'Loading figures',
  edges = false,
  className,
}) {
  return (
    <div
      className={cx('ds-smetrics', edges && 'ds-smetrics--edges', className)}
      aria-busy="true"
      aria-label={label}
      role="group"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="ds-smetric" aria-hidden="true">
          <span className="ds-smetric__skel is-label" />
          <span className="ds-smetric__skel" />
          <span className="ds-smetric__skel is-label" />
        </div>
      ))}
    </div>
  );
}
