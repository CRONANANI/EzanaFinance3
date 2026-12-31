'use client';

/**
 * Smart Watchlists (Nov 2026): the component card on the Watchlist page and
 * the builder dialog. A smart watchlist is an ordinary watchlist with a rule;
 * the engine (src/lib/watchlist/smart-engine.js) runs it hourly and on save,
 * adds new matches, and drops a 'watchlist' notification into the bell.
 */
import { useEffect, useMemo, useState } from 'react';
import { ActionButton, Alert, Checkbox, Dropdown, MenuItem, Modal, Select } from '@/components/ds';
import { Card, Segmented, Skeleton, k } from '@/components/dashboard/kit';
import { ASSET_CLASSES, CLASS_BY_TYPE, displayTicker } from '@/lib/watchlist/asset-classes';
import {
  CHAMBERS,
  CONDITIONS,
  MAX_CONDITIONS,
  MAX_ITEMS_CAP,
  PARTIES,
  SECTOR_LABELS,
  SIDES,
  STOCK_SECTORS,
  conditionsFor,
  describeCondition,
  describeRule,
  newCondition,
  sanitizeRule,
} from '@/lib/watchlist/smart-rules';
import { fmtSignedPct, fmtTime, fmtUSD, signOf } from '@/lib/watchlist/watchlist-view';

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

/**
 * One rule: its list name, the rule in plain words, the enabled switch,
 * real run state only ("Not run yet" before the first run), the last error
 * in an Alert, and this list's recent additions as ticker chips.
 */
function RuleRow({ rule, busy, recent, onToggle, onRun, onEdit, onOpen, onViewMatches }) {
  const cls = CLASS_BY_TYPE[rule.assetClass];
  return (
    <li className="wlm-smart__rule">
      <div className="wlm-smart__rule-top">
        <span className="wlm-smart__titles">
          <button type="button" className="wlm-smart__name" onClick={() => onOpen(rule)}>
            <span className="wlm-ellipsis" title={rule.label}>
              {rule.label}
            </span>
          </button>
          <span className="wlm-smart__desc wlm-clamp">
            {cls?.label}: {describeRule({ match: rule.match, conditions: rule.conditions })}
          </span>
        </span>
        <label className="wlm-switch">
          <input
            type="checkbox"
            role="switch"
            checked={rule.enabled}
            disabled={busy}
            onChange={(e) => onToggle(rule, e.target.checked)}
          />
          <span className="wlm-switch__track" aria-hidden="true" />
          <span className="wlm-sr">{`${rule.label} enabled`}</span>
        </label>
      </div>
      <dl className="wlm-smart__stats">
        <div>
          <dt>Schedule</dt>
          <dd>{rule.enabled ? 'Checks hourly' : 'Paused'}</dd>
        </div>
        <div>
          <dt>Last Scan</dt>
          {rule.lastRunAt ? (
            <>
              <dd>
                {rule.lastRunAdded || 0} {(rule.lastRunAdded || 0) === 1 ? 'match' : 'matches'}
              </dd>
              <dd className="wlm-smart__when wlm-num">
                {fmtTime(rule.lastRunAt)}
                {rule.lastError ? ', with an error' : ', no errors'}
              </dd>
            </>
          ) : (
            <dd>Not run yet</dd>
          )}
        </div>
        <div>
          <dt>Recently Added</dt>
          {recent.length ? (
            <dd>
              <ul className="wlm-smart__chips" aria-label={`Recently added to ${rule.label}`}>
                {recent.slice(0, 3).map((e) => (
                  <li key={e.id} className="wlm-tag">
                    {e.type === 'politician' ? e.name : displayTicker(e.ticker)}
                  </li>
                ))}
              </ul>
            </dd>
          ) : (
            <dd className="wlm-muted">None yet</dd>
          )}
        </div>
      </dl>
      {rule.lastError ? (
        <Alert tone="warning" className="wlm-smart__error">
          The last run did not finish: {rule.lastError}
        </Alert>
      ) : null}
      <div className="wlm-smart__rule-actions">
        <ActionButton size="sm" icon="bi-pencil" onClick={() => onEdit(rule)}>
          Edit rule
        </ActionButton>
        <ActionButton
          size="sm"
          icon="bi-play-fill"
          loading={busy}
          disabled={!rule.enabled}
          onClick={() => onRun(rule)}
        >
          Run now
        </ActionButton>
        <Dropdown
          align="right"
          trigger={
            <span
              className="ds-act ds-act--secondary ds-act--sm ds-act--icon"
              aria-label={`More for ${rule.label}`}
            >
              <i className="bi bi-three-dots" aria-hidden="true" />
            </span>
          }
        >
          <MenuItem icon="bi-funnel" onClick={() => onViewMatches(rule)}>
            View matches
          </MenuItem>
          <MenuItem icon="bi-list-ul" onClick={() => onOpen(rule)}>
            Open list
          </MenuItem>
        </Dropdown>
      </div>
    </li>
  );
}

