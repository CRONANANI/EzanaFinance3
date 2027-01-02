import { failureCategory } from '@/lib/sonar/execution/synthesis';
import crypto from 'crypto';
import { requestContext, runInScope } from '@/lib/app-context/server';
import { hasCapability } from '@/lib/admin/identity';
import { collectUsage } from '@/lib/sonar/llm-providers';
import { portfolioDirective, preferencesDirective } from '@/lib/sonar/research-preferences';
import {
  claimSubmission,
  endSubmission,
  holdsSubmission,
  submissionKey,
  submissionRunId,
  withModelContext,
} from '@/lib/sonar/model-ledger';
import { routingForRun } from '@/lib/sonar/model-routing';
import { summarizeUsage } from '@/lib/sonar/model-usage';
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getAdminClient } from '@/lib/supabase';
import { getClientIp } from '@/lib/client-ip';
import { withTimeout } from '@/lib/with-timeout';
import {
  reservePing,
  reserveOrgDeep,
  completePing,
  failPing,
  annotatePing,
  releaseSupersededPing,
  isQuotaExempt,
} from '@/lib/sonar/quota';
import { defaultOrgPool, budgetMessage } from '@/lib/org-sonar/budget';
import { isFundFitQuestion } from '@/lib/org-sonar/fund-fit';
import { loadFundContext } from '@/lib/org-sonar/fund-context';
import { canReadReport } from '@/lib/org-sonar/reports';
import { hashIp, DISCLAIMER } from '@/lib/sonar/landing-pipeline';
import {
  GUEST_LIMIT,
  guestSecret,
  readGuestCount,
  guestCookieHeader,
  refundToken,
} from '@/lib/sonar/guest-cookie';
import { resolveResearchAccess, clampDepth } from '@/lib/sonar/engine/access';
import { runResearch, DEPTH_PROFILES } from '@/lib/sonar/engine/engine';
import { recordRun } from '@/lib/sonar/engine/telemetry';
import { buildStoredDashboard } from '@/lib/sonar/presentation/stored-dashboard';
import {
  deepResearchEnabled,
  deepResearchForGuests,
  standardResearchEnabled,
} from '@/lib/sonar/deep-research';
import { classifyResearchMode, coverageFromPlan } from '@/lib/sonar/research-mode';
import { logModeEvent, fromClassification } from '@/lib/sonar/mode-events';
import { datasetsFor } from '@/lib/sonar/presentation/stored-access';
import { SONAR_QUERY_MAX } from '@/lib/sonar/limits';
import { cleanSonarQuery } from '@/lib/sonar/estimate';
import { rememberRun } from '@/lib/sonar/engine/memory';
import { MADE_IN, classifyRun, reasonsOfStoredRun, scopeOfStoredRun } from '@/lib/sonar/data-scope';
import { closeRecord } from '@/lib/sonar/learning/outcome-record';
import { EMPTY_RESEARCH_STATE, reduceEvent } from '@/lib/sonar/research-state';
import { snapshotFromState } from '@/lib/org-sonar/reports';
import {
  sanitizeControls,
  isDefaultControls,
  controlsDirective,
  narrowDatasets,
  entitledSources,
  sourceFamilyLabel,
  CONTEXT_SOURCES,
} from '@/lib/sonar/research-controls';
import { followUpContext, followUpPreamble, attachmentBlock } from '@/lib/sonar/workspace';
import { runResearchComposition, resolveSubject } from '@/lib/sonar/composer/execute';
import { ownershipDataEpoch } from '@/lib/sonar/composer/ownership-server';
import {
  REUSE_TTL_SECONDS,
  reuseEligibility,
  reuseEntry,
  reuseKey,
  validEntry,
} from '@/lib/sonar/semantic/result-reuse';
import { cacheGet, cacheSet, hasCacheClient, setCacheClient } from '@/lib/sonar/engine/cache';
import { clientComposition, fulfillmentContract } from '@/lib/sonar/composer/fulfillment';
import { inferComposition, macroAttachment } from '@/lib/sonar/composer/intents';
import {
  canonicalIntent,
  followUpIntent,
  intentFulfillment,
  intentTelemetry,
  planSignature,
  withResolution,
} from '@/lib/sonar/semantic/canonical-intent';
import { INTENT_EXEMPLARS, semanticMeasure } from '@/lib/sonar/semantic/intent-exemplars';
import { nearestExemplars } from '@/lib/sonar/insight/semantic';
import { OWNERSHIP_CAPABILITY } from '@/lib/sonar/composer/ownership';
import { PUBLIC_ANALYTICS, analyticsDatasets } from '@/lib/sonar/composer/registry';
import {
  applyOwnershipAccess,
  unentitledOwnershipMode,
} from '@/lib/sonar/composer/ownership-preview';
import { RUNNERS } from '@/lib/sonar/engine/sources';
import { SOURCE_DATASET } from '@/lib/sonar/engine/planner';
import { isUuid } from '@/lib/sonar/saved';
import { parseAssumptionChanges } from '@/lib/sonar/finmodel/followup';
import { isCompanyScreenText } from '@/lib/sonar/macro/route';

import { portfolioIntent } from '@/lib/sonar/portfolio/intent';
import { readPreviousPortfolio } from '@/lib/sonar/portfolio/previous';
import { checkSuggested } from '@/lib/sonar/companion/suggested-context';
import { findCountries } from '@/lib/sonar/macro/route';
import { getTickerMeta } from '@/lib/tickerSearchData';
import { inConversation, properWords } from '@/lib/sonar/semantic/conversation';
import { aliasCompany } from '@/lib/sonar/engine/resolution';
import { companiesNamed } from '@/lib/sonar/semantic/companies-named';
import { readPreviousTurn } from '@/lib/sonar/semantic/previous-turn';
import { cleanPageContext } from '@/lib/sonar/portfolio/context';
import { runPortfolioResearch } from '@/lib/sonar/portfolio/run-server';
import { withNoEmDash } from '@/lib/text/no-em-dash-response';
import { eventScreenAsk } from '@/lib/sonar/corporate/event-screen';
import { shockAsk } from '@/lib/sonar/commodity/ask';

/** The dashboard to keep with a run. A failure here never costs the run its record. */
const storedDashboardOf = (state, question) => {
  try {
    return buildStoredDashboard(state, { question });
  } catch {
    return null;
  }
};

