#!/usr/bin/env node
/**
 * Hosted competitions, launch rules that need no database: times in a host's zone, who an
 * invitation goes to, how a link is kept out of the page, the outbox, delivery reports, results.
 * What runs in the database is in test:competition-launch-db.
 *
 *   npm run test:competition-launch
 */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  fromZonedInput,
  isTimeZone,
  toZonedInput,
} from '../src/lib/competitions/retail/timezone.js';
import {
  inviteCookieOptions,
  inviteHandoff,
} from '../src/lib/competitions/retail/invite-cookie.js';
import { settledAs, verifyWebhook } from '../src/lib/competitions/retail/resend-webhook.js';
import { parseRecipients, planRecipients } from '../src/lib/competitions/retail/service-invites.js';
import {
  composeMessage,
  drainMessages,
  emailFromOptOutToken,
  inviteOptOutToken,
  inviteTokenFor,
  MAX_ATTEMPTS,
  newInviteMessage,
  renderEmail,
} from '../src/lib/competitions/retail/messages.js';
import { hashToken } from '../src/lib/competitions/retail/secrets.js';
import { ENTRY, entryRefusal } from '../src/lib/competitions/retail/entry-copy.js';
import { finalDayOf, finalRows } from '../src/lib/competitions/retail/results.js';
import { settlingDay } from '../src/lib/competitions/retail/cron.js';
import { upgradeCompetitionAccount } from '../src/lib/competitions/retail/scope-upgrade.js';
import { competitionApiAllowed } from '../src/lib/auth/competition-scope.js';
import {
  publishProblems,
  validateGameInput,
} from '../src/lib/competitions/retail/service-games.js';
import { qrMatrix } from '../src/lib/competitions/retail/qr.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const saved = { ...process.env };
beforeEach(() => {
  process.env.EMAIL_UNSUBSCRIBE_SECRET = 'test-only';
  delete process.env.RESEND_API_KEY;
});
afterEach(() => {
  process.env = { ...saved };
});

test('a time typed in a zone is that instant, also on the nights the clocks change', () => {
  const z = 'America/New_York';
  assert.equal(fromZonedInput('2027-01-11T09:30', z).iso, '2027-01-11T14:30:00.000Z');
  assert.equal(fromZonedInput('2027-07-12T09:30', z).iso, '2027-07-12T13:30:00.000Z');
  assert.equal(fromZonedInput('2027-03-14T02:30', z).note, 'skipped');
  assert.deepEqual(fromZonedInput('2027-11-07T01:30', z), {
    iso: '2027-11-07T05:30:00.000Z',
    note: 'ambiguous',
  });
  for (const zone of ['Asia/Kolkata', 'America/St_Johns', 'Australia/Sydney', 'UTC'])
    assert.equal(
      toZonedInput(fromZonedInput('2027-05-03T16:45', zone).iso, zone),
      '2027-05-03T16:45',
    );
  assert.equal(isTimeZone('Mars/Base'), false);
});

test('an invitation leaves the address bar for a cookie that no script can read', () => {
  const token = 'a'.repeat(43);
  const q = (s) => new URLSearchParams(s);
  assert.deepEqual(inviteHandoff('/c/spring-cup', q(`invite=${token}&utm_source=x`)), {
    to: '/c/spring-cup',
    name: 'ez_invite_spring-cup',
    value: token,
  });
  assert.equal(inviteHandoff('/partner/join', q(`token=${token}`)).to, '/partner/join');
  assert.equal(inviteHandoff('/c/spring-cup', q('invite=..%2F..')).value, 'damaged');
  assert.equal(inviteHandoff('/c/spring-cup', q('')), null);
  assert.equal(inviteHandoff('/c/spring-cup/edit', q(`invite=${token}`)), null);
  assert.equal(inviteHandoff('//evil.example/c/x', q(`invite=${token}`)), null);
  const o = inviteCookieOptions(true);
  assert.ok(o.httpOnly && o.secure && o.sameSite === 'lax');
  for (const f of [
    'src/app/partner/join/PartnerJoinClient.jsx',
    'src/app/c/[slug]/GameClient.jsx',
    'src/components/competitions/retail/Entry.jsx',
  ])
    assert.doesNotMatch(read(f), /[?&](invite|token)=/, `${f}: no invitation in an address`);
});

