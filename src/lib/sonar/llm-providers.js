/**
 * Sonar synthesis — multi-provider LLM fallback chain (Anthropic → Kimi → DeepSeek).
 *
 * If the primary LLM (Anthropic) is unavailable — out of credits (400 "credit balance
 * too low"), rate-limited (429), or having an outage (5xx) — synthesis automatically
 * falls back to the next enabled provider so the Sonar Live Briefing keeps working.
 * Only when EVERY provider fails does the route fall back to the "sourced matches"
 * degraded state. Providers try in array order: Anthropic first (native web search +
 * [S#] dataset citations), then Kimi (Moonshot), then DeepSeek.
 *
 * ── COMPLIANCE (SOC 2 / Law 25 / PIPEDA) ─────────────────────────────────────────
 * The fallback providers (Kimi/Moonshot and DeepSeek) are CHINESE-HOSTED inference.
 * When Anthropic is unavailable and a fallback fires, Sonar sends the ping text plus
 * the retrieved public dataset context (Echo editorial, congressional trades, gov
 * contracts, prediction markets — the same [S#] source snippets) to that provider.
 * This is a known, accepted data-governance tradeoff. It is gated behind the
 * SONAR_FALLBACK_KIMI / SONAR_FALLBACK_DEEPSEEK env toggles so offshore routing can
 * be disabled INSTANTLY (no deploy) if a compliance review or a data-residency
 * customer requires it. Never send user PII beyond the ping + public dataset snippets,
 * and never log API keys or raw query/dataset content.
 * ─────────────────────────────────────────────────────────────────────────────────
 */

import { requestShape } from './model-routing.js';
import { ModelLimitError, sendModelRequest, usageOf, withModelOperation } from './model-ledger.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { removeEmDashes } from '@/lib/text/em-dash';

/* ── Usage collection (Nov 28 2026) ────────────────────────────────────────────────
   Benchmarks and telemetry need every model call a run made: the model asked for, the
   model that answered (a 400 retries quietly on Haiku, which must not pass as the
   requested model), tokens and time. collectUsage(fn) gathers the calls made inside fn;
   withUsageLabel(label, fn) tags them (the engine labels each leg). Outside a collector
   nothing is recorded. */
const usageStore = new AsyncLocalStorage();
const labelStore = new AsyncLocalStorage();

export async function collectUsage(fn) {
  const calls = [];
  /* Collectors nest: a production run's telemetry collector inside a benchmark's both see
     every call. */
  const result = await usageStore.run({ calls, parent: usageStore.getStore() || null }, fn);
  return { result, calls };
}

export function withUsageLabel(label, fn) {
  return labelStore.run(label, fn);
}

function recordUsage(entry) {
  const row = { label: labelStore.getStore() || null, ...entry };
  for (let store = usageStore.getStore(); store; store = store.parent) store.calls.push(row);
}

/* Explicit fallback state (Nov 28 2026). By default a model the account cannot use (a 400)
   is retried once on Haiku, and the substitution is recorded: the usage row and the reply
   carry fellBackFrom, and the engine lists it in researchMetadata.roleOutcomes. With
   SONAR_MODEL_STRICT=1 nothing is substituted: the call fails and is reported as a provider
   error, and the provider chain does not move on to another vendor. */
export function modelStrict(env = process.env) {
  return env.SONAR_MODEL_STRICT === '1' || env.SONAR_MODEL_STRICT === 'true';
}
// ── Typed errors so the chain can distinguish "provider unavailable" (fall through
//    quietly) from "we sent a bad request" (fall through, but log loudly so a code
//    bug isn't masked by failover) from a rate limit.
/**
 * Whether a call may use web search. The deployment switch SONAR_WEB_SEARCH=true allows it
 * for every caller that asks. Adaptive research steps (webSearch.scope 'adaptive') can be
 * allowed on their own with SONAR_ADAPTIVE_WEB_SEARCH=on, leaving the rest of Sonar as it is
 * (Nov 17, 2026). Off unless one of the two is set. Only the question and the companies it
 * names are sent; never user data.
 */
export function webSearchAllowed(webSearch, env = process.env) {
  if (env.SONAR_WEB_SEARCH === 'true') return true;
  return webSearch?.scope === 'adaptive' && env.SONAR_ADAPTIVE_WEB_SEARCH === 'on';
}

export class ProviderUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProviderUnavailableError';
  }
}
export class ProviderRateLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProviderRateLimitError';
  }
}
export class ProviderBadRequestError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProviderBadRequestError';
  }
}

/* Exported so other routes that want "the model the Sonar pipeline uses" can
   import it rather than retyping the string and drifting from it. */
export const HAIKU_MODEL = 'claude-haiku-4-5-20251001';

function trimDetail(detail) {
  return String(detail || '').slice(0, 200);
}

async function readBody(res) {
  try {
    return await res.text();
  } catch {
    return '';
  }
}

