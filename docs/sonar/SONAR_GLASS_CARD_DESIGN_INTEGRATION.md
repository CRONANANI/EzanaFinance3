# Sonar glass card design integration

Date: Dec 1 2026. Brief: "Sonar 6.7 final UI refinement: consistent spacing, glass card surfaces and Desk Summary composition". The visual reference was the 21st.dev glass dashboard component Noah supplied.

## Revision, Dec 1 2026 (afternoon): the cards match the company-research board

**What Noah flagged.** On the live semiconductor answer, the cards still looked grey. The first version used the canonical #0f151c card at 78%. Over the Sonar ground, (8, 16, 13), that renders as (14, 20, 26), a blue-grey panel.

**The reference he named.** The company-research board for "What are the three biggest risks to NVIDIA's growth over the next three years?". Its cards are the answer frame's `--san-card`:

- a 5% emerald veil over the ground;
- no outline, no shadow and no blur, so the dotted globe shows through.

Measured on that screenshot, the ground is (7, 17, 14) and a card is (8, 25, 19).

**What every Sonar card now uses:**

- `--sonar-card-surface: color-mix(in srgb, var(--emerald) 5%, transparent)`, the same formula as `--san-card`.
- Panels inside a card (the evidence list, tiles, insets) add one more 5% veil (`--sonar-inset-surface`). The opaque #141b23 inset is no longer used for them.
- Outline, highlight, drop shadow and blur are all off. The radius is the reference's 12px (`--radius-lg`).
- The board's 55% scrim is removed. It tinted everything grey, and the reference has none.
- The query pill and the follow-up field take the same veil.

**Result.** Rendered on the production ground, a card measures (8, 24, 19), the reference's colour within one unit. A scan of all five fixtures finds no opaque grey surface larger than 160 by 60px left on a card.

**Fallbacks.** Reduced transparency and more contrast restore the opaque card with the 7% frame; forced colours draw a CanvasText outline.

**Contrast**, measured on the production ground (`--dsi-ground-deep`, the same in light-mode and dark-mode accounts): 0 of 1,603 text nodes are below 4.5:1 in either account mode.

| Element                       | Ratio |
| ----------------------------- | ----- |
| Faint zone label              | 5.00  |
| Source badge                  | 5.25  |
| Card title in muted grey      | 5.52  |
| Muted subtitles and axis text | 5.91  |
| Status chip                   | 6.31  |
| Role eyebrow                  | 6.68  |
| Body                          | 10.45 |
| Headline                      | 16.70 |

The sections below describe the first version and are kept for the record. Where they give the 78% card, the white outline or the blur, this revision replaces them.

## What was taken from the reference, and what was not

**Taken (principles only):**

- semi-transparent panel backgrounds;
- a soft white outline;
- a one-pixel inner highlight on the top edge;
- a faint drop;
- a light backdrop blur;
- one card radius;
- accessible contrast, with reduced-transparency and forced-colours fallbacks.

**Not taken:**

- none of the component's code, sample data or navigation;
- not its background photograph or its Manrope font;
- not its GSAP animations;
- no dependency was added.

GSAP was already in `package.json` before this change, and Sonar still does not use it. Its dark palette is warm brown; Sonar keeps its own charcoal card.

## The material

The values live in `src/components/sonar/sonar-card-colors.css`, the single colour authority. They are scoped to the forced-dark Sonar answer and never declared on `:root`.

| Token                        | Value                                    | Role                                                                        |
| ---------------------------- | ---------------------------------------- | --------------------------------------------------------------------------- |
| `--sonar-card-surface`       | rgba(15, 21, 28, 0.78)                   | The canonical card colour at 78%: a trace of the Sonar ground shows through |
| `--sonar-card-outline`       | rgba(255, 255, 255, 0.11)                | Restrained white outline on every top-level card                            |
| `--sonar-card-outline-hover` | rgba(255, 255, 255, 0.17)                | Hover                                                                       |
| `--sonar-card-highlight`     | inset 0 1px 0 rgba(255, 255, 255, 0.045) | Top-edge highlight                                                          |
| `--sonar-card-depth`         | 0 6px 18px rgba(0, 0, 0, 0.08)           | Faint drop                                                                  |
| `--sonar-card-blur`          | blur(8px)                                | Backdrop blur                                                               |

