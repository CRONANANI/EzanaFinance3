# Global Power Rankings: scoring audit and shadow comparison

Date: 26 December 2026. Published method audited: `empire-v1.2`, `dimension-set-v1`,
snapshot 1, reporting year 2024. Status: **shadow only. No weight, normalization rule,
indicator or provider was changed.** Two display names changed (section 4).

Every number below was read from production (read-only) or computed from that export by
`src/lib/empire/shadow-composite.js`. The rebuild of the published method matches all
563 published 2024 dimension scores to within 0.005 points.

## 1. How a score is made today

1. For each indicator and year: min-max across the countries that reported it **that year**.
   Lower-is-better indicators are inverted once.
2. Dimension = weighted average of whichever of its indicators the country reported.
3. Composite = plain average of the dimensions it has. At least 8 of 11 are needed.
4. Nothing is imputed.

## 2. Indicator evidence

Countries with a 2024 value, of the 60 loaded. All are World Bank WDI series.

| Dimension                      | Indicator                            | Series               | Weight | Direction | 2024 values       |
| ------------------------------ | ------------------------------------ | -------------------- | ------ | --------- | ----------------- |
| Economic Output                | GDP, nominal                         | NY.GDP.MKTP.CD       | 1      | higher    | 60                |
|                                | GDP, PPP                             | NY.GDP.MKTP.PP.CD    | 1      | higher    | 60                |
|                                | GDP per capita, PPP                  | NY.GDP.PCAP.PP.CD    | 0.5    | higher    | 60                |
| Real Economic Growth           | Real GDP growth                      | NY.GDP.MKTP.KD.ZG    | 1      | higher    | 60                |
| Debt Burden                    | Central government debt, % GDP       | GC.DOD.TOTL.GD.ZS    | 1      | lower     | 17                |
|                                | External debt, % GNI                 | DT.DOD.DECT.GN.ZS    | 0.5    | lower     | 25                |
| Trade                          | Merchandise exports, US$             | TX.VAL.MRCH.CD.WT    | 1      | higher    | 60                |
|                                | Exports, % GDP                       | NE.EXP.GNFS.ZS       | 0.5    | higher    | 57                |
| Education                      | Tertiary enrolment                   | SE.TER.ENRR          | 1      | higher    | 36                |
|                                | Adult literacy                       | SE.ADT.LITR.ZS       | 1      | higher    | 10                |
|                                | Education spend, % GDP               | SE.XPD.TOTL.GD.ZS    | 0.5    | higher    | 10                |
| R&D and Technology Exports     | R&D, % GDP                           | GB.XPD.RSDV.GD.ZS    | 1      | higher    | 10                |
|                                | Researchers per million              | SP.POP.SCIE.RD.P6    | 1      | higher    | 8                 |
|                                | High-tech exports, % of manufactured | TX.VAL.TECH.MF.ZS    | 0.5    | higher    | 52                |
| Infrastructure                 | Access to electricity                | EG.ELC.ACCS.ZS       | 0.5    | higher    | 60                |
|                                | Internet users, %                    | IT.NET.USER.ZS       | 1      | higher    | 60                |
|                                | Mobile subscriptions per 100         | IT.CEL.SETS.P2       | 0.5    | higher    | 56                |
| Military Expenditure Intensity | Military spend, % GDP                | MS.MIL.XPND.GD.ZS    | 1      | higher    | 58                |
|                                | Armed forces personnel               | MS.MIL.TOTL.P1       | 0.5    | higher    | **0** (ends 2020) |
| Wealth Gaps                    | Gini index                           | SI.POV.GINI          | 1      | lower     | 11                |
| Cost Competition               | Labour force participation           | SL.TLF.CACT.ZS       | 0.5    | higher    | 59                |
|                                | CPI inflation                        | FP.CPI.TOTL.ZG       | 0.5    | lower     | 60                |
| Resource Efficiency            | Energy use per unit of GDP           | EG.USE.COMM.GD.PP.KD | 1      | lower     | 60                |

The live page lists the same table from the snapshot itself (Dimension Intelligence and
Methodology), so it cannot drift from the data.

## 3. Verified findings

| #   | Finding                                                                                                                                                                                                                                                 | Evidence                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | **Only 60 of 219 registered economies have scoring indicators loaded.** 59 are ranked.                                                                                                                                                                  | The world-wide load has not run. The page now says "Indicators not loaded yet" for the rest.         |
| 2   | **Published ranks are unstable from year to year.** Average move 2023 to 2024: 9.6 places.                                                                                                                                                              | Same-year-only inputs change who reports what. Using the latest value within 5 years cuts it to 4.8. |
| 3   | **Military measured spending burden, not strength.** US: 3.43% of GDP scores 9.5. Ukraine: 33.96% scores 100 and pushes everyone else towards zero.                                                                                                     | Personnel has no value after 2020, so one ratio decides the dimension.                               |
| 4   | **Technology usually rests on one ratio.** Philippines scores 100 from high-tech exports at 60.4% of manufactured exports. US: 24.3%, score 39.7.                                                                                                       | Neither has a 2024 R&D or researcher value.                                                          |
| 5   | **Debt mixes two concepts.** Russia scores 100 on central government debt (17.85% of GDP), Iran 100 on external debt (2.04% of GNI). China, India, the Philippines and Ukraine are scored on external debt only; the US and UK on government debt only. | Not like for like. Ireland, Japan, Germany and France have no debt score.                            |
| 6   | **Missing dimensions help some countries.** Ireland (rank 2) is scored on 8 of 11: no debt, education or inequality score.                                                                                                                              | With education and inequality filled by the latest value (10 of 11), Ireland is 7th.                 |
| 7   | **Most dimensions are ratios.** Only Economic Output and Trade carry size.                                                                                                                                                                              | Removing Economic Output drops the US from 6 to 23.                                                  |
| 8   | The sign of every inverted indicator is right, and inverted once.                                                                                                                                                                                       | Covered by tests.                                                                                    |

