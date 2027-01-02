# Professional identity and the Ezana Network

The plan of January 2, 2027, in five phases, each released on its own. This document says what exists, what each phase
adds, and where the next one starts. A phase is listed as open only when it is usable in production.

| Phase | What                                                                                                   | State                                              |
| ----- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| 1     | Professional profile, body of work, attribution, credentials, recommendations                          | Code written and tested. Opens when SQL 23 has run |
| 2     | Council directory and profiles, public recruitment, digital card, approved employers, event networking | Not started                                        |
| 3     | Workspaces, channels, work inbox, council search, Research Studio, frozen theses                       | Not started                                        |
| 4     | Network overview, people, connections, messages, collaborations, Research Exchange, events             | Not started                                        |
| 5     | Council onboarding, advisors, succession, knowledge base, alumni, opportunities, recruiting pipeline   | Not started                                        |

## Phase 1

### What a person can do

- Start a free professional profile with any account, a competition player's too. No council is needed.
- Describe themselves, and choose for each part who may read it: everyone, signed-in members, only people with a private link, or nobody.
- Add work, say what they did on it, and credit others, who are shown only once they agree.
- Write a public version of finished council work. Another executive of the council approves it. The council's record is never opened or copied.
- Show credentials that Ezana's records confirm: council roles, competition results, approved publications.
- Ask for a recommendation, and decide whether to show it.
- Open the page to signed-in members or to everyone, make a private link that ends, and see the page as each reader would.

### Where it is

| Piece                                  | Where                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------- |
| Who sees what, and every cleaning rule | `src/lib/professional/model.js` (`viewOf` is the only way out)         |
| Queries, for one named person each     | `src/lib/professional/server.js`                                       |
| Routes                                 | `/api/professional/*`                                                  |
| The editor, the page                   | `/professional`, `/p/<address>`; `src/components/professional/`        |
| Tables and steps                       | `docs/security/sql/23_PROFESSIONAL_IDENTITY.md`                        |
| Tests                                  | `npm run test:professional` (`check-professional.mjs`, `-db.mjs`)      |
| Switch                                 | `PROFESSIONAL_PROFILES=off` closes it. Without its tables it is closed |

### Decisions

- **One account.** The profile hangs from the account that exists. The member profile at `/profile/<name>` stays as it is and links here.
- **Private until asked.** Two switches, each its own consent, each kept as a line nobody can edit. Turning on one does not turn on
  another. No backfill creates or opens a profile.
- **Steps live in the database.** The server can write words. It cannot publish, approve, credit or consent except through functions
  that check the person again.
- **Credentials are worked out, not stored.** They follow the record they come from, so they cannot be forged or go stale.
- **What is published is a copy** made when everyone agreed. It is corrected by a new version, never edited.
- **Pages are not listed in search engines** and a link preview never names whose page it is.

### Reused

Accounts and pictures (`profiles`), council membership and roles (`org_members`), research notes and pitches (title only, the
author's own), hosted games and pitch competition results, blocks (`user_blocks`), notifications, the API guard.

### Known limits

- No file attachments. A work can link to an address that is already public.
- No track record of theses and outcomes yet: that needs the council's permission for figures, and comes with Phase 2 council profiles.
- A council with one executive cannot approve that executive's own work.
- Recommendations cannot be reported from the page yet. The person can hide one, and the author can withdraw it.
- Employer discovery has a place in the consent table and no switch on screen, because there is nobody it would show a person to.

## What Phase 2 starts from

- `src/lib/competitions/recruiting.js` has consent checks for pitch competitions and no route. It decides by the name of a firm, which is not
  proof of one: employer membership comes first, and then this helper reads from it.
- `partners` has one status and no separate permissions. Hosting, judging, sponsoring and recruiting need their own, each granted by an administrator.
- `org_application_forms` and `org_applicants` carry council recruitment inside the app. The public form writes to the same tables.
- `/council-rankings/[orgId]` is the page to grow into a council's public profile.
- The card shows the profile's address, which its owner can change at any time. Nothing else is needed for a future NFC card.
