/**
 * Compose validation (Sonar 6.7 stabilization, Nov 30 2026). Pure, client-safe.
 */
import { CAPABILITIES } from './registry.js';

/**
 * Why a composition cannot run, one sentence per analysis (empty when it can). An analysis
 * with values out of range, one Sonar cannot run, or an "Other" instruction with no real
 * words blocks submission; a conditional one (Sonar still needs a subject) does not.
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
    if (a.relation === 'other') {
      const t = String(a.custom || '').trim();
      if (!/[a-z]{3,}/i.test(t) || t.split(/\s+/).length < 2)
        out.push(
          `${name}: write the instruction in a few words (for example "only US-listed companies").`,
        );
    }
  }
  return out.map((m) => m.replace(/\.\.$/, '.'));
}
