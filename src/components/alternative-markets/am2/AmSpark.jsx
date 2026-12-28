'use client';

import { useId } from 'react';
import { CHART } from '@/lib/chart-theme';

/**
 * One sparkline for the whole page: the shared chart's stroke, gradient and colours, straight
 * segments, no axes. The line is illustrative (drawn from the 24 hour change, not from history),
 * and says so to screen readers.
 */
export function AmSpark({ values, positive = true, w = 88, h = 28, label = '' }) {
  const id = `amsp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (!values || values.length < 2) return <span className="am2-muted">N/A</span>;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pad = 2;
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    pad + (1 - (v - min) / span) * (h - pad * 2),
  ]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
  const stroke = positive ? 'var(--emerald)' : 'var(--negative)';
  return (
    <svg
      className="am2-spark"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`${label ? `${label}: ` : ''}illustrative line, ${positive ? 'up' : 'down'}`}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={CHART.gradientFromOpacity} />
          <stop offset="100%" stopColor={stroke} stopOpacity={CHART.gradientToOpacity} />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth={CHART.secondaryStrokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
