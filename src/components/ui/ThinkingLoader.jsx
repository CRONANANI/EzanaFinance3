'use client';

/**
 * ThinkingLoader (Dec 6 2026): the "Sonar is working" chip. An eight-ray spinner and a
 * muted label with a light band sweeping over it; when the label changes (the next phase)
 * the old one rolls up and blurs out, the new one rolls in, and the chip glides to the new
 * width. With `done` the spinner turns into a check and the label into `doneLabel`.
 *
 * Adapted from the founder-supplied clean thinking loader: plain JSX for React 18 (the
 * styles live in thinking-loader.css rather than a hoisted <style>), and brand tokens in
 * place of its blue accent, white surface and Inter font. Pass `phase` to drive it from
 * real progress events; without it the phases advance on a timer.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './thinking-loader.css';

const DEFAULT_PHASES = ['Thinking'];
const RAYS = Array.from({ length: 8 }, (_, i) => i);
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// 75s reads "1m 15s", a long run "2h 05m"
export function took(s) {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function ThinkingLoader({
  phases: phasesProp = DEFAULT_PHASES,
  interval: intervalProp = 2200,
  phase,
  loop = false,
  done = false,
  doneLabel = (s) => `Thought for ${took(s)}`,
  size = 'md',
  variant = 'pill',
  className,
}) {
  const given = Array.isArray(phasesProp) ? phasesProp.map((p) => String(p ?? '')) : [];
  const phases = given.length ? given : DEFAULT_PHASES;
  const interval =
    Number.isFinite(intervalProp) && intervalProp > 0 ? Math.max(intervalProp, 200) : 2200;
  const controlled = phase !== undefined && phase !== null && Number.isFinite(phase);
  const [step, setStep] = useState(0);
  const [started, setStarted] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(null);

  // Read the clock in the render that turns done on, and restart it when work starts again
  const elapsed = seconds ?? Math.max(1, Math.round((Date.now() - started) / 1000));
  if (done && seconds === null) setSeconds(elapsed);
  if (!done && seconds !== null) {
    setSeconds(null);
    setStarted(Date.now());
    setStep(0);
  }

  useEffect(() => {
    if (done || controlled || phases.length < 2) return undefined;
    const id = window.setInterval(() => {
      setStep((s) => (s + 1 < phases.length ? s + 1 : loop ? 0 : s));
    }, interval);
    return () => window.clearInterval(id);
  }, [done, controlled, phases.length, interval, loop]);

  const wanted = controlled ? Math.floor(phase) : step;
  const index = Math.min(Math.max(wanted, 0), Math.max(phases.length - 1, 0));
  const label = String(
    (done ? (typeof doneLabel === 'function' ? doneLabel(elapsed) : doneLabel) : phases[index]) ??
      '',
  );

  // The label on screen and the one rolling out, swapped during render so both animate together
  const [shown, setShown] = useState({ key: 0, text: label });
  const [leaving, setLeaving] = useState(null);
  if (label !== shown.text) {
    setLeaving(shown);
    setShown({ key: shown.key + 1, text: label });
  }

  const root = useRef(null);
  const box = useRef(null);
  const current = useRef(null);
  const measured = useRef(false);
  // Finished from its first render: never glides, so CSS sizes it and nothing is measured
  const doneAtMount = useRef(done);
  const still = doneAtMount.current && done && shown.key === 0;

  // Width of the label, capped by the room beside the spinner; a label that does not fit ends in "…"
  const fit = useRef(() => {});
  fit.current = () => {
    const r = root.current;
    const b = box.current;
    const c = current.current;
    if (!r || !b || !c) return;
    const full = c.scrollWidth + 1;
    const parent = r.parentElement;
    const was = { width: b.style.width, transition: b.style.transition };
    b.style.transition = 'none';
    b.style.width = `${full}px`;
    const pad = parent ? getComputedStyle(parent) : null;
    const inner =
      parent && pad
        ? parent.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight)
        : 0;
    const room = parent ? Math.floor(inner - (r.offsetWidth - b.offsetWidth)) : full;
    b.style.width = was.width;
    b.getBoundingClientRect();
    b.style.transition = was.transition;
    const cut = room > 0 && full > room;
    r.toggleAttribute('data-cut', cut);
    b.style.width = `${cut ? room : full}px`;
  };
  useIsoLayoutEffect(() => {
    const b = box.current;
    if (!b || still) return;
    if (!measured.current) b.style.transition = 'none';
    fit.current();
    if (!measured.current) {
      b.getBoundingClientRect();
      b.style.transition = '';
      measured.current = true;
    }
  }, [shown.key, still]);
  useEffect(() => {
    const parent = root.current?.parentElement;
    if (still || !parent || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => fit.current());
    ro.observe(parent);
    return () => ro.disconnect();
  }, [still]);

  return (
    <span
      ref={root}
      className={['ui-tlc', className].filter(Boolean).join(' ')}
      data-size={size}
      data-variant={variant}
      data-done={done || undefined}
      data-still={still || undefined}
      role="status"
      aria-live="polite"
    >
      <span className="ui-tlc__icon" aria-hidden="true">
        <svg className="ui-tlc__spinner" viewBox="0 0 16 16">
          {RAYS.map((i) => (
            <line
              key={i}
              x1="8"
              y1="1.75"
              x2="8"
              y2="4.75"
              transform={`rotate(${i * 45} 8 8)`}
              style={{ animationDelay: `${(i - 8) * 100}ms` }}
            />
          ))}
        </svg>
        <svg className="ui-tlc__check" viewBox="0 0 16 16">
          <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength={1} />
        </svg>
      </span>

      <span ref={box} className="ui-tlc__text">
        {leaving ? (
          <span
            key={leaving.key}
            className="ui-tlc__label ui-tlc__label--out"
            aria-hidden="true"
            dir="auto"
            onAnimationEnd={() => setLeaving(null)}
          >
            {leaving.text}
          </span>
        ) : null}
        <span
          key={shown.key}
          ref={current}
          className={[
            'ui-tlc__label',
            shown.key > 0 && 'ui-tlc__label--in',
            !done && 'ui-tlc__shine',
          ]
            .filter(Boolean)
            .join(' ')}
          data-text={shown.text}
          title={shown.text}
          dir="auto"
        >
          {shown.text}
        </span>
      </span>
    </span>
  );
}

export default ThinkingLoader;
