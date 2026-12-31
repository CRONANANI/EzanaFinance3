# Ezana Echo Editorial Design System

Short version for whoever writes the article: the skill `.claude/skills/ezana-echo/SKILL.md`.

Authoritative guide to how an Ezana Echo article looks and is built (Dec 28 2026). The layout is
the same for every article. The words and the data are what differ. The reference article is
"The Biggest M&A Deals of 2026" (`biggest-ma-deals-2026`).

What an article must contain (metadata, sources, tone) is in `ECHO_ARTICLE_AUTHORING.md`. Where that
file and this one differ on layout, components or chart choice, this one wins.

## 1. Who decides what

| Concern                                              | Where                                                                                                             | An article may                              |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Content and metadata                                 | `src/lib/ezana-echo-article-*.js`, served from `echo_articles`                                                    | write it                                    |
| Page layout                                          | `src/app/(dashboard)/ezana-echo/[articleId]/EchoArticleClient.jsx`, `src/components/echo/echo-article-layout.css` | nothing                                     |
| Blocks (text, callout, quote, link list, invitation) | `src/components/echo/article/`                                                                                    | choose a block type                         |
| Charts allowed                                       | `src/lib/echo/figures/registry.js`                                                                                | name one by `type`                          |
| Chart choice                                         | `src/lib/echo/figures/select.js`                                                                                  | state the intent, or override with a reason |
| Data checks                                          | `src/lib/echo/figures/validate.js`                                                                                | pass them                                   |
| Chart drawing                                        | `src/components/echo/figures/`                                                                                    | supply data only                            |
| Colours, type, radius                                | `src/app/theme-variables.css`                                                                                     | nothing                                     |

An article is data. It has no class names, styles, HTML or code, and `check:echo-editorial` fails if
it does.

## 2. The page

- **White.** The page is the navigation's own white: `--bg-primary: var(--nav-bg-solid)` on the
  article route (`echo-article-white.css`). Never write a hex. Cards sit on that white with no fill.
- **Three columns** from 1280px: Contents (260px), body, globe (340px). The third column is reserved on
  every article, with or without a `globeRail`, so all articles share the same margins. Below that the
  globe moves into the body, and below 1025px the Contents column goes too.
- **Space comes from tokens** set on `.echo-article-page`. A component never sets its own outer margin.

| Token                    | Value | Use                                                    |
| ------------------------ | ----- | ------------------------------------------------------ |
| `--echo-space-paragraph` | 20px  | between paragraphs                                     |
| `--echo-space-section`   | 48px  | above a section heading, between footer parts          |
| `--echo-space-figure`    | 40px  | above and below a figure, callout, quote or invitation |
| `--echo-space-caption`   | 16px  | heading to chart, chart to source                      |
| `--echo-space-control`   | 12px  | between controls                                       |

- **Lines, not boxes.** A figure opens with one neutral hairline. A callout or an open dossier has a
  2px emerald line on top. Nothing else is outlined, filled or shadowed.

## 3. Components

| Component             | File                                                             | Rules                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Callout               | `article/EchoEditorialCallout.jsx`                               | White, thin emerald top line. One number or one warning.                                                                                                                                                                                                                                                                                                                                                                       |
| Explanation card      | `EchoKeywordPopup.jsx`                                           | Click or Enter on an underlined term. Opens in the left column under Contents and stays while reading; below 1025px it is a sheet at the bottom. The pricing page's Advanced card: `--brand-band-metal` with bone text (`--brand-band-bone`), and hairlines, never white boxes, between its parts. A 3 second shimmer that stops off screen and with reduced motion. Escape closes it and returns focus. The body never moves. |
| Dossier               | `figures/EchoDossierPanel.jsx`                                   | One region for the whole chart, under it. Selecting another item replaces its content. In a table it opens under its own row.                                                                                                                                                                                                                                                                                                  |
| Invitation to the app | `EchoCtaCallout.jsx`                                             | No fill, no outline. Heading, one paragraph, one emerald button.                                                                                                                                                                                                                                                                                                                                                               |
| Fields                | `article/EchoField.jsx`                                          | Inside `.echo-field-line`: no box and no fill, one hairline under the field from margin to margin. 2px emerald ring on focus, a breathing outline only while typing, which stops on blur. The value stays. Always a label, which may be screen-reader only when a heading and placeholder already name the field.                                                                                                              |
| Article foot          | `footer/EchoArticleFooter.jsx`                                   | The same order in every article: **More from Ezana Echo**, **Every Friday and Monday** (the newsletter), **Comments**, **Your response**. Each opens with a hairline, a 20px heading and one line of text, on the article's margins. No banner, no box, no coloured card.                                                                                                                                                      |
| Newsletter, comments  | `footer/EchoFooterMoreFrom.jsx`, `footer/EchoFooterComments.jsx` | One field with a line under it and one emerald button at the right edge. A response shows a 32px avatar, the name, the date and the words; the composer comes after the responses.                                                                                                                                                                                                                                             |
| More from Ezana Echo  | `article/EchoRelatedArticles.jsx`                                | Three articles: a 3:2 image through `EchoImage`, category, title, date and reading time. No card outline or fill.                                                                                                                                                                                                                                                                                                              |
| Globe rail            | `EchoGlobeRail.jsx`                                              | Place name as a heading, black text, no card.                                                                                                                                                                                                                                                                                                                                                                                  |

