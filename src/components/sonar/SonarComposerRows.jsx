'use client';

/**
 * SonarComposerRows (Nov 22 2026): one line in the search pill per Research Composer
 * resource. Every added item (an analysis, a saved query, a model, a chart, an Echo
 * article, a photo) gets a row: its name and type, where it came from ("Auto-configured"
 * when Sonar read it from the question, "Added" when the reader chose it), how Sonar will
 * use it, its status, and a remove action. An analysis row expands to its typed
 * parameters, its relationship choices (with "Other" for the reader's own instruction) and
 * its subject. Every control maps to a typed parameter in the registry.
 *
 * 4.0 (Nov 23 2026): rows follow insertion order (one list, not analyses then the rest). A
 * query row offers analytical relationships first (a holdings intersection, comparison,
 * difference, union) when its output and the subject's holdings are both security sets,
 * then evidence handling. An analysis row shows "Analyze" (its target dataset) under the
 * research subject, and a "Uses ..." line when it depends on an earlier attachment.
 */

import { useEffect, useRef, useState } from 'react';
import { composeSuggestion } from '@/lib/sonar/answer-contract';
import {
  CAPABILITIES,
  paramsFor,
  relationText,
  relationsFor,
  onSet,
} from '@/lib/sonar/composer/registry';
import {
  analysisTargets,
  queryRelationOptions,
  SET_OPS,
  MATCH_LEVELS,
} from '@/lib/sonar/composer/context';
import { portfolioGap } from '@/lib/sonar/composer/schema';
import { scope13FQuery } from '@/lib/sonar/composer/thirteen-f';

export const KIND_LABEL = {
  analysis: 'Analysis',
  query: 'EzanaQL query',
  model: 'Model',
  chart: 'Chart',
  echo: 'Echo article',
  photo: 'Photo',
};
export const KIND_ICON = {
  photo: 'bi-image',
  chart: 'bi-bar-chart-line',
  model: 'bi-box',
  query: 'bi-terminal',
  echo: 'bi-journal-text',
};

/** How a non-analysis resource can be used. The first is the default. */
export const CONTEXT_RELATIONS = {
  query: [
    'Use its results as evidence',
    'Compare its results with the answer',
    'Limit the answer to its results',
  ],
  model: [
    "Apply the model's method to this question",
    "Check the answer against the model's assumptions",
    'Explain how the model would apply',
  ],
  chart: ['Use its series as evidence', 'Compare it with the latest data'],
  echo: [
    "Investigate the article's claims",
    'Compare its conclusions with current evidence',
    'Explore the companies and industries it covers',
  ],
  photo: ['Read it as evidence'],
};

const STATUS = {
  supported: { label: 'Ready', tone: 'ok' },
  conditional: { label: 'Needs input', tone: 'warn' },
  validation_error: { label: 'Check values', tone: 'bad' },
  unsupported: { label: 'Not available', tone: 'bad' },
  unrelated: { label: 'No match', tone: 'bad' },
};

