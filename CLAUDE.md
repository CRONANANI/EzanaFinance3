# Project guidance for Claude Code

## Read first

- **`docs/ENGINEERING.md`** — the standing engineering rules (layer boundaries,
  the single `@/lib/supabase` data-access surface, trust model, quality gates).
  **`docs/CTO_ONBOARDING.md`** — repo map and where every domain lives. Load
  both as context before non-trivial changes; the lint/depcruise gates enforce
  the boundaries they describe.

## This repository is public

- Everyone can read the code, the history, commit messages, pull requests, workflow logs and artifacts. That is on
  purpose. Never change the visibility.
- Write commit messages and pull requests for strangers: what changed, never how to abuse what it fixes.
- Never commit a key, a real account, council or customer id, an email address, an export, someone's research, or a
  report on what is still open in production. `docs/security/PUBLIC_AND_PRIVATE.md` says what goes where. Findings go to
  the owner as a file. `docs/private/` is ignored by git.
- A key that was committed is leaked, also after deletion: tell the owner to change it at the provider.
- No control may depend on the code being secret.
- Code from a fork never runs with a secret or a write token: no `pull_request_target`, no `workflow_run` on it,
  actions pinned to a commit, keys only in the step that needs them (`npm run test:security-invariants`).

## Git workflow

- **Work on a branch and open a pull request into `main`** (owner's decision, December 28, 2026; it replaces pushing
  straight to `main`). Names: `feature/`, `fix/`, `security/`, `refactor/`, `infra/`, `hotfix/`. Start from the newest `main`.
- "Push to main" from the owner means: get it into `main` this way, and finish it. Open the pull request, wait for
  **Release gate**, merge when it is green, and check that the new version is live. Do not leave it open and call it done.
- The check has to be green for the very commit that goes in. Never skip, weaken or work around one, and never use
  "Force Promote" in Vercel. An emergency is the owner's word, and is written down (`docs/security/RELEASES.md`).
- **Several sessions work here at the same time.** One branch and one task for each session. Before merging, take in the newest
  `main` and run the tests again. Never force-push `main` or a branch you did not make, never delete or rewrite
  another session's branch, and never take back its change to settle a conflict: keep both, or ask.
- Look for open pull requests on the same files first (`gh api repos/CRONANANI/EzanaFinance3/pulls`). Only one session at a time changes the production
  database: read its state just before, because another may have changed it since.

## Phase V rules: staging, keys, exceptions, incidents (permanent)

- **Staging first** for the framework, sign-in, database rules and infrastructure, once staging exists. Until then such a
  change needs the owner's word that it may go without it. Paid infrastructure needs the owner's yes first.
- A production key never goes into a Preview or Development environment, a log, a test or a workflow that is not in the list
  of `test:security-invariants`. Staging refuses to start with one (`src/lib/env-guard/staging.js`).
- One database workflow: `docs/security/MIGRATIONS.md`. A merged migration file never changes; never edit production's record
  of migrations, and never make the "Supabase Preview" check green by renaming files.
- Email confirms an address, recovers a password and carries invites. It is never a second step: that is the
  authenticator. Do not bring back a sign-in code by email.
- An accepted weakness has a reason, an owner and an end date. Nobody moves the date without the owner. When it passes, the
  gate closes: fix the cause.
