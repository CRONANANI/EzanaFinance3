import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { SNAPSHOT, EVALUATIONS } from '@/lib/sonar/learning/snapshot.generated';
import { UNIVERSAL_PRINCIPLES } from '@/lib/sonar/learning/principles';
import { learningEnabled, learningBoostsEnabled } from '@/lib/sonar/learning/apply';
import { QUALITY_EVALUATOR_VERSION } from '@/lib/sonar/learning/quality';
import { readQuestionEvents } from '@/lib/sonar/companion/question-events';
import { questionDiagnostics } from '@/lib/sonar/companion/question-usefulness';
import { SIGNALS, SIGNALS_VERSION } from '@/lib/sonar/companion/research-signals';
import { SIGNAL_SEMANTICS } from '@/lib/sonar/companion/signal-semantics';
import { CONTRACTS_VERSION, contractFor } from '@/lib/sonar/capabilities/contracts';
import { RANKING, RANKING_VERSION } from '@/lib/sonar/companion/question-ranking';
import { CATEGORIES, learningCandidates } from '@/lib/sonar/learning/candidates';
import { governanceView } from '@/lib/sonar/learning/governance';
import { cleanMove } from '@/lib/sonar/learning/moves';
import { cleanAuthored } from '@/lib/sonar/learning/author';
import { cleanReview } from '@/lib/sonar/learning/feedback-review';
import { versionsInForce } from '@/lib/sonar/learning/review';
import { resetReleases } from '@/lib/sonar/learning/releases';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Sonar Continuous Learning Engine, admin view. Shows the active snapshot (what
 * research runs actually use), the committed gate results, the registry tables when they
 * exist, and how many recent runs carried lessons. A lesson's content changes only through a
 * reviewed artifact commit (sonar-learning/README.md).
 *
 *   POST { kind: 'candidate', id, to, reason, evaluation? }   one step of a candidate
 *        { kind: 'release', id, version, to, reason }         whether a reviewed lesson may run
 *        { kind: 'authored', weakness, about, change, risk, basis, reference, reason }   a new candidate
 *        { kind: 'feedback', id, to, reason }                 what one piece of feedback turned out to be
 *
 * Each step names its reviewer and reason, is allowed from the state before it, and is written to
 * the append-only audit by the database (docs/security/sql/21 and 22). Feedback is sorted without its question, its
 * reader or the reader's words.
 */
export const GET = withAdmin('sonar.learning', async () => {
  const admin = getAdminClient();
  const registry = {};
  for (const t of [
    'sonar_learning_events',
    'sonar_learning_lessons',
    'sonar_learning_evaluations',
    'sonar_learning_audit',
  ]) {
    const { count, error } = await admin.from(t).select('*', { count: 'exact', head: true });
    registry[t] = error ? null : count;
  }
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { count: runs } = await admin
    .from('sonar_research_runs')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', since);
  const { count: withLearning } = await admin
    .from('sonar_research_runs')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', since)
    .not('plan->learning', 'is', null);

  /* Recurring weaknesses (Phase V): personal runs made from public data only, and only the ids on
     the plan. No question, answer, reader or council is read. */
  const { data: outcomes } = await admin
    .from('sonar_research_runs')
    .select('plan, depth, org_id, attachment_name, scope:report->dataScope->>scope')
    .is('org_id', null)
    .is('attachment_name', null)
    .eq('report->dataScope->>scope', 'public')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(400);
  const weaknesses = { categories: CATEGORIES, ...learningCandidates(outcomes || []) };

  /* Suggested questions (Dec 27 2026): templates, coverage and 30 days of counts. Totals only,
     no reader and no question context. */
  const events = await readQuestionEvents().catch(() => null);
  const diagnostics = questionDiagnostics(events || []);
  const used = [...new Set(diagnostics.templates.map((t) => t.evidence))].sort();
  const questions = {
    ...diagnostics,
    contracts: {
      version: CONTRACTS_VERSION,
      list: used
        .map((id) => contractFor(id))
        .filter(Boolean)
        .map((c) => ({
          id: c.id,
          label: c.label,
          status: c.status,
          maturity: c.maturity,
          limits: c.limitations,
        })),
    },
    readable: events != null,
    ranking: { version: RANKING_VERSION, weights: RANKING.weights },
    signals: {
      version: SIGNALS_VERSION,
      list: SIGNALS.map((s) => ({
        id: s.id,
        families: s.families,
        kind: s.kind,
        method: s.method,
        shows: SIGNAL_SEMANTICS[s.id].shows,
        notShown: SIGNAL_SEMANTICS[s.id].notShown,
      })),
    },
  };

  const governance = await governanceView(admin, { outcomes: outcomes || [], weaknesses });

  return NextResponse.json({
    questions,
    governance,
    weaknesses,
    enabled: learningEnabled(),
    boosts: learningBoostsEnabled(),
    qualityVersion: QUALITY_EVALUATOR_VERSION,
    snapshot: {
      version: SNAPSHOT.version,
      lessons: SNAPSHOT.lessons.map((l) => ({
        id: l.id,
        version: l.version,
        layer: l.layer,
        title: l.title,
        principle: l.principle,
        confidence: l.confidence,
        artifact: l.provenance?.artifact,
        scenarios: l.applies?.scenarios || [],
        domains: l.applies?.domains || [],
        industries: l.applies?.industries || [],
      })),
    },
    principles: UNIVERSAL_PRINCIPLES,
    evaluations: EVALUATIONS,
    registry,
    runs30d: { total: runs ?? null, withLearning: withLearning ?? null },
  });
});

