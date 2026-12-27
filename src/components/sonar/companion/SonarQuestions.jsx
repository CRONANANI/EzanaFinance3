'use client';

/**
 * SonarQuestions (Dec 27 2026): the question bubble that comes out of the Sonar icon.
 *
 * On each page it shows up to five questions this reader could ask here, one at a time: three
 * seconds each, one blank second between, then the icon alone. Picking the questions is
 * question-engine.js, the clock is question-rotation.js, and the room is question-placement.js
 * with page-obstacles.js. This file only connects them to the page.
 *
 * It never covers a card, text or a control: each question is measured against the live page
 * and shown only where it is completely clear, it leaves at once when the page scrolls or its
 * layout changes, and with no clear room it waits. It never takes focus, is never announced
 * by a live region, and never shows over a dialog or while the reader is typing.
 *
 * Clicking it opens the Sonar Companion on this page and asks the question there through the
 * same ask() as the composer, so plan, quota and page context apply unchanged. Nothing is
 * requested until that click.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-context';
import { usePlanAccess } from '@/hooks/usePlanAccess';
import { useSonarPlan } from '@/components/sonar/useSonarPlan';
import {
  resolveFamily,
  sequenceKey,
  missingFacts,
  selectQuestions,
  readSeen,
  markSeen,
} from '@/lib/sonar/companion/question-engine';
import { createRotation } from '@/lib/sonar/companion/question-rotation';
import { placeBubble, searchArea } from '@/lib/sonar/companion/question-placement';
import { useSonarCompanion } from './SonarCompanionContext';
import { useSonarExperience } from './useSonarExperience';
import { pageObstacles, readerIsBusy } from './page-obstacles';
import { trackSonar } from './track';

/* The page's own data and descriptor settle first; a slow page is not waited for longer. */
const SETTLE_MS = 700;
const READY_MAX_MS = 4000;
/* After scrolling stops, and between two reads of a page that keeps changing. */
const REST_MS = 180;
const REREAD_MS = 120;
const REREAD_WAITING_MS = 800;

/** Mounted only where questions may appear, so the reads below never run for anyone else. */
export function SonarQuestions() {
  const c = useSonarCompanion();
  const pathname = usePathname() || '/';
  const params = useSearchParams();
  const search = { dataset: params?.get('dataset') || null };
  const family = resolveFamily(pathname, c.ctx, c.facts, search);
  return family ? (
    <QuestionSequence family={family} sequence={sequenceKey(pathname, c.ctx, c.facts, search)} />
  ) : null;
}

