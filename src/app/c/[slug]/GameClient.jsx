'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Checkbox, Input, SkeletonStatStrip, SkeletonText } from '@/components/ds';
import { useAuth } from '@/components/auth-context';
import { supabase } from '@/lib/supabase-browser';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { api, money, when } from '@/components/competitions/retail/client';
import { Desk } from '@/components/competitions/retail/Desk';
import { Leaderboard } from '@/components/competitions/retail/Leaderboard';

const JOIN_COPY = {
  open: 'Anyone with the link can join.',
  request: 'The host approves each player.',
  invite: 'You need a private invite link from the host.',
  password: 'The host shares a password.',
};

function SignUp({ slug, onSignedIn }) {
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', password: '', ageConfirmed: false });
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api('/api/retail-competitions/signup', { method: 'POST', body: { ...f, slug } });
    if (!r.ok) {
      setBusy(false);
      setFields(r.data.fields || {});
      setMsg(r.data.error || 'Your account could not be created.');
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim().toLowerCase(), password: f.password });
    setBusy(false);
    if (error) setMsg('Your account was created. Sign in to continue.');
    else onSignedIn();
  }

  return (
    <form onSubmit={submit} className="hc-form" noValidate>
      <Input id="su-first" label="First name" value={f.firstName} onChange={set('firstName')} error={fields.firstName} autoComplete="given-name" required />
      <Input id="su-last" label="Last name" value={f.lastName} onChange={set('lastName')} error={fields.lastName} autoComplete="family-name" required />
      <Input id="su-email" label="Email" type="email" value={f.email} onChange={set('email')} error={fields.email} autoComplete="email" required />
      <Input
        id="su-pass"
        label="Password"
        type="password"
        value={f.password}
        onChange={set('password')}
        error={fields.password}
        hint="At least 8 characters with upper and lower case, a number and a symbol."
        autoComplete="new-password"
        required
      />
      <div className="hc-wide">
        <Checkbox label="I am 18 or older" checked={f.ageConfirmed} onChange={set('ageConfirmed')} />
        {fields.ageConfirmed ? <div className="hc-field-hint hc-neg">{fields.ageConfirmed}</div> : null}
        <p className="hc-field-hint">
          This creates a game account: trading, quotes and standings for your games. It also adds you to the Ezana waitlist for the full platform.
        </p>
      </div>
      <div className="hc-wide hc-actions">
        <button type="submit" data-native-button className="hc-btn" disabled={busy}>
          {busy ? 'Creating account' : 'Create account'}
        </button>
      </div>
      {msg ? (
        <div className="hc-wide">
          <Alert tone="error">{msg}</Alert>
        </div>
      ) : null}
    </form>
  );
}

function SignIn({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (error) setMsg('That email and password do not match.');
    else onSignedIn();
  }
  return (
    <form onSubmit={submit} className="hc-form">
      <Input id="si-email" label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      <Input id="si-pass" label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      <div className="hc-wide hc-actions">
        <button type="submit" data-native-button className="hc-btn" disabled={busy}>
          {busy ? 'Signing in' : 'Sign in'}
        </button>
        <a href="/auth/forgot-password" className="hc-link">
          Forgot password
        </a>
      </div>
      {msg ? (
        <div className="hc-wide">
          <Alert tone="error">{msg}</Alert>
        </div>
      ) : null}
    </form>
  );
}

