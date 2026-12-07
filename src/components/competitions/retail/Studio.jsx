'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Checkbox, Input, SkeletonText, Textarea, Toggle } from '@/components/ds';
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
import { api, fromLocalInput, safeStore, toLocalInput } from './client';

const STEPS = ['Basics', 'Dates', 'Cash and securities', 'Trading rules', 'Joining', 'Review'];
const DRAFT_KEY = 'ez-hc-studio-draft';

/* Map server field keys to the step they live on, so a failed save jumps there. */
const FIELD_STEP = {
  name: 0,
  bannerUrl: 0,
  expectedPlayers: 0,
  registrationStartsAt: 1,
  registrationEndsAt: 1,
  tradingStartsAt: 1,
  tradingEndsAt: 1,
  startingCash: 2,
  minBuyPrice: 2,
  minShortPrice: 3,
  shortCollateralPct: 3,
  borrowFeePct: 3,
  marginBorrowPct: 3,
  marginRatePct: 3,
  marginCallPct: 3,
  maxTradesPerDay: 3,
  commissionValue: 3,
  positionLimitPct: 3,
  maxResets: 3,
  capacity: 4,
  password: 4,
  minTradesToRank: 4,
};

function blankForm(preset = 'casual') {
  return {
    name: '',
    description: '',
    groupType: '',
    tags: '',
    bannerUrl: '',
    expectedPlayers: '',
    capacity: '',
    visibility: 'public',
    joinMode: 'open',
    password: '',
    registrationStartsAt: '',
    registrationEndsAt: '',
    tradingStartsAt: '',
    tradingEndsAt: '',
    rules: { ...PRESETS[preset].rules },
    preset,
  };
}

function fromGame(g) {
  return {
    name: g.name || '',
    description: g.description || '',
    groupType: g.group_type || '',
    tags: (g.tags || []).join(', '),
    bannerUrl: g.banner_url || '',
    expectedPlayers: g.expected_players ?? '',
    capacity: g.capacity ?? '',
    visibility: g.visibility,
    joinMode: g.join_mode,
    password: '',
    registrationStartsAt: toLocalInput(g.registration_starts_at),
    registrationEndsAt: toLocalInput(g.registration_ends_at),
    tradingStartsAt: toLocalInput(g.trading_starts_at),
    tradingEndsAt: toLocalInput(g.trading_ends_at),
    rules: { ...RULE_DEFAULTS, ...(g.rules || {}) },
    preset: null,
  };
}

