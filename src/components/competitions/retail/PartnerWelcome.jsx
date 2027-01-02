'use client';

/**
 * Ezana Partner Launch (Dec 2026): the six-step partner tour, rebuilt from text-only
 * steps into explanation (left) and an illustrative product preview (right).
 *
 * Behaviour kept from the first version:
 * - six steps, Back, Continue, Skip the tour, final "Create your first competition";
 * - completion is stored under `ez-partner-welcome-seen` ('1') on Skip or on the final
 *   CTA only, never by moving between steps;
 * - Skip goes to /partner-dashboard/competitions, the CTA to the studio's beginner preset;
 * - replay: Competitions links to /partner-dashboard/welcome?replay=1, which starts at
 *   step 1 whether or not the tour was completed.
 * The current step survives a reload or a detour through a link (sessionStorage), and is
 * cleared when the tour ends. Access is the partner dashboard's own: middleware and the
 * (dashboard) layout already require a partner session for this route.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PartnerWelcomePreview } from './PartnerWelcomePreview';

export const SEEN_KEY = 'ez-partner-welcome-seen';
export const STEP_KEY = 'ez-partner-welcome-step';
export const SKIP_TO = '/partner-dashboard/competitions';
export const CREATE_TO = '/partner-dashboard/competitions/new?preset=casual';

export const STEPS = [
  {
    nav: 'Welcome',
    title: 'Your partner journey starts here.',
    eyebrow: 'Ezana Partners',
    headline: 'Bring your investing community together.',
    body: 'Create stock market competitions, invite participants, and manage the experience from your Ezana Partner workspace.',
    points: [
      ['bi-trophy', 'Host virtual investing competitions with your own rules.'],
      ['bi-person-plus', 'Invite participants and decide who joins.'],
      ['bi-graph-up-arrow', 'Follow performance and activity as the game runs.'],
    ],
    note: 'Your partner area is separate from the member app. The tour takes about a minute.',
  },
  {
    nav: 'Workspace',
    title: 'Everything you need, in one place.',
    eyebrow: 'Your workspace',
    headline: 'Five areas, one top bar.',
    body: 'The top bar takes you to every part of your partner account. Choose an area in the preview to see what it is for.',
    points: [
      ['bi-house-door', 'Home and Dashboard: shortcuts, then audience growth and recent activity.'],
      ['bi-trophy', 'Competitions: create, run and review your games.'],
      ['bi-people', 'Community and Content Studio: your followers, courses and articles.'],
    ],
    note: 'Settings and log out live in the profile menu at the top right.',
    link: ['/partner-home', 'Open partner home'],
  },
  {
    nav: 'Competitions',
    title: 'Your competition. Your community.',
    eyebrow: 'Competitions',
    headline: 'Every game gets its own page and standings.',
    body: 'Players join from your private invite link, or from the public games list when you open registration to everyone.',
    points: [
      ['bi-window', 'A dedicated page for each competition, with rules and announcements.'],
      ['bi-wallet2', 'Every player gets a virtual portfolio with the same starting cash.'],
      ['bi-list-ol', 'A live leaderboard for each game, final when trading ends.'],
    ],
    note: 'Host-run competitions are unrated and carry no prizes in this version.',
  },
  {
    nav: 'Create',
    title: 'Set the rules. Make it yours.',
    eyebrow: 'Creation studio',
    headline: 'Six short steps, four starting points.',
    body: 'Start from a beginner, classroom, standard or advanced setup and change what you like: name, dates, starting cash, securities, trading rules, and who can join.',
    points: [
      ['bi-calendar-range', 'Registration and trading dates, with an optional practice period.'],
      ['bi-cash-stack', 'Starting cash, commissions, position limits and resets.'],
      ['bi-shield-lock', 'Open, request, invite-link or password enrollment; public or unlisted.'],
    ],
    note: 'Settings Ezana does not support yet, like mutual funds and Toronto stocks, stay switched off until they are available.',
  },
  {
    nav: 'Run',
    title: 'Stay in control, from start to finish.',
    eyebrow: 'Host console',
    headline: 'Run the whole game from one console.',
    body: 'Approve players, share invite links, watch trading activity, review standings and message everyone in the game.',
    points: [
      ['bi-person-check', 'Approve or decline join requests, one at a time or in bulk.'],
      ['bi-activity', 'Every trade, rejected order and integrity flag in one feed.'],
      ['bi-megaphone', 'Announcements to players, and CSV exports for your records.'],
    ],
    note: 'Settings that change results lock when trading starts, so the rules cannot move mid-game.',
  },
  {
    nav: 'Launch',
    title: "You're ready to launch.",
    eyebrow: 'Ready to host',
    headline: "Let's create your first competition.",
    body: 'You can now configure a competition, invite participants, set trading rules, follow the standings and talk to your players.',
    points: [
      [
        'bi-server',
        'Every fill uses a price Ezana fetches on the server, never one sent by a browser.',
      ],
      [
        'bi-journal-check',
        'Trades and cash entries are kept as a permanent record; a reset is recorded, not erased.',
      ],
      ['bi-eye', 'The ranking and tie rules are published on every game page.'],
    ],
    note: 'You can replay this tour from Competitions at any time.',
  },
];

function readStep() {
  try {
    const n = Number(window.sessionStorage.getItem(STEP_KEY));
    return Number.isInteger(n) && n >= 0 && n < STEPS.length ? n : 0;
  } catch {
    return 0;
  }
}

function store(kind, key, value) {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    /* storage can be unavailable (private mode): the tour still works */
  }
}

