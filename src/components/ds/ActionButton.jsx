'use client';

import Link from 'next/link';
import { cx } from './tokens';
import { Spinner } from './Spinner';

const VARIANTS = {
  primary: 'ds-act--primary',
  secondary: 'ds-act--secondary',
  row: 'ds-act--row',
};

/**
 * The dashboard action button (Dec 27 2026). `primary` is the one filled emerald action in a
 * group, `secondary` is a neutral outline, `row` is the compact emerald outline for a button
 * repeated on every table row. `iconOnly` makes a square button and needs an `aria-label`. Pass `href` for a link, `icon` / `iconEnd` for a Bootstrap Icon.
 */
export function ActionButton({
  variant = 'secondary',
  size,
  href,
  icon,
  iconEnd,
  iconOnly = false,
  loading = false,
  disabled = false,
  className,
  children,
  ...rest
}) {
  const cls = cx(
    'ds-act',
    VARIANTS[variant] || VARIANTS.secondary,
    size === 'sm' && 'ds-act--sm',
    iconOnly && 'ds-act--icon',
    className,
  );
  const body = (
    <>
      {loading ? (
        <Spinner size={13} />
      ) : icon ? (
        <i className={`bi ${icon}`} aria-hidden="true" />
      ) : null}
      {children}
      {iconEnd ? <i className={`bi ${iconEnd}`} aria-hidden="true" /> : null}
    </>
  );
  if (href && !disabled && !loading) {
    return (
      <Link href={href} className={cls} {...rest}>
        {body}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {body}
    </button>
  );
}
