/**
 * The reader's last portfolio answer, for a follow-up. SERVER ONLY.
 *
 * The run id comes from the browser, so it proves nothing: the row must also belong to the
 * signed-in reader. The stored answer carries the strategies, funds and goals that were shown,
 * which is how "these strategies" means exactly those.
 */

/** @returns {Promise<object|null>} null when there is none, or it is not this reader's */
export async function readPreviousPortfolio(admin, userId, runId, orgId = null) {
  if (!userId || !runId) return null;
  const { data } = await admin
    .from('sonar_research_runs')
    .select('user_id, org_id, report')
    .eq('id', runId)
    .eq('user_id', userId)
    .maybeSingle();
  /* A council's answer is not carried into Personal, or into another council. */
  if (data?.org_id && data.org_id !== orgId) return null;
  return fromReport(data?.report);
}

/** What the next question needs from a stored answer. */
export function fromReport(report) {
  const p = report?.portfolio;
  if (!p?.context) return null;
  return {
    portfolio: p.context,
    focus: p.focus || null,
    strategies: p.strategies || [],
    objectives: p.objectives || null,
    bookKey: p.bookKey || null,
  };
}
