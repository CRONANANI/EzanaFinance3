# Benchmark validation screenshots (Nov 30 2026)

Production dashboard components (`ResearchBoard`, `ScreenDashboard`, the 6.7 cards) rendered
from the dashboard fixtures in a local harness, after this pass's fixes. Fixture data, not
live data; fonts and icons are not loaded in the harness, and the Desk Summary's market
block shows its offline state there.

| File | Benchmark | Compare with |
| --- | --- | --- |
| `fixture-semis-screen-1440.webp`, `-390` | 01 Screening | `../canonical/exemplary-semiconductor-screen.png` |
| `fixture-msft-dcf-1440.webp`, `-390` | 03 Valuation | `../benchmarks/03-valuation.webp` |
| `fixture-nvda-technical-1440.webp`, `-390` | 04 Technical | `../benchmarks/04-technical.webp` |
| `fixture-pltr-government-1440.webp`, `-390` | 05 Government contracts | `../benchmarks/05-government-contracts.webp` |

02 Correlation has no screenshot: no correlation dashboard exists to render (backlog R-1, C-4).

`final-<case>-<width>.webp`: the final-integration pass (Nov 30 2026), fixture harness, 1440
and 390 px, cases corr-semis, live-semis-screen, msft-dcf, nvda-technical and pltr-government.