/**
 * Classify a non-2xx response into a typed error. A 429 is a rate limit; 5xx / 401 /
 * 403 and a 400 whose body signals a credit/quota/billing problem are "unavailable"
 * (fall through to the next provider). A plain 400 is a bad request — still falls
 * through, but the chain logs it loudly because it may be our own malformed request.
 */
/** Best-effort parse of a provider error body ({"error":{"type","message"}}). */
function parseErrorBody(detail) {
  try {
    const j = JSON.parse(detail);
    return {
      type: j?.error?.type || j?.type || null,
      message: j?.error?.message || j?.message || null,
    };
  } catch {
    return { type: null, message: null };
  }
}

function classifyProviderError(id, status, detail) {
  const d = String(detail || '').toLowerCase();
  const parsed = parseErrorBody(detail);
  const label = parsed.type ? ` ${parsed.type}` : '';
  const unavailable =
    /credit balance|balance is too low|insufficient|out of quota|quota|billing|payment|expired|not enabled|suspend|deactiv/.test(
      d,
    );
  const attach = (err) => {
    err.provider = id;
    err.status = status;
    err.errorType = parsed.type;
    err.errorMessage = parsed.message ? String(parsed.message).slice(0, 200) : trimDetail(detail);
    return err;
  };
  if (status === 429)
    return attach(new ProviderRateLimitError(`${id} 429${label}: ${trimDetail(detail)}`));
  if (status >= 500)
    return attach(new ProviderUnavailableError(`${id} ${status}${label}: ${trimDetail(detail)}`));
  // Billing/credit exhaustion is a GENUINE availability failure even though the
  // API reports it as a 400: the fallback chain exists precisely for it.
  if (status === 400 && unavailable)
    return attach(
      new ProviderUnavailableError(`${id} 400 (credit/quota)${label}: ${trimDetail(detail)}`),
    );
  // Everything else in the 4xx range is a CONFIG error on our side (malformed
  // request, bad/revoked key, unknown model). These must halt the chain and
  // surface as fix-me items, not be masked by failover.
  if (status >= 400 && status < 500)
    return attach(new ProviderBadRequestError(`${id} ${status}${label}: ${trimDetail(detail)}`));
  return attach(new ProviderUnavailableError(`${id} ${status}${label}: ${trimDetail(detail)}`));
}

/**
 * Every hop is bounded. Without a signal a hung provider holds the whole
 * request until the platform kills the function, which is what let a single
 * slow call consume the route's entire 60s budget.
 */
function callAnthropic(body, apiKey, timeoutMs) {
  const init = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      /* An org-level key that is not scoped to a single workspace is rejected
         with a 400 unless the request names the workspace. Production ran into
         exactly that: every synthesis on /api/sonar/query,
         /api/sonar/landing-query and /api/landing/demo-ping came back
         "This API key is not scoped to a workspace, so this request must
         include the anthropic-workspace-id header". Setting
         ANTHROPIC_WORKSPACE_ID is the header-side fix; scoping the key to a
         workspace instead makes this a no-op. */
      ...(process.env.ANTHROPIC_WORKSPACE_ID
        ? { 'anthropic-workspace-id': process.env.ANTHROPIC_WORKSPACE_ID }
        : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  };
  return sendModelRequest('https://api.anthropic.com/v1/messages', init, { leaseMs: timeoutMs });
}

/* AbortSignal.timeout rejects with TimeoutError; an explicit abort gives
   AbortError. Both mean "this hop is done", so both become the typed
   availability failure the fallback chain already understands. */
const isAbort = (e) => e?.name === 'TimeoutError' || e?.name === 'AbortError';

/* A hop's timeout, clipped to the caller's request deadline when one is
   given. Without the clip a 38s web-search hop that STARTS 30s into a ping
   runs past the route's 60s cap and the platform kills the function (a 504
   the client can only read as "That ping did not land"). 1.5s is kept back
   for the response itself. */
/* Oct 30: the 6-second landing ping passes its own floor and reserve
   (minHopMs, reserveMs). It already subtracts its tail from deadlineAt, and
   a 4s floor would refuse every hop it can afford. Every other caller keeps
   the defaults. */
const HOP_RESERVE_MS = 1_500;
function hopMs(ms, deadlineAt, reserveMs = HOP_RESERVE_MS) {
  if (!deadlineAt) return ms;
  return Math.min(ms, deadlineAt - Date.now() - reserveMs);
}
const MIN_HOP_MS = 4_000;
/* Same clip, but a hop with under MIN_HOP_MS left is not started: it throws
   the typed timeout the chain already handles, so the route can still answer
   (or fail fast with a real status) inside its budget. */
function guardHop(ms, deadlineAt, { minHopMs = MIN_HOP_MS, reserveMs = HOP_RESERVE_MS } = {}) {
  const t = hopMs(ms, deadlineAt, reserveMs);
  if (t < minHopMs) throw Object.assign(new Error('deadline'), { name: 'TimeoutError' });
  return t;
}