function QuestionSequence({ family, sequence: key }) {
  const c = useSonarCompanion();
  const { ctx, facts, ui, prefs, streaming, orgMember } = c;
  const { user } = useAuth();
  const plan = useSonarPlan();
  const access = usePlanAccess();
  const experience = useSonarExperience(user?.id || null);

  const [now, setNow] = useState({ phase: 'idle', index: -1, question: null, visible: false });
  const [spot, setSpot] = useState(null);
  const bubble = useRef(null);
  const rotation = useRef(null);
  const shownAt = useRef(0);
  const log = useRef(null);
  const place = useRef(() => {});

  /* ── when the page is ready ─────────────────────────────────────── */
  const [settled, setSettled] = useState(null);
  const [expired, setExpired] = useState(null);
  const [readyFor, setReadyFor] = useState(null);
  useEffect(() => {
    setSettled(null);
    setExpired(null);
    setReadyFor(null);
    const a = setTimeout(() => setSettled(key), SETTLE_MS);
    const b = setTimeout(() => setExpired(key), READY_MAX_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [key]);
  const known =
    experience.ready && plan.ready && access !== null && !missingFacts(family, ctx, facts).length;
  /* Latched: a page that reloads its figures later is still the same visit. */
  useEffect(() => {
    if (settled === key && (known || expired === key)) setReadyFor(key);
  }, [settled, expired, known, key]);
  const ready = readyFor === key;

  /* What the selection reads, taken once when the sequence starts: a refreshed figure or a
     re-render never restarts it. */
  const latest = useRef(null);
  latest.current = {
    family,
    level: experience.level,
    ctx,
    facts,
    plan,
    features: access?.features || {},
    orgMember,
  };

  /* ── one sequence per page ──────────────────────────────────────── */
  const opened = ui.open;
  const [closedFor, setClosedFor] = useState(null);
  /* Sonar opened on this page: its questions are over, also after it is closed again. */
  useEffect(() => {
    if (opened) setClosedFor(key);
  }, [opened, key]);
  const live = ready && !opened && closedFor !== key;

  useEffect(() => {
    if (!live) return undefined;
    const { level } = latest.current;
    const storage = window.sessionStorage;
    const questions = selectQuestions({ ...latest.current, seen: readSeen(storage) });
    if (!questions.length) return undefined;
    const entry = { family, level, shown: [], outcome: 'left' };
    log.current = entry;
    /* One event per visit: when the last question ends, or when the reader leaves first. */
    let sent = false;
    const report = () => {
      if (sent || !entry.shown.length) return;
      sent = true;
      trackSonar('sonar_questions_shown', entry);
    };
    window.addEventListener('pagehide', report);
    const r = createRotation({
      questions,
      onChange: (s) => {
        if (s.phase === 'show' && s.visible) {
          shownAt.current = Date.now();
          if (!entry.shown.some((q) => q.id === s.question.id)) {
            markSeen(storage, s.question.id);
            entry.shown.push({
              id: s.question.id,
              intent: s.question.intent,
              position: s.index + 1,
            });
          }
        }
        if (s.phase === 'done') {
          entry.outcome = 'completed';
          report();
        }
        if (!s.visible) setSpot(null);
        setNow({ ...s, page: key });
      },
    });
    rotation.current = r;
    if (document.visibilityState === 'hidden') r.hold('away');
    r.start();
    if (document.visibilityState === 'hidden') r.hold('away');
    return () => {
      r.stop();
      if (rotation.current === r) rotation.current = null;
      setNow({ phase: 'idle', index: -1, question: null, visible: false });
      setSpot(null);
      window.removeEventListener('pagehide', report);
      report();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per page and readiness
  }, [live, key]);

  /* Sonar is still researching an earlier question: a new one would be declined. */
  const waiting = streaming;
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
    const nav = document.querySelector('.main-nav')?.getBoundingClientRect();
    const heights = new Map();
    const heightAt = (w) => {
      if (!heights.has(w)) {
        el.style.width = `${w}px`;
        heights.set(w, el.offsetHeight);
      }
      return heights.get(w);
    };
    const next = placeBubble({
      icon: box,
      viewport,
      top: nav && nav.bottom > 0 ? nav.bottom : 0,
      side: prefs.side,
      heightAt,
      obstacles: pageObstacles(searchArea(box, viewport), own),
    });
    el.style.width = next ? `${next.width}px` : '';
    if (!next) {
      r.hold('space');
      return;
    }
    setSpot((s) =>
      s && s.left === next.left && s.top === next.top && s.width === next.width ? s : next,
    );
    r.release('space');
  };

  /* A new question is measured before the browser paints it. */
  useLayoutEffect(() => {
    if (now.phase === 'show') place.current();
  }, [now.phase, now.index, waiting, prefs.side]);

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
      rotation.current?.hold('space');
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
  const pointer = useMemo(() => (spot?.spot === 'beside' ? 'is-beside' : 'is-above'), [spot?.spot]);
  /* A question belongs to the page it was chosen for: it is gone in the same frame the page
     changes or Sonar opens, before the sequence itself is stopped. */
  if (now.phase !== 'show' || !question || now.page !== key || opened) return null;
  const visible = now.visible && Boolean(spot);

  const choose = () => {
    const r = rotation.current;
    if (!r || !r.state.visible) return;
    const position = now.index + 1;
    if (log.current) log.current.outcome = 'clicked';
    r.stop();
    const meta = { id: question.id, intent: question.intent, family, level: experience.level };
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
      className={`scc-question ${pointer}${prefs.side === 'left' ? ' is-left' : ''}${visible ? ' is-on' : ''}${visible && now.leaving ? ' is-leaving' : ''}`}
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
      {question.text}
    </button>
  );
}

export default SonarQuestions;
