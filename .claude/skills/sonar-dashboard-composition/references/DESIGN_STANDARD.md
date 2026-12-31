# Sonar dashboard design standard

Reference: `docs/sonar/answer-templates/04-screen-semiconductors-margin-13f.webp` (1440 px)
and `-390.webp` (phone), rendered from the approved artifact "Ezana Sonar exemplary answer:
semiconductor screen" (claude.ai design canvas, Nov 30 2026). The question: "Which
semiconductor companies have operating margins above 25% and increasing institutional
ownership breadth?" Every figure in it was computed from Ezana's Supabase tables
(`sec_fundamentals`, `ezq_13f_holdings`, `sec_13f_effective_filings`, `company_industry`),
not from the wireframe it replaced. The exported HTML is not stored in the repo; this file
and the images carry what future work needs.

## 1. What the reference shows, top to bottom

1. Navigation bar: Sonar wordmark left, ibex logo centred, account, settings and logout
   (red) right.
2. Left rail: Research, Current report (five free sections), Deep research (seven locked
   sections, "Not run" pill), Run deeper research card.
3. Query bar pill, then three standard dropdowns: Research controls, Evidence and sources,
   Next steps.
4. "Read as" line: Subject, Instruction, and the one interpretation the reader must know
   ("ownership breadth is managers holding the stock, not shares held"), with Edit.
5. KPI row, four tiles: 7 of 89 matches; 38.6% median margin; +9 median change in 13F
   managers; 1,569 comparable 13F managers. Each tile: icon, mono value, label, basis line.
6. Desk Summary: eyebrow with mode and answer time, Save and Share; headline that names the
   answer; a paragraph with numbered citations that states the count at each step, the
   leader and the notable failures; a provenance line (computed from filings, 13F as of,
   fiscal years covered). Right rail: Key takeaways (three) and Evidence and sources (three,
   numbered to match the citations).
7. Charts, two per row: operating margin bars with the prior year marked and a gold 25% bar;
   "Who added and who left" (managers that opened above the axis, closed below, net under
   each ticker); margin against breadth scatter with the qualifying quadrant tinted; "How the
   screen narrowed" funnel 104 → 89 → 13 → 11 → 7 with the reason at each step.
8. Matches table, then the four margin-only near-misses under a caps subheading, muted.
9. Screen checks (each check with its result) beside Coverage and data gaps (gold).
10. Suggested follow-up questions (specific to this answer) and the follow-up input.

## 2. Information hierarchy

Answer first (headline, then its figures), proof second (charts), exact values third (table),
trust fourth (checks, gaps, sources), then where to go next. A reader who stops after the
Desk Summary has the answer, its size and its main caveat.

## 3. Visual contract

All values come from tokens (`src/app/theme-variables.css`, `src/components/sonar/sonar-tokens.css`, and,
since Dec 1 2026, the authoritative card colour system `src/components/sonar/sonar-card-colors.css`,
which wins inside the Sonar answer: five header roles, six status chips, four source badges, chart marks).
Never hardcode hex in components.

**Dec 14 2026: Sonar is permanently white** (`.sonar-theme`, `docs/sonar/design/SONAR_WHITE_THEME.md`). The table below is the white identity; the dark values it replaced are in git history.

| Property      | Rule                                                                                                                           | Token, white value                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| Ground        | Pure white page with the green dotted backdrop (one layer, `--sonar-wave-opacity`)                                             | `--sonar-page-background` #ffffff              |
| Card surface  | Translucent white (93%) with a green-grey hairline and the lightest shadow; chart cards 98%; 12px radius                       | `--sonar-card-background`, `--san-card`        |
| Inner tiles   | Secondary surface #f5f9f7, no frame of its own                                                                                 | `--sonar-surface-secondary`                    |
| Radius        | Cards 12 px, tiles 8 px, chips and pills full                                                                                  | `--sonar-radius`, `--sonar-radius-tile`        |
| Gaps          | 10 px between every pair of cards at every width (no margins that add to it); 8 px inside dense groups                         | `--sonar-research-card-gap`                    |
| Card padding  | 16 px 18 px (12 px 14 px on phones)                                                                                            | `--sonar-pad`                                  |
| Text          | Fully opaque; primary #10251d, supporting #52645c, labels #65776d (AA on the composited card)                                  | `--sonar-text-primary`, `-secondary`, `-muted` |
| Emerald       | Primary series, positive change, selected, primary button; never decoration                                                    | `--sonar-series-primary`, `--emerald-text`     |
| Comparison    | Muted grey (failed or prior) or blue (the opposing flow)                                                                       | `--sonar-series-benchmark`                     |
| Threshold     | Slate dashed line with a label                                                                                                 | `--chart-threshold` #52645c                    |
| Negative      | Red-muted, always with a minus sign                                                                                            | `--sonar-neg`                                  |
| Type          | Plus Jakarta Sans for words; JetBrains Mono tabular for every number, ticker, date, axis tick and caps eyebrow                 | `--font-sans`, `--font-mono`                   |
| Sizes         | Headline 24 px/700; card title 16 px/700; body 14 to 15 px; caps eyebrow 11 px mono emerald; axis 11 px mono; table 13 px mono | `--type-*`                                     |
| Source footer | Hairline above, 11.5 px faint: source, period, basis                                                                           |                                                |
| Icons         | Bootstrap Icons only, stroke, 14 to 18 px                                                                                      |                                                |