/**
 * Parse Anthropic Messages content blocks. With web search the response interleaves
 * `text` (may carry web citations), `server_tool_use`, and `web_search_tool_result`.
 * Concatenate all text, detect whether web ran, and collect distinct web sources.
 */
export function parseAnthropicContent(content) {
  const blocks = Array.isArray(content) ? content : [];
  let text = '';
  let webUsed = false;
  const webSources = [];
  /* Every result the search tool returned, uncapped up to 40: callers that
     ask the model for links (Sonar's news columns) keep only links found
     here, so a URL the model made up can never reach the page. */
  const webResults = [];
  /* The passages the model's web citations quote. The grounding guard
     (groundingGuard.js) reads them, so a claim a web page supports counts as
     supported even though the page itself never reaches us. */
  const webCitedText = [];
  const seenResult = new Set();
  const seen = new Set();
  const addSource = (url, title) => {
    if (!url || seen.has(url) || webSources.length >= 8) return;
    seen.add(url);
    webSources.push({ url, title: title || url });
  };
  for (const b of blocks) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'text') {
      text += b.text || '';
      for (const c of b.citations || []) {
        addSource(c.url, c.title);
        if (typeof c.cited_text === 'string' && c.cited_text && webCitedText.length < 40) {
          webCitedText.push(c.cited_text.slice(0, 600));
        }
      }
    } else if (b.type === 'server_tool_use' && b.name === 'web_search') {
      webUsed = true;
    } else if (b.type === 'web_search_tool_result') {
      webUsed = true;
      const results = Array.isArray(b.content) ? b.content : [];
      for (const r of results) {
        addSource(r?.url, r?.title);
        if (r?.url && !seenResult.has(r.url) && webResults.length < 40) {
          seenResult.add(r.url);
          webResults.push({ url: r.url, title: r.title || '', pageAge: r.page_age || null });
        }
      }
    }
  }
  return { answer: text.trim(), webUsed, webSources, webResults, webCitedText };
}

/**
 * Anthropic provider — the primary. Keeps the existing fail-safe behavior: web search
 * is additive (env-gated) and retries WITHOUT the tool on a tool-related 400; a
 * deep-tier model that 400s retries once on Haiku. Only a genuinely non-recoverable
 * response (credit/rate/outage/bad-request) throws a typed error for the chain.
 */
