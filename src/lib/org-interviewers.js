/**
 * Who may read and score which applicant. SERVER ONLY.
 *
 * Recruiters see every applicant of their council: executives, and a portfolio manager an executive
 * gave the "Manage recruiting" right. Anyone else sees only the applicants a recruiter assigned to
 * them (org_applicant_interviewers, SQL 6). All of it goes through these routes and the server's
 * client: the raw row holds the name that blind screening hides, so the database gives it to nobody
 * directly. An interviewer never gets the applicant's email.
 */
import { getAdminClient } from '@/lib/supabase';
import { memberHasPermission } from '@/lib/org-permissions-server';
import { MANAGER_ROLES } from './org-ats';

const MISSING = ['42P01', 'PGRST205'];

/** May this member run recruiting? Read from the database every time, so a taken-back right ends now. */
export async function isRecruiter(supabase, member) {
  if (!member || !MANAGER_ROLES.includes(member.role)) return false;
  return memberHasPermission(supabase, member, 'manage_recruiting');
}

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
 * @returns {Promise<{ db: object, ids: string[]|null, recruiter: boolean }>} ids null = every
 *   applicant of the council. `db` is the server's client: always filter by the council.
 */
export async function applicantScope(supabase, member) {
  const db = getAdminClient();
  if (await isRecruiter(supabase, member)) return { db, ids: null, recruiter: true };
  return { db, ids: await assignedApplicantIds(member, db), recruiter: false };
}

export const mayOpenApplicant = (scope, id) => scope.ids === null || scope.ids.includes(id);
