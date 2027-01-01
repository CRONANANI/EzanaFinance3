'use client';

/** Small pieces the hosting pages share. */
import { useEffect, useMemo, useState } from 'react';
import { ActionButton, Alert, Modal } from '@/components/ds';
import { qrPath } from '@/lib/competitions/retail/qr';
import { canShare, copyText } from './client';

const TONE = {
  draft: 'muted',
  upcoming: 'info',
  registration: 'pos',
  practice: 'pos',
  trading: 'pos',
  ended: 'warn',
  finalized: 'muted',
  cancelled: 'neg',
  approved: 'pos',
  accepted: 'pos',
  delivered: 'pos',
  sent: 'info',
  active: 'pos',
  pending: 'warn',
  pending_approval: 'warn',
  queued: 'muted',
  sending: 'muted',
  waiting: 'muted',
  bounced: 'neg',
  complained: 'neg',
  failed: 'neg',
  suppressed: 'warn',
  disqualified: 'neg',
  removed: 'neg',
  rejected: 'neg',
};

/** A dot and a word. The word carries the meaning. */
export function Status({ state, children }) {
  return (
    <span className="hc-status" data-tone={TONE[state] || 'muted'}>
      {children}
    </span>
  );
}

/** A heading, its tools and its content. No box. */
export function Section({ title, tools, children, id, className = '' }) {
  return (
    <section className={`hc-block ${className}`} aria-labelledby={title && id ? id : undefined}>
      {title ? (
        <div className="hc-block-head">
          <h2 id={id} className="hc-section-title">
            {title}
          </h2>
          {tools ? <div className="hc-actions">{tools}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A label above a control that has none of its own (EzDropdown). */
export function Labelled({ label, hint, error, children }) {
  return (
    <div className="ds-field">
      <span className="ds-field-label" aria-hidden="true">
        {label}
      </span>
      {children}
      {error ? (
        <span className="ds-field-error">{error}</span>
      ) : hint ? (
        <span className="ds-field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

export function CopyButton({
  text,
  label = 'Copy link',
  variant = 'secondary',
  size,
  icon = 'bi-copy',
}) {
  const [done, setDone] = useState(null);
  useEffect(() => {
    if (done === null) return undefined;
    const t = setTimeout(() => setDone(null), 2200);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <ActionButton
      variant={variant}
      size={size}
      icon={done ? 'bi-check-lg' : icon}
      onClick={async () => setDone(await copyText(text))}
    >
      <span aria-live="polite">
        {done ? 'Copied' : done === false ? 'Select and copy it' : label}
      </span>
    </ActionButton>
  );
}

export function ShareButton({ url, title }) {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(canShare()), []);
  if (!can) return null;
  return (
    <ActionButton icon="bi-share" onClick={() => navigator.share({ title, url }).catch(() => {})}>
      Share
    </ActionButton>
  );
}

/** Black on white in both themes: a scanner needs it. */
export function QrCode({ text, label, size = 176 }) {
  const qr = useMemo(() => {
    try {
      return qrPath(text);
    } catch {
      return null;
    }
  }, [text]);
  if (!qr) return null;
  return (
    <svg
      className="hc-qr"
      width={size}
      height={size}
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={qr.size} height={qr.size} className="hc-qr-ground" />
      <path d={qr.d} className="hc-qr-ink" />
    </svg>
  );
}

/** One address with what can be done with it. `secret` adds that it is shown once. */
export function LinkPanel({ url, title, secret = false, note }) {
  const [qr, setQr] = useState(false);
  return (
    <div className="hc-link-panel">
      <div className="hc-link-row">
        <input
          className="ds-input hc-link-field"
          readOnly
          value={url}
          aria-label={title}
          onFocus={(e) => e.target.select()}
        />
        <CopyButton text={url} variant="primary" label="Copy link" />
        <ShareButton url={url} title={title} />
        <ActionButton icon="bi-qr-code" aria-expanded={qr} onClick={() => setQr((v) => !v)}>
          QR code
        </ActionButton>
      </div>
      {secret ? (
        <p className="hc-muted">
          Copy it now: for safety it is shown only this once. If you lose it, replace it with a new
          link under Invitations.
        </p>
      ) : null}
      {note ? <p className="hc-muted">{note}</p> : null}
      {qr ? <QrCode text={url} label={`QR code for: ${title}`} /> : null}
    </div>
  );
}

/** Ask before something that matters. `reason` shows a text field whose words go in the record. */
export function Confirm({
  open,
  title,
  children,
  action,
  danger,
  reason,
  busy,
  onClose,
  onConfirm,
}) {
  const [why, setWhy] = useState('');
  useEffect(() => {
    if (open) setWhy('');
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="hc-actions hc-actions--end">
          <ActionButton onClick={onClose}>Back</ActionButton>
          <ActionButton
            variant={danger ? 'secondary' : 'primary'}
            className={danger ? 'hc-danger' : undefined}
            loading={busy}
            disabled={Boolean(reason) && !why.trim()}
            onClick={() => onConfirm(why.trim())}
          >
            {action}
          </ActionButton>
        </div>
      }
    >
      <div className="hc-stack">
        {children}
        {reason ? (
          <label className="ds-field">
            <span className="ds-field-label">{reason}</span>
            <textarea
              className="ds-textarea"
              rows={3}
              maxLength={300}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
            />
          </label>
        ) : null}
      </div>
    </Modal>
  );
}

export function Notice({ msg }) {
  return msg ? (
    <Alert tone={msg.tone || 'error'} title={msg.title}>
      {msg.text}
    </Alert>
  ) : null;
}

/** A competition's picture, or a quiet drawing of its own made from its name. */
export function Banner({ url, name = '', className = '' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  if (url && !broken)
    // eslint-disable-next-line @next/next/no-img-element -- stored at its final size, 1600 x 560 WebP
    return (
      <img
        className={`hc-banner ${className}`}
        src={url}
        alt=""
        loading="eager"
        onError={() => setBroken(true)}
      />
    );
  let seed = 7;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  const line = (k) =>
    Array.from({ length: 17 }, (_, i) => {
      const wave =
        Math.sin(seed / 7 + i * (0.5 + k * 0.17)) * 34 + Math.sin(seed + i * 1.7 + k) * 14;
      return `${i * 100},${(360 - i * 9 - k * 62 + wave).toFixed(1)}`;
    }).join(' ');
  return (
    <svg
      className={`hc-banner hc-banner--drawn ${className}`}
      viewBox="0 0 1600 560"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="1600" height="560" className="hc-banner-ground" />
      <polygon className="hc-banner-area" points={`0,560 ${line(0)} 1600,560`} />
      {[0, 1, 2].map((k) => (
        <polyline key={k} className="hc-banner-line" data-k={k} points={line(k)} />
      ))}
    </svg>
  );
}

/** A file from the server. Not a page link: the browser asks for it once. */
export function DownloadButton({ href, children = 'Download' }) {
  return (
    <ActionButton size="sm" icon="bi-download" onClick={() => window.location.assign(href)}>
      {children}
    </ActionButton>
  );
}
