import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { withApiGuard, safeErrorResponse } from '@/lib/api-guard';
import { getAdminClient, getAuthUser } from '@/lib/supabase';
import { hasSessionCredentials } from '@/lib/sonar/guest-cookie';
import { deepResearchEnabled, standardResearchEnabled } from '@/lib/sonar/deep-research';
import { classifyResearchMode, routeForClassification, modeMeta } from '@/lib/sonar/research-mode';
import { logModeEvent, fromClassification } from '@/lib/sonar/mode-events';
import { SONAR_QUERY_MAX } from '@/lib/sonar/limits';
import { runLandingPipeline, hashIp, DISCLAIMER, pingProfile } from '@/lib/sonar/landing-pipeline';
import {
  reservePing,
  completePing,
  failPing,
  annotatePing,
  settlementFor,
  isQuotaExempt,
} from '@/lib/sonar/quota';
import { guestIpDailyCap, landingRunMode, memberDailyPingCap } from '@/lib/sonar/estimate';
import { getClientIp } from '@/lib/client-ip';
import { withTimeout } from '@/lib/with-timeout';
import { embedViaSupabase } from '@/lib/embeddings-gte';
import { findExemplaryBrief, publicBrief } from '@/lib/sonar/exemplary';
import { portfolioIntent } from '@/lib/sonar/portfolio/intent';
import { currentSnapshot, refreshReleases } from '@/lib/sonar/learning/releases';
import { planAdaptive } from '@/lib/sonar/adaptive/router';
import { canonicalIntent } from '@/lib/sonar/semantic/canonical-intent';
import { macroAttachment } from '@/lib/sonar/composer/intents';
import { SCENARIO_BY_ID } from '@/lib/sonar/adaptive/profiles';
import { runAdaptive } from '@/lib/sonar/adaptive/orchestrator';
import { adaptiveDataDeps } from '@/lib/sonar/adaptive/data-deps';
import { ADAPTIVE_BUDGET_MS, adaptiveRunDeps } from '@/lib/sonar/adaptive/runtime';
import { resolveOrgContext } from '@/lib/sonar/adaptive/org-deps';
import { runOverlay, isOverlayPlan } from '@/lib/sonar/adaptive/overlays';
import { sanitizeThread } from '@/lib/sonar/adaptive/thread-context';

import { withNoEmDash } from '@/lib/text/no-em-dash-response';
import { eventScreenAsk } from '@/lib/sonar/corporate/event-screen';
import { shockAsk } from '@/lib/sonar/commodity/ask';
import { guardDeep } from '@/lib/sonar/answer-guard';
import { mentionedCompany } from '@/lib/sonar/company-mentions';
import { canonicalMatches } from '@/lib/sonar/canonical-entities';
import { asksAboutCompany, asksProductPrice, findIssuer } from '@/lib/sonar/entities/issuer';
import { readResearchIntent } from '@/lib/sonar/semantic/research-intent';
import { questionContract, contractNextSteps } from '@/lib/sonar/answer-contract';
/**
 * POST /api/sonar/landing-query. The landing page's guest Sonar.
 *
 * Anonymous visitors get GUEST_LIMIT real pings per browser session per
 * device. The pipeline itself lives in @/lib/sonar/landing-pipeline, shared
 * with the cached demo route so the two cannot drift; this route owns only
 * the things a guest ping needs and the demo does not: quota, the signed
 * cookie, and the ledger row.
 *
 * Four independent guards, all server-side, because this is an unauthenticated
 * endpoint that spends money:
 *   1. withApiGuard(strict) rate limits 10/min/IP.
 *   2. An HMAC-signed httpOnly session cookie caps a visitor at GUEST_LIMIT.
 *   3. The shared global daily cap backstops cookie clearing.
 *   4. Input is 2-600 chars, control characters stripped, same contract as the
 *      authenticated route.
 * The quota check runs BEFORE any retrieval or model call, so an exhausted
 * visitor costs nothing.
 *
 * Quota accounting: a ping is only spent when the visitor actually got an
 * answer. A failed synthesis or a dead upstream returns the count untouched
 * and leaves the cookie alone, so nobody burns their five on our outage. A
 * general-knowledge answer still counts, because a real synthesis was paid for.
 *
 * Nov 2026 (estimates): a visitor who leaves before the answer lands (the
 * request is aborted, for example because they chose deep research from the
 * progress screen) is not charged either: the reservation is released and
 * the cookie, which only travels with an answer, is never bumped. A deep run
 * started with { supersedes } also releases this row if it was completed in
 * the same moment (quota.js releaseSupersededPing). Each completed row
 * records the mode that ran and the route's total time (mode, duration_ms),
 * which /api/sonar/estimate reads back for its p50/p90.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/* Oct 26: 60s was the whole budget AND the hard kill, so any slow leg turned
   into a platform 504 with no body ("That ping did not land" on the landing
   band and on /datasets). The pipeline now runs to its own deadline
   (PIPELINE_BUDGET_MS from the handler's start, every leg bounded) and the
   function cap sits above it, so the route always gets to answer. */