/**
 * POST /api/sonar/research. Sonar research engine v3, streamed
 * (engine v3, Section 7). Body: { query, depth?, noCorrect?, force? }.
 *
 * Responds with Server-Sent Events:
 *   plan           phase 1: understanding, subject, research spec, plan (fast)
 *   stage          the stage that actually started
 *   task           each evidence task: running, done (items), timeout, failed
 *   panel          a dossier payload as soon as its task lands
 *   memory         prior research recalled for this subject
 *   evidence       what was retrieved and selected, and why
 *   analysis       calculated metrics and charts (only charts with data)
 *   relationships  observed and inferred relationships, and paths
 *   findings       the validated report and the rendered brief
 *   report         the complete research run
 *   done           { runId, remaining, org? }    or    error { message, refund? }
 *
 * The same guards as /api/sonar/landing-query, in the same order: rate limit,
 * input contract, guest cookie, then reserve_sonar_ping BEFORE any spend.
 * Members are capped by their plan's daily queries and limited to their
 * plan's datasets and research depth. A run is charged only if it produced a
 * report with a conclusion or findings; otherwise the reservation is released
 * and a guest receives a signed refund token for the cookie.
 *
 * Off by default: SONAR_ENGINE_V3=true enables it.
 *
 * Deep research mode (Nov 2026): a ping that Sonar recognised as a research
 * assignment, and that the visitor chose to run deeply, posts here with
 * { mode: 'deep' }. That path is on whatever SONAR_ENGINE_V3 says (turn it
 * off with SONAR_DEEP_RESEARCH=false), always runs at deep depth with every
 * dataset (the same data a quick ping shows anyone), and counts as one ping.
 * Since Nov 2026 (research modes) deep research needs a free account:
 * guests get the sign-up gate unless SONAR_DEEP_GUESTS=true, and members are
 * capped per day by their plan (entitlements.deepRunsPerDay, enforced in
 * reserve_sonar_ping_deep; 429 when reached).
 *
 * Standard research (Nov 2026): a question the research-mode classifier
 * rated 'standard' posts here with { mode: 'standard' }, whatever
 * SONAR_ENGINE_V3 says (SONAR_STANDARD_RESEARCH=false turns it off). It runs
 * at standard depth on the user's entitled datasets, counts as one ping and
 * guests may use it within their free pings. If the real plan leaves out a
 * kind of evidence the question asked for, a `coverage` event says so and
 * the UI offers Go deeper.
 *
 * Estimates (Nov 2026): a completed standard or deep run records its mode
 * and the route's total time on its ledger row (mode, duration_ms) for the
 * estimate's p50/p90 (/api/sonar/estimate). A deep run started while the
 * visitor's standard answer to the same question was still running carries
 * { supersedes: { query } }: that answer was cancelled, so its ledger row is
 * released before the deep run is reserved and the visitor is charged once
 * (quota.js releaseSupersededPing, scoped to the caller's own rows).
 *
 * Sonar for organizations (Nov 2026): an org member's run folds every event
 * into the same state the browser builds (lib/sonar/research-state.js) and
 * keeps it on sonar_research_runs (org_id, snapshot), so the analyst can
 * save it to the org as a report (POST /api/org/sonar-reports) from the run
 * itself; done carries org: { canSave: true }.
 *
 * Also for org members, deep runs only: { fundFit: true } (or a question
 * like "Should our fund invest in NVIDIA?") answers for the fund, against
 * its mandate and IPS, read here from the org's own tables; and
 * { challenge: { reportId } } re-runs a saved report's question with its
 * conclusion as the thing to test. The conclusion and the question come
 * from the report (which the caller must be able to read), never the body.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/* Deep research writes for up to about three minutes. */
export const maxDuration = 300;

const DEPTHS = new Set(['quick', 'standard', 'deep']);
const FORCE_KINDS = new Set(['ticker', 'country', 'industry', 'sector', 'state_province', 'theme']);