async function anthropicSynthesize({
  system,
  user,
  maxTokens,
  /* Callers that name no model (the adaptive executors) used to send none, take a 400
     and land on Haiku through the retry below: same model, one wasted round trip. The
     default sends Haiku directly. */
  model = HAIKU_MODEL,
  fallbackModel,
  webSearch,
  deadlineAt = null,
  minHopMs,
  reserveMs,
  maxHopMs = null,
  /* Nov 28 2026: thinking and effort per role (see requestShape in model-routing.js). A
     caller that passes neither keeps the model's default. */
  think = null,
  effort = null,
  reserveTokens = 0,
}) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  /* A long written report (deep research, Nov 2026) needs one call of a
     minute or more; everything else keeps the 25 second hop. */
  const longHop = Number(maxHopMs) > 25_000 ? Number(maxHopMs) : null;
  const hop = { minHopMs, reserveMs };
  if (!apiKey) throw new ProviderUnavailableError('anthropic: no ANTHROPIC_API_KEY');
  const safeFallback = fallbackModel || HAIKU_MODEL;
  const startedAt = Date.now();
  let fellBackFrom = null;
  const timedOut = () => {
    recordUsage({
      provider: 'anthropic',
      requested: model,
      served: null,
      ok: false,
      status: 'timeout',
      ms: Date.now() - startedAt,
      fellBackFrom,
    });
    return new ProviderUnavailableError('anthropic: timed out');
  };

  /* The request for a model: its thinking and effort fields, and max_tokens scaled for its
     tokenizer plus room for thinking where thinking runs. A fallback model gets its own. */
  const bodyFor = (m) => {
    const shape = requestShape(m, { maxTokens, think, effort, reserveTokens });
    return {
      model: m,
      max_tokens: think || effort ? shape.maxTokens : maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
      ...shape.fields,
    };
  };
  const baseBody = bodyFor(model);

  // Web search is ADDITIVE, never a hard dependency: only when the plan entitles it
  // AND SONAR_WEB_SEARCH=true for this deployment. NOTE (SOC 2 / Law 25): the ping
  // text is sent to Anthropic's web search — do not pass user PII beyond it.
  /* Web search is the slow hop (up to 38s). With less than 20s left on the
     request, answer from the datasets alone rather than not at all. */
  const webOn =
    Boolean(webSearch?.enabled) &&
    webSearchAllowed(webSearch) &&
    hopMs(38_000, deadlineAt, reserveMs) >= 20_000;
  const maxUses = Math.max(1, Number(webSearch?.maxUses) || 3);

  let res;
  if (webOn) {
    const withTool = {
      ...baseBody,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses }],
    };
    try {
      res = await callAnthropic(withTool, apiKey, hopMs(38_000, deadlineAt, reserveMs));
    } catch (e) {
      if (isAbort(e)) throw timedOut();
      throw e;
    }
    if (res.status === 400) {
      const detail = await readBody(res);
      console.warn('[sonar] web_search 400, retrying without tool', { model, detail });
      try {
        res = await callAnthropic(baseBody, apiKey, guardHop(20_000, deadlineAt, hop));
      } catch (e) {
        if (isAbort(e)) throw timedOut();
        throw e;
      }
    }
  } else {
    try {
      res = await callAnthropic(baseBody, apiKey, guardHop(longHop || 25_000, deadlineAt, hop));
    } catch (e) {
      if (isAbort(e)) throw timedOut();
      throw e;
    }
  }

  // A deep-tier model the account can't access 400s — retry once on the safe Haiku,
  // unless strict mode forbids substitution.
  if (res.status === 400 && model !== safeFallback && !modelStrict()) {
    const detail = await readBody(res);
    console.warn('[sonar] model 400, retrying on Haiku', { model, detail });
    fellBackFrom = { model, status: 400, detail: String(detail || '').slice(0, 300) };
    try {
      res = await callAnthropic(
        bodyFor(safeFallback),
        apiKey,
        guardHop(longHop || 20_000, deadlineAt, hop),
      );
    } catch (e) {
      if (isAbort(e)) throw timedOut();
      throw e;
    }
  }

  if (!res.ok) {
    const detail = await readBody(res);
    console.error('[sonar] anthropic synthesis error', { model, status: res.status, detail });
    recordUsage({
      provider: 'anthropic',
      requested: model,
      served: null,
      ok: false,
      status: res.status,
      ms: Date.now() - startedAt,
      fellBackFrom,
    });
    throw classifyProviderError('anthropic', res.status, detail);
  }

  const data = await res.json();
  recordUsage({
    provider: 'anthropic',
    requested: model,
    served: data?.model || (fellBackFrom ? safeFallback : model),
    ok: true,
    status: 200,
    ms: Date.now() - startedAt,
    inputTokens: data?.usage?.input_tokens ?? null,
    outputTokens: data?.usage?.output_tokens ?? null,
    cacheReadTokens: data?.usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: data?.usage?.cache_creation_input_tokens ?? 0,
    webSearches: data?.usage?.server_tool_use?.web_search_requests ?? 0,
    stopReason: data?.stop_reason || null,
    fellBackFrom,
  });
  // Spend visibility: token usage per ping to the server console, so the
  // credit burn is auditable from the deployment logs.
  if (data?.usage) {
    console.log('[sonar] anthropic usage', {
      model: data?.model,
      input_tokens: data.usage.input_tokens,
      output_tokens: data.usage.output_tokens,
      web_search_requests: data.usage.server_tool_use?.web_search_requests,
    });
  }
  const parsed = parseAnthropicContent(data?.content);
  /* A 5.x model can reach max_tokens while still thinking: no text at all. That is a cut
     reply (reported as truncated), not an empty one. */
  if (!parsed.answer)
    throw new ProviderUnavailableError(
      data?.stop_reason === 'max_tokens'
        ? 'anthropic: cut at max_tokens before any text'
        : 'anthropic: empty reply',
    );
  /* Token counts ride along for callers that total a run's usage (adaptive telemetry). */
  /* Nov 28 2026: stopReason rides along so a caller can tell a reply cut at max_tokens
     (stop_reason "max_tokens") from a complete one; a cut JSON reply was being reported to
     the reader as "did not complete in time". */
  if (data?.stop_reason === 'max_tokens')
    console.warn('[sonar] synthesis hit max_tokens', {
      model: data?.model,
      max_tokens: maxTokens,
      output_tokens: data?.usage?.output_tokens,
    });
  return data?.usage
    ? {
        ...parsed,
        stopReason: data?.stop_reason || null,
        requestedModel: model,
        fellBackFrom,
        usage: {
          model: data.model || model,
          inputTokens: data.usage.input_tokens ?? null,
          outputTokens: data.usage.output_tokens ?? null,
          webSearches: data.usage.server_tool_use?.web_search_requests ?? 0,
        },
      }
    : { ...parsed, stopReason: data?.stop_reason || null, requestedModel: model, fellBackFrom };
}

/**
 * OpenAI-compatible provider factory (Kimi/Moonshot, DeepSeek). These are chat/
 * completions endpoints with NO web search tool — they synthesize over the provided
 * dataset context only, using the SAME grounded/cited system prompt. Datasets are the
 * moat; web is an Anthropic-only bonus.
 */
