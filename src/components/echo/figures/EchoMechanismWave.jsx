'use client';

import { EchoFigureShell } from './EchoFigureShell';
import { textWidth, wrapWords } from './fit';

/**
 * F2 · mechanism-wave: a pure schematic (no data axis). One continuous wave flows left to right
 * through N numbered phases, growing toward the crisis phase (the second-to-last) and damping
 * into the final one. Each phase is named in its own column under the wave, on one shared line;
 * the loop back to the start and its caption run underneath, so nothing crosses the words.
 */

const W = 1120;
const PAD = 24;
const FS = 18;
const LINE = 22;
const TRACK = { letterSpacing: 0.5 };

export function EchoMechanismWave({
  figureLabel,
  kicker,
  hint,
  source,
  phases = [],
  loopCaption,
  envelopeLabel,
}) {
  const N = phases.length;
  if (!N) return null;
  const phaseW = (W - PAD * 2) / N;
  const bx = (i) => PAD + phaseW * i;
  const cx = (i) => PAD + phaseW * (i + 0.5);
  const peak = Math.max(0, N - 2);
  const peakAmp = 28 + peak * 22;
  const amp = (i) => (i === N - 1 ? Math.max(26, peakAmp * 0.4) : 28 + i * 22);
  const dir = (i) => (i % 2 === 0 ? 1 : -1); // +1 = hump up (negative y)
  const tallest = Math.max(...phases.map((_, i) => (dir(i) > 0 ? amp(i) : 0)));
  const deepest = Math.max(0, ...phases.map((_, i) => (dir(i) < 0 ? amp(i) : 0)));
  const MID = tallest + (envelopeLabel ? 48 : 16);
  const humpY = (i) => MID - dir(i) * amp(i);

  /* "Exit · Nov 12th" breaks at the dot, so a date never splits across two lines. */
  const names = phases.map((p) => {
    const [first, ...rest] = String(p.label).toUpperCase().split(' · ');
    return [`${p.n} · ${first}`, ...rest].flatMap((t) => wrapWords(t, phaseW - 16, FS, TRACK));
  });
  const nameY = MID + deepest + 40;
  const loopY = nameY + (Math.max(...names.map((l) => l.length)) - 1) * LINE + 14;
  const H = loopY + (loopCaption ? 66 : 40);

  /* The dashed rise stops short of the words that name it. */
  const envHalf = envelopeLabel ? textWidth(envelopeLabel, FS) / 2 : 0;
  const envX = Math.min(cx(peak), W - 4 - envHalf);
  const envY = MID - tallest - 20;
  const envelope = `M ${bx(0) + 8} ${MID - amp(0) - 8} Q ${(bx(0) + envX - envHalf) / 2} ${envY - 6} ${
    envX - envHalf - 12
  } ${envY - 6}`;
  const loop = `M ${cx(N - 1)} ${loopY} C ${cx(N - 1)} ${loopY + 34} ${cx(0)} ${loopY + 34} ${cx(0)} ${loopY + 4}`;

  return (
    <EchoFigureShell figureLabel={figureLabel} kicker={kicker} hint={hint} source={source}>
      <svg className="echo-fig-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={figureLabel}>
        <line x1={PAD} y1={MID} x2={W - PAD} y2={MID} stroke="var(--border-secondary)" />

        {envelopeLabel && (
          <>
            <path
              d={envelope}
              fill="none"
              stroke="var(--echo-chart-annotation)"
              strokeDasharray="4 4"
            />
            <text
              x={envX}
              y={envY}
              textAnchor="middle"
              className="echo-fig-mono"
              fontSize={FS}
              fill="var(--text-muted)"
            >
              {envelopeLabel}
            </text>
          </>
        )}

        {/* one stroked half-wave per phase */}
        {phases.map((p, i) => {
          const x0 = bx(i);
          const x1 = bx(i + 1);
          const cy = MID - dir(i) * amp(i) * 1.333;
          const d = `M ${x0} ${MID} C ${x0 + phaseW * 0.25} ${cy} ${x1 - phaseW * 0.25} ${cy} ${x1} ${MID}`;
          return <path key={`w-${p.n}`} d={d} fill="none" stroke={p.color} strokeWidth="3" />;
        })}

        {phases.map((p, i) => (
          <g key={`p-${p.n}`}>
            <circle
              cx={cx(i)}
              cy={humpY(i)}
              r="4"
              fill="var(--bg-primary)"
              stroke={p.color}
              strokeWidth="2"
            />
            <line
              x1={cx(i)}
              y1={dir(i) > 0 ? MID + 6 : humpY(i) + 8}
              x2={cx(i)}
              y2={nameY - 20}
              stroke="var(--echo-chart-annotation)"
              strokeDasharray="2 3"
            />
            <text
              textAnchor="middle"
              className="echo-fig-mono"
              fontSize={FS}
              letterSpacing={TRACK.letterSpacing}
              fill="var(--text-secondary)"
            >
              {names[i].map((line, li) => (
                <tspan key={line} x={cx(i)} y={nameY + li * LINE}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        ))}

        {/* the loop back to phase 1, with its caption under it */}
        <path d={loop} fill="none" stroke="var(--echo-chart-annotation)" strokeDasharray="5 4" />
        <path d={`M ${cx(0)} ${loopY - 2} l 4 9 l -8 0 Z`} fill="var(--echo-chart-annotation)" />
        {loopCaption && (
          <text
            x={W / 2}
            y={loopY + 54}
            textAnchor="middle"
            className="echo-fig-mono"
            fontSize={FS}
            fill="var(--text-muted)"
          >
            {loopCaption}
          </text>
        )}
      </svg>
    </EchoFigureShell>
  );
}
