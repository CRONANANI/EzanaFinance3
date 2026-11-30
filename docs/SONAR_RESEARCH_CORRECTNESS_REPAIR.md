# Sonar research correctness repair (P0, Nov 30 2026)

## The failure

Quick ping: "Which semiconductor companies have operating margins above 25% and increasing
institutional ownership breadth?" The Desk Summary ranked national policy interest rates. Top
Matches #1 was Macro indicators ("Highest policy interest rate"), and a generic "Most widely
held by funds" dataset card sat in the right rail.

## Root causes (reproduced, each with a failing test before the fix)

1. **Substring theme match.** The macro router's `rates` cue ended in `|tightening|easing`
   with no word boundary. "incr**easing**" matched, so the router tagged the question as a
   monetary-policy question (`themes: ["rates"]`, families `policy_rate, inflation, fx`).
   `rates` is a strong theme, so `isMacroRelevant` returned true and the macro retriever
   returned policy-rate rankings. The landing pipeline admits macro rows by construction
   ("chosen by the macro router"), so they became the top match and the brief's evidence.
   The same pass closed other substring traps: `tensions` (extensions), `annex`, `metals`,
   `depreciat`/`appreciat` (depreciation and amortization read as a currency move), and
   `staple` (consumer staples read as food security).
2. **Cache key collision.** For an open question that names an industry, query understanding
   echoes the question as its display title. `canonicalPing` covered every display word, so
   the residual was empty and the key was `open_question|industry:semiconductors|` for every
   semiconductor question. Any earlier semiconductor answer (for example one about rates) was
   served for this one for the cache TTL.
3. **No contract between question and answer.** A computed question (a screen over filed
   figures and 13F holdings) was answered by Quick synthesis from whatever retrieval
   returned. Quick corpora (Echo, Congress, contracts, markets, sanctions, macro, org notes)
   hold no company fundamentals or 13F breadth, so a correct Quick answer was impossible.
   Nothing checked that the evidence bore on the question.

Not the cause, checked: session or org leakage (the answer cache excludes org corpora and
the org retriever runs under RLS), stale async responses (the client drops any response
whose ping id is not current), and the Compose panel (it was auto-configured, not run).

## Fixes

- `macro/catalog.js`: word-bounded cues. `macro/route.js`: `isCompanyScreenText`; a company
  screen is macro only when it names a macro series outright (interest rates, inflation, FX,
  GDP, tariffs, oil or commodity prices, the Fed).
- `canonical-ping.js`: display words are covered only when the display is the entities in
  words, not the question echoed back. Cache versions bumped (`landing:v9`, `sonar:qa:v3`) so
  collided entries are never served.
- `answer-contract.js` (new, pure): `questionContract`, `admitEvidence`, `answerOutcome`
  (valid / partial / clarification / insufficient / mismatched), `contractNextSteps`,
  `normalizeScreenText`, `composeSuggestion`.
- `/api/sonar/landing-query`: a computed question is handed to standard research (where the
  Composer runs the screen) when the host runs it; a Quick ping gets `computedRequired` with
  the contract. No reservation, no quota, no synthesis call.
- `/api/sonar/query`: evidence admission before marking; a computed question writes nothing
  from retrieval and returns `computedRequired`; rejected items ride the payload with reasons.
- Landing pipeline: macro rows are rejected for a company screen that does not ask for them.

## Screening semantics (deterministic, Composer `runScreen`, unchanged engine)

- Operating margin = operating income / revenue, from filed SEC annual figures, latest fiscal
  year on one basis for every peer. A company without both figures is "no data" for the
  filter, never passed or failed.
- Ownership breadth = distinct 13F managers holding the security. Breadth change = current
  quarter minus prior quarter, counted only among managers that filed in both (comparable
  filers), from the effective-filing view (amendments resolved, duplicates collapsed).
  Ownership share and value are not computed and the screen says so (resolution: proxy).
- Conditions intersect at company level, in the order the question states them. A condition
  no dataset holds is listed as not evaluated. Unrelated companies are never added.

## Known gaps, stated

- "decreasing institutional ownership" is not yet read as a screen condition by the
  canonical intent; it falls through as a plain question (no macro misroute).
- A debt/equity condition in a bank screen is not extracted into requirements; the screen
  runs the conditions it can read and does not claim the other.