export const maxDuration = 90;
/* Nov 2026: a ping runs the 'standard' profile (landing-pipeline.js
   pingProfile(), PROFILE.id) with a route budget of SONAR_PING_BUDGET_MS,
   25 seconds by default (PROFILE.routeBudgetMs); SONAR_PING_PROFILE=deep
   restores the long web-search budget. The pipeline gets PIPELINE_BUDGET_MS
   from the handler's start; the session lookup, the reservation and the
   ledger write are each bounded so the whole request stays under it.
   maxDuration stays a literal (Next reads it statically) and above both. */
const PROFILE = pingProfile();
const PIPELINE_BUDGET_MS = PROFILE.routeBudgetMs;
const AUTH_MS = PROFILE.authMs;
const RESERVE_MS = PROFILE.reserveMs;
const LEDGER_MS = PROFILE.ledgerMs;

const GUEST_LIMIT = 5;

/* Nov 2026, adaptive research (src/lib/sonar/adaptive): on unless SONAR_ADAPTIVE=off. A
   question whose scenario has an executor is planned and run there; every other ping, and any
   adaptive run that produces no usable report, goes through the pipeline below as before.
   Budgets are from the handler's start and sit under maxDuration. */
const adaptiveEnabled = () => process.env.SONAR_ADAPTIVE !== 'off';

/* Validation runs (scripts/validate-sonar-adaptive.mjs). A request that carries the
   validation secret gets the run's audit trail back with the answer: the plan, each step's
   timing, model usage and the ledger row it was charged to. Off unless
   SONAR_VALIDATION_SECRET is set to at least 32 characters; compared in constant time. The
   trail holds no credentials and no other user's data. It changes nothing about how the ping
   runs, is authenticated or is charged. */
function validationRequested(request) {
  const secret = process.env.SONAR_VALIDATION_SECRET || '';
  const sent = request.headers.get('x-sonar-validation') || '';
  if (secret.length < 32 || sent.length !== secret.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(secret));
}

/* The second wait for a visitor whose request carries a session. */
const AUTH_GRACE_MS = 1_500;

const COOKIE = 'snr_guest';

/* What the race against the client's abort resolves with. */
const ABORTED = Symbol('aborted');

/** Resolves ABORTED when the visitor goes away; never rejects. */
function whenAborted(signal) {
  if (!signal) return null;
  return new Promise((resolve) => {
    if (signal.aborted) resolve(ABORTED);
    else signal.addEventListener?.('abort', () => resolve(ABORTED), { once: true });
  });
}

/* The visitor went away before the answer: nothing was spent. */
function cancelledResponse() {
  return NextResponse.json(
    { cancelled: true, error: 'Cancelled. Nothing was spent.', disclaimer: DISCLAIMER },
    { status: 499 },
  );
}