function NumberField({ id, label, value, onChange, error, hint, disabled, min, max, step = 'any' }) {
  return (
    <Input
      id={id}
      label={label}
      type="number"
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

/**
 * Six-step competition studio, used to create and to edit. The server
 * re-validates everything (normalizeRules); unsupported settings are shown
 * switched off with the reason.
 */
export function Studio({ gameId }) {
  const router = useRouter();
  const [form, setForm] = useState(null);
  const [game, setGame] = useState(null);
  const [step, setStep] = useState(0);
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [changeNote, setChangeNote] = useState('');

  useEffect(() => {
    if (gameId) {
      api(`/api/retail-competitions/${gameId}`).then((r) => {
        if (r.ok) {
          setGame(r.data.game);
          setForm(fromGame(r.data.game));
        } else setMsg({ tone: 'error', text: r.data.error || 'The game could not be loaded.' });
      });
      return;
    }
    let saved = null;
    try {
      saved = JSON.parse(safeStore(DRAFT_KEY) || 'null');
    } catch {
      saved = null;
    }
    const params = new URLSearchParams(window.location.search);
    const preset = PRESETS[params.get('preset')] ? params.get('preset') : 'casual';
    setForm(saved && !params.get('preset') ? { ...blankForm(), ...saved, password: '' } : blankForm(preset));
  }, [gameId]);

  /* Unsaved new games keep a local draft (no password). */
  useEffect(() => {
    if (!form || gameId) return;
    const { password: _pw, ...rest } = form;
    safeStore(DRAFT_KEY, JSON.stringify(rest));
  }, [form, gameId]);

  const started = Boolean(game && game.status !== 'draft' && game.trading_starts_at && Date.parse(game.trading_starts_at) <= Date.now());
  const locked = (key) => started && LOCKED_AFTER_START.includes(key);
  const preview = useMemo(() => (form ? normalizeRules(form.rules, { startingCash: form.rules.startingCash }) : null), [form]);

  if (!form) return msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : <SkeletonText lines={6} />;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setRule = (k, v) => setForm((f) => ({ ...f, preset: null, rules: { ...f.rules, [k]: v } }));
  const err = (k) => fields[k] || preview?.errors?.[k];

  function applyPreset(key) {
    setForm((f) => ({ ...f, preset: key, rules: { ...PRESETS[key].rules, startingCash: f.rules.startingCash } }));
  }

  function body() {
    return {
      name: form.name,
      description: form.description,
      groupType: form.groupType,
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      bannerUrl: form.bannerUrl,
      expectedPlayers: form.expectedPlayers === '' ? null : Number(form.expectedPlayers),
      capacity: form.capacity === '' ? null : Number(form.capacity),
      visibility: form.visibility,
      joinMode: form.joinMode,
      ...(form.password ? { password: form.password } : {}),
      registrationStartsAt: fromLocalInput(form.registrationStartsAt),
      registrationEndsAt: fromLocalInput(form.registrationEndsAt),
      tradingStartsAt: fromLocalInput(form.tradingStartsAt),
      tradingEndsAt: fromLocalInput(form.tradingEndsAt),
      startingCash: form.rules.startingCash,
      rules: form.rules,
      ...(gameId && changeNote ? { changeNote } : {}),
    };
  }

  async function save(publish = false) {
    setBusy(true);
    setMsg(null);
    setFields({});
    const r = gameId
      ? await api(`/api/retail-competitions/${gameId}`, { method: 'PATCH', body: body() })
      : await api('/api/retail-competitions', { method: 'POST', body: body() });
    if (!r.ok) {
      setBusy(false);
      const f = r.data.fields || {};
      setFields(f);
      const first = Object.keys(f).find((k) => k in FIELD_STEP);
      if (first) setStep(FIELD_STEP[first]);
      setMsg({ tone: 'error', text: r.data.error || 'The game could not be saved.' });
      return;
    }
    const id = r.data.game.id;
    if (!gameId) safeStore(DRAFT_KEY, '');
    if (publish) {
      const p = await api(`/api/retail-competitions/${id}/status`, { method: 'POST', body: { action: 'publish' } });
      if (!p.ok) {
        setBusy(false);
        setMsg({ tone: 'error', text: `Saved as a draft. ${p.data.error || 'It could not be published.'}` });
        if (!gameId) router.replace(`/partner-dashboard/competitions/${id}/edit`);
        return;
      }
    }
    router.push(`/partner-dashboard/competitions/${id}`);
  }

  const r = form.rules;
  return (
    <div>
      <ol className="hc-steps" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => setStep(i)}>
              <span className="hc-step-n">{i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>
      {started ? (
        <Alert tone="info">Trading has started. Settings that change results are locked; every other change is versioned and announced to players.</Alert>
      ) : null}

      <section className="hc-section">
        {step === 0 ? (
          <div className="hc-form">
            <Input id="st-name" label="Game name" value={form.name} onChange={(e) => set('name', e.target.value)} error={err('name')} maxLength={80} required />
            <EzDropdown label="Group type" options={GROUP_TYPES.map((g) => ({ value: g.value, label: g.label }))} value={form.groupType} onChange={(v) => set('groupType', v)} />
            <div className="hc-wide">
              <Textarea id="st-desc" label="Description" rows={4} maxLength={2000} value={form.description} onChange={(e) => set('description', e.target.value)} hint="Shown on the game page and in the public directory." />
            </div>
            <Input id="st-tags" label="Tags" value={form.tags} onChange={(e) => set('tags', e.target.value)} hint="Up to five, separated by commas." />
            <Input id="st-banner" label="Banner image link" value={form.bannerUrl} onChange={(e) => set('bannerUrl', e.target.value)} error={err('bannerUrl')} placeholder="https://" />
            <Input
              id="st-expected"
              label="Expected players"
              type="number"
              min="1"
              value={form.expectedPlayers}
              onChange={(e) => set('expectedPlayers', e.target.value)}
              error={err('expectedPlayers')}
              hint="An estimate only."
            />
          </div>
        ) : null}

        {step === 1 ? (
          <div className="hc-form">
            <Input id="st-rs" label="Registration opens" type="datetime-local" value={form.registrationStartsAt} onChange={(e) => set('registrationStartsAt', e.target.value)} error={err('registrationStartsAt')} disabled={started} />
            <Input id="st-re" label="Registration closes" type="datetime-local" value={form.registrationEndsAt} onChange={(e) => set('registrationEndsAt', e.target.value)} error={err('registrationEndsAt')} />
            <Input id="st-ts" label="Trading starts" type="datetime-local" value={form.tradingStartsAt} onChange={(e) => set('tradingStartsAt', e.target.value)} error={err('tradingStartsAt')} disabled={started} />
            <Input id="st-te" label="Trading ends" type="datetime-local" value={form.tradingEndsAt} onChange={(e) => set('tradingEndsAt', e.target.value)} error={err('tradingEndsAt')} hint="Can be extended while the game runs." />
            <div className="hc-wide">
              <Toggle label="Practice period: players can trade from registration; portfolios reset when trading starts" checked={r.practicePeriod} onChange={(e) => setRule('practicePeriod', e.target.checked)} disabled={locked('practicePeriod')} />
              <p className="hc-field-hint">Times are in your time zone. US markets trade 9:30 a.m. to 4 p.m. New York time on market days.</p>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="hc-form">
            <div className="hc-wide">
              <h3 className="hc-section-title">Start from a preset</h3>
              <div className="hc-radio-group" role="radiogroup" aria-label="Preset">
                {Object.entries(PRESETS).map(([key, p]) => (
                  <label key={key} className="hc-radio">
                    <input type="radio" name="preset" checked={form.preset === key} onChange={() => applyPreset(key)} disabled={started} />
                    <span>
                      <strong>{p.label}</strong>
                      <span className="hc-muted">{p.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <NumberField id="st-cash" label="Starting cash (USD)" min={1000} max={10000000} step="1000" value={r.startingCash} onChange={(v) => setRule('startingCash', v)} error={err('startingCash')} disabled={locked('startingCash')} />
            <NumberField id="st-minbuy" label="Minimum price to buy" min={0} value={r.minBuyPrice} onChange={(v) => setRule('minBuyPrice', v)} error={err('minBuyPrice')} disabled={locked('minBuyPrice')} />
            <div className="hc-wide">
              <h3 className="hc-section-title">Securities</h3>
              {SECURITY_CLASSES.map((s) => (
                <div key={s.key}>
                  <Checkbox label={s.label} checked={s.enabled} disabled onChange={() => {}} />
                  {!s.enabled ? <div className="hc-disabled-rule">{s.reason}</div> : null}
                </div>
              ))}
            </div>
            <Toggle label="Fractional shares" checked={r.fractionalShares} onChange={(e) => setRule('fractionalShares', e.target.checked)} disabled={locked('fractionalShares')} />
            <div>
              <Checkbox label="Limit orders" checked={r.orderTypes.limit} onChange={(e) => setRule('orderTypes', { ...r.orderTypes, limit: e.target.checked })} />
              <Checkbox label="Stop orders" checked={r.orderTypes.stop} onChange={(e) => setRule('orderTypes', { ...r.orderTypes, stop: e.target.checked })} />
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="hc-form">
            <div className="hc-wide">
              <Toggle label="Short selling" checked={r.shortSelling} onChange={(e) => setRule('shortSelling', e.target.checked)} disabled={locked('shortSelling')} />
            </div>
            {r.shortSelling ? (
              <>
                <NumberField id="st-minshort" label="Minimum price to short" min={0} value={r.minShortPrice} onChange={(v) => setRule('minShortPrice', v)} error={err('minShortPrice')} disabled={locked('minShortPrice')} />
                <NumberField id="st-coll" label="Short collateral (% of short value)" min={100} max={300} value={r.shortCollateralPct} onChange={(v) => setRule('shortCollateralPct', v)} error={err('shortCollateralPct')} disabled={locked('shortCollateralPct')} />
                <NumberField id="st-borrow" label="Borrow fee (% a year)" min={0} max={50} value={r.borrowFeePct} onChange={(v) => setRule('borrowFeePct', v)} error={err('borrowFeePct')} disabled={locked('borrowFeePct')} />
                <div />
              </>
            ) : null}
            <div className="hc-wide">
              <Toggle label="Margin trading" checked={r.margin} onChange={(e) => setRule('margin', e.target.checked)} disabled={locked('margin')} />
            </div>
            {r.margin ? (
              <>
                <NumberField id="st-mb" label="Borrow up to (% of starting cash)" min={0} max={100} value={r.marginBorrowPct} onChange={(v) => setRule('marginBorrowPct', v)} error={err('marginBorrowPct')} disabled={locked('marginBorrowPct')} />
                <NumberField id="st-mr" label="Margin interest (% a year)" min={0} max={30} value={r.marginRatePct} onChange={(v) => setRule('marginRatePct', v)} error={err('marginRatePct')} disabled={locked('marginRatePct')} />
                <NumberField id="st-mc" label="Margin call level (% equity)" min={10} max={90} value={r.marginCallPct} onChange={(v) => setRule('marginCallPct', v)} error={err('marginCallPct')} disabled={locked('marginCallPct')} />
                <div />
              </>
            ) : null}
            <Toggle label="Day trading (sell a stock the day it was bought)" checked={r.dayTrading} onChange={(e) => setRule('dayTrading', e.target.checked)} disabled={locked('dayTrading')} />
            <NumberField id="st-mtd" label="Max trades per day" min={1} max={500} step="1" value={r.maxTradesPerDay} onChange={(v) => setRule('maxTradesPerDay', v)} error={err('maxTradesPerDay')} hint="Leave empty for no limit." disabled={locked('maxTradesPerDay')} />
            <EzDropdown
              label="Commission"
              options={[
                { value: 'flat', label: 'Flat $ per trade' },
                { value: 'percent', label: '% of trade value' },
              ]}
              value={r.commissionType}
              onChange={(v) => setRule('commissionType', v)}
              disabled={locked('commissionType')}
            />
            <NumberField id="st-comm" label={r.commissionType === 'percent' ? 'Commission %' : 'Commission $'} min={0} value={r.commissionValue} onChange={(v) => setRule('commissionValue', v)} error={err('commissionValue')} disabled={locked('commissionValue')} />
            <NumberField id="st-pos" label="Position limit (% of portfolio in one stock)" min={1} max={100} value={r.positionLimitPct} onChange={(v) => setRule('positionLimitPct', v)} error={err('positionLimitPct')} disabled={locked('positionLimitPct')} />
            <div>
              <Input id="st-sector" label="Sector cap" value="" disabled placeholder="Off" />
              <div className="hc-disabled-rule">Planned: needs sector data at order time.</div>
            </div>
            <div>
              <Input id="st-minhold" label="Minimum holdings" value="" disabled placeholder="Off" />
              <div className="hc-disabled-rule">Planned: a final-eligibility rule.</div>
            </div>
            <div className="hc-wide">
              <Toggle label="Portfolio resets (history is kept; the reset is recorded in the ledger)" checked={r.resets} onChange={(e) => setRule('resets', e.target.checked)} />
            </div>
            {r.resets ? (
              <>
                <NumberField id="st-resets" label="Resets per player" min={1} max={20} step="1" value={r.maxResets} onChange={(v) => setRule('maxResets', v)} error={err('maxResets')} />
                <Input id="st-cutoff" label="Last reset date" type="datetime-local" value={toLocalInput(r.resetCutoff)} onChange={(e) => setRule('resetCutoff', fromLocalInput(e.target.value))} hint="Optional." />
              </>
            ) : null}
          </div>
        ) : null}

        {step === 4 ? (
          <div className="hc-form">
            <div className="hc-wide">
              <h3 className="hc-section-title">How players join</h3>
              <div className="hc-radio-group" role="radiogroup" aria-label="Join mode">
                {JOIN_MODES.map((m) => (
                  <label key={m.value} className="hc-radio">
                    <input type="radio" name="join" checked={form.joinMode === m.value} onChange={() => set('joinMode', m.value)} />
                    <span>
                      <strong>{m.label}</strong>
                      <span className="hc-muted">{m.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            {form.joinMode === 'password' ? (
              <Input
                id="st-pass"
                label="Game password"
                type="password"
                value={form.password}
                onChange={(e) => set('password', e.target.value)}
                error={err('password')}
                hint={game?.has_password ? 'Leave empty to keep the current password.' : '6 to 64 characters.'}
                autoComplete="new-password"
              />
            ) : null}
            <EzDropdown
              label="Listing"
              options={[
                { value: 'public', label: 'Public: listed in the game directory' },
                { value: 'unlisted', label: 'Unlisted: only people with the link' },
              ]}
              value={form.visibility}
              onChange={(v) => set('visibility', v)}
            />
            <Input id="st-cap" label="Player cap" type="number" min="2" value={form.capacity} onChange={(e) => set('capacity', e.target.value)} error={err('capacity')} hint="Optional." />
            <NumberField id="st-mintr" label="Minimum trades to be ranked" min={0} max={100} step="1" value={r.minTradesToRank} onChange={(v) => setRule('minTradesToRank', v)} error={err('minTradesToRank')} />
          </div>
        ) : null}

        {step === 5 ? (
          <div className="hc-grid-3">
            <div>
              <h3 className="hc-section-title">{form.name || 'Untitled game'}</h3>
              <ul className="hc-list">
                {describeRules(preview.rules).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="hc-section-title">Joining</h3>
              <ul className="hc-list">
                <li>{JOIN_MODES.find((m) => m.value === form.joinMode)?.label}</li>
                <li>{form.visibility === 'public' ? 'Listed publicly' : 'Unlisted'}</li>
                {form.capacity ? <li>Up to {form.capacity} players</li> : null}
                <li>Unrated: no Elo and no prizes</li>
              </ul>
            </div>
            <div>
              {Object.keys(preview.errors).length ? (
                <Alert tone="warning">Some settings need a look: {Object.keys(preview.errors).join(', ')}.</Alert>
              ) : (
                <p className="hc-muted">Rules check out. Publishing opens registration on the dates you set.</p>
              )}
              {gameId ? (
                <Input id="st-note" label="Change note for players" value={changeNote} onChange={(e) => setChangeNote(e.target.value)} hint="Optional. Rule changes are announced with this note." maxLength={300} />
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
      <div className="hc-actions" style={{ justifyContent: 'space-between', marginTop: 16 }}>
        <div className="hc-actions">
          {step > 0 ? (
            <button type="button" data-native-button className="hc-btn hc-btn--text" onClick={() => setStep(step - 1)}>
              Back
            </button>
          ) : null}
          {step < STEPS.length - 1 ? (
            <button type="button" data-native-button className="hc-btn hc-btn--text" onClick={() => setStep(step + 1)}>
              Next: {STEPS[step + 1]}
            </button>
          ) : null}
        </div>
        <div className="hc-actions">
          {!gameId || game?.status === 'draft' ? (
            <button type="button" data-native-button className="hc-btn hc-btn--text" onClick={() => save(false)} disabled={busy}>
              Save draft
            </button>
          ) : null}
          {!gameId || game?.status === 'draft' ? (
            <button type="button" data-native-button className="hc-btn" onClick={() => save(true)} disabled={busy || step !== STEPS.length - 1}>
              Publish
            </button>
          ) : (
            <button type="button" data-native-button className="hc-btn" onClick={() => save(false)} disabled={busy}>
              Save changes
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
