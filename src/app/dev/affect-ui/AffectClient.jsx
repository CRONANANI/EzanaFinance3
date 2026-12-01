'use client';

import { useState } from 'react';
import { ReactionBar } from '@/components/ui/reaction-bar-clean';
import { OtpInput } from '@/components/ui/otp-input-clean';
import { NotificationStack } from '@/components/ui/notification-stack-clean';
import '@/components/nav/notification-tray.css';
import '@/components/auth/sign-in-code.css';

/* Sample content for layout QA only; never shown to readers. */
const NOTICES = [
  {
    id: 'a',
    badge: 'Watchlist · 5m ago · New',
    title: 'NVDA moved 4.2% today',
    text: 'A name on your watchlist moved more than 4%.',
    pattern: 'grid',
    action: { label: 'Go to NVDA research' },
  },
  {
    id: 'b',
    badge: 'Market · 1h ago',
    title: 'Fed minutes released',
    text: 'The minutes of the last meeting are out.',
    pattern: 'rays',
    action: { label: 'Open federalreserve.gov', external: true },
  },
  {
    id: 'c',
    badge: 'Community · 3h ago',
    title: 'Alex replied to your post',
    text: 'Open the discussion to read the reply.',
    action: { label: 'Go to Community' },
  },
];

export default function AffectClient() {
  const [status, setStatus] = useState('idle');
  return (
    <main
      style={{
        minHeight: '100vh',
        padding: '96px 24px 48px',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        display: 'grid',
        gap: 40,
        justifyItems: 'start',
      }}
    >
      <section data-qa="reaction">
        <h2>Reaction Bar</h2>
        <ReactionBar
          actions={['like', 'comment', 'share']}
          toggles={['like']}
          reactions={{ like: { count: 128, active: true }, comment: { count: 14 } }}
        />
      </section>
      <section data-qa="tray" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <h2>Tray trigger</h2>
        <button
          type="button"
          className="ez-tray-trigger has-unread"
          aria-label="Notifications: 3, 1 unread"
        >
          <span className="ez-tray-mini" aria-hidden="true">
            <span className="ez-tray-sheet is-back2" />
            <span className="ez-tray-sheet is-back1" />
            <span className="ez-tray-sheet is-front">
              <span className="ez-tray-lines">
                <span className="ez-tray-line is-badge" />
                <span className="ez-tray-line" />
              </span>
              <span className="ez-tray-count">50</span>
            </span>
          </span>
        </button>
      </section>
      <section data-qa="stack" style={{ width: 420 }}>
        <h2>Notification Stack</h2>
        <div className="ez-tray-dialog" style={{ animation: 'none' }}>
          <NotificationStack className="ez-tray-stack" notices={NOTICES} onOpen={() => {}} />
        </div>
      </section>
      <section data-qa="otp">
        <h2>OTP Input</h2>
        <div className="ez-code-card">
          <h1 className="ez-code-title">Check your email</h1>
          <p className="ez-code-text">
            We sent a 6-digit code to <strong>no••@ezana.world</strong>.
          </p>
          <OtpInput
            align="center"
            status={status}
            onComplete={(c) => {
              setStatus('verifying');
              setTimeout(() => setStatus(c === '123456' ? 'success' : 'error'), 800);
            }}
            onResend={() => {}}
          />
        </div>
      </section>
    </main>
  );
}
