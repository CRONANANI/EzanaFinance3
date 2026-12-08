# Congressional trading content strategy

## Principles

- Every claim is traceable to a filing, a public dataset or an official
  source, with dates. No allegations, no motives, no "latest" without a date.
- Ranges stay ranges; no portfolio values, net worth or personal returns.
- Pages earn their URL: no thin or near-duplicate programmatic pages.

## Profiles (programmatic, quality-gated)

187 members pass the threshold today (12+ disclosures, 3+ securities). They
share one template but differ in substance: their own rows, owners, delays,
securities, connections and committees. Members below the threshold render
for readers and stay out of the index.

Candidates for the next manual review (most rows, recent activity): Josh
Gottheimer, Gilbert Ray Cisneros Jr., Lisa C. McClain, Daniel S. Goldman,
Susie Lee. Check each for parser artefacts before promoting it anywhere.

## Politician–ticker pages

Build only when a pair has enough rows and original analysis to stand alone.
Nancy Pelosi and NVDA (15 rows, 6 option lines) is the first candidate, once
the option details (strike, expiry, contracts) are parsed from the PDFs and a
price-context method exists. Until then the profile's `?ticker=` view
(noindex, canonical to the profile) serves the query.

## Ezana Echo

Write an Echo piece when a new filing is material (large range, options,
unusual delay, a cluster across members), not for every row. Each article:

- cites the PDF, names the transaction and filing dates;
- separates what was filed from analysis;
- links the canonical profile and relevant company research;
- passes the Echo authoring standard (docs/ECHO_ARTICLE_AUTHORING.md) and the
  fact-check manifest before publishing.

No current published Echo article covers Pelosi's filings; the drafts that
mention congressional trades still carry VERIFY markers, so the profile does
not link them yet.

## Distribution (voluntary, editorially relevant)

- A citable methodology page (how rows are cleaned, merged, dated) built from
  the architecture doc.
- Outreach to finance educators, student-managed funds and data journalists
  with the methodology and specific findings; no paid links, no reciprocal
  link schemes, no required links from university partners.
- No automated posting to Reddit, X or LinkedIn.
- Downloads: the underlying filings are public records; a CSV export of a
  profile is possible, but rows from the commercial feed must be excluded
  unless its licence allows redistribution.
