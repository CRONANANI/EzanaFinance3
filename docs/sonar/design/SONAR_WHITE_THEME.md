# Sonar white identity, layout alignment and component density

Dec 14 2026. This is a permanent and universal design-system change, not a theme option or an experiment. Every Sonar surface renders white, in light and dark accounts alike:

- the homepage (`/sonar` and `/datasets`);
- standard research, adaptive reports, Deep Research and follow-ups;
- saved and shared research, guest and signed-in;
- loading, empty and error states;
- the Sonar answer inside the organisation workspace.

No other Ezana page changes. That includes the retail dashboard, dataset pages, Quant Lab, the Trading Desk and the organisation workspace chrome.

## 1. How it is built

| Layer               | File                                          | What it holds                                                                                                                                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Palette             | `src/app/theme-variables.css`, `:root`        | The `--sonar-*` palette. This is the only place its values live. It is declared at the root so chrome outside the Sonar scope, such as the in-app nav, can read it.                                                                                                                                                                      |
| Scope               | `src/app/theme-variables.css`, `.sonar-theme` | Adds the app's complete light token set, then maps the app tokens (`--bg-primary`, `--card-bg`, `--text-*`, `--emerald*`, `--chart-cat-*` and the rest) onto the palette. Its weight equals `body.light-mode .force-light-theme` and it is last in the file, so it wins in both account themes. The scope is on `.ds-shell--search` too. |
| Roles and status    | `src/components/sonar/sonar-card-colors.css`  | The white role, status, source-badge and chart-mark sets. The dark block stays for legacy hosts only.                                                                                                                                                                                                                                    |
| Layout and material | `src/components/sonar/sonar-white.css`        | The workspace gutter, the backdrop, card material, metric density and controls. It is imported by the answer frame, the skeleton, the research board, Deep Research, the loading state and the homepage.                                                                                                                                 |
| Homepage            | `src/app/datasets/sonar/orbital-map.css`      | The `--dsi-*` page tokens now resolve to the palette. The dots use the wave opacity.                                                                                                                                                                                                                                                     |
| Nav                 | `src/components/Layout/nav-sonar-dark.css`    | The in-app nav on `/sonar`, and while a Sonar loader is up, is the white Sonar nav. The file keeps its old name.                                                                                                                                                                                                                         |
| Buttons             | `src/styles/affect-buttons.css`               | Sonar surfaces take the light affectUI button set in both account themes.                                                                                                                                                                                                                                                                |

Every Sonar surface root now carries `.sonar-theme` instead of `.force-dark-theme`:

- `SonarExperience`
- `DeepResearch` (run, report and overlay)
- `DeepResearchCard`
- `SonarResearchControls`
- `SavedItemClient`
- `SonarLoadingState`
- the organisation `SonarReportPage` answer ground
- the development harnesses

The class is in the server-rendered markup, and the page and viewport background rules (`html:has(.ds-shell--search)`) are plain CSS. So the first paint is already white and there is no dark flash during hydration or navigation.

## 2. Tokens

| Token                                                       | Value                                                | Use                                                   |
| ----------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------- |
| `--sonar-page-background`                                   | #ffffff                                              | page                                                  |
| `--sonar-card-background`                                   | rgba(255,255,255,.93)                                | analytical cards                                      |
| `--sonar-card-background-hover`                             | rgba(255,255,255,.97)                                | hover                                                 |
| `--sonar-plot-background`                                   | rgba(255,255,255,.98)                                | cards that draw a chart                               |
| `--sonar-overlay-background`                                | #ffffff                                              | menus, dialogs, tooltips, tables                      |
| `--sonar-surface-secondary` / `-tertiary`                   | #f5f9f7 / #edf5f0                                    | panels inside cards                                   |
| `--sonar-text-primary` / `-secondary` / `-muted`            | #10251d / #52645c / #5c6e65                          | ink                                                   |
| `--sonar-accent` / `-hover` / `-text` / `-subtle`           | #087d59 / #066447 / #066447 / #eaf6ef                | active controls, classifications                      |
| `--sonar-positive` / `-negative` / `-warning` / `-neutral`  | #087d59 / #b93838 / #93600f / #52645c                | semantic ink                                          |
| `--sonar-border` / `-subtle` / `-strong`, `--sonar-divider` | #dce7e0 / #e8efeb / #c3d4ca, #e1eae4                 | hairlines                                             |
| `--sonar-chart-primary` … `-quinary`, `-negative`           | #087d59, #2563a6, #b7791f, #0f766e, #6d28d9, #b93838 | series: emerald, blue, amber, teal, violet, muted red |
| `--sonar-chart-grid` / `-axis`                              | #dce6e0 / #52645c                                    | chart chrome                                          |
| `--sonar-wave-opacity` / `-research`                        | 0.2 / 0.14                                           | the dotted backdrop                                   |