Buttons are `ActionButton`. A small control inside a chart carries `data-native-button` and
`.echo-dossier-btn`; its text always fits inside its outline.

## 4. Figures

Every chart is drawn by `EchoFigureRenderer` inside `EchoFigureShell`, which owns the title,
kicker, hint, source, spacing and reveal. Each chart type is a separate download, fetched only by the
articles that use it.

A figure block:

```js
{
  type: 'dossier-bars',              // an id in the registry
  figureLabel: 'FIG. 1 · THE LEADERBOARD, REBUILT',
  intent: 'compare-context',         // what the reader should see (INTENTS)
  kicker: 'HEADLINE VALUE, $ BILLION',
  hint: 'Select a deal for its dossier.',
  description: 'One sentence for a reader who cannot see it.',
  source: 'Company announcements, as of November 19th, 2026',
  method: 'How a derived number was made, if any was.',
  rows: [/* the data */],
  override: { reason: 'Only when choosing against the selector.' },
}
```

### Choosing a chart

Start from the question, not the chart:

```bash
npm run echo:figure -- --intents
npm run echo:figure -- --intent compare-context --items 9 --context
```

1. **The data rules charts out**: wrong shape, too few or too many items, mixed units on one axis,
   values that cannot share a scale, negative shares, near-equal slices, fewer than three readings
   for a trend, less than 60% of the values known, or no source.
2. **What is left is scored**: relevance 34%, fit to the data 20%, readability 18%, density 8%, phone
   8%, interaction 6%, completeness 6%. Ties follow registry order, so the answer is always the same.
3. **An editor may override** with a registered chart and a written reason. It must still validate.

It is arithmetic. No model is called and nothing leaves the site.

| The reader should see           | First choice                                                  | Avoid                          |
| ------------------------------- | ------------------------------------------------------------- | ------------------------------ |
| Sizes across names              | `dossier-bars`                                                | A pie of more than six parts   |
| Names that each need explaining | `dossier-bars`, or `dossier-table` when values share no scale | A chart with no record to open |
| Change over time                | `glow-line`; `trajectory` when events explain it              | Two axes for one unit          |
| Shares of a whole               | `donut` up to 6, `market-treemap` beyond                      | Near-equal slices              |
| Where                           | `tile-grid` for US states; the globe rail for the story       | A map of three places          |
| Money moving                    | `clearing-sankey`                                             |                                |
| What happened when              | `wall-timeline`, `lifelines`                                  |                                |
| Two measures across items       | `bubble-field`                                                |                                |
| How one number became another   | `revision-ledger`                                             |                                |
| Several measures per item       | `adjudication-matrix`, `radar` up to 3 items                  |                                |
| Spread                          | `ridgeline`                                                   | An average alone               |
| Where things stand in a process | `stage-boards`                                                |                                |
| Different assumptions           | `scenario-chain`                                              |                                |
| One number                      | A callout                                                     | Any chart                      |

### When the data is not sound

`resolveFigure` draws the registry's fallback if every value survives the change (bars with a negative
value become the table). Otherwise the figure is not drawn. It never guesses a value.

### Rules for every chart

- Labels never touch. Drop every second axis name, move a note under the chart, or change the chart.
  Never shrink text below 11px as drawn at 1440px.
- On a phone a chart reflows if it can. If its text would fall below about 10px it keeps its size and
  slides inside its frame, and the page itself never scrolls sideways.
- No grey track behind a ring or an arc. Remove it in the component, not with a cover.
- Hover is a convenience. Everything it shows can also be reached by click, keyboard or text.
- Data hues used for text go through `echoInk()`.
- In `stage-boards` the chosen stage's name has a line of its own and its explanation starts on the next line, in every article. Never run them together.
- An axis never shows a negative tick for data that cannot be negative.
- Spacing is part of the figure. Each text stays inside its own column, items in a row share one top
  line, signs (`×`, `→`) sit midway between what they join, and wrapped lines have a line height of 1.3
  to 1.55. A name never sits on a line, and a drawing has no empty band. After changing a figure
  component run `npm run echo:figure-audit` at 1890, 1440, 1100 and 390, then look at the pictures.

### Old articles

`chart`, `africa-map` and `network-pie` are legacy: drawn, never proposed. `figure-variety.js` may
redraw an old figure only when the other form keeps every number and the selector scores it higher.
`peter-thiel-worldview-2026` is frozen and is never redrawn.

