# Meetings: dense workspace and populated demo council (Dec 6 2026)

Page: `/org-team-hub/meetings`. No new route. Target: the dark three-column reference
(`meetings-dashboard-reference.html`), rebuilt in the existing React page on Ezana tokens and
the existing routes. The standalone reference's own navbar, sidebar, script and data were not
copied.

## 1. Why the live page looked empty

The sparse view (`[DEMO] HC stand-up`, `[DEMO] Onboarding`, no times, no agenda, no attendees)
is **not a rendering bug**. It is the real data of the council the founder account is in:

| Check                   | Result                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth user               | `noah@raymondleigh.com`, id `e9a6277b-7cc2-4395-b85b-6de8ddbada83`                                                                                 |
| Active membership       | executive in `a0000000-0000-0000-0000-000000000001` (Ezana Test University Investment Council); an inactive executive row in Ezana Test University |
| That council's meetings | 4 rows, all titled `[DEMO] …`, `scheduled_at` null, no agenda, no attendees                                                                        |
| `app_metadata.role`     | null (one other account has `admin`)                                                                                                               |
| Sample gate             | `isCommunityDemoViewer`: `app_metadata.role = 'admin'`, or `ADMIN_EMAILS`, or `COMMUNITY_DEMO_EMAILS`                                              |

The page only asks for the demonstration council when the server says the viewer is a master
admin or demo account. The account has no admin flag in the database, and the live page showing
council data proves it is not in either email list on Vercel either (the env values could not be
read from here). So `sampleViewer` is false, the sample route is never called, and the honest
real-council state shows.

**Fix, without comparing email strings in code or bypassing row policies**, either:

- run `SQL_grant_master_admin_demo_access.md` (sets `app_metadata.role = 'admin'` on that one
  account, a field only the service role can write), or
- add the address to `COMMUNITY_DEMO_EMAILS` in Vercel (narrowest: demo content only, no admin
  routes) and redeploy.

Both use the gate every Team Hub sample already uses, so the same account then sees the
demonstration council on Org Chart, Pitch Pipeline, Research Library, Assignments, Fund
Analytics and the rest. Real council members never receive it.

## 2. Layout (1440px)

- **Demo line** (only for eligible viewers): `Demo Council · Fictional Data`, the council name,
  "changes reset when you reload", and a toggle back to the council's own data.
- **Figures**: Next meeting (date, time, title), Upcoming this term, IC open, Quorum at risk,
  Completed this term, Awaiting reply. Hairline separators; Recorders (managers) and New meeting
  (`create_events`) at the end. "Analysis ready" from the reference is not shown: no meeting
  summaries are stored (`analysis_status` is `none` everywhere), so the existing reply metric
  takes the slot.
- **Rail (172px)**: Upcoming / Past / Term, category counts, term navigator.
- **Centre**: a scrolling strip of meeting cells (selected in emerald), then the open meeting:
  status tag, date and time range (end = recorded end, else start plus agenda minutes), place,
  category, quorum; Edit details, Copy link, Mark completed, Your IC vote; a one-line note for
  managers versus analysts; your reply; agenda (topic, type, owner, minutes, linked pitch);
  attendees (member, role, team, reply, attendance once due) beside the quorum tracker; pre-read
  and research materials; the committee vote; for completed meetings the record and recording.
- **Side (268px)**: next meeting brief with pitch and research links, replies by role for the
  next meeting, committee sessions from the Pitch Pipeline (read only), recently completed,
  waiting on your reply.
- Below 1100px the actions drop under the figures; below 1060px the side column moves under the
  page in two columns; below 760px the rail becomes a row; below 460px figures are two per row
  and the team and pitch columns are hidden. Light mode uses the same tokens.

## 3. Data authority

- One sample source: `src/lib/org-meetings-sample.js`, built per request on the server from the
  canonical cast (`src/lib/org-demo/people.js`) and the Pitch Pipeline bundle. No second dataset.
- Dates are relative to today, written as evening Eastern times. Nothing from the reference's
  dates is copied.
- Counts on the page are derived from the same meeting list (`metricsOf`, `categoryCounts`).
- Changes in demo mode stay in page memory and reset on reload; the demo line says so, and every
  confirmation adds "Sample content: this is not saved".

### Bundle today (measured)

15 meetings: 8 upcoming (one past its date and not closed), 7 completed. Categories IC 4, sector
3, general 3, exec 3, education 2. Replies include yes, maybe, no and not replied. Two upcoming
IC meetings: COST (quorum met, 2 of 9 ballots in, sealed) and LIN (3 of 6 needed confirmed:
quorum at risk). Two completed IC meetings with final counts (V accepted 4-1, DE rejected 1-3-1).

## 4. Cross-page ids

| From the meeting                                           | To                           | Id                                                                  |
| ---------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------- |
| Council meeting (Dec 10) pitch, agenda pitch and vote rows | Pitch Pipeline               | `sample-pitch-015` (COST, analyst `sample-member-009`, Health Care) |
| Council meeting (Dec 15)                                   | Pitch Pipeline               | `sample-pitch-023` (LIN, `sample-member-019`)                       |
| Industrials team review agenda                             | Pitch Pipeline               | `sample-pitch-017` (ETN), `sample-pitch-023` (LIN)                  |
| COST pre-read "Committee minutes: COST vote preparation"   | Research Library             | `sample-doc-037` (`?d=`)                                            |
| Every pitch row                                            | Research Library ticker view | `?view=ticker&symbol=<ticker>`                                      |
| Attendees                                                  | Org Chart cast               | `sample-member-<nnn>`                                               |

Documents without a library record say "No file linked". No download, recording or media link is
invented (the old sample recording URL was removed).

## 5. Privacy and permissions (unchanged rules, one tightening)

- Open ballots leave the server sealed: ballots received, quorum and the viewer's own vote only.
  Final counts appear only after completion.
- New in this change: `POST /api/org/meetings` now keeps only `attendee_member_ids` that are
  active members of the caller's council; anything else is dropped. The list payload carries a
  `roster` only for members who may schedule (for the New meeting member picker).
- The create form now takes an optional linked pitch and invited members (shared `TagList`
  chips with `MemberAvatar`, stable member ids). Invited members start as not replied. Invitations
  use the existing route; no new invitation backend, no email or calendar sends.
- Committee sessions remain read only here. Managers still need `create_events` to schedule;
  every action is checked again by the server.

## 6. Tests

- `npm run test:org-meetings`: 16 pass (5 new: density and categories, sealed ballots and no
  media links, cross-page ids, create with pitch and invites, server guards).
- `test:org-demo` 13, `test:org-permissions` 11, `test:org-avatars` 23,
  `test:org-pitch-pipeline` 30, `test:org-command-center` 9: all pass.
- `eslint` on changed files and `npm run lint:branding`: clean.
- Visual QA: the real `TeamHubShell` and `MeetingsPage` bundled with the real sample bundle,
  rendered in headless Chrome (screenshots in this folder: `dark-1440*.png`, `light-1440.png`,
  `dark-1280.png`, `dark-1024.png`, `dark-390.png`). The signed-in production page itself was not
  opened from here.

## 7. Outstanding

- The founder account needs one of the two entitlement steps in section 1.
- The real council `a0000000-…-0001` still holds four undated `[DEMO]` rows; they are that
  council's own data and were left alone.
- No meeting summaries exist yet, so "Analysis ready" stays off.