The warning colour is darker than the brief's #A36A15, which measured 4.44:1 on the composited card. All other brief values are used as given.

## 3. Accessibility (WCAG 2.2 AA)

Contrast is measured against the worst composited card pixel, not against pure white. That pixel is the 93% white card laid over the densest backdrop dot (emerald at 22%), which composites to rgb(251,253,252). `scripts/check-sonar-white-theme.mjs` recomputes these ratios on every test run.

| Token                      | On the composited card | Requirement  |
| -------------------------- | ---------------------- | ------------ |
| text primary               | 15.8:1                 | 4.5          |
| text secondary, chart axis | 6.2:1                  | 4.5          |
| text muted                 | 4.7:1                  | 4.5          |
| accent                     | 5.0:1                  | 4.5          |
| accent text                | 7.0:1                  | 4.5          |
| negative                   | 5.6:1                  | 4.5          |
| warning                    | 5.4:1                  | 4.5          |
| chart secondary (blue)     | 6.0:1                  | 3 (graphics) |
| chart teal                 | 5.4:1                  | 3            |
| chart violet               | 7.0:1                  | 3            |
| chart amber                | 3.6:1                  | 3            |

Other accessibility rules:

- **Pale text.** No pale text remains in Sonar. `--text-faint` maps to the muted ink, and the hard-coded white text in the Sonar stylesheets (Deep Research dialog, sign-up prompt, research controls, dataset matches, pulse brief, homepage query bar) now uses the palette.
- **Reduced transparency and contrast.** With reduced transparency, more contrast or forced colours, cards turn opaque and framed.
- **Backdrop.** The backdrop is `aria-hidden` and `pointer-events: none`, and sits below every card.

## 4. Workspace layout and margins

The old layout broke the answer frame out of the run by a different amount on each side. The research menu hung in the left margin and the canvas reached about a fifth further right. The new layout is:

`gutter | research menu (212px) | 24px gap | research | gutter`

- One gutter, `clamp(20px, 2.5vw, 48px)`, on both sides.
- The frame stays inside the gutter, and the research column takes all the width.
- Above 2200px the workspace centres, so both gutters grow together.

Gutters were measured from the left edge of the research menu and from the right edge of the rightmost research card (fashion fixture):

| Viewport | Before, left / right | After, left / right |
| -------- | -------------------- | ------------------- |
| 1280     | 24 / 24.8            | 32 / 32             |
| 1440     | 24 / 24              | 36 / 36             |
| 1600     | 24 / 24              | 40 / 40             |
| 1920     | 24 / 120.8           | 48 / 48             |
| 2560     | 276 / 440.8          | 228 / 228           |

There was no horizontal overflow at any width.

## 5. Key Intelligence Metrics

The metric strip is now two lines:

- an inline icon, the title, the observation period and the evidence reference;
- the value in ink, with its change and secondary change beside it.

Before, each metric had a 34px icon column, a 26px value and a three-line meta column, all in a block padded 12px top and bottom.

The measurements below are from the fixture with Global policy uncertainty, Cotton A Index and Crude oil Brent (`/dev/sonar-visual?view=fashion-inputs`):

