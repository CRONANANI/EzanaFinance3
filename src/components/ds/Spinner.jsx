'use client';

import { cx } from './tokens';

/**
 * Spinner (Dec 6 2026): the one indeterminate "working right now" mark in the app.
 * Adapted from the Affect UI clean spinner: a quarter arc turning on a faint ring in a
 * 16x16 viewBox, drawn in currentColor, so it takes the colour of the text beside it.
 * Styles live in ds.css (.ds-spinner), not in an injected tag.
 *
 *   <Spinner />                      14px, silent: the text next to it says what happens
 *   <Spinner size={16} label="Loading data" />   announced as a status
 *   <Spinner size="sm" | "md" | "lg" />          legacy names: 14, 18, 26px
 *
 * Without `label` it is aria-hidden, so many spinners on a page never each announce
 * "Loading". Reduced motion slows the turn rather than stopping it: it is the only sign
 * that work goes on, and the adjacent text carries the meaning.
 */
const NAMED = { xs: 12, sm: 14, md: 18, lg: 26 };

export function spinnerSize(size) {
  if (typeof size === 'number' && Number.isFinite(size) && size > 0) return size;
  if (typeof size === 'string' && NAMED[size]) return NAMED[size];
  return 14;
}

export function Spinner({ size = 14, label, className, ...rest }) {
  const px = spinnerSize(size);
  const a11y = label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg
      {...rest}
      className={cx('ds-spinner', className)}
      viewBox="0 0 16 16"
      width={px}
      height={px}
      focusable="false"
      {...a11y}
    >
      <circle
        cx="8"
        cy="8"
        r="6"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="1.8"
      />
      <path
        d="M8 2a6 6 0 0 1 6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default Spinner;