test('addresses are read from a paste or a CSV, and sorted before anything is sent', () => {
  const list = parseRecipients(
    'name,email\nAda Byron <ADA@example.test>, ben@example.test\n"Lovelace, Cy",cy@example.test\nada@example.test\nnot-an-address@@x\nout@example.test\nin@example.test',
  );
  const plan = planRecipients(list, {
    participants: new Set(['in@example.test']),
    suppressed: new Set(['out@example.test']),
    invited: new Set(['ben@example.test']),
  });
  const of = (s) => plan.filter((r) => r.status === s).map((r) => r.email);
  assert.deepEqual(of('ready'), ['ada@example.test', 'cy@example.test']);
  assert.deepEqual(of('duplicate'), ['ada@example.test']);
  assert.deepEqual(of('already_invited'), ['ben@example.test']);
  assert.deepEqual(of('participant'), ['in@example.test']);
  assert.deepEqual(of('suppressed'), ['out@example.test']);
  assert.equal(of('invalid').length, 1);
  assert.equal(plan[0].name, 'Ada Byron');
  assert.equal(plan.find((r) => r.email === 'cy@example.test').name, 'Lovelace, Cy');
});

test('the database keeps a hash of an emailed invitation, and a retry sends the same link', () => {
  const m = newInviteMessage();
  assert.equal(hashToken(inviteTokenFor(m.messageId)), m.tokenHash);
  assert.notEqual(inviteTokenFor(m.messageId), m.tokenHash);
  const t = inviteOptOutToken('ada@example.test');
  assert.equal(emailFromOptOutToken(t), 'ada@example.test');
  assert.equal(emailFromOptOutToken(`${t.slice(0, -2)}xx`), null);
});

const GAME = {
  id: 'g1',
  name: 'Spring <b>Cup</b>',
  slug: 'spring-cup',
  starting_cash: 100000,
  rules: { startingCash: 100000 },
  time_zone: 'UTC',
  trading_starts_at: '2027-03-15T13:30:00Z',
  trading_ends_at: '2027-04-30T20:00:00Z',
  host_user_id: 'h1',
  host_display_name: 'Host',
};

test('what a host writes cannot add markup to an email', () => {
  const m = composeMessage('invitation', {
    game: GAME,
    host: '<script>x</script>',
    name: 'Ada',
    personalMessage: '<img src=x onerror=1>',
  });
  m.button.href = 'https://example.test/';
  const { html, text } = renderEmail(m);
  const lower = html.toLowerCase();
  for (const tag of ['<script', '<img', '<b>cup']) assert.equal(lower.includes(tag), false, tag);
  assert.ok(text.length > 50, 'a plain-text version for every email');
});

/** The outbox over plain arrays: what drainMessages reads and writes, and nothing else. */
function outbox(messages, { users = [], invites = [], suppressed = [] } = {}) {
  const tables = {
    hosted_competition_messages: messages,
    hosted_competitions: [GAME],
    hosted_competition_invites: invites,
    profiles: users,
    email_suppressions: suppressed,
    partners: [],
  };
  return {
    messages,
    async rpc(fn) {
      assert.equal(fn, 'hosted_competition_claim_messages');
      const due = messages.filter((m) => m.status === 'queued');
      due.forEach((m) => Object.assign(m, { status: 'sending', attempts: m.attempts + 1 }));
      return { data: due.map((m) => ({ ...m })), error: null };
    },
    from(name) {
      let out = tables[name];
      let patch = null;
      const q = {
        select: () => q,
        in: (k, v) => ((out = out.filter((r) => v.includes(r[k]))), q),
        eq: (k, v) => ((out = out.filter((r) => r[k] === v)), q),
        update: (p) => ((patch = p), q),
        maybeSingle: async () => ({ data: out[0] || null, error: null }),
        then: (ok) => {
          if (patch) out.forEach((r) => Object.assign(r, patch));
          return Promise.resolve({ data: out, error: null }).then(ok);
        },
      };
      return q;
    },
  };
}
const row = (o) => ({
  id: o.id,
  competition_id: 'g1',
  kind: 'approved',
  status: 'queued',
  attempts: 0,
  payload: {},
  user_id: null,
  invite_id: null,
  ...o,
});
const sender = (answer = () => ({ data: { id: 'p1' } })) => {
  const sent = [];
  return { sent, emails: { send: async (mail, opt) => (sent.push({ mail, opt }), answer(mail)) } };
};