/**
 * The "Smart watchlists" component card: each rule with its status, a pause
 * switch, Run now and Edit, then the latest auto-added assets.
 */
export function SmartWatchlistCard({
  smart,
  onCreate,
  onEdit,
  onOpenList,
  onViewMatches,
  onChanged,
  notify,
}) {
  const [busyId, setBusyId] = useState(null);

  const toggle = async (rule, enabled) => {
    setBusyId(rule.id);
    try {
      const out = await smart.update(rule.id, { enabled });
      if (out.added?.length) notify(`${rule.label}: added ${out.added.length}`);
      await smart.reload();
      onChanged?.();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusyId(null);
    }
  };
  const run = async (rule) => {
    setBusyId(rule.id);
    try {
      const out = await smart.runNow(rule.id);
      notify(
        out.added?.length
          ? `${rule.label}: added ${out.added.length}`
          : `${rule.label}: no new matches`,
      );
      await smart.reload();
      onChanged?.();
    } catch (e) {
      notify(e.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card
      title="Smart watchlists"
      tools={
        smart.rules?.length ? (
          <ActionButton size="sm" icon="bi-plus-lg" onClick={onCreate}>
            New rule
          </ActionButton>
        ) : null
      }
    >
      {smart.status === 'loading' ? (
        <Skeleton rows={3} height={32} />
      ) : smart.status === 'error' ? (
        <p className={k.note}>
          Smart watchlists could not load.{' '}
          <button type="button" className="wlm-link" onClick={smart.reload}>
            Retry
          </button>
        </p>
      ) : smart.rules.length === 0 ? (
        <div className="wlm-smart__empty">
          <p>Automatically discover assets that match your investment criteria.</p>
          <p className={k.note}>
            For example: stocks up 5% in a day, senators who bought NVDA, or gold under a price.
          </p>
          <ActionButton size="sm" icon="bi-plus-lg" onClick={onCreate}>
            Create rule
          </ActionButton>
        </div>
      ) : (
        <ul className="wlm-smart__rules">
          {smart.rules.map((r) => (
            <RuleRow
              key={r.id}
              rule={r}
              busy={busyId === r.id}
              recent={smart.events.filter((e) => e.listId === r.listId).slice(0, 5)}
              onToggle={toggle}
              onRun={run}
              onEdit={onEdit}
              onOpen={(rule) => onOpenList(rule.listId)}
              onViewMatches={(rule) => onViewMatches?.(rule.listId)}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Condition editors                                                   */
/* ------------------------------------------------------------------ */

const toNum = (v) => (v === '' ? null : Number(v));

/** A number with its unit inside the field, so every field in a row lines up. */
function NumField({ label, value, onChange, step = 'any', suffix, prefix, min }) {
  return (
    <label className="wlm-field">
      <span className="wlm-field__label">{label}</span>
      <span className="wlm-field__input">
        {prefix ? <span aria-hidden="true">{prefix}</span> : null}
        <input
          type="number"
          inputMode="decimal"
          className="wlm-num"
          step={step}
          min={min}
          value={value ?? ''}
          onChange={(e) => onChange(toNum(e.target.value))}
        />
        {suffix ? <span>{suffix}</span> : null}
      </span>
    </label>
  );
}

function SelectField({ label, value, options, onChange }) {
  return (
    <label className="wlm-field">
      <span className="wlm-field__label">{label}</span>
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        options={options.map((o) => ({ value: o.id, label: o.label }))}
      />
    </label>
  );
}

/** Pick any number of short options. */
function Choices({ label, options, values, onChange }) {
  return (
    <fieldset className="wlm-choices wlm-field--full">
      <legend className="wlm-field__label">{label}</legend>
      <div className="wlm-choices__row">
        {options.map((o) => {
          const on = values.includes(o.id);
          return (
            <ActionButton
              key={o.id}
              size="sm"
              aria-pressed={on}
              onClick={() => onChange(on ? values.filter((v) => v !== o.id) : [...values, o.id])}
            >
              {o.label}
            </ActionButton>
          );
        })}
      </div>
    </fieldset>
  );
}

const DAY_OPTIONS = [7, 30, 90, 180, 365].map((d) => ({ id: String(d), label: `Last ${d} days` }));
const PARTY_ANY = [{ id: 'any', label: 'Any party' }, ...PARTIES];

function ConditionEditor({ c, onChange }) {
  const set = (patch) => onChange({ ...c, ...patch });
  switch (c.type) {
    case 'day_change':
      return (
        <>
          <SelectField
            label="Direction"
            value={c.op}
            options={[
              { id: 'gte', label: 'At or above' },
              { id: 'lte', label: 'At or below' },
            ]}
            onChange={(op) => set({ op })}
          />
          <NumField
            label="Change"
            suffix="%"
            value={c.value}
            onChange={(value) => set({ value })}
          />
        </>
      );
    case 'price':
      return (
        <>
          <NumField label="Min" prefix="$" min="0" value={c.min} onChange={(min) => set({ min })} />
          <NumField label="Max" prefix="$" min="0" value={c.max} onChange={(max) => set({ max })} />
        </>
      );
    case 'market_cap':
      return (
        <>
          <NumField
            label="Min"
            prefix="$"
            suffix="B"
            min="0"
            value={c.min}
            onChange={(min) => set({ min })}
          />
          <NumField
            label="Max"
            prefix="$"
            suffix="B"
            min="0"
            value={c.max}
            onChange={(max) => set({ max })}
          />
        </>
      );
    case 'sector':
      return (
        <Choices
          label="Sectors"
          options={STOCK_SECTORS.map((s) => ({ id: s, label: SECTOR_LABELS[s] || s }))}
          values={c.sectors}
          onChange={(sectors) => set({ sectors })}
        />
      );
    case 'congress_traded':
      return (
        <>
          <SelectField
            label="Trade"
            value={c.side}
            options={SIDES}
            onChange={(side) => set({ side })}
          />
          <SelectField
            label="Window"
            value={String(c.days)}
            options={DAY_OPTIONS}
            onChange={(d) => set({ days: Number(d) })}
          />
          <NumField
            label="Members, at least"
            step="1"
            min="1"
            value={c.min_members}
            onChange={(v) => set({ min_members: v })}
          />
          <SelectField
            label="Party"
            value={c.party}
            options={PARTY_ANY}
            onChange={(party) => set({ party })}
          />
          <NumField
            label="Trade size, at least"
            prefix="$"
            min="0"
            step="1000"
            value={c.min_amount}
            onChange={(v) => set({ min_amount: v })}
          />
        </>
      );
    case 'party':
      return (
        <Choices
          label="Party"
          options={PARTIES}
          values={c.parties}
          onChange={(parties) => set({ parties })}
        />
      );
    case 'chamber':
      return (
        <Choices
          label="Chamber"
          options={CHAMBERS}
          values={c.chambers}
          onChange={(chambers) => set({ chambers })}
        />
      );
    case 'state':
      return (
        <label className="wlm-field wlm-field--full">
          <span className="wlm-field__label">States (two-letter codes, comma separated)</span>
          <input
            className="ds-input"
            value={(c.states || []).join(', ')}
            placeholder="CA, TX, NY"
            onChange={(e) =>
              set({
                states: e.target.value
                  .split(/[,\s]+/)
                  .map((s) => s.trim().toUpperCase())
                  .filter(Boolean),
              })
            }
          />
        </label>
      );
    case 'trade_activity':
      return (
        <>
          <SelectField
            label="Trade"
            value={c.side}
            options={SIDES}
            onChange={(side) => set({ side })}
          />
          <NumField
            label="Trades, at least"
            step="1"
            min="1"
            value={c.min_trades}
            onChange={(v) => set({ min_trades: v })}
          />
          <SelectField
            label="Window"
            value={String(c.days)}
            options={DAY_OPTIONS}
            onChange={(d) => set({ days: Number(d) })}
          />
        </>
      );
    case 'traded_ticker':
      return (
        <>
          <label className="wlm-field">
            <span className="wlm-field__label">Ticker</span>
            <input
              className="ds-input wlm-num"
              value={c.ticker || ''}
              maxLength={12}
              onChange={(e) => set({ ticker: e.target.value.toUpperCase() })}
            />
          </label>
          <SelectField
            label="Trade"
            value={c.side}
            options={SIDES}
            onChange={(side) => set({ side })}
          />
          <SelectField
            label="Window"
            value={String(c.days)}
            options={DAY_OPTIONS}
            onChange={(d) => set({ days: Number(d) })}
          />
        </>
      );
    case 'trade_size':
      return (
        <>
          <NumField
            label="At least"
            prefix="$"
            step="1000"
            min="0"
            value={c.min_amount}
            onChange={(v) => set({ min_amount: v })}
          />
          <SelectField
            label="Window"
            value={String(c.days)}
            options={DAY_OPTIONS}
            onChange={(d) => set({ days: Number(d) })}
          />
        </>
      );
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Builder dialog                                                      */
/* ------------------------------------------------------------------ */

const TEMPLATES = {
  stock: [
    {
      label: 'Top gainers',
      match: 'all',
      conditions: [
        { type: 'day_change', op: 'gte', value: 5 },
        { type: 'market_cap', min: 2, max: null },
      ],
    },
    {
      label: 'Congress buying',
      match: 'all',
      conditions: [{ ...newCondition('congress_traded'), min_members: 2 }],
    },
    {
      label: 'Tech dip',
      match: 'all',
      conditions: [
        { type: 'sector', sectors: ['Technology'] },
        { type: 'day_change', op: 'lte', value: -3 },
      ],
    },
  ],
  politician: [
    { label: 'Active traders', match: 'all', conditions: [newCondition('trade_activity')] },
    { label: 'Big trades', match: 'all', conditions: [newCondition('trade_size')] },
    { label: 'Bought NVDA', match: 'all', conditions: [newCondition('traded_ticker')] },
  ],
};

function draftFrom(rule) {
  if (!rule) {
    return {
      label: '',
      asset_class: 'stock',
      match: 'all',
      conditions: [newCondition('day_change')],
      max_items: 25,
      notify: true,
    };
  }
  return {
    label: rule.label,
    asset_class: rule.assetClass,
    match: rule.match,
    conditions: rule.conditions,
    max_items: rule.maxItems,
    notify: rule.notify,
  };
}

/**
 * Create or edit a smart watchlist. `rule` (from the card) puts it in edit
 * mode. `onSaved(result)` gets the API response.
 */
export function SmartWatchlistDialog({ open, rule, smart, onClose, onSaved }) {
  const [draft, setDraft] = useState(() => draftFrom(rule));
  const [preview, setPreview] = useState({
    status: 'idle',
    matches: [],
    candidates: 0,
    error: null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(draftFrom(rule));
      setPreview({ status: 'idle', matches: [], candidates: 0, error: null });
      setError(null);
      setConfirmDelete(false);
    }
  }, [open, rule]);

  const offered = useMemo(() => conditionsFor(draft.asset_class), [draft.asset_class]);
  const check = useMemo(() => sanitizeRule(draft), [draft]);

  const setClass = (asset_class) => {
    setDraft((d) => ({
      ...d,
      asset_class,
      conditions: [newCondition(conditionsFor(asset_class)[0])],
    }));
    setPreview({ status: 'idle', matches: [], candidates: 0, error: null });
  };
  const setCond = (i, c) =>
    setDraft((d) => ({ ...d, conditions: d.conditions.map((x, j) => (j === i ? c : x)) }));
  const removeCond = (i) =>
    setDraft((d) => ({ ...d, conditions: d.conditions.filter((_, j) => j !== i) }));
  /* A new condition starts as the first kind the rule does not use yet. */
  const addCond = () =>
    setDraft((d) => {
      const used = new Set(d.conditions.map((c) => c.type));
      const type = offered.find((t) => !used.has(t)) || offered[0];
      return { ...d, conditions: [...d.conditions, newCondition(type)] };
    });
  const changeType = (i, type) => setCond(i, newCondition(type));

  const runPreview = async () => {
    if (!check.ok) return;
    setPreview((p) => ({ ...p, status: 'loading', error: null }));
    try {
      const out = await smart.preview(check.rule);
      setPreview({
        status: 'ready',
        matches: out.matches || [],
        candidates: out.candidates || 0,
        error: null,
      });
    } catch (e) {
      setPreview({ status: 'error', matches: [], candidates: 0, error: e.message });
    }
  };

  const save = async () => {
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (!draft.label.trim()) {
      setError('Give the smart watchlist a name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const out = rule
        ? await smart.update(rule.id, {
            label: draft.label.trim(),
            rule: { ...check.rule, enabled: rule.enabled },
          })
        : await smart.create(draft.label.trim(), check.rule);
      onSaved(out, !rule);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await smart.remove(rule.id);
      onSaved({ removed: true }, false);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const templates = TEMPLATES[draft.asset_class] || [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="720px"
      className="wlm-rule"
      title={rule ? 'Edit smart rule' : 'Create smart rule'}
      footer={
        <>
          {rule ? (
            confirmDelete ? (
              <span className="wlm-rule__off">
                <span>Keep the list, stop auto-adding?</span>
                <button
                  type="button"
                  className="wlm-btn wlm-btn--sm wlm-btn--danger"
                  disabled={saving}
                  onClick={remove}
                >
                  Turn off
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="wlm-btn wlm-btn--sm wlm-rule__off"
                onClick={() => setConfirmDelete(true)}
              >
                Make it a regular list
              </button>
            )
          ) : null}
          <ActionButton onClick={onClose}>Cancel</ActionButton>
          <ActionButton variant="primary" loading={saving} disabled={!check.ok} onClick={save}>
            {rule ? 'Save changes' : 'Create and run'}
          </ActionButton>
        </>
      }
    >
      <section className="wlm-rule__part">
        <label className="wlm-field">
          <span className="wlm-field__label">Name</span>
          <input
            className="ds-input"
            maxLength={80}
            value={draft.label}
            placeholder="For example, Momentum tech"
            onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
          />
        </label>
        <fieldset className="wlm-choices">
          <legend className="wlm-field__label">What to watch</legend>
          <div className="wlm-rule__classes">
            {ASSET_CLASSES.map((c) => (
              <button
                key={c.type}
                type="button"
                className="wlm-rule__class"
                aria-pressed={draft.asset_class === c.type}
                disabled={!!rule && draft.asset_class !== c.type}
                onClick={() => setClass(c.type)}
              >
                <i className={`bi ${c.icon}`} aria-hidden="true" />
                {c.label}
              </button>
            ))}
          </div>
          {rule ? (
            <span className="wlm-xs wlm-muted">The kind of asset is fixed once a rule exists.</span>
          ) : null}
        </fieldset>
        {!rule && templates.length ? (
          <fieldset className="wlm-choices">
            <legend className="wlm-field__label">Start from a template (optional)</legend>
            <div className="wlm-choices__row">
              {templates.map((t) => (
                <ActionButton
                  key={t.label}
                  size="sm"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      match: t.match,
                      conditions: t.conditions,
                      label: d.label || t.label,
                    }))
                  }
                >
                  {t.label}
                </ActionButton>
              ))}
            </div>
          </fieldset>
        ) : null}
      </section>

      <section className="wlm-rule__part" aria-labelledby="wlm-rule-conds">
        <div className="wlm-rule__head">
          <h3 id="wlm-rule-conds">Conditions</h3>
          <Segmented
            words
            label="Add an asset when"
            value={draft.match}
            onChange={(match) => setDraft((d) => ({ ...d, match }))}
            options={[
              { value: 'all', label: 'All must match' },
              { value: 'any', label: 'Any can match' },
            ]}
          />
        </div>
        <ol className="wlm-rule__conds">
          {draft.conditions.map((c, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <li key={i} className="wlm-cond">
              <div className="wlm-cond__head">
                <Select
                  aria-label={`Condition ${i + 1}`}
                  value={c.type}
                  onChange={(e) => changeType(i, e.target.value)}
                  options={offered.map((t) => ({ value: t, label: CONDITIONS[t].label }))}
                />
                <span className="wlm-xs wlm-muted">{describeCondition(c)}</span>
                <button
                  type="button"
                  className="wlm-icon-btn"
                  aria-label={`Remove condition ${i + 1}`}
                  disabled={draft.conditions.length <= 1}
                  onClick={() => removeCond(i)}
                >
                  <i className="bi bi-trash3" aria-hidden="true" />
                </button>
              </div>
              <div className="wlm-cond__body">
                <ConditionEditor c={c} onChange={(next) => setCond(i, next)} />
              </div>
            </li>
          ))}
        </ol>
        {draft.conditions.length < MAX_CONDITIONS ? (
          <ActionButton size="sm" icon="bi-plus-lg" className="wlm-rule__add" onClick={addCond}>
            Add condition
          </ActionButton>
        ) : null}
      </section>

      <section className="wlm-rule__part" aria-labelledby="wlm-rule-limits">
        <h3 id="wlm-rule-limits">Limits and alerts</h3>
        <div className="wlm-rule__limits">
          <NumField
            label="Keep at most"
            step="1"
            min="1"
            suffix="items"
            value={draft.max_items}
            onChange={(v) =>
              setDraft((d) => ({ ...d, max_items: Math.min(MAX_ITEMS_CAP, Math.max(1, v || 1)) }))
            }
          />
          <Checkbox
            label="Notify me when something is added"
            checked={draft.notify}
            onChange={(e) => setDraft((d) => ({ ...d, notify: e.target.checked }))}
          />
        </div>
      </section>

      <section className="wlm-rule__part" aria-labelledby="wlm-rule-preview">
        <div className="wlm-rule__head">
          <h3 id="wlm-rule-preview">Preview</h3>
          <ActionButton
            size="sm"
            icon="bi-eye"
            loading={preview.status === 'loading'}
            disabled={!check.ok}
            onClick={runPreview}
          >
            See what matches now
          </ActionButton>
        </div>
        {!check.ok ? (
          <p className="wlm-rule__note is-error" role="alert">
            {check.error}
          </p>
        ) : preview.status === 'error' ? (
          <p className="wlm-rule__note is-error" role="alert">
            {preview.error}
          </p>
        ) : preview.status === 'ready' ? (
          preview.matches.length === 0 ? (
            <p className="wlm-rule__note">
              Nothing matches right now ({preview.candidates} checked). The list fills as conditions
              are met.
            </p>
          ) : (
            <ul className="wlm-rule__matches">
              {preview.matches.map((m) => (
                <li key={`${m.type}:${m.ticker}`}>
                  <span className="wlm-num wlm-strong">
                    {m.type === 'politician' ? m.name : m.display}
                  </span>
                  <span className="wlm-num">{m.price != null ? fmtUSD(m.price) : null}</span>
                  <span className={`wlm-num wlm-tone is-${signOf(m.changePct)}`}>
                    {m.changePct != null ? fmtSignedPct(m.changePct) : null}
                  </span>
                  <span className="wlm-muted wlm-ellipsis" title={m.reason}>
                    {m.reason}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="wlm-rule__note">
            Up to 10 new matches are added per run. Runs happen hourly.
          </p>
        )}
        {error ? (
          <Alert tone="error" className="wlm-rule__error">
            {error}
          </Alert>
        ) : null}
      </section>
    </Modal>
  );
}