function VerifyEmail({ onVerified }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setMsg(null);
    const r = await api('/api/auth/send-verification', { method: 'POST', body: {} });
    if (r.ok) setSent(true);
    else setMsg({ tone: 'error', text: r.data.error || 'The code could not be sent.' });
  }
  async function verify(e) {
    e.preventDefault();
    setBusy(true);
    const r = await api('/api/auth/verify-code', { method: 'POST', body: { code: code.trim() } });
    setBusy(false);
    if (r.ok) onVerified();
    else setMsg({ tone: 'error', text: r.data.error || 'That code did not work.' });
  }
  return (
    <div>
      <p className="hc-body">Confirm your email before you join. We send a six-digit code.</p>
      {!sent ? (
        <div className="hc-actions" style={{ marginTop: 12 }}>
          <button type="button" data-native-button className="hc-btn" onClick={send}>
            Email me a code
          </button>
        </div>
      ) : (
        <form onSubmit={verify} className="hc-form" style={{ marginTop: 12 }}>
          <Input id="vc-code" label="Code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" required />
          <div className="hc-wide hc-actions">
            <button type="submit" data-native-button className="hc-btn" disabled={busy || code.trim().length < 6}>
              Confirm email
            </button>
            <button type="button" data-native-button className="hc-btn hc-btn--text" onClick={send}>
              Send a new code
            </button>
          </div>
        </form>
      )}
      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
    </div>
  );
}

function JoinForm({ game, invite, onJoined }) {
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [hideHoldings, setHideHoldings] = useState(false);
  const [ack, setAck] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await api(`/api/retail-competitions/${game.id}/join`, {
      method: 'POST',
      body: { displayName, password: password || undefined, invite: invite || undefined, hideHoldings, acknowledgeRules: ack },
    });
    setBusy(false);
    if (r.ok) onJoined();
    else setMsg(r.data.error || 'You could not join this game.');
  }
  return (
    <form onSubmit={submit} className="hc-form">
      <Input
        id="jn-name"
        label="Leaderboard name"
        hint="2 to 30 characters. Other players see this name."
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
        maxLength={30}
        required
      />
      {game.joinMode === 'password' && !invite ? (
        <Input id="jn-pass" label="Game password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      ) : (
        <div />
      )}
      <div className="hc-wide">
        <Checkbox label="Hide my holdings from other players" checked={hideHoldings} onChange={(e) => setHideHoldings(e.target.checked)} />
        <Checkbox label="I have read the game rules" checked={ack} onChange={(e) => setAck(e.target.checked)} />
      </div>
      <div className="hc-wide hc-actions">
        <button type="submit" data-native-button className="hc-btn" disabled={busy || !ack}>
          {game.joinMode === 'request' ? 'Ask to join' : 'Join game'}
        </button>
      </div>
      {msg ? (
        <div className="hc-wide">
          <Alert tone="error">{msg}</Alert>
        </div>
      ) : null}
    </form>
  );
}

