/**
 * Sonar questions: the timing of one page visit (Dec 27 2026).
 *
 * Question for 3,000 ms, nothing for 1,000 ms, next question, at most five, then the icon
 * alone. One timer exists at a time, and stop() ends it for good: a stopped sequence can
 * never show anything again, so a page change simply stops the old one and starts another.
 *
 * Holds pause the clock:
 *   'space'  no clear room for the bubble. Every question begins with this hold; the view
 *            measures the page and releases it, so the 3 seconds start when the reader can
 *            see the question. A question hidden by it before it was read gets its full time
 *            again; one that was already on screen for half of it counts as shown.
 *   'read'   the pointer or the keyboard focus is on the question: it stays on screen
 *   'away'   the browser tab is hidden
 *   'busy'   a dialog is open, or the reader is typing in the page: hidden until they finish
 *
 * Pure: the clock and the timers are arguments. Tested in scripts/check-sonar-questions.mjs.
 */
import { MAX_QUESTIONS } from './question-engine.js';

export const SHOW_MS = 3000;
export const GAP_MS = 1000;
/* The last part of the 3 seconds, while the question fades, so the next second is blank. */
export const FADE_MS = 160;
/* Holds that take the question off the screen; the others only stop the clock. */
const HIDING = new Set(['space', 'busy']);

/**
 * @param {object} p
 *   questions  selectQuestions() output
 *   onChange   ({ phase: 'show'|'gap'|'done'|'stopped', index, question, visible, leaving })
 *              on every change; leaving is the fade at the end of a question
 *   now, setTimer, clearTimer   injectable clock
 */
export function createRotation({
  questions = [],
  onChange = () => {},
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
}) {
  const list = questions.slice(0, MAX_QUESTIONS);
  const holds = new Set();
  let phase = 'idle';
  let index = -1;
  let timer = null;
  let left = 0;
  let since = null;
  let leaving = false;

  const over = () => phase === 'done' || phase === 'stopped';
  const visible = () => phase === 'show' && ![...holds].some((h) => HIDING.has(h));
  const emit = () =>
    onChange({
      phase,
      index,
      question: phase === 'show' ? list[index] : null,
      visible: visible(),
      leaving,
    });
  /* The blank second runs on whatever the page is doing, except in a hidden tab. */
  const paused = () => (phase === 'gap' ? holds.has('away') : holds.size > 0);

  const disarm = () => {
    if (timer != null) clearTimer(timer);
    timer = null;
    if (since != null) left = Math.max(0, left - (now() - since));
    since = null;
  };
  const arm = () => {
    if (over() || phase === 'idle' || timer != null || paused()) return;
    const fading = phase === 'show' && left <= FADE_MS;
    if (fading && !leaving) {
      leaving = true;
      emit();
    }
    const wait = phase === 'show' && !fading ? left - FADE_MS : left;
    since = now();
    timer = setTimer(() => {
      timer = null;
      since = null;
      left -= wait;
      if (left > 0) arm();
      else next();
    }, wait);
  };
  function show(i) {
    phase = 'show';
    index = i;
    left = SHOW_MS;
    leaving = false;
    holds.delete('read');
    holds.add('space');
    emit();
  }
  function gap() {
    phase = 'gap';
    left = GAP_MS;
    holds.delete('read');
    emit();
    arm();
  }
  function next() {
    if (phase === 'show') {
      if (index + 1 < list.length) return gap();
      phase = 'done';
      return emit();
    }
    if (phase === 'gap') show(index + 1);
    return undefined;
  }

  return {
    start() {
      if (phase !== 'idle') return;
      if (!list.length) {
        phase = 'done';
        emit();
        return;
      }
      show(0);
    },
    hold(why) {
      if (over() || phase === 'idle' || holds.has(why)) return;
      const was = visible();
      disarm();
      holds.add(why);
      if (leaving && phase === 'show') {
        leaving = false;
        if (visible()) emit();
      }
      if (was && !visible()) {
        if (left <= SHOW_MS / 2) {
          next();
          return;
        }
        left = SHOW_MS;
      }
      if (was !== visible()) emit();
      arm();
    },
    release(why) {
      if (over() || !holds.has(why)) return;
      const was = visible();
      holds.delete(why);
      if (was !== visible()) emit();
      arm();
    },
    stop() {
      if (over()) return;
      disarm();
      phase = 'stopped';
      emit();
    },
    get state() {
      return { phase, index, visible: visible(), holds: [...holds], left };
    },
  };
}
