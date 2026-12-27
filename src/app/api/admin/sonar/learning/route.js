import { NextResponse } from 'next/server';
import { getAdminClient, requireUser } from '@/lib/supabase';
import { isAdminUser } from '@/lib/admin-helpers';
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

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Sonar Continuous Learning Engine, admin read-only view. Shows the active snapshot (what
 * research runs actually use), the committed gate results, the registry tables when they
 * exist, and how many recent runs carried lessons. Nothing here changes a lesson: lessons
 * change only through a reviewed artifact commit (sonar-learning/README.md).
 */
export async function GET(request) {
  let user;
  try {
    ({ user } = await requireUser(request));
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isAdminUser(user)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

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

  return NextResponse.json({
    questions,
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
}
