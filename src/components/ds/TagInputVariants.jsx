'use client';

/**
 * Tag input variants (Dec 6 2026): small wrappers over the one TagInput, each with its domain's
 * normalization and validation from src/lib/tag-input.js.
 *
 *   EmailTagInput     recipients: trimmed, lowercased, the invite route's format check and the
 *                     organization's domain policy; spaces separate too. A valid chip is a
 *                     format check only, never proof the address exists or has an account.
 *   ResearchTagInput  topics and labels: multi-word tags kept whole, case-insensitive duplicates
 *   TickerTagInput    symbols through sanitizeTicker; syntax only by default. Pass `onAdd` to
 *                     resolve symbols through an existing lookup before they become chips.
 *   MemberChips       selected members as chips with the shared MemberAvatar. Selection stays in
 *                     the page's existing authorized member picker; this never accepts free text.
 */
import { forwardRef, useMemo } from 'react';
import { TagInput, TagList } from './TagInput';
import { MemberAvatar } from './Avatar';
import {
  emailValidator,
  normalizeEmail,
  normalizeResearchTag,
  normalizeTicker,
  researchTagKey,
  tickerSyntax,
} from '@/lib/tag-input';

export const EmailTagInput = forwardRef(function EmailTagInput(
  { domain, placeholder, ...rest },
  ref,
) {
  const validate = useMemo(() => emailValidator({ domain }), [domain]);
  return (
    <TagInput
      ref={ref}
      splitOnSpace
      normalize={normalizeEmail}
      validate={validate}
      placeholder={placeholder || (domain ? `name@${domain}` : 'name@university.edu')}
      {...rest}
    />
  );
});

export const ResearchTagInput = forwardRef(function ResearchTagInput(props, ref) {
  return (
    <TagInput
      ref={ref}
      normalize={normalizeResearchTag}
      keyOf={researchTagKey}
      placeholder="Add a tag"
      {...props}
    />
  );
});

export const TickerTagInput = forwardRef(function TickerTagInput(
  { validate = tickerSyntax, normalize = normalizeTicker, ...rest },
  ref,
) {
  return (
    <TagInput
      ref={ref}
      splitOnSpace
      normalize={normalize}
      validate={validate}
      placeholder="AAPL, MSFT"
      {...rest}
    />
  );
});

/** Members chosen through an existing authorized picker, shown as removable chips. */
export function MemberChips({ members = [], onRemove, label = 'Selected members', orgId }) {
  return (
    <TagList
      label={label}
      items={members}
      getKey={(m) => m.member_id || m.id}
      getLabel={(m) => m.display_name || m.name || 'Member'}
      renderLead={(m) => <MemberAvatar member={m} orgId={orgId} size={20} />}
      onRemove={onRemove}
    />
  );
}