- A test, a rule or a check is never weakened to let a release through or to bring a feature back.
- Something that looks like an incident (a leaked key, someone else's data on a screen, a change nobody made): stop, keep
  the evidence, tell the owner at once in the chat, and write nothing about it in this repository.

## Production database

- When the owner approved a change, run it directly on Supabase and check it. Do not hand the file back to run by hand.
- Needs, every time: the owner's yes for that change, a backup from today that the owner has seen, the "Before" part read
  from production just now, its tests green, and the "Check" part afterwards. Stop at anything unexpected.
- Never make something work by turning off row security, a trigger, the second sign-in step or a tenant rule.
- Nothing destructive without its own yes: deleting records, purging a council, removing an administrator, changing keys.

## Ezana Echo articles — publish live immediately

- **The live Echo reader is served from the Supabase table `public.echo_articles`,
  NOT from `src/lib/ezana-echo-mock.js`** (which nothing imports anymore). The DB
  is seeded from the `SOURCE` array in `src/lib/echo/curated-seed.js`, but only
  lazily on a serverless cold start — so a newly pushed article does not appear
  until a deploy re-seeds.
- **Standing preference: whenever we create a new Echo article, make it live
  immediately.** After writing the article file and registering it (in BOTH
  `curated-seed.js` and the legacy mock), directly upsert the row into
  `public.echo_articles` via the Supabase MCP so it is live without waiting for a
  deploy. Match the column shape `toRow`/`toContentRow` produce in
  `curated-seed.js` (slug, title, excerpt, plaintext `article_body` with `[[kw:]]`
  stripped, `article_category`, `content_blocks`/`hero_image`/`tags`/`tickers`
  as jsonb, `is_featured`, `article_status: 'published'`, `read_time_minutes`,
  `published_at`). Generate the row from the article module (don't hand-transcribe
  the content) and use dollar-quoting for the text/jsonb literals.
- **Exactly one article may have `is_featured = true`** (the home-page hero). When
  a new article is featured, flip the previously-featured article's flag to false
  in the same write, and set `featured: false` on that article's source file too.
- Supabase project id: `jhdzpadfzrhiekcfgtai`.
- **New Echo articles MUST satisfy `docs/ECHO_ARTICLE_AUTHORING.md`** — in
  particular the seven core metadata dimensions (`tickers`, `sectors`,
  `industries`, `institutions`, `geos`, `assetClasses`, `themes`), each value
  justified by the article's own text. The curated-seed warning in Vercel logs
  is the enforcement backstop.
- **Use the `ezana-echo` skill (`.claude/skills/ezana-echo/`) for any Echo article or Echo page work.**
- **`docs/EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md` decides how every article looks (Dec 28 2026).** One
  layout, shared components, charts only from `src/lib/echo/figures/registry.js`. An article is data:
  no styles, no code. Choose a chart with `npm run echo:figure`; `npm run check:echo-editorial` (CI)
  enforces it.
- **Echo pictures: `EchoImage` with a `placement`, never `next/image` or `<img>`.** Masters are kept
  uncompressed and at least 1920px wide; run `npm run echo:images` after adding one (see the skill).
- **Echo is white (Dec 15 2026).** The Echo home and every article are brand-locked light for
  every reader; there is no dark Echo any more. Label text in figures that uses a data hue goes
  through `echoInk()` (`src/lib/echo/ink.js`). See the branding guide, section 10 (Charts).
- **Figure standard: every Echo article carries EXACTLY 3 figures** (blocks with
  `figureLabel`, numbered `FIG. 1/2/3`). The one exception is
  `ezana-echo-article-peter-thiel-2026.js` (frozen SEO-canonical page — keeps its
  4 figures, do not trim). Six branded figure types beyond the originals are
  documented in `docs/ECHO_FIGURES_V2.md`.

## Sonar learning capture (mandatory)

- Any pull request or commit that materially changes Sonar's research behavior, response
  quality, analytical methodology, dataset selection, evidence retrieval, chart selection or
  response composition must include a corresponding learning artifact and regression
  evaluation, or an explicit documented explanation of why no learning event is applicable.
- In practice: add or update `sonar-learning/artifacts/*.json` with benchmark cases in
  `sonar-learning/benchmarks/`, run `npm run learning:compile`, and commit the regenerated
  snapshot and evaluation; or add the commit trailer
  `Sonar-Learning: n/a <reason>`. CI (`npm run learning:policy`) enforces this for
  `src/lib/sonar/**`, `src/app/api/sonar/**` and `sonar-skills/**`.
- Never put private user, organisation, council or credential data in an artifact, never
  promote an unreviewed correction, and never describe this as model retraining: no training
  pipeline exists. See `sonar-learning/README.md` and `docs/sonar/learning/`.

## Sonar answers stay on Ezana (permanent)

- No Sonar answer tells its reader to search another site, terminal or data provider. Finding it out is Sonar's job. Where
  Ezana lacks the data, say so in one line, give what is supported, and spend no ping. The check is
  `src/lib/sonar/answer-guard.js`; a new place that writes an answer goes through it. `docs/sonar/COMPANY_EVENTS.md`.

## Sonar answers are interfaces (permanent)

Sonar responses must be designed as adaptive financial intelligence interfaces rather than generic text-based chatbot responses. Where supported by the available evidence, prioritize the primary analytical conclusion, financial values and relevant visualizations before extended explanatory prose. Use shared Ezana design tokens, compact widget-specific component variants, accurate financial formatting and progressive disclosure.

- Layout, density and order: `docs/EZANA_DESIGN_SYSTEM.md`, section 17. One set of results for page and
  assistant; what leads is decided by rules in `src/lib/sonar/presentation/emphasis.js`, never by a model.
- **A period, company or benchmark in the question wins over the one a page has selected**
  (`src/lib/sonar/portfolio/period.js`). If it cannot be answered the answer says so and does not put
  another period in its place.
- **A dataset with a page is a dataset Sonar can read.** A new one gets a source
  (`src/lib/sonar/engine/sources-live.js` reads the page's own loader), a cue, a gate, a freshness record
  and a line in `src/lib/sonar/sources/registry.js`. If its table is empty, the registry says that.

## Datasets and research relationships (permanent, December 31, 2026)

- **A page that shows data is not an integrated dataset.** From the start a new one needs: a job that reports what it could not
  read, its history, a contract in `src/lib/sonar/readiness/contracts.js` (freshness, delay, point in time), its source on every
  figure, a gate, one loader that page and research share, a cue by meaning, a method, its limits, and the datasets it could be
  joined with.
- **A job says what kind of trouble it is in.** Without its key it returns `skipped` with `not configured: <KEY>`; a retired one
  is listed in `readiness/health.js`; a row a table refuses is reported and does not lose the rest. A constraint is never
  loosened to make a job pass. A run that ended is not a dataset that is whole: look at the rows.
- **A relationship is supported only when it runs.** An entry in a registry is not one. It needs a purpose, an entity match, dates
  that line up, a calculation, a least amount of evidence, limits, the gates of every dataset in it and a figure contract
  (`src/lib/sonar/cross/`: `themes.js`, `observations.js`, `study.js`). Two datasets with one ticker are not a relationship, and
  how many there are is not a measure of anything. What cannot be supported is written down with what is missing.
- **Evidence keeps its kind:** observed, calculated, exposure, association, mechanism, hypothesis, hypothetical, documented cause.
  Two records of one origin are one. No answer sounds surer than its evidence.
- **Four dates are never swapped:** when it happened, when it was published, when anyone could read it, when Ezana stored it. A
  disclosure is not live activity, a missing value is not zero, and part of a dataset is not all of it.
- **Questions are read by meaning.** A new capability joins the composable reading (`capabilities/`, `semantic/`), with no handler
  for one example question. For the period, the question wins, then the conversation, then the page, then the default. "Last week"
  (it ended) and "the past week" (seven days back) are two periods.
- **Records being public does not open what Ezana makes of them.** A combined result keeps the strictest gate of what it rests on,
  in an answer, in a public link and in evidence recalled from earlier research.
- **Get more from data already here before paying for more.** A new source is weighed by its research value, coverage,
  reliability, the joins it allows, work and cost.

## Every answer has one shape, and a valuation is worked out (permanent, January 1, 2027)

- **One page for every answer, whatever it is about** (January 2, 2027; `docs/EZANA_DESIGN_SYSTEM.md`, section 17): margins, width
  and rhythm come from `src/components/sonar/sonar-shell.css`, rows from `AnswerGrid.jsx` and `packRows`. No answer type, company
  or person gets a container, a `max-width`, side padding, a grid or a row plan of its own. No column is left empty and no space
  is held for what is not there. A change here runs `npm run test:sonar-answer-shell`.
- **The question chooses what is drawn, and the data only allows it** (January 2, 2027; section 17, "What an answer shows"). Every
  component has a contract in `src/lib/sonar/presentation/component-contracts.js`, and `select.js` beside it picks for the page,
  the assistant and stored answers alike. Extend those two. Never add a second renderer, registry, schema or a rule for one
  company, person, country or commodity. The order of display is never shown as a confidence. A change here runs
  `npm run test:sonar-selection`.
- **Each part of a question keeps its own evidence.** An industry's results shown beside a market's history are not its exposure
  to that market, and the answer says which was measured.
- **One order on every full page:** desk summary, key figures, primary analysis, supporting analysis, interpretation and risks,
  evidence and methodology, follow-up (`src/lib/sonar/dashboard/skeleton.js`). Charts come before the prose that explains them. A
  part with nothing in it is left out with its heading and its link. The list beside an answer is built from what is on the page.
  The assistant draws the same components from the same saved run, with the models folded away.
- **"Cannot be assessed" is not an answer before the figures were looked for.** A company is found by its name in the SEC's
  register when no list has it (`entities/issuer.js`), and no ticker is ever guessed. What came back is classed by what happened
  (`engine/provider.js`: no record, not in the plan, a limit, a slow read), and the answer says which figure is missing and why.
- **A valuation runs at every depth** (`scenario/valuation-case.js`): multiples, three cash flow cases, a grid, what the price
  needs, and peers. The method fits the company: no price to earnings on a loss, book value and return for a bank, no value to
  shareholders without cash and debt, one currency. Reported, estimated and illustrative figures keep their labels. Cases are not
  forecasts, a quarter times four is not a year, and no answer says to buy or sell.
- **What a product costs, what a company is worth, a price level, a price move and a funding history are five questions.**
- **A general question needs no event.** What wars, sanctions, lost supply or recessions do to a market is answered from the
  prices on record (`src/lib/sonar/commodity/`: `ask.js`, `episodes.js`, `universe.js`, `read.js`, `studies.js`), with cases
  that rose and cases that fell. A new event goes in `episodes.js` with a month, a public source and a mechanism, and never
  with a price outcome. Changes are from the month before, correlations are of changes, and the two are separate rankings.
- **What an answer says and draws** (January 2, 2027; section 17, "What an answer says, and its maps and charts"). The question
  stays as it was typed and its reading is stored apart. No internal reference reaches a reader. One finding has one drawing. A
  map is a compact component beside its table and leads only a question about places. Every line over time is
  `SonarTimeSeries`, which reads out real observations only. A question about events and a market leads with the price and the
  events on it. Fix the shared component, never one answer. A change here runs `npm run test:sonar-refinement`.
- **A public source is on every plan.** Whether a reader may use a source is asked of `onPlan` (`engine/planner.js`) and never
  written out again. A source with no dataset behind it is open. Missing today's price is no reason to leave out the history.
- **Evidence fails one finding at a time.** A source that does not answer costs the figure that rests on it and is named there.
  An answer that read something never returns only that it could not verify something else.
- **A trained reading stays a candidate** (`sonar-learning/candidates/`) until a person turns it on after questions nobody tuned
  against. Nothing that answers a question may import it.

## Sonar white identity (permanent)

- Sonar is permanently white in light and dark accounts: every Sonar surface root carries
  `.sonar-theme` (never `.force-dark-theme`). Colours come from the `--sonar-*` palette in
  `src/app/theme-variables.css` (the only place its values live); the shared layout,
  card material and metric density are in `src/components/sonar/sonar-white.css`. New Sonar
  components inherit both; no scenario gets its own light stylesheet. Validate contrast on the
  composited card. See `docs/sonar/design/SONAR_WHITE_THEME.md`;
  `npm run test:sonar-white-theme` enforces it.

## Application context and authorization (permanent)

- `docs/AUTH_AND_APPLICATION_CONTEXT.md` is the canonical design; `src/lib/app-context/` is the only
  place the active version (Personal, Partner, Organization) is decided.
- Account roles never decide the active context on their own, and admin status never selects a
  version. The sign-in door or an explicit switch does.
- The context never grants permission. Every page and API checks partner status, membership or
  admin rights on the server, whatever the context says.
- Shared pages read the canonical context: `useAppContext`, `usePartner().isPartner` and
  `useOrg().isOrgUser` ("is using") in the browser, `requestContext` / `contextSeat` on the server.
  `hasPartnerAccess` / `hasOrgAccess` ("may use") are only for offering a switch.
- Every administrative route handler is `withAdmin('operation', …)` (`src/lib/admin/guard.js`), listed
  in `src/lib/admin/operations.js` with one capability. Nothing else decides admin rights: no email
  list, token role, `user_metadata` or shared secret read anywhere else. `docs/security/README.md`.
- Never add a bypass or a capability that opens every council, account, portfolio or conversation.
- A machine credential is named, runs only the operations listed for it, and never stands in for a
  person. Sensitive operations are for people.
- Partner access needs an active `partners` row (`isActivePartner`). `profiles.is_partner` and
  `app_metadata.partner_role` are labels: never decide access from them.
- Changes to admin roles, sign-in, context, billing access, council membership, service-role queries
  on private data or database access rules need a test that shows the wrong person being refused.
  Production roles, memberships, partner status and access rules change only with the owner's
  approval; proposals live in `docs/security/sql/`.
- Council data stays scoped to one council the caller is an active member of.
- Hiding something in the interface is not authorization.
- No email-specific behaviour. No permissions in browser storage.
- Every feature that differs between versions needs a case in `npm run test:app-context`; every admin tool
  passes `npm run test:admin-security`.

## Security invariants (permanent)

- One system decides who administers: `admin_users`, through `src/lib/admin`. No list, claim, secret or
  fallback beside it. Empty, missing or unreadable means nobody.
- Never decide access from anything a user can edit, from a paid plan alone, from administrator status
  (for a council) or from a partner flag. Private data needs proven ownership or active membership.
- A check that cannot be answered refuses. Never treat an error as "allowed" or "not locked".
- Private Sonar work never enters shared memory: classify it in `src/lib/sonar/data-scope.js`. A new
  source is private until it is added to `PUBLIC_SOURCES` on purpose.
- Research is published by link only from the server's record of where and from what it was made
  (`isPublishable`, `sonar_run_public`). What else the account may open never helps or hinders. A follow-up is
  never less private than what it follows. A public page never shows what a browser saved.
- A new table, view, browser-callable function or bucket needs a line in
  `docs/security/protected-resources.json` (`npm run test:protected-resources`).
- An archived council (`organizations.is_active = false`) admits nobody. Resolve a seat with `getOrgMemberForUser`
  or check `councilIsOpen`; a database helper leaves out `archived_council_ids()`. Nothing deletes a council's records
  automatically (`docs/security/COUNCIL_RETENTION.md`).
- No Server Action before the framework upgrade; a plain form posts to a route. No new exception in
  `scripts/check-dependencies.mjs` without a reason and an end date. Every CI job is behind "Release gate".
- A public research page is the text its owner approved (`public_page`), never rebuilt from the research.
- A decision about a council's records is a line in `council_decisions`, never changed or deleted.
- A link is made only by `/api/sonar/saved/[id]/publication`, after the reader saw the page and it was screened
  (`src/lib/sonar/publication.js`). Never send private research to a model to screen it.
- A database change that alters people's choices runs once, recorded in `security_changes`, never judged by the data.
- A sensitive operation needs its permission and an audit entry, or it does not run.
- Nobody changes another member's vote, or the words of another member's research.
- No secret in the repository, a log, a report or a chat.
- A governance rule in the database holds for the service role too. No exemption for "the server", for
  `pg_trigger_depth()` or for a setting a caller could send. When a rule and a route disagree, fix the route.
- A pitch changes stage only in `/advance`, `/decision` and `/stage` (exit only). A decision needs its
  closed vote. A missing meeting is not an open vote, a missing run is not public research.
- Applicants, scores and application forms are read with the server's client after `applicantScope` or
  `isRecruiter` (`src/lib/org-interviewers.js`), never with the member's own client.
- Recovery never leaves a rule switched off: correct forward, pause the feature, or one supervised
  transaction with the owner's yes (`docs/security/README.md`).
- A production database change is a file in `docs/security/sql/` with a check and a recovery section, a
  test in `test:security-db` or `test:security-db-final`, and the owner's approval. Correct forward; never reopen one council to
  another.
- `npm run test:security-invariants` keeps a test behind each rule. What a test cannot judge needs a
  person's security review. `docs/security/README.md`.

## Professional profiles (permanent, January 2, 2027)

- `docs/PROFESSIONAL_IDENTITY_AND_NETWORK.md` is the plan and its state. A phase is called open only when it works in production.
- Everything a reader gets goes through `viewOf` (`src/lib/professional/model.js`). Private until the owner turns on that one audience; each
  choice is a line of consent that is never edited. No backfill makes or opens a profile.
- Publishing, approving, crediting and consent are steps in the database (SQL 23), never a plain write from a route.
- A council's record is never shown, linked or copied by a profile. Credentials come from records, never from a form.
- Hosting, judging or sponsoring a competition never gives access to people who look for work. An employer is a verified membership
  (SQL 24), never a name, and each look asks `employer_can_see` again. People are never scored or ranked.
- A council's public page is `councilView` (`src/lib/councils/model.js`, SQL 26). One that nobody claimed shows no result, figure or person, and
  is never called a customer or a partner. A page asks who is signed in with `getPageUser()`; `getCurrentUser()` needs a request.

## Org (university) surface

- `src/lib/orgMockData.js` was deleted in the QA remediation (ORG-6): the Team
  Hub calendar is built from real meetings, tasks and assignment due dates
  (`src/lib/org-team-calendar.js`). Real permission config lives in
  `src/lib/org-permissions-config.js` (`PERMISSION_TIERS`,
  `getMemberPermissions`, `canFlagPositions`, `getManageableOrgPeers`); grants
  are enforced server-side via `memberHasPermission` in
  `src/lib/org-permissions-server.js`.
- All org fund surfaces read one source of truth — `org_positions` via
  `getOrgPositionBook` (`src/lib/org-position-book.js`). Flag routing resolves
  from the real org chart (`resolveFlagRoutingDb` in `org-trading-server.js`).

## Git remotes — canonical repo (non-negotiable)

- The ONLY push target is `https://github.com/CRONANANI/EzanaFinance3.git` (`origin`). Vercel production deploys from it.
- `CRONANANI/cronanani` is this repo's **former name** — GitHub redirects it to `EzanaFinance3` (it is the same repo, not a separate mirror). Always use the canonical `EzanaFinance3` URL; never rely on the old name, and never treat anything else as source of truth.
- A husky `pre-push` hook (`.husky/pre-push`) enforces this: pushes to any remote whose URL is not `EzanaFinance3` are blocked. If a push is blocked, the fix is `git remote set-url origin https://github.com/CRONANANI/EzanaFinance3.git` — not bypassing the hook. `ALLOW_MIRROR_PUSH=1` remains as an explicit escape hatch.
- After every push, sanity check: the commit SHA at the top of `git log origin/main` should appear in the next Vercel deployment's "Cloning …" log line.

## Mandatory Ezana UI/UX and Design System Protocol

`docs/EZANA_DESIGN_SYSTEM.md` decides how every signed-in page looks, for members, councils, partners
and administrators. It is a requirement, not a reference. The signed-in Home page is the visual model.

Before creating, changing or extending anything a person sees:

1. Read that document. For Echo use the `ezana-echo` skill, for Sonar `docs/sonar/design/SONAR_WHITE_THEME.md`.
2. Find the shared component, the page container, the tokens, the chart settings, and the button,
   search, dropdown and table that already exist (its section 12). Reuse them.
3. Plan light, dark, phone, keyboard, and the loading, empty and error states with the feature, not after it.
4. If a shared piece falls short, correct it there. Do not style one page around it. A new pattern goes
   into the shared folder and into the document in the same pull request.
5. When the owner corrects something that recurs, look for it on the other pages and fix the cause. Decide first
   whether it is a principle, a shared piece, one product, one page or a passing choice (section 16).

What wins when things disagree: the task, the design system, the shared components, Home, feature
documents, the page as it is. A page that looks different today is not a precedent.

Never again on any page: outlined, shadowed, grey or green boxes around a section; a dark search
field in light mode; tall figure tiles (use `SummaryMetrics`, or `OrgKpi` on council pages); a track behind
a switch; grey table headings; see-through menus; black primary buttons (emerald) or full-pill filters;
a green that is not a token; glow; page margins of its own; icons other than Bootstrap Icons.

**Council workspace (permanent, January 2, 2027; the document's section 18, `npm run test:org-workspace`).**

- Key figures on a council page are `OrgPageTop` with `OrgKpi` (`src/components/org/shared/`): one row at every size and count,
  columns as wide as their words, scrolling inside itself. They fold away and leave no space. No page draws its own strip, and a
  new page key goes in `KPI_PAGES`. A compliance warning stays on screen when the figures are folded (`alert`).
- One sidebar (`TeamHubSidebar`): three sections (Team Hub, Investment Network, Professional) from one list (`ORG_NAV_SECTIONS`), and a page
  is listed only once it works. Expanded, compact, hidden; a side panel on small screens. `OrgShell` keeps it on pages others open too, for
  a verified member only. Pages adapt by container width.
- These choices are display only, in one cookie. They never decide access, and no permission is read from them.
- Space has a reason or it goes: content sets heights, short sections are not stretched, shared row ratios, no filler, no negative
  margin over a gap. Fix the cause in the shared piece and look at the other pages.
- A difference between two returns is "Excess return" in pp, not alpha. Sonar's engine and answers are not part of this.

`npm run lint:design`, `lint:cards`, `lint:branding`, `lint:type` and `scripts/check-page-canvas.mjs` enforce it in CI.
Exceptions need a functional reason in the document (section 13). No blanket `border: none !important`, no override stylesheet,
and never remove a focus ring.

**Every dashboard (permanent, January 2, 2027; the document's sections 9 and 19, `npm run test:dashboard-system`).**
These hold for retail, partner, council, dataset and admin pages:

- **Composition.** Order by what needs an answer, then what explains it, then detail. Width follows content. A section keeps
  its own height; a long table takes its own row before a neighbour is left with empty space.
- **Space.** An unexplained gap is a fault. Correct its cause in the shared piece, never with a negative margin or a rule for
  one page. Empty states are a line or two, loading shapes match what replaces them, folded parts take no room.
- **Figures.** One metric component with four looks (standard, institutional, analytical, featured). Numbers are written by
  `src/lib/format/financial.js`. No local `toFixed`, tile or KPI style.
- **Names.** Excess return is a difference and is in pp. Alpha is adjusted for risk. Correcting a label never changes a stored
  field or a past record.
- **Width.** No sideways page scroll, and no column dropped without a way to open it.
- **No boxes.** Space and type separate sections, and at most one hairline.

## Branding contract

- Typography, colour and radius run off the tokens in `src/app/theme-variables.css`:
  the `--type-*` ramp (eyebrow, page title, section, card title, body, caption,
  micro, value-lg, value-sm), the brand colours, and `--radius-sm/md/lg/xl`
  (**4 / 8 / 12 / 16px** — that file is the only place in the repo allowed to
  declare them, and the guard fails a second declaration anywhere in `src/` or
  `app-legacy/`). The legacy tree runs on its own, larger rem scale under
  `--legacy-radius-*`; it is private to `app-legacy/` and nothing in `src/` may
  use it. Tailwind's `rounded-sm/md/lg/xl` utilities are a **separate** scale
  (`borderRadius` in `tailwind.config.js`, 8/16/24/32px) and deliberately do
  not track the tokens — `rounded-lg` is not `var(--radius-lg)`.
  Charts read their presentation props from `CHART` in `src/lib/chart-theme.js`.
- `npm run lint:branding` (`scripts/check-branding.mjs`, wired into CI) enforces
  it: no raw brand hex in CSS, no `var(--border-color|--text-tertiary|--mono|--sans)`
  (none of those tokens exist), no raw JetBrains/Jakarta font stacks, recharts
  axis ticks pinned at 11px, `border-radius` in the 2 to 18px band on the
  token scale (the guard reads that scale out of `theme-variables.css` rather
  than hardcoding it, so it can only ever enforce what the app paints), and a
  single declaration site for the scale. Sanctioned exceptions (Echo's
  `--echo-*` system, the broadsheet `--bs-*` palette, device chrome, standalone
  document generators) and the pending hand-review list are documented at the
  top of the script.
- `docs/EZANA_BRANDING_GUIDE.md` is the Branding and UI Guide: one document
  for the brand and design rules (Part A) and for how pages are built
  (Part B: the ds library, buttons, cards on the canvas, tokens, the
  pre-ship checklist). On an application page `docs/EZANA_DESIGN_SYSTEM.md` wins.
