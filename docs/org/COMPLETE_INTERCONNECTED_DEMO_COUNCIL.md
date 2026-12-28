# The interconnected demonstration council

Edition `2026.12-1` (`DEMO_VERSION` in `src/lib/org-demo/council.js`).

One fictional council, **Ezana Demonstration Investment Council** at **Northbridge University
(fictional)**, runs through every org page. Each page shows the same people, the same fund, the same
pitches and the same calendar, and every page is labelled **Demo Council · Fictional Data** while it
shows.

## 1. Audit: what existed before this change

| Area              | Before                                                                                                                                                                                                                                                                                                       | Problem                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Sample generators | 28 `src/lib/org-*-sample.js` builders behind 28 `/api/**/sample` routes, all gated by `isCommunityDemoViewer(user)` on the verified session                                                                                                                                                                  | Sound design (built per request, never stored), but every generator kept its own copy of the cast   |
| Cast              | A 9-person core (Amara Tesfaye ... Tomas Alvarez) shared by the fund pages; extra people defined privately in Cohorts, Grades, Research Library and Community                                                                                                                                                | 10 members on most pages; ranks, titles, coverage, mentors and graduation flags spread over 4 files |
| Council name      | "Sample council" / "Sample council fund" typed in 8 files                                                                                                                                                                                                                                                    | No single identity                                                                                  |
| Label             | "Sample content" typed in 25 page components                                                                                                                                                                                                                                                                 | Not the label the brief asks for                                                                    |
| Blind ballots     | Board rows sealed, but the sample **payload** carried the other members' ballots (voter, choice, rationale) for the open blind COST vote                                                                                                                                                                     | Visible in the network tab while the vote was open                                                  |
| Council Rankings  | Migration `20260824110000_seed_council_rankings_demo.sql` wrote demo standings against **8 real universities** (Toronto, Waterloo, McGill, Queen's, UBC, Western, McMaster, Calgary). Production holds 8 demo fund rows, 40 transactions (16 demo, 24 recomputed from them) and 8 ratings for those councils | Fictitious results presented as real standings and feeding the Elo recompute                        |
| DB seed           | `20260824100000_seed_ezana_council_demo.sql` attaches activity rows to `Ezana Test University Investment Council` (`a0000000-0000-0000-0000-000000000001`): 3 members, 6 positions, 6 pitches in production                                                                                                  | Separate from the sample bundles; left untouched                                                    |

## 2. Architecture decision

**Server-built, never-stored sample bundles, unified on one canonical model.** The persistent
database seed was considered and not chosen:

- the existing 28 bundles already render every page, are gated server-side and can't leak into
  another council, because nothing is written;
- a database seed would need fabricated `auth.users` rows for 24 fictional members (the brief rules
  that out as a convenience), and the RLS paths would then treat fictional people as real members;
- the brief asks to consolidate the existing demo system rather than build another one.

So the work makes the existing system one council: `src/lib/org-demo/` is the single source, every
generator reads from it, and a consistency test enforces the cross-page facts.

| File                                     | Holds                                                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/lib/org-demo/council.js`            | Identity (`DEMO_COUNCIL`), `DEMO_COUNCIL_LABEL`, `DEMO_ORG_ID = 'sample'`, `isDemoId`, `DEMO_VERSION`            |
| `src/lib/org-demo/people.js`             | The 24 members plus 2 former members and 4 alumni, with rank, title, team, coverage, mentor, term and graduation |
| `src/lib/org-demo/manifest.js`           | Builds every page's bundle for one viewer and computes the counts below                                          |
| `scripts/check-org-demo-consistency.mjs` | 13 cross-page tests (`npm run test:org-demo`, in the `npm test` chain)                                           |

**Idempotence and reset.** The bundles are pure functions of the viewer and the clock, so every load is
identical and there is nothing to reset or clean up. Ids are derived from member numbers
(`sample-member-007`, `sample-user-007`) and can never match a uuid, so no sample row can satisfy a
foreign key or collide with a real record. Changes made on a page in demo mode stay on the page and are
gone on reload.

## 3. The council (computed from the manifest, executive viewer)

| Measure                                                   | Count                                                |
| --------------------------------------------------------- | ---------------------------------------------------- |
| Active members (24 + the signed-in viewer)                | 25                                                   |
| Executives (incl. viewer) / portfolio managers / analysts | 5 / 4 / 16                                           |
| Sector sleeves                                            | 4 (Financials, Health Care, Technology, Industrials) |
| GICS sectors with a covering analyst                      | 10 of 11 (Utilities is the deliberate gap)           |
| Former members / alumni                                   | 2 / 4                                                |
| Holdings / fund value                                     | 12 / $240,050.00                                     |
| Trading Desk flags                                        | 10                                                   |
| Pitches in the pipeline                                   | 24                                                   |
| Research documents / comments / attachments               | 36 / 19 / 15                                         |
| Assignments                                               | 32                                                   |
| Meetings                                                  | 12                                                   |
| Grade entries / graded roster                             | 43 / 20                                              |
| Compliance rules / open breaches                          | 9 / 2                                                |
| Cohorts / applicants                                      | 4 / 18                                               |
| Recognition awards                                        | 11                                                   |
| Competitions entered / hosted                             | 5 / 2                                                |
| Council Rankings rows (all fictional councils)            | 12                                                   |
| Saved reports / Sonar reports                             | 3 / 18                                               |

### Members

| #   | Name             | Title                    | Sleeve          | Coverage               | Mentor           | Graduating |
| --- | ---------------- | ------------------------ | --------------- | ---------------------- | ---------------- | ---------- |
| 1   | Amara Tesfaye    | Senior Analyst           | Financials      | Financials             | Chidi Okoye      | Yes        |
| 2   | Mikael Bekele    | Analyst                  | Health Care     | Health Care            | Ingrid Lindqvist | No         |
| 3   | Selam Haile      | Senior Portfolio Manager | Technology      | N/A                    | N/A              | Yes        |
| 4   | Chidi Okoye      | Portfolio Manager        | Financials      | N/A                    | N/A              | No         |
| 5   | Ingrid Lindqvist | Portfolio Manager        | Health Care     | N/A                    | N/A              | No         |
| 6   | Daniel Park      | Portfolio Manager        | Industrials     | N/A                    | N/A              | No         |
| 7   | Elena Rossi      | Senior Analyst           | Technology      | Information Technology | Selam Haile      | No         |
| 8   | Jonas Weber      | Analyst                  | Industrials     | Industrials            | Daniel Park      | No         |
| 9   | Tomas Alvarez    | Junior Analyst           | Health Care     | N/A                    | Ingrid Lindqvist | No         |
| 12  | Rahel Mensah     | Vice President           | Executive bench | N/A                    | N/A              | No         |
| 13  | Hana Girma       | Faculty Advisor          | Executive bench | N/A                    | N/A              | No         |
| 14  | Kofi Asante      | VP Operations            | Executive bench | N/A                    | N/A              | No         |
| 15  | Sofia Marchetti  | Head of Risk             | Executive bench | N/A                    | N/A              | Yes        |
| 16  | Arjun Mehta      | Analyst                  | Financials      | Real Estate            | Chidi Okoye      | No         |
| 17  | Yuki Tanabe      | Analyst                  | Health Care     | Consumer Staples       | Ingrid Lindqvist | No         |
| 18  | Samuel Adeyemi   | Analyst                  | Technology      | Communication Services | Selam Haile      | No         |
| 19  | Lucia Romero     | Senior Analyst           | Industrials     | Materials              | Daniel Park      | Yes        |
| 20  | Owen Fischer     | Quant Analyst            | Technology      | N/A                    | Selam Haile      | No         |
| 21  | Leah Okonkwo     | Junior Analyst           | Technology      | N/A                    | Elena Rossi      | No         |
| 22  | Mateo Ruiz       | Junior Analyst           | Financials      | N/A                    | N/A              | No         |
| 23  | Zara Qureshi     | Junior Analyst           | Financials      | N/A                    | Chidi Okoye      | No         |
| 24  | Nikolai Petrov   | Junior Analyst           | Health Care     | N/A                    | Ingrid Lindqvist | No         |
| 25  | Adaeze Nwosu     | Analyst                  | Industrials     | Energy                 | Daniel Park      | No         |
| 26  | Isla Gordon      | Analyst                  | Technology      | Consumer Discretionary | Selam Haile      | No         |

Former members (Research Library authors): Noor Haddad (10), Lukas Brandt (11). Alumni: Ria Kapoor
(101), Jordan Vale (102), Avery Park (103), Noor Rahman (104). Every name is invented.

## 4. How the pages connect

- **People.** Every roster, assignee, author, grader, attendee and voter row carries the canonical id and
  name. The consistency test walks every bundle and checks each `sample-member-NNN` / `sample-user-NNN`
  reference against `people.js` (over 500 references per run).
- **Fund.** Command Center, Trading Desk, Org Chart, Fund Analytics, Reports, Compliance, Quant Lab and
  Company Research read the same 12-position book and the same $240,050.00 fund value.
- **Pitches.** Pipeline, Fund Analytics, Recognition and Cohorts share `SAMPLE_PITCHES`. Five open pitches
  belong to analysts who joined this term (ETN Adaeze Nwosu, GS Zara Qureshi, ISRG Yuki Tanabe, ORCL
  Samuel Adeyemi, LIN Lucia Romero), so they appear on the leaderboard and scorecards.
- **Story threads a presenter can follow.** HON is imported, unpriced and uncovered on every page; an
  assignment asks Adaeze Nwosu to take coverage, her proposal sits in the review queue, and Daniel Park's
  review block is open. Utilities has no covering analyst; an assignment asks Arjun Mehta and Zara
  Qureshi for a memo. The COST committee vote is open and blind; Yuki Tanabe and Nikolai Petrov prepare
  questions; the minutes of the preparation session are in the Research Library.
- **Graders** are Hana Girma (faculty advisor) and the viewer (or Rahel Mensah when the viewer is not an
  executive), both members of the council with the roster's ids.

## 5. Safety properties (each enforced by a test)

| Property                                                                                                                                                                | Where                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Only master admins and configured demo accounts receive any bundle, decided on the verified session                                                                     | `isCommunityDemoViewer(user)` in every `/sample` route; test 11   |
| Sample routes write nothing and never use the service-role client                                                                                                       | test 11                                                           |
| No real council, real university org id, real person or real account appears in any bundle                                                                              | test 6                                                            |
| Members see only their own grades, with no roster, cohort list or other student ids                                                                                     | `buildGradesSample`; test 8                                       |
| Open blind ballots leave the server sealed (no voter, no choice, no rationale, no running tally); results appear only when an executive closes the meeting (`?reveal=`) | `sealOpenBlindBallots`, `revealSampleBallots`; test 9             |
| Fictitious fund ratios cannot move a council rating                                                                                                                     | `isDemoMetricsRow` in `src/lib/council-elo/recompute.js`; test 12 |
| Every page shows the shared label                                                                                                                                       | test 10                                                           |
| Fictional members hold council roles only; no global admin rights exist in the model                                                                                    | `people.js`                                                       |

## 6. Access for noah@raymondleigh.com

Verified read-only in production on 6 Dec 2026:

- auth user `e9a6277b-7cc2-4395-b85b-6de8ddbada83`, created 24 Mar 2026; `app_metadata.role` is **not**
  `admin`;
- active `executive` member of **Ezana Test University Investment Council** (`a0000000-...-0001`), and an
  inactive member of a second test org;
- whether this account is in `ADMIN_EMAILS` or `COMMUNITY_DEMO_EMAILS` on Vercel could not be read (the
  environment API returned 403).

Nothing was granted or changed. The demo appears for this account when either env var lists it, because
the account already meets the membership requirement. If it does not appear, add the address to
`COMMUNITY_DEMO_EMAILS` (sample access only) rather than `ADMIN_EMAILS` (wider admin rights). Two
pre-existing hardcoded uses of the address remain and were not changed: `SAMPLE_REVIEW_EMAILS` in
`src/lib/org-dossiers-sample.js` (sample dossiers only) and `BETA_FULL_ACCESS_EMAILS` in
`src/lib/beta-locked-routes.js` (unlocks v1.0 routes during the beta). Neither grants admin or demo
access to other pages; moving both to environment variables is recommended.

## 7. Actions needed outside the code

1. **Run the teardown** in `docs/org/SQL_council_rankings_demo_teardown.md` (read-only preview first) to
   remove the demo standings from the eight real universities. The migration file now carries a
   do-not-re-run header.
2. Confirm `COMMUNITY_DEMO_EMAILS` on Vercel.

## 8. Maintaining it

- Add or change a person only in `src/lib/org-demo/people.js`; keep numbers 1 to 9 stable.
- After any change, run `npm run test:org-demo` and the page's own `check-org-*.mjs`.
- Bump `DEMO_VERSION` when the cast or identity changes.