const POST_HANDLER = withApiGuard(
  async (request) => {
    const startedAt = Date.now();
    const body = await request.json().catch(() => ({}));
    const deepMode = body?.mode === 'deep' && deepResearchEnabled();
    const standardMode = !deepMode && body?.mode === 'standard' && standardResearchEnabled();
    if (process.env.SONAR_ENGINE_V3 !== 'true' && !deepMode && !standardMode) {
      return NextResponse.json({ error: 'Not available.' }, { status: 404 });
    }
    const query = String(body?.query || '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (query.length < 2)
      return NextResponse.json({ error: 'Type something to research.' }, { status: 400 });
    if (query.length > SONAR_QUERY_MAX)
      return NextResponse.json(
        { error: `Keep questions under ${SONAR_QUERY_MAX} characters.` },
        { status: 400 },
      );

    /* A suggested question whose words and page selection name different subjects is refused
       before anything is charged: it is never answered for the other one. */
    const suggestedCheck = checkSuggested(query, body?.pageContext, {
      nameOf: (t) => getTickerMeta(t)?.name || null,
      isoOf: findCountries,
    });
    if (suggestedCheck.conflict)
      return NextResponse.json(
        { error: suggestedCheck.conflict, reason: 'context_changed' },
        { status: 409 },
      );

    const admin = getAdminClient();
    const access = await resolveResearchAccess(request, admin);
    const isGuest = !access.user;
    const used = isGuest ? readGuestCount(request) : 0;
    const ipHash = hashIp(getClientIp(request) || 'unknown', guestSecret());
    /* The classification travels with every event this route logs, and the
       standard run's coverage check reads the evidence it asked for. Pure
       and fast (no I/O). */
    let mode = null;
    try {
      mode = deepMode || standardMode ? classifyResearchMode(query, { coverage: false }) : null;
    } catch {
      mode = null;
    }
    const logEvent = (action, extra = {}) =>
      mode
        ? withTimeout(
            logModeEvent(admin, {
              ...fromClassification(mode),
              query,
              action,
              userId: access.user?.id || null,
              ipHash: isGuest ? ipHash : null,
              ...extra,
            }),
            600,
            'mode-event',
          )
        : Promise.resolve(null);
    if (deepMode && isGuest && !deepResearchForGuests()) {
      await logEvent('signup_gate', { ranMode: null });
      return NextResponse.json({
        gate: true,
        signup: true,
        remaining: null,
        message: 'Deep research needs a free account. Create one to run it.',
      });
    }
    if (isGuest && used >= GUEST_LIMIT) {
      return NextResponse.json({
        gate: true,
        remaining: 0,
        message: 'You have used your 5 free pings. Create a free account to keep going.',
      });
    }
    const depth = deepMode
      ? 'deep'
      : standardMode
        ? 'standard'
        : clampDepth(DEPTHS.has(body?.depth) ? body.depth : access.maxDepth, access.maxDepth);

    /* One submission is one run, however often it arrives: a resend after a lost connection or a
       platform retry carries the same id. The person is part of the run's id, so nobody can name
       another reader's run. Taken before anything is charged. */
    const requestId = isUuid(body?.requestId) ? body.requestId.toLowerCase() : null;
    const principal = access.user?.id ? `user:${access.user.id}` : `guest:${ipHash}`;
    const runId = requestId ? submissionRunId(principal, requestId) : crypto.randomUUID();
    let runTry = 1;
    if (requestId) {
      const claim = await claimSubmission({
        key: submissionKey(principal, requestId),
        runId,
        userId: access.user?.id || null,
      });
      runTry = claim.try;
      if (!claim.claimed)
        return NextResponse.json(
          {
            error:
              claim.state === 'running'
                ? 'This question is still being researched. It will appear in your research history when it is done.'
                : 'This question was already sent, so it was not run again. Open it from your research history, or ask it again.',
            reason: 'already_sent',
            runId: isGuest ? null : claim.runId,
          },
          { status: 409 },
        );
    }

    /* Choosing deep cancelled a standard answer to the same question that
       had not finished: release its row first, so the deep run is the only
       charge (and the member's daily count has room for it). */
    let superseded = { released: false };
    const supersedes = body?.supersedes;
    if (deepMode && supersedes && typeof supersedes.query === 'string') {
      const r = await withTimeout(
        releaseSupersededPing(admin, {
          userId: access.user?.id || null,
          ipHash: isGuest ? ipHash : null,
          query: cleanSonarQuery(supersedes.query).slice(0, SONAR_QUERY_MAX),
        }),
        800,
        'ledger-supersede',
      );
      superseded = r.ok ? r.value : { released: false };
    }

    /* Sonar for organizations (Nov 2026): an org member's deep run draws on
       the org's pooled monthly budget (lib/org-sonar/budget.js). */
    const quotaExempt = await isQuotaExempt(access.user);
    const canaryStaff = await hasCapability(access.user, 'platform.configure');
    /* An exempt account's deep run never draws on an organization's pooled budget. */
    const orgDeep = deepMode && !isGuest && Boolean(access.scope?.orgId) && !quotaExempt;
    const memberReserve = () =>
      reservePing(admin, {
        userId: access.user?.id || null,
        limit: isGuest ? null : access.entitlements.dailyQueries,
        ipHash: isGuest ? ipHash : null,
        ipLimit: isGuest
          ? Math.max(GUEST_LIMIT, Number(process.env.SONAR_GUEST_IP_DAILY_CAP) || 20)
          : null,
        isGuest,
        query,
        version: `research${deepMode ? ':deep' : standardMode ? ':standard' : ''}:${access.version}`,
        planTier: access.planTier,
        /* A member's daily cap on deep research runs (reserve_sonar_ping_deep). */
        deepLimit: deepMode && !isGuest ? access.entitlements.deepRunsPerDay : null,
        /* Staff and admin accounts: no daily caps (isQuotaExempt). */
        exempt: quotaExempt,
      });
    const reservation = await withTimeout(
      orgDeep
        ? reserveOrgDeep(admin, {
            userId: access.user.id,
            orgId: access.scope.orgId,
            limit: access.entitlements.dailyQueries,
            query,
            version: `research:deep:${access.version}`,
            planTier: access.planTier,
            defaultPool: defaultOrgPool(),
            fallbackDeepLimit: access.entitlements.deepRunsPerDay,
          }).then((r) => (!r.ok && r.reason === 'not_member' ? memberReserve() : r))
        : memberReserve(),
      1500,
      'reserve',
    );
    const res = reservation.ok ? reservation.value : { ok: false, reason: 'error' };
    if (!res.ok && (res.reason === 'org_pool' || res.reason === 'org_allocation')) {
      await logEvent('deep_quota', { ranMode: null, details: { used: res.orgUsed, org: true } });
      return NextResponse.json(
        {
          error: budgetMessage(res.reason, { pool: res.pool, allocation: res.allocation }),
          reason: res.reason,
          standardAvailable: standardResearchEnabled(),
        },
        { status: 429 },
      );
    }
    if (!res.ok && res.reason === 'deep_quota') {
      await logEvent('deep_quota', { ranMode: null, details: { used: res.used } });
      return NextResponse.json(
        {
          error:
            'You\u2019ve used today\u2019s deep research runs. They reset at midnight UTC. A standard answer is still available.',
          reason: 'deep_quota',
          standardAvailable: standardResearchEnabled(),
        },
        { status: 429 },
      );
    }
    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            res.reason === 'quota'
              ? 'You have used today’s research runs. They reset at midnight UTC.'
              : 'That research run did not start. Try again in a moment.',
        },
        { status: res.reason === 'error' ? 503 : 429 },
      );
    }

    /* Nov 13 (research workspace): Research Controls, a follow-up's context and an attached
       file. Depth, quota and entitlements are settled above, first; nothing here can raise a
       limit. Controls only narrow what the plan already allows (source keys, through
       entitledSources), and a control the plan cannot honour runs with the full entitlement
       and says so. */
    const controls = sanitizeControls(body?.controls);
    const universe = Object.keys(RUNNERS);
    /* Deep mode reads every dataset; it is narrowed only when the reader chose a family. */
    const entitledSrc = entitledSources(
      universe,
      datasetsFor(access.entitlements, depth),
      SOURCE_DATASET,
    );
    const narrow = narrowDatasets(entitledSrc, universe, controls);
    const allowedSources = narrow.narrowed ? [...narrow.datasets, ...CONTEXT_SOURCES] : null;
    const controlsNotice = narrow.empty
      ? `Your plan has no ${sourceFamilyLabel(controls)} data for this question, so every available source was used.`
      : null;
    const directive = [controlsDirective(controls), preferencesDirective(body?.preferences)]
      .filter(Boolean)
      .join(' ');

    /* A follow-up: a stored parent the caller owns is the context; the client's copy is only
       re-clipped otherwise. Never conversation history. */
    let followCtx = null;
    let parentRunId = null;
    /* Whose the earlier answer is. Unknown (only the page's copy) counts as private. */
    let parentScope = null;
    let parentReasons = [];
    let parentOrgId = null;
    /* An earlier answer the caller may not build on here. Its words are not taken from the page. */
    let parentRefused = false;
    let parentQuestion = null;
    /* Sonar 6.6 QA: the parent's ticker and frozen model snapshot (see modellingFollowUp). */
    let parentTicker = null;
    let parentModel = null;
    const fu = body?.followUp && typeof body.followUp === 'object' ? body.followUp : null;
    if (fu && access.user && isUuid(fu.parentRunId)) {
      const pr = await withTimeout(
        admin
          .from('sonar_research_runs')
          .select('id, user_id, org_id, question, subject, report, attachment_name')
          .eq('id', fu.parentRunId)
          .maybeSingle(),
        1200,
        'follow-up-parent',
      );
      const parent = pr.ok ? pr.value?.data : null;
      if (
        parent &&
        parent.user_id === access.user.id &&
        runInScope(parent.org_id, access.scope.orgId) &&
        /* A reader's own private work is not carried into a council's record. */
        (parent.org_id || !access.scope.orgId || scopeOfStoredRun(parent) === 'public')
      ) {
        parentRunId = parent.id;
        parentOrgId = parent.org_id || null;
        parentScope = scopeOfStoredRun(parent);
        parentReasons = reasonsOfStoredRun(parent);
        parentQuestion = parent.question || null;
        parentTicker = parent.subject?.kind === 'company' ? parent.subject?.id || null : null;
        parentModel = parent.report?.modelSnapshot || null;
        followCtx = followUpContext({
          question: parent.question,
          headline: parent.report?.headline || null,
          summary: parent.report?.summary || parent.report?.executiveConclusion?.text || null,
          subject:
            typeof parent.subject === 'string' ? parent.subject : parent.subject?.label || null,
          ticker: parent.subject?.kind === 'company' ? parent.subject?.id || null : null,
        });
      } else parentRefused = Boolean(parent) || Boolean(access.scope.orgId);
    }
    if (parentRefused) parentScope = 'unknown';
    if (fu && !followCtx && !parentRefused) {
      const clientCtx = fu.context && typeof fu.context === 'object' ? fu.context : {};
      followCtx = followUpContext(clientCtx);
      parentQuestion = followCtx.question || null;
      parentScope = 'unknown';
    }
    /* An attached file: its text is quoted reference material for this one run. Only its
       name is kept on the run; the contents are never stored or logged. */
    const att = body?.attachment && typeof body.attachment === 'object' ? body.attachment : null;
    const attachName =
      att && typeof att.name === 'string' ? att.name.replace(/[\r\n]+/g, ' ').slice(0, 120) : null;
    const attachText = att && typeof att.text === 'string' ? att.text : '';
    const attachment = attachName && attachText ? attachmentBlock(attachName, attachText) : '';
    const preamble = [
      followCtx?.question ? followUpPreamble(followCtx) : '',
      attachment
        ? `${attachment}\nCite anything taken from it as "the attached file", never as a published source, and never count it among the sources.`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    /* Sonar for organizations: fund fit and challenge runs (deep, org only). */
    const orgId = access.scope?.orgId || null;
    /* Read here, while the request is still open: the answer is stored after it has been sent. */
    const madeIn = access.user ? MADE_IN[requestContext()] : null;
    let fund = null;
    let challenge = null;
    let runQuery = query;
    if (deepMode && orgId && body?.challenge?.reportId) {
      const target = await withTimeout(
        loadChallengeTarget(admin, String(body.challenge.reportId), access.user.id, orgId),
        1500,
        'challenge',
      );
      const t = target.ok ? target.value : null;
      if (!t) {
        await withTimeout(failPing(admin, res), 800, 'ledger-fail');
        return NextResponse.json(
          { error: 'That report cannot be challenged from here. Nothing was spent.' },
          { status: 404 },
        );
      }
      challenge = { claim: t.claim, reportId: t.id };
      runQuery = t.question;
      if (t.kind === 'fund_fit' || isFundFitQuestion(runQuery)) {
        const f = await withTimeout(loadFundContext(admin, orgId), 1500, 'fund');
        fund = f.ok ? f.value : null;
      }
    } else if (deepMode && orgId && (body?.fundFit === true || isFundFitQuestion(query))) {
      const f = await withTimeout(loadFundContext(admin, orgId), 1500, 'fund');
      fund = f.ok ? f.value : null;
    }

    const f = body?.force;
    const force =
      f && FORCE_KINDS.has(f.kind) && typeof f.id === 'string' && f.id.length <= 60
        ? {
            kind: f.kind,
            id: f.id,
            label: typeof f.label === 'string' ? f.label.slice(0, 80) : f.id,
            surface: typeof f.surface === 'string' ? f.surface.slice(0, 60) : null,
          }
        : null;

    /* Dec 27 2026: a question about the caller's own portfolio. The page sends which portfolio,
       benchmark and period are selected (never a value or an id); the figures are read below
       for this user only. The answer is calculated first; a model may then interpret it, and
       only sentences whose figures match the calculation are shown. The previous
       portfolio answer resolves "this position" and counts only if the caller owns it. */
    const pageCtx = cleanPageContext(body?.pageContext);
    /* Dec 27 2026: a suggested question arrives in the words the reader clicked, with the
       company or country the page had selected beside it (companion/suggested-context.js). */
    runQuery = suggestedCheck.query === query ? runQuery : suggestedCheck.query;
    let previousPortfolio = null;
    if (!fund && !challenge && access.user && (pageCtx?.previousRunId || parentRunId)) {
      const pv = await withTimeout(
        readPreviousPortfolio(
          admin,
          access.user.id,
          pageCtx?.previousRunId || parentRunId,
          access.scope.orgId,
        ),
        1200,
        'portfolio-previous',
      );
      previousPortfolio = pv.ok ? pv.value : null;
    }
    const portfolioAsk =
      fund || challenge ? null : portfolioIntent(runQuery, pageCtx, previousPortfolio);
    /* Phase IV-B: which company a follow-up is about. The engine used to get "Who would replace
       him?" alone and find no company. Only the subject and the kind of question are carried;
       nothing the last answer said is. */
    let conversation = null;
    let background = '';
    if (!portfolioAsk && !fund && !challenge && !force) {
      let before = followCtx?.ticker
        ? { question: followCtx.question, ticker: followCtx.ticker, subject: followCtx.subject }
        : null;
      if (!before && access.user && pageCtx?.previousRunId) {
        const pv = await withTimeout(
          readPreviousTurn(admin, access.user.id, pageCtx.previousRunId, access.scope.orgId),
          800,
          'previous-turn',
        );
        /* A council's question is not read with a turn of the reader's own private work. */
        before = pv.ok && (!orgId || pv.value?.scope !== 'user_private') ? pv.value : null;
      }
      /* "And gold?" after a question about oil names no company. The question before it is enough to read it. */
      const earlier = before?.question || followCtx?.question || null;
      if (!before?.ticker && earlier && shockAsk(runQuery, { previous: earlier })?.followUp) {
        conversation = {
          question: runQuery,
          company: null,
          companies: [],
          carry: null,
          from: null,
          before: earlier,
        };
        if (before?.scope && !parentScope) {
          parentScope = before.scope;
          parentReasons = before.reasons;
        }
      }
      if (before?.ticker) {
        /* A company only the alias table knows is a new subject, not a follow-up. */
        const said = companiesNamed(runQuery);
        const proper = said.length ? '' : properWords(runQuery);
        if (proper) {
          const al = await withTimeout(aliasCompany(admin, proper), 400, 'alias');
          if (al.ok && al.value?.ticker)
            said.push({ ticker: al.value.ticker, name: al.value.label });
        }
        const turn = inConversation(runQuery, {
          companies: said,
          previous: before,
        });
        if (turn.from === 'previous') runQuery = turn.question;
        /* The question is read with the turn before it, so it is as private as that turn was. */
        if (turn.from === 'previous' && before.scope && !parentScope) {
          parentScope = before.scope;
          parentReasons = before.reasons;
        }
        conversation = turn;
        /* "What would that do to its valuation?": the question before, so "that" can be read.
           The answer before is not passed. */
        if (turn.from === 'previous' && before.question && !followCtx?.question)
          background = `The reader's question before this one was: "${before.question.replace(/["\n]/g, ' ').slice(0, 240)}". Use it only to understand words such as "that" or "it". It is not evidence, and nothing it supposes has been established.`;
      }
    }

    const abort = new AbortController();
    request.signal?.addEventListener?.('abort', () => abort.abort());
    const encoder = new TextEncoder();
    let settled = false;

    const stream = new ReadableStream({
      async start(controller) {
        let open = true;
        const send = (event, data) => {
          if (!open) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
          } catch {
            open = false;
          }
        };
        const beat = setInterval(() => {
          if (!open) return;
          try {
            controller.enqueue(encoder.encode(': keep-alive\n\n'));
          } catch {
            open = false;
          }
        }, 10_000);

        /* Nov 6: who ran this, so the answer knows which of its twelve sections open
           (lib/sonar/answer-sections sectionAccess). No ids, only the tier and seat. */
        send('access', {
          depth,
          planTier: Number(access.planTier) || 0,
          version: access.version || 'regular',
          guest: !access.user,
        });

        let run = null;
        let failureCat = null;
        /* An org member's run keeps the state the analyst saw, to save it. */
        let snap = !portfolioAsk ? EMPTY_RESEARCH_STATE : null;

        /* Sonar 5.0 (Nov 24 2026): a Research Composer composition runs here, as the first
           stage of this research run, so the engine receives its results as structured
           evidence and a fulfillment contract (not a pasted text block). It needs a signed-in
           reader (private EzanaQL datasets run with the reader's id). Its typed results go to
           the report at once, so they render even if the written analysis fails. */
        let composition = null;
        let publicComposition = false;
        const compIn =
          body?.composition && typeof body.composition === 'object' && !portfolioAsk
            ? body.composition
            : null;
        let compAttachments = Array.isArray(compIn?.attachments) ? compIn.attachments : [];
        let compPrimary =
          compIn?.primary && typeof compIn.primary.text === 'string'
            ? { text: compIn.primary.text.trim().slice(0, 80) }
            : null;
        /* Nov 27 2026: an institutional ownership question ("what stocks does X own that are
           most owned by investment firms") runs its ranking even when the page sent no
           composition (an older page, a guest, a quick question). It reads public filings
           only, so a guest runs it too. */
        /* Sonar 6.0 (Nov 28 2026): the canonical research intent, read once here. Equivalent
           wordings get the same intent; the embedding stage only fills an ownership measure
           the question left unstated (bounded, and skipped for every other question). */
        /* Sonar 6.1: a short follow-up that only swaps the entity or the ranking method
           inherits the rest of the parent question's intent (followUpIntent). */
        const fuIntent = parentQuestion
          ? followUpIntent(
              String(runQuery || '').slice(0, 600),
              String(parentQuestion).slice(0, 600),
            )
          : null;
        const intentQuery =
          fuIntent && fuIntent.change !== 'none'
            ? fuIntent.question.slice(0, 600)
            : String(runQuery || '').slice(0, 600);
        let canonical =
          fuIntent && fuIntent.change !== 'none' ? fuIntent.intent : canonicalIntent(intentQuery);
        const measureOverride = canonical.measure_source === 'follow_up' ? canonical.measure : null;
        let reusedFrom = null;
        let semMeasure = null;
        if (
          canonical.family === 'institutional_ownership' &&
          canonical.measure_source === 'default'
        ) {
          const cands = await nearestExemplars(intentQuery, INTENT_EXEMPLARS, {
            embed: (t) =>
              import('@/lib/rag/embed-cached')
                .then((m) => m.embedViaSupabaseCached(t))
                .catch(() => null),
            timeoutMs: 500,
          }).catch(() => null);
          semMeasure = semanticMeasure(cands);
          if (semMeasure)
            canonical = canonicalIntent(intentQuery, {
              semanticMeasure: semMeasure,
              measureOverride,
            });
        }
        if (canonical.unsupported && !portfolioAsk)
          send('notice', { message: canonical.unsupported });
        /* Sonar 6.1: a supported ownership ranking is a required task. When the page sent
           no composition, or one without the ranking (an older page), the server adds it,
           unless the reader removed it in the composer. */
        const dismissedCaps = Array.isArray(compIn?.dismissed) ? compIn.dismissed.map(String) : [];
        const needsOwnership =
          canonical.family === 'institutional_ownership' &&
          !canonical.unsupported &&
          !dismissedCaps.includes(OWNERSHIP_CAPABILITY) &&
          !compAttachments.some((a) => a?.capability === OWNERSHIP_CAPABILITY);
        /* Sonar 6.2: a screen, a company comparison or a government-dependence question
           runs its calculation (registry.js PUBLIC_ANALYTICS) unless the reader removed it. */
        const ANALYTIC_FAMILIES = {
          multi_stage_screen: 'financial-screen',
          company_comparison: 'company-comparison',
          government_contract_dependency: 'government-dependence',
        };
        const analyticCap =
          canonical.unsupported || eventScreenAsk(intentQuery)
            ? null
            : ANALYTIC_FAMILIES[canonical.family] ||
              (macroAttachment(intentQuery, canonical) ? 'macro-indicators' : null);
        const needsAnalytic =
          analyticCap &&
          !dismissedCaps.includes(analyticCap) &&
          !compAttachments.some((a) => a?.capability === analyticCap);
        if (!portfolioAsk && (!compAttachments.length || needsOwnership || needsAnalytic)) {
          const inferred = inferComposition(intentQuery, {
            semanticMeasure: semMeasure,
            measureOverride,
          });
          if (needsAnalytic) {
            const extra = inferred.attachments.filter((a) => a.capability === analyticCap);
            if (extra.length) {
              compAttachments = [...compAttachments, ...extra];
              if (extra[0].subject?.text)
                compPrimary = compPrimary || { text: String(extra[0].subject.text).slice(0, 80) };
            }
          }
          const own = inferred.attachments.filter((a) => a.capability === OWNERSHIP_CAPABILITY);
          if (own.length && inferred.subject && !inferred.relation) {
            compAttachments = [...compAttachments, ...own];
            compPrimary = compPrimary || { text: String(inferred.subject).slice(0, 80) };
          }
        }
        /* Plan datasets: an analytics attachment reads only what the plan includes (deep
           mode reads every dataset, as the engine does). Never run past an entitlement. */
        const allowed = datasetsFor(access.entitlements, depth);
        const entitled = allowed ? new Set(allowed) : null;
        if (entitled) {
          const locked = compAttachments.filter(
            (a) =>
              PUBLIC_ANALYTICS.has(a?.capability) &&
              analyticsDatasets(a).some((d) => !entitled.has(d)),
          );
          if (locked.length) {
            compAttachments = compAttachments.filter((a) => !locked.includes(a));
            send('notice', {
              message: `The ${locked
                .map((a) => String(a.capability).replace(/-/g, ' '))
                .join(' and ')} reads data your plan does not include, so it did not run.`,
            });
          }
        }
        const publicOnly =
          compAttachments.length > 0 &&
          compAttachments.every(
            (a) =>
              a?.kind === 'analysis' &&
              (a.capability === OWNERSHIP_CAPABILITY || PUBLIC_ANALYTICS.has(a.capability)),
          );
        publicComposition = publicOnly;
        if (compAttachments.length) {
          if (!access.user && !publicOnly) {
            send('notice', {
              message:
                'Sign in to run the attached analyses. This answer uses ordinary research only.',
            });
          } else {
            send('stage', { stage: 'composing' });
            const cap = deepMode ? 45_000 : 20_000;
            /* Sonar 6.1: safe reuse of a completed public computation (result-reuse.js).
               The holder is resolved first, so the key carries a verified id; the data
               epoch is read live, so a new disclosure or filing means a fresh compute. */
            let reuse = null;
            let resolvedHolder = null;
            if (
              canonical.family === 'institutional_ownership' &&
              !canonical.unsupported &&
              canonical.primary_entity?.text
            ) {
              /* Candidates (a lower-case surname, a possessive without its apostrophe) are
                 tried in order; a lower-case one counts only as a member of Congress. */
              const pe = canonical.primary_entity;
              let resolved = { ok: false };
              for (const text of (pe.alternates || [pe.text]).slice(0, 3)) {
                const r = await withTimeout(resolveSubject(text, admin), 3_000, 'resolve');
                const v = r.ok ? r.value : null;
                if (
                  v?.id &&
                  v.kind !== 'unresolved' &&
                  (pe.status !== 'candidate' || /[A-Z]/.test(text) || v.kind === 'politician')
                ) {
                  resolved = r;
                  break;
                }
              }
              if (!resolved.ok && pe.status === 'candidate') {
                /* No verified holder: the ranking is not run on a guess. */
                compAttachments = compAttachments.filter(
                  (a) => !(a?.capability === OWNERSHIP_CAPABILITY && a?.origin !== 'manual'),
                );
                send('notice', {
                  message: `Sonar could not identify "${pe.text}" as a member of Congress or a 13F filer, so the institutional ownership ranking did not run. Try the full name.`,
                });
              }
              /* An institution name that matched several close filers is not a verified
                 identity: no reuse (the composition still runs and reports the candidates). */
              if (resolved.ok && resolved.value?.id && !resolved.value.candidates) {
                resolvedHolder = resolved.value;
                compPrimary = { text: resolved.value.text };
                canonical = withResolution(canonical, resolved.value);
                const elig = reuseEligibility({
                  intent: canonical,
                  attachments: compAttachments,
                  orgId,
                  question: intentQuery,
                });
                if (elig.ok) {
                  const epoch = await withTimeout(
                    ownershipDataEpoch(admin, resolved.value),
                    2_500,
                    'epoch',
                  );
                  if (epoch.ok && epoch.value) {
                    if (!hasCacheClient()) setCacheClient(() => admin);
                    const key = reuseKey({
                      intent: canonical,
                      attachments: compAttachments,
                      epoch: epoch.value,
                      access: access.user ? 'member' : 'guest',
                    });
                    const sig = planSignature(canonical).id;
                    const hit = validEntry(await cacheGet(key).catch(() => undefined), {
                      signature: sig,
                    });
                    reuse = { key, signature: sig, hit };
                  }
                }
              }
            }
            const comp = !compAttachments.length
              ? null
              : reuse?.hit
                ? { ok: true, value: reuse.hit.composition }
                : await withTimeout(
                    runResearchComposition(
                      {
                        question: String(runQuery || '').slice(0, 600),
                        primary: compPrimary,
                        attachments: compAttachments.slice(0, 8),
                        userId: access.user?.id || null,
                        resolvedPrimary: resolvedHolder,
                        /* Sonar 6.2: steps still running at the deadline are cut and the
                           finished ones kept, inside the outer cap. */
                        deadlineAt: Date.now() + cap - 1_500,
                      },
                      admin,
                    ),
                    cap,
                    'composition',
                  );
            if (reuse?.hit) {
              reusedFrom = reuse.hit.computedAt;
              send('notice', {
                message: `Sonar reused the ownership calculation it completed at ${reuse.hit.computedAt.slice(11, 16)} UTC on the same data: no new disclosures or 13F filings have arrived since.`,
              });
            }
            if (comp?.ok) {
              composition = comp.value;
              /* Sonar 6.3: the 13F mode for readers whose plan lacks the dataset
                 (ownership-preview.js). 'full' (the default) changes nothing. */
              {
                const gate = applyOwnershipAccess(composition, {
                  entitlements: datasetsFor(access.entitlements, depth)
                    ? access.entitlements
                    : null,
                  mode: unentitledOwnershipMode(),
                });
                composition = gate.composition;
                if (gate.notice) send('notice', { message: gate.notice });
              }
              canonical = withResolution(canonical, composition.subject);
              const payload = clientComposition(composition, fulfillmentContract(composition));
              payload.intent = {
                version: canonical.intent_version,
                signature: planSignature(canonical).id,
                family: canonical.family,
                reportFamily: canonical.report_family,
                paraphrase: canonical.canonical_paraphrase,
                defaults: canonical.inferred_defaults.map((d) => d.why),
                ambiguities: canonical.ambiguities.map((d) => d.question),
              };
              payload.intent.reusedFrom = reusedFrom;
              const met = intentFulfillment(canonical, payload);
              if (reuse && !reuse.hit && met.met) {
                const entry = reuseEntry({
                  composition,
                  fulfilled: met.met,
                  signature: reuse.signature,
                });
                if (entry) cacheSet(reuse.key, entry, REUSE_TTL_SECONDS).catch(() => {});
              }
              if (met.required && !met.met)
                send('notice', {
                  message: `The requested ranking is incomplete: ${met.checks
                    .filter((c) => !c.ok)
                    .map((c) => c.label.toLowerCase())
                    .join('; ')} did not succeed.`,
                });
              send('composition', payload);
              if (snap) snap = reduceEvent(snap, ['composition', payload]);
            } else if (comp) {
              const payload = {
                version: 5,
                fulfillment: {
                  state: 'failed',
                  label: 'Failed',
                  objectives: [
                    {
                      id: 'composition',
                      label: 'Run the configured analyses',
                      status: 'failed',
                      detail: 'They did not finish within the time limit.',
                    },
                  ],
                },
                sets: [],
                analyses: [],
                failures: [
                  {
                    key: 'composition',
                    title: 'Research Composer',
                    failed: 'The configured analyses did not finish within the time limit.',
                  },
                ],
              };
              send('composition', payload);
              if (snap) snap = reduceEvent(snap, ['composition', payload]);
            }
          }
        }
        if (controlsNotice && !portfolioAsk) {
          send('notice', { message: controlsNotice });
          if (snap) snap = reduceEvent(snap, ['notice', { message: controlsNotice }]);
        }
        /* Who and what the shared count of model calls records these under (model-ledger.js). */
        const collectForRun = (fn) =>
          withModelContext(
            {
              userId: access.user?.id || null,
              orgId: access.scope?.orgId || null,
              runId,
              runTry,
              purpose: 'research',
              exempt: quotaExempt,
            },
            () => collectUsage(fn),
          );
        try {
          /* Nov 28 2026: the model routing is chosen here (staff canary needs the user), and
             every model call is collected for per-role cost and outcome telemetry. */
          if (portfolioAsk) {
            send('plan', {
              runId,
              spec: {
                question: runQuery,
                depth: 'standard',
                subject: { kind: 'portfolio', label: 'Portfolio' },
              },
            });
            const made = await collectForRun(() =>
              runPortfolioResearch({
                question: runQuery,
                intent: portfolioAsk,
                access,
                admin,
                /* Only when the last answer was about the same portfolio. */
                previous:
                  previousPortfolio?.portfolio?.source === portfolioAsk.source ||
                  !portfolioAsk.source
                    ? previousPortfolio
                    : null,
                modelRouting: routingForRun({
                  userId: access.user?.id || null,
                  isStaff: canaryStaff,
                  env: process.env,
                }),
                runId,
                emit: send,
                style: portfolioDirective(body?.preferences),
              }),
            );
            run = made.result;
            if (made.calls.length && run?.researchMetadata)
              run.researchMetadata.modelUsage = compactUsage(made.calls);
            const { portfolio, ...rest } = run;
            send('panel', { source: 'portfolio', layout: { portfolio } });
            send('findings', {
              report: {
                executiveConclusion: run.executiveConclusion,
                keyFindings: [],
                analysis: [],
                limitations: run.limitations,
                headline: run.headline,
              },
              brief: null,
            });
            send('report', rest);
          }
          const modelRouting = routingForRun({
            userId: access.user?.id || null,
            isStaff: canaryStaff,
            env: process.env,
          });
          const collected = portfolioAsk
            ? { result: run, calls: [] }
            : await collectForRun(() =>
                runResearch(runQuery, {
                  admin,
                  runId,
                  depth,
                  modelRouting,
                  /* A composed run starts the engine's budget after the composition, so its
               writer is not left the remainder (still inside the function's cap). */
                  deadlineAt: Math.min(
                    (composition ? Date.now() : startedAt) + DEPTH_PROFILES[depth].budgetMs,
                    startedAt + (maxDuration - 6) * 1000,
                  ),
                  /* Deep mode reads every dataset, as a quick ping does for anyone. */
                  entitledDatasets: datasetsFor(access.entitlements, depth),
                  /* Nov 13: Research Controls and a follow-up's background (see above). */
                  allowedSources,
                  directive,
                  preamble: [preamble, background].filter(Boolean).join('\n\n'),
                  conversation,
                  /* Sonar 6.6 QA: an assumption-change follow-up ("change WACC to 10%") on a
                 stored parent reruns the parent's model; deterministic, no model call. */
                  modellingFollowUp:
                    parentTicker &&
                    !parseAssumptionChanges(runQuery).unrecognized &&
                    !isCompanyScreenText(runQuery)
                      ? { ticker: parentTicker, previousModel: parentModel }
                      : null,
                  runMeta: {
                    controls: isDefaultControls(controls) ? null : controls,
                    followUpTo: parentQuestion,
                    parentRunId,
                    attachmentName: attachment ? attachName : null,
                    canonicalIntent: { ...intentTelemetry(canonical), reusedFrom },
                  },
                  /* A standard run whose real plan leaves out evidence the question
               asked for says so right after the plan (never escalates). */
                  emit: (event, data) => {
                    send(event, data);
                    if (snap) snap = reduceEvent(snap, [event, data]);
                    if (event === 'plan' && standardMode && mode?.requestedFamilies?.length) {
                      const cov = coverageFromPlan(data?.plan, mode.requestedFamilies);
                      if (cov.incomplete) {
                        send('coverage', { ...cov, goDeeper: 'deep' });
                        if (snap)
                          snap = reduceEvent(snap, ['coverage', { ...cov, goDeeper: 'deep' }]);
                      }
                    }
                  },
                  signal: abort.signal,
                  scope: { ...access.scope, tester: canaryStaff },
                  noCorrect: body?.noCorrect === true,
                  force,
                  fund,
                  challenge,
                  composition,
                }),
              );
          run = collected.result;
          if (run?.researchMetadata && !portfolioAsk)
            run.researchMetadata.modelUsage = compactUsage(collected.calls);
        } catch (e) {
          /* Sonar 6.5.1: an internal failure category (provider entitlement, dataset,
             timeout, dependency, invalid output, unexpected), never the provider's text. */
          failureCat = failureCategory(e);
          /* Sonar 6.4: the message and the first frame, so a failure can be located (a
             TypeError on rate questions recurred since Nov 8 with nothing to go on). */
          console.error(
            '[sonar/research] run failed',
            failureCat,
            e?.name,
            String(e?.message || '').slice(0, 200),
            String(e?.stack || '')
              .split('\n')
              .slice(1, 3)
              .join(' | ')
              .slice(0, 300),
          );
        }

        const answered = portfolioAsk
          ? Boolean(run?.answered)
          : Boolean(run && (run.executiveConclusion || run.keyFindings?.length));
        /* Asking which portfolio, or saying there is none, is an answer that costs nothing. */
        const portfolioNote = Boolean(portfolioAsk && run && !run.answered && !isGuest);
        if (!answered && !failureCat)
          failureCat = abort.signal.aborted
            ? 'timeout'
            : run?.writerFailure
              ? 'invalid_output'
              : 'unexpected';
        /* A newer execution may have this submission by now. Then this one charges nothing, remembers
           nothing and ends nothing: the newer one does. */
        const held = requestId ? await holdsSubmission(runId, runTry) : true;
        const superseded = held === false;
        /* Charge exactly once: complete on an answer, release otherwise. */
        if (!settled) {
          settled = true;
          /* A question back to the reader read nothing, so it is given back to them. */
          if (answered && !run.clarification && !run.notAnswered && !superseded) {
            await withTimeout(
              Promise.all([
                completePing(admin, res, {
                  classification: run.researchScope?.domains?.[0]?.id || null,
                  datasets_searched: run.methodology?.plan?.tasks?.map((t) => t.source) || [],
                  grounded: true,
                }),
                /* Standard and deep runs: the mode and the route's total
                   time, for the estimate. Skipped quietly if the columns
                   are missing. */
                deepMode || standardMode
                  ? annotatePing(admin, res, {
                      mode: deepMode ? 'deep' : 'standard',
                      durationMs: Date.now() - startedAt,
                    })
                  : null,
              ]),
              800,
              'ledger',
            );
          } else {
            await withTimeout(failPing(admin, res), 800, 'ledger-fail');
          }
        }
        /* A council's run keeps its full state; every signed-in reader's run keeps its dashboard. */
        const snapshot = answered && snap && orgId ? snapshotFromState(snap) : null;
        const dashboard =
          answered && snap && !isGuest ? storedDashboardOf(snap, run.researchQuestion) : null;
        let saved = false;
        /* A question about the reader's own portfolio that follows a council answer belongs to both:
           it is shown, and kept by neither. */
        const crossing = Boolean(portfolioAsk && parentOrgId && !run?.orgId);
        if (run && !crossing && !superseded && !(portfolioAsk && !answered)) {
          /* A council member's personal portfolio is never filed under the council. */
          const filedUnder = portfolioAsk ? run.orgId || null : orgId;
          const madeFrom = {
            orgId: filedUnder,
            attachment: Boolean(attachment),
            parentScope,
            parentReasons,
            publicComposition,
            context: madeIn,
          };
          run.dataScope = classifyRun(run, madeFrom);
          /* A guest's ping goes back only for a run on record as failed (research/refund). */
          const status =
            answered && !(run.notAnswered && isGuest)
              ? run.researchMetadata?.partial
                ? 'partial'
                : 'complete'
              : 'failed';
          closeRecord(run.methodology?.plan?.outcome?.record, {
            scope: run.dataScope.scope,
            status,
            dashboard,
            ms: Date.now() - startedAt,
          });
          const tele = await withTimeout(
            Promise.all([
              recordRun(admin, run, {
                queryId: res.id || null,
                userId: access.user?.id || null,
                ipHash: isGuest ? ipHash : null,
                status,
                orgId: filedUnder,
                snapshot,
                dashboard,
                controls,
                parentRunId,
                attachmentName: attachment ? attachName : null,
                execution: requestId ? runTry : null,
              }),
              /* Shared memory holds public evidence of public runs only (data-scope.js). */
              answered && held ? rememberRun(admin, run, madeFrom) : null,
            ]),
            snapshot ? 4000 : 1500,
            'telemetry',
          );
          saved = Boolean(snapshot && tele.ok && tele.value?.[0]?.snapshotStored);
        }
        if (answered || portfolioNote) {
          send('done', {
            runId,
            remaining: isGuest ? Math.max(0, GUEST_LIMIT - used - (run.notAnswered ? 0 : 1)) : null,
            /* Nothing was found out, so nothing is charged. */
            ...(run.notAnswered && isGuest ? { refund: refundToken(runId, used) } : {}),
            disclaimer: DISCLAIMER,
            org: saved ? { canSave: true, runId, challengeOf: challenge?.reportId || null } : null,
          });
        } else {
          send('error', {
            runId,
            message: abort.signal.aborted
              ? 'Research cancelled. Nothing was spent.'
              : portfolioAsk && run && isGuest
                ? `${run.headline}.`
                : 'That research run did not complete. Nothing was spent.',
            category: failureCat,
            refund: isGuest ? refundToken(runId, used) : null,
          });
        }
        /* Cut off or failed: the same submission may be sent again (model-ledger.js). */
        if (requestId && !superseded)
          await endSubmission(runId, answered || portfolioNote ? 'done' : 'failed', runTry);
        clearInterval(beat);
        open = false;
        try {
          controller.close();
        } catch {
          /* already closed by the client */
        }
      },
      cancel() {
        abort.abort();
      },
    });

    const headers = {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Research-Run': runId,
    };
    /* A guest's count goes up when the run starts; a failed run's refund
       token puts it back (POST /api/sonar/research/refund). */
    /* A released standard research run had already bumped the cookie when
       it started; the deep run that superseded it takes that place. */
    const supersededCounted =
      superseded.released && String(superseded.version || '').startsWith('research:');
    if (isGuest) headers['Set-Cookie'] = guestCookieHeader(used + (supersededCounted ? 0 : 1));
    return new Response(stream, { status: 200, headers });
  },
  { requireAuth: false, strict: true },
);