test('the outbox sends once, respects a no, and says "sent" and not "delivered"', async () => {
  const off = { notifications_email_competitions: false };
  const db = outbox(
    [
      row({ id: 'm1', user_id: 'u1' }),
      row({ id: 'm2', user_id: 'u2', kind: 'announcement', payload: { body: 'Hello' } }),
      row({ id: 'm3', user_id: 'u2', kind: 'cancelled' }),
      row({ id: 'm4', invite_id: 'i1', kind: 'invitation' }),
      row({ id: 'm5', invite_id: 'i2', kind: 'invitation' }),
      row({ id: 'm6', invite_id: 'i3', kind: 'invitation' }),
    ],
    {
      users: [
        { id: 'u1', email: 'one@example.test', full_name: 'One' },
        { id: 'u2', email: 'two@example.test', full_name: 'Two', user_settings: off },
      ],
      invites: [
        { id: 'i1', recipient_email: 'new@example.test' },
        { id: 'i2', recipient_email: 'no@example.test' },
        { id: 'i3', recipient_email: 'gone@example.test', revoked_at: '2027-01-01T00:00:00Z' },
      ],
      suppressed: [{ email: 'no@example.test', reason: 'unsubscribed' }],
    },
  );
  const mail = sender();
  const r = await drainMessages(db, { client: mail });
  assert.equal(r.sent, 3);
  const status = Object.fromEntries(db.messages.map((m) => [m.id, m.status]));
  assert.deepEqual(status, {
    m1: 'sent',
    m2: 'suppressed', // switched off, and optional
    m3: 'sent', // switched off, and needed
    m4: 'sent',
    m5: 'suppressed',
    m6: 'failed', // revoked before it went out
  });
  assert.equal(new Set(mail.sent.map((s) => s.opt.idempotencyKey)).size, 3);
  const invitation = mail.sent.find((s) => s.mail.to === 'new@example.test').mail;
  assert.ok(invitation.headers['List-Unsubscribe'], 'an invitation carries a way to say no');
  assert.ok(invitation.html.includes(inviteTokenFor('m4')));
  assert.equal((await drainMessages(db, { client: mail })).sent, 0, 'nothing twice');
});

test('a provider that refuses is tried again later, and not for ever', async () => {
  const users = [{ id: 'u1', email: 'one@example.test' }];
  const down = () => ({ error: { name: 'application_error', message: 'x' } });
  let db = outbox([row({ id: 'm1', user_id: 'u1' })], { users });
  await drainMessages(db, { client: sender(down) });
  assert.equal(db.messages[0].status, 'queued');
  assert.ok(Date.parse(db.messages[0].next_attempt_at) > Date.now());
  db = outbox([row({ id: 'm1', user_id: 'u1', attempts: MAX_ATTEMPTS - 1 })], { users });
  await drainMessages(db, { client: sender(down) });
  assert.equal(db.messages[0].status, 'failed');
  /* Out of quota: the rest of the batch waits, and no try is counted. */
  db = outbox([row({ id: 'm1', user_id: 'u1' }), row({ id: 'm2', user_id: 'u1' })], { users });
  const full = sender(() => ({ error: { name: 'daily_quota_exceeded' } }));
  await drainMessages(db, { client: full });
  assert.equal(full.sent.length, 1);
  assert.ok(db.messages.every((m) => m.status === 'queued' && m.attempts === 0));
  /* No email service at all: nothing is claimed. */
  db = outbox([row({ id: 'm1', user_id: 'u1' })], { users });
  assert.equal((await drainMessages(db)).configured, false);
  assert.equal(db.messages[0].status, 'queued');
});

test('a delivery report counts only with a fresh, right signature', () => {
  const secret = `whsec_${Buffer.from('k'.repeat(24)).toString('base64')}`;
  const now = Date.parse('2027-01-10T12:00:00Z');
  const body = '{"type":"email.delivered"}';
  const at = String(now / 1000);
  const sig = `v1,${createHmac('sha256', Buffer.from('k'.repeat(24)))
    .update(`id.${at}.${body}`)
    .digest('base64')}`;
  const ok = { body, id: 'id', timestamp: at, signature: `v1,AAAA ${sig}`, secret, now };
  assert.equal(verifyWebhook(ok), true);
  assert.equal(verifyWebhook({ ...ok, body: `${body} ` }), false);
  assert.equal(verifyWebhook({ ...ok, signature: sig.replace('v1', 'v2') }), false);
  assert.equal(verifyWebhook({ ...ok, now: now + 6 * 60000 }), false);
  assert.equal(verifyWebhook({ ...ok, secret: '' }), false);
  assert.equal(settledAs('email.opened'), null);
  assert.equal(settledAs('email.bounced'), 'bounced');
});

