'use client';

/**
 * SonarQuestions (Dec 27 2026): the question that comes out of the Sonar icon.
 *
 * On each page visit it shows up to five questions this reader could ask here, one at a time:
 * three seconds each, one blank second between, then the icon alone. Picking the questions is
 * question-engine.js, the clock is question-rotation.js, and the room is question-placement.js
 * with page-obstacles.js. This file only connects them to the page.
 *
 * A visit is one page. Choosing another company, country, portfolio or benchmark on it takes a
 * question about the old one away at once and chooses the rest again; a finding that loads
 * later does the same for the questions still to come. Neither starts the sequence over, and a
 * period, a filter or a refreshed figure changes nothing.
 *
 * It never covers a card, text or a control: each question is measured against the live page
 * and shown only where it is completely clear, it leaves at once when the page scrolls or its
 * layout changes, and with no clear room it waits; the same questions are listed in Sonar's
 * window. It never takes focus, is never announced by a live region, and never shows over a
 * dialog or while the reader is typing.
 *
 * Clicking it opens the Sonar Companion on this page and asks the question there through the
 * same research route as the composer, so plan and quota apply unchanged. Nothing is requested
 * until that click.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAX_QUESTIONS, readSeen, markSeen, seenId } from '@/lib/sonar/companion/question-engine';
import { createRotation } from '@/lib/sonar/companion/question-rotation';
import {
  placeBubble,
  placeInBar,
  searchArea,
  barArea,
} from '@/lib/sonar/companion/question-placement';
import { useSonarCompanion } from './SonarCompanionContext';
import { useSonarSuggestions } from './useSonarSuggestions';
import { pageObstacles, readerIsBusy, topBar } from './page-obstacles';
import { SonarMark } from './SonarMark';
import { trackSonar } from './track';

/* The page's own data and descriptor settle first; a slow page is not waited for longer. */
const SETTLE_MS = 700;
const READY_MAX_MS = 4000;
/* After scrolling stops, and between two reads of a page that keeps changing. */
const REST_MS = 180;
const REREAD_MS = 120;
const REREAD_WAITING_MS = 800;
const IDLE = { phase: 'idle', index: -1, question: null, visible: false };
const SHAPE = ['is-line'];

/** Mounted only where questions may appear, so the reads below never run for anyone else. */
export function SonarQuestions() {
  const s = useSonarSuggestions();
  /* Keyed by the visit: another page is another component, and its timers go with the old one. */
  return s.family ? <QuestionSequence key={s.visit} s={s} /> : null;
}

