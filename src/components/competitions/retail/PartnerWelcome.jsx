'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { safeStore } from './client';

const SEEN_KEY = 'ez-partner-welcome-seen';

const STEPS = [
  {
    title: 'Welcome to your Ezana partner account',
    body: [
      'This is your partner area. It is separate from the member app and built for people who run something for others: a class, a club, a community.',
      'The tour takes about a minute. You can skip it and replay it from Competitions at any time.',
    ],
  },
  {
    title: 'Find your way around',
    body: [
      'The top bar holds Home, Dashboard, Community, Learning and Competitions.',
      'Your profile and settings sit at the top right. Sign-in codes are emailed to you the first time you sign in on a device.',
    ],
    link: ['/partner-home', 'Open partner home'],
  },
  {
    title: 'Competitions',
    body: [
      'Competitions is where you host stock market games. Each game has its own page and link, its own players and its own standings.',
      'Players trade US stocks and ETFs with virtual cash at delayed market prices. Games are unrated and carry no prizes.',
    ],
    link: ['/partner-dashboard/competitions', 'Open Competitions'],
  },
  {
    title: 'Creating a game',
    body: [
      'The studio has six steps: basics, dates, cash and securities, trading rules, joining, and review.',
      'Start from a preset (Casual, Classroom or Strict) and change what you like. Settings Ezana does not support yet are shown switched off, with the reason.',
    ],
  },
  {
    title: 'Running it',
    body: [
      'The host console shows players waiting for approval, invite links, every trade, messages to players, the standings and CSV downloads.',
      'You can extend the end date and post announcements while it runs. Settings that change results lock when trading starts, so nobody can move the goalposts.',
    ],
  },
  {
    title: 'Fair by design',
    body: [
      'Every fill uses a price the server fetches, never one sent by a browser. Trades and cash entries can not be edited or deleted; a reset is recorded, not erased.',
      'Standings are rebuilt from the ledger each day, and the ranking and tie rules are published on every game page.',
    ],
  },
];

export function PartnerWelcome() {
  const router = useRouter();
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  function finish(to) {
    safeStore(SEEN_KEY, '1');
    router.push(to);
  }

  return (
    <div className="hc-walk">
      <div className="hc-head">
        <div>
          <span className="hc-walk-progress">
            Step {i + 1} of {STEPS.length}
          </span>
          <h1 className="hc-title">{step.title}</h1>
        </div>
        <button type="button" data-native-button className="hc-btn hc-btn--text" onClick={() => finish('/partner-dashboard/competitions')}>
          Skip the tour
        </button>
      </div>
      <section className="hc-section" aria-live="polite">
        {step.body.map((p) => (
          <p key={p} className="hc-body">
            {p}
          </p>
        ))}
        {step.link ? (
          <p>
            <Link href={step.link[0]} className="hc-link" target="_blank">
              {step.link[1]}
            </Link>
          </p>
        ) : null}
      </section>
      <div className="hc-actions" style={{ justifyContent: 'space-between' }}>
        <button type="button" data-native-button className="hc-btn hc-btn--text" onClick={() => setI(i - 1)} disabled={i === 0}>
          Back
        </button>
        {last ? (
          <button type="button" data-native-button className="hc-btn" onClick={() => finish('/partner-dashboard/competitions/new?preset=casual')}>
            Create your first competition
          </button>
        ) : (
          <button type="button" data-native-button className="hc-btn" onClick={() => setI(i + 1)}>
            Next
          </button>
        )}
      </div>
    </div>
  );
}