function guestSecret() {
  return process.env.SONAR_GUEST_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function sign(value) {
  return crypto.createHmac('sha256', guestSecret()).update(value).digest('base64url');
}

function readGuestCount(request) {
  const raw = request.cookies?.get?.(COOKIE)?.value || '';
  const [countStr, sig] = raw.split('.');
  if (!countStr || !sig) return 0;
  const expected = sign(countStr);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  /* Length check first: timingSafeEqual throws on a length mismatch, which a
     forged cookie could trigger deliberately. */
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return 0;
  const n = parseInt(countStr, 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, GUEST_LIMIT) : 0;
}

function setGuestCount(res, n) {
  const v = String(n);
  // Session cookie on purpose: no maxAge means it dies with the browser
  // session, which is the "per browsing session per device" contract.
  res.cookies.set(COOKIE, `${v}.${sign(v)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

const FORCE_KINDS = new Set(['ticker', 'country', 'industry', 'sector', 'state_province', 'theme']);

const POST_HANDLER = withApiGuard(
  async (request) => {
    const body = await request.json().catch(() => ({}));
    /* Streaming (Nov 2026): a signed-in reader's adaptive ping can be streamed as server-sent
       events. Guests are not streamed: their ping count rides on a cookie that must be set on
       the response, and a stream's headers are sent before the answer exists. The streamed
       handler is the same handler; its final event carries the exact JSON body. */
    if (body?.stream === true && streamEnabled()) {
      /* Signed in? Resolved once here and handed to the handler, so it is not looked up twice
         and a guest can never take the streamed path. */
      const auth = await withTimeout(getAuthUser(request), AUTH_MS, 'auth');
      const user = auth.ok ? auth.value || null : null;
      if (user) return streamPing(request, body, user);
    }
    const startedAt = Date.now();
    const res = await handlePing(request, body, null);
    try {
      logPingExit(res.status, await res.clone().json(), { startedAt, streamed: false });
    } catch {
      logPingExit(res.status, null, { startedAt, streamed: false });
    }
    return res;
  },
  /* The limiter's database call is bounded by the ping profile
     (PROFILE.rateLimitMs); a miss falls back to the per-instance count
     (persistent-rate-limit.js). */
  { requireAuth: false, strict: true, rateLimitTimeoutMs: PROFILE.rateLimitMs },
);

const streamEnabled = () => process.env.SONAR_ADAPTIVE_STREAM !== 'off';

/**
 * Nov 28 2026: one log line for every way a ping ends, so a failure is never silent. A quota
 * refusal, a cancelled request or a hand-off used to leave only the "adaptive plan" line, and
 * diagnosing a failed ping took an investigation. No query text and no user id are logged.
 */
function exitKind(body) {
  if (!body) return 'no_body';
  if (body.cancelled) return 'cancelled';
  if (body.reason) return `refused:${body.reason}`;
  if (body.gate) return 'gate';
  if (body.deepSuggested) return 'deep_offer';
  if (body.researchMode) return `handoff:${body.researchMode}`;
  if (body.computedRequired) return 'computed_required';
  if (body.exemplary) return 'exemplary';
  if (body.adaptive) return 'adaptive';
  if (body.answer) return 'answer';
  if (body.error) return 'error';
  return 'other';
}
function logPingExit(status, body, { startedAt, streamed }) {
  console.log('[sonar/landing] exit', {
    status,
    kind: exitKind(body),
    streamed,
    ms: Date.now() - startedAt,
    ...(body?.error ? { error: String(body.error).slice(0, 140) } : {}),
  });
}

/**
 * Run the ping and stream its progress. Events (each `data: {json}`):
 *   ack       at once
 *   plan      the research plan: scenario and the evidence it will examine
 *   step      an evidence step starting, done or failed (progress only, no content)
 *   fallback  the adaptive run produced no usable report; the standard pipeline answers
 *   sources   the validated report's sources
 *   section   one validated section, in order (lead first)
 *   done      { status, body }: the exact body the JSON response would have carried
 * Nothing about evidence or conclusions is sent before the report has passed validation.
 */
function streamPing(request, body, user) {
  const enc = new TextEncoder();
  let ctrl = null;
  let open = true;
  const readable = new ReadableStream({
    start(c) {
      ctrl = c;
    },
    cancel() {
      open = false;
    },
  });
  const emit = (ev) => {
    if (!open || !ctrl) return;
    try {
      ctrl.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
    } catch {
      open = false;
    }
  };
  emit({ t: 'ack', at: new Date().toISOString() });
  const startedAt = Date.now();
  (async () => {
    let res;
    try {
      res = await handlePing(request, body, emit, user);
    } catch (e) {
      console.warn('[sonar/landing] stream failed', e?.message || e);
      res = NextResponse.json({ error: 'Sonar could not answer right now.' }, { status: 500 });
    }
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    logPingExit(res.status, payload, { startedAt, streamed: true });
    emit({ t: 'done', status: res.status, body: payload });
    open = false;
    try {
      ctrl.close();
    } catch {
      /* already closed by the reader */
    }
  })();
  return new Response(readable, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no',
    },
  });
}

async function handlePing(request, body, emit, preAuthUser = null) {
  {
    const startedAt = Date.now();
    const query = String(body?.query || '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (query.length < 2) {
      return NextResponse.json({ error: 'Type something to ping.' }, { status: 400 });
    }
    if (query.length > SONAR_QUERY_MAX) {
      return NextResponse.json(
        { error: `Keep pings under ${SONAR_QUERY_MAX} characters.` },
        { status: 400 },
      );
    }

    /* Nov 16, 2026: an exemplary brief (src/lib/sonar/exemplary) is a
       hand-reviewed answer to one question. When this ping is that question
       it is served as is: no retrieval, no model call, so nothing is reserved
       or spent and the guest cookie is left alone. A re-ping that pins an
       entity or refuses the correction asked for something else and runs the
       pipeline. Only a host that can draw the brief asks for one
       (body.formats). The lookup never fails a ping. */
    if (
      Array.isArray(body?.formats) &&
      body.formats.includes('exemplary') &&
      !body?.force &&
      !body?.noCorrect
    ) {
      try {
        const curated = await findExemplaryBrief(query, {
          embed: embedViaSupabase,
          getAdmin: getAdminClient,
          /* Past its event or review date: not served, and the ping runs as live research. */
          onStale: (info) => console.log('[sonar/landing] exemplary_stale', info),
        });
        if (curated) {
          console.log('[sonar/landing] exemplary', {
            slug: curated.brief.slug,
            via: curated.via,
            score: Number(curated.score.toFixed(3)),
          });
          return NextResponse.json({
            exemplary: publicBrief(curated.brief),
            query,
            understood: { display: curated.brief.question },
            disclaimer: DISCLAIMER,
          });
        }
      } catch (e) {
        console.warn('[sonar/landing] exemplary lookup failed', e?.name);
      }
    }

    /* Jan 1 2027: a company no list in the code has (it listed last month, or is small) is looked up in the
       SEC's register before the question is routed. "Is Anthropic overvalued?" used to reach this point with no
       company and was answered from articles, without one market figure. One bounded read, never a model call. */
    const hostStandard =
      Array.isArray(body?.research) &&
      body.research.includes('standard') &&
      body?.mode !== 'quick' &&
      standardResearchEnabled();
    const known =
      body?.force ||
      mentionedCompany(query) ||
      canonicalMatches(query).some((m) => m.type === 'company');
    const looked =
      known || body?.noCorrect || !asksAboutCompany(query)
        ? null
        : await withTimeout(findIssuer(getAdminClient(), query), 900, 'issuer');
    const issuer = looked?.ok ? looked.value?.issuer || null : null;
    const unlisted = looked?.ok ? looked.value?.unlisted || null : null;

    /* Adaptive research: plan the question (pure, no I/O, nothing spent). `thread` is what a
       follow-up was asked under; it is context for resolving "him" or "that company", never a
       fact. A follow-up no executor takes is handed back to the host as standard research,
       written out in full, which is how follow-ups ran before. */
    const thread = sanitizeThread(body?.thread);
    let adaptivePlan = null;
    if (
      adaptiveEnabled() &&
      Array.isArray(body?.formats) &&
      body.formats.includes('adaptive') &&
      !body?.force &&
      !body?.noCorrect
    ) {
      try {
        /* Research Controls are part of the plan: they change the route, the readers an
           executor may call and the windows it measures over. */
        await refreshReleases(getAdminClient());
        adaptivePlan = planAdaptive(query, {
          thread,
          controls: body?.controls || null,
          learningSnapshot: currentSnapshot(),
        });
      } catch (e) {
        console.warn('[sonar/landing] adaptive plan failed', e?.name);
      }
    }
    /* Sonar 6.3: a question that asks for a computed analysis (a screen, a company
       comparison, a government-dependence read) belongs to research, where the Composer
       executes it. A live run sent "Compare AMD, Intel and Qualcomm" to the single-company
       adaptive brief, which answered for AMD alone. */
    let computedFamily = null;
    try {
      const ci = canonicalIntent(query);
      const fam = ci.family;
      if (
        ['multi_stage_screen', 'company_comparison', 'government_contract_dependency'].includes(fam)
      )
        computedFamily = fam;
      else if (macroAttachment(query, ci)) computedFamily = 'macro_indicators';
    } catch {
      computedFamily = null;
    }
    /* Dec 27 2026: a question about the reader's own portfolio is answered from that portfolio
       by the research route. A council fund ("our fund") keeps its own path below. */
    const portfolioAsk = /\bour\b/i.test(query) ? null : portfolioIntent(query);
    if (
      portfolioAsk &&
      portfolioAsk.source !== 'fund' &&
      Array.isArray(body?.research) &&
      body.research.includes('standard') &&
      standardResearchEnabled()
    )
      return NextResponse.json({
        researchMode: 'standard',
        query,
        followUp: false,
        classification: null,
        goDeeper: null,
        disclaimer: DISCLAIMER,
      });
    /* Dec 29 2026: a list of company filings is read from Ezana's own records, in the pipeline, however the
       question would otherwise be routed. A company it names keeps its own path. */
    const eventAsk = body?.force || thread ? null : eventScreenAsk(query);
    if (eventAsk) computedFamily = null;
    /* Whether a company is worth its price is worked out by research, which keeps one saved answer for the page
       and the widget. So is any question about a company only the register knows. */
    const company = issuer || mentionedCompany(query) || null;
    const worthAsk =
      !eventAsk &&
      !portfolioAsk &&
      !asksProductPrice(query) &&
      readResearchIntent(query, { company, companies: company ? [company] : [] }).primary ===
        'valuation' &&
      Boolean(known || issuer || unlisted);
    /* Jan 2 2027: what wars, sanctions, lost supply or recessions do to commodity prices is answered from the
       prices on record. It used to be read as one event to confirm in the news, and came back empty when that
       failed. Research keeps one saved answer for the page and the assistant. */
    const shocks =
      eventAsk || portfolioAsk
        ? null
        : shockAsk(query, { company, previous: thread?.question || null });
    if (hostStandard && !body?.force && shocks) {
      return NextResponse.json({
        researchMode: 'standard',
        /* The words as they were asked: a short follow-up is read with the question before it. */
        query,
        followUp: Boolean(thread),
        classification: null,
        goDeeper: null,
        disclaimer: DISCLAIMER,
      });
    }
    if (hostStandard && !body?.force && (worthAsk || issuer))
      return NextResponse.json({
        researchMode: 'standard',
        query: (thread && adaptivePlan?.resolvedQuestion) || query,
        followUp: Boolean(thread),
        classification: null,
        goDeeper: null,
        disclaimer: DISCLAIMER,
      });
    const runsAdaptive = Boolean(adaptivePlan?.executable) && !computedFamily && !eventAsk;
    if (adaptivePlan) {
      console.log('[sonar/landing] adaptive plan', {
        scenario: adaptivePlan.primaryScenario,
        supporting: adaptivePlan.supportingScenarios,
        confidence: adaptivePlan.confidence,
        executable: runsAdaptive,
        missing: adaptivePlan.audit.missing,
        /* Dec 13 (SCLE): which reviewed lessons the plan carries, and the snapshot. */
        learning: adaptivePlan.learning
          ? {
              snapshot: adaptivePlan.learning.snapshotVersion,
              lessons: adaptivePlan.learning.lessons.map((l) => l.id),
            }
          : null,
      });
    }
    /* A follow-up, or a question asked with non-default Research Controls, that no executor
       takes is handed back as standard research, which honours both. */
    if (
      (thread || adaptivePlan?.controls) &&
      !runsAdaptive &&
      /* A question about the reader's own fund is settled below, once their membership is known. */
      !isOverlayPlan(adaptivePlan) &&
      Array.isArray(body?.research) &&
      body.research.includes('standard') &&
      standardResearchEnabled()
    ) {
      return NextResponse.json({
        researchMode: 'standard',
        query: adaptivePlan?.resolvedQuestion || query,
        followUp: Boolean(thread),
        classification: null,
        goDeeper: null,
        disclaimer: DISCLAIMER,
      });
    }

    /* A signed-in visitor (the Datasets search page reuses this pipeline) is
       not a guest: no 5-ping cookie cap and no sign-up gate. Their pings are
       capped per account per day instead, counted from the ledger. */
    /* Bounded: a stalled session lookup reads as a guest ping (the cookie cap
       still applies) instead of hanging the request. */
    /* Nov 4: a signed-in visitor gets the same Sonar as a guest, minus the
       guest limits. A slow session lookup used to read a member as a guest,
       so their ping counted against the 5-ping cookie and could end at the
       sign-up gate. When the request carries a session (a Supabase auth
       cookie or a bearer token) the lookup gets a second, bounded wait; if
       it is still unknown the ping runs uncounted by the guest cookie (the
       per-IP cap in reservePing still applies, so a fake cookie buys
       nothing). */
    const lookup = preAuthUser ? Promise.resolve(preAuthUser) : getAuthUser(request);
    let memberRes = await withTimeout(lookup, AUTH_MS, 'auth');
    const carriesSession = hasSessionCredentials(request);
    if (memberRes.timedOut && carriesSession) {
      memberRes = await withTimeout(lookup, AUTH_GRACE_MS, 'auth-grace');
    }
    const member = memberRes.ok ? memberRes.value || null : null;
    const unknownSession = !member && carriesSession && Boolean(memberRes.timedOut);
    if (memberRes.timedOut)
      console.warn('[sonar/landing] auth lookup timed out', { carriesSession });
    /* Council overlays (fund fit, pitches, holdings, the research library). Organization
       data is read only when ALL of these hold: the question itself is about the reader's
       own fund (the router's overlay scenarios), the request is from a signed-in user, and
       that user is an active member of an organization. The organization is their own
       membership, resolved here on the server; it is never taken from the request. A guest,
       a personal account or any other question never reaches this. Nothing is spent yet. */
    let overlayOrg = null;
    if (adaptiveEnabled() && member && !runsAdaptive && isOverlayPlan(adaptivePlan)) {
      const orgRes = await withTimeout(
        resolveOrgContext(request, member, getAdminClient()),
        2500,
        'org',
      );
      overlayOrg = orgRes.ok ? orgRes.value || null : null;
    }
    const memberCap = memberDailyPingCap();
    const isGuestPing = !member && !unknownSession;
    const admin = getAdminClient();
    const ipHash = hashIp(getClientIp(request) || 'unknown', guestSecret());

    /* Nov 2026, research modes: before any spend, the research-mode
       classifier (src/lib/sonar/research-mode.js) decides how much research
       the question warrants. Deep (clear) is OFFERED, never run here: the
       visitor's choice comes back as mode 'deep' (to /api/sonar/research) or
       mode 'quick' (here again). Standard is returned to a host that can run
       it (body.research lists 'standard'), which posts to /api/sonar/research
       with mode 'standard'. Quick runs the pipeline below; a borderline quick
       answer carries Go deeper. A re-ping with force or noCorrect, or an
       explicit quick, is never classified again. */
    let mode = null;
    if (
      body?.mode !== 'quick' &&
      !body?.force &&
      !body?.noCorrect &&
      /* An adaptive run answers this ping itself; it is not offered deep or standard first. */
      !runsAdaptive &&
      !eventAsk &&
      (deepResearchEnabled() || standardResearchEnabled())
    ) {
      try {
        mode = classifyResearchMode(query);
      } catch (e) {
        console.warn('[sonar/landing] classify failed', e?.name);
      }
    }
    const hostRunsStandard = Array.isArray(body?.research) && body.research.includes('standard');
    /* One 'classified' row per decision, bounded: it never fails or slows a
       ping (sonar_mode_events, labels for the evaluation set). */
    const logClassified = (extra = {}) =>
      mode
        ? withTimeout(
            logModeEvent(admin, {
              ...fromClassification(mode),
              query,
              action: 'classified',
              userId: member?.id || null,
              ipHash: member ? null : ipHash,
              ...extra,
            }),
            LEDGER_MS,
            'mode-event',
          )
        : Promise.resolve(null);

    const route = routeForClassification(mode, {
      deepEnabled: deepResearchEnabled(),
      standardEnabled: standardResearchEnabled(),
      hostRunsStandard,
      isGuest: isGuestPing,
    });
    if (route.kind === 'deep') {
      await logClassified({ details: { offered: 'deep' } });
      return NextResponse.json({
        deepSuggested: true,
        query,
        deep: route.deep,
        disclaimer: DISCLAIMER,
      });
    }
    if (route.kind === 'standard') {
      await logClassified({ ranMode: 'standard' });
      return NextResponse.json({
        researchMode: 'standard',
        query,
        classification: {
          version: mode.version,
          mode: mode.mode,
          confidence: mode.confidence,
          score: mode.score,
          operations: mode.operations,
          domains: mode.domains,
          reasons: mode.reasons,
          format: mode.format,
          estimate: mode.estimate,
          plannedWork: mode.plannedWork,
          triggers: mode.triggers,
          meta: modeMeta(mode),
        },
        goDeeper: route.goDeeper,
        disclaimer: DISCLAIMER,
      });
    }
    /* P0 (Nov 30 2026): a computed analysis (a screen, a company comparison, a government
       dependence read) is answered by the Composer's calculation in research, never by a
       Quick answer written from retrieved passages. A live Quick ping for "Which
       semiconductor companies have operating margins above 25% and increasing
       institutional ownership breadth?" was answered with national policy rates. A host
       that runs standard research gets the hand-off (nothing spent here); a Quick ping gets
       the contract back as an honest state with the action that runs it. No synthesis call,
       nothing reserved, no quota spent. */
    const contract = computedFamily ? questionContract(query) : null;
    /* Benchmark validation (Nov 30 2026): the contract decides, so a correlation question the
       canonical intent read as a screen ("which pairs moved most alike") is not handed off
       as one. */
    if (computedFamily && computedFamily !== 'macro_indicators' && contract?.computed) {
      if (hostRunsStandard && !isGuestPing && standardResearchEnabled() && body?.mode !== 'quick') {
        await logClassified({ ranMode: 'standard', details: { computed: computedFamily } });
        return NextResponse.json({
          researchMode: 'standard',
          query,
          computed: computedFamily,
          classification: null,
          goDeeper: null,
          disclaimer: DISCLAIMER,
        });
      }
      await logClassified({ details: { computedRequired: computedFamily } });
      return NextResponse.json({
        computedRequired: true,
        query,
        contract: {
          version: contract.version,
          family: contract.family,
          capability: contract.capability,
          screen: contract.screen,
          readingNotes: contract.readingNotes,
          normalized: contract.normalized,
        },
        outcome: 'insufficient',
        nextSteps: contractNextSteps(contract),
        disclaimer: DISCLAIMER,
      });
    }

    /* Quick: Go deeper only to a mode this host can run. */
    const goDeeper = route.goDeeper;

    /* The mode this ping is ledgered as (mode column): 'standard' unless the
       classifier rated the question quick. Re-pings that skip the routing
       above are classified here for the record only (pure, no I/O). */
    let ledgerMode = landingRunMode(mode);
    if (!mode) {
      try {
        ledgerMode = landingRunMode(classifyResearchMode(query, { coverage: false }));
      } catch {
        ledgerMode = 'standard';
      }
    }

    /* Gone before anything was reserved: nothing to release. */
    if (request.signal?.aborted) return cancelledResponse();

    // Guest quota gate, before any retrieval or model spend.
    const used = member || unknownSession ? 0 : readGuestCount(request);
    if (used >= GUEST_LIMIT) {
      return NextResponse.json({
        gate: true,
        remaining: 0,
        message: 'You have used your 5 free pings. Create a free account to keep going.',
        disclaimer: DISCLAIMER,
      });
    }

    /* Reserve the ping before any retrieval or model spend: the member's
       daily cap (or, for a guest, a per-IP-hash cap behind the cookie) and
       the shared global cap are counted and a 'reserved' ledger row inserted
       under one lock, so parallel pings cannot all pass the same count.
       Salted IP hash only, never a raw IP. */
    const reservationP = reservePing(admin, {
      userId: member?.id || null,
      limit: member ? memberCap : null,
      /* Staff and admin accounts: no daily cap (isQuotaExempt). */
      exempt: await isQuotaExempt(member),
      ipHash: member ? null : ipHash,
      ipLimit: member ? null : guestIpDailyCap(GUEST_LIMIT),
      isGuest: !member,
      query,
      version: member ? 'member' : 'guest',
      planTier: 0,
    });
    const reservationRes = await withTimeout(reservationP, RESERVE_MS, 'reserve');
    /* A reservation that cannot be made in time is our outage, not the
       visitor's quota: a clear 503 they can retry. If the insert lands after
       we gave up, it is released the moment it does, so the late row never
       counts against the visitor. */
    if (!reservationRes.ok) {
      reservationP.then((late) => (late?.ok ? failPing(admin, late) : null)).catch(() => {});
    }
    const reservation = reservationRes.ok ? reservationRes.value : { ok: false, reason: 'error' };
    if (!reservationRes.ok) console.warn('[sonar/landing] reservePing timed out or threw');
    if (!reservation.ok) {
      return NextResponse.json(
        {
          reason: reservation.reason || 'error',
          error:
            reservation.reason === 'quota'
              ? `You have used today\u2019s ${member ? memberCap : 'free'} pings. They reset at midnight UTC.`
              : reservation.reason === 'global'
                ? 'Sonar has reached its overall limit for today. It resets at midnight UTC.'
                : 'That ping did not land. Try again in a moment.',
        },
        { status: reservation.reason === 'error' ? 503 : 429 },
      );
    }

    /* "Search instead for" re-pings with noCorrect; an ambiguity chip
       re-pings with one forced entity. Both are validated, never trusted. */
    const noCorrect = body?.noCorrect === true;
    const f = body?.force;
    const force =
      f &&
      FORCE_KINDS.has(f.kind) &&
      typeof f.id === 'string' &&
      f.id.length <= 60 &&
      (f.surface == null || (typeof f.surface === 'string' && f.surface.length <= 60))
        ? {
            kind: f.kind,
            id: f.id,
            label: typeof f.label === 'string' ? f.label.slice(0, 80) : f.id,
            surface: f.surface || null,
          }
        : issuer
          ? { kind: 'ticker', id: issuer.ticker, label: issuer.name, surface: null }
          : null;

    /* Adaptive research runs on the reservation made above: one ping, settled once. A run
       that returns no usable report falls through to the pipeline on the same reservation,
       so a failed adaptive run is never a second charge. */
    if (runsAdaptive || overlayOrg) {
      const onStep = emit ? (ev) => emit({ t: 'step', ...ev }) : null;
      if (emit) {
        const profile = SCENARIO_BY_ID[adaptivePlan.primaryScenario];
        emit({
          t: 'plan',
          scenario: profile
            ? { id: profile.id, label: profile.label }
            : { id: adaptivePlan.primaryScenario },
          question: adaptivePlan.resolvedQuestion,
          evidence: adaptivePlan.requiredEvidence || [],
          organization: Boolean(overlayOrg),
        });
      }
      const adaptiveP = (
        overlayOrg
          ? /* The overlay gets the member's organization readers and, of the public readers,
               only the earnings calendar. No model call, no web search. */
            runOverlay(
              adaptivePlan,
              overlayOrg,
              { earnings: adaptiveDataDeps(admin).earnings },
              { onStep },
            )
          : runAdaptive(adaptivePlan, adaptiveRunDeps(admin), {
              deadlineAt:
                startedAt +
                (ADAPTIVE_BUDGET_MS[adaptivePlan.primaryScenario] || PIPELINE_BUDGET_MS),
              onStep,
            })
      ).catch((e) => {
        console.warn('[sonar/landing] adaptive run failed', e?.message || e);
        return null;
      });
      const gone = whenAborted(request.signal);
      const report = gone ? await Promise.race([adaptiveP, gone]) : await adaptiveP;
      if (report === ABORTED || request.signal?.aborted) {
        await withTimeout(failPing(admin, reservation), LEDGER_MS, 'ledger-cancel');
        return cancelledResponse();
      }
      if (report) guardDeep(report);
      if (report) {
        /* The report has passed validation (runAdaptive / runOverlay return only validated
           reports): sources first, so every citation resolves, then each section in order. */
        if (emit) {
          emit({ t: 'sources', sources: report.sources || [] });
          report.sections.forEach((section, index) =>
            emit({ t: 'section', index, total: report.sections.length, section }),
          );
        }
        const durationMs = Date.now() - startedAt;
        console.log('[sonar/landing] adaptive', {
          scenario: adaptivePlan.primaryScenario,
          sections: report.sections.map((sec) => sec.type),
          ms: report.telemetry.ms,
          steps: report.telemetry.steps,
          degraded: report.telemetry.degraded,
          markets: report.telemetry.markets
            ? {
                considered: report.telemetry.markets.considered,
                shown: report.telemetry.markets.shown,
              }
            : null,
        });
        await Promise.all([
          withTimeout(
            completePing(admin, reservation, {
              classification: `adaptive:${adaptivePlan.primaryScenario}`,
              datasets_searched: adaptivePlan.requiredEvidence,
              grounded: true,
            }),
            LEDGER_MS,
            'ledger',
          ),
          withTimeout(
            annotatePing(admin, reservation, { mode: 'standard', durationMs }),
            LEDGER_MS,
            'ledger-annotate',
          ),
        ]);
        const nextUsedAdaptive = used + 1;
        /* The audit trail stays in the logs; the page gets what it draws. */
        const { telemetry: _telemetry, ...publicReport } = report;
        const res = NextResponse.json({
          adaptive: {
            ...publicReport,
            degraded: report.telemetry.degraded,
          },
          query,
          understood: { display: adaptivePlan.resolvedQuestion },
          remaining: member || unknownSession ? null : Math.max(0, GUEST_LIMIT - nextUsedAdaptive),
          disclaimer: DISCLAIMER,
          ...(validationRequested(request)
            ? {
                validation: {
                  telemetry: report.telemetry,
                  audit: adaptivePlan.audit,
                  entities: adaptivePlan.entities,
                  ledger: { id: reservation.id, usedToday: reservation.used ?? null },
                  member: Boolean(member),
                  durationMs,
                },
              }
            : {}),
        });
        if (!member && !unknownSession) setGuestCount(res, nextUsedAdaptive);
        return res;
      }
      /* No usable adaptive report: the pipeline answers on the same reservation. */
      if (emit) emit({ t: 'fallback', reason: 'adaptive research did not complete' });
    }

    let result;
    const pipelineP = runLandingPipeline(query, {
      admin,
      noCorrect,
      force,
      /* After an adaptive run that returned nothing, the pipeline still gets a working budget. */
      deadlineAt: Math.max(
        startedAt + PIPELINE_BUDGET_MS,
        Date.now() + (runsAdaptive ? 15_000 : 0),
      ),
    });
    /* Raced against the visitor leaving, so a cancelled ping is released at
       once rather than when the pipeline finishes for nobody. */
    const abortedP = whenAborted(request.signal);
    try {
      result = abortedP ? await Promise.race([pipelineP, abortedP]) : await pipelineP;
    } catch (e) {
      await withTimeout(failPing(admin, reservation), LEDGER_MS, 'ledger-fail');
      return safeErrorResponse(e);
    }
    const aborted = result === ABORTED || Boolean(request.signal?.aborted);
    if (aborted) {
      pipelineP.catch(() => {});
      if (settlementFor({ aborted, answered: false }) === 'release') {
        await withTimeout(failPing(admin, reservation), LEDGER_MS, 'ledger-cancel');
      }
      return cancelledResponse();
    }
    const durationMs = Date.now() - startedAt;

    console.log('[sonar/landing]', {
      query,
      resolved: result.resolved?.ticker || null,
      items: result.itemCount,
      grounded: result.grounded,
      corporaUsed: result.corporaUsed,
    });

    /* No answer at all means both the grounded and the general synthesis
       failed, which is our problem and not the visitor's. Nothing is spent. */
    if (settlementFor({ aborted, answered: Boolean(result.answer) }) === 'release') {
      await withTimeout(failPing(admin, reservation), LEDGER_MS, 'ledger-fail');
      if (result.notAnswered)
        return NextResponse.json(
          { answer: null, reason: 'no_data', error: result.notAnswered, disclaimer: DISCLAIMER },
          { status: 422 },
        );
      return NextResponse.json(
        {
          answer: null,
          grounded: false,
          sources: result.sources,
          remaining: GUEST_LIMIT - used,
          disclaimer: DISCLAIMER,
          error: 'That ping did not land. Try again.',
          ...(process.env.NODE_ENV !== 'production' && result.providerErrors.length
            ? { debug: result.providerErrors }
            : {}),
        },
        { status: 502 },
      );
    }

    /* Complete the reserved ledger row. Non-fatal by design: the row is
       already counted, and failing here would show the visitor an error for
       a working ping whose synthesis we have already paid for. */
    /* Bounded: a slow ledger write must not hold a finished brief. */
    const [ledger] = await Promise.all([
      withTimeout(
        completePing(admin, reservation, {
          classification: result.classification,
          datasets_searched: result.sources.map((s) => s.id),
          grounded: result.grounded,
        }),
        LEDGER_MS,
        'ledger',
      ),
      /* Alongside the ledger write, so it adds no time to the ping. */
      logClassified({ queryId: reservation.id || null, ranMode: ledgerMode }),
      /* Which mode ran and the route's total time, for the estimate's
         p50/p90. Skipped quietly if the columns are missing. */
      withTimeout(
        annotatePing(admin, reservation, { mode: ledgerMode, durationMs }),
        LEDGER_MS,
        'ledger-annotate',
      ),
    ]);
    if (!ledger.ok) {
      console.error(
        '[sonar/landing] ledger complete',
        ledger.timedOut ? 'timed out' : ledger.error?.message,
      );
    }

    const nextUsed = used + 1;
    const res = NextResponse.json({
      answer: result.answer,
      /* Nov 13: the Desk Summary's fields (answer-extras.js); empty on older cached answers. */
      headline: result.headline || null,
      summary: result.summary || null,
      takeaways: result.takeaways || [],
      related: result.related || [],
      answeredAt: result.answeredAt || null,
      grounded: result.grounded,
      sources: result.sources,
      relevance: result.relevance,
      dossier: result.dossier,
      countryIntel: result.countryIntel || null,
      webUsed: result.webUsed,
      webSources: result.webSources,
      newsColumns: result.newsColumns,
      intent: result.intent,
      sanctions: result.sanctions,
      understood: result.understood,
      evidence: result.evidence || [],
      remaining: member || unknownSession ? null : Math.max(0, GUEST_LIMIT - nextUsed),
      cached: Boolean(result.cached),
      ...(goDeeper ? { goDeeper } : {}),
      disclaimer: DISCLAIMER,
    });
    if (!member && !unknownSession) setGuestCount(res, nextUsed);
    return res;
  }
}

/* No em dashes in anything this route returns (src/lib/text/em-dash.js). */
export const POST = withNoEmDash(POST_HANDLER);
