# Sonar side widget: visual QA (Nov 30 2026)

Harness: `/dev/sonar-widget?theme=light|dark&w=<px>` (development only, 404 in production
unless `SONAR_DEV_FIXTURES=1`). It renders `CompanionCatalystAnswer` from a **synthetic**
fixture ("Testco", TCO: invented closes and events, built by the real analysis) inside the
Companion window styles. It is a layout fixture, not a Disney answer.

## Layout (sidebar native)

A. Eyebrow `TCO · 3-month performance`, the verified move (mono, toned), the close-to-close
span and SPY, the stated-return note when it differs, then a three-sentence answer.
B. Numbered catalyst rows, the first open: title, short date, excess vs market, strength chip;
expanded: Observed, Market reaction (mono), Interpretation, cited providers.
C. Mini area chart (shared chart system: lead colour by tone, `fillStops` gradient), numbered
markers on each reaction session, start and end dates.
D. "What the evidence does not prove" (collapsed): causation caveats plus limitations.
E. "View N sources" (collapsed): label, provider, date and the claim each supports.
F. Follow-up chips that keep the ticker, and Open in Full Sonar.

Removed for this question family: generic metric tiles, retrieved visualizations (the
congress chart), the flat inline source list.

## Matrix run (Playwright, dev server)

| Viewport     | Widget width   | Theme        | Height | Overflow | Title colour on surface                         |
| ------------ | -------------- | ------------ | ------ | -------- | ----------------------------------------------- |
| 1440         | 320 (narrow)   | light / dark | 1416   | none     | rgb(17,24,39) on white / white on rgb(15,20,25) |
| 1440         | 400 (standard) | light / dark | 1281   | none     | same                                            |
| 1440         | 560 (expanded) | light / dark | 1080   | none     | same                                            |
| 820 (tablet) | 400            | light / dark | 1281   | none     | same                                            |
| 390 (mobile) | 358            | light / dark | 1419   | none     | same                                            |

Screenshots: `docs/sonar/side-widget/widget-<theme>-<viewport>-<width>.webp`.

## Theme

The widget uses app tokens only (`--text-*`, `--bg-primary`, `--emerald-text`, `--negative`,
`--warning-bg`), so it follows the reader's light or dark mode; Sonar's forced dark styling is
not applied. No raw hex in the new CSS (tested), `lint:branding` clean.

## Accessibility

- Catalyst rows are buttons with `aria-expanded` / `aria-controls`; sources and limitations use
  native `<details>`; focus rings use `--border-focus`.
- The chart has an `aria-label` naming the window and the number of markers; every number in
  it is also in text.
- Strength is a word, never colour alone. Loading stages come from the run's real stage
  events and the spinner respects `prefers-reduced-motion`.

## Not verified here

- A signed-in production run of the DIS question (no live auth from the sandbox).
- The widget inside the real Companion window chrome on the company page; the harness reuses
  its styles but not its header and composer.
