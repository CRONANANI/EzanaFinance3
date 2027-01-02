'use client';

import { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import s from './professional.module.css';

/** A QR code of one address, drawn here: nothing is sent anywhere. Dark on white in both themes, so a phone reads it. */
export function QrCode({ value, label, size = 168 }) {
  const { n, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    let d = '';
    for (let y = 0; y < count; y += 1)
      for (let x = 0; x < count; x += 1) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { n: count + 8, path: d };
  }, [value]);
  return (
    <svg
      className={s.qr}
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
    >
      <path className={s.qrDark} d={path} />
    </svg>
  );
}
