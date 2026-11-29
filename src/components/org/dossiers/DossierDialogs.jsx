'use client';

/**
 * DossierCreateDialog and AddDeliverableDialog.
 *
 * The create dialog asks for metadata only. Who owns the dossier, its org
 * and its status come from the server. In Quant Lab the owner chooses
 * personal (private, the default) or the active organization explicitly.
 */
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ds';
import {
  ASSET_CLASSES,
  DELIVERABLE_TYPES,
  DOSSIER_TYPES,
  QUANT_CATEGORIES,
  UPLOAD_MAX_BYTES,
  VISIBILITIES,
  fmtShortDate,
} from '@/lib/org-dossiers-model';

function Field({ label, hint, children, wide = false }) {
  return (
    <label className={`dsr-field${wide ? ' dsr-field--wide' : ''}`}>
      <span className="dsr-field__label">{label}</span>
      {children}
      {hint ? <span className="dsr-field__hint">{hint}</span> : null}
    </label>
  );
}

function usePickers(api, open) {
  const [state, setState] = useState({ status: 'idle', data: null });
  useEffect(() => {
    if (!open || state.status !== 'idle') return;
    setState({ status: 'loading', data: null });
    api
      .pickers()
      .then((res) =>
        setState(res.ok ? { status: 'ready', data: res.data } : { status: 'error', data: null }),
      );
  }, [api, open, state.status]);
  return state;
}