### Why the United States is 6th and Ireland 2nd

Rank after removing one dimension (coverage rule kept in proportion):

| Removed                        | US  | Ireland | China | Germany | Japan |
| ------------------------------ | --- | ------- | ----- | ------- | ----- |
| None                           | 6   | 2       | 1     | 25      | 43    |
| Economic Output                | 23  | 2       | 1     | 26      | 46    |
| R&D and Technology Exports     | 3   | 11      | 1     | 19      | 44    |
| Resource Efficiency            | 4   | 6       | 1     | 29      | 45    |
| Real Economic Growth           | 5   | 2       | 1     | 8       | 34    |
| Debt Burden                    | 5   | 4       | 1     | 23      | 39    |
| Military Expenditure Intensity | 6   | 2       | 1     | 20      | 40    |

China stays first whichever dimension is removed.

## 4. What changed now

Labels only, same ids and scores: Military Strength is shown as **Military Expenditure
Intensity**; Innovation & Technology as **R&D and Technology Exports**. Cautions sit beside
the affected dimensions.

## 5. Shadow comparison, 2024

Rank (score). None of these is live.

|                                 | Published           | A. Latest within 5 years | B. A + winsorized, log for size | C. A + fixed 2015-19 bounds | D. B + like-for-like concepts |
| ------------------------------- | ------------------- | ------------------------ | ------------------------------- | --------------------------- | ----------------------------- |
| United States                   | 6 (53.3)            | 6 (53.2)                 | 10 (62.1)                       | 12 (63.3)                   | 8 (66.6)                      |
| China                           | 1 (61.6)            | 1 (62.6)                 | 2 (67.2)                        | 2 (67.9)                    | 2 (71.2)                      |
| India                           | 26 (46.0)           | 8 (52.7)                 | 15 (61.0)                       | 16 (62.3)                   | 18 (63.4)                     |
| Japan                           | 43 (40.5)           | 37 (45.2)                | 22 (59.2)                       | 20 (61.4)                   | 17 (63.4)                     |
| Germany                         | 25 (46.1)           | 15 (48.5)                | 8 (62.6)                        | 8 (65.0)                    | 6 (67.5)                      |
| United Kingdom                  | 33 (43.0)           | 32 (45.8)                | 23 (59.1)                       | 21 (61.2)                   | 15 (63.6)                     |
| France                          | 28 (45.1)           | 33 (45.7)                | 17 (60.3)                       | 15 (62.5)                   | 10 (65.1)                     |
| Russia                          | 4 (54.7)            | 9 (52.4)                 | 3 (66.3)                        | 6 (66.3)                    | 4 (69.0)                      |
| Ireland                         | 2 (55.6)            | 7 (52.7)                 | 11 (61.8)                       | 14 (62.8)                   | 13 (64.4)                     |
| Switzerland                     | 5 (53.8)            | 3 (54.0)                 | 7 (64.4)                        | 7 (65.9)                    | 7 (67.0)                      |
| Ranked                          | 59                  | 60                       | 60                              | 60                          | 60                            |
| Rank correlation with published | 1.00                | 0.77                     | 0.73                            | 0.70                        | 0.69                          |
| Average rank move, 2023 to 2024 | 9.6                 | 4.8                      | 3.6                             | 3.6                         | 3.4                           |
| Top five                        | CHN IRL KOR RUS CHE | CHN KOR CHE SGP DNK      | KOR CHN RUS NLD SGP             | KOR CHN NLD SGP DNK         | KOR CHN NLD RUS SGP           |

D replaces ratio inputs with the concept the dimension names: economics split into scale and
prosperity at half weight each (its total share is unchanged), military spending in US$
(share of GDP x GDP) plus personnel (2020 values), R&D spending in PPP dollars, and
central government debt only.

**No variant puts the United States first, and none was tuned to.** The remaining reasons are
structural: eleven equal dimensions, most of them ratios, with no finance, reserve currency,
alliance or governance dimension scored yet.

## 6. Hypotheses, not verified

- Loading all 219 economies will shift min-max bounds and every rank. Size unknown.
- Reserve currency, financial markets and governance would probably lift the US. Governance
  figures exist in production; adding them needs a methodology decision.
- Log scaling compresses size gaps (US 97, China 89, India 67 on Economic Output under B),
  which may understate the lead of the largest economies.
- High-tech export shares for Ireland, Singapore and the Philippines probably reflect
  multinational assembly and re-export. The loaded data cannot test this.

## 7. Limits

- The export holds raw values from 2015, so shadow results cover recent years only.
- D multiplies a ratio by GDP; it is an estimate, not a reported spending figure.
- 60 countries are not the world. Repeat this after the full load, before any approval.

## 8. Recommended order

1. Load the existing indicators for every registered economy, then rerun this comparison.
2. Consider A (latest value within 5 years, year shown): it fixes the largest verified problem.
3. Then B, then D, each as its own versioned methodology, with its own approval.

Reproduce: `node --import ./scripts/register-empire-loader.mjs scripts/empire-shadow-composite.mjs export.json 2024 --dims`