| Viewport | Before | After | Ratio |
| -------- | ------ | ----- | ----- |
| 1280     | 142px  | 82px  | 58%   |
| 1440     | 108px  | 60px  | 56%   |
| 1600     | 108px  | 60px  | 56%   |
| 1920     | 108px  | 60px  | 56%   |

What this change does and does not do:

- **Nothing hidden.** No information is hidden or clipped. Units, periods and references stay.
- **Wrapping.** Long titles and the four-metric strip wrap naturally.
- **Phones.** Phones keep the one-column stack.
- **Research board.** The research board's key measures strip (standard and deep research) got the same treatment: 90px to 64px at 1440, with the longest scope line wrapping.
- **Skeletons.** The loading skeletons read the same blocks, so they shrink with them.

## 6. Backdrop and cards

**Backdrop**

- The dotted mountain ranges are kept. They use the same mask and dot grid, with the emerald dots at one layer opacity and no glow or dark gradient.
- Only one layer shows at a time. A research answer brings its own fixed layer (the skeleton's), and the page's layer is put away, so the two never stack.
- The backdrop is static, so there is no motion to reduce. The loader keeps its existing reduced-motion handling.

**Cards**

- The cards' backgrounds are translucent, never the element itself, so text, numbers and lines stay at full strength.
- Cards that draw a chart are 98% white, so a dot can never be read as data.
- Tables and overlays are opaque.
- There is no blur. The Deep Research dialog dropped its 12px blur because it is now opaque.

## 7. Charts

Charts already read tokens (`CHART` in `src/lib/chart-theme.js` and `--sonar-series-*`), so they follow the scope:

- an emerald lead series;
- blue, violet, amber, red and teal for further series;
- green-grey grids and dark axis labels.

Tooltips are white with dark ink and a hairline. The industry change chips keep meaning over sign: tone shows whether a move is favourable or adverse for the question, and the metric value itself stays ink.

## 8. Regression results

**Rendering**

All renders come from the development harness `src/app/dev/sonar-visual`. It returns 404 in production unless `SONAR_DEV_FIXTURES=1`. It renders the real components inside the `/sonar` shell from deterministic fixtures:

- the fashion question through the real adaptive pipeline, with placeholder research text marked "Fixture";
- the same question with research down, which gives the three dataset metrics;
- the standard and deep research boards from `lib/sonar/dashboard/fixtures`;
- the loading state.

The fashion report showed:

- a white page with the waves;
- equal gutters;
- the compact full-width Desk Summary;
- the metric strip at 56%;
- translucent cards;
- readable text and charts;
- evidence references intact.

With a dark-mode account, the page, card and text colours were unchanged (computed values): body rgb(255,255,255), card rgba(255,255,255,0.93), metric value rgb(16,37,29).

**Automated checks**

- `test:sonar-white-theme` (new) and the Sonar suites pass:
  - adaptive, industry-supply, card-colors, glass-spacing, live-regression, universal-dashboard, valuation, 6-7-final, presentation, answer-sections, nav-frame and industry-layout;
  - deep-dialog, loading and parity, whose dark-surface assertions were updated to the white contract.
- `lint:branding` passes.

## 9. Known limitations

- **Live answers.** Live research could not be run here, because the workspace cannot reach Supabase or the model providers. Screens are fixture renders of the real components, not production answers.
- **Market context.** The market context panel in the board fixtures shows its waiting state, because there is no network.
- **Authenticated chrome.** The signed-in `/sonar` route redirects to sign-in locally. The harness reproduces its shell, the fullscreen dashboard main and `ds-shell--search`, but not the authenticated nav. The white nav rules (`main-nav--sonar`) were not rendered.
- **Untested screens.** Saved research, the organisation answer, the Deep Research dialog and the sign-up prompt were converted in CSS and pass their source tests. They were not screenshotted.
- **Legacy band styles.** The landing page's own Sonar band (`.snr-band`, `.ind--band`, `.crk`) is the marketing page and stays dark.
- **Quick-ping answers on the Sonar home (Dec 15 2026).** Quick pings (company, country, congress member) render inside the band component (`SonarSection` with `isPage`), whose private `--snr-*` inks were white for the dark landing. On the Sonar page the band now carries `.snr-band--page.sonar-theme`, and `sonar-band.css` maps every `--snr-*` ink, hairline and panel to the `--sonar-*` palette, so those answers read dark on white. The legacy light-mode sheets (`light-mode.css` headings and paragraphs, `terminal-theme.css` stat labels and table headers) now skip `.sonar-theme`. The harness at `/dev/sonar-visual` gained `?view=congress`, `ping-company`, `ping-country` and `ping-congress` (development fixtures in `src/lib/sonar/dev/`), and each passed a WCAG text-contrast audit except disabled buttons. The muted ink moved from #65776d to #5c6e65 so it clears 4.5:1 on the secondary panel too.
- **Missing screenshot.** There is no before screenshot of the homepage at 1920: the dev server ran out of memory during that capture.
- **Learning engine.** The Sonar Continuous Learning Engine records research lessons only; it has no presentation layer. These design rules are recorded here, in the branding guide (Part A, Sonar white identity), in the dashboard design standard, in the design-review checklist and in `CLAUDE.md`, and enforced by `scripts/check-sonar-white-theme.mjs`. They are presentation policy, not research knowledge, so user feedback or model output cannot change them.

## 10. Screens

|                                            | Before                                           | After                                            |
| ------------------------------------------ | ------------------------------------------------ | ------------------------------------------------ |
| Homepage 1440                              | ![](screens/before-home-1440.jpg)                | ![](screens/after-home-1440.jpg)                 |
| Homepage 1920                              | not captured                                     | ![](screens/after-home-1920.jpg)                 |
| Homepage, mobile                           | ![](screens/before-home-390.jpg)                 | ![](screens/after-home-390.jpg)                  |
| Fashion report 1440                        | ![](screens/before-fashion-1440.jpg)             | ![](screens/after-fashion-1440.jpg)              |
| Fashion report 1920                        | ![](screens/before-fashion-1920.jpg)             | ![](screens/after-fashion-1920.jpg)              |
| Fashion report, full page                  | ![](screens/before-fashion-inputs-1440-full.jpg) | ![](screens/after-fashion-1440-full.jpg)         |
| Fashion report, dark-mode account          |                                                  | ![](screens/after-fashion-1440-dark-account.jpg) |
| Key Intelligence Metrics                   | ![](screens/before-key-metrics.jpg)              | ![](screens/after-key-metrics.jpg)               |
| Standard research (chart-heavy, technical) | ![](screens/before-board-1440.jpg)               | ![](screens/after-board-1440.jpg)                |
| Deep research board (ownership) 1920       |                                                  | ![](screens/after-board-ownership-1920.jpg)      |
| Board key measures                         |                                                  | ![](screens/after-board-key-measures.jpg)        |
| Research, mobile                           | ![](screens/before-fashion-390.jpg)              | ![](screens/after-fashion-390.jpg)               |
| Loading state                              |                                                  | ![](screens/after-loading-1440.jpg)              |

## Dec 28 2026: cards without an outline

Sonar cards follow `docs/EZANA_DESIGN_SYSTEM.md`: the translucent white surface stays, the hairline ring and the shadow are gone (`--sonar-card-shadow: none`, `sonar-white.css` section 3). The `--sonar-border*` tokens remain for controls, table rows, overlays and dividers, and for the reader's high-contrast mode. Primary buttons are emerald, as in the rest of the app. The floating assistant is unchanged.

## Dec 31 2026: sections on the page

The research board follows Home and the Dashboard. A section is a heading with room around it: no fill, outline, padding, round icon or spaced capitals. One quiet ground lies behind the whole board, so a backdrop dot never sits behind a figure. This replaces the translucent cards of section 6 and the metric strip of section 5 on the research board. Spacing tokens and the shared rules for page and assistant: `docs/EZANA_DESIGN_SYSTEM.md`, section 17.
