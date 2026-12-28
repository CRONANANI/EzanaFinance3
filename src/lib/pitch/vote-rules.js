/**
 * When a pitch may be voted on and decided. The database holds the same rules for every caller,
 * the server included (docs/security/sql/6_COUNCIL_GOVERNANCE.md); these give a readable answer
 * first. Pure.
 */

/** Voting is open only in a session that is open. No meeting is not an open vote. */
export const votingOpen = (pitch, meeting) =>
  pitch?.stage === 'ic_vote' &&
  Boolean(pitch.ic_meeting_id) &&
  meeting?.id === pitch.ic_meeting_id &&
  meeting?.status === 'in_session';

/** The outcome of the ballots cast: quorum of the eligible voters, then the meeting's threshold. */
export function voteOutcome({ votes = [], eligible = 0, meeting = null }) {
  const cast = votes.filter((v) => !v.recused);
  const yes = cast.filter((v) => v.vote === 'yes').length;
  const no = cast.filter((v) => v.vote === 'no').length;
  const needed = Math.max(1, Math.ceil(((meeting?.quorum_pct ?? 50) / 100) * eligible));
  const quorumMet = cast.length >= needed;
  const majority =
    meeting?.threshold === 'supermajority' ? yes * 3 >= (yes + no) * 2 : yes * 2 > yes + no;
  return {
    yes,
    no,
    present: cast.length,
    needed,
    quorumMet,
    passed: quorumMet && yes > 0 && majority,
  };
}

/**
 * Why a decision cannot be recorded now, or null.
 * @param {'accepted'|'rejected'|'watchlist'|'deferred'} decision
 */
export function decisionBlocker(decision, { pitch, meeting, votes = [], eligible = 0 }) {
  if (pitch?.stage !== 'ic_vote')
    return decision === 'accepted' ? 'Only a committee vote approves a pitch.' : null;
  const closed = meeting?.status === 'closed';
  if (decision !== 'accepted')
    return votes.length && !closed ? 'Close the vote before deciding.' : null;
  if (!closed) return 'A pitch is approved after its vote has closed.';
  const o = voteOutcome({ votes, eligible, meeting });
  if (!o.quorumMet) return 'The vote did not reach quorum.';
  return o.passed ? null : 'The vote did not pass.';
}

/** A refusal by one of the database's own rules: a sentence to show, not a server error. */
export const ruleRefusal = (error) =>
  error &&
  (error.code === '42501' || error.code === 'P0001') &&
  !/row-level|permission denied/i.test(error.message || '')
    ? error.message
    : null;
