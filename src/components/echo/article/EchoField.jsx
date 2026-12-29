'use client';

import { forwardRef, useState } from 'react';

/**
 * The text field in Echo's newsletter and response forms. At rest it is transparent with no
 * outline: its label and placeholder say what it is. Focus draws a steady emerald ring. Once
 * the reader types, the ring breathes until they leave the field, which clears it and keeps
 * what they wrote. The ring is a shadow, so the field never changes size. Styles:
 * echo-editorial.css, "Fields".
 */
export const EchoField = forwardRef(function EchoField(
  { as: Tag = 'input', className = '', onChange, onBlur, invalid = false, ...rest },
  ref,
) {
  const [typing, setTyping] = useState(false);
  return (
    <Tag
      ref={ref}
      className={`echo-field${typing ? ' is-typing' : ''} ${className}`.trim()}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        setTyping(true);
        onChange?.(e);
      }}
      onBlur={(e) => {
        setTyping(false);
        onBlur?.(e);
      }}
      {...rest}
    />
  );
});