/** True once the page's data has settled for this context; a slow page is not waited for. */
function useSettled(context, known) {
  const [settled, setSettled] = useState(null);
  const [expired, setExpired] = useState(null);
  const [readyFor, setReadyFor] = useState(null);
  useEffect(() => {
    const a = setTimeout(() => setSettled(context), SETTLE_MS);
    const b = setTimeout(() => setExpired(context), READY_MAX_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [context]);
  /* Latched: a page that reloads its figures later is still about the same thing. */
  useEffect(() => {
    if (settled === context && (known || expired === context)) setReadyFor(context);
  }, [settled, expired, known, context]);
  return readyFor === context;
}

function QuestionSequence({ s }) {
  const c = useSonarCompanion();
  const { ui, prefs, streaming } = c;
  const { family, level, context, signalKey, known, select, subject } = s;

  const [now, setNow] = useState(IDLE);
  const [spot, setSpot] = useState(null);
  const bubble = useRef(null);
  const rotation = useRef(null);
  const shownAt = useRef(0);
  const log = useRef(null);
  const place = useRef(() => {});
  const seenKey = useRef((id) => id);
  seenKey.current = (id) => seenId(id, subject);

  const ready = useSettled(context, known);
  const opened = ui.open;
  /* Sonar opened on this page: its questions are over, also after it is closed again. */
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (opened) setOver(true);
  }, [opened]);
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    if (ready) setBegun(true);
  }, [ready]);
  const live = begun && !opened && !over;

  /* ── one sequence per visit ─────────────────────────────────────── */
  const chosenFor = useRef(null);
  useEffect(() => {
    if (!live) return undefined;
    const storage = window.sessionStorage;
    const questions = select({ seen: readSeen(storage) });
    chosenFor.current = { context, signalKey };
    const entry = { family, level, shown: [], outcome: 'left', eligible: questions.length };
    log.current = entry;
    /* One event per visit: when the last question ends, or when the reader leaves first. A
       visit whose questions never found room is reported too, with none shown. */
    let sent = false;
    const report = () => {
      if (sent || !(entry.eligible || entry.shown.length)) return;
      sent = true;
      trackSonar('sonar_questions_shown', entry);
    };
    window.addEventListener('pagehide', report);
    const r = createRotation({
      questions,
      onChange: (n) => {
        if (n.phase === 'show' && n.visible) {
          shownAt.current = Date.now();
          if (!entry.shown.some((q) => q.id === n.question.id)) {
            markSeen(storage, seenKey.current(n.question.id));
            entry.shown.push({
              id: n.question.id,
              rev: n.question.rev,
              intent: n.question.intent,
              signal: n.question.signal,
              position: entry.shown.length + 1,
            });
          }
        }
        if (n.phase === 'done' && entry.shown.length) {
          entry.outcome = 'completed';
          if (entry.shown.length >= MAX_QUESTIONS) report();
        }
        if (!n.visible) setSpot(null);
        setNow(n);
      },
    });
    rotation.current = r;
    r.start();
    if (document.visibilityState === 'hidden') r.hold('away');
    return () => {
      r.stop();
      if (rotation.current === r) rotation.current = null;
      setNow(IDLE);
      setSpot(null);
      window.removeEventListener('pagehide', report);
      report();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per visit
  }, [live]);

  /* ── what the page is about changed, or a new finding loaded ────── */
  useEffect(() => {
    const r = rotation.current;
    const last = chosenFor.current;
    if (!live || !r || !last) return;
    const moved = last.context !== context;
    if (!moved && last.signalKey === signalKey) return;
    if (!ready) {
      /* The old subject's question goes now; the new one's data is still loading. */
      if (moved) r.hold('context');
      return;
    }
    chosenFor.current = { context, signalKey };
    const next = select({ seen: readSeen(window.sessionStorage), shown: r.seen });
    if (log.current) log.current.eligible = Math.max(log.current.eligible, next.length);
    r.replace(next, { keep: !moved });
  }, [live, context, signalKey, ready, select]);

  /* Sonar is still researching an earlier question: a new one would be declined. */
  const waiting = streaming;
  /* The question sits in a bar that does not scroll, so scrolling cannot bring a card to it. */
  const stays = useRef(false);
  const active = now.phase === 'show' || now.phase === 'gap';

  /* ── room on the page ───────────────────────────────────────────── */
  place.current = () => {
    const r = rotation.current;
    const el = bubble.current;
    const icon = document.getElementById('scc-launcher');
    if (!r || r.state.phase !== 'show' || !el || !icon) return;
    const own = [el, icon];
    if (waiting || readerIsBusy(own)) {
      r.hold('busy');
      return;
    }
    r.release('busy');
    const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
    const box = icon.getBoundingClientRect();
    const bar = topBar();
    /* Measured in the shape it would have; React sets the same class once a spot is found. */
    const heightIn = (line) => {
      const heights = new Map();
      return (w) => {
        if (!heights.has(w)) {
          el.classList.toggle(SHAPE[0], line);
          el.style.width = `${w}px`;
          heights.set(w, el.offsetHeight);
        }
        return heights.get(w);
      };
    };
    const around = {
      viewport,
      side: prefs.side,
      icon: box,
      top: bar?.fixed ? bar.bottom : 0,
    };
    const next =
      placeBubble({
        ...around,
        heightAt: heightIn(false),
        obstacles: pageObstacles(searchArea(box, viewport), own),
      }) ||
      (bar
        ? placeInBar({
            ...around,
            barBottom: bar.bottom,
            heightAt: heightIn(true),
            obstacles: pageObstacles(barArea(bar.bottom, viewport), own, [bar.el]),
          })
        : null);
    if (next?.spot === 'bar') next.fixed = next.fixed && bar.fixed;
    el.classList.toggle(SHAPE[0], next?.spot === 'bar');
    el.style.width = next ? `${next.width}px` : '';
    stays.current = Boolean(next?.fixed);
    /* The shape has just changed on the element itself, and React moves or hides it a frame
       later. Both happen here too, so the new shape is never painted at the old place. */
    if (next) {
      el.style.left = `${next.left}px`;
      el.style.top = `${next.top}px`;
    } else el.classList.remove('is-on');
    if (!next) {
      r.hold('space');
      return;
    }
    setSpot((s) =>
      s && ['spot', 'left', 'top', 'width'].every((k) => s[k] === next[k]) ? s : next,
    );
    r.release('space');
  };

  /* A new question is measured before the browser paints it. */
  useLayoutEffect(() => {
    if (now.phase === 'show') place.current();
  }, [now.phase, now.question, waiting, prefs.side]);

  useEffect(() => {
    if (!active) return undefined;
    let timer = null;
    let last = 0;
    const later = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        place.current();
      }, ms);
    };
    /* Scrolling moves cards under the question: it goes first and comes back at rest. */
    const onMove = (e) => {
      if (e?.target instanceof Node && bubble.current?.contains(e.target)) return;
      if (!(e?.type === 'scroll' && stays.current)) rotation.current?.hold('space');
      later(REST_MS);
    };
    /* A layout change is read at once (observers run before the paint), then at most every
       REREAD_MS while the page keeps changing. */
    const onLayout = () => {
      const every = rotation.current?.state.visible ? REREAD_MS : REREAD_WAITING_MS;
      if (Date.now() - last >= every) {
        last = Date.now();
        place.current();
      } else if (timer == null) later(every);
    };
    const onFocus = () => place.current();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') rotation.current?.hold('away');
      else {
        rotation.current?.release('away');
        place.current();
      }
    };
    const own = (n) => bubble.current?.contains(n) || n.id === 'scc-launcher';
    const mo = new MutationObserver((list) => {
      if (list.some((m) => !own(m.target))) onLayout();
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'hidden', 'open', 'aria-modal'],
    });
    const ro = new ResizeObserver(onLayout);
    ro.observe(document.body);
    const main = document.querySelector('main');
    if (main) ro.observe(main);
    window.addEventListener('scroll', onMove, { capture: true, passive: true });
    window.addEventListener('resize', onMove);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener('scroll', onMove, { capture: true });
      window.removeEventListener('resize', onMove);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active]);

  const question = now.question;
  /* A question belongs to the subject it was written for: it is gone in the same frame the page
     moves to another one or Sonar opens, before the sequence itself is told. */
  if (now.phase !== 'show' || !question || question.context !== context || opened) return null;
  const visible = now.visible && Boolean(spot);

  const choose = () => {
    const r = rotation.current;
    if (!r || !r.state.visible) return;
    const position = log.current?.shown.length || 1;
    if (log.current) log.current.outcome = 'clicked';
    r.stop();
    const meta = {
      id: question.id,
      rev: question.rev,
      intent: question.intent,
      signal: question.signal,
      family,
      level,
      from: 'bubble',
    };
    trackSonar('sonar_question_click', {
      ...meta,
      position,
      ms_visible: Date.now() - shownAt.current,
    });
    c.askQuestion(question, meta);
  };

  return (
    <button
      ref={bubble}
      type="button"
      data-native-button=""
      className={`scc-question is-${spot?.spot === 'bar' ? 'line' : spot?.spot || 'above'}${prefs.side === 'left' ? ' is-left' : ''}${visible ? ' is-on' : ''}${visible && now.leaving ? ' is-leaving' : ''}`}
      style={spot ? { left: spot.left, top: spot.top, width: spot.width } : undefined}
      aria-label={`Ask Sonar: ${question.text}`}
      aria-hidden={visible ? undefined : 'true'}
      tabIndex={visible ? 0 : -1}
      onPointerEnter={(e) => e.pointerType === 'mouse' && rotation.current?.hold('read')}
      onPointerLeave={(e) =>
        document.activeElement !== e.currentTarget && rotation.current?.release('read')
      }
      onFocus={() => rotation.current?.hold('read')}
      onBlur={() => rotation.current?.release('read')}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        if (log.current) log.current.outcome = 'dismissed';
        rotation.current?.stop();
        document.getElementById('scc-launcher')?.focus();
      }}
      onClick={choose}
    >
      <SonarMark size={18} className="scc-question-mark" />
      <span>{question.text}</span>
    </button>
  );
}

export default SonarQuestions;
