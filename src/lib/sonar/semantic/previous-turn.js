/**
 * The turn before, read from the caller's own stored run (Phase IV-B, Dec 27 2026).
 *
 * Only what the question was about: its words and its company. The answer's text is not read, so
 * nothing Sonar wrote earlier can reach the next run as if it were a fact. A run of another
 * user, or of another organization than the active one, is not found.
 *
 * SERVER ONLY.
 */
import { runInScope } from '@/lib/app-context/server';
import { reasonsOfStoredRun, scopeOfStoredRun } from '../data-scope';

/** @returns {Promise<{ question, ticker, subject, scope, reasons }|null>} */
export async function readPreviousTurn(admin, userId, runId, orgId = null) {
  if (!admin || !userId || !runId) return null;
  const { data, error } = await admin
    .from('sonar_research_runs')
    .select('user_id, org_id, question, subject, attachment_name, label:report->dataScope')
    .eq('id', runId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data || data.user_id !== userId || !runInScope(data.org_id, orgId)) return null;
  const s = data.subject;
  const labelled = { ...data, report: { dataScope: data.label } };
  return {
    /* Whose the turn before was: a question read with it is as private as it was. */
    scope: scopeOfStoredRun(labelled),
    reasons: reasonsOfStoredRun(labelled),
    question: String(data.question || '').slice(0, 300),
    ticker: s?.kind === 'company' ? String(s.id || '').toUpperCase() || null : null,
    subject: s?.kind === 'company' ? s.label || null : null,
  };
}
