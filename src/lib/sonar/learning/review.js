/**
 * The daily review (Phase VIII, Dec 29 2026). SERVER ONLY.
 *
 * Reads the plan of recent personal runs on public data, counts recurring weaknesses, and records them. It reads
 * no question and no answer. Who ran each is read for one purpose, so that one person counts once a day for a
 * pattern, and is turned into a key made for this run of the review and kept nowhere.
 *
 * The key is new every day, so two reviews cannot be joined by it. They do not have to be: each review counts the last
 * REVIEW_DAYS days again from the stored runs and replaces the figures of the day before (docs/security/sql/21), so a run
 * is counted once however often the review happens. What is given up: a pattern older than the window is forgotten, and
 * one person who is signed in on one day and not on another counts as two. Keeping people apart for longer would need a
 * lasting identifier, and this review keeps none.
 */
import { createHash, randomBytes } from 'node:crypto';
import { MATCH_VERSION, descriptionsKey } from '@/lib/sonar/semantic/capability-match';
import { learningCandidates } from './candidates.js';
import { OUTCOME_RECORD_VERSION } from './outcome-record.js';
import { proposals } from './propose.js';

export const REVIEW_DAYS = 30;
const MOST = 2000;
const PAGE = 500;

export async function readRunsForReview(admin, { days = REVIEW_DAYS, now = new Date() } = {}) {
  const since = new Date(now.getTime() - days * 864e5).toISOString();
  const salt = randomBytes(16).toString('hex');
  const key = (v) => createHash('sha256').update(`${salt}|${v}`).digest('hex').slice(0, 16);
  const out = [];
  for (let at = 0; at < MOST; at += PAGE) {
    const { data, error } = await admin
      .from('sonar_research_runs')
      .select(
        'plan, depth, org_id, attachment_name, created_at, user_id, ip_hash, scope:report->dataScope->>scope',
      )
      .is('org_id', null)
      .is('attachment_name', null)
      .eq('report->dataScope->>scope', 'public')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const { user_id: u, ip_hash: ip, created_at: day, ...r } of data || [])
      out.push({ ...r, reader: u || ip ? key(u || ip) : 'unknown', day: String(day).slice(0, 10) });
    if ((data || []).length < PAGE) break;
  }
  return out;
}

/** What is in force, so a candidate says against which version it was seen. */
export const versionsInForce = () => ({
  record: OUTCOME_RECORD_VERSION,
  reading: MATCH_VERSION,
  descriptions: descriptionsKey(),
});

export async function reviewLearning(admin, { now = new Date() } = {}) {
  const runs = await readRunsForReview(admin, { now });
  /* From two runs a pattern is written down as observed. It is a candidate from LEAST (propose.js). */
  const patterns = learningCandidates(runs, { min: 2 });
  const rows = proposals(patterns, { now, versions: versionsInForce() });
  return {
    /* Whether everything in the window was read, or only the newest part of it. */
    whole: runs.length < MOST,
    runs: runs.length,
    readers: new Set(runs.map((r) => r.reader)).size,
    rows,
  };
}
