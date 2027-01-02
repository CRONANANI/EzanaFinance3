'use client';

/**
 * The competition studio: six steps to create a competition, and the same six to edit one.
 *
 * A new competition becomes a draft on the server as soon as it has a name, and every change after
 * that is saved by itself a moment later, so closing the tab or changing computers loses nothing.
 * The browser keeps only the id of a draft on its way, which makes a repeated click the same draft.
 * A published competition is never saved by itself: its participants are told about every change.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { tradingDaysBetween } from '@/lib/competitions/retail/market-calendar';
import {
  ActionButton,
  Alert,
  Checkbox,
  Input,
  SkeletonText,
  Textarea,
  Toggle,
} from '@/components/ds';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import {
  describeRules,
  GROUP_TYPES,
  JOIN_MODES,
  LOCKED_AFTER_START,
  normalizeRules,
  PRESETS,
  RULE_DEFAULTS,
  SECURITY_CLASSES,
} from '@/lib/competitions/retail/rules';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import {
  COMMON_ZONES,
  fromZonedInput,
  isTimeZone,
  toZonedInput,
  zonedLabel,
} from '@/lib/competitions/retail/timezone';
import { api, money, sendAll } from './client';
import { Facts, Hero, Timeline } from './Landing';
import { Published } from './Published';
import { Confirm, Labelled, Notice } from './ui';

const BASE = '/partner-dashboard/competitions';
const STEPS = [
  'Details',
  'Schedule',
  'Market and portfolio',
  'Trading and scoring',
  'Access and invitations',
  'Review and publish',
];
const SAVE_AFTER_MS = 1200;

/* Server field -> the step it is on, so a refused save opens there. */
const FIELD_STEP = {
  name: 0,
  description: 0,
  bannerUrl: 0,
  hostDisplayName: 0,
  hostOrganization: 0,
  contactEmail: 0,
  expectedPlayers: 0,
  capacity: 0,
  registrationStartsAt: 1,
  registrationEndsAt: 1,
  tradingStartsAt: 1,
  tradingEndsAt: 1,
  timeZone: 1,
  startingCash: 2,
  minBuyPrice: 2,
  commissionValue: 2,
  minShortPrice: 3,
  shortCollateralPct: 3,
  borrowFeePct: 3,
  marginBorrowPct: 3,
  marginRatePct: 3,
  marginCallPct: 3,
  maxTradesPerDay: 3,
  positionLimitPct: 3,
  maxResets: 3,
  minTradesToRank: 3,
  password: 4,
};
const DATES = ['registrationStartsAt', 'registrationEndsAt', 'tradingStartsAt', 'tradingEndsAt'];
const COLUMN = {
  registrationStartsAt: 'registration_starts_at',
  registrationEndsAt: 'registration_ends_at',
  tradingStartsAt: 'trading_starts_at',
  tradingEndsAt: 'trading_ends_at',
};

const localZone = () => {
  const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isTimeZone(z) ? z : 'America/New_York';
};

const uuid = () =>
  crypto.randomUUID?.() ||
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16),
  );

function blankForm(preset) {
  return {
    name: '',
    description: '',
    groupType: '',
    bannerUrl: '',
    hostDisplayName: '',
    hostOrganization: '',
    contactEmail: '',
    expectedPlayers: '',
    capacity: '',
    timeZone: localZone(),
    registrationStartsAt: '',
    registrationEndsAt: '',
    tradingStartsAt: '',
    tradingEndsAt: '',
    visibility: 'unlisted',
    joinMode: 'invite',
    password: '',
    weeklySummary: false,
    inviteDefaults: { expiresInDays: '', maxUses: '', autoApprove: true },
    rules: { ...PRESETS[preset].rules },
    preset,
  };
}

function fromGame(g) {
  const zone = g.time_zone || 'America/New_York';
  const d = g.invite_defaults || {};
  const same = Object.entries(PRESETS).find(
    ([, p]) =>
      JSON.stringify({ ...normalizeRules(p.rules).rules, startingCash: 0 }) ===
      JSON.stringify({ ...normalizeRules(g.rules || {}).rules, startingCash: 0 }),
  );
  return {
    name: g.name === 'Untitled competition' ? '' : g.name,
    description: g.description || '',
    groupType: g.group_type || '',
    bannerUrl: g.banner_url || '',
    hostDisplayName: g.host_display_name || '',
    hostOrganization: g.host_organization || '',
    contactEmail: g.contact_email || '',
    expectedPlayers: g.expected_players ?? '',
    capacity: g.capacity ?? '',
    timeZone: zone,
    ...Object.fromEntries(DATES.map((k) => [k, toZonedInput(g[COLUMN[k]], zone)])),
    visibility: g.visibility,
    joinMode: g.join_mode,
    password: '',
    weeklySummary: Boolean(g.weekly_summary),
    inviteDefaults: {
      expiresInDays: d.expiresInDays ?? '',
      maxUses: d.maxUses ?? '',
      autoApprove: d.autoApprove !== false,
    },
    rules: { ...RULE_DEFAULTS, ...(g.rules || {}) },
    preset: same?.[0] || null,
  };
}

function toBody(form) {
  const num = (v) => (v === '' || v == null ? null : Number(v));
  const { preset: _p, password, rules, ...f } = form;
  return {
    ...f,
    ...(password ? { password } : {}),
    expectedPlayers: num(f.expectedPlayers),
    capacity: num(f.capacity),
    ...Object.fromEntries(DATES.map((k) => [k, fromZonedInput(f[k], f.timeZone).iso])),
    startingCash: rules.startingCash,
    rules,
  };
}

