/**
 * One count of requests to model providers, for every copy of the app (Dec 28 2026). SERVER ONLY.
 *
 * Vercel runs many copies, so a limit in memory limits one of them. Each request a provider may bill
 * for is one attempt: reserved in the database at its highest expected cost, marked as sent, sent, and
 * settled with what the provider reports (docs/security/sql/9_SONAR_MODEL_USAGE.md). A retry, a second
 * model and a second provider are attempts of their own, so none of them passes a limit.
 *
 *   withModelContext({ userId, orgId, runId, purpose, exempt }, fn)   who a request belongs to
 *   withModelPurpose(purpose, fn)                                     what it is for
 *   withModelOperation(args, fn)                                      one answer; its retries share it
 *   sendModelRequest(url, init, { provider, stream })                 the only way to a provider
 *
 * When the count cannot be made:
 *   the database refuses or does not answer      no request. The answer is built from the evidence
 *   it was installed and cannot count any more   no request
 *   it was never installed                       intent: no request. Everything else: as before, under
 *                                                the limits on questions (quota.js), unless
 *                                                SONAR_MODEL_LEDGER=required
 *   SONAR_MODEL_CALLS=off                        no request, whatever the database says
 *
 * No question, prompt or answer is stored: ids, counts, tokens and cost only.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { WEB_SEARCH_USD, callCostUsd, priceOf } from './model-routing.js';

export const LEDGER_VERSION = 'model-ledger-v2';
export const PURPOSES = ['intent', 'research', 'review', 'other'];
const NO_FUNCTION = new Set(['PGRST202', '42883']);
const NO_TABLE = new Set(['PGRST205', '42P01']);
const RECHECK_MS = 5 * 60_000;
const SETUP_MS = 2_000;

/** Thrown in place of a request that may not be sent. Never answered by trying another provider. */
export class ModelLimitError extends Error {
  constructor(reason) {
    super(`model requests: ${reason}`);
    this.name = 'ModelLimitError';
    this.reason = reason;
  }
}

const context = new AsyncLocalStorage();
export const modelContext = () => context.getStore() || {};
export const withModelContext = (ctx, fn) => context.run({ ...modelContext(), ...ctx }, fn);
export const withModelPurpose = (purpose, fn) => withModelContext({ purpose }, fn);

let client = null;
let state = { never: 0, counted: false };
/** For tests, and for a caller that already holds the client. */
export function setLedgerClient(get) {
  client = get;
  state = { never: 0, counted: false };
}
export const resetLedger = () => setLedgerClient(null);
async function ledger() {
  if (client) return client();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { getAdminClient } = await import('@/lib/supabase');
  return getAdminClient();
}
const within = (p, ms) => {
  let t;
  return Promise.race([
    Promise.resolve(p).catch((e) => ({ error: { message: e?.message } })),
    new Promise((r) => {
      t = setTimeout(() => r({ error: { code: 'timeout', message: 'no answer in time' } }), ms);
    }),
  ]).finally(() => clearTimeout(t));
};
const rpc = (db, name, args) => within(db.rpc(name, args), SETUP_MS);

/* ── what one answer is ────────────────────────────────────────────────── */

const sha = (...parts) =>
  createHash('sha256')
    .update(parts.map((p) => String(p ?? '')).join('\u0000'))
    .digest('hex');

/**
 * The same request, from the same person, in the same run, for the same purpose. The person is
 * inside the hash, so two people can never meet on one key. A request outside any run has no
 * submission to repeat, so it is its own; reading a question is keyed by the question.
 */
export function operationKey(args, ctx = modelContext()) {
  const scope = ctx.runId || (ctx.purpose === 'intent' && ctx.userId ? 'intent' : randomUUID());
  return sha(ctx.userId || 'none', scope, ctx.purpose, args?.model, args?.system, args?.user);
}
const operation = new AsyncLocalStorage();
export const withModelOperation = (args, fn) =>
  operation.getStore() ? fn() : operation.run({ key: operationKey(args), attempt: 0 }, fn);