const ABSENT = new Set(['42P01', 'PGRST205', '42883', 'PGRST202']);
export const POST = withAdmin('sonar.learning.move', async (request, { user, audit }) => {
  const body = await request.json().catch(() => null);
  const admin = getAdminClient();
  if (body?.kind === 'authored' || body?.kind === 'feedback') {
    const own = body.kind === 'authored';
    const x = own ? cleanAuthored(body, { versions: versionsInForce() }) : cleanReview(body);
    if (!x.ok) return NextResponse.json({ error: x.error }, { status: 400 });
    audit.target(own ? `candidate:${x.row.id}` : `feedback:${body.id}`, {
      to: own ? 'candidate' : x.args.p_class,
    });
    const { data, error } = own
      ? await admin.rpc('sonar_learning_author', {
          p_row: x.row,
          p_actor: user.id,
          p_reason: x.reason,
        })
      : await admin.rpc('sonar_feedback_review', { ...x.args, p_actor: user.id });
    if (error)
      return NextResponse.json(
        {
          error: ABSENT.has(error.code)
            ? 'These records are not set up yet (SQL 22).'
            : error.code === '23505'
              ? 'This weakness has already been proposed for that subject.'
              : 'The step was refused or could not be saved. Reload and check its state.',
        },
        { status: ['22023', 'P0002', '23505', '23514'].includes(error.code) ? 409 : 503 },
      );
    return NextResponse.json({ state: data });
  }
  const id = String(body?.id || '');
  const read =
    body?.kind === 'release'
      ? await admin
          .from('sonar_learning_releases')
          .select('state')
          .eq('lesson_id', id)
          .eq('version', Number(body?.version) || 0)
          .maybeSingle()
      : await admin.from('sonar_learning_candidates').select('*').eq('id', id).maybeSingle();
  /* What the state is now has to be known before it is changed. */
  if (read.error)
    return NextResponse.json(
      {
        error: ABSENT.has(read.error.code)
          ? 'The lesson records are not set up yet (SQL 21).'
          : 'The current state could not be read, so nothing was changed.',
      },
      { status: 503 },
    );
  const c = cleanMove(body, {
    candidate: body?.kind === 'candidate' ? read.data : null,
    release: body?.kind === 'release' ? read.data : null,
    snapshot: SNAPSHOT,
  });
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  audit.target(`${c.args.p_kind}:${id}${c.args.p_version ? `@${c.args.p_version}` : ''}`, {
    to: c.args.p_to,
  });
  const { data, error } = await admin.rpc('sonar_learning_move', { ...c.args, p_actor: user.id });
  if (error)
    return NextResponse.json(
      { error: 'The step was refused or could not be saved. Reload and check its state.' },
      { status: error.code === '22023' || error.code === 'P0002' ? 409 : 503 },
    );
  resetReleases({ rows: null, compiled: false, at: 0, readAt: 0 });
  return NextResponse.json({ state: data });
});
