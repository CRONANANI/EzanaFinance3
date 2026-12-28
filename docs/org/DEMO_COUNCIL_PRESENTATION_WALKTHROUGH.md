# Presenting the demonstration council

A 15-minute path through the org pages using the fictional **Ezana Demonstration Investment Council**.
Every page shows **Demo Council · Fictional Data** while the demo is on; say so once at the start:
"Everything you are about to see is a fictional council. No real students, results or universities."

## Before you start

- Sign in with an account the server treats as a demo viewer (listed in `COMMUNITY_DEMO_EMAILS`, or a
  master admin) that is a member of a council. Nothing else is needed: the demo is built for you on each
  request and is never saved.
- Each page has a **Show council data** switch. Leave it on demo content.
- Changes you make during the demo (a vote, a grade, a closed meeting) stay on the page and disappear on
  reload, so you can rehearse freely.

## The path

| #   | Page                                      | What to show                                                                                                    | Line to use                                                              |
| --- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1   | **Command Center** (`/org-team-hub`)      | Fund value $240,050.00, today's tasks, the next meetings                                                        | "This is what an executive opens every morning."                         |
| 2   | **Org Chart**                             | 25 members: four executives and a faculty advisor, four sector PMs, sixteen analysts; Utilities has no coverage | "The structure is the source of truth for routing and permissions."      |
| 3   | **Trading Desk** (`/org-trading`)         | 12 holdings; HON is imported, unpriced and uncovered; open flags                                                | "Every position has an owner, except the one we're about to fix."        |
| 4   | **Assignments**                           | "Take coverage of HON" for Adaeze Nwosu; "Utilities: coverage gap memo"                                         | "Gaps turn into work with an owner and a due date."                      |
| 5   | **Research Library**                      | The HON proposal in Needs review with Daniel Park's open block; Materials primer by Lucia Romero; 36 documents  | "Nothing publishes until the blocks are resolved."                       |
| 6   | **Pitch Pipeline**                        | 24 pitches; the COST vote is open and blind; new analysts' pitches (GS, ISRG, ORCL, LIN, ETN)                   | "While a blind vote is open, nobody sees the count, including us."       |
| 7   | **Meetings**                              | The IC meeting for COST, quorum by role; close it as an executive to reveal the result                          | "Results appear when the vote closes, and only then."                    |
| 8   | **Fund Analytics**                        | Analyst leaderboard, coverage gaps, pitch outcomes                                                              | "Return here is gain on cost, not a time-weighted return."               |
| 9   | **Compliance**                            | 9 rules, 2 open breaches (hard and soft), cash floor recorded only                                              | "Each rule says whether it is checked, recorded only, or not evaluated." |
| 10  | **Grades**                                | 20 graded members; switch to an analyst view to show only their own grades                                      | "A member never sees anyone else's grade."                               |
| 11  | **Team Permissions**                      | A PM grants a right to a direct report                                                                          | "You can only delegate what you hold, and only downwards."               |
| 12  | **Cohorts**                               | Current class, 18 applicants with blind ids, alumni                                                             | "Recruiting is scored blind."                                            |
| 13  | **Recognition**                           | Ratings, awards, calibration                                                                                    |                                                                          |
| 14  | **Competitions** and **Council Rankings** | Entered and hosted events; a rankings table of fictional councils                                               | "These standings are fictional. Real councils never see demo results."   |
| 15  | **Reports**                               | The stakeholder report with the method and disclosure note                                                      | "This is what goes to the advisory board."                               |

## Questions you may get

- **Are these real students?** No. Every name is invented and none has an account.
- **Is the market data live?** The demo uses fixed illustrative figures. Live prices appear only in a real
  council.
- **Can a member see other members' grades or votes?** No, and the demo enforces the same rule: the
  server never sends them.
- **Does the demo affect real rankings?** No. Demo standings are served from the sample bundle only, and
  the rating recompute ignores any fund row labelled as demo.

## If something looks wrong

- No demo content: the account isn't a demo viewer or isn't a member of any council.
- A name differs between two pages: run `npm run test:org-demo`; it fails on any mismatch.