/** One submission of the research form, whoever resends it. */
export const submissionKey = (principal, requestId) => sha('submission', principal, requestId);
/** The run a submission becomes: the same for the same person and submission, and no one else's. */
export function submissionRunId(principal, requestId) {
  const h = sha('run', principal, requestId);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
/**
 * Take a submission once.
 * @returns {Promise<{ claimed: boolean, runId: string|null, counted: boolean }>}
 */
export async function claimSubmission({ key, runId, userId = null }) {
  let db = null;
  try {
    db = await ledger();
  } catch {
    /* Without the count, model requests are refused later. The run itself may start. */
  }
  if (!db) return { claimed: true, runId, counted: false };
  const { data, error } = await rpc(db, 'claim_sonar_run', {
    p_key: key,
    p_run: runId,
    p_user: userId,
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || (!row && !Array.isArray(data))) return { claimed: true, runId, counted: false };
  return { claimed: row?.claimed === true, runId: row?.run_id || null, counted: true };
}

/* ── what one request can cost ─────────────────────────────────────────── */

/* A token is rarely under three bytes of prose, figures or JSON. The result is a high estimate and
   not a promise: only the provider knows its own tokens. */
const BYTES_A_TOKEN = 3;
/* Pages one web search can put into the prompt, which are billed as input. */
const TOKENS_A_SEARCH = 25_000;
const IMAGE_TOKENS = 8_000;

function inputTokens(body) {
  let images = 0;
  const text = JSON.stringify(
    { system: body?.system, messages: body?.messages, tools: body?.tools },
    (k, v) => {
      if (k === 'data' && typeof v === 'string' && v.length > 2_000) {
        images += 1;
        return '';
      }
      return v;
    },
  );
  return Math.ceil(Buffer.byteLength(text || '') / BYTES_A_TOKEN) + images * IMAGE_TOKENS;
}
/** The highest expected cost of one request, in millionths of a dollar. Null: the price is not known. */
export function reserveMicros(body) {
  const p = priceOf(body?.model);
  const out = Number(body?.max_tokens);
  if (!p || !(out > 0)) return null;
  const searches = (body.tools || []).reduce((n, t) => n + (Number(t?.max_uses) || 0), 0);
  const input = inputTokens(body) + searches * TOKENS_A_SEARCH;
  /* Written to the cache costs more than plain input; the long-prompt price where it applies. */
  const pin = (p.longInput != null && input > p.longFrom ? p.longInput : p.input) * 1.25;
  const pout = p.longOutput != null && input > p.longFrom ? p.longOutput : p.output;
  return Math.ceil(input * pin + out * pout + searches * WEB_SEARCH_USD * 1e6);
}

/* ── one request ───────────────────────────────────────────────────────── */

async function neverInstalled(db) {
  if (state.counted) return false;
  if (Date.now() < state.never) return true;
  /* The function is gone. If its tables are still there, it was removed: that must not bring back
     requests nobody counts. */
  const probe = await within(db.from('sonar_model_controls').select('purpose').limit(1), SETUP_MS);
  if (!NO_TABLE.has(probe?.error?.code)) return false;
  state.never = Date.now() + RECHECK_MS;
  return true;
}

/** Reserve and mark as sent. Throws ModelLimitError when the request may not go out. */
async function openAttempt(body, { provider, leaseMs, env = process.env }) {
  const ctx = modelContext();
  const purpose = PURPOSES.includes(ctx.purpose) ? ctx.purpose : 'other';
  const no = (reason) => {
    console.warn('[sonar-model] refused', { purpose, reason });
    throw new ModelLimitError(reason);
  };
  if (env.SONAR_MODEL_CALLS === 'off') no('disabled');
  const uncounted = () => {
    if (purpose === 'intent') no('not_counted');
    if (env.SONAR_MODEL_LEDGER === 'required') no('unavailable');
    return null;
  };
  let db;
  try {
    db = await ledger();
  } catch {
    no('unavailable');
  }
  if (!db) return uncounted();
  if (Date.now() < state.never) return uncounted();
  const op = operation.getStore() || { key: operationKey(body), attempt: 0 };
  const { data, error } = await rpc(db, 'reserve_sonar_model_attempt', {
    p_operation: op.key,
    p_attempt: op.attempt + 1,
    p_purpose: purpose,
    p_user: ctx.userId || null,
    p_org: ctx.orgId || null,
    p_run: ctx.runId || null,
    p_provider: provider,
    p_model: body?.model || null,
    p_cost_micros: reserveMicros(body),
    p_lease_seconds: Math.ceil(leaseMs / 1000),
    p_exempt: Boolean(ctx.exempt),
  });
  if (error) {
    if (NO_FUNCTION.has(error.code) && (await neverInstalled(db))) return uncounted();
    console.error('[sonar-model] the count did not answer', error.code || '');
    no('unavailable');
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id) no(row?.reason || 'unavailable');
  state.counted = true;
  op.attempt += 1;
  const sent = await rpc(db, 'dispatch_sonar_model_attempt', { p_id: row.id });
  if (sent.error || sent.data !== true) {
    /* Not marked, so not sent. If this does not arrive either, the lease runs out at no cost. */
    await rpc(db, 'cancel_sonar_model_attempt', { p_id: row.id });
    no(sent.error ? 'unavailable' : 'disabled');
  }
  return { id: row.id, db };
}

/** The provider's own counts, in one shape. */
export function usageOf(data) {
  const u = data?.usage;
  if (!u) return null;
  const n = (v) => (Number.isFinite(v) ? v : null);
  return {
    model: data.model || null,
    inputTokens: n(u.input_tokens ?? u.prompt_tokens),
    outputTokens: n(u.output_tokens ?? u.completion_tokens),
    cacheReadTokens: n(u.cache_read_input_tokens) ?? 0,
    cacheWriteTokens: n(u.cache_creation_input_tokens) ?? 0,
    webSearches: n(u.server_tool_use?.web_search_requests) ?? 0,
  };
}

/** Record the outcome. A failure to record is logged: the reserved cost already counts. */
async function settle(slot, status, usage = null, model = null) {
  if (!slot || slot.done) return;
  slot.done = true;
  /* An answer whose usage was not reported cannot be priced: it keeps what was reserved. */
  const whole = usage && usage.inputTokens != null && usage.outputTokens != null;
  const usd = whole ? callCostUsd({ ...usage, model: usage.model || model }) : null;
  const { data, error } = await rpc(slot.db, 'finish_sonar_model_attempt', {
    p_id: slot.id,
    p_status: status,
    p_served: usage?.model || null,
    p_input: usage?.inputTokens ?? null,
    p_output: usage?.outputTokens ?? null,
    p_cache_read: usage?.cacheReadTokens ?? null,
    p_cache_write: usage?.cacheWriteTokens ?? null,
    p_searches: usage?.webSearches ?? null,
    p_cost_micros: usd == null ? null : Math.ceil(usd * 1e6),
  });
  if (error || data !== true) console.error('[sonar-model] record failed', error?.code || '');
}

/**
 * fetch() to a provider, counted. The body is read once more here for the usage, so the caller uses
 * the response as before.
 * @param {{ provider?: string, stream?: boolean, leaseMs?: number }} opts
 *   leaseMs  the longest this request can take
 * @returns {Promise<Response>}  a streamed one carries `settleUsage(usage|null)`, which its reader calls
 *   when the stream ends, whole or cut
 */
export async function sendModelRequest(
  url,
  init,
  { provider = 'anthropic', stream = false, leaseMs = 60_000 } = {},
) {
  const body = JSON.parse(init.body);
  const slot = await openAttempt(body, { provider, leaseMs: leaseMs + 30_000 });
  let res;
  try {
    res = await fetch(url, init);
  } catch (e) {
    /* Sent, and no answer: the provider may have done the work. */
    await settle(slot, 'unknown');
    throw e;
  }
  if (!res.ok) {
    /* A refused request (4xx) is not billed. An error on their side might be. */
    await settle(slot, res.status < 500 ? 'failed' : 'unknown');
    return res;
  }
  if (stream) {
    res.settleUsage = (usage) => settle(slot, usage ? 'completed' : 'unknown', usage, body.model);
    return res;
  }
  if (slot) {
    const data = await res
      .clone()
      .json()
      .catch(() => null);
    await settle(slot, data ? 'completed' : 'unknown', usageOf(data), body.model);
  }
  return res;
}
