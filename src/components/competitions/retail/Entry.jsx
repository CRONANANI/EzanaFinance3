'use client';

/**
 * Joining a competition, in as few steps as it can safely be:
 *   new here        one form, then the code from the email, and they are in
 *   has an account  sign in, choose a leaderboard name, and they are in
 * What was typed is kept on the server (joinGame), so confirming the email tomorrow, or on a phone,
 * continues from there. The invitation itself never passes through this page: see invite-cookie.js.
 */
import { useEffect, useRef, useState } from 'react';
import { ActionButton, Alert, Checkbox, Input } from '@/components/ds';
import { Segmented } from '@/components/dashboard/kit';
import { ENTRY } from '@/lib/competitions/retail/entry-copy';
import { supabase } from '@/lib/supabase-browser';
import { api, when } from './client';

const backHere = (slug) => encodeURIComponent(`/c/${slug}`);

/** What stands in the way, and what to do about it. */
export function Recovery({
  code,
  game,
  slug,
  contactEmail,
  sentTo,
  onRetry,
  onSignIn,
  signedInAs,
}) {
  const e = ENTRY[code] || ENTRY.unavailable;
  const tone = ['pending', 'not_open', 'verify_email'].includes(code) ? 'info' : 'warning';
  async function switchAccount() {
    await supabase.auth.signOut();
    window.location.reload();
  }
  return (
    <div className="hc-recovery" role="status">
      <i
        className={`bi ${tone === 'info' ? 'bi-hourglass-split' : 'bi-exclamation-circle'}`}
        aria-hidden="true"
      />
      <div>
        <h2 className="hc-section-title">{e.title}</h2>
        <p className="hc-body">
          {e.text}
          {code === 'not_open' && game?.registrationStartsAt
            ? ` Registration opens ${when(game.registrationStartsAt)}.`
            : ''}
          {code === 'invite_wrong_recipient' && sentTo
            ? ` It was sent to ${sentTo}${signedInAs ? `, and you are signed in as ${signedInAs}` : ''}.`
            : ''}
        </p>
        <div className="hc-actions">
          {e.action === 'retry' && onRetry ? (
            <ActionButton variant="primary" icon="bi-arrow-clockwise" onClick={onRetry}>
              Try again
            </ActionButton>
          ) : null}
          {e.action === 'signin' && onSignIn ? (
            <ActionButton variant="primary" onClick={onSignIn}>
              Sign in
            </ActionButton>
          ) : null}
          {e.action === 'signin' && !onSignIn && !signedInAs ? (
            <ActionButton variant="primary" href={`/auth/signin?redirect=${backHere(slug)}`}>
              Sign in
            </ActionButton>
          ) : null}
          {e.action === 'switch' && signedInAs ? (
            <ActionButton variant="primary" onClick={switchAccount}>
              Use another account
            </ActionButton>
          ) : null}
          {contactEmail && e.action !== 'browse' ? (
            <ActionButton icon="bi-envelope" href={`mailto:${contactEmail}`}>
              Contact the host
            </ActionButton>
          ) : null}
          {e.action === 'browse' || !contactEmail ? (
            <ActionButton href="/c">See open competitions</ActionButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function RulesTick({ game, checked, onChange, error, terms }) {
  return (
    <>
      <Checkbox
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        label={
          <>
            I accept the{' '}
            <a className="hc-link" href="#rules">
              competition rules
            </a>
            {terms ? (
              <>
                {' '}
                and Ezana&apos;s{' '}
                <a className="hc-link" href="/terms-of-service" target="_blank" rel="noreferrer">
                  terms
                </a>{' '}
                and{' '}
                <a className="hc-link" href="/privacy-policy" target="_blank" rel="noreferrer">
                  privacy policy
                </a>
              </>
            ) : null}
            {game.joinMode === 'request' ? '. The host decides who takes part' : ''}
          </>
        }
      />
      {error ? <span className="ds-field-error">{error}</span> : null}
    </>
  );
}

function SignUp({ game, invite, onDone, onSignIn }) {
  const first = String(invite?.recipientName || '')
    .trim()
    .split(/\s+/);
  const [f, setF] = useState({
    firstName: first[0] || '',
    lastName: first.slice(1).join(' '),
    email: invite?.recipientEmail || '',
    password: '',
    displayName: '',
    gamePassword: '',
    ageConfirmed: false,
    acknowledgeRules: false,
  });
  const [fields, setFields] = useState({});
  const [refused, setRefused] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  /* A good first guess, until they choose their own. */
  const guess = [f.firstName, f.lastName.charAt(0)].filter(Boolean).join(' ');
  const needsPassword = game.joinMode === 'password' && invite?.code !== 'ok';

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setRefused(null);
    const r = await api('/api/retail-competitions/signup', {
      method: 'POST',
      body: { ...f, displayName: f.displayName || guess, slug: game.slug },
    });
    setFields(r.data.fields || {});
    if (!r.ok) {
      setBusy(false);
      if (r.data.code === 'exists') setRefused('exists');
      else if (r.data.code && !r.data.fields) setRefused(r.data.code);
      else
        setMsg(
          r.data.detail ||
            r.data.error ||
            'Your account could not be created. Try again in a moment.',
        );
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: f.email.trim().toLowerCase(),
      password: f.password,
    });
    if (!error) return void onDone();
    setBusy(false);
    onSignIn('Your account is ready. Sign in to continue.');
  }

  if (refused && refused !== 'exists')
    return (
      <Recovery
        code={refused}
        game={game}
        slug={game.slug}
        contactEmail={game.contactEmail}
        onRetry={() => setRefused(null)}
        onSignIn={() => onSignIn()}
      />
    );
  return (
    <form onSubmit={submit} className="hc-form hc-entry-form" noValidate>
      {refused === 'exists' ? (
        <div className="hc-wide">
          <Alert tone="info" title={ENTRY.exists.title}>
            {ENTRY.exists.text}{' '}
            <button type="button" className="hc-inline" onClick={() => onSignIn(null, f.email)}>
              Sign in
            </button>
          </Alert>
        </div>
      ) : null}
      <Input
        id="su-first"
        label="First name"
        value={f.firstName}
        onChange={set('firstName')}
        error={fields.firstName}
        autoComplete="given-name"
        required
      />
      <Input
        id="su-last"
        label="Last name"
        value={f.lastName}
        onChange={set('lastName')}
        error={fields.lastName}
        autoComplete="family-name"
        required
      />
      <div className="hc-wide">
        <Input
          id="su-email"
          label="Email"
          type="email"
          value={f.email}
          onChange={set('email')}
          readOnly={Boolean(invite?.recipientEmail)}
          error={fields.email}
          hint={
            invite?.recipientEmail
              ? 'Your invitation is for this address.'
              : 'We send a code there to confirm it is yours.'
          }
          autoComplete="email"
          inputMode="email"
          required
        />
      </div>
      <div className="hc-wide">
        <Input
          id="su-pass"
          label="Password"
          type={show ? 'text' : 'password'}
          value={f.password}
          onChange={set('password')}
          error={fields.password}
          hint="At least 8 characters, with upper and lower case, a number and a symbol."
          autoComplete="new-password"
          required
        />
        <button type="button" className="hc-inline" onClick={() => setShow((v) => !v)}>
          {show ? 'Hide password' : 'Show password'}
        </button>
      </div>
      <div className="hc-wide">
        <Input
          id="su-name"
          label="Leaderboard name"
          value={f.displayName}
          onChange={set('displayName')}
          error={fields.displayName}
          placeholder={guess || 'Alex M'}
          maxLength={30}
          hint={`What other participants see.${guess ? ` Left empty, it is ${guess}.` : ''}`}
        />
      </div>
      {needsPassword ? (
        <div className="hc-wide">
          <Input
            id="su-game"
            label="Competition password"
            value={f.gamePassword}
            onChange={set('gamePassword')}
            error={fields.gamePassword}
            hint="From the host."
            autoComplete="off"
            required
          />
        </div>
      ) : null}
      <div className="hc-wide hc-ticks">
        <Checkbox
          label="I am 18 or older"
          checked={f.ageConfirmed}
          onChange={(e) => setF((s) => ({ ...s, ageConfirmed: e.target.checked }))}
        />
        {fields.ageConfirmed ? <span className="ds-field-error">{fields.ageConfirmed}</span> : null}
        <RulesTick
          game={game}
          terms
          checked={f.acknowledgeRules}
          onChange={(v) => setF((s) => ({ ...s, acknowledgeRules: v }))}
          error={fields.acknowledgeRules}
        />
      </div>
      {msg ? (
        <div className="hc-wide">
          <Alert tone="error">{msg}</Alert>
        </div>
      ) : null}
      <div className="hc-wide">
        <ActionButton type="submit" variant="primary" loading={busy} className="hc-block-button">
          {busy ? 'One moment' : 'Continue'}
        </ActionButton>
        <p className="hc-muted">
          Free, and without a subscription. Your account opens your competitions, and keeps your
          place on the waitlist for the rest of Ezana.
        </p>
      </div>
    </form>
  );
}

function SignIn({ game, note, email: given = '', onDone }) {
  const [email, setEmail] = useState(given);
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      setBusy(false);
      return setMsg(
        /disabled|banned/i.test(error.message || '')
          ? 'This account is locked. Write to support@ezana.world.'
          : 'That email and password do not match. Check both, or reset your password.',
      );
    }
    fetch('/api/auth/record-attempt', {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session?.access_token}` },
    }).catch(() => {});
    /* An account with an authenticator answers it on its own page, and comes back. */
    if ((data.user?.factors || []).some((f) => f.status === 'verified'))
      return window.location.assign(`/auth/mfa?redirect=${backHere(game.slug)}`);
    return onDone();
  }
  return (
    <form onSubmit={submit} className="hc-form hc-form--one hc-entry-form">
      {note ? <Alert tone="info">{note}</Alert> : null}
      <Input
        id="si-email"
        label="Email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="email"
        required
      />
      <Input
        id="si-pass"
        label="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="current-password"
        required
      />
      {msg ? <Alert tone="error">{msg}</Alert> : null}
      <ActionButton type="submit" variant="primary" loading={busy} className="hc-block-button">
        Sign in and continue
      </ActionButton>
      <p className="hc-muted">
        <a href="/auth/forgot-password" className="hc-link">
          Forgot your password?
        </a>{' '}
        Do you use Google or GitHub to sign in?{' '}
        <a href={`/auth/signin?redirect=${backHere(game.slug)}`} className="hc-link">
          Use the full sign-in page
        </a>
        . You come straight back here.
      </p>
    </form>
  );
}

function Verify({ email, onDone }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const asked = useRef(false);

  async function send() {
    setMsg(null);
    const r = await api('/api/auth/send-verification', { method: 'POST', body: {} });
    if (r.data.alreadyVerified) return onDone();
    if (r.ok) {
      setWait(60);
      return setMsg({
        tone: 'success',
        text: `We sent a six-digit code to ${email}. It can take a minute, and it works for 10 minutes.`,
      });
    }
    const left = Number(/(\d+) seconds/.exec(r.data.error || '')?.[1]);
    if (left) {
      setWait(left);
      return setMsg({ tone: 'info', text: `A code is already on its way to ${email}.` });
    }
    return setMsg({
      tone: 'error',
      text: 'The code could not be sent. Wait a moment and try again. Your registration is saved.',
    });
  }
  useEffect(() => {
    /* Once, also when React mounts twice in development. */
    if (!asked.current) {
      asked.current = true;
      send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!wait) return undefined;
    const t = setTimeout(() => setWait((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function confirm(value) {
    setBusy(true);
    const r = await api('/api/auth/verify-code', { method: 'POST', body: { code: value } });
    setBusy(false);
    if (r.ok) return onDone();
    setCode('');
    return setMsg({
      tone: 'error',
      text: r.data.error || 'That code did not work. Ask for a new one.',
    });
  }
  return (
    <form
      className="hc-form hc-form--one hc-entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        confirm(code);
      }}
    >
      <h2 className="hc-section-title">Confirm your email</h2>
      <p className="hc-body">
        Your registration is saved. Enter the code to finish, here or on any device where you sign
        in.
      </p>
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      <Input
        id="vc-code"
        label="Six-digit code"
        className="hc-code-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          setCode(v);
          if (v.length === 6 && !busy) confirm(v);
        }}
        required
      />
      <ActionButton
        type="submit"
        variant="primary"
        loading={busy}
        disabled={code.length < 6}
        className="hc-block-button"
      >
        Confirm and join
      </ActionButton>
      <p className="hc-muted">
        Nothing there? Look in spam.{' '}
        {wait ? (
          `You can ask for a new code in ${wait} seconds.`
        ) : (
          <button type="button" className="hc-inline" onClick={send}>
            Send a new code
          </button>
        )}
      </p>
    </form>
  );
}

function Join({ game, viewer, onJoined, onVerify }) {
  const [name, setName] = useState(viewer.registration?.displayName || '');
  const [gamePassword, setGamePassword] = useState('');
  const [ack, setAck] = useState(false);
  const [fields, setFields] = useState({});
  const [refused, setRefused] = useState(null);
  const [busy, setBusy] = useState(false);
  const needsPassword = game.joinMode === 'password' && viewer.invite?.code !== 'ok';
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const r = await api(`/api/retail-competitions/${game.id}/join`, {
      method: 'POST',
      body: {
        slug: game.slug,
        displayName: name,
        gamePassword: gamePassword || undefined,
        acknowledgeRules: ack,
      },
    });
    setBusy(false);
    if (r.ok) return onJoined();
    if (r.data.code === 'verify_email') return onVerify();
    if (r.data.fields) return setFields(r.data.fields);
    return setRefused(r.data.code || 'unavailable');
  }
  if (refused)
    return (
      <Recovery
        code={refused}
        game={game}
        slug={game.slug}
        contactEmail={game.contactEmail}
        sentTo={viewer.invite?.sentTo}
        signedInAs={viewer.email}
        onRetry={() => setRefused(null)}
      />
    );
  return (
    <form onSubmit={submit} className="hc-form hc-form--one hc-entry-form">
      <h2 className="hc-section-title">
        {game.joinMode === 'request' && !viewer.invite?.autoApprove
          ? 'Ask to join'
          : 'Join this competition'}
      </h2>
      <p className="hc-muted">Signed in as {viewer.email}</p>
      <Input
        id="jn-name"
        label="Leaderboard name"
        hint="2 to 30 characters. What other participants see."
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fields.displayName}
        maxLength={30}
        required
      />
      {needsPassword ? (
        <Input
          id="jn-pass"
          label="Competition password"
          hint="From the host."
          value={gamePassword}
          onChange={(e) => setGamePassword(e.target.value)}
          error={fields.gamePassword}
          autoComplete="off"
          required
        />
      ) : null}
      <RulesTick game={game} checked={ack} onChange={setAck} error={fields.acknowledgeRules} />
      <ActionButton
        type="submit"
        variant="primary"
        loading={busy}
        disabled={!ack || name.trim().length < 2}
        className="hc-block-button"
      >
        {game.joinMode === 'request' && !viewer.invite?.autoApprove
          ? 'Send request'
          : 'Join competition'}
      </ActionButton>
    </form>
  );
}

/** Which of the above, from where this visitor stands. */
export function Entry({ game, viewer, reload }) {
  const [tab, setTab] = useState('signup');
  const [note, setNote] = useState({});
  const [finish, setFinish] = useState(null);
  const [verify, setVerify] = useState(false);
  const going = useRef(false);

  /* Confirmed at last, perhaps on another device: everything else was already given. */
  const ready = viewer.signedIn && viewer.emailVerified && viewer.registration?.ready;
  async function complete() {
    if (going.current) return;
    going.current = true;
    setFinish('busy');
    const r = await api(`/api/retail-competitions/${game.id}/join`, {
      method: 'POST',
      body: { slug: game.slug },
    });
    going.current = false;
    if (r.ok) {
      await reload();
      return;
    }
    setFinish(r.data.fields ? 'ask' : r.data.code || 'provisioning');
  }
  useEffect(() => {
    if (ready && !finish) complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, finish]);

  if (finish === 'busy')
    return (
      <p className="hc-body" role="status">
        Opening your portfolio. One moment.
      </p>
    );
  if (finish && finish !== 'ask')
    return (
      <Recovery
        code={finish}
        game={game}
        slug={game.slug}
        contactEmail={game.contactEmail}
        sentTo={viewer.invite?.sentTo}
        signedInAs={viewer.email}
        onRetry={complete}
      />
    );
  const broken = viewer.invite && viewer.invite.code !== 'ok' && game.joinMode === 'invite';
  if (broken)
    return (
      <Recovery
        code={viewer.invite.code}
        game={game}
        slug={game.slug}
        contactEmail={game.contactEmail}
        sentTo={viewer.invite.sentTo}
        signedInAs={viewer.email}
      />
    );
  if (game.joinMode === 'invite' && !viewer.invite)
    return (
      <Recovery
        code="invite_required"
        game={game}
        slug={game.slug}
        contactEmail={game.contactEmail}
      />
    );
  if (viewer.signedIn) {
    if (verify || (!viewer.emailVerified && viewer.registration?.ready))
      return (
        <Verify
          email={viewer.email}
          onDone={async () => {
            setVerify(false);
            await reload();
          }}
        />
      );
    return <Join game={game} viewer={viewer} onJoined={reload} onVerify={() => setVerify(true)} />;
  }
  return (
    <div className="hc-stack">
      <h2 className="hc-section-title">
        {game.joinMode === 'request' && !viewer.invite?.autoApprove
          ? 'Ask to join'
          : 'Join this competition'}
      </h2>
      <Segmented
        words
        tabs="hc-auth"
        label="Your account"
        value={tab}
        onChange={(t) => {
          setTab(t);
          setNote({});
        }}
        options={[
          { value: 'signup', label: 'I am new to Ezana' },
          { value: 'signin', label: 'I have an account' },
        ]}
      />
      <div role="tabpanel" id={`hc-auth-panel-${tab}`} aria-labelledby={`hc-auth-tab-${tab}`}>
        {tab === 'signup' ? (
          <SignUp
            game={game}
            invite={viewer.invite}
            onDone={reload}
            onSignIn={(text, email) => {
              setNote({ text, email });
              setTab('signin');
            }}
          />
        ) : (
          <SignIn game={game} note={note.text} email={note.email} onDone={reload} />
        )}
      </div>
    </div>
  );
}
