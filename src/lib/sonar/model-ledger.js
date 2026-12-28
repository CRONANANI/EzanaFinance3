/**
 * One count of model calls for every copy of the app (Dec 28 2026). SERVER ONLY.
 *
 * Vercel runs many copies, so a limit in memory limits one of them. Each model call is reserved in
 * the database first (docs/security/sql/9_SONAR_MODEL_USAGE.md): the count, the limits and the new
 * row are one step under a lock. What the call used is recorded after it.
 *
 *   withModelContext({ userId, orgId, runId, purpose, exempt }, fn)   who a call belongs to
 *   withModelPurpose(purpose, fn)                                     what a call is for
 *   metered(args, fn)                                                 reserve, call, record
 *
 * When the count cannot be made:
 *   the database refuses or does not answer   no call. The answer is built from the evidence
 *   the SQL has not been run yet              intent: no call. Everything else: as before, under
 *                                             the limits on questions (quota.js)
 *   SONAR_MODEL_CALLS=off                     no call, whatever the database says
 *
 * No question, prompt or answer is stored: ids, counts, tokens and cost only.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';

export const LEDGER_VERSION = 'model-ledger-v1';
export const PURPOSES = ['intent', 'research', 'review', 'other'];
const MISSING = new Set(['PGRST202', '42883']);
const RECHECK_MS = 5 * 60_000;

const context = new AsyncLocalStorage();
export const modelContext = () => context.getStore() || {};
export const withModelContext = (ctx, fn) => context.run({ ...modelContext(), ...ctx }, fn);
export const withModelPurpose = (purpose, fn) => withModelContext({ purpose }, fn);

let client = null;
let missingUntil = 0;
/** For tests, and for a caller that already holds the client. */
export function setLedgerClient(get) {
  client = get;
  missingUntil = 0;
}
async function ledger() {
  if (client) return client();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { getAdminClient } = await import('@/lib/supabase');
  return getAdminClient();
}

/* About four characters a token: an estimate, replaced by the provider's count. */
const tokens = (s) => Math.ceil(String(s || '').length / 4);
/* Dollars for a million tokens are millionths of a dollar for one. */
export const estimateMicros = (price, input, output) =>
  price ? Math.round(input * price.input + output * price.output) : 0;

/** The same request from the same person, so a double click is one call. */
export const requestKey = (args, ctx = {}) =>
  createHash('sha256')
    .update(
      [ctx.userId || '', ctx.purpose || '', args.model || '', args.system, args.user].join(
        '\u0000',
      ),
    )
    .digest('hex');

const within = (p, ms) => {
  let t;
  return Promise.race([
    Promise.resolve(p),
    new Promise((r) => {
      t = setTimeout(() => r({ error: { code: 'timeout', message: 'no answer in time' } }), ms);
    }),
  ]).finally(() => clearTimeout(t));
};

/**
 * @returns {Promise<{ ok: boolean, id: string|null, reason: string|null, counted: boolean }>}
 */
export async function reserveModelCall(args, { price = null, env = process.env } = {}) {
  const ctx = modelContext();
  const purpose = PURPOSES.includes(ctx.purpose) ? ctx.purpose : 'other';
  const no = (reason) => ({ ok: false, id: null, reason, counted: false });
  if (env.SONAR_MODEL_CALLS === 'off') return no('disabled');
  const uncounted = () =>
    purpose === 'intent' ? no('not_counted') : { ok: true, id: null, reason: null, counted: false };
  if (Date.now() < missingUntil) return uncounted();
  let db;
  try {
    db = await ledger();
  } catch {
    return no('unavailable');
  }
  if (!db) return uncounted();
  const { data, error } = await within(
    Promise.resolve(
      db.rpc('reserve_sonar_model_call', {
        p_purpose: purpose,
        p_user: ctx.userId || null,
        p_org: ctx.orgId || null,
        p_run: ctx.runId || null,
        p_key: purpose === 'intent' ? requestKey(args, ctx) : null,
        p_model: args.model || null,
        p_estimate_micros: estimateMicros(
          price,
          tokens(args.system) + tokens(args.user),
          args.maxTokens || 0,
        ),
        p_exempt: Boolean(ctx.exempt),
      }),
    ).catch((e) => ({ error: { message: e?.message } })),
    2_000,
  );
  if (error) {
    if (MISSING.has(error.code)) {
      missingUntil = Date.now() + RECHECK_MS;
      return uncounted();
    }
    console.error('[sonar-model] refused: the count did not answer', error.code || '');
    return no('unavailable');
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id) {
    console.warn('[sonar-model] refused', { purpose, reason: row?.reason || 'unknown' });
    return no(row?.reason || 'unavailable');
  }
  return { ok: true, id: row.id, reason: null, counted: true };
}

/** What the call used, from the provider's own counts. A failure to record is logged only: the
    reserved row already counts. */
export async function finishModelCall(slot, rows, { ok, costOf = () => null }) {
  if (!slot?.id) return;
  const sum = (k) => {
    const v = rows.map((r) => r[k]).filter(Number.isFinite);
    return v.length ? v.reduce((a, b) => a + b, 0) : null;
  };
  const costs = rows
    .filter((r) => Number.isFinite(r.outputTokens))
    .map((r) => costOf({ ...r, model: r.served || r.requested }));
  const last = rows.at(-1);
  try {
    const db = await ledger();
    const { error } = await within(
      Promise.resolve(
        db.rpc('finish_sonar_model_call', {
          p_id: slot.id,
          p_ok: Boolean(ok),
          /* A quiet retry on another model is a second request to the provider. */
          p_attempts: rows.length ? rows.reduce((n, r) => n + (r.fellBackFrom ? 2 : 1), 0) : 1,
          p_provider: last?.provider || null,
          p_served: last?.served || null,
          p_input: sum('inputTokens'),
          p_output: sum('outputTokens'),
          p_cache_read: sum('cacheReadTokens'),
          p_cache_write: sum('cacheWriteTokens'),
          p_cost_micros:
            costs.length && costs.every((c) => c != null)
              ? Math.round(costs.reduce((a, b) => a + b, 0) * 1e6)
              : null,
        }),
      ),
      2_000,
    );
    if (error) console.error('[sonar-model] record failed', error.code || '');
  } catch (e) {
    console.error('[sonar-model] record failed', e?.name || 'error');
  }
}
export const resetLedger = () => setLedgerClient(null);
