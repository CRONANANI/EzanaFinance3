'use client';

import './score-gauge.css';

/** Tone of a 0 to 100 sentiment score: fear reads negative, greed reads positive. */
export function scoreTone(score) {
  if (score < 25) return 'down';
  if (score < 45) return 'warn';
  if (score <= 55) return 'flat';
  return 'up';
}

/**
 * Compact semicircular gauge for a score on a 0 to `max` scale (Dec 27 2026). The arc's length is
 * the score; the number and its label belong beside it, so colour is never the only signal.
 */
export function ScoreGauge({ score, max = 100, label, width = 96 }) {
  const share = Math.max(0, Math.min(1, score / max));
  const angle = Math.PI * (1 - share);
  return (
    <svg
      className={`ez-gauge is-${scoreTone(share * 100)}`}
      width={width}
      height={width * 0.56}
      viewBox="0 0 100 56"
      role="img"
      aria-label={`${label}: ${score} out of ${max}`}
    >
      <path className="ez-gauge__track" d="M8 50 A42 42 0 0 1 92 50" pathLength="100" />
      <path
        className="ez-gauge__value"
        d="M8 50 A42 42 0 0 1 92 50"
        pathLength="100"
        strokeDasharray={`${share * 100} 200`}
      />
      <circle
        className="ez-gauge__dot"
        cx={50 + 42 * Math.cos(angle)}
        cy={50 - 42 * Math.sin(angle)}
        r="6"
      />
    </svg>
  );
}
