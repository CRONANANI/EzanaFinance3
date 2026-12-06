# Organizational avatar system

December 6 2026. One identity mark for members, councils, teams and AI agents across the
organization app, adapted from the Affect UI "Avatar (clean)" reference. Use it for every new
org surface that shows a person; do not hand-roll initials again.

## Public API

`import { Avatar, AvatarGroup, MemberAvatar, OrganizationAvatar, AgentAvatar } from '@/components/ds';`

| Export               | Use                                                    | Key props                                                              |
| -------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| `MemberAvatar`       | Any org member, from any org payload shape             | `member`, `size` (24), `orgId`, `decorative` (true)                    |
| `AvatarGroup`        | Several known collaborators, overlapping, ending in +N | `max` (4), `size`, `total`, `label`, `noun`, `decorative`              |
| `OrganizationAvatar` | A council, workspace or team (rounded square)          | `org` (`id`, `name` or `university_name`, `logo_url`), `size`          |
| `AgentAvatar`        | A genuine AI agent: deterministic pixel mark           | `id`, `name`, `working` (animates only while true), `size`             |
| `Avatar`             | The base, when none of the above fits                  | `name`, `src`, `seed`, `size`, `shape`, `kind`, `status`, `decorative` |

Files:

- `src/components/ds/Avatar.jsx`: the components (JSX, React 18; no injected style tags).
- `src/components/ds/avatar.css`: the one stylesheet (tokens only, dark default, `body.light-mode`).
- `src/lib/avatar-identity.js`: the pure rules: `initialsOf`, `toneOf`, `agentPattern`,
  `safeImage`, `memberIdentity`, `orgIdentity`, `groupSummary`.
- `scripts/check-org-avatars.mjs`: unit, integration and privacy tests (`npm run test:org-avatars`).

The unused Radix shell at `src/components/ui/avatar.jsx` was left alone: nothing imports it, and
it had no identity colours, groups or agent mark.

## Sizes

| Size | Where                                                                                 |
| ---- | ------------------------------------------------------------------------------------- |
| 20   | Very dense metadata: library doc lines, leaderboards, permission headings, grade rows |
| 24   | Table rows, comments, replies, mentions, messages, attendee rows                      |
| 32   | Member lists and summaries: sidebar, leadership, posts, roster grid                   |
| 40   | Profile headers and detail panels                                                     |

## Rules

1. **Identity colour comes from a stable id**: `m:<member id>` (the identity in the active
   organization) or `u:<user id>`. The two are never treated as the same thing. Colour never comes
   from a role or any personal characteristic. The hash is FNV-1a, so it is identical on the
   server and the client.
2. **No invented names or pictures.** A missing name shows the Bootstrap person icon. The
   server's "Member" placeholder for a former or unknown member is not passed as a name.
   Pictures load only from this project's Supabase Storage over https (`safeImage`); any other
   URL falls back to initials.
3. **No fabricated presence.** `status` (online, away, busy) exists for a real presence source.
   Ezana has none (no Realtime presence, heartbeats or session tracking), so nothing passes it.
   RSVP, attendance and last-login are never shown as status.
