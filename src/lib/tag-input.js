/**
 * Tag input rules (Dec 6 2026): the pure logic behind the shared TagInput
 * (src/components/ds/TagInput.jsx) and its variants. No React, so every rule is
 * unit-tested (scripts/check-tag-input.mjs).
 *
 *   splitter         the separators: comma, semicolon and newline; whitespace only on request
 *   commitText       turns typed or pasted text into chips: adds the good values, keeps the
 *                    rest in the field with a message, reports duplicates, respects a maximum
 *   email*           the invitation email rule (the same as POST /api/org/invites)
 *   researchTag*     multi-word topic labels, case-insensitive duplicates
 *   ticker*          symbols through the existing sanitizeTicker
 */
import { sanitizeTicker } from '@/lib/sanitize';

/** Comma, semicolon and newline always separate; whitespace too when asked (emails, symbols). */
export function splitter(splitOnSpace = false) {
  return splitOnSpace ? /[\s,;]+/ : /[,;\n\r]+/;
}

const plainKey = (v) => v;

/**
 * Commit text to a list of chips.
 *   text      what was typed or pasted
 *   tags      the current chips (strings)
 *   options   normalize, validate (true or a message), max, splitOnSpace,
 *             keyOf (how two values are compared, e.g. lowercased)
 * Returns { added, draft, problem, duplicate }:
 *   added      the new chips, in order, never a duplicate of an existing or another new one
 *   draft      what stays in the field: every value that failed, so it can be corrected
 *   problem    the first message (invalid value or the maximum), '' when none
 *   duplicate  the first value that was already there, or null (shown in words, not only flashed)
 */
export function commitText(text, tags = [], options = {}) {
  const {
    normalize = (t) => t.trim(),
    validate,
    max,
    splitOnSpace = false,
    keyOf = plainKey,
  } = options;
  const parts = String(text ?? '')
    .split(splitter(splitOnSpace))
    .map((p) => normalize(p))
    .filter(Boolean);
  const have = new Set(tags.map((t) => keyOf(t)));
  const added = [];
  const left = [];
  let problem = '';
  let duplicate = null;
  for (const p of parts) {
    const check = validate ? validate(p) : true;
    const k = keyOf(p);
    if (check !== true) {
      left.push(p);
      problem ||= typeof check === 'string' && check ? check : 'This value is not accepted.';
    } else if (have.has(k)) {
      duplicate ??= p;
    } else if (max != null && tags.length + added.length >= max) {
      left.push(p);
      problem ||= `Up to ${max} at a time.`;
    } else {
      added.push(p);
      have.add(k);
    }
  }
  const joiner = splitOnSpace ? ' ' : ', ';
  return { added, draft: left.join(joiner), problem, duplicate };
}

/* ---------- Email recipients ---------- */

/** The invitation rule: trimmed and lowercased (the server stores it that way). */
export function normalizeEmail(v) {
  return String(v ?? '')
    .trim()
    .replace(/^mailto:/i, '')
    .replace(/^<|>$/g, '')
    .toLowerCase();
}

/* The same pattern POST /api/org/invites enforces. A match is a format check, never proof
   that the address exists or has an account. */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** An email check, with the organization's domain policy when it has one. */
export function emailValidator({ domain } = {}) {
  const d = String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '');
  return (v) => {
    if (v.length > 254 || !EMAIL_PATTERN.test(v)) return `${v} is not a valid email address.`;
    if (d && !v.endsWith(`@${d}`)) return `${v} does not end in @${d}.`;
    return true;
  };
}

/* ---------- Research tags ---------- */

export const RESEARCH_TAG_MAX_LENGTH = 40;

/** A topic label: trimmed, inner spaces collapsed, no markup characters, bounded length. */
export function normalizeResearchTag(v) {
  return String(v ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, RESEARCH_TAG_MAX_LENGTH)
    .trim();
}

/** "Banks" and "banks" are the same tag; the first spelling is kept. */
export const researchTagKey = (v) => String(v ?? '').toLowerCase();

/* ---------- Tickers ---------- */

/** A symbol through the app's existing sanitizer (uppercase, letters, digits, dot, dash). */
export function normalizeTicker(v) {
  return sanitizeTicker(
    String(v ?? '')
      .trim()
      .replace(/^\$/, ''),
  );
}

/** A symbol's syntax only: whether it is a real instrument is the caller's lookup. */
export function tickerSyntax(v) {
  return /^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(v) ? true : `${v} is not a valid symbol.`;
}

/* ---------- Research Library notes ---------- */

export const LIBRARY_TAG_LIMIT = 12;

/**
 * The tags a Research Library note saves: the chips, then the note's ticker as a tag (so it
 * is found by tag search) unless it is already there, capped at twelve. The ticker reserves
 * its place, so the field allows one chip fewer while a ticker is set and not yet a tag.
 */
export function libraryTags(tags = [], ticker = '') {
  const out = [];
  const seen = new Set();
  for (const t of tags) {
    const n = normalizeResearchTag(t);
    const k = researchTagKey(n);
    if (n && !seen.has(k)) {
      seen.add(k);
      out.push(n);
    }
  }
  const tk = String(ticker || '')
    .trim()
    .toLowerCase();
  if (tk && !seen.has(tk)) out.push(tk);
  return out.slice(0, LIBRARY_TAG_LIMIT);
}

export function libraryTagRoom(tags = [], ticker = '') {
  const tk = String(ticker || '')
    .trim()
    .toLowerCase();
  const reserved = tk && !tags.some((t) => researchTagKey(t) === tk) ? 1 : 0;
  return LIBRARY_TAG_LIMIT - reserved;
}