export function DossierCreateDialog({
  open,
  onClose,
  api,
  mode = 'org',
  hasOrg = false,
  preset = {},
  onCreated,
}) {
  const pickers = usePickers(api, open);
  const p = pickers.data || {};
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    dossier_type: mode === 'quant' ? 'company_research' : 'investment_pitch',
    sector: '',
    tickers: '',
    visibility: 'team',
    team_id: '',
    pitch_id: '',
    meeting_id: '',
    reviewer_member_id: '',
    responsible_pm_member_id: '',
    scope: 'personal',
    quant_category: 'strategy_research',
    asset_class: '',
    methodology: '',
    strategy_id: '',
    ...preset,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm((f) => ({ ...f, ...preset }));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Prefill from a strategy: its name only. Never a performance claim.
  useEffect(() => {
    if (mode !== 'quant' || !form.strategy_id || form.title) return;
    const s = (p.strategies || []).find((x) => x.id === form.strategy_id);
    if (s) setForm((f) => ({ ...f, title: s.name }));
  }, [mode, form.strategy_id, form.title, p.strategies]);

  const managers = useMemo(
    () => (p.members || []).filter((m) => m.role === 'portfolio_manager' || m.role === 'executive'),
    [p.members],
  );

  const submit = async (e) => {
    e?.preventDefault();
    if (!form.title.trim()) {
      setError('Give the dossier a title.');
      return;
    }
    setBusy(true);
    setError(null);
    const body = {
      title: form.title,
      description: form.description,
      tickers: form.tickers,
    };
    if (mode === 'quant') {
      Object.assign(body, {
        workspace: 'quant',
        scope: form.scope,
        dossier_type: 'company_research',
        quant_category: form.quant_category,
        asset_class: form.asset_class || null,
        methodology: form.methodology,
        strategy_id: form.strategy_id || null,
      });
      if (form.scope === 'org') body.visibility = 'team';
    } else {
      Object.assign(body, {
        dossier_type: form.dossier_type,
        sector: form.sector,
        visibility: form.visibility,
        team_id: form.team_id || null,
        pitch_id: form.pitch_id || null,
        meeting_id: form.meeting_id || null,
        reviewer_member_id: form.reviewer_member_id || null,
        responsible_pm_member_id: form.responsible_pm_member_id || null,
      });
    }
    const res = await api.create(body);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onCreated?.(res.data.dossier);
  };

  const footer = (
    <>
      <button type="button" className="dsr-btn" onClick={onClose}>
        Cancel
      </button>
      <button type="submit" form="dsr-create" className="dsr-btn dsr-btn--primary" disabled={busy}>
        {busy ? 'Creating' : 'Create dossier'}
      </button>
    </>
  );

  return (
    <Modal open={open} onClose={onClose} title="New research dossier" footer={footer}>
      <form id="dsr-create" className="dsr-form" onSubmit={submit}>
        {error ? (
          <p className="dsr-state dsr-state--error" role="alert">
            {error}
          </p>
        ) : null}
        <Field label="Title" wide>
          <input value={form.title} onChange={set('title')} maxLength={160} required autoFocus />
        </Field>
        <Field label="Description" wide hint="What the package answers. Optional.">
          <textarea
            value={form.description}
            onChange={set('description')}
            rows={3}
            maxLength={4000}
          />
        </Field>

        {mode === 'quant' ? (
          <>
            <Field
              label="Ownership"
              hint={
                form.scope === 'personal'
                  ? 'Private to you. Nothing is shared with any organization.'
                  : 'Governed by your active organization and its permissions.'
              }
            >
              <select value={form.scope} onChange={set('scope')}>
                <option value="personal">Personal (private)</option>
                {hasOrg ? <option value="org">My organization</option> : null}
              </select>
            </Field>
            <Field label="Research category">
              <select value={form.quant_category} onChange={set('quant_category')}>
                {QUANT_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Linked strategy" hint="One of your saved strategies. Optional.">
              <select value={form.strategy_id} onChange={set('strategy_id')}>
                <option value="">None</option>
                {(p.strategies || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Asset class">
              <select value={form.asset_class} onChange={set('asset_class')}>
                <option value="">Not set</option>
                {ASSET_CLASSES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Methodology"
              hint="For example: cross-sectional momentum, mean reversion."
            >
              <input value={form.methodology} onChange={set('methodology')} maxLength={200} />
            </Field>
            <Field label="Tickers or instruments" hint="Comma separated. Optional.">
              <input value={form.tickers} onChange={set('tickers')} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Dossier type">
              <select value={form.dossier_type} onChange={set('dossier_type')}>
                {DOSSIER_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Visibility">
              <select value={form.visibility} onChange={set('visibility')}>
                {VISIBILITIES.map((v) => (
                  <option key={v.key} value={v.key}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Research desk">
              <select value={form.team_id} onChange={set('team_id')}>
                <option value="">Your desk</option>
                {(p.teams || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sector">
              <input value={form.sector} onChange={set('sector')} maxLength={80} />
            </Field>
            <Field label="Tickers" hint="Comma separated.">
              <input value={form.tickers} onChange={set('tickers')} />
            </Field>
            <Field label="Related pitch">
              <select value={form.pitch_id} onChange={set('pitch_id')}>
                <option value="">None</option>
                {(p.pitches || []).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.ticker}
                    {x.company_name ? `: ${x.company_name}` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Meeting">
              <select value={form.meeting_id} onChange={set('meeting_id')}>
                <option value="">None</option>
                {(p.meetings || []).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                    {x.scheduled_at ? ` (${fmtShortDate(x.scheduled_at)})` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reviewer">
              <select value={form.reviewer_member_id} onChange={set('reviewer_member_id')}>
                <option value="">Assign later</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Responsible PM">
              <select
                value={form.responsible_pm_member_id}
                onChange={set('responsible_pm_member_id')}
              >
                <option value="">None</option>
                {managers
                  .filter((m) => m.role === 'portfolio_manager')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </Field>
          </>
        )}
        {pickers.status === 'error' ? (
          <p className="dsr-note">
            Some lists could not be loaded. You can link them after creating.
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

const QUANT_TYPES = DELIVERABLE_TYPES.filter(
  (t) =>
    t.group === 'quant' ||
    ['sensitivity_analysis', 'financial_forecast', 'supporting_documentation', 'other'].includes(
      t.key,
    ),
);
const ORG_TYPES = DELIVERABLE_TYPES.filter((t) => t.group !== 'quant');

export function AddDeliverableDialog({
  open,
  onClose,
  api,
  dossier,
  requirements = [],
  onAdded,
  preset = null,
}) {
  const quant = dossier?.workspace === 'quant';
  const personal = dossier?.scope === 'personal';
  const pickers = usePickers(api, open);
  const p = pickers.data || {};
  const [tab, setTab] = useState(preset?.tab || 'upload');
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState(quant ? 'backtest_report' : 'pitch_presentation');
  const [reqKey, setReqKey] = useState('');
  const [restricted, setRestricted] = useState(false);
  const [linkKind, setLinkKind] = useState(
    preset?.kind || (quant ? 'backtest_run' : 'research_note'),
  );
  const [refId, setRefId] = useState(preset?.refId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setError(null);
      if (preset) {
        setTab(preset.tab || 'link');
        if (preset.kind) setLinkKind(preset.kind);
        if (preset.refId) setRefId(preset.refId);
      }
    }
  }, [open, preset]);

  const types = quant ? QUANT_TYPES : ORG_TYPES;
  const linkKinds = [
    ...(personal
      ? []
      : quant
        ? []
        : [
            ['research_note', 'Research Library document'],
            ['sonar_report', 'Sonar report'],
          ]),
    ...(quant
      ? [
          ['backtest_run', 'Saved backtest'],
          ['validation_run', 'Validation run'],
          ['strategy_version', 'Strategy configuration'],
        ]
      : []),
  ];
  const linkOptions = (() => {
    const name = (sid) => (p.strategies || []).find((s) => s.id === sid)?.name || 'Strategy';
    switch (linkKind) {
      case 'research_note':
        return (p.notes || []).map((n) => [n.id, `${n.ticker ? `${n.ticker}: ` : ''}${n.title}`]);
      case 'sonar_report':
        return (p.reports || []).map((n) => [n.id, `${n.ticker ? `${n.ticker}: ` : ''}${n.title}`]);
      case 'backtest_run':
        return (p.runs || [])
          .filter((r) => !dossier?.strategy_id || r.strategy_id === dossier.strategy_id)
          .map((r) => [
            r.id,
            `${name(r.strategy_id)} · ${fmtShortDate(r.completed_at || r.created_at)} · ${r.status}`,
          ]);
      case 'validation_run':
        return (p.validations || []).map((r) => [
          r.id,
          `${name(r.strategy_id)} · ${fmtShortDate(r.completed_at || r.created_at)} · ${r.status}`,
        ]);
      case 'strategy_version':
        return (p.versions || [])
          .filter((v) => !dossier?.strategy_id || v.strategy_id === dossier.strategy_id)
          .map((v) => [v.id, `${name(v.strategy_id)} v${v.version}`]);
      default:
        return [];
    }
  })();

  const submit = async (e) => {
    e?.preventDefault();
    setError(null);
    if (tab === 'upload') {
      if (!file) return setError('Choose a file.');
      if (file.size > UPLOAD_MAX_BYTES) return setError('Files are limited to 25 MB.');
      setBusy(true);
      const res = await api.upload(dossier.id, file, {
        title: title || undefined,
        deliverable_type: type,
        requirement_key: reqKey || undefined,
        visibility: restricted ? 'restricted' : undefined,
      });
      setBusy(false);
      if (!res.ok) return setError(res.error);
    } else {
      if (!refId) return setError('Choose what to link.');
      setBusy(true);
      const res = await api.link(dossier.id, {
        source_kind: linkKind,
        ref_id: refId,
        title: title || undefined,
        requirement_key: reqKey || undefined,
        visibility: restricted ? 'restricted' : undefined,
      });
      setBusy(false);
      if (!res.ok) return setError(res.error);
    }
    setFile(null);
    setTitle('');
    setRefId('');
    onAdded?.();
  };

  const footer = (
    <>
      <button type="button" className="dsr-btn" onClick={onClose}>
        Cancel
      </button>
      <button type="submit" form="dsr-add" className="dsr-btn dsr-btn--primary" disabled={busy}>
        {busy ? 'Adding' : 'Add to dossier'}
      </button>
    </>
  );

  return (
    <Modal open={open} onClose={onClose} title="Add a deliverable" footer={footer}>
      <form id="dsr-add" className="dsr-form" onSubmit={submit}>
        <div className="dsr-tabs" role="tablist" aria-label="How to add">
          {[
            ['upload', 'Upload a file'],
            ...(linkKinds.length
              ? [['link', quant ? 'Link a saved result' : 'Link a document']]
              : []),
          ].map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`dsr-tab${tab === k ? ' is-on' : ''}`}
              onClick={() => setTab(k)}
            >
              {l}
            </button>
          ))}
        </div>
        {error ? (
          <p className="dsr-state dsr-state--error" role="alert">
            {error}
          </p>
        ) : null}
        {tab === 'upload' ? (
          <>
            <Field
              label="File"
              wide
              hint="PDF, PowerPoint, Excel, CSV, Word, images or a Jupyter notebook. Up to 25 MB."
            >
              <input
                type="file"
                accept=".pdf,.pptx,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg,.webp,.ipynb"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </Field>
            <Field label="Deliverable type">
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field label="Source">
              <select
                value={linkKind}
                onChange={(e) => {
                  setLinkKind(e.target.value);
                  setRefId('');
                }}
              >
                {linkKinds.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Item"
              hint={
                quant
                  ? 'Only finished runs you own. Their recorded facts are frozen into the dossier.'
                  : 'Only documents you can read.'
              }
            >
              <select value={refId} onChange={(e) => setRefId(e.target.value)}>
                <option value="">{pickers.status === 'loading' ? 'Loading' : 'Choose'}</option>
                {linkOptions.map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        <Field label="Title" hint="Defaults to the file or source name.">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </Field>
        {requirements.length ? (
          <Field label="Satisfies requirement">
            <select value={reqKey} onChange={(e) => setReqKey(e.target.value)}>
              <option value="">Match by type</option>
              {requirements.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                  {r.required ? ' (required)' : ''}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {!personal ? (
          <label className="dsr-check">
            <input
              type="checkbox"
              checked={restricted}
              onChange={(e) => setRestricted(e.target.checked)}
            />
            <span>
              Restricted: only the owner, contributors, reviewers, the responsible PM and executives
              see its name and contents.
            </span>
          </label>
        ) : null}
      </form>
    </Modal>
  );
}