function openaiCompatSynthesize({ id, baseURL, apiKey, model }) {
  return async ({ system, user, maxTokens, deadlineAt = null, minHopMs, reserveMs }) => {
    const key = apiKey();
    if (!key) throw new ProviderUnavailableError(`${id}: no API key`);
    // Kimi and DeepSeek are tried SEQUENTIALLY, so an unbounded wait on one
    // stacks onto the next. 12s each keeps the pair inside the chain deadline.
    let res;
    try {
      const hop = guardHop(12_000, deadlineAt, { minHopMs, reserveMs });
      const init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: model(),
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
        signal: AbortSignal.timeout(hop),
      };
      res = await sendModelRequest(`${baseURL}/chat/completions`, init, {
        provider: id,
        leaseMs: hop,
      });
    } catch (e) {
      if (isAbort(e)) throw new ProviderUnavailableError(`${id}: timed out`);
      throw e;
    }
    if (!res.ok) {
      const detail = await readBody(res);
      throw classifyProviderError(id, res.status, detail);
    }
    const data = await res.json();
    const answer = (data?.choices?.[0]?.message?.content || '').trim();
    if (!answer) throw new ProviderUnavailableError(`${id}: empty reply`);
    recordUsage({
      provider: id,
      requested: model(),
      served: data?.model || model(),
      ok: true,
      status: 200,
      ms: null,
      inputTokens: data?.usage?.prompt_tokens ?? null,
      outputTokens: data?.usage?.completion_tokens ?? null,
      fellBackFrom: null,
    });
    // No web search on these providers — dataset-grounded synthesis only.
    return { answer, webUsed: false, webSources: [] };
  };
}

// The chain, in priority order. `enabled()` reads env lazily so toggles take effect
// without a rebuild. Verify Kimi/DeepSeek model ids against each provider's docs —
// they change; override via MOONSHOT_MODEL / DEEPSEEK_MODEL without a code change.
const PROVIDERS = [
  {
    id: 'anthropic',
    enabled: () => !!process.env.ANTHROPIC_API_KEY,
    call: anthropicSynthesize,
    supportsWebSearch: true,
  },
  {
    id: 'kimi',
    enabled: () => process.env.SONAR_FALLBACK_KIMI === 'true' && !!process.env.MOONSHOT_API_KEY,
    call: openaiCompatSynthesize({
      id: 'kimi',
      baseURL: 'https://api.moonshot.ai/v1',
      apiKey: () => process.env.MOONSHOT_API_KEY,
      model: () => process.env.MOONSHOT_MODEL || 'kimi-k2-0711-preview',
    }),
    supportsWebSearch: false,
  },
  {
    id: 'deepseek',
    enabled: () => process.env.SONAR_FALLBACK_DEEPSEEK === 'true' && !!process.env.DEEPSEEK_API_KEY,
    call: openaiCompatSynthesize({
      id: 'deepseek',
      baseURL: 'https://api.deepseek.com/v1',
      apiKey: () => process.env.DEEPSEEK_API_KEY,
      model: () => process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    }),
    supportsWebSearch: false,
  },
];

/**
 * Try each enabled provider in order; return the first non-empty answer tagged with
 * the provider that produced it. On any provider failure, fall through to the next.
 * Returns `{ answer, webUsed, webSources, provider }` on success, or
 * `{ answer: null, degraded }` when all providers are unavailable.
 *
 * `args`: { system, user, maxTokens, model, fallbackModel, webSearch }. Anthropic uses
 * model/fallbackModel/webSearch; the OpenAI-compatible providers use their own env
 * model and ignore the web tool.
 */