function Rules({ game }) {
  return (
    <div className="hc-grid-3">
      <div>
        <h3 className="hc-section-title">Trading rules</h3>
        <ul className="hc-list">
          {game.ruleLines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="hc-section-title">Ranking</h3>
        <ul className="hc-list">
          {TIE_RULES.map((l, i) => (
            <li key={l}>{i === 0 ? `Ranked by ${l.toLowerCase()}` : `Tie: ${l.toLowerCase()}`}</li>
          ))}
        </ul>
        <p className="hc-muted" style={{ marginTop: 8 }}>
          Unrated: no Elo and no prizes. Prices are delayed US market quotes; every fill uses the server price, never one sent by a browser.
        </p>
      </div>
      <div>
        <h3 className="hc-section-title">Dates</h3>
        <ul className="hc-list">
          <li>Registration {when(game.registrationStartsAt)} to {when(game.registrationEndsAt)}</li>
          <li>Trading {when(game.tradingStartsAt)} to {when(game.tradingEndsAt)}</li>
          <li>{JOIN_COPY[game.joinMode]}</li>
        </ul>
      </div>
    </div>
  );
}

export function GameClient({ slug, invite }) {
  const { user } = useAuth() || {};
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [authTab, setAuthTab] = useState('signup');
  const [tab, setTab] = useState(null);

  const load = useCallback(async () => {
    const r = await api(`/api/retail-competitions/by-slug/${encodeURIComponent(slug)}`);
    if (r.ok) {
      setState(r.data);
      setError(null);
    } else setError(r.data.error || 'This game could not be loaded.');
  }, [slug]);

  useEffect(() => {
    load();
  }, [load, user?.id]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!state) {
    return (
      <div>
        <SkeletonText lines={2} />
        <SkeletonStatStrip />
      </div>
    );
  }
  const { game, viewer, announcements } = state;
  const p = viewer.participant;
  const approved = p?.status === 'approved';
  const tabs = [
    ...(approved ? [['desk', 'Trade']] : []),
    ['standings', 'Standings'],
    ['rules', 'Rules'],
    ['news', 'Announcements'],
  ];
  const active = tab || tabs[0][0];

  let entry = null;
  if (!approved) {
    if (p?.status === 'pending') entry = <Alert tone="info">Your request is with the host. You can trade once it is approved.</Alert>;
    else if (p?.status === 'rejected' || p?.status === 'removed') entry = <Alert tone="warning">You are not a player in this game.</Alert>;
    else if (game.status === 'cancelled') entry = <Alert tone="warning">The host cancelled this game.</Alert>;
    else if (!game.registrationOpen) entry = <Alert tone="info">Registration is closed.</Alert>;
    else if (game.full) entry = <Alert tone="info">This game is full.</Alert>;
    else if (game.joinMode === 'invite' && !invite) entry = <Alert tone="info">This game is invite only. Ask the host for your link.</Alert>;
    else if (!viewer.signedIn) {
      entry = (
        <>
          <div className="hc-tabs" role="tablist" aria-label="Account">
            {[
              ['signup', 'Create account'],
              ['signin', 'I have an account'],
            ].map(([id, label]) => (
              <button key={id} type="button" role="tab" className="hc-tab" aria-selected={authTab === id} onClick={() => setAuthTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="hc-section">{authTab === 'signup' ? <SignUp slug={slug} onSignedIn={load} /> : <SignIn onSignedIn={load} />}</div>
        </>
      );
    } else if (!viewer.emailVerified) entry = <VerifyEmail onVerified={load} />;
    else entry = <JoinForm game={game} invite={invite} onJoined={load} />;
  }

  return (
    <>
      <div className="hc-head">
        <div>
          <span className="hc-label">{game.phaseLabel}</span>
          <h1 className="hc-title">{game.name}</h1>
          <p className="hc-sub">
            <span>Hosted by {game.host?.name}</span>
            <span>Starting cash {money(game.rules.startingCash)}</span>
            <span>
              {game.players}
              {game.capacity ? ` of ${game.capacity}` : ''} players
            </span>
            <span>Unrated</span>
          </p>
        </div>
        {viewer.isHost ? (
          <a className="hc-link" href={`/partner-dashboard/competitions/${game.id}`}>
            Open host console
          </a>
        ) : null}
      </div>
      {game.description ? (
        <section className="hc-section">
          <p className="hc-body">{game.description}</p>
        </section>
      ) : null}
      {entry ? (
        <section className="hc-section" aria-labelledby="hc-join-title">
          <h2 id="hc-join-title" className="hc-section-title">
            Join this game
          </h2>
          {entry}
        </section>
      ) : null}
      <div className="hc-tabs" role="tablist" aria-label="Game">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="hc-tab" aria-selected={active === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="hc-section">
        {active === 'desk' && approved ? <Desk gameId={game.id} /> : null}
        {active === 'standings' ? <Leaderboard gameId={game.id} tieRules={TIE_RULES} /> : null}
        {active === 'rules' ? <Rules game={game} /> : null}
        {active === 'news' ? (
          announcements.length ? (
            announcements.map((a) => (
              <div key={a.id} className="hc-announce">
                <div className="hc-announce-meta">
                  {when(a.created_at)} · {a.kind === 'rule_change' ? 'Rule change' : a.kind === 'reminder' ? 'Reminder' : 'Announcement'}
                </div>
                <p className="hc-body" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                  {a.body}
                </p>
              </div>
            ))
          ) : (
            <p className="hc-muted">No announcements yet.</p>
          )
        ) : null}
      </div>
    </>
  );
}
