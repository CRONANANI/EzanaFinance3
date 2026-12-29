'use client';

import { cx } from './tokens';

/**
 * Token-styled table. Compose with THead/TBody/TR/TH/TD. `variant="finance"` is the
 * dashboard standard (Dec 27 2026): 52px rows, hairline separators, outer cells flush with
 * the card, no vertical lines.
 */
export function Table({ variant, className, children, ...rest }) {
  return (
    <table
      className={cx('ds-table', variant === 'finance' && 'ds-table--finance', className)}
      {...rest}
    >
      {children}
    </table>
  );
}

export function THead({ children, ...rest }) {
  return <thead {...rest}>{children}</thead>;
}

export function TBody({ children, ...rest }) {
  return <tbody {...rest}>{children}</tbody>;
}

export function TR({ children, ...rest }) {
  return <tr {...rest}>{children}</tr>;
}

/** `numeric` right-aligns and switches to mono/tabular-nums. */
export function TH({ numeric = false, className, children, ...rest }) {
  return (
    <th className={cx(numeric && 'ds-num', className)} {...rest}>
      {children}
    </th>
  );
}

export function TD({ numeric = false, className, children, ...rest }) {
  return (
    <td className={cx(numeric && 'ds-num', className)} {...rest}>
      {children}
    </td>
  );
}