4. **Presentation only.** An avatar has no click handler. When it should act, it sits inside an
   existing link or button (the org chart's member button, the recognition name button).
5. **Decorative beside a name.** When the person's name is visible next to the avatar, the
   avatar is hidden from screen readers (`decorative`, the default for `MemberAvatar`). A
   standalone avatar is announced by name. A group is announced with its exact count and the
   visible names ("6 members: A, B, C and 3 more").
6. **Organization isolation.** Identities come only from the page's own payload for the active
   organization. Nothing is cached across councils. `memberIdentity(raw, { orgId })` drops a row
   that names another organization.
7. **Privacy boundaries.** No avatar on blind ballots, voter lists or vote counts; none on
   recruitment (blind screening); none for competition judges; grades only in executive views.

## Integration inventory

| Surface                   | Placement                                                                           | Size                    | Identity source                                                        |
| ------------------------- | ----------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------- |
| Team Hub sidebar          | Signed-in member (replaces `.thub-avatar`)                                          | 32                      | `orgData.member` plus own profile photo                                |
| Org Chart, hierarchy      | Every member button (replaces `.ooc-avatar`)                                        | 40, 32, 24 by node size | `org_members.id`                                                       |
| Org Chart, member panel   | Header (replaces `.ooc-avatar--xl`)                                                 | 40                      | `org_members.id`                                                       |
| Org Chart, vacant role    | Unchanged non-person dashed mark                                                    | 32                      | none                                                                   |
| Assignments, rows         | One assignee, or a group of named assignees                                         | 24                      | `assignees[].member_id`                                                |
| Assignments, detail       | Assignee count line                                                                 | 32                      | same                                                                   |
| Pitch Pipeline rows       | Lead analyst                                                                        | 24                      | `analyst_member_id`                                                    |
| Pitch dialog              | Analyst meta line                                                                   | 24                      | `analyst_member_id`                                                    |
| Pitch discussion          | Message authors                                                                     | 24                      | `author_member_id`                                                     |
| Pitch cross-desk review   | Named sign-off members                                                              | 24                      | `member_id`                                                            |
| Meetings detail           | Attendee rows and a summary group                                                   | 24                      | attendees `member_id`                                                  |
| Research Library          | Author (manager column, doc lines)                                                  | 20                      | note `author_id` (user id)                                             |
| Research document panel   | Author, comment authors                                                             | 24                      | `author_id` (user id)                                                  |
| Cohorts roster            | Table, grid, selected member (replaces `Initials`)                                  | 24, 32, 40              | roster `id`                                                            |
| Recognition               | Leaderboard and member tables, award recipients, scorecard (replaces `.orc-avatar`) | 20, 40                  | `member_id`                                                            |
| Community                 | Posts, replies, mentions, messages (replaces `ocm-*initials`)                       | 32, 24                  | posts, replies and mentions by user id; messages by `sender_member_id` |
| Team Permissions          | Matrix column headings, selected member                                             | 20, 32                  | report `id` (member id)                                                |
| Grades (executives only)  | Student column, member lists                                                        | 20                      | `student_id` / `user_id`                                               |
| Competitions scoreboard   | Team mark                                                                           | 20                      | pitch team id                                                          |
| Organization switcher     | Each council (with the check on the current one)                                    | 20                      | server-verified memberships                                            |
| Org Sonar report comments | Comment authors (replaces `.osp-avatar`)                                            | 24                      | `author_id` (user id)                                                  |
| `OrgMemberProfileModal`   | Header (replaces the role-coloured `AvatarCircle`)                                  | 40                      | member id                                                              |

## Profile photos

Members upload a photo in Settings to the public `avatars` bucket (`<uid>/avatar.<ext>`), and the
public URL is stored in `profiles.avatar_url`. `profiles` is readable only by its owner (RLS), so:

- the sidebar shows the signed-in member's **own** photo (`/api/org/status` reads it with the
  caller's own client);
- every other member shows initials, because no org payload may read another member's profile.

To show co-members' photos, a server route would read `avatar_url` for verified members of the
active organization only (one batched query, never per avatar). That changes who can see a
member's picture, so it is a product decision and has not been made here.

## Deferred

- **Co-member photos**: see above.
- **Meeting list group**: the list payload carries RSVP counts, not attendee identities.
- **Pitch "next owner"**: free text (a role or a name), not a resolvable member.
- **Command Center owners**: name strings without ids, some of them departments.
- **Alumni**: rows carry an alumni record id, not a member id.
- **Agent avatar in product**: org Sonar has no per-task execution state in its UI, and the
  architecture does not run several independent agents. `AgentAvatar` is in the library for when
  a real running state exists.
- **Grades, a student's own record header**: unchanged; only the executive views gained avatars.
