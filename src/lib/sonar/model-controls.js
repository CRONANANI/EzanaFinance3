/** Checks a change to the model limits (admin). Pure; tested in check-sonar-model-usage.mjs. */
export const CONTROL_PURPOSES = ['all', 'intent', 'research', 'review', 'other'];
export const LIMIT_FIELDS = {
  daily_requests: 1_000_000,
  user_daily: 100_000,
  org_daily: 1_000_000,
  daily_cost_micros: 10_000_000_000,
  max_in_flight: 1_000,
  max_attempts: 10,
  unpriced_cost_micros: 1_000_000_000,
};

/** -> { ok: true, purpose, patch } | { ok: false, error } */
export function cleanControl(body) {
  const b = body && typeof body === 'object' ? body : {};
  if (!CONTROL_PURPOSES.includes(b.purpose)) return { ok: false, error: 'Unknown purpose.' };
  const patch = {};
  if ('enabled' in b) {
    if (typeof b.enabled !== 'boolean') return { ok: false, error: 'enabled is true or false.' };
    patch.enabled = b.enabled;
  }
  for (const [k, max] of Object.entries(LIMIT_FIELDS)) {
    if (!(k in b)) continue;
    /* null is no limit, and is only ever written on purpose. */
    if (b[k] !== null && !(Number.isInteger(b[k]) && b[k] >= 0 && b[k] <= max))
      return { ok: false, error: `${k} is a whole number from 0 to ${max}, or null for no limit.` };
    if (k === 'max_attempts' && !b[k])
      return { ok: false, error: 'max_attempts is a whole number from 1 to 10.' };
    patch[k] = b[k];
  }
  if (!Object.keys(patch).length) return { ok: false, error: 'Nothing to change.' };
  /* Reading questions with a model costs money on every open question. */
  if (b.purpose === 'intent' && patch.enabled && b.confirm !== 'intent')
    return {
      ok: false,
      error: 'Send confirm: "intent" to turn on reading questions with a model.',
    };
  return { ok: true, purpose: b.purpose, patch };
}