async function synthesizeWithFallbackRaw(args) {
  // Diagnosis line, once per synthesis: whether the primary's key is even
  // visible at runtime (a missing Vercel env var is the classic root cause of
  // a silent slide into "all providers unavailable"). Boolean only; the key
  // value is never logged.
  console.log('[sonar] synthesis start', {
    hasAnthropicKey: Boolean(process.env.ANTHROPIC_API_KEY),
    fallbackKimi: process.env.SONAR_FALLBACK_KIMI === 'true',
    fallbackDeepseek: process.env.SONAR_FALLBACK_DEEPSEEK === 'true',
  });
  /* Strict mode: the requested vendor only, so no other model answers unannounced. */
  const active = PROVIDERS.filter((p) => p.enabled()).filter((p, i) => !modelStrict() || i === 0);
  const providerErrors = [];
  /* Whole-chain deadline. Per-call timeouts bound each hop, but a chain of
     bounded hops can still overrun: 38s Anthropic + 12s Kimi + 12s DeepSeek
     exceeds the route's 60s budget. 50s leaves headroom for retrieval and
     response serialization; 8s is the minimum worth starting a provider with. */
  /* A caller that knows its own request deadline (the landing ping, which has
     already spent time on retrieval) passes deadlineAt; the chain never runs
     past it. Callers that do not pass one keep the old 50s chain. */
  const chainMs = Number(args?.chainMs) > 50_000 ? Number(args.chainMs) : 50_000;
  const deadline = Math.min(Date.now() + chainMs, Number(args?.deadlineAt) || Infinity);
  /* The least time worth starting a provider with. A caller with its own
     floor (the 6-second landing ping) passes minHopMs. */
  const chainFloorMs = Number(args?.minHopMs) || 8_000;
  if (!active.length) {
    console.error(
      '[sonar] no LLM provider configured (ANTHROPIC_API_KEY missing and no fallback enabled)',
    );
    return { answer: null, degraded: 'no LLM provider configured', providerErrors };
  }

  let lastErr;
  for (const provider of active) {
    if (Date.now() > deadline - chainFloorMs) {
      providerErrors.push({
        provider: provider.id,
        status: null,
        type: 'deadline',
        message: 'skipped, chain deadline reached',
      });
      console.warn('[sonar] chain deadline reached, skipping provider', {
        provider: provider.id,
      });
      continue;
    }
    const startedAt = Date.now();
    try {
      const out = await provider.call(args);
      if (out?.answer) {
        // Surface which provider answered — so chronic failover to a fallback (a
        // signal Anthropic billing/limits need attention) stays visible, not masked.
        if (provider.id !== active[0].id) {
          console.warn('[sonar] answered by fallback provider', {
            provider: provider.id,
            elapsedMs: Date.now() - startedAt,
          });
        }
        return { ...out, provider: provider.id };
      }
      lastErr = new Error(`${provider.id} returned empty`);
      providerErrors.push({
        provider: provider.id,
        status: null,
        type: 'empty',
        message: 'empty reply',
      });
      console.warn('[sonar] provider returned empty, trying next', {
        provider: provider.id,
        elapsedMs: Date.now() - startedAt,
      });
    } catch (err) {
      /* A limit is an answer, not an outage: no other provider is tried. */
      if (err instanceof ModelLimitError) throw err;
      lastErr = err;
      providerErrors.push({
        provider: err?.provider || provider.id,
        status: err?.status ?? null,
        type: err?.errorType || err?.name || 'error',
        message: err?.errorMessage || err?.message || String(err),
        elapsedMs: Date.now() - startedAt,
      });
      if (err instanceof ProviderBadRequestError) {
        // A 4xx config error (malformed request, bad/revoked key, unknown model)
        // is OUR bug or OUR deployment's bug. Failover cannot fix it and would
        // only mask it, so the chain STOPS here and the log says exactly what to
        // fix: provider, HTTP status, and the API's own error type/message.
        console.error('[sonar] provider config error (FIX ME, chain halted)', {
          provider: provider.id,
          status: err?.status ?? null,
          errorType: err?.errorType || null,
          errorMessage: err?.errorMessage || err?.message,
        });
        break;
      }
      // Genuine unavailability (network error, 5xx, 429, credit exhaustion):
      // fall through to the next enabled provider.
      console.warn('[sonar] provider unavailable, trying next', {
        provider: provider.id,
        status: err?.status ?? null,
        errorType: err?.errorType || null,
        errorMessage: err?.errorMessage || err?.message,
      });
      continue;
    }
  }
  console.error('[sonar] synthesis failed', {
    providers: providerErrors.map((e) => `${e.provider}:${e.status ?? 'net'}:${e.type}`).join(' '),
    lastError: lastErr?.message,
  });
  return { answer: null, degraded: 'all providers unavailable', providerErrors };
}

/* Dec 28 2026: every request is counted before it is sent (model-ledger.js). One answer is one
   operation, and its retries, second model and second provider are attempts of it. Refused means
   nothing more is sent; the caller sees a failed synthesis and answers from the evidence. */
async function metered(args, fn) {
  try {
    return await withModelOperation(args, fn);
  } catch (e) {
    if (!(e instanceof ModelLimitError)) throw e;
    return {
      answer: null,
      degraded: 'model_limit',
      refused: e.reason,
      providerErrors: [{ provider: 'sonar', status: null, type: 'model_limit', message: e.reason }],
    };
  }
}

/**
 * Every model answer Sonar shows passes the house rule on its way out: no em
 * dashes (src/lib/text/em-dash.js), whichever provider wrote it. JSON answers
 * are safe: the rewrite never adds a quote or a backslash.
 */
export async function synthesizeWithFallback(args) {
  const out = await metered(args, () => synthesizeWithFallbackRaw(args));
  return out?.answer ? { ...out, answer: removeEmDashes(out.answer) } : out;
}

/**
 * One provider only, no fallback chain and no web search (Dec 27 2026). For prompts that hold
 * a reader's own portfolio weights: the chain's other providers are cleared for public dataset
 * snippets, not for private data (see COMPLIANCE above), so a failure here is a failure.
 */
