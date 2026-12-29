'use client';

/**
 * Why I'm watching (Market Monitor 2.0, Nov 2026): a private note per user
 * per asset (it follows the asset across lists). The card shows what
 * the note says, the review date and when it was last saved; the modal edits the
 * fields from NOTE_FIELDS, validated by parseNote before save, with the
 * server's field error shown inline. Delete confirms inside the modal.
 * "Review by" is display only: it sends no reminder. Plain text only.
 */
import { useEffect, useState } from 'react';
import { ActionButton, Alert, Button, Input, Modal, Textarea } from '@/components/ds';
import { Card, Skeleton, k } from '@/components/dashboard/kit';
import {
  NOTE_FIELDS,
  NOTE_LABELS,
  NOTE_LIMITS,
  noteHeadline,
  parseNote,
} from '@/lib/watchlist/notes';

const fmtReview = (ymd) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? ymd
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const todayYmd = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** The note for the selected asset: every field it holds, or a prompt to write one. */
export function MonitoringNote({ note, status, onEdit }) {
  const headline = noteHeadline(note);
  const more = note ? NOTE_FIELDS.filter((f) => note[f] && note[f] !== headline) : [];
  const updated = note?.updatedAt ? fmtReview(String(note.updatedAt).slice(0, 10)) : null;
  return (
    <Card
      title="Why I'm watching"
      tools={
        status !== 'error' && status !== 'loading' ? (
          <ActionButton size="sm" icon={note ? 'bi-pencil' : 'bi-plus-lg'} onClick={onEdit}>
            {note ? 'Edit note' : 'Add note'}
          </ActionButton>
        ) : null
      }
    >
      {status === 'loading' ? (
        <Skeleton rows={2} height={16} />
      ) : status === 'error' ? (
        <p className={k.note}>Notes could not load. The rest of the page still works.</p>
      ) : note ? (
        <>
          <p className="wlm-note__text">{headline}</p>
          {more.length ? (
            <dl className="wlm-note__more">
              {more.map((f) => (
                <div key={f}>
                  <dt>{NOTE_LABELS[f]}</dt>
                  <dd>{note[f]}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {note.reviewOn || updated ? (
            <p className={k.note}>
              {[
                note.reviewOn ? `Review by ${fmtReview(note.reviewOn)}` : null,
                updated ? `Updated ${updated}` : null,
              ]
                .filter(Boolean)
                .join('. ')}
            </p>
          ) : null}
        </>
      ) : (
        <p className="wlm-note__text wlm-muted">
          Record why this asset is on your watchlist, what you&apos;re monitoring and what would
          change your investment thesis.
        </p>
      )}
    </Card>
  );
}

const fromNote = (note, prefill) => {
  const f = {};
  for (const k of NOTE_FIELDS) f[k] = note?.[k] || '';
  f.reviewOn = note?.reviewOn || '';
  return { ...f, ...(prefill || {}) };
};

/**
 * item     the selected asset ({ type, ticker, name })
 * note     its saved note, or null
 * prefill  fields to start with (Add to monitoring note puts a catalyst here)
 * onSave   async (note) => { ok, error?, field? }
 * onDelete async () => { ok, error? }
 */
export function NoteModal({ open, item, note, prefill = null, onClose, onSave, onDelete }) {
  const [form, setForm] = useState(() => fromNote(note, prefill));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(fromNote(note, prefill));
    setError(null);
    setConfirmDelete(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the modal opens
  }, [open]);

  if (!item) return null;
  const label = item.type === 'politician' ? item.name : item.ticker;

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    const parsed = parseNote(
      { type: item.type, ticker: item.ticker, ...form },
      { today: todayYmd() },
    );
    if (!parsed.ok) {
      setError({ text: parsed.error, field: parsed.field || null });
      return;
    }
    setBusy(true);
    const r = await onSave(parsed.note);
    setBusy(false);
    if (r?.ok) onClose();
    else setError({ text: r?.error || 'Could not save the note.', field: r?.field || null });
  };

  const del = async () => {
    setBusy(true);
    const r = await onDelete();
    setBusy(false);
    if (r?.ok) onClose();
    else setError({ text: r?.error || 'Could not delete the note.', field: null });
  };

  const fieldError = (f) => (error?.field === f ? error.text : undefined);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Why I'm watching ${label}`}
      size="560px"
      footer={
        confirmDelete ? (
          <>
            <span className="wlm-sm wlm-soft wlm-note__confirm">Delete this note?</span>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)} disabled={busy}>
              Keep it
            </Button>
            <Button variant="danger" onClick={del} loading={busy}>
              Delete note
            </Button>
          </>
        ) : (
          <>
            {note ? (
              <button
                type="button"
                className="wlm-btn wlm-btn--danger wlm-note__delete"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                Delete
              </button>
            ) : null}
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="wlm-note-form" loading={busy}>
              Save
            </Button>
          </>
        )
      }
    >
      <form id="wlm-note-form" className="wlm-note-form" onSubmit={save} noValidate>
        {NOTE_FIELDS.map((f) => (
          <Textarea
            key={f}
            id={`wlm-note-${f}`}
            label={NOTE_LABELS[f]}
            rows={f === 'hypothesis' ? 4 : 2}
            maxLength={NOTE_LIMITS[f]}
            value={form[f]}
            onChange={(e) => setForm((s) => ({ ...s, [f]: e.target.value }))}
            error={fieldError(f)}
            hint={`${form[f].length} of ${NOTE_LIMITS[f]} characters`}
          />
        ))}
        <Input
          id="wlm-note-review"
          type="date"
          label="Review on (optional)"
          min={todayYmd()}
          value={form.reviewOn}
          onChange={(e) => setForm((s) => ({ ...s, reviewOn: e.target.value }))}
          error={fieldError('reviewOn')}
          hint="Shown on the panel. No reminder is sent."
        />
        {error && !error.field ? <Alert tone="error">{error.text}</Alert> : null}
      </form>
    </Modal>
  );
}

export default MonitoringNote;
