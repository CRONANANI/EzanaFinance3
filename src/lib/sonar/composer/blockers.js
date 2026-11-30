/**
 * Compose validation (Sonar 6.7 stabilization, Nov 30 2026). Pure, client-safe.
 */
import { CAPABILITIES, INSTRUCTION_MESSAGE, instructionIssue } from './registry.js';

/**
 * Why a composition cannot run, one sentence per analysis (empty when it can). An analysis
 * with values out of range, one Sonar cannot run, or an instruction of the reader's own that
 * is empty (when they chose "Other") or has no real words blocks submission; a conditional
 * one (Sonar still needs a subject) does not.
 */
export function composeBlockers(items = []) {
  const out = [];
  for (const a of items || []) {
    if (!a || a.kind === 'query') continue;
    const name = CAPABILITIES[a.capability]?.label || a.label || 'An analysis';
    if (a.status === 'validation_error')
      out.push(`${name}: ${a.issues?.[0]?.message || 'a value is out of range'}.`);
    else if (a.status === 'unsupported' || a.status === 'unrelated')
      out.push(
        `${name}: ${a.issues?.[0]?.message || 'Sonar cannot run it for this question'}. Remove it to continue.`,
      );
    /* Nov 30 2026 repair: the instruction is checked on its effective value
       (registry.js instructionIssue). A capability with no relationship choices carries
       relation 'other' as a fallback with its instruction configured from the question, so
       an empty extra instruction never blocks it; a typed one is checked either way. An
       analysis already reported as a validation error is not reported twice. */
    else if (instructionIssue(a)) out.push(`${name}: ${INSTRUCTION_MESSAGE}.`);
  }
  return out.map((m) => m.replace(/\.\.$/, '.'));
}