test('a close is settled after the closing auction, and until the next open', () => {
  const at = (s) => settlingDay(new Date(s));
  assert.equal(at('2027-03-19T19:59:00Z'), null, 'still open');
  assert.equal(at('2027-03-19T20:10:00Z'), null, 'too early for a closing price');
  assert.equal(at('2027-03-19T20:20:00Z'), '2027-03-19');
  assert.equal(at('2027-03-21T15:00:00Z'), '2027-03-19', 'at the weekend, Friday');
  assert.equal(at('2027-03-22T13:00:00Z'), '2027-03-19', 'before the open on Monday');
  assert.equal(at('2027-03-22T14:00:00Z'), null);
});

test('results: ended early means that day, and someone who left holds no rank', () => {
  const g = { trading_ends_at: '2027-04-30T20:00:00Z', ended_at: '2027-03-20T02:00:00Z' };
  assert.equal(finalDayOf(g), '2027-03-19');
  const r = (id, returnPct) => ({
    participantId: id,
    displayName: id,
    equity: 100000 * (1 + returnPct / 100),
    startingCash: 100000,
    returnPct,
    trades: 3,
    maxDrawdown: 0,
    historyDays: 9,
  });
  const rows = finalRows(
    [r('a', 9), r('b', 5), r('c', 1)],
    [
      { participant_id: 'a', display_name: 'a', status: 'disqualified' },
      { participant_id: 'b', display_name: 'b', status: 'approved' },
      { participant_id: 'c', display_name: 'c', status: 'approved' },
    ],
    { minTradesToRank: 1 },
  );
  assert.deepEqual(
    rows.map((x) => [x.participantId, x.rank, x.status]),
    [
      ['b', 1, undefined],
      ['c', 2, undefined],
      ['a', null, 'disqualified'],
    ],
  );
});

test('full access takes the competition limit away, by clearing it', async () => {
  /* The account service adds what it is given, so a name that is left out would stay. */
  const meta = { provider: 'email', access_scope: 'competition', competition_slug: 'x' };
  const db = {
    auth: {
      admin: {
        listUsers: async () => ({ data: { users: [{ id: 'u1', email: 'a@example.test' }] } }),
        getUserById: async () => ({ data: { user: { id: 'u1', app_metadata: meta } } }),
        updateUserById: async (_id, { app_metadata: m }) => {
          for (const [k, v] of Object.entries(m)) {
            if (v === null) delete meta[k];
            else meta[k] = v;
          }
          return { error: null };
        },
      },
    },
    rpc: async () => ({ data: 'u1', error: null }),
    from: () => {
      const q = {
        select: () => q,
        ilike: () => q,
        eq: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: { id: 'u1' }, error: null }),
        then: (ok) => Promise.resolve({ data: [{ id: 'u1' }], error: null }).then(ok),
      };
      return q;
    },
  };
  assert.equal(await upgradeCompetitionAccount(db, 'a@example.test'), true);
  assert.deepEqual(meta, { provider: 'email' });
});

test('a competition-only account reaches what it needs and nothing else', () => {
  for (const p of [
    '/api/retail-competitions/signup',
    '/api/partner-invite',
    '/api/auth/verify-code',
  ])
    assert.equal(competitionApiAllowed(p), true, p);
  for (const p of [
    '/api/sonar/ask',
    '/api/retail-competitions-x',
    '/api/partner-invites',
    '/api/admin',
  ])
    assert.equal(competitionApiAllowed(p), false, p);
});

test('every refusal says what happened and what to do next', () => {
  for (const [code, e] of Object.entries(ENTRY)) {
    assert.ok(e.title && e.text, code);
    assert.doesNotMatch(`${e.title} ${e.text}`, /\b(error|null|undefined|token|RPC)\b/i, code);
    assert.equal(entryRefusal(code).body.code, code);
  }
});

test('a draft may be unfinished, and a competition without a market day cannot be published', () => {
  const now = new Date('2027-01-04T12:00:00Z');
  const bad = validateGameInput({
    name: 'Weekend',
    tradingStartsAt: '2027-01-09T15:00:00Z',
    tradingEndsAt: '2027-01-10T20:00:00Z',
  });
  assert.match(bad.errors.tradingEndsAt, /no market day/);
  const { fields } = validateGameInput({ name: 'No dates yet' });
  assert.ok(Object.keys(publishProblems({ ...fields, status: 'draft' }, now)).length);
});

test('a QR code is square, and grows with its address', () => {
  const a = qrMatrix('https://example.test/c/spring');
  const b = qrMatrix(`https://example.test/c/spring?invite=${'a'.repeat(43)}`);
  assert.ok(a.every((r) => r.length === a.length));
  assert.ok(b.length > a.length);
});
