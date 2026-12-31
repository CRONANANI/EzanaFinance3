---
name: design-review
description: Review new or changed UI against the Ezana Design System and theme tokens. Use when adding/altering any component, page, or styles — validates token usage, mono numerics, focus states, light/dark legibility, and that UI routes through the ds library instead of being hand-rolled.
---

# Design Review

Validate that UI changes conform to `docs/EZANA_DESIGN_SYSTEM.md` (it decides), the shared components
(`src/components/ds`, `src/components/dashboard/kit`) and the tokens (`src/app/theme-variables.css`).
Run this before committing UI. Section 16 of that document says at which level a correction belongs.

## 1. Inventory the diff

- `git diff --name-only` → list changed `.jsx/.tsx/.css` files.
- For each, ask: does this introduce a button/input/card/badge/modal/tab/table/
  numeric display that **should** be a `ds` component instead of hand-rolled?

## 2. Hard gates (must all pass)

Run the enforcement script on changed UI paths:

```
npm run lint:design                      # the shared pieces and the rules that kept being broken
npm run lint:cards                       # no outlined or shadowed cards
npm run lint:ds                          # the ds library itself
node scripts/check-ds-hex.mjs <path>     # any migrated dir/file
```

- [ ] **Zero hardcoded hex.** Every color references a token: `var(--…)` or the
      `token` map. The only allowed literal is `white` for text on emerald/danger fills.
- [ ] **No new global tokens.** Consume `theme-variables.css`; never add to it here.
- [ ] **Numerics are mono.** Every price/percent/count/ticker uses `<NumericValue>`
      / `<Ticker>` / `.ds-num` → JetBrains Mono + `tabular-nums`. No bare
      `toFixed()`/`toLocaleString()` rendered in a sans span.
- [ ] **Routes through the library.** New buttons/inputs/cards/badges/modals/tabs use
      `@/components/ds`, not a fresh `<button style={…}>` or `ez-*`/bespoke class.
- [ ] **Focus-visible.** Every interactive element shows a visible focus ring
      (the `.ds-*` layer provides emerald rings; custom controls must match).

## 3. Brand fidelity (visual)

- [ ] No box: no outline, shadow, grey or green panel around a section. Space and type separate it.
- [ ] Rows 40px apart, columns 24px. The first text starts on the left margin, the last control ends
      on the right one. Nothing is stretched to match a taller neighbour.
- [ ] Figures are `SummaryMetrics`; money tables are `Table variant="finance"` with headings over
      their own columns; return heat maps use `returnTileFill`.
- [ ] Buttons change colour on hover, nothing else. Switches have no track. Menus are solid.
- [ ] Search is never dark on a light page and its placeholder names what it searches.
- [ ] Each recurring problem was fixed in the shared piece, and three other pages were looked at.
- [ ] Typography: text in `--font-sans` (Plus Jakarta Sans); icons are Bootstrap Icons.

## 4. Light / dark legibility

- [ ] Toggle `body.light-mode` and re-check every changed surface for contrast.
- [ ] No element hardcodes a color that only works in one mode (the token flip
      handles both; hardcoding breaks one).
- [ ] Forced-dark scopes (`.force-dark-theme`, market-analysis, legal) still read.
- [ ] Sonar surfaces carry `.sonar-theme` (never `.force-dark-theme`) and read the `--sonar-*` palette: white page, translucent white cards, near-black ink, AA contrast on the composited card (`docs/sonar/design/SONAR_WHITE_THEME.md`).

## 5. Guardrails (must NOT be touched by UI work)

- [ ] `theme-variables.css` token **definitions** unchanged.
- [ ] Shared mock data files unchanged (enrich via client-side mappers instead).
- [ ] API auth layer (`withApiGuard` / `requireUser` / `getAdminClient`) untouched.

## 6. Verdict

Summarize: PASS, or a checklist of specific fixes with `file:line`. If a `ds`
component is missing a needed variant, prefer extending the library over a one-off.