function Num({ id, label, value, onChange, error, hint, disabled, min, max, step = 'any' }) {
  return (
    <Input
      id={id}
      label={label}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      error={error}
      hint={hint}
      disabled={disabled}
    />
  );
}

function Choices({ name, value, onChange, options, disabled, legend }) {
  return (
    <fieldset className="hc-choices" disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="hc-radio">
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
          <span>
            <strong>{o.label}</strong>
            <span>{o.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function BannerField({ url, name, onChange, error }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const ref = useRef(null);
  async function pick(file) {
    if (!file) return;
    setMsg(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type))
      return setMsg('Use a JPG, PNG or WebP picture.');
    if (file.size > 4 * 1024 * 1024) return setMsg('Choose a picture of up to 4 MB.');
    setBusy(true);
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await fetch('/api/retail-competitions/banner', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (res.ok) onChange(data.url);
      else setMsg(data.error || 'The picture could not be uploaded.');
    } catch {
      setMsg('Could not connect. Try again.');
    }
    setBusy(false);
    if (ref.current) ref.current.value = '';
    return undefined;
  }
  return (
    <Labelled
      label="Banner"
      error={msg || error}
      hint="Optional. JPG, PNG or WebP, at least 800 by 280 pixels, up to 4 MB. It is cropped to a wide strip. Without one we draw one from the name."
    >
      <div className="hc-actions">
        <input
          ref={ref}
          id="st-banner"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={`Banner picture for ${name || 'the competition'}`}
          onChange={(e) => pick(e.target.files?.[0])}
        />
        <ActionButton icon="bi-image" loading={busy} onClick={() => ref.current?.click()}>
          {url ? 'Change picture' : 'Upload picture'}
        </ActionButton>
        {url ? (
          <ActionButton icon="bi-x-lg" onClick={() => onChange('')}>
            Remove
          </ActionButton>
        ) : null}
      </div>
    </Labelled>
  );
}

const SAVE_TEXT = {
  idle: '',
  saving: 'Saving',
  saved: 'Draft saved',
  error: 'Not saved yet. We keep trying.',
  held: 'Saved, except the highlighted fields',
};

export function Studio({ gameId: givenId }) {
  const router = useRouter();
  const [form, setForm] = useState(null);
  const [game, setGame] = useState(null);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(null);
  const [saving, setSaving] = useState('idle');
  const [changeNote, setChangeNote] = useState('');
  const [askPublish, setAskPublish] = useState(false);
  const [done, setDone] = useState(null);
  const id = useRef(givenId || null);
  const draftId = useRef(null);
  const sent = useRef('');
  const queue = useRef(Promise.resolve());
  const headRef = useRef(null);

  useEffect(() => {
    if (!givenId) {
      const want = new URLSearchParams(window.location.search).get('preset');
      draftId.current = uuid();
      const f = blankForm(PRESETS[want] ? want : 'casual');
      sent.current = JSON.stringify(toBody(f));
      setForm(f);
      return;
    }
    api(`/api/retail-competitions/${givenId}`).then((r) => {
      if (!r.ok) return setMsg({ text: r.data.error || 'The competition could not be loaded.' });
      const f = fromGame(r.data.game);
      sent.current = JSON.stringify(toBody(f));
      setGame(r.data.game);
      setForm(f);
      if (r.data.game.status === 'draft') {
        setStep(Math.min(5, r.data.game.studio_step || 0));
        setReached(5);
      } else setReached(5);
      return undefined;
    });
  }, [givenId]);

  const live = Boolean(game && game.status !== 'draft');
  const started = Boolean(
    live && game.trading_starts_at && Date.parse(game.trading_starts_at) <= Date.now(),
  );
  const check = useMemo(
    () => (form ? normalizeRules(form.rules, { startingCash: form.rules.startingCash }) : null),
    [form],
  );
  const dirty = form ? JSON.stringify(toBody(form)) !== sent.current : false;

  /* One save after another, so an older one can never arrive last. */
  const persist = useCallback((body, extra = {}) => {
    const run = async () => {
      const path = id.current
        ? `/api/retail-competitions/${id.current}`
        : '/api/retail-competitions';
      const r = await api(path, {
        method: id.current ? 'PATCH' : 'POST',
        body: { ...body, ...extra, ...(id.current ? {} : { clientDraftId: draftId.current }) },
      });
      if (r.ok) {
        sent.current = JSON.stringify(body);
        if (!id.current) {
          id.current = r.data.game.id;
          /* The address now names the draft, without loading the page again. */
          window.history.replaceState(null, '', `${BASE}/${r.data.game.id}/edit`);
        }
        setGame(r.data.game);
      }
      return r;
    };
    queue.current = queue.current.then(run, run);
    return queue.current;
  }, []);

  const auto = form && !live && dirty && (id.current || form.name.trim().length >= 3);
  useEffect(() => {
    if (!auto || busy || done) return undefined;
    const t = setTimeout(
      async () => {
        setSaving('saving');
        const r = await persist(toBody(form), { autosave: true, studioStep: step });
        const held = r.data?.fields && Object.keys(r.data.fields).length;
        setSaving(r.ok ? (held ? 'held' : 'saved') : 'error');
        if (r.ok)
          setFields((was) => ({
            ...Object.fromEntries(Object.entries(was).filter(([k]) => r.data.fields?.[k])),
            ...(r.data.fields || {}),
          }));
      },
      saving === 'error' ? 8000 : SAVE_AFTER_MS,
    );
    return () => clearTimeout(t);
  }, [auto, form, step, busy, done, persist, saving]);

  useEffect(() => {
    if (!dirty || done) return undefined;
    const ask = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty, done]);

  if (done) return <Published game={done.game} inviteUrl={done.inviteUrl} />;
  if (!form) return msg ? <Notice msg={msg} /> : <SkeletonText lines={8} />;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setRule = (k, v) => setForm((f) => ({ ...f, preset: null, rules: { ...f.rules, [k]: v } }));
  const err = (k) => fields[k] || check?.errors?.[k];
  const locked = (k) => started && LOCKED_AFTER_START.includes(k);
  const r = form.rules;
  const body = toBody(form);
  const skipped = DATES.map((k) => [k, fromZonedInput(form[k], form.timeZone).note]).filter(
    ([, n]) => n,
  );

  function go(to) {
    setMsg(null);
    setStep(to);
    setReached((n) => Math.max(n, to));
    /* Coming back later opens the same step. Behind the saves, and nothing to say if it fails. */
    if (id.current && !live)
      queue.current = queue.current.then(() =>
        api(`/api/retail-competitions/${id.current}`, {
          method: 'PATCH',
          body: { autosave: true, studioStep: to },
        }),
      );
    requestAnimationFrame(() => headRef.current?.focus());
  }

  /* Next asks only about this step: what is missing later is shown in the review. */
  function next() {
    const local = {};
    if (step === 0 && form.name.trim().length < 3)
      local.name = 'Give the competition a name of at least 3 characters.';
    if (step === 1) {
      const [rs, re, ts, te] = DATES.map((k) => (body[k] ? Date.parse(body[k]) : null));
      if (!ts) local.tradingStartsAt = 'Choose when trading starts.';
      if (!te) local.tradingEndsAt = 'Choose when trading ends.';
      if (ts && te && te <= ts) local.tradingEndsAt = 'Trading must end after it starts.';
      if (rs && ts && rs > ts)
        local.registrationStartsAt = 'Registration must open before trading starts.';
      if (re && rs && re < rs) local.registrationEndsAt = 'Registration must close after it opens.';
      else if (re && te && re > te)
        local.registrationEndsAt = 'Registration must close before trading ends.';
    }
    if (step === 4 && form.joinMode === 'password' && !form.password && !game?.has_password)
      local.password = 'Set the password participants will use.';
    const ruleErr = Object.keys(check.errors).filter((k) => FIELD_STEP[k] === step);
    setFields((f) => ({
      ...Object.fromEntries(Object.entries(f).filter(([k]) => FIELD_STEP[k] !== step)),
      ...local,
    }));
    if (Object.keys(local).length || ruleErr.length)
      return setMsg({ text: 'Check the highlighted fields.' });
    return go(step + 1);
  }

  async function save() {
    setBusy('save');
    setMsg(null);
    const res = await persist(body, live ? { changeNote } : {});
    setBusy(null);
    if (!res.ok) return refuse(res);
    setFields({});
    setSaving('saved');
    if (live) {
      sendAll(id.current);
      router.push(`${BASE}/${id.current}`);
    } else
      setMsg({
        tone: 'success',
        text: 'Draft saved. Come back to it from Competitions at any time.',
      });
    return undefined;
  }

  function refuse(res) {
    const f = res.data.fields || {};
    setFields(f);
    const first = Object.keys(f).find((k) => k in FIELD_STEP);
    if (first) setStep(FIELD_STEP[first]);
    setMsg({ text: res.data.error || 'This could not be saved.' });
    return null;
  }

  async function publish() {
    setAskPublish(false);
    setBusy('publish');
    setMsg(null);
    const saved = await persist(body);
    const p = saved.ok
      ? await api(`/api/retail-competitions/${id.current}/status`, {
          method: 'POST',
          body: { action: 'publish' },
        })
      : saved;
    setBusy(null);
    if (!p.ok) return refuse(p);
    sent.current = JSON.stringify(body);
    window.history.replaceState(null, '', `${BASE}/${id.current}/published`);
    window.scrollTo({ top: 0 });
    return setDone({ game: p.data.game, inviteUrl: p.data.inviteUrl || null });
  }

  const preview = {
    name: form.name,
    description: form.description,
    bannerUrl: form.bannerUrl,
    host: { name: form.hostDisplayName || 'You', organization: form.hostOrganization },
    phase: 'registration',
    phaseLabel: 'Registration open',
    rules: check.rules,
    ruleLines: describeRules(check.rules),
    players: 0,
    capacity: body.capacity,
    registrationOpen: true,
    ...Object.fromEntries(DATES.map((k) => [k, body[k]])),
    tradingDays:
      body.tradingStartsAt && body.tradingEndsAt
        ? tradingDaysBetween(body.tradingStartsAt, body.tradingEndsAt)
        : null,
  };
  const missing = [
    ...(form.name.trim().length < 3 ? [['name', 'Name the competition.']] : []),
    ...(!body.tradingStartsAt
      ? [['tradingStartsAt', 'Choose when trading starts.']]
      : Date.parse(body.tradingStartsAt) <= Date.now() && !live
        ? [['tradingStartsAt', 'Trading must start in the future.']]
        : []),
    ...(!body.tradingEndsAt ? [['tradingEndsAt', 'Choose when trading ends.']] : []),
    ...(form.joinMode === 'password' && !form.password && !game?.has_password
      ? [['password', 'Set the competition password.']]
      : []),
    ...Object.entries({ ...check.errors, ...fields }),
  ].filter(([k], i, a) => a.findIndex(([x]) => x === k) === i);
  const mode = JOIN_MODES.find((m) => m.value === form.joinMode);
  const zones = [...new Set([form.timeZone, localZone(), ...COMMON_ZONES])].map((z) => ({
    value: z,
    label: z.replace(/_/g, ' ').replace('/', ': '),
  }));
  const date = (k, label, hint, disabled) => (
    <Input
      id={`st-${k}`}
      label={label}
      type="datetime-local"
      value={form[k]}
      onChange={(e) => set(k, e.target.value)}
      error={err(k)}
      hint={hint}
      disabled={disabled}
    />
  );

  return (
    <div className="hc-studio">
      <div className="hc-studio-top">
        <ol className="hc-steps" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                aria-current={step === i ? 'step' : undefined}
                disabled={i > reached}
                data-done={i < reached && i !== step ? '' : undefined}
                onClick={() => go(i)}
              >
                <span className="hc-step-n" aria-hidden="true">
                  {i < step ? <i className="bi bi-check-lg" /> : i + 1}
                </span>
                <span>{s}</span>
              </button>
            </li>
          ))}
        </ol>
        <span className="hc-save-state" role="status" data-state={saving}>
          {live
            ? dirty
              ? 'Changes not saved yet'
              : ''
            : SAVE_TEXT[dirty && saving === 'saved' ? 'idle' : saving]}
        </span>
      </div>

      {live ? (
        <Alert tone="info">
          {started
            ? 'Trading is under way. Settings that would change results are locked. Participants are told about every other change to the rules or dates.'
            : 'This competition is published. Participants are told about every change to the rules or dates.'}
        </Alert>
      ) : null}

      <div className={`hc-studio-grid${step === 5 ? ' hc-studio-grid--wide' : ''}`}>
        <div className="hc-studio-form">
          <h2 className="hc-step-title" tabIndex={-1} ref={headRef}>
            {STEPS[step]}
          </h2>

          {step === 0 ? (
            <div className="hc-form">
              <div className="hc-wide">
                <Input
                  id="st-name"
                  label="Competition name"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={err('name')}
                  maxLength={80}
                  placeholder="Spring Investment Challenge"
                  required
                />
              </div>
              <div className="hc-wide">
                <Textarea
                  id="st-desc"
                  label="Description"
                  rows={4}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => set('description', e.target.value)}
                  hint="A few sentences: who it is for, and why they will enjoy it."
                />
              </div>
              <div className="hc-wide">
                <BannerField
                  url={form.bannerUrl}
                  name={form.name}
                  onChange={(u) => set('bannerUrl', u)}
                  error={err('bannerUrl')}
                />
              </div>
              <Input
                id="st-host"
                label="Host name"
                value={form.hostDisplayName}
                onChange={(e) => set('hostDisplayName', e.target.value)}
                maxLength={60}
                hint="Shown to participants. Empty: your partner name."
              />
              <Input
                id="st-org"
                label="Organization or institution"
                value={form.hostOrganization}
                onChange={(e) => set('hostOrganization', e.target.value)}
                maxLength={100}
                hint="Optional."
              />
              <Input
                id="st-contact"
                label="Contact email for participants"
                type="email"
                value={form.contactEmail}
                onChange={(e) => set('contactEmail', e.target.value)}
                error={err('contactEmail')}
                hint="Optional. Shown on the page, and replies to emails go here."
              />
              <Labelled label="Group">
                <EzDropdown
                  block
                  label="Group"
                  options={GROUP_TYPES.map((g) => ({ value: g.value, label: g.label }))}
                  value={form.groupType}
                  onChange={(v) => set('groupType', v)}
                />
              </Labelled>
              <Input
                id="st-expected"
                label="Expected participants"
                type="number"
                min="1"
                value={form.expectedPlayers}
                onChange={(e) => set('expectedPlayers', e.target.value)}
                error={err('expectedPlayers')}
                hint="Your estimate. It limits nothing."
              />
              <Input
                id="st-cap"
                label="Participant limit"
                type="number"
                min="2"
                max="10000"
                value={form.capacity}
                onChange={(e) => set('capacity', e.target.value)}
                error={err('capacity')}
                hint="Optional. Registration stops when it is reached."
              />
            </div>
          ) : null}

          {step === 1 ? (
            <div className="hc-form">
              <div className="hc-wide">
                <Labelled
                  label="Time zone"
                  hint="Every date below is in this time zone. Participants see them in their own."
                  error={err('timeZone')}
                >
                  <EzDropdown
                    block
                    label="Time zone"
                    options={zones}
                    value={form.timeZone}
                    onChange={(v) => set('timeZone', v)}
                    disabled={started}
                  />
                </Labelled>
              </div>
              {date(
                'registrationStartsAt',
                'Registration opens',
                'Empty: as soon as you publish.',
                started,
              )}
              {date('registrationEndsAt', 'Registration closes', 'Empty: open until trading ends.')}
              {date(
                'tradingStartsAt',
                'Trading starts',
                'US markets open at 9:30 a.m. New York time.',
                started,
              )}
              {date(
                'tradingEndsAt',
                'Trading ends',
                started
                  ? 'You can move it later, not earlier.'
                  : 'US markets close at 4 p.m. New York time.',
              )}
              {skipped.map(([k, note]) => (
                <div className="hc-wide" key={k}>
                  <Alert tone="warning">
                    {note === 'skipped'
                      ? 'The clocks go forward that night, so one of these times does not exist. It is saved as '
                      : 'The clocks go back that night, so one of these times happens twice. The first is used: '}
                    {zonedLabel(body[k], form.timeZone)}.
                  </Alert>
                </div>
              ))}
              <div className="hc-wide">
                <Toggle
                  label="Practice period"
                  checked={r.practicePeriod}
                  onChange={(e) => setRule('practicePeriod', e.target.checked)}
                  disabled={locked('practicePeriod')}
                />
                <p className="hc-field-hint">
                  Participants can trade from the moment they join. When trading starts, every
                  portfolio goes back to its starting cash and practice trades do not count.
                </p>
              </div>
              <div className="hc-wide">
                <h3 className="hc-sub-title">How it plays out</h3>
                <Timeline
                  game={{ ...preview, publishedAt: game?.published_at }}
                  zone={form.timeZone}
                />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="hc-stack-lg">
              <div>
                <h3 className="hc-sub-title">Start from a template</h3>
                <Choices
                  name="preset"
                  legend="Template"
                  disabled={started}
                  value={form.preset}
                  onChange={(key) =>
                    setForm((f) => ({
                      ...f,
                      preset: key,
                      rules: {
                        ...PRESETS[key].rules,
                        startingCash: f.rules.startingCash,
                        practicePeriod: f.rules.practicePeriod,
                      },
                    }))
                  }
                  options={Object.entries(PRESETS).map(([value, p]) => ({
                    value,
                    label: p.label,
                    hint: p.hint,
                  }))}
                />
                {!form.preset ? (
                  <p className="hc-field-hint">
                    You have changed the rules, so this is your own set.
                  </p>
                ) : null}
              </div>
              <div className="hc-form">
                <Num
                  id="st-cash"
                  label="Starting cash (virtual US dollars)"
                  min={1000}
                  max={10000000}
                  step="1000"
                  value={r.startingCash}
                  onChange={(v) =>
                    setForm((f) => ({ ...f, rules: { ...f.rules, startingCash: v } }))
                  }
                  error={err('startingCash')}
                  hint="The same for everyone. Fixed once the first person joins."
                  disabled={locked('startingCash')}
                />
                <Num
                  id="st-minbuy"
                  label="Lowest share price to buy"
                  min={0}
                  value={r.minBuyPrice}
                  onChange={(v) => setRule('minBuyPrice', v)}
                  error={err('minBuyPrice')}
                  hint="Keeps out very cheap, easily moved stocks."
                  disabled={locked('minBuyPrice')}
                />
                <Labelled label="Commission">
                  <EzDropdown
                    block
                    label="Commission"
                    options={[
                      { value: 'flat', label: 'A fixed amount for each trade' },
                      { value: 'percent', label: 'A percentage of each trade' },
                    ]}
                    value={r.commissionType}
                    onChange={(v) => setRule('commissionType', v)}
                    disabled={locked('commissionType')}
                  />
                </Labelled>
                <Num
                  id="st-comm"
                  label={r.commissionType === 'percent' ? 'Commission (%)' : 'Commission ($)'}
                  min={0}
                  value={r.commissionValue}
                  onChange={(v) => setRule('commissionValue', v)}
                  error={err('commissionValue')}
                  hint="0 for none."
                  disabled={locked('commissionValue')}
                />
              </div>
              <div>
                <h3 className="hc-sub-title">What can be traded</h3>
                <ul className="hc-markets">
                  {SECURITY_CLASSES.map((s) => (
                    <li key={s.key} data-on={s.enabled ? '' : undefined}>
                      <i
                        className={`bi ${s.enabled ? 'bi-check-circle' : 'bi-dash-circle'}`}
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{s.label}</strong>
                        <span>
                          {s.enabled
                            ? 'Listed on NYSE, Nasdaq, NYSE American, NYSE Arca or Cboe.'
                            : `Not available yet. ${s.reason}`}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="hc-sub-title">Order types</h3>
                <Checkbox label="Market orders" checked disabled onChange={() => {}} />
                <Checkbox
                  label="Limit orders"
                  checked={r.orderTypes.limit}
                  onChange={(e) =>
                    setRule('orderTypes', { ...r.orderTypes, limit: e.target.checked })
                  }
                />
                <Checkbox
                  label="Stop orders"
                  checked={r.orderTypes.stop}
                  onChange={(e) =>
                    setRule('orderTypes', { ...r.orderTypes, stop: e.target.checked })
                  }
                />
                <p className="hc-field-hint">
                  Limit and stop orders are checked several times a day during market hours, not
                  every second, and fill at the price at that moment.
                </p>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="hc-stack-lg">
              <div>
                <h3 className="hc-sub-title">Ranking</h3>
                <p className="hc-body">Participants are ranked by total return on starting cash.</p>
                <ol className="hc-list">
                  {TIE_RULES.slice(1).map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ol>
                <div className="hc-form">
                  <Num
                    id="st-mintr"
                    label="Trades needed to be ranked"
                    min={0}
                    max={100}
                    step="1"
                    value={r.minTradesToRank}
                    onChange={(v) => setRule('minTradesToRank', v)}
                    error={err('minTradesToRank')}
                    hint="Below this, participants are listed without a rank."
                  />
                </div>
              </div>
              <div>
                <h3 className="hc-sub-title">Limits</h3>
                <div className="hc-form">
                  <Num
                    id="st-pos"
                    label="Most of a portfolio in one stock (%)"
                    min={1}
                    max={100}
                    value={r.positionLimitPct}
                    onChange={(v) => setRule('positionLimitPct', v)}
                    error={err('positionLimitPct')}
                    hint="100 for no limit. Checked when an order is placed."
                    disabled={locked('positionLimitPct')}
                  />
                  <Num
                    id="st-mtd"
                    label="Most trades in a day"
                    min={1}
                    max={500}
                    step="1"
                    value={r.maxTradesPerDay}
                    onChange={(v) => setRule('maxTradesPerDay', v)}
                    error={err('maxTradesPerDay')}
                    hint="Empty for no limit."
                    disabled={locked('maxTradesPerDay')}
                  />
                </div>
              </div>
              <details
                className="hc-more"
                open={
                  r.shortSelling ||
                  r.margin ||
                  Object.keys(check.errors).some((k) => FIELD_STEP[k] === 3)
                }
              >
                <summary>
                  Advanced settings
                  <i className="bi bi-chevron-down" aria-hidden="true" />
                </summary>
                <div className="hc-stack-lg">
                  <div className="hc-stack">
                    <Toggle
                      label="Day trading"
                      checked={r.dayTrading}
                      onChange={(e) => setRule('dayTrading', e.target.checked)}
                      disabled={locked('dayTrading')}
                    />
                    <p className="hc-field-hint">
                      Off: a stock bought today can be sold from the next market day.
                    </p>
                    <Toggle
                      label="Fractional shares"
                      checked={r.fractionalShares}
                      onChange={(e) => setRule('fractionalShares', e.target.checked)}
                      disabled={locked('fractionalShares')}
                    />
                    <p className="hc-field-hint">On: participants can buy part of a share.</p>
                  </div>
                  <div className="hc-stack">
                    <Toggle
                      label="Short selling"
                      checked={r.shortSelling}
                      onChange={(e) => setRule('shortSelling', e.target.checked)}
                      disabled={locked('shortSelling')}
                    />
                    <p className="hc-field-hint">
                      Participants can profit from a falling price, and lose from a rising one.
                    </p>
                    {r.shortSelling ? (
                      <div className="hc-form">
                        <Num
                          id="st-minshort"
                          label="Lowest share price to short"
                          min={0}
                          value={r.minShortPrice}
                          onChange={(v) => setRule('minShortPrice', v)}
                          error={err('minShortPrice')}
                          disabled={locked('minShortPrice')}
                        />
                        <Num
                          id="st-coll"
                          label="Collateral (% of the short value)"
                          min={100}
                          max={300}
                          value={r.shortCollateralPct}
                          onChange={(v) => setRule('shortCollateralPct', v)}
                          error={err('shortCollateralPct')}
                          disabled={locked('shortCollateralPct')}
                        />
                        <Num
                          id="st-borrow"
                          label="Borrowing fee (% a year)"
                          min={0}
                          max={50}
                          value={r.borrowFeePct}
                          onChange={(v) => setRule('borrowFeePct', v)}
                          error={err('borrowFeePct')}
                          disabled={locked('borrowFeePct')}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="hc-stack">
                    <Toggle
                      label="Borrowing (margin)"
                      checked={r.margin}
                      onChange={(e) => setRule('margin', e.target.checked)}
                      disabled={locked('margin')}
                    />
                    <p className="hc-field-hint">
                      Participants can buy for more than their cash, and pay interest on it.
                    </p>
                    {r.margin ? (
                      <div className="hc-form">
                        <Num
                          id="st-mb"
                          label="Borrow up to (% of starting cash)"
                          min={0}
                          max={100}
                          value={r.marginBorrowPct}
                          onChange={(v) => setRule('marginBorrowPct', v)}
                          error={err('marginBorrowPct')}
                          disabled={locked('marginBorrowPct')}
                        />
                        <Num
                          id="st-mr"
                          label="Interest (% a year)"
                          min={0}
                          max={30}
                          value={r.marginRatePct}
                          onChange={(v) => setRule('marginRatePct', v)}
                          error={err('marginRatePct')}
                          disabled={locked('marginRatePct')}
                        />
                        <Num
                          id="st-mc"
                          label="Stop new positions below (% equity)"
                          min={10}
                          max={90}
                          value={r.marginCallPct}
                          onChange={(v) => setRule('marginCallPct', v)}
                          error={err('marginCallPct')}
                          disabled={locked('marginCallPct')}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="hc-stack">
                    <Toggle
                      label="Portfolio resets"
                      checked={r.resets}
                      onChange={(e) => setRule('resets', e.target.checked)}
                    />
                    <p className="hc-field-hint">
                      A participant can go back to the starting cash. Earlier trades stay on record.
                    </p>
                    {r.resets ? (
                      <div className="hc-form">
                        <Num
                          id="st-resets"
                          label="Resets for each participant"
                          min={1}
                          max={20}
                          step="1"
                          value={r.maxResets}
                          onChange={(v) => setRule('maxResets', v)}
                          error={err('maxResets')}
                        />
                        <Input
                          id="st-cutoff"
                          label="Last day for a reset"
                          type="datetime-local"
                          value={toZonedInput(r.resetCutoff, form.timeZone)}
                          onChange={(e) =>
                            setRule(
                              'resetCutoff',
                              fromZonedInput(e.target.value, form.timeZone).iso,
                            )
                          }
                          hint="Optional."
                        />
                      </div>
                    ) : null}
                  </div>
                  <div>
                    <h4 className="hc-sub-title">Not available yet</h4>
                    <ul className="hc-list">
                      <li>A limit for each sector: needs sector data when an order is placed.</li>
                      <li>A minimum number of holdings at the end.</li>
                      <li>Assignments: graded tasks are not ready for hosts yet.</li>
                    </ul>
                  </div>
                </div>
              </details>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="hc-stack-lg">
              <div>
                <h3 className="hc-sub-title">Who can join</h3>
                <Choices
                  name="join"
                  legend="Who can join"
                  value={form.joinMode}
                  onChange={(v) => set('joinMode', v)}
                  options={JOIN_MODES}
                />
              </div>
              {form.joinMode === 'password' ? (
                <div className="hc-form">
                  <Input
                    id="st-pass"
                    label="Competition password"
                    type="text"
                    value={form.password}
                    onChange={(e) => set('password', e.target.value)}
                    error={err('password')}
                    hint={
                      game?.has_password
                        ? 'Empty: keep the current password.'
                        : '6 to 64 characters. Share it with the page link. We store it scrambled and cannot show it again.'
                    }
                    autoComplete="off"
                  />
                </div>
              ) : null}
              {['invite', 'request'].includes(form.joinMode) ? (
                <div>
                  <h3 className="hc-sub-title">
                    {form.joinMode === 'invite' ? 'Your first invitation link' : 'Invitations'}
                  </h3>
                  {form.joinMode === 'invite' && !live ? (
                    <p className="hc-body">
                      It is created when you publish, and shown to you right away. You can make more
                      later, or send personal invitations by email.
                    </p>
                  ) : null}
                  {form.joinMode === 'invite' && !live ? (
                    <div className="hc-form">
                      <Input
                        id="st-ivd"
                        label="Expires after (days)"
                        type="number"
                        min="1"
                        max="365"
                        value={form.inviteDefaults.expiresInDays}
                        onChange={(e) =>
                          set('inviteDefaults', {
                            ...form.inviteDefaults,
                            expiresInDays: e.target.value,
                          })
                        }
                        hint="Empty: it does not expire."
                      />
                      <Input
                        id="st-ivu"
                        label="Most people who can use it"
                        type="number"
                        min="1"
                        value={form.inviteDefaults.maxUses}
                        onChange={(e) =>
                          set('inviteDefaults', { ...form.inviteDefaults, maxUses: e.target.value })
                        }
                        hint="Empty: no limit."
                      />
                      <div className="hc-wide">
                        <Checkbox
                          label="Let people in as soon as they register"
                          checked={form.inviteDefaults.autoApprove}
                          onChange={(e) =>
                            set('inviteDefaults', {
                              ...form.inviteDefaults,
                              autoApprove: e.target.checked,
                            })
                          }
                        />
                        <p className="hc-field-hint">
                          Off: you approve each person who uses the link.
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {form.joinMode === 'request' ? (
                    <p className="hc-body">
                      Someone with an invitation from you does not need approval, unless you choose
                      so when you make the invitation.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div>
                <h3 className="hc-sub-title">Two kinds of link</h3>
                <ul className="hc-list">
                  <li>
                    <strong>The competition page</strong> shows what the competition is about.{' '}
                    {form.joinMode === 'invite'
                      ? 'On its own it lets nobody in.'
                      : 'You can post it anywhere.'}
                  </li>
                  <li>
                    <strong>A private invitation</strong> lets in whoever holds it, until it expires
                    or you turn it off. Send it only to people you want to take part.
                  </li>
                </ul>
              </div>
              <div>
                <h3 className="hc-sub-title">Visibility</h3>
                <Toggle
                  label="List in the public directory"
                  checked={form.visibility === 'public'}
                  onChange={(e) => set('visibility', e.target.checked ? 'public' : 'unlisted')}
                />
                <p className="hc-field-hint">
                  {form.visibility === 'public'
                    ? 'Anyone browsing competitions on Ezana can find it, read about it and see the standings.'
                    : form.joinMode === 'invite'
                      ? 'Without a working invitation, the page does not even show the name.'
                      : 'Only people with the link find it, and only participants see the standings.'}
                </p>
              </div>
              <div>
                <h3 className="hc-sub-title">Weekly email</h3>
                <Toggle
                  label="Send participants their rank each week"
                  checked={form.weeklySummary}
                  onChange={(e) => set('weeklySummary', e.target.checked)}
                />
                <p className="hc-field-hint">
                  After the last market close of the week. Each participant can switch it off.
                </p>
              </div>
              <p className="hc-muted">
                Participants see each other&apos;s leaderboard name, return, portfolio value and
                number of trades. Never emails or holdings.
              </p>
            </div>
          ) : null}

          {step === 5 ? (
            <div className="hc-stack-lg">
              {missing.length ? (
                <Alert tone="warning" title="Before you can publish">
                  <ul className="hc-list">
                    {missing.map(([k, t]) => (
                      <li key={k}>
                        {t}{' '}
                        <button
                          type="button"
                          className="hc-inline"
                          onClick={() => go(FIELD_STEP[k] ?? 0)}
                        >
                          Fix
                        </button>
                      </li>
                    ))}
                  </ul>
                </Alert>
              ) : null}
              {[
                [
                  0,
                  'Details',
                  [
                    ['Name', form.name || 'Not set'],
                    [
                      'Host',
                      [form.hostDisplayName || 'Your partner name', form.hostOrganization]
                        .filter(Boolean)
                        .join(', '),
                    ],
                    ['Contact', form.contactEmail || 'None'],
                    ['Participant limit', form.capacity || 'None'],
                  ],
                ],
                [
                  1,
                  'Schedule',
                  [
                    ['Time zone', form.timeZone.replace(/_/g, ' ')],
                    [
                      'Registration',
                      `${body.registrationStartsAt ? zonedLabel(body.registrationStartsAt, form.timeZone) : 'From publication'} to ${zonedLabel(body.registrationEndsAt || body.tradingEndsAt, form.timeZone) || 'the end'}`,
                    ],
                    [
                      'Trading',
                      body.tradingStartsAt && body.tradingEndsAt
                        ? `${zonedLabel(body.tradingStartsAt, form.timeZone)} to ${zonedLabel(body.tradingEndsAt, form.timeZone)}`
                        : 'Not set',
                    ],
                    ['Practice', r.practicePeriod ? 'Yes, then portfolios reset' : 'No'],
                  ],
                ],
                [
                  2,
                  'Market and portfolio',
                  [
                    ['Starting cash', money(r.startingCash).replace('.00', '')],
                    ['Can be traded', 'US stocks and ETFs'],
                    [
                      'Commission',
                      r.commissionValue > 0
                        ? r.commissionType === 'percent'
                          ? `${r.commissionValue}% of each trade`
                          : `${money(r.commissionValue)} for each trade`
                        : 'None',
                    ],
                  ],
                ],
                [
                  3,
                  'Trading and scoring',
                  [
                    ['Ranked by', 'Total return on starting cash'],
                    ['Trades to be ranked', r.minTradesToRank || 'None needed'],
                    ['Rules', describeRules(check.rules).slice(4).join('. ')],
                  ],
                ],
                [
                  4,
                  'Access',
                  [
                    ['Who can join', mode?.label],
                    ['Directory', form.visibility === 'public' ? 'Listed' : 'Not listed'],
                    ...(form.joinMode === 'invite' && !live
                      ? [
                          [
                            'First link',
                            `${form.inviteDefaults.maxUses ? `For ${form.inviteDefaults.maxUses} people` : 'No limit'}, ${form.inviteDefaults.expiresInDays ? `${form.inviteDefaults.expiresInDays} days` : 'does not expire'}, ${form.inviteDefaults.autoApprove ? 'joins at once' : 'you approve'}`,
                          ],
                        ]
                      : []),
                    ['Weekly email', form.weeklySummary ? 'On' : 'Off'],
                  ],
                ],
              ].map(([at, title, rows]) => (
                <section key={title} className="hc-review" aria-label={title}>
                  <div className="hc-block-head">
                    <h3 className="hc-sub-title">{title}</h3>
                    <ActionButton size="sm" icon="bi-pencil" onClick={() => go(at)}>
                      Edit<span className="sr-only"> {title}</span>
                    </ActionButton>
                  </div>
                  <dl>
                    {rows.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              {live ? (
                <Textarea
                  id="st-note"
                  label="A note for participants about what changed"
                  rows={2}
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  hint="Optional. Sent with the change."
                  maxLength={300}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        <aside className="hc-studio-side" aria-label="What participants will see">
          <div className="hc-preview">
            <p className="hc-preview-tag">What participants will see</p>
            <Hero game={preview} compact>
              <span className="ds-act ds-act--primary" aria-hidden="true">
                {form.joinMode === 'request' ? 'Ask to join' : 'Join competition'}
              </span>
            </Hero>
            {step === 5 ? <Facts game={preview} /> : null}
          </div>
        </aside>
      </div>

      <Notice msg={msg} />
      <div className="hc-studio-foot">
        <div className="hc-actions">
          {step > 0 ? (
            <ActionButton icon="bi-arrow-left" onClick={() => go(step - 1)}>
              Back
            </ActionButton>
          ) : (
            <Link className="hc-link" href={live ? `${BASE}/${id.current}` : BASE}>
              Close
            </Link>
          )}
        </div>
        <div className="hc-actions">
          {!live ? (
            <ActionButton
              className="hc-wide-only"
              loading={busy === 'save'}
              disabled={Boolean(busy) || form.name.trim().length < 3}
              onClick={save}
            >
              Save draft
            </ActionButton>
          ) : null}
          {live && step === 5 ? (
            <ActionButton
              variant="primary"
              loading={busy === 'save'}
              disabled={Boolean(busy) || !dirty}
              onClick={save}
            >
              Save changes
            </ActionButton>
          ) : null}
          {step < 5 ? (
            <ActionButton variant="primary" iconEnd="bi-arrow-right" onClick={next}>
              {step === 4 ? 'Review' : 'Continue'}
            </ActionButton>
          ) : !live ? (
            <ActionButton
              variant="primary"
              loading={busy === 'publish'}
              disabled={Boolean(busy) || missing.length > 0}
              onClick={() => setAskPublish(true)}
            >
              Publish competition
            </ActionButton>
          ) : null}
        </div>
      </div>
      <Confirm
        open={askPublish}
        title="Publish this competition?"
        action="Publish competition"
        onClose={() => setAskPublish(false)}
        onConfirm={publish}
      >
        <p className="hc-body">
          {form.visibility === 'public'
            ? 'It appears in the public directory.'
            : 'It stays out of the public directory.'}{' '}
          {body.registrationStartsAt && Date.parse(body.registrationStartsAt) > Date.now()
            ? `Registration opens ${zonedLabel(body.registrationStartsAt, form.timeZone)}.`
            : 'People can register right away.'}{' '}
          Nobody is emailed: you choose whom to invite next.
        </p>
        <p className="hc-muted">
          You can still change the dates and rules until trading starts. Starting cash is fixed once
          someone has joined.
        </p>
      </Confirm>
    </div>
  );
}
