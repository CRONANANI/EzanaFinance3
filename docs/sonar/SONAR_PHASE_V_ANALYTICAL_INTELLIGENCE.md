# Sonar Phase V: analytical research intelligence

December 28, 2026. No paid model request was made for this work, and reading questions with a model
(Stage C) stays off.

## What needs the owner

| Item                                       | State                                                                                                                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/security/sql/9_SONAR_MODEL_USAGE.md` | Written and tested on a local database. **Not run.** Until it is, answers are written as before under the limits on questions, and nothing counts model calls in one place |
| Stage C (`SONAR_MODEL_INTENT`)             | Off. Turning it on takes three things: SQL 9, the `intent` row switched on, and the Vercel setting                                                                         |
| Council library and plans                  | A member now reads a council report as their own plan shows it. See "Security of stored research"                                                                          |

## What changed in the architecture

The order of a run is the same. One step was added between reading evidence and writing.

```
question -> rules -> meaning -> uncertainty -> plan -> sources
         -> gaps -> one more bounded round -> relationships, explanations, timeline, completeness
         -> writer -> figure checks -> audit -> dashboard
```

The new step (`src/lib/sonar/reasoning/`) is fixed code. It calls no model and costs nothing to run.
Its result travels as one more panel, so the widget, the full page, saved copies and history draw it
with the components they already had. A simple question produces nothing here and its answer is unchanged.

## Capabilities added or extended

- **Unclear questions** (`semantic/uncertainty.js`). The fallback that read the two nearest capabilities
  is gone. When nothing is certain, Sonar now either reads the clearly leading meaning and says how it
  read the question, combines meanings that stand out together, gives an overview when an overview was
  asked for, or asks one short question. A question back reads nothing and is not counted.
- **Stage C** (`semantic/model-intent.js`). The fields are now: primary and secondary questions, named and
  carried entities, relationships, measures, horizon, assumptions, premises to test, required evidence,
  ambiguity, unsupported data and depth. Every value is checked against the registries. A company the
  question names is never replaced by one from the page or conversation.
- **A price that disagrees with results.** "Why did Microsoft fall while revenue grew?" was read as a
  question about results. It is now read as a price question with results as its second part.
- **Company events**, the timeline, relationships, explanations and completeness, below.

## Iterative planning

After the planned sources answer, `gaps.js` compares them with what the question needs and names each gap:
no figure to measure against, no earlier period, no market or peer comparison, periods that do not match,
a divergence nothing explains, findings that conflict, an assumption not in the evidence, a company with
no evidence, no company events, or a figure without its size.

| Depth    | Extra rounds | Sources a round | Time a round |
| -------- | ------------ | --------------- | ------------ |
| Quick    | 0            | 0               | 0            |
| Standard | 1            | 2               | 6 s          |
| Deep     | 2            | 3               | 12 s         |

`SONAR_RESEARCH_ROUNDS`, `SONAR_ROUND_SOURCES` and `SONAR_ROUND_MS` can lower these and never raise them. The
writer's time is reserved first. A source runs only if it addresses a named gap, is in the reader's plan,
was not excluded by the reader and has not been read. Everything already retrieved is kept.

## Relationship methods

`relationships.js` holds 14 fixed calculations: revenue against operating income, margin, segments and
the share price; capital spending against operating cash, free cash flow and later revenue; the earnings
multiple against expected growth; margin against peers; obligations against revenue and the largest
agency; reported shares against value, and holder concentration; export rules against revenue by region.
The history of a company's own multiple is listed and marked as not read outside deep research.

Each gives both figures, both periods, what the result means and what it does not show. It is not
calculated when the periods do not match (fiscal years must be a year apart, a company year must end
within six months of the federal one, the number of 13F managers may not differ by more than 5%) or when
a base is a loss or zero. None says one side caused the other. The thresholds that turn a figure into a
word ("concentrated", "demanding") are judgement and are written beside each calculation.

Portfolio relationships were already calculated by `portfolio/analytics.js` from private holdings. They
were not copied into the shared step.

`hypotheses.js` tests nine explanations, for questions about a cause, a divergence, a risk or doubt. Each
has a mechanism, what supports it, what counts against it, what was not read and a limit. The status is
supported, partly supported, contradicted or unresolved, by fixed rules, with no probability.
"Supported" is shown to readers as "Consistent with the evidence".

## Evidence synthesis

Every calculated record names the sources it rests on, both periods and its limits, and carries them into
the citation, the stored run and any plan check. `completeness.js` records, for each part of a question,
which sources answered, were empty, failed or are not in the plan, what was calculated, and one of six
states in words. The writer is told to open with the joint conclusion, state each figure once, keep each
explanation's status, say which part is open, and keep facts, calculations, interpretation and
supposition apart. The reader's Elo still changes depth of explanation only.

## Corporate intelligence

`corporate/filing-facts.js` reads the filing itself: the section under each 8-K item and the press release
in exhibit 99.1. A fact is the filing's own sentence, with the figures and dates found in it, whether it
speaks of the future, and its place. Accession, filing date, event date, effective date and address are
kept. Each read says what it did not cover.

At most three filings are opened in a standard run and six in a deep one, within the source's time limit
and the existing SEC throttle, and kept for thirty days. Only a file of the same filing on `www.sec.gov`
is opened.

**An insider filing's title no longer establishes who runs a company.** It is shown as "signed as … on
[date]" with a note that it does not show who holds the post today. A filed appointment that has taken
effect does establish it.

`timeline.js` keeps five kinds of date apart: happened, takes effect, filed, reported and period end.

## Model usage accounting

SQL 9 adds one row for each call, one row of limits for each purpose, and a function that counts and
reserves in one locked step, so parallel copies of the app cannot pass a limit together. It covers
requests, people, councils, cost and calls in flight, by UTC day. Calls to read intent, write research
and review it are counted apart. A failed call counts, because it was sent. Tokens and cost come from the
provider's own count, and an estimate stands in until then. No question or answer is stored.

- **Off switch:** one row in the database, or `SONAR_MODEL_CALLS=off`.
- **When the count cannot be made**, no call is made and the answer is built from the evidence.
- **Admin:** `GET` and `POST /api/admin/sonar/models`, with the `platform.configure` permission. Changes are
  audited.

## Security of stored research

`presentation/stored-access.js` is now the one rule for every stored copy the server returns: history, saved
research, a council report and its versions, the library list and its search, and what a council workflow
quotes or sends. It removes evidence from datasets outside the reader's plan, then every finding, figure,
chart, relationship and calculated record that rests on it. Free text that cites nothing is withheld when
anything else is. A panel whose source is unknown is withheld. If the plan cannot be read, the free plan
applies.

- Before this, only history was limited. A saved copy or council report returned everything.
- Stored rows are not changed, so taking the plan again brings the whole answer back. Downloads are not touched.
- **Council reports follow each member's own plan**, so a member on a lower plan sees less of a colleague's
  report than its author does.
- A public link can only be made from an answer the owner's plan includes now. A link made earlier keeps
  showing its short text after a downgrade: the public page never learns who the owner is, and changing
  that needs a database change. It never shows charts or figures.

## Components

The answer layout is unchanged. Four lists use the existing record component: possible explanations
(with what supports and counts against each), how the figures relate, what happened when, and how far each
part was answered. At most three appear, after the first chart, and only when there is something to show.

## Learning

`learning/candidates.js` counts recurring weaknesses over personal runs made from public data, in five
kinds: checks in code, reading the question, choosing evidence, getting evidence and showing the answer. It
reads ids on the plan, never a question, answer, person or council. It needs five runs before it names a
pattern. It writes nothing and activates nothing. Results are on `/admin/sonar-learning`. A lesson still
needs a reviewed artifact, its tests and approval. The three approved lessons are unchanged.

## Results on the routing sets

With the meaning stage: development 60 of 61, validation 45 of 45, and later sets 64 of 65, 47 of 50, 53 of
54, 39 of 50 and 14 of 30. The last set scored 11 of 30 on its first run. The tentative rule was chosen
after seeing these sets, so the change from 11 to 14 is not independent evidence. The price rule above did not change
these counts.

## Limits

- Filing contents were tested on written examples in the format of real filings. No live SEC filing was
  read during this work.
- Sentences are chosen by pattern. An unusual filing gives fewer facts and says so.
- The stored 13F history holds one quarter for some companies, so change in ownership is often not
  calculated.
- Past valuation multiples are read only in deep research. Market share, subcontracts and what investors
  expected before a move are not in the data.
- Older composed results do not record what they rest on and are judged by their own words.
- The thirty definitions in `finance/terms.js` still need a person's review.

## Tests

New: `test:sonar-model-usage` (the SQL on a local database, with parallel connections and wrong roles
refused), `test:sonar-reasoning` and `test:sonar-stored-access`. Extended: `test:sonar-corporate`,
`test:sonar-capabilities` and `test:sonar-stored-dashboard`. The first and third also run in the security
job.
