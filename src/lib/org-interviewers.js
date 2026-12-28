/**
 * Who may read and score which applicant. SERVER ONLY.
 *
 * Recruiting managers (executives and portfolio managers) see every applicant of their council.
 * Anyone else sees only the applicants a manager assigned to them (org_applicant_interviewers,
 * SQL 6), and only through these routes: the raw row holds the name that blind screening hides,
 * so the database never gives it to an interviewer directly. An interviewer never gets the
 * applicant's email.
 */
import { getAdminClient } from '@/lib/supabase';
import { MANAGER_ROLES } from './org-ats';

const MISSING = ['42P01', 'PGRST205'];
export const isRecruiter = (member) => MANAGER_ROLES.includes(member?.role);

/** Applicant ids assigned to this member. None when the table is not there yet. */
export async function assignedApplicantIds(member, admin = getAdminClient()) {
  const { data, error } = await admin
    .from('org_applicant_interviewers')
    .select('applicant_id')
    .eq('org_id', member.org_id)
    .eq('member_id', member.id);
  if (error) {
    if (MISSING.includes(error.code)) return [];
    throw new Error(error.message);
  }
  return (data || []).map((r) => r.applicant_id);
}

/**
 * The client and rows this member may work with, or null for one applicant they may not open.
 * @returns {Promise<{ db: object, ids: string[]|null }>} ids null = every applicant of the council
 */
export async function applicantScope(supabase, member) {
  if (isRecruiter(member)) return { db: supabase, ids: null };
  const admin = getAdminClient();
  return { db: admin, ids: await assignedApplicantIds(member, admin) };
}

export const mayOpenApplicant = (scope, id) => scope.ids === null || scope.ids.includes(id);
