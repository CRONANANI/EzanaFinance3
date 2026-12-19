'use client';

/**
 * "Query in EzanaQL" on every dataset page (Dec 3, 2026). Prefix eqp-.
 *
 * EzanaQLButton: a text-only button (icon and label, no outline) that opens
 * EzanaQLModal, a card centred over the page with a scrim, holding the same
 * EzanaQLBar the dimension hub uses, scoped to the page's dimension with that
 * hub's starter query and example prompts. The dimension comes from the
 * `dimension` prop, or else from the dataset taxonomy entry whose href the
 * current path sits under. Escape, the close button or a click on the scrim
 * closes it; focus moves into the card and returns to the button.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import EzanaQLBar from '@/components/ezanaql/EzanaQLBar';
import { DATASET_TAXONOMY, DIMENSION_BY_ID } from '@/lib/datasets/taxonomy';
import { HUB_EXAMPLE_PROMPTS } from '@/lib/datasets/hub-config';
import { HUB_SEEDS } from '@/lib/ezanaql/seeds';
import './ezanaql-popup.css';

/** The dimension whose dataset list holds `pathname` (longest href wins). */
export function dimensionForPath(pathname) {
  if (!pathname) return null;
  let best = null;
  for (const dim of DATASET_TAXONOMY) {
    for (const item of dim.items || []) {
      const href = item?.href;
      if (!href || !href.startsWith('/datasets/')) continue;
      if (pathname === href || pathname.startsWith(`${href}/`)) {
        if (!best || href.length > best.len) best = { id: dim.id, len: href.length };
      }
    }
  }
  return best?.id || null;
}

export function EzanaQLModal({ dimension, onClose, returnFocus }) {
  const [mounted, setMounted] = useState(false);
  const cardRef = useRef(null);
  const titleId = useId();
  const dim = DIMENSION_BY_ID[dimension];

  useEffect(() => {
    setMounted(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const target = returnFocus?.current;
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
      target?.focus?.();
    };
  }, [onClose, returnFocus]);

  useEffect(() => {
    if (!mounted) return;
    const card = cardRef.current;
    const first = card?.querySelector('textarea, input, button:not(.eqp-close)');
    (first || card)?.focus?.();
  }, [mounted]);

  /* Keep Tab inside the card while it is open. */
  const onKeyDownCard = (e) => {
    if (e.key !== 'Tab') return;
    const nodes = cardRef.current?.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
    );
    if (!nodes?.length) return;
    const list = [...nodes].filter((n) => n.offsetParent !== null);
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!mounted) return null;
  return createPortal(
    <div className="eqp-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={cardRef}
        className="eqp-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDownCard}
      >
        <div className="eqp-head">
          <h2 id={titleId} className="eqp-title">
            <i className="bi bi-terminal" aria-hidden="true" />
            Query {dim ? dim.label : 'the datasets'} with EzanaQL
          </h2>
          <button
            type="button"
            className="eqp-close"
            data-native-button
            aria-label="Close"
            onClick={onClose}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>
        <div className="eqp-body">
          <EzanaQLBar
            dimension={dimension}
            seedQuery={HUB_SEEDS[dimension] || ''}
            examplePrompts={HUB_EXAMPLE_PROMPTS[dimension] || []}
            layout="stack"
            variant="studio"
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function EzanaQLButton({ dimension = null, className = '', label = 'Query in EzanaQL' }) {
  const pathname = usePathname();
  const dim = dimension || dimensionForPath(pathname);
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  if (!dim || !DIMENSION_BY_ID[dim]) return null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`eqp-btn${className ? ` ${className}` : ''}`}
        data-native-button
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <i className="bi bi-terminal" aria-hidden="true" />
        {label}
      </button>
      {open ? <EzanaQLModal dimension={dim} onClose={close} returnFocus={btnRef} /> : null}
    </>
  );
}

export default EzanaQLButton;
