'use client';

/**
 * TagInput (Dec 6 2026): several values in one field, as chips. Adapted from the Affect UI
 * "Tag Input (clean)" reference to JSX on Ezana tokens (tag-input.css, class prefix ds-tag),
 * with the ds Input's look. The rules live in src/lib/tag-input.js; usage and the inventory in
 * docs/ui/EZANA_TAG_INPUT_SYSTEM.md.
 *
 * Two ways to add:
 *   local     the field adds what passes `validate` (the default)
 *   resolved  `onAdd(values)` receives the candidates and the parent decides what becomes a
 *             chip (e.g. after a server lookup); return { rejected, message } to keep values in
 *             the field. Chips are then only what the parent passes in `value`.
 *
 * Values are strings, or objects with `getKey` / `getLabel` (e.g. a verified member), and
 * `renderLead(item)` puts something before the label (the shared MemberAvatar, never a home
 * made one). The forwarded ref exposes { focus(), commit() }: commit() adds the unfinished
 * text and returns the next list synchronously, so a form never loses the last typed value.
 *
 * Keyboard: Enter, comma or semicolon add (spaces too with splitOnSpace); Tab adds and moves
 * on; Backspace on an empty field marks the last chip, a second press removes it; Left from the
 * start of the field walks the chips, Right walks back; Delete or Backspace removes a focused
 * chip; Escape clears the draft. Pasting a list adds every good value at once. IME composition
 * never commits.
 */
import { forwardRef, useId, useImperativeHandle, useRef, useState } from 'react';
import { commitText, splitter } from '@/lib/tag-input';
import './tag-input.css';

const identity = (v) => v;
const textOf = (v) => (typeof v === 'string' ? v : (v?.label ?? v?.key ?? ''));
const keyOfItem = (v) => (typeof v === 'string' ? v : (v?.key ?? v?.label ?? ''));

