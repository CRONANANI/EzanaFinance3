# Professional identity and the Ezana Network

The plan of January 2, 2027, in five phases, each released on its own. This document says what exists, what each phase
adds, and where the next one starts. A phase is listed as open only when it is usable in production.

| Phase | What                                                                                                 | State                                              |
| ----- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1     | Professional profile, body of work, attribution, credentials, recommendations                        | Open since January 2, 2027                         |
| 2a    | The Ezana Card, approved employers, consent to employers, event networking, connections              | Code written and tested. Opens when SQL 24 has run |
| 2b    | Council directory and profiles, claiming, founding program, public recruitment, demonstrations       | Code written and tested. Opens when SQL 26 has run |
| 2c    | Track record, attachments, reporting a recommendation, an independent reviewer                       | Next                                               |
| 3     | Workspaces, channels, work inbox, council search, Research Studio, frozen theses                     | Not started                                        |
| 4     | Network overview, people, connections, messages, collaborations, Research Exchange, events           | Not started                                        |
| 5     | Council onboarding, advisors, succession, knowledge base, alumni, opportunities, recruiting pipeline | Not started                                        |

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

## Phase 2a

### What a person can do

- Turn on an **Ezana Card**: a QR code and a link (`/card/<code>`) with their name and the few things they choose. The code says
  nothing about them, outlives a change of username or page address, and stops for good when it is replaced or turned off. A future NFC
  card needs nothing more.
- Say yes to **employers approved by Ezana**, or only to those let into **one competition** they play in. Each is a choice of its own, off
  at first, with a line of consent, and can be taken back. Entering a competition never depends on either.
- Ask someone to **connect**, answer, take back, remove, block. Messages use the app's own inbox and open once both agreed.

### What an employer can do (`/employer`)

- Ask Ezana for an account. An administrator who does not belong to it decides (`/admin/network`). Colleagues are invited and accept.
- Search people who said yes, open their page, save them with a private note, and ask to connect in the employer's name. At an event:
  only its players who said yes there, and only if Ezana let the employer in.
- Nobody is scored or ranked. Looks and searches are counted, with a limit for each day, and there is no export.

### Where it is

| Piece                              | Where                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| Card, search and their cleaning    | `src/lib/professional/card.js`                                                                    |
| Queries, for one named person each | `src/lib/professional/network.js`                                                                 |
| Routes                             | `/api/professional/{card,connections,events}`, `/api/employer/*`, `/api/admin/network`            |
| Pages                              | `/professional` (Ezana Card, Connections, Sharing), `/card/<code>`, `/employer`, `/admin/network` |
| Tables and steps                   | `docs/security/sql/24_EMPLOYERS_CARDS_CONNECTIONS.md`                                             |
| Tests                              | `check-professional-network.mjs`, `check-professional-network-db.mjs`                             |
| Switch                             | `PROFESSIONAL_NETWORK=off` closes it and leaves profiles open                                     |

### Decisions

- **Consent is asked of the database at each look** (`employer_can_see`). A saved person who takes it back leaves every list at once.
- **The search is asked of the page the employer may read**, so words of a closed part cannot be guessed from a result.
- **Hosting, judging, sponsoring and academic partnership are separate rights**, and none of them recruits. The query that went by the
  name of a firm is gone. Talent flags of pitch competition judges are shown to no employer.
- **The host of a competition sees nothing new**, and cannot let an employer in.

### Known limits

- One search reads at most 60 pages, from the first 400 people who said yes. Enough now; it needs an index later.
- An account made only to play a competition can connect, but has no inbox until it has full access.
- A recruiter needs a professional profile to ask to connect, so the other person can see who asks.

## Phase 2b

- **Council Directory** (`/councils`, `/councils/<address>`): open to everyone, alphabetical, no rating needed. Three states: verified (Ezana checked
  who speaks for it), claimed, not claimed. A page that nobody claimed shows a name and a place, says the council has not joined, and carries no
  result, figure or person, whatever the database holds.
- **Who keeps a page:** an executive of the linked council, or someone whose claim an administrator accepted. Keeping a page opens nothing in
  Team Hub. Each part is open to everyone, to signed-in members or to nobody. Names and figures start closed, and a member is named only by themselves.
- **Founding program** (`/admin/councils`): listings start outside the directory, pilots have dates, a stage and notes, and end within 120 days. A
  pilot gives no licence: that stays a decision of its own (`organization_licences`).
- **Public applications** (`/apply/<form>`): the council's own form, from Cohorts. Off until a manager turns the page on, also for a form that is
  open inside the council. One application for one address. It lands in the council's own list, with blind screening and interviewer rules as they are.
  The applicant follows it with a private link, and is never told an outcome by Ezana.
- **Demonstrations** (`/tour`): a pass for one prospect that ends by itself. Five scenes of invented data in the page. It signs nobody in and can
  read, change or send nothing.

| Piece          | Where                                                                     |
| -------------- | ------------------------------------------------------------------------- |
| Who sees what  | `src/lib/councils/model.js` (`councilView` is the only way out)           |
| Queries, steps | `src/lib/councils/server.js`, `docs/security/sql/26_COUNCIL_DIRECTORY.md` |
| Routes         | `/api/councils/*`, `/api/admin/councils`                                  |
| Tests          | `npm run test:councils`                                                   |
| Switch         | `COUNCIL_DIRECTORY=off`                                                   |

**Known limits.** No file upload on an application: a link instead. No logo or colours on a council's page yet. No events on it. A demonstration
shows scenes and is not a working copy of the app.

## What Phase 2c starts from

- A track record needs the thesis as it was written (`mock_theses`, `org_pitches` with its dates) and the council's permission for its outcome. What
  is missing is shown as not available, and the original is never rewritten.
- Attachments need a bucket of their own for published copies. A council's private file never gets a public address.
- A recommendation can be reported through the existing moderation queue (`/api/moderation/report`).
- An independent reviewer is a right for one council and one kind of decision, never membership.