## 5. Publishing an article

1. Write the module as data, following `ECHO_ARTICLE_AUTHORING.md`.
2. For each figure name the `intent`, run `npm run echo:figure`, and use its answer or write an override.
3. Number figures `FIG. 1`, `FIG. 2` and so on, in order, each with a source.
4. Run `npm run check:echo-editorial`, `check:echo-stats` and `check:no-em-dash`.
5. Open it at 1440px and 390px: no touching labels, every dossier opens, the terms explain.
6. Register it and upsert the row, as CLAUDE.md describes.

`check:echo-editorial` runs in CI. Articles published after December 28th, 2026 must pass with no warning.

### Images

The rules for creating, keeping and publishing pictures are in the skill, under "Editorial Image
Quality, Resolution and Responsive Delivery Standards". How it works:

- **One path.** The master in `public/` goes through the Next.js optimiser to the reader, and is
  compressed once. Echo has no images in Supabase Storage.
- **One component.** `EchoImage` with a `placement`. Boxes, crops and quality are in
  `src/lib/echo/images.js`, from measured layouts. If a layout changes, change its boxes there.
- **The crop counts.** A 3:2 photo covering a tall phone hero is drawn almost twice as wide as the
  screen. `echoImageSizes()` asks for that width; plain `100vw` delivered 55% of the pixels needed.
- **WebP, not AVIF.** On five pieces of Echo art at 1920px, WebP 92 was as sharp as AVIF 90 or sharper and took
  0.2 to 0.4 seconds to convert, against 4 to 11. The cost is a somewhat larger file.
- **Which files exist** is checked when a page is drawn, never before the story list is cached
  (`src/lib/echo/hub-cache.js`), because that cache outlives a deployment.
- **Social previews** are 1200 x 630 JPEGs named after a hash of the master, so a new hero gets a new address.

Masters under 1920px. They are delivered at their full size, but cannot fill a large hero sharply. Each
needs a better original from the owner:

| Article                                                | Master      |
| ------------------------------------------------------ | ----------- |
| `industries-that-actually-make-money-net-margins-2026` | 385 x 216   |
| `critical-minerals-reserve-concentration-2026`         | 625 x 350   |
| `peter-thiel-worldview-2026`                           | 640 x 842   |
| `trump-portfolio-q1-2026`                              | 700 x 350   |
| `fiber-optic-cable-ai-boom-benny-fazio`                | 736 x 414   |
| `stablecoin-settlement-layer-2026`                     | 741 x 269   |
| `central-bank-gold-cycle-2026`                         | 750 x 409   |
| `silicon-shield-taiwan-semiconductor-dominance`        | 800 x 445   |
| `best-sp500-stocks-26-years-2026`                      | 1000 x 600  |
| `best-performing-commodities-iran-war-2026`            | 1024 x 579  |
| `dominating-us-stock-market-sectors-through-the-times` | 1024 x 694  |
| `latam-capital-markets-after-the-cows-2026`            | 1080 x 810  |
| `post-quantum-portfolios-2026`                         | 1200 x 600  |
| `acquirers-buy-the-pipeline-not-the-model-2026`        | 1200 x 675  |
| `moderna-cancer-trial-trump-2026`                      | 1200 x 800  |
| `yen-carry-trade-unwind-2026`                          | 1260 x 840  |
| `johnny-mnemonic-tech-consolidation-2026`              | 1280 x 720  |
| `canada-oil-consolidation-2026`                        | 1366 x 768  |
| `crypto-legislation-prediction-markets-2026`           | 1488 x 560  |
| `africa-billion-dollar-companies-2026`                 | 1536 x 1024 |
| `africa-refining-capacity-dangote-inflection-2026`     | 1536 x 1024 |
| `nvidia-worlds-second-most-valuable-asset-2026`        | 1536 x 1024 |
| `tariff-winners-contract-losers-2026`                  | 1800 x 1800 |

No picture at all: `meta-money-machine-checked-2026`, `wall-street-tokenization-ten-weeks-2026`.

## 6. Adding a chart type

Only when no registered chart answers the question. Add the entry to `registry.js`, its data rules to
`validate.js`, the component (inside `EchoFigureShell`) and one line in `EchoFigureRenderer.jsx`. The
check fails until all four agree.

## 7. Open points

- **How many figures.** CLAUDE.md says exactly 3; the project's older skill file says 5 to 8; `ECHO_ARTICLE_AUTHORING.md` and
  its check say 6 to 10, which is what recent articles carry. The owner has not chosen. The skill advises 6 to 8 until then, and
  `check:echo-editorial` does not enforce a count.
- **Oversized figures in published articles**, drawn as written: `nvidia-worlds-second-most-valuable-asset-2026`
  FIG. 5, `banks-onchain-rails-2026`, `best-sp500-stocks-26-years-2026`.
- **Source lines that still say DRAFT** in nine published articles need an editor, not a designer.
