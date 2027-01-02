'use client';

import { useState } from 'react';
import { Alert, Button, Heading } from '@/components/ds';
import './demo.css';

/** One press opens the demo. Opening the page alone does nothing, so a link preview cannot use it. */
export function OpenDemo({ token }) {
  const [state, setState] = useState({ status: 'ready' });
  const open = async (replace = false) => {
    setState({ status: 'busy' });
    const ask = () =>
      fetch('/api/demo/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, replace }),
      });
    try {
      let res = await ask();
      /* An earlier demo that has ended is signed out by the first answer. */
      if (res.status === 401 || res.status === 403) res = await ask();
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        window.location.assign(json.next || '/home');
        return;
      }
      setState({
        status: json.code === 'signed_in' ? 'signed_in' : res.status === 404 ? 'ended' : 'ready',
        error: json.error || 'The demo could not be opened just now. Try again in a minute.',
      });
    } catch {
      setState({
        status: 'ready',
        error: 'Could not connect. Check your connection and try again.',
      });
    }
  };
  const busy = state.status === 'busy';

  return (
    <div className="dmo-body">
      <Heading level="page">Your Ezana demo</Heading>
      <p>
        This opens a private demo account. There is nothing to sign up for and no password. You can
        research companies, ask Sonar, follow a watchlist and trade a practice portfolio.
      </p>
      <ul className="dmo-list">
        <li>Practice money only. No real order, payment or message can be sent.</li>
        <li>The community shows sample posts, marked as samples.</li>
        <li>What you do stays in this demo until it ends.</li>
      </ul>
      {state.error && (
        <Alert tone={state.status === 'signed_in' ? 'warning' : 'error'}>{state.error}</Alert>
      )}
      {state.status !== 'ended' && (
        <div className="dmo-actions">
          <Button size="lg" loading={busy} onClick={() => open(state.status === 'signed_in')}>
            {state.status === 'signed_in' ? 'Sign out and open the demo' : 'Open the demo'}
          </Button>
        </div>
      )}
      <p className="dmo-small">
        The <a href="/terms-of-service">terms of service</a> and{' '}
        <a href="/privacy-policy">privacy policy</a> apply.
      </p>
    </div>
  );
}