export async function synthesizePrivate(args) {
  const out = await metered(args, () => anthropicSynthesize({ ...args, webSearch: null }));
  if (out?.refused) throw new ProviderUnavailableError(`model calls: ${out.refused}`);
  return out?.answer ? { ...out, answer: removeEmDashes(out.answer) } : out;
}

/* ── Streaming synthesis (Nov 2026) ─────────────────────────────────────────────── */

/**
 * Rebuild Anthropic Messages content blocks from stream events, so the streamed answer
 * parses exactly like a non-streamed one (parseAnthropicContent). Pure; tested with a
 * recorded event sequence.
 *
 *   const asm = createAnthropicStreamAssembler();
 *   for (const ev of events) { const t = asm.event(ev); if (t) onText(t); }
 *   parseAnthropicContent(asm.content());
 */
export function createAnthropicStreamAssembler() {
  const blocks = [];
  const partialJson = new Map();
  let usage = null;
  let model = null;
  let error = null;
  const citedText = [];
  return {
    /** Fold one event; returns the text delta it carried, or ''. */
    event(ev) {
      if (!ev || typeof ev !== 'object') return '';
      switch (ev.type) {
        case 'message_start':
          model = ev.message?.model || model;
          usage = { ...(ev.message?.usage || {}) };
          return '';
        case 'content_block_start': {
          const b = ev.content_block ? JSON.parse(JSON.stringify(ev.content_block)) : {};
          if (b.type === 'text') b.text = b.text || '';
          blocks[ev.index] = b;
          return '';
        }
        case 'content_block_delta': {
          const b = blocks[ev.index];
          const d = ev.delta || {};
          if (!b) return '';
          if (d.type === 'text_delta') {
            b.text = (b.text || '') + (d.text || '');
            return d.text || '';
          }
          if (d.type === 'citations_delta' && d.citation) {
            (b.citations ||= []).push(d.citation);
            if (typeof d.citation.cited_text === 'string' && d.citation.cited_text) {
              citedText.push(d.citation.cited_text.slice(0, 600));
            }
            return '';
          }
          if (d.type === 'input_json_delta') {
            partialJson.set(ev.index, (partialJson.get(ev.index) || '') + (d.partial_json || ''));
          }
          return '';
        }
        case 'content_block_stop': {
          const raw = partialJson.get(ev.index);
          if (raw != null && blocks[ev.index]) {
            try {
              blocks[ev.index].input = JSON.parse(raw);
            } catch {
              /* keep the block without its input */
            }
            partialJson.delete(ev.index);
          }
          return '';
        }
        case 'message_delta':
          usage = { ...(usage || {}), ...(ev.usage || {}) };
          return '';
        case 'error':
          error = ev.error || { type: 'error' };
          return '';
        default:
          return '';
      }
    },
    content: () => blocks.filter(Boolean),
    /** Web passages the model has cited so far (for the sentence gate). */
    citedText: () => citedText.slice(0, 40),
    usage: () => usage,
    model: () => model,
    error: () => error,
  };
}

/* Server-Sent Event blocks from a fetch body, as parsed JSON events. */
async function* readSseJson(body) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      const data = block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (!data) continue;
      try {
        yield JSON.parse(data);
      } catch {
        /* skip a malformed block */
      }
    }
  }
}

/**
 * Stream a Sonar synthesis from Anthropic, calling onText(delta) as the model writes.
 * Same request as anthropicSynthesize (model, web search rules, max_uses, budget) with
 * stream: true, and the same retries (tool 400 without web search, model 400 on Haiku),
 * all before any text. When the stream fails before its first text, the existing chain
 * (synthesizeWithFallback: Kimi, DeepSeek) answers and its whole answer goes through
 * onText. When it fails after text started, what arrived is returned with
 * degraded: 'stream_cut'. onCitation(text) reports each web passage the model cites.
 *
 * Returns the synthesizeWithFallback shape plus { streamed: true|false }.
 */
