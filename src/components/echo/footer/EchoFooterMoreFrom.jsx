'use client';

import { useId, useState } from 'react';
import { ActionButton } from '@/components/ds/ActionButton';
import { EchoField } from '../article/EchoField';

export function EchoFooterMoreFrom({ author }) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const id = useId();

  const firstName = author?.name ? author.name.split(' ')[0] : 'the team';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, step: 'email' }),
      });
      if (res.ok) {
        setSubmitted(true);
        setEmail('');
      } else {
        setError('That did not go through. Check the address and try again.');
      }
    } catch {
      setError('That did not go through. Try again in a moment.');
    }
    setSubmitting(false);
  };

  return (
    <section className="echo-footer-more-from">
      <h2 className="echo-footer-heading">More from {firstName}, every Friday and Monday</h2>
      <p className="echo-footer-lede">
        The Ezana Echo. One markets read, written for people who&apos;d rather skip the noise.
        Unsubscribe anytime.
      </p>

      {submitted ? (
        <p className="echo-more-done" role="status">
          <i className="bi bi-check2" aria-hidden /> You&apos;re in. Check your inbox to confirm.
        </p>
      ) : (
        <form className="echo-more-form" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor={id}>
            Email address
          </label>
          <div className="echo-field-line">
            <EchoField
              id={id}
              type="email"
              autoComplete="email"
              invalid={Boolean(error)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              required
            />
          </div>
          <ActionButton type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Subscribing…' : 'Subscribe'}
          </ActionButton>
          {error ? (
            <p className="echo-field-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