**How the values were tuned.** The brief suggested 76% opacity, a 12% outline, a 4.5% highlight, an 8% drop and 8px blur. These were tuned against renders on two grounds:

- the plain dark answer ground;
- the brightest stop of the Sonar band ground (#086049).

The tuned values are 78% opacity (one step darker, so muted text keeps 5:1) and an 11% outline (visible without competing with the role tiles). The highlight, drop and blur are as suggested.

**The opaque card stays opaque.** `--sonar-card` remains #0f151c. Everything that needs a solid surface reads it through `--card-bg`: sticky table heads, the bubble halos and the chart strokes.

### Where it applies

`research-board.css` has one rule for every top-level card, whatever family drew it:

- KPI tiles and board cards (`.srb-card`);
- the Desk Summary (`.sds`);
- screen and correlation cards (`.ssd-card`);
- valuation cards (`.vsn-card`);
- adaptive-library cards (`.srl`);
- the data inspector (`.sdash-inspector`);
- the deep blocks (`.srb > .srb-block`);
- the follow-up composer (`.sfu`).

A card inside a card is an opaque inset (`--sonar-inset`), with no outline, shadow or blur. A chart therefore never sits on two layers of glass, and the blur only ever samples the page ground, never chart content.

**What this replaces:**

- the opaque #0f151c card with a 7% outline on some families and none on others (valuation, library, deep blocks and the inspector had no outline);
- the Desk Summary's emerald frame.

There is now one coordinated outline on every card. On the Desk Summary, emerald stays in its header tile and eyebrow, as the brief asks.

### Fallbacks

| Condition                                                              | Result                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `prefers-reduced-transparency: reduce` or `prefers-contrast: more`     | Opaque canonical card, no blur, no highlight                                |
| `forced-colors: active`                                                | Canvas surface, CanvasText outline (Highlight on hover), no shadow, no blur |
| Screens up to 760px                                                    | No blur (cost on low-power GPUs); the translucency stays                    |
| `prefers-reduced-motion: reduce`                                       | No outline transition                                                       |
| Outside the forced-dark answer (a saved org report on the app surface) | The variables are undefined, so the earlier surfaces stay                   |

### Performance

The Sonar ground is a static gradient: it has no animation and nothing repaints on scroll. That is the cheapest case for backdrop blur.

I scrolled the semis screen at 1440 for 240 frames over the band ground, with and without the blur. This was headless Chrome with software compositing, so treat the numbers as indicative only.

|          | Median frame | 95th percentile frame |
| -------- | ------------ | --------------------- |
| Blur on  | 33.4ms       | 50 to 67ms            |
| Blur off | 33.4ms       | 50ms                  |

- Main-thread task time was not higher with the blur.
- Layout and style recalculation were unchanged.
- This is not a GPU profile on a real device.

## Semantic colours (unchanged)

The following are unchanged:

- the five roles (answer emerald, evidence blue, method slate, caveat amber, explore violet), shown in header tiles and eyebrows;
- the status chips;
- the source badges;
- the chart marks: qualifies emerald, missed slate, held amber dashed, threshold slate dashed.

Two inks were raised where the translucent card lowered contrast:

- the medium-confidence pill now uses the evidence ink (3.9:1 before, 6:1 now);
- the "Behind" chip on the technical board now uses the canonical failure ink (4.1:1 before, above 4.5:1 now).

## Files

**Changed**

- `src/components/sonar/sonar-card-colors.css`: material tokens and fallbacks.
- `src/components/sonar/research/research-board.css`:
  - the material rule and the nested reset;
  - the `--srb-panel` fallback chain;
  - the confidence pill;
  - Read As colours.
- `src/components/sonar/sonar-desk-summary.css`: white outline instead of the emerald frame; material shadow.
- `src/components/sonar/sonar-follow-up.css`, `src/components/sonar/research/screen-dashboard.css`: outline token.
- `src/components/sonar/charts/sonar-dashboard-cards.css`: "Behind" chip ink.

**Tests**

- New: `scripts/check-sonar-glass-spacing.mjs` (12 tests, chained into `npm test`).
- Updated: `check-sonar-card-colors.mjs` (no card wears a role frame now).
