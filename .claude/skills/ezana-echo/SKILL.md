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

| Need                               | Block or field                  | Behaviour                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bring out one number               | `callout`                       | White, thin emerald top line                                                                                                                                                                                                                                                                                                                  |
| Explain a term                     | `[[kw:id]]text[[/kw]]`          | Glossy emerald card (the pricing page's Advanced card) with bone text and no white boxes inside, under Contents, with a 3 second shimmer; a bottom sheet on small screens; Escape closes it                                                                                                                                                   |
| Send readers to the app            | `cta-callout`                   | Transparent, no outline, one button. Never bypass sign-in or show protected data                                                                                                                                                                                                                                                              |
| Compare names that need explaining | `dossier-bars`, `dossier-table` | One dossier area under the whole chart (under its own row in a table)                                                                                                                                                                                                                                                                         |
| Place the story                    | `globeRail`                     | Transparent, bold place name, black text                                                                                                                                                                                                                                                                                                      |
| Article foot                       | automatic                       | Every article ends the same way: More from Ezana Echo (three articles with image, category, title, date, reading time), Every Friday and Monday (the newsletter), Comments, Your response. Hairline, 20px heading and one line of text each, on the article's margins; buttons end on the right edge. Never write these parts into an article |

## Editorial Image Quality, Resolution and Responsive Delivery Standards

Mandatory for every article. The Home page lead story and the Article of the Month are the places
readers see first, so prepare every hero for those, not for a card.

**Create or acquire**

- Work out the largest placement first. The Echo home hero is the full window: 1920px on a normal
  large screen, 3840px on a high-density one. Required width = drawn width x screen density.
- Aim for a 3840px-wide master (3840 x 2160). 2560px is good, **1920px is the minimum** for a new article.
  If the best available file is smaller, stop and tell the owner. Never publish it quietly.
- Take the original file, not a preview, a screenshot, a thumbnail or a copy that was already resized.
- **Never enlarge a small picture and call it high resolution.** A 1000px file saved at 3840px is still a
  1000px picture. Approved enhancement keeps the original beside it and is described as enhancement.
- Compose for a wide crop (about 2.4:1 on a laptop) and a tall one (about 0.85:1 on a phone), with the
  subject right of centre and the left side quiet, because the headline sits there. Set `position`.
- Premium financial editorial art: no generic AI look, artefacts, glow, heavy gradients or clutter.
- Never put the headline, description, author, date, reading time or a button in the picture.

**Financial accuracy**

- Tickers, company names, logos, products, percentages, values, labels and the relationships between them
  must survive exactly. Enhancement must never alter or invent any of them.
- Where a number matters, draw it: use a figure from the registry, or SVG. Do not trust a generated image
  to spell or count. Never turn a vector into a small bitmap.

**Keep the master**

- Save it once, untouched or lossless (PNG, lossless WebP, or the photographer's own JPEG), as
  `public/images/ezana-echo/<slug>-hero.<ext>`. **Never commit a compressed copy**: the site compresses
  once when it delivers, and a compressed master is compressed twice.
- Replacing a hero: a new name (`-hero-v2`, `-hero-v3`), never the same path, never a random query string.
  Leave the old file until the live row points at the new one.
- Run `npm run echo:images`. It records each file's real size (`src/lib/echo/public-images.json`) and cuts
  the 1200 x 630 social preview from the master. Commit both. For an infographic, add its slug to `WHOLE` in
  `scripts/echo-social-images.mjs` so nothing is cropped off.

**Deliver**

- Every Echo picture is drawn by `EchoImage` (`src/components/echo/EchoImage.jsx`) with a `placement` from
  `src/lib/echo/images.js`: `home-hero`, `echo-hero`, `article-hero`, `community-hero`, `article-inline`,
  `featured-card`, `article-card`, `related-card`, `thumbnail`. No component sets `sizes` or `quality`, uses
  `next/image` directly, or points a hero at a card or thumbnail file.
- The placement decides size (allowing for the crop), quality (92 for heroes, 82 to 90 elsewhere) and
  loading. `priority` goes only to the one picture a page opens on. Everything else loads as it nears view.
- No CSS sharpening, inversion, brightness, scaling or blur. Overlays are CSS, stay off the subject, and the
  file stays intact. Echo is white for everyone; a dark-mode version is needed only if the art itself
  is drawn on a light ground and the signed-in Home would show its edge.

**Before publishing**

- [ ] Master kept, at least 1920px wide, not compressed or enlarged
- [ ] `heroImage` has `src`, a truthful `alt`, `caption`, and `position` when the subject is off centre
- [ ] Every name, number and label in the picture is right
- [ ] `npm run echo:images` run, `npm run check:echo-editorial` passes
- [ ] Seen on the signed-in Home, the Echo home and the article, on a laptop and a phone, at 2x
- [ ] File deployed before the live row was updated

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
- In `stage-boards` (e.g. FIG. 2 of the tokenization article) the stage name, such as "Depository (now)", sits on its own
  line and its explanation starts on the line below. The component does this; write `label` and `note` separately and never
  repeat the name inside the note.
- Spacing is part of the figure. Each text stays inside its own column, items in a row share one top
  line, signs (`×`, `→`) sit midway between what they join, and wrapped lines have a line height of 1.3
  to 1.55. A name never sits on a line, and a drawing has no empty band. After changing a figure
  component run `npm run echo:figure-audit` at 1890, 1440, 1100 and 390, then look at the pictures.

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

## What an article gets without asking

The owner should never have to ask for these again. They come from the shared components; an article
that breaks one is a fault in the component or in the data, so fix it there for every article:

- Same reading margins, type sizes and spacing. Same article foot, comments and response field.
- In a figure, a subheading (a stage, a pool, a custodian) has its own line and its explanation starts
  below it. Never both on one line.
- Sharp pictures: the largest real original, kept unchanged and at least 1920px wide (3840px when one
  exists), served in the size of its place. Never enlarge a small picture, never use a thumbnail as a hero.
  Headlines stay text, not part of the picture. Alt text says what is shown.
- Buttons, fields, menus and icons are the app's own (`docs/EZANA_DESIGN_SYSTEM.md`).
- Numbers, logos and labels in a figure match the source exactly.

Which article leads the home page is a setting (`articleOfMonth` and `AOTM_HISTORY`, plus the one row with
`is_featured`), not a rule. Changing it never means editing a page.

## Changing Echo itself

- Change the shared component or token, then check several articles, one of them without a globe.
- A new chart type needs a registry entry, data rules, a component inside `EchoFigureShell` and a line in
  `EchoFigureRenderer.jsx`. The check fails until all of them agree.
- Keep keyboard use, visible focus, reduced motion and text contrast working. Hover is never the only way.
- Leave URLs, search tags, sign-in rules, the newsletter and comments as they are.
- Update this skill and the design system document in the same commit.
