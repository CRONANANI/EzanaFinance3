'use client';

/**
 * PublishDialog: making a public link for one saved answer (ssa-, sonar-save-actions.css).
 *
 * Shows exactly what will be public, as the server built it from the stored answer, and what in it
 * looks private. The reader can put the question in other words and leave the summary or the
 * takeaways out, then confirms. The server checks all of it again and publishes only what was shown.
 */
import { useCallback, useEffect, useState } from 'react';
import { Checkbox, Modal, Textarea } from '@/components/ds';

const PART = {
  question: 'The question',
  headline: 'The headline',
  summary: 'The summary',
  takeaways: 'The takeaways',
  sources: 'The sources',
};
const OMIT = ['summary', 'takeaways'];

async function ask(id, body) {
  const res = await fetch(`/api/sonar/saved/${id}/publication`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

export function PublishDialog({ open, onClose, ensureSaved, onPublished }) {
  const [view, setView] = useState(null);
  const [question, setQuestion] = useState('');
  const [omit, setOmit] = useState([]);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);

  const look = useCallback(
    async (choices) => {
      setBusy(true);
      setError(null);
      setAgreed(false);
      try {
        const saved = await ensureSaved();
        const r = await ask(saved.id, choices);
        if (!r.ok) throw new Error(r.json.error || 'That could not be checked. Try again.');
        setView(r.json);
        setQuestion(r.json.content.question || '');
        setStale(false);
      } catch (e) {
        setView(null);
        setError(e.message);
      } finally {
        setBusy(false);
      }
    },
    [ensureSaved],
  );
  useEffect(() => {
    if (open) {
      setOmit([]);
      look({});
    }
    /* Once per opening: `look` changes when the answer is saved, which is not a reason to ask again. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await ensureSaved();
      const r = await ask(saved.id, {
        publicQuestion: question,
        omit,
        confirm: true,
        digest: view.digest,
      });
      if (r.ok) {
        onPublished({ ...saved, ...r.json.item });
        return;
      }
      if (r.json.content) {
        setView(r.json);
        setAgreed(false);
      }
      setError(r.json.error || 'Nothing was published. Try again.');
    } catch {
      setError('Could not connect. Nothing was published.');
    } finally {
      setBusy(false);
    }
  };

  const c = view?.content;
  const found = view?.findings || [];
  const blocked = found.some((f) => f.part === 'headline' || f.part === 'sources');
  const toggle = (part) => {
    setOmit((o) => (o.includes(part) ? o.filter((x) => x !== part) : [...o, part]));
    setStale(true);
  };

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Share by public link"
      size="560px"
      className="ssa-publish"
      footer={
        c ? (
          <>
            <button type="button" className="ssa-btn" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            {stale ? (
              <button
                type="button"
                className="ssa-btn ssa-btn--primary"
                disabled={busy}
                onClick={() => look({ publicQuestion: question, omit })}
              >
                Update preview
              </button>
            ) : (
              <button
                type="button"
                className="ssa-btn ssa-btn--primary"
                disabled={busy || !view.ready || !agreed}
                onClick={publish}
              >
                Create public link
              </button>
            )}
          </>
        ) : null
      }
    >
      <div className="ssa-dialog" aria-busy={busy}>
        {!c && !error ? <p className="ssa-muted">Checking what would be public…</p> : null}
        {error ? (
          <p className="ssa-error" role="alert">
            {error}
          </p>
        ) : null}
        {c ? (
          <>
            <p className="ssa-muted">
              Anyone who has the link can read this page, without an account. This is all of it.
            </p>
            {found.length ? (
              <div className="ssa-found" role="alert">
                <p>This looks private:</p>
                <ul>
                  {found.map((f) => (
                    <li key={`${f.part}-${f.kind}`}>
                      {PART[f.part]} contains {f.label}.
                    </li>
                  ))}
                </ul>
                <p>
                  {blocked
                    ? 'Sonar’s own words cannot be changed, so this answer cannot be shared by link.'
                    : 'Write the question in other words, or leave the part out.'}
                </p>
              </div>
            ) : null}
            <Textarea
              label="Question on the page"
              value={question}
              maxLength={300}
              rows={2}
              onChange={(e) => {
                setQuestion(e.target.value);
                setStale(true);
              }}
            />
            <div
              className="ssa-preview"
              role="region"
              aria-label="What will be public"
              tabIndex={0}
            >
              {c.headline ? <p className="ssa-preview-lead">{c.headline}</p> : null}
              {c.summary ? <p>{c.summary}</p> : null}
              {c.takeaways.length ? (
                <ul>
                  {c.takeaways.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              ) : null}
              {c.sources.length ? (
                <p className="ssa-muted">Sources: {c.sources.map((s) => s.name).join(', ')}</p>
              ) : null}
            </div>
            {OMIT.map((part) => (
              <Checkbox
                key={part}
                label={`Leave out the ${part}`}
                checked={omit.includes(part)}
                disabled={busy}
                onChange={() => toggle(part)}
              />
            ))}
            <Checkbox
              label="I have read this page and it holds nothing private"
              checked={agreed}
              disabled={busy || stale || !view.ready}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <p className="ssa-muted">
              Ezana looks for common private details and cannot find them all. The link works for{' '}
              {view.days} days, or until you turn it off. A copy someone made cannot be called back.
            </p>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