function ParamControl({ a, p, onParam }) {
  const v = a.params?.[p.id];
  const id = `scr-${a.key}-${p.id}`;
  const max = typeof p.max === 'function' ? p.max(a) : p.max;
  if (p.type === 'multi') {
    const on = Array.isArray(v) ? v : [];
    return (
      <fieldset className="scr-param scr-param--multi">
        <legend>{p.label}</legend>
        <div className="scr-checks">
          {p.options.map((o) => (
            <label key={o.value} className={`scr-check${on.includes(o.value) ? ' is-on' : ''}`}>
              <input
                type="checkbox"
                checked={on.includes(o.value)}
                onChange={(e) =>
                  onParam(
                    a.key,
                    p.id,
                    e.target.checked ? [...on, o.value] : on.filter((x) => x !== o.value),
                  )
                }
              />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (p.type === 'enum') {
    return (
      <label className="scr-param" htmlFor={id}>
        <span>{p.label}</span>
        <select id={id} value={v ?? ''} onChange={(e) => onParam(a.key, p.id, e.target.value)}>
          {p.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <label
      className="scr-param"
      htmlFor={id}
      title={typeof p.effect === 'function' ? p.effect(a) : p.effect}
    >
      <span>
        {p.id === 'top_n' && onSet(a) ? 'Companies' : p.label}
        {p.id === 'top_n' && onSet(a) ? (
          <em className="scr-param-max">
            {a.target?.count != null ? ` of ${a.target.count}` : ' (count pending)'}
          </em>
        ) : p.id === 'top_n' && a.subject?.eligible != null ? (
          <em className="scr-param-max">
            {max < a.subject.eligible ? ` (max ${max})` : ` of ${a.subject.eligible}`}
          </em>
        ) : null}
      </span>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={p.min}
        max={max}
        step={p.step || 1}
        value={v ?? ''}
        placeholder={p.placeholder || ''}
        onChange={(e) =>
          onParam(a.key, p.id, e.target.value === '' ? null : Number(e.target.value))
        }
      />
    </label>
  );
}

function DependsOn({ a, ctx }) {
  const prod = a.target?.dependsOn?.[0];
  if (!prod || !a.target?.dataset) return null;
  const n = ctx.items.findIndex((i) => i.key === prod);
  return (
    <p className="scr-dep">
      <i className="bi bi-arrow-return-right" aria-hidden="true" /> Uses{' '}
      <strong>{a.target.dataset.label}</strong>
      {n >= 0 ? <span className="scr-dep-from"> from attachment {n + 1}</span> : null}
    </p>
  );
}

function AnalysisRow({ a, api, ctx, index, conflict }) {
  /* Collapsed by default; a row that needs the reader (a value to fix, a filer to choose,
     a stale target) opens on its own. */
  const [userOpen, setOpen] = useState(null);
  const needs =
    a.status === 'validation_error' ||
    a.subject?.candidates?.length > 1 ||
    /* P0: a screen over a universe (a sector or named tickers) has no single subject;
       an empty Subject field is not a missing input. */
    (!a.subject && !onSet(a) && !universeOf(a)) ||
    Boolean(a.target?.stale);
  const open = userOpen ?? needs;
  const rowRef = useRef(null);
  /* P0: the editor is a popover over the page (it no longer pushes the answer down):
     Escape and a click outside close it, focus returns to the edit button. */
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        rowRef.current?.querySelector('.scr-edit')?.focus();
      }
    };
    const onDown = (e) => {
      if (rowRef.current && !rowRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);
  const suggestion = a.capability === 'financial-screen' ? suggestFor(a, ctx) : null;
  const cap = CAPABILITIES[a.capability];
  const st = STATUS[a.status] || STATUS.conditional;
  const rels = relationsFor(a);
  const targets = analysisTargets(a, ctx);
  const hasSets = targets.options.some((o) => o.kind === 'set');
  const subjectName = ctx.primary?.name || a.subject?.name || a.subject?.text || null;
  const pointInTime =
    a.capability === 'backtesting' && ctx.datasets.some((d) => d.role === 'derived');
  return (
    <li
      ref={rowRef}
      className={`scr-row is-${st.tone}${a.target?.dataset ? ' is-dependent' : ''}${open ? ' is-open' : ''}`}
    >
      <div className="scr-head">
        <span className="scr-n">{index + 1}</span>
        <i className={`bi ${cap.icon} scr-icon`} aria-hidden="true" />
        <span className="scr-name">{cap.label}</span>
        <span className="scr-type">Model</span>
        <span className={`scr-origin${a.origin === 'auto' ? ' is-auto' : ''}`}>
          {a.origin === 'auto' ? 'Auto-configured' : 'Added'}
        </span>
        <span className={`scr-status scr-status--${st.tone}`}>{st.label}</span>
        <button
          type="button"
          className="scr-btn scr-edit"
          aria-expanded={open}
          aria-controls={`scr-body-${a.key}`}
          aria-label={`${open ? 'Collapse' : 'Edit'} ${cap.label}`}
          onClick={() => setOpen(!open)}
        >
          <i className={`bi ${open ? 'bi-chevron-up' : 'bi-sliders'}`} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="scr-btn"
          aria-label={`Remove ${cap.label}`}
          onClick={() => api.remove(a.key)}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      </div>
      <DependsOn a={a} ctx={ctx} />
      <ConflictNote conflict={conflict} onFix={() => api.setTarget(a.key, conflict.fix.value)} />
      {suggestion ? (
        <p className="scr-rel scr-suggest">
          <span className="scr-suggest-k">Subject</span> {suggestion.subject}
          <span className="scr-suggest-k">Instruction</span> {suggestion.instruction}
        </p>
      ) : (
        <p className="scr-rel">{relationText(a) || cap.summary}</p>
      )}
      {pointInTime ? (
        <p className="scr-note">
          Backtests follow the member&apos;s dated disclosures. A strategy over the matching
          equities is not offered: which equities matched on past dates cannot be rebuilt from the
          latest holdings snapshots, and using today&apos;s list would look ahead.
        </p>
      ) : null}
      {a.issues?.length ? (
        <ul className="scr-issues">
          {a.issues.map((i, n) => (
            <li key={n}>
              {i.message}
              {i.fix != null && i.param ? (
                <button
                  type="button"
                  className="scr-fix"
                  onClick={() => api.setParam(a.key, i.param, i.fix)}
                >
                  {i.fixLabel || `Use ${i.fix}`}
                </button>
              ) : null}
              {i.retarget ? (
                <button
                  type="button"
                  className="scr-fix"
                  onClick={() => api.setTarget(a.key, i.retarget)}
                >
                  Use {i.retargetLabel || 'the suggested target'}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <div
          className="scr-body"
          id={`scr-body-${a.key}`}
          role="dialog"
          aria-label={`${cap.label} settings`}
        >
          {suggestion ? (
            <div className="scr-suggestion">
              <p className="scr-suggest-head">Suggested from your question</p>
              <p>
                <strong>Subject:</strong> {suggestion.subject}
              </p>
              <p>
                <strong>Instruction:</strong> {suggestion.instruction}
              </p>
              {suggestion.notes.map((n) => (
                <p key={n} className="scr-note">
                  {n}
                </p>
              ))}
              {suggestion.unsupported.map((u) => (
                <p key={u} className="scr-note">
                  Not evaluated: {u}.
                </p>
              ))}
              <div className="scr-suggest-actions">
                <button type="button" className="scr-fix" onClick={() => setOpen(false)}>
                  Accept
                </button>
                <button type="button" className="scr-fix" onClick={api.reset}>
                  Reset to recommended
                </button>
              </div>
            </div>
          ) : null}
          {a.subject?.candidates?.length > 1 ? (
            <label className="scr-param scr-param--wide">
              <span>Filer</span>
              <select
                value=""
                onChange={(e) => {
                  const c = a.subject.candidates.find((x) => x.id === e.target.value);
                  if (c) api.chooseCandidate(a.key, c);
                }}
              >
                <option value="" disabled>
                  Choose which filer
                </option>
                {a.subject.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.period})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {hasSets ? (
            <>
              <p className="scr-subject">
                Research subject: <strong>{subjectName || 'not set'}</strong>
              </p>
              <label className="scr-param scr-param--wide">
                <span>Analyze</span>
                <select
                  value={a.target?.id || targets.recommended || ''}
                  onChange={(e) => api.setTarget(a.key, e.target.value)}
                >
                  {a.target?.stale ? (
                    <option value={a.target.id} disabled>
                      {a.target.label || 'Removed target'} (no longer available)
                    </option>
                  ) : null}
                  {targets.options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                      {o.id === targets.recommended ? ' (recommended)' : ''}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          {onSet(a) || universeOf(a) ? null : (
            <label className="scr-param scr-param--wide">
              <span>Subject</span>
              <input
                type="text"
                defaultValue={a.subject?.name || a.subject?.text || ''}
                placeholder="Company, fund manager or member of Congress"
                onBlur={(e) => {
                  const t = e.target.value.trim();
                  if (t !== (a.subject?.name || a.subject?.text || '')) api.setSubject(a.key, t);
                }}
              />
            </label>
          )}
          {rels.length ? (
            <label className="scr-param scr-param--wide">
              <span>How should Sonar use this?</span>
              <select
                value={a.relation === 'other' ? 'other' : a.relation}
                onChange={(e) => api.setRelation(a.key, e.target.value)}
              >
                {rels.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.text(a)}
                  </option>
                ))}
                <option value="other">Other: describe your own analysis</option>
              </select>
            </label>
          ) : null}
          {a.relation === 'other' ? (
            <label className="scr-param scr-param--wide">
              <span>Your instruction</span>
              <input
                type="text"
                defaultValue={a.custom || ''}
                maxLength={240}
                placeholder="For example: only the energy companies"
                onBlur={(e) => api.setRelation(a.key, 'other', e.target.value.trim())}
              />
            </label>
          ) : null}
          <div className="scr-params">
            {paramsFor(a).map((p) => (
              <ParamControl key={p.id} a={a} p={p} onParam={api.setParam} />
            ))}
          </div>
        </div>
      ) : null}
    </li>
  );
}

/* A screen's universe: a sector or named tickers (registry params). */
function universeOf(a) {
  return a?.params?.sector || (Array.isArray(a?.params?.tickers) && a.params.tickers.length)
    ? true
    : false;
}

/* The deterministic Subject and Instruction suggestion for a screen (answer-contract.js),
   read from the question the composition was configured from. */
function suggestFor(a, ctx) {
  const q = ctx?.question || a?.question || '';
  if (!q) return null;
  try {
    return composeSuggestion(q);
  } catch {
    return null;
  }
}

/** Sonar 5.0: an explicit choice that contradicts the question, with its correction. */
function ConflictNote({ conflict, onFix }) {
  if (!conflict) return null;
  return (
    <p className="scr-conflict" role="status">
      <i className="bi bi-exclamation-diamond" aria-hidden="true" /> {conflict.message}.{' '}
      <button type="button" className="scr-fix" onClick={onFix}>
        {conflict.fix.label}
      </button>
    </p>
  );
}

function QueryRow({ c, ctx, index, onRemove, onRelation, onMatchLevel, conflict }) {
  const { options, unavailable } = queryRelationOptions(c, ctx);
  const ops = options.filter((o) => o.family === 'portfolio_operation');
  const evidence = options.filter((o) => o.family === 'evidence');
  const set = ctx.datasets.find((d) => d.id === `set:${c.key}`);
  const gap = c.schema ? portfolioGap(c.schema) : null;
  const isSetOp = Boolean(SET_OPS[c.relation]) && c.relation !== 'compare';
  return (
    <li className="scr-row is-ctx is-query">
      <div className="scr-head">
        <span className="scr-n">{index + 1}</span>
        <i className="bi bi-terminal scr-icon" aria-hidden="true" />
        <span className="scr-name">{c.label}</span>
        <span className="scr-type">EzanaQL query</span>
        <span className="scr-origin">{c.origin === 'auto' ? 'Auto-configured' : 'Added'}</span>
        <button
          type="button"
          className="scr-btn"
          aria-label={`Remove ${c.label}`}
          onClick={() => onRemove(c.key)}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      </div>
      <p className="scr-schema">
        {c.schema?.ok
          ? `Returns ${c.schema.shape === 'securities' ? 'securities' : c.schema.shape} from ${c.schema.datasetLabel}${c.schema.identifiers.length ? ` (${c.schema.identifiers.join(', ')})` : ''}${c.schema.entity?.text ? `, filtered to ${c.schema.entity.text.replace(/\.$/, '')}` : ''}.`
          : c.schema?.error || 'Reading the query.'}
      </p>
      <label className="scr-param scr-param--wide">
        <span>How should Sonar use this?</span>
        <select
          value={c.relation || 'evidence'}
          onChange={(e) => onRelation(c.key, e.target.value)}
        >
          {ops.length ? (
            <optgroup label="Analyse with the research subject">
              {ops.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.text}
                  {o.recommended ? ' (recommended)' : ''}
                </option>
              ))}
            </optgroup>
          ) : null}
          <optgroup label="Use as material">
            {evidence.map((o) => (
              <option key={o.key} value={o.key}>
                {o.text}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      <ConflictNote conflict={conflict} onFix={() => onRelation(c.key, conflict.fix.value)} />
      {scope13FQuery(c.query).note ? (
        <p className="scr-scope">
          <i className="bi bi-calendar-check" aria-hidden="true" /> {scope13FQuery(c.query).note}
        </p>
      ) : null}
      {!ops.length && (unavailable || gap) ? (
        <p className="scr-note">Portfolio operations are not offered: {gap || unavailable}</p>
      ) : null}
      {isSetOp ? (
        <label className="scr-param scr-param--wide">
          <span>Match on</span>
          <select
            value={c.matchLevel || 'security'}
            onChange={(e) => onMatchLevel(c.key, e.target.value)}
          >
            {Object.values(MATCH_LEVELS).map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {set ? (
        <p className="scr-produces">
          <i className="bi bi-diagram-2" aria-hidden="true" /> Produces <strong>{set.label}</strong>{' '}
          (count computed when it runs)
        </p>
      ) : null}
    </li>
  );
}

function ContextRow({ c, index, onRemove, onRelation }) {
  const rels = CONTEXT_RELATIONS[c.kind] || [];
  return (
    <li className={`scr-row is-ctx${c.status === 'reading' ? ' is-reading' : ''}`}>
      <div className="scr-head">
        <span className="scr-n">{index + 1}</span>
        <i className={`bi ${KIND_ICON[c.kind] || 'bi-paperclip'} scr-icon`} aria-hidden="true" />
        <span className="scr-name">{c.label}</span>
        <span className="scr-type">{KIND_LABEL[c.kind] || 'Context'}</span>
        <span className="scr-origin">Added</span>
        {c.status === 'reading' ? (
          <span className="scr-status scr-status--warn">Reading</span>
        ) : null}
        {rels.length > 1 ? (
          <select
            className="scr-rel-select"
            aria-label={`How Sonar should use ${c.label}`}
            value={c.relation || rels[0]}
            onChange={(e) => onRelation(c.key, e.target.value)}
          >
            {rels.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        ) : null}
        <button
          type="button"
          className="scr-btn"
          aria-label={`Remove ${c.label}`}
          onClick={() => onRemove(c.key)}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

export function SonarComposerRows({
  ordered = [],
  ctx,
  api,
  onRemoveContext,
  onContextRelation,
  onQueryRelation,
  onMatchLevel,
  conflicts = {},
  autoCount = 0,
  dismissedCount = 0,
  deep = null,
  running = false,
}) {
  if (!ordered.length && !dismissedCount) return null;
  return (
    <div className="scr" aria-label="Research Composer resources">
      {autoCount || dismissedCount ? (
        <p className="scr-summary" role="status">
          {autoCount ? (
            <>
              <i className="bi bi-stars" aria-hidden="true" /> Sonar configured {autoCount} research{' '}
              {autoCount === 1 ? 'capability' : 'capabilities'} from your question.
            </>
          ) : (
            <>Automatic configuration is off for this question.</>
          )}
          <button type="button" className="scr-link" onClick={api.reset}>
            Reset to recommended
          </button>
        </p>
      ) : null}
      {ctx?.subjects?.length > 1 ? (
        <p className="scr-subjects">
          Subjects:{' '}
          {ctx.subjects.map((s, i) => (
            <span key={`${s.role}:${s.name}`}>
              {i ? ', ' : ''}
              <strong>{s.name}</strong> (
              {s.role === 'primary' ? 'research subject' : 'from a query'})
            </span>
          ))}
        </p>
      ) : null}
      <ul className="scr-list">
        {ordered.map((c, i) =>
          c.kind === 'analysis' ? (
            <AnalysisRow
              key={c.key}
              a={c}
              api={api}
              ctx={ctx}
              index={i}
              conflict={conflicts[c.key]}
            />
          ) : c.kind === 'query' ? (
            <QueryRow
              key={c.key}
              c={c}
              ctx={ctx}
              index={i}
              onRemove={onRemoveContext}
              onRelation={onQueryRelation}
              onMatchLevel={onMatchLevel}
              conflict={conflicts[c.key]}
            />
          ) : (
            <ContextRow
              key={c.key}
              c={c}
              index={i}
              onRemove={onRemoveContext}
              onRelation={onContextRelation}
            />
          ),
        )}
      </ul>
      {deep?.qualifies ? (
        <p className="scr-deep">
          <i className="bi bi-layers" aria-hidden="true" /> {deep.count} research resources: this
          qualifies for Deep research. Ping asks before it runs.
        </p>
      ) : null}
      {running ? (
        <p className="scr-running" role="status">
          <i className="bi bi-arrow-repeat sqb-spin" aria-hidden="true" /> Running the attached
          analyses
        </p>
      ) : null}
    </div>
  );
}

export default SonarComposerRows;