/**
 * The report a challenge run tests: readable by the caller (the same rule
 * as RLS, lib/org-sonar/reports.js canReadReport), in the caller's org.
 * Returns { id, kind, question, claim } or null.
 */
async function loadChallengeTarget(admin, reportId, userId, orgId) {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) return null;
  const [{ data: report }, { data: viewer }] = await Promise.all([
    admin
      .from('org_sonar_reports')
      .select(
        'id, org_id, author_id, team_id, visibility, shared_with, status, kind, question, summary',
      )
      .eq('id', reportId)
      .maybeSingle(),
    admin
      .from('org_members')
      .select('user_id, org_id, role, team_id, is_active')
      .eq('user_id', userId)
      .eq('org_id', orgId)
      .eq('is_active', true)
      .maybeSingle(),
  ]);
  if (!report || !viewer || !canReadReport(report, viewer)) return null;
  if (report.kind === 'challenge') return null;
  const claim = String(report.summary?.conclusion || '').trim();
  const question = String(report.question || report.summary?.question || '').trim();
  if (!claim || question.length < 2) return null;
  return { id: report.id, kind: report.kind, question: question.slice(0, 600), claim };
}

/* No em dashes in anything this route returns (src/lib/text/em-dash.js). */
export const POST = withNoEmDash(POST_HANDLER);

/* Per-run model telemetry kept with the run (sonar_research_runs.plan.models): cost and
   tokens by role and model, timeouts, failures and served-model mismatches. */
function compactUsage(calls) {
  const u = summarizeUsage(calls || []);
  return {
    usd: u.total.usd,
    inputTokens: u.total.inputTokens,
    outputTokens: u.total.outputTokens,
    calls: u.total.calls,
    byRole: Object.fromEntries(
      Object.entries(u.byLeg).map(([k, v]) => [
        k,
        { calls: v.calls, usd: v.usd, outputTokens: v.outputTokens, ms: v.ms },
      ]),
    ),
    byModel: Object.fromEntries(
      Object.entries(u.byModel).map(([k, v]) => [k, { calls: v.calls, usd: v.usd }]),
    ),
    failures: u.failures,
    timeouts: u.timeouts,
    modelMismatches: u.modelMismatches,
  };
}
