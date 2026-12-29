---
name: ezana-echo
description: How to write, lay out, chart and publish an Ezana Echo article on the one editorial system every article shares. Use whenever creating or editing an Echo article, its hero image or its figures, or changing any Echo article page component.
---

# Ezana Echo articles (v3, Dec 28 2026)

Echo is one publication, not a set of individually designed pages. The framework is standard, the
words and data are unique, and a chart is there because it answers a question. The reference
article is "The Biggest M&A Deals of 2026" (`biggest-ma-deals-2026`).

Read with this:

- `docs/EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md`: layout, components and charts in full. It wins on design.
- `docs/ECHO_ARTICLE_AUTHORING.md`: honesty rule, the seven metadata dimensions, registration.
- `docs/product-specs/Ezana_Echo_Skills.md`: fields, partner bylines, keywords, entities, tone.

## The rule behind every other rule

An article is data. It holds words, numbers, sources and block types. It never holds a class name, a
colour, a margin, HTML or code, and it never gets its own component. If an article seems to need
one, improve the shared component so that every article gains.

Do not change published headlines, claims, figures, dates, authors or sources as part of design
work. `peter-thiel-worldview-2026` is frozen.

## What every page looks like

- **White**, the same token as the navigation bar. No grey page, no tinted panels.
- **Same margins on every article.** From 1280px: Contents, body, globe column. The globe column is
  reserved even when an article has no `globeRail`, so the text always starts in the same place. Never
  add a width variant for one article.
- **Same rhythm**: 20px between paragraphs, 48px above a section, 40px around a figure or callout,
  16px to a caption. These are `--echo-space-*`; components take their space from them.
- **Lines, not boxes.** Callouts and dossiers have a thin emerald top line. Figures, related articles,
  the globe text and invitations have no outline and no fill.
- **Emerald is for emphasis**: buttons, links, focus, the explanation card. Never a background for text.

## Components you get, and must not rebuild

| Need                                    | Block or field                  | Behaviour                                                                                                                                                                                   |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bring out one number                    | `callout`                       | White, thin emerald top line                                                                                                                                                                |
| Explain a term                          | `[[kw:id]]text[[/kw]]`          | Glossy emerald card (the pricing page's Advanced card) with bone text and no white boxes inside, under Contents, with a 3 second shimmer; a bottom sheet on small screens; Escape closes it |
| Send readers to the app                 | `cta-callout`                   | Transparent, no outline, one button. Never bypass sign-in or show protected data                                                                                                            |
| Compare names that need explaining      | `dossier-bars`, `dossier-table` | One dossier area under the whole chart (under its own row in a table)                                                                                                                       |
| Place the story                         | `globeRail`                     | Transparent, bold place name, black text                                                                                                                                                    |
| Newsletter, responses, related articles | automatic                       | Fields are transparent, ring on focus, outline breathes only while typing                                                                                                                   |

## Hero image

- `heroImage: { src, alt, caption, position }`. Use a file the owner supplied or owns. Ask for the credit.
- Save it as WebP, at most 2400px wide, in `public/images/ezana-echo/<slug>-hero.webp`. When replacing
  one, use a new name (`-hero-v2`), because browsers keep the old file for a long time.
- Run `node scripts/echo-image-manifest.mjs`. A file missing from that list is not shown.
- `alt` says what is in the picture. The caption never claims more than the picture shows.
- `position` keeps the subject clear of the left fade. Look at the article, the Echo home and a phone.
- **Order matters: deploy the file first, then update `hero_image` in `echo_articles`.** The Article of the
  Month uses the same image on the Echo home, so check that page too.

## Choosing a chart

Never start from the chart. Say what the reader should see, then ask:

```bash
npm run echo:figure -- --intents
npm run echo:figure -- --intent compare-context --items 9 --context
npm run echo:figure -- --list
```

`--list` prints every chart with its fields and sizes, straight from
`src/lib/echo/figures/registry.js`, so it is always current.

- Use its answer, or add `override: { reason: '...' }` to the figure. No unregistered types.
- No source, too few readings or numbers that cannot share a scale means no chart. Write a sentence.
- Never two scales for one unit, a donut of more than six parts, a line through names, or two figures
  that show the same numbers.
- Legacy `chart`, `africa-map` and `network-pie` are never used in a new article.

Every figure has `figureLabel` (`FIG. 1 · TITLE`, in order), `intent`, `kicker`, `hint`,
`description` (one sentence for a reader who cannot see it) and `source`. Mark estimates as estimates
in the source line. The word DRAFT never ships.

**How many figures:** the project's documents disagree (3, 5 to 8, 6 to 10) and the owner has not chosen.
Until then use 6 to 8, which fits both of the detailed guides, never two in a row, the first in the top
third. Vary the types between articles, but only where the data allows a choice.

## Publishing

1. Write `src/lib/ezana-echo-article-<slug>.js`. Exactly 4 stats in the stat grid.
2. Register it in `src/lib/echo/curated-seed.js` and `src/lib/ezana-echo-mock.js`; add new keywords to
   `src/lib/echo-keywords.js`.
3. Run `npm run check:echo-editorial`, `npm run check:echo-stats` and `npm run check:no-em-dash`.
   A new article passes the first without a warning.
4. Look at it at 1440px, 820px and 390px: no touching or cut labels, every dossier opens, every term
   explains, the page never scrolls sideways.
5. Push to `main`, wait for the deployment, then upsert the row in `public.echo_articles` from the
   article module. Exactly one article is featured.

## Changing Echo itself

- Change the shared component or token, then check several articles, one of them without a globe.
- A new chart type needs a registry entry, data rules, a component inside `EchoFigureShell` and a line in
  `EchoFigureRenderer.jsx`. The check fails until all of them agree.
- Keep keyboard use, visible focus, reduced motion and text contrast working. Hover is never the only way.
- Leave URLs, search tags, sign-in rules, the newsletter and comments as they are.
- Update this skill and the design system document in the same commit.