Surface opacity: the brief behind this skill asked for roughly 80%-opaque card surfaces.
Sonar 6.7 deliberately made the surfaces opaque (`--sonar-surface` = `--card-bg`) because the
earlier translucent cards read as muddy over the band backgrounds. If translucency is wanted,
change `--sonar-surface` once in `sonar-tokens.css` and re-verify contrast; never set it per
card. Text and chart marks stay fully opaque either way.

Numbers: money two decimals in tables (compact `$133.19B` in tiles and tables of large
values), signed changes (`+18`, `−52`, `+48.5 pts`), percentages one decimal, missing values
`N/A`. No em dashes anywhere.

Legends sit under the chart, left-aligned, as text with small swatches. Tooltips are the
only floating surfaces: solid ground, border, shadow, mono values.

## 4. Desk Summary layout

- Natural height, no fixed height. The left column (headline, summary, provenance) and the
  right rail (takeaways, sources) must end close to each other.
- The reference itself fails this at 1440 px: the rail is taller than the summary and leaves
  an empty band under the paragraph. The fix, in order of preference: keep takeaways to three
  lines each and sources to three rows; move the provenance line and the Market Context or a
  compact KPI into the left column; at widths where the rail would overhang by more than
  ~80 px, put takeaways under the summary as a row of short tiles instead of a rail.
- Never hide a material limitation to shorten the card; use "View all sources" for depth.
- Test with a one-sentence summary and with a five-sentence summary.

## 5. Do and don't

| Do                                                                                             | Don't                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Headline names the answer ("Seven companies clear both bars: ...")                             | Headline restates the question                                                                                                                |
| Show near-misses (passed one condition) muted under the matches                                | Hide everything that failed                                                                                                                   |
| Funnel with the reason each stage lost companies                                               | A count with no explanation                                                                                                                   |
| State the reading of an ambiguous term in the "Read as" line                                   | Silently pick a meaning                                                                                                                       |
| Comparable-filer 13F counts, CUSIP matched                                                     | All-filer counts across quarters                                                                                                              |
| Coverage gaps in the free answer (missing filers, out-of-universe peers, fiscal-year mismatch) | Claims of completeness                                                                                                                        |
| Value labels that never sit on a marker                                                        | A value label crossed by the prior-year tick (seen in the reference at 60.5% and 60.4%; offset the label past the larger of value and marker) |

## 6. Quality checklist

- Does the Desk Summary answer the question in its headline?
- Is every KPI tile a real figure that matters to this question?
- Is the primary chart the right form for the question's shape?
- Does each supporting card add a distinct insight?
- Are the charts readable at 1440 and at 390 (labels, ticks, legends)?
- Does every visual carry source, period and basis?
- Are there blank regions (oversized summary, half-empty cards)?
- Are card styles consistent (one surface, one radius, the 7% hairline; role colour only in the header tile and eyebrow)?
- Is the page text-heavy anywhere a chart or table would be clearer?
- Is the table placed after the charts and does it include near-misses?
- Are the follow-ups specific to this answer?
- Does it match the branding guide and resemble the reference's quality?

## 7. Unacceptable patterns and corrections

| #   | Pattern                                     | Correction                                                                              |
| --- | ------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1   | A generic dataset table replaces the answer | Compute the answer; dataset cards are background only                                   |
| 2   | Macro series in a company screen            | Admit macro only when the question names it (`admitEvidence`)                           |
| 3   | Two valuation models                        | One DCF; snapshot and model deduplicated by the composer                                |
| 4   | A chart the data cannot support             | Grammar rejection; omit or show unavailable                                             |
| 5   | Missing dates or units                      | Source footer and axis titles with period and unit                                      |
| 6   | Hardcoded sample figures                    | Every value from a computed row; fixtures labelled and dev-only                         |
| 7   | Desk Summary with an empty lower half       | Section 4                                                                               |
| 8   | Decorative KPI tiles                        | Fewer tiles; each one a figure the answer depends on                                    |
| 9   | Inconsistent colours or radii               | Sonar tokens only; `lint:branding`                                                      |
| 10  | Borders around everything                   | Tonal surfaces and hairline rules only                                                  |
| 11  | Tiny table text                             | 13 px mono values, 11 px caps headers, horizontal scroll inside the card                |
| 12  | Charts below long prose                     | Prose stays in the Desk Summary; charts follow it directly                              |
| 13  | Invalid screen intersections                | Each stage runs on the previous stage's survivors; show the funnel                      |
| 14  | Generic follow-ups                          | Follow-ups that extend this answer (add the excluded peers, rank by the second measure) |
| 15  | A card that passes tests but never renders  | The six render levels; `measureBoard`                                                   |
| 16  | A second dashboard shell                    | Plug into `SonarAnswerFrame`, `SonarDeskSummary`, `ResearchBoard`                       |
