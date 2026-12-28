'use client';

import { useId } from 'react';
import { CHART } from '@/lib/chart-theme';

/**
 * A small line of real closes, on the shared chart's stroke and gradient (Dec 27 2026). Emerald
 * when the last close is at or above the first, red when it is below.
 *   points   numbers, oldest first; fewer than two reads N/A
 *   fluid    fill the parent's width and keep `height`
 *   label    what a screen reader hears; the default says up or down
 */
export function Sparkline({ points, width = 88, height = 28, fluid = false, label }) {
  const id = `spark${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (!points || points.length < 2) return <span style={{ color: 'var(--text-muted)' }}>N/A</span>;
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const d = points
    .map(
      (v, i) =>
        `${i ? 'L' : 'M'}${((i / (points.length - 1)) * width).toFixed(1)} ${(
          2 +
          (1 - (v - min) / span) * (height - 4)
        ).toFixed(1)}`,
    )
    .join(' ');
  const up = points[points.length - 1] >= points[0];
  const stroke = up ? 'var(--emerald)' : 'var(--negative)';
  return (
    <svg
      width={fluid ? '100%' : width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={fluid ? 'none' : undefined}
      role="img"
      aria-label={label || (up ? 'Up over the period' : 'Down over the period')}
      style={{ display: fluid ? 'block' : 'inline-block', verticalAlign: 'middle' }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={CHART.gradientFromOpacity} />
          <stop offset="100%" stopColor={stroke} stopOpacity={CHART.gradientToOpacity} />
        </linearGradient>
      </defs>
      <path d={`${d} L${width} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={CHART.secondaryStrokeWidth}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