export async function streamSynthesis(args, opts = {}) {
  const out = await metered(args, () => streamSynthesisRaw(args, opts));
  return out?.refused ? { ...out, streamed: false } : out;
}
async function streamSynthesisRaw(
  args,
  { onText = () => {}, onCitation = () => {}, signal = null } = {},
) {
  const {
    system,
    user,
    maxTokens,
    model,
    fallbackModel,
    webSearch,
    deadlineAt = null,
    minHopMs,
    reserveMs,
  } = args || {};
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const fallback = async (why) => {
    if (why) console.warn('[sonar] stream unavailable, using the synthesis chain', { why });
    const out = await synthesizeWithFallback(args);
    if (out?.answer) onText(out.answer);
    return { ...out, streamed: false };
  };
  if (!apiKey) return fallback('no key');

  const safeFallback = fallbackModel || HAIKU_MODEL;
  const hop = { minHopMs, reserveMs };
  const baseBody = {
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: user }],
    stream: true,
  };
  const webOn =
    Boolean(webSearch?.enabled) &&
    webSearchAllowed(webSearch) &&
    hopMs(38_000, deadlineAt, reserveMs) >= 20_000;
  const maxUses = Math.max(1, Number(webSearch?.maxUses) || 3);

  /* One bounded request whose signal also follows the caller's (a client disconnect). */
  const open = (body, ms) => {
    const timeout = AbortSignal.timeout(ms);
    const sig = signal ? AbortSignal.any([timeout, signal]) : timeout;
    const init = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        ...(process.env.ANTHROPIC_WORKSPACE_ID
          ? { 'anthropic-workspace-id': process.env.ANTHROPIC_WORKSPACE_ID }
          : {}),
      },
      body: JSON.stringify(body),
      signal: sig,
    };
    return sendModelRequest('https://api.anthropic.com/v1/messages', init, {
      stream: true,
      leaseMs: ms,
    });
  };

  let res;
  let usedModel = model;
  try {
    if (webOn) {
      res = await open(
        {
          ...baseBody,
          tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: maxUses }],
        },
        hopMs(38_000, deadlineAt, reserveMs),
      );
      if (res.status === 400) {
        const detail = await readBody(res);
        console.warn('[sonar] web_search 400, retrying stream without tool', { model, detail });
        res = await open(baseBody, guardHop(20_000, deadlineAt, hop));
      }
    } else {
      res = await open(baseBody, guardHop(25_000, deadlineAt, hop));
    }
    if (res.status === 400 && model !== safeFallback) {
      const detail = await readBody(res);
      console.warn('[sonar] model 400, retrying stream on Haiku', { model, detail });
      usedModel = safeFallback;
      res = await open({ ...baseBody, model: safeFallback }, guardHop(20_000, deadlineAt, hop));
    }
  } catch (e) {
    if (e instanceof ModelLimitError) throw e;
    if (signal?.aborted) return { answer: null, degraded: 'client_abort', streamed: true };
    return fallback(isAbort(e) ? 'timed out' : e?.message || 'network');
  }
  if (!res.ok || !res.body) {
    const detail = await readBody(res);
    console.error('[sonar] anthropic stream error', {
      model: usedModel,
      status: res.status,
      detail,
    });
    return fallback(`status ${res.status}`);
  }

  const asm = createAnthropicStreamAssembler();
  let sentText = false;
  let seenCites = 0;
  try {
    for await (const ev of readSseJson(res.body)) {
      const delta = asm.event(ev);
      const cites = asm.citedText();
      while (seenCites < cites.length) onCitation(cites[seenCites++]);
      if (delta) {
        sentText = true;
        onText(delta);
      }
      if (ev?.type === 'error') break;
    }
  } catch (e) {
    await res.settleUsage?.(null);
    if (signal?.aborted) {
      const parsed = parseAnthropicContent(asm.content());
      return {
        ...parsed,
        answer: parsed.answer || null,
        degraded: 'client_abort',
        provider: 'anthropic',
        streamed: true,
      };
    }
    if (!sentText) return fallback(isAbort(e) ? 'timed out' : e?.message || 'stream error');
    const parsed = parseAnthropicContent(asm.content());
    return { ...parsed, provider: 'anthropic', degraded: 'stream_cut', streamed: true };
  }

  const usage = asm.usage();
  /* A stream that ended in an error is not known to be whole, whatever it counted so far. */
  await res.settleUsage?.(
    asm.error() || !usage ? null : usageOf({ usage, model: asm.model() || usedModel }),
  );
  recordUsage({
    provider: 'anthropic',
    requested: model,
    served: asm.model() || usedModel,
    ok: !asm.error(),
    status: 200,
    ms: null,
    inputTokens: usage?.input_tokens ?? null,
    outputTokens: usage?.output_tokens ?? null,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage?.cache_creation_input_tokens ?? 0,
    webSearches: usage?.server_tool_use?.web_search_requests ?? 0,
    fellBackFrom: usedModel === model ? null : { model, status: 400, detail: '' },
  });
  if (usage) {
    console.log('[sonar] anthropic usage', {
      model: asm.model() || usedModel,
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
      web_search_requests: usage.server_tool_use?.web_search_requests,
      streamed: true,
    });
  }
  const parsed = parseAnthropicContent(asm.content());
  if (asm.error() && !sentText) return fallback(asm.error()?.type || 'stream error');
  if (!parsed.answer) {
    if (!sentText) return fallback('empty reply');
    return { ...parsed, provider: 'anthropic', degraded: 'stream_cut', streamed: true };
  }
  return {
    ...parsed,
    answer: removeEmDashes(parsed.answer),
    provider: 'anthropic',
    degraded: asm.error() ? 'stream_cut' : undefined,
    streamed: true,
  };
}
