# How long a council's records are kept

Provisional policy, adopted by the owner on December 28, 2026. A contract, a school's own rules or the law may ask
for something else, and then that counts.

| Council               | Its records                                 | Its members                                           |
| --------------------- | ------------------------------------------- | ----------------------------------------------------- |
| Open                  | Kept                                        | Read what their role allows                           |
| Archived              | Kept for at least 24 months                 | Read nothing. Memberships and roles stay as they were |
| On legal hold         | Kept until the hold ends, whatever the date | As above                                              |
| Approved for deletion | Deleted by hand, one council at a time      | Told beforehand                                       |

**Nothing is ever deleted automatically.** When the 24 months are over, someone decides.

## What the database enforces

Every decision is one line in `council_decisions`: closed, opened, hold, hold ended, kept longer, approved, deleted.
No role can change or remove a line, the server's key included, and the lines stay after a council is gone.

- **The date** is the latest one ever recorded. Closing a council a second time never shortens it.
- **A legal hold** is on its own. It can be placed on an open council, and opening or closing one does not end it. It
  is placed and ended at `/admin/organizations`, with a reason.
- **An approval** counts only while it is the last decision. Opening the council, a new hold, a later date or an ended
  hold each mean approving again.
- **Before the date** a deletion needs `purge_approved_early`, a decision of its own with its own reason.
- **Councils closed before this existed** start their 24 months on the day SQL 7 runs.
- **An archived council takes nothing new**, whoever asks, and the nightly jobs leave it as it is.

A hold stops the deletion of a council. It does not freeze an open council: its members go on working in it.

## Archiving, and opening again

At `/admin/organizations`, by an administrator with `organizations.manage`, with a reason. The start and the result
are in the security log. Archiving closes the council in the database and in the app at once: switching to it, Team
Hub, the trading desk, fund figures, pitches, research, Sonar, meetings, assignments, messages, files, exports and
invitations. Opening it again gives each active member what they had, and nothing to anyone else.

An administrator cannot read an archived council. If its records are needed (an export for the school, a dispute),
the owner names one person, and that person's own membership is what opens it, after the council is opened again.
That is in the security log too.

## One person's own data

A member may ask for their data to be deleted at any time. Closing their account removes what is theirs, their own
Sonar research included. What they did in a council stays the council's.

## Deleting a council for good

Needs the owner's separate written yes, naming the council. Not before `keep_until` unless the law or a contract
asks for it. **Never run as part of anything else.**

Before:

1. No legal hold, contract or open dispute. The council was told, and offered an export.
2. Its files. List them, and delete them through Supabase Storage (not with SQL, which leaves the files behind):
   everything under `<council id>/` in `org-uploads` and `org-dossiers`, and in `pitch-deliverables` what belongs to
   its own teams.
3. Decide about shared records. Teams it sent to another council's competition, and competitions it hosted, stay as
   results without its name (`pitch_teams`, `pitch_join_requests`, `hosted_competitions`, `hosted_competition_teams`).

Then, in one piece, with the real id twice checked:

```sql
begin;
select public.decide_council_records('<council id>', 'purge_approved', '<owner id>', '<the reason, in words>');
delete from public.sonar_research_memory where scope = 'org:<council id>';
delete from public.sonar_saved_research where org_id = '<council id>';
delete from public.sonar_research_runs where org_id = '<council id>';
delete from public.sonar_queries where org_id = '<council id>';
delete from public.organizations where id = '<council id>';
commit;
```

The last line takes everything else with it: about ninety tables refer to the council and are emptied of it,
memberships, votes, research with its versions, reports, applicants, scores and messages included. The database
refuses it while the council is open, on hold, not approved, or before its date. For a legal duty to delete earlier,
the word in the first line is `purge_approved_early`, after its own written yes.

After: caches of its answers end within a day; notifications already sent to people stay in their own list; Supabase
keeps the last seven daily backups, so a copy exists for up to seven days more. Emails that were sent cannot be
recalled. Write the date, the council and who approved it in `CHANGE_REGISTER.md`.