/** Read-only or removable chips, the same markup the field uses (e.g. a selection summary). */
export function TagList({
  items = [],
  getKey = keyOfItem,
  getLabel = textOf,
  renderLead,
  onRemove,
  disabled = false,
  label,
  className,
}) {
  if (!items.length) return null;
  return (
    <ul className={['ds-tag-list', className].filter(Boolean).join(' ')} aria-label={label}>
      {items.map((it) => {
        const text = getLabel(it);
        return (
          <li key={getKey(it)} className="ds-tag" title={text}>
            {renderLead ? <span className="ds-tag__lead">{renderLead(it)}</span> : null}
            <span className="ds-tag__text">{text}</span>
            {onRemove && !disabled ? (
              <button
                type="button"
                data-native-button
                className="ds-tag__remove"
                aria-label={`Remove ${text}`}
                onClick={() => onRemove(it)}
              >
                <i className="bi bi-x" aria-hidden="true" />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export const TagInput = forwardRef(function TagInput(
  {
    value,
    defaultValue = [],
    onChange,
    onAdd,
    onRemove,
    label,
    hint,
    error,
    optional = false,
    placeholder = 'Add…',
    validate,
    normalize = (t) => t.trim(),
    keyOf = identity,
    getKey = keyOfItem,
    getLabel = textOf,
    renderLead,
    splitOnSpace = false,
    max,
    disabled = false,
    readOnly = false,
    busy = false,
    showChips = true,
    name,
    id,
    inputRef,
    className,
    'aria-label': ariaLabel,
  },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const messageId = `${autoId}-message`;
  const liveId = `${autoId}-live`;

  const [own, setOwn] = useState(defaultValue);
  const items = value ?? own;
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [armed, setArmed] = useState(false);
  const [flash, setFlash] = useState(null);
  const [said, setSaid] = useState('');
  const [pending, setPending] = useState(false);
  const input = useRef(null);
  const box = useRef(null);

  const locked = disabled || readOnly;
  const working = busy || pending;
  const full = max != null && items.length >= max;
  const shownError = error ? error : problem || null;
  const invalid = Boolean(error) || Boolean(problem);
  const message = shownError || notice || hint || null;
  const split = splitter(splitOnSpace);
  const keys = items.map((it) => keyOf(getLabel(it)));

  const set = (next) => {
    if (value === undefined) setOwn(next);
    onChange?.(next);
  };

  /* Turn text into chips. Returns the next list (for commit() on submit). */
  const commit = (text, rest = '') => {
    const labels = items.map((it) => getLabel(it));
    const r = commitText(text, labels, { normalize, validate, max, splitOnSpace, keyOf });
    const joiner = splitOnSpace ? ' ' : ', ';
    setNotice(r.duplicate ? `${r.duplicate} is already added.` : '');
    if (r.duplicate) {
      const at = keys.indexOf(keyOf(r.duplicate));
      if (at >= 0) setFlash({ key: getKey(items[at]), n: Date.now() });
    }
    if (onAdd) {
      setDraft([r.draft, rest].filter(Boolean).join(joiner));
      setProblem(r.problem);
      if (r.added.length) {
        setPending(true);
        Promise.resolve(onAdd(r.added))
          .then((res) => {
            const rejected = Array.isArray(res?.rejected) ? res.rejected : [];
            if (rejected.length)
              setDraft((d) => [rejected.join(joiner), d].filter(Boolean).join(joiner));
            if (res?.message) setProblem(res.message);
            const ok = r.added.length - rejected.length;
            if (ok > 0) setSaid(ok === 1 ? `${r.added[0]} added` : `${ok} added`);
          })
          .catch(() => {
            setDraft((d) => [r.added.join(joiner), d].filter(Boolean).join(joiner));
            setProblem('Could not add that. Try again.');
          })
          .finally(() => setPending(false));
      }
      return items;
    }
    const next = r.added.length ? [...items, ...r.added] : items;
    if (r.added.length) {
      set(next);
      setSaid(r.added.length === 1 ? `${r.added[0]} added` : `${r.added.length} added`);
    }
    setDraft([r.draft, rest].filter(Boolean).join(joiner));
    setProblem(r.problem);
    lastLeft.current = r.draft;
    return next;
  };
  const lastLeft = useRef('');

  useImperativeHandle(
    ref,
    () => ({
      focus: () => input.current?.focus(),
      /** Adds the unfinished text now and returns the list that results. */
      commit: () => (draft.trim() ? commit(draft) : items),
      /** The same, plus the text that could not be added ('' when everything was). */
      flush: () => {
        if (!draft.trim()) return { items, draft: '' };
        lastLeft.current = '';
        const next = commit(draft);
        return { items: next, draft: onAdd ? draft : lastLeft.current };
      },
      get draft() {
        return draft;
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft, items],
  );

  const remove = (item, focusInput = true) => {
    const text = getLabel(item);
    if (onRemove) onRemove(item);
    else set(items.filter((it) => getKey(it) !== getKey(item)));
    setSaid(`${text} removed`);
    setNotice('');
    if (focusInput) input.current?.focus();
  };

  const chips = () => [...(box.current?.querySelectorAll('.ds-tag[data-chip]') ?? [])];

  const onKeyDown = (e) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    const sep = e.key === ',' || e.key === ';' || (splitOnSpace && e.key === ' ');
    if ((e.key === 'Enter' || sep) && draft.trim()) {
      e.preventDefault();
      commit(draft);
      return;
    }
    /* Tab adds what was typed but still moves focus on; with nothing typed it is untouched. */
    if (e.key === 'Tab' && draft.trim()) {
      commit(draft);
      return;
    }
    if (sep || (e.key === 'Enter' && !draft.trim() && onAdd)) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Backspace' && !draft && items.length && showChips) {
      e.preventDefault();
      if (armed) {
        remove(items[items.length - 1]);
        setArmed(false);
      } else setArmed(true);
      return;
    }
    if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0 && items.length) {
      const list = chips();
      if (list.length) {
        e.preventDefault();
        list[list.length - 1].focus();
        return;
      }
    }
    if (e.key === 'Escape' && draft) {
      e.preventDefault();
      setDraft('');
      setProblem('');
    }
    setArmed(false);
  };

  const onChipKey = (e, i) => {
    const list = chips();
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      list[Math.max(0, i - 1)]?.focus();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (i + 1 < list.length) list[i + 1].focus();
      else input.current?.focus();
    } else if ((e.key === 'Backspace' || e.key === 'Delete') && !locked) {
      e.preventDefault();
      const next = list[i + 1] ?? null;
      remove(items[i], false);
      /* Focus moves to the next chip, or back to the field: never off the control. */
      window.setTimeout(() => (next && next.isConnected ? next.focus() : input.current?.focus()));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      input.current?.focus();
    }
  };

  const onPaste = (e) => {
    const text = e.clipboardData.getData('text');
    if (!split.test(text.trim())) return;
    e.preventDefault();
    commit(draft + (draft ? (splitOnSpace ? ' ' : ',') : '') + text);
  };

  return (
    <div
      className={['ds-tag-input', className].filter(Boolean).join(' ')}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      {label != null ? (
        <div className="ds-tag-input__head">
          <label className="ds-field-label" htmlFor={inputId}>
            {label}
          </label>
          {optional ? <span className="ds-tag-input__optional">Optional</span> : null}
        </div>
      ) : null}
      <div
        ref={box}
        className="ds-tag-input__box"
        aria-busy={working || undefined}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget && !locked) {
            e.preventDefault();
            input.current?.focus();
          }
        }}
      >
        {showChips
          ? items.map((it, i) => {
              const text = getLabel(it);
              const k = getKey(it);
              return (
                <span
                  key={k}
                  className="ds-tag"
                  data-chip=""
                  tabIndex={-1}
                  title={text}
                  aria-label={locked ? text : `${text}. Press Delete to remove.`}
                  data-armed={(armed && i === items.length - 1) || undefined}
                  data-flash={flash?.key === k ? flash.n : undefined}
                  onKeyDown={(e) => onChipKey(e, i)}
                  onAnimationEnd={(e) => e.animationName === 'ds-tag-flash' && setFlash(null)}
                >
                  {renderLead ? <span className="ds-tag__lead">{renderLead(it)}</span> : null}
                  <span className="ds-tag__text">{text}</span>
                  {!locked ? (
                    <button
                      type="button"
                      data-native-button
                      className="ds-tag__remove"
                      tabIndex={-1}
                      aria-label={`Remove ${text}`}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => remove(it)}
                    >
                      <i className="bi bi-x" aria-hidden="true" />
                    </button>
                  ) : null}
                </span>
              );
            })
          : null}
        <input
          ref={(el) => {
            input.current = el;
            if (typeof inputRef === 'function') inputRef(el);
            else if (inputRef) inputRef.current = el;
          }}
          id={inputId}
          className="ds-tag-input__input"
          value={draft}
          placeholder={full ? '' : items.length && showChips ? 'Add more…' : placeholder}
          disabled={disabled || full}
          readOnly={readOnly}
          dir="auto"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          aria-label={label == null ? ariaLabel : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={[message ? messageId : null, liveId].filter(Boolean).join(' ')}
          onChange={(e) => {
            const v = e.target.value;
            setArmed(false);
            if (problem) setProblem('');
            if (notice) setNotice('');
            /* A separator typed anywhere (phone keyboards may not report the key) turns what is
               before it into chips. */
            const parts = v.split(split);
            if (parts.length > 1) commit(parts.slice(0, -1).join(','), parts[parts.length - 1]);
            else setDraft(v);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => {
            setArmed(false);
            if (draft.trim() && !onAdd) commit(draft);
          }}
        />
        {working ? (
          <i className="bi bi-arrow-repeat ds-tag-input__spin" aria-hidden="true" />
        ) : null}
      </div>
      {name
        ? items.map((it) => <input key={getKey(it)} type="hidden" name={name} value={getKey(it)} />)
        : null}
      {message || max != null ? (
        <div className="ds-tag-input__foot">
          {message ? (
            <p
              className="ds-tag-input__message"
              id={messageId}
              data-tone={shownError ? 'error' : notice ? 'notice' : 'hint'}
              aria-live={shownError || notice ? 'polite' : undefined}
            >
              {shownError ? <i className="bi bi-exclamation-circle" aria-hidden="true" /> : null}
              {message}
            </p>
          ) : null}
          {max != null ? (
            <span className="ds-tag-input__count" data-full={full || undefined}>
              {items.length}/{max}
            </span>
          ) : null}
        </div>
      ) : null}
      <span className="ds-tag-input__sr" id={liveId} role="status">
        {said}
      </span>
    </div>
  );
});

export default TagInput;