export function PartnerWelcome() {
  const router = useRouter();
  const [i, setI] = useState(0);
  const headingRef = useRef(null);
  const moved = useRef(false);

  /* Resume where the partner was if they reloaded or followed a link and came back;
     ?replay=1 (the Competitions page's "Replay the tour") always starts over. */
  useEffect(() => {
    let replay = false;
    try {
      replay = new URLSearchParams(window.location.search).has('replay');
    } catch {
      replay = false;
    }
    if (replay) store('session', STEP_KEY, null);
    setI(replay ? 0 : readStep());
  }, []);

  useEffect(() => {
    store('session', STEP_KEY, String(i));
    /* Focus follows the step for keyboard and screen-reader users, but not on first load. */
    if (moved.current) headingRef.current?.focus();
  }, [i]);

  function go(n) {
    moved.current = true;
    setI(Math.max(0, Math.min(STEPS.length - 1, n)));
  }

  function finish(to) {
    store('local', SEEN_KEY, '1');
    store('session', STEP_KEY, null);
    router.push(to);
  }

  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  return (
    <div className="pl" data-step={i + 1}>
      <header className="pl-head">
        <div className="pl-head-row">
          <div>
            <div className="pl-brand">
              <i className="bi bi-patch-check-fill" aria-hidden="true" /> Ezana Partner Launch
            </div>
            <p className="pl-count" aria-live="polite">
              Step {i + 1} of {STEPS.length}: {step.title}
            </p>
          </div>
        </div>
        <ol
          className="pl-progress"
          role="progressbar"
          aria-label="Tour progress"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={i + 1}
          aria-valuetext={`Step ${i + 1} of ${STEPS.length}: ${step.nav}`}
        >
          {STEPS.map((s, n) => (
            <li key={s.nav} data-state={n < i ? 'done' : n === i ? 'current' : 'todo'}>
              <span className="pl-seg" />
              <span className="pl-seg-label">{s.nav}</span>
            </li>
          ))}
        </ol>
      </header>

      <div className="pl-main" key={i}>
        <section className="pl-copy" aria-labelledby="pl-headline">
          <span className="pl-eyebrow">{step.eyebrow}</span>
          <h1 id="pl-headline" className="pl-headline" tabIndex={-1} ref={headingRef}>
            {step.headline}
          </h1>
          <p className="pl-body">{step.body}</p>
          <ul className="pl-points">
            {step.points.map(([icon, text]) => (
              <li key={text}>
                <i className={`bi ${icon}`} aria-hidden="true" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <p className="pl-note">{step.note}</p>
          {step.link ? (
            <Link href={step.link[0]} className="hc-link">
              {step.link[1]} <i className="bi bi-arrow-right" aria-hidden="true" />
            </Link>
          ) : null}
        </section>
        <section className="pl-preview" aria-label={`Preview: ${step.nav}`}>
          <PartnerWelcomePreview step={i} />
        </section>
      </div>

      <footer className="pl-foot">
        <button
          type="button"
          className="hc-btn hc-btn--text"
          onClick={() => go(i - 1)}
          disabled={i === 0}
          aria-label="Back to the previous step"
        >
          <i className="bi bi-arrow-left" aria-hidden="true" /> Back
        </button>
        <div className="pl-foot-right">
          {last ? null : (
            <button type="button" className="hc-btn hc-btn--text" onClick={() => finish(SKIP_TO)}>
              Skip the tour
            </button>
          )}
          {last ? (
            <button
              type="button"
              className="hc-btn hc-btn--primary"
              onClick={() => finish(CREATE_TO)}
            >
              Create your first competition <i className="bi bi-arrow-right" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="hc-btn hc-btn--primary"
              onClick={() => go(i + 1)}
              aria-label={`Continue to ${STEPS[i + 1].nav}`}
            >
              Continue <i className="bi bi-arrow-right" aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
