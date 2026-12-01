# Sonar visual acceptance report: card colour system and composition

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

| Element | Ratio |
| --- | --- |
| Faint legend and zone label (#7d8796 on #0f151c) | 5.05 |
| Registry badge | 5.35 |
| Muted labels (#8b949e on card) | 5.97 |
| Slate load chip | 6.37 |
| Violet explore eyebrow | 6.74 |
| Body text | 11.3 |
| Headline | 16.86 |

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
