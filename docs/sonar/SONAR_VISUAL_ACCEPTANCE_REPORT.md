# Sonar visual acceptance report

This file holds the latest acceptance report first. The earlier report from the same day (card colour system, commit `2df5bf0`) follows it unchanged.

# Revision: cards match the company-research board (Dec 1 2026, afternoon)

**Why.** Noah found the cards still grey on the live answer (the 78% #0f151c card). He named the NVIDIA risks company-research board as the look every Sonar card must have.

**What changed.**

- Every card is now that board's `--san-card`: a 5% emerald veil, with no outline, shadow or blur.
- Panels inside a card are one more 5% veil.
- The board scrim is gone.
- The radius is 12px.

**Measured on the production ground (8, 16, 13).**

| Surface           | Colour       |
| ----------------- | ------------ |
| Card, this change | (8, 24, 19)  |
| Reference card    | (8, 25, 19)  |
| Grey card before  | (14, 20, 26) |

**Checks.**

- No opaque grey surface is left on a card in the five fixtures.
- 0 of 1,603 text nodes are below 4.5:1, in both account modes.
- All Sonar suites pass, and the build passes.

**Ship.** The commit and deployment are listed in the commit that adds this section (`git log`). This is local fixture testing only; the signed-in production page has not been inspected.

# Glass cards, spacing and Desk Summary composition (Dec 1 2026)

Reference ping: "Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?"

All visual results come from the local browser harness (Chrome, Playwright) rendering the real Sonar production components against the repo's deterministic fixtures. Save is shown; Share and More need a signed-in personal plan and do not appear in the harness. **This is local fixture testing, not authenticated production verification.** The deployed, signed-in Sonar response has not been inspected.

## 1. Commit

`ca3c9d6` on `main`, pushed to `CRONANANI/EzanaFinance3` (fast-forward from `c50fb08`; no concurrent commits on main).

## 2. Deployment status

- Vercel production deployment `dpl_A7sQ2CoJ7Jx4ZftpFt8KMjQreeMZ` was built from commit `ca3c9d6`.
- Its state is **READY**, and it is aliased to `ezana.world`.
- The local `next build` also passed (exit 0).
- READY means the build shipped. It is not a visual check of the live, signed-in page.

## 3. External card gap

- **Token:** `--sonar-research-card-gap: 10px`, measured from the reference.
- **Five fixtures at 1440:** every card-to-card gap is 10px, except:
  - up to 4px more under the semis screen's paired charts, from the pairing tolerance;
  - the valuation scenarios hole in MSFT DCF (see section 14).
- **Before:** gaps were 22px, 100px, 16px, 8px and 0px in places.

## 4. Desk Summary

- **1440 and 1024:** two columns.
  - Evidence and sources sits directly under Save, top-aligned beside the headline.
  - The conclusion and Key takeaways are on the left.
- **390:** stacked, with the evidence after the takeaways. Save stays on the heading row.
- **Evidence list:** one list, not duplicated.

## 5. Read As

- **1440, 1024 and 390:** both lines are visible above the KPI row, with Edit.

## 6. Key takeaways

- **Separators:** no rule above the block and none between the items.
- **Markers:** the status markers are intact.

## 7. Card material

- **Values:**
  - canonical card at 78%;
  - 11% white outline;
  - 1px top highlight;
  - faint drop;
  - 8px blur.
- **Where:** applied to every top-level card family. A card inside a card is an opaque inset.
- **Old styling:** the old opaque card and the uneven outlines (some families had none) are gone.
- **Desk Summary:** emerald stays in its header, not as a frame.
- **Rendered on two grounds:**
  - the dark answer ground;
  - the brightest Sonar band ground (that render was superseded by the revision above; the after screenshots are now on the production ground).

  On both, a trace of the ground shows through and numbers, axes and tables stay crisp.

## 8. Semantic colours

Roles, status chips, source badges and chart marks are unchanged. Two inks were raised for contrast:

- the medium-confidence pill;
- the "Behind" chip.

## 9. Charts

- **Scatter:** the key is under the plot, giving +30 units of plot height, with a compact size key.
- **Flows:** they meet the margin chart (526 vs 530px; before, 526 vs 475px).
- **Scatter beside the funnel and checks:** 740 vs 741px at 1440, 808 vs 808px at 1280.
- **Funnel and table:** compact, not stretched.

## 10. Responsive QA

Five fixtures at six widths (1440, 1280, 1024, 768, 390, 320):

| Check                             | Result |
| --------------------------------- | ------ |
| Element overflow                  | 0      |
| Page horizontal scroll            | None   |
| SVG text outside its rendered box | 0      |
| Implicit grid tracks              | None   |

The narrowest Desk Summary evidence column is 230px.

## 11. Contrast (computed WCAG)

Every visible text node on the board was measured on the five fixtures, 1,603 nodes per pass. Foregrounds were composited over the effective background, including the translucent card and the board scrim.

| Account / ground                                                 | Nodes below 4.5:1 |
| ---------------------------------------------------------------- | ----------------- |
| Dark accounts                                                    | 0                 |
| Light-mode accounts (forced-dark Sonar over the takeover ground) | 0                 |
| Worst case, the brightest band stop (#086049)                    | 0                 |

**Worst cases** (dark / light):

| Element                   | Ratio        |
| ------------------------- | ------------ |
| Faint zone label          | 5.11 / 5.02  |
| Source badge              | 5.35         |
| Card titles in muted grey | 5.64         |
| Axis and muted subtitles  | 6.04 / 5.94  |
| Status chip               | 6.48 / 6.34  |
| Role eyebrow              | 6.83 / 6.71  |
| Body                      | 10.5 or more |
| Headline                  | 16.8 or more |

## 12. Interaction checks

All checks passed, with no console errors and no network requests:

- the correlation matrix title and the evidence menu;
- the Additional context disclosure at 1024;
- government chart and table switching at 1440 and 390, with hatched, unknown, zero and in-progress states;
- the technical levels table;
- the valuation recompute ($163.58 to $134.42 base case, 0 network requests);
- the follow-up submit.

## 13. Regression tests

- **Sonar suites:** all `test:sonar-*`, `test:org-sonar*` and `test:datasets-sonar` suites pass.
- **New suite:** `test:sonar-glass-spacing` (12 tests), chained into `npm test`.
- **Updated suites:** seven, where they encoded the superseded rules.
- **Echo:** all 8 bubble figures are byte-identical.
- **Gates and build:**
  - `lint:branding` is clean;
  - ESLint and Prettier are clean;
  - no em dashes were added;
  - `next build` passes.
- **Homepage:** the authenticated homepage is untouched, because every rule is scoped to the Sonar answer.

## 14. Remaining differences from the approved benchmark

- **MSFT DCF:** "Valuation scenarios" keeps its natural height beside the taller sensitivity table. This leaves about 95px of grid space under it, from the bento packer's existing rule. Packing the next short card into that space needs a change to the board packer (`layout.js`). That is a layout change rather than a presentation change, so it is left for a separate brief.
- **Paired charts:** they end within 4px of each other, not exactly level.
- **Share and More:** they render only for signed-in personal accounts, so their position was confirmed with Save alone in the harness.
- **Performance:** checked only in headless Chrome with software compositing. Median frame time was the same with and without the blur, but this is not a GPU profile on a real device.

## 15. Screenshots

- **After:** `docs/sonar/glass-cards/after/<case>-<width>.jpg`, for five cases at 1440, 1024 and 390, rendered on the production Sonar ground (revision above).
- **Before:** `docs/sonar/card-colours/after/`, the previous state, at the same cases and widths.
- **Decision:** accepted for production on the local evidence above. The next step is to open the semis ping on ezana.world, signed in, in both account themes.

---

## Earlier report (same day): card colour system and composition

Date: Dec 1 2026. Reference ping: "Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?"

All visual results below come from the local browser harness (Chrome, Playwright) rendering the real Sonar components against the repo's deterministic fixtures. **Nothing here is a live production verification.** Production has not been checked with a signed-in account in a browser.

## 1. Commit

`2df5bf0502040bcaee3e761c7440c5644eebc599` on `main`, pushed to `CRONANANI/EzanaFinance3` (fast-forward from `20c2a6b`; no concurrent commits needed a rebase).

## 2. Deployment status

- Vercel production deployment `dpl_35HDdqPuZFwJzaUDwKuHwLbXp7ek` was built from commit `2df5bf0`.
- Its state is **READY**, and it is aliased to `ezana.world`.
- The local `next build` also passed (exit 0).
- Deployment READY means the build shipped. It is not a visual check of the live page.

## 3. Colour system fidelity

- Every one of the colours in `docs/sonar/card-colours/spec/sonar-card-colors.json` is declared in `src/components/sonar/sonar-card-colors.css`, matched value for value by test.
- Faint text is `#7d8796`; the old `#6b7280` is not declared.

## 4. Scope

- The palette is scoped to `.force-dark-theme :is(.san, .srb, .srr, .sfu)`.
- There is no `:root` declaration, and no other stylesheet re-declares the canonical names (by test).

## 5. Roles

- Five roles appear only in the card header, as a 28px tile with a 16px icon plus a mono eyebrow.
- Only the Desk Summary has the emerald frame (by test).
- Visually confirmed on all five fixtures.

## 6. Status chips

- There are six chips.
- On the semis screen, "Classification loading" is now the slate dashed `load` chip, where it was previously a warn style.
- No red appears on the reference board.

## 7. Source badges

- The badges are E, S, R and I, set by `sourceType`.
- The semis Desk Summary shows:
  - S for SEC XBRL;
  - S for SEC Form 13F;
  - I for the industry registry.

## 8. Chart marks

- Qualifies is emerald and missed is slate.
- SMTK, held for data review, is amber dashed both in the margin chart and in the scatter legend.
- The 25% bar is a slate dashed threshold.
- The funnel steps are slate and the result is emerald.

## 9. Content-aware composition

- At 1440, the rows are:
  - margin (669px wide) with flows (478px);
  - scatter (669x741) with the funnel plus checks column (478x741).
- No card is stretched to its neighbour.
- Below 900px of board width, the cards stack in reading order.

## 10. Responsive QA

Checked on 5 fixtures at 6 widths (1440, 1280, 1024, 768, 390 and 320):

- element overflow: 0;
- page horizontal scroll: none;
- SVG text outside its rendered box: 0.

The "25% bar" label was clipped by about 4px at 1440 and 1280. This was fixed before the commit.

## 11. Contrast (computed WCAG, both account themes)

**Method**

- Every visible text node on the board was swept on the five fixtures: 1,575 nodes per theme.
- Foregrounds were composited over the effective background.

**Results**

- In dark accounts, 0 nodes were below 4.5:1.
- In light-mode accounts (`html.light-mode` and `body.light-mode`), 0 nodes were below 4.5:1 inside the forced-dark Sonar run.

**Worst cases** (same in both themes)

| Element                                          | Ratio |
| ------------------------------------------------ | ----- |
| Faint legend and zone label (#7d8796 on #0f151c) | 5.05  |
| Registry badge                                   | 5.35  |
| Muted labels (#8b949e on card)                   | 5.97  |
| Slate load chip                                  | 6.37  |
| Violet explore eyebrow                           | 6.74  |
| Body text                                        | 11.3  |
| Headline                                         | 16.86 |

**Harness note**

- In light mode, the harness's own page body is white, while `/sonar` paints its dark takeover ground behind the run.
- The light-mode sweep therefore painted that ground (#032a21).
- Without it, the transparent "Read as" strip measured low against the white harness page. That is a harness artifact, and it does not occur on `/sonar`.

## 12. Interaction checks

All checks passed, with no console errors and no network requests:

- the correlation matrix cell titles and the evidence menu;
- the Additional context disclosure at 1024;
- government chart and table switching at 1440 and 390, with hatched, unknown, zero and in-progress states;
- the technical levels table;
- the valuation recompute ($163.58 to $134.42 base case on input change, with 0 network requests);
- the follow-up submit.

## 13. Echo regression

All 8 Echo bubble figures render byte-identical, using the shared label engine with the new `reserved` option defaulting to none.

## 14. Screenshots

- **Before:** `docs/sonar/card-colours/before/`, the five production screenshots Noah supplied.
- **After:** `docs/sonar/card-colours/after/<case>-<width>.jpg`, for five cases at 1440, 1024 and 390:
  - semis screen;
  - MSFT DCF;
  - NVDA technical;
  - semis correlation;
  - PLTR government.

## 15. Tests and gates

- **Tests:**
  - all `test:sonar-*`, `test:org-sonar*` and `test:datasets-sonar` suites pass;
  - this includes the new `test:sonar-card-colors` (11 tests), which is chained into `npm test`;
  - six existing suites were updated where they encoded the superseded rules: borderless cards, the 80% panel, letter initials, and the 12-column grid.
- **Gates:** `lint:branding` is clean, ESLint is clean on the changed files, Prettier is clean, and no em dashes were added.
- **Unchanged:**
  - no financial value, benchmark or fixture changed;
  - no paid or model calls;
  - no SQL;
  - no migration.

## Decision

The work is accepted for production on the harness evidence above.

Remaining step: once the deployment is ready, open the semis ping on ezana.world in both account themes. This is to confirm what the harness cannot see: live data shapes, the takeover ground, and the real navigation.
