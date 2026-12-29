# Ezana Echo — Article Authoring Checklist

> **Layout, components and chart choice: `docs/EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md` (Dec 28 2026).** Where this file differs from it, that one wins.

Every new Echo article (`src/lib/ezana-echo-article-*.js`) MUST satisfy this
checklist before it ships. The metadata card renders the seven core categories
on **every** article; an empty core dimension shows as an em-dash in the UI and
logs a warning during the curated seed — treat that warning as a publishing
defect, not noise.

## The honesty rule (outranks everything below)

A metadata value must be justified by the article's **own text**. Never invent
an entity to fill a slot. If the article genuinely mentions no institution (for
example), leave the array empty and add a one-line code comment explaining why —
the sidebar still shows the category as an em-dash, which is the honest outcome.

## 1. Seven core metadata dimensions — non-empty

Each of these must be present and non-empty (or carry an explicit justifying
comment if honestly empty):

| Dimension      | Location            | What it holds                                         |
| -------------- | ------------------- | ----------------------------------------------------- |
| `tickers`      | top-level key       | Market symbols of companies discussed (US-listed/ADR) |
| `sectors`      | `meta.sectors`      | GICS sectors the piece is about                       |
| `industries`   | `meta.industries`   | GICS sub-industries named/implied by the text         |
| `institutions` | `meta.institutions` | Named non-government orgs/companies/labs/exchanges    |
| `geos`         | `meta.geos`         | Countries/regions in the text                         |
| `assetClasses` | `meta.assetClasses` | Equities / Commodities / Fixed Income / …             |
| `themes`       | `meta.themes`       | Cross-cutting narratives (e.g. Geopolitics)           |

Government bodies (CDC, OPEC, a central bank) belong in `meta.government`, **not**
`institutions`. An article that names only government actors may honestly leave
`institutions` empty.

## 2. Optional dimensions — fill where the text supports them

`meta.investors`, `meta.government`, `meta.datasets`, and `meta.markets` render
only when non-empty. Populate them whenever the article's text justifies it;
otherwise leave them empty (they stay hidden).

## 3. Registration steps

A new article must be registered in all of:

- The legacy mock (`src/lib/ezana-echo-mock.js`) — for any code still reading it.
- The curated seed `SOURCE` array (`src/lib/echo/curated-seed.js`).
- The subcategory / keyword maps the reader uses for `[[kw:]]` inline entities.
- Per the repo's standing preference, upsert the row into `public.echo_articles`
  via Supabase MCP so it is live immediately (see `CLAUDE.md`).

## 4. Enforcement backstop

`curated-seed.js` logs a non-fatal warning for any article missing a core
dimension:

```
[echo] curated seed: "<article-id>" has empty core metadata dims: institutions, tickers
```

This appears in Vercel logs on every seed pass. A warning for a NEW article is a
defect — fix the article module (add the text-justified value, or a justifying
comment for a defensible empty).

## 5. Figure standard: 6 to 10 figures, evenly distributed

Every published Echo article carries a **minimum of 6 and a maximum of 10
figures** from the signature catalog. Legacy `chart` blocks count toward the
total; `stat-grid`, `callout`, `quote`, and `image` blocks do not.

Figures must be **evenly distributed** through the body:

- The first figure appears in the **top third** of the article.
- **No two figures are adjacent** (at least one prose block between figures).
- **No run of more than 6 consecutive non-figure blocks** anywhere in the body.

FIG. 1 is normally the primary story figure (usually a time-series).

**Standing exception:** `ezana-echo-article-peter-thiel-2026.js` is frozen at
its 4 figures (labelled through `FIG. 5`) as an SEO-canonical page. Do not
trim it, do not extend it, and do not count it against this standard. The
enforcement script hard-codes it as an exception.

**Applies historically.** This standard governs new articles immediately, and
all previously published articles are being retrofitted to it in batches on
`feat/echo-figure-retrofit-*` branches. Until that retrofit finishes, most of
the existing catalog fails the check, which is why the check runs manually and
in retrofit QA rather than in the commit hook.

Enforcement: `npm run check:echo-figures` (or
`node scripts/check-echo-figure-count.mjs`). It exits 1 on any violation; pass
`--report` for inventory mode, which lists violations and always exits 0. The
script reads block `type:` values in source order, so it sees the real body
sequence rather than a declared count.

Beyond the original figure types, six branded chart types are available —
`radial-stack`, `variable-pie`, `bubble-field`, `multi-axis`, `tile-grid`,
`market-treemap` — with schemas and examples in `docs/ECHO_FIGURES_V2.md`. Every
figure's data must be justified by the article's own text (the honesty rule
above); never invent values to fill a chart type.

Before writing a figure, state its `intent` and run `npm run echo:figure`. Then run
`npm run check:echo-editorial`: a new article must pass it without a warning.

## 5a. Stat grid: exactly 4 stats

The `stat-grid` block near the top of an article carries **exactly 4 stats**,
not 3 to 5. The reader renders them as one centred row of four equal tiles
(two by two on phones), with label, value and change aligned across tiles, and
never renders more than four. Every value must be justified by the article's own
text. `npm run check:echo-stats` (`scripts/check-echo-stat-grid.mjs`) fails any
`stat-grid` whose `stats` array is not length 4; the frozen
`ezana-echo-article-peter-thiel-2026.js` is exempt.

## 6. Partner byline (optional)

Paid content partners declare a top-level `partner` field on the article
module:

| Field     | Type               | Description                                              |
| --------- | ------------------ | -------------------------------------------------------- |
| `partner` | `{ name, handle }` | Content-partner byline; omit entirely for staff articles |

- `name` is the partner's full name (also used for the article's `author`
  string); `handle` (e.g. `'@stephthefounder'`) is preferred for display.
- The curated seed folds `partner` into the existing `article_meta` JSONB — no
  schema change, no dedicated column. The metadata card ignores it; the hub
  feed card renders a "PARTNER · @handle" chip on the hero image.
- Disclosure is deliberate: the chip always says "Partner" explicitly. See the
  "Partner Bylines" section in `Ezana_Echo_Skills.md` for the full standard.

## 7. Globe rail scroll sync (optional `sectionAnchor`)

Articles that carry a `globeRail` get scroll-synced city cards for free: the
renderer maps each card to the FIRST h2/h3 section whose text mentions the
card's `name` (word-boundary, case-insensitive), falling back to `region` then
`country`. Cards that never match simply never activate; sections without a
card of their own keep the previous card active (sticky relevance). No
authoring work is required, and existing/frozen articles must NOT be edited
for this.

For a future article where auto-detection would pick the wrong section (e.g.
the city is named in several sections but the card belongs with a later one),
a card entry may declare an optional explicit anchor:

| Field           | Type     | Description                                                                                 |
| --------------- | -------- | ------------------------------------------------------------------------------------------- |
| `sectionAnchor` | `string` | Optional. Slug of the h2/h3 heading this card belongs to; overrides first-mention detection |

The slug is the heading text lowercased, punctuation stripped, spaces to
hyphens (the same id the Contents rail links to; inspect the rendered
heading's `id` attribute to copy it exactly). An anchor that matches no
section falls back to auto-detection for that card.

## Date style (Nov 18 2026)

Dates read month first with an ordinal day: "November 2nd", "November 2nd,
2026", "Aug 5th, 2026" (listMeta), never "2 November". Write new articles this
way. Existing articles and stored rows are rewritten for display by
`src/lib/echo-dates.js` (`usDatesDeep`, applied in `src/lib/echo-data.js` and
the keyword popup), and `formatPublishedDate` renders "November 2nd, 2026".
