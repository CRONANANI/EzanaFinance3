# Sonar query contracts and rendering rules (Nov 30 2026)

- A computed question (screen, comparison, dependence) is never answered from retrieved
  passages: research runs the Composer; Quick shows the honest computed state with a
  "Run the screen as research" action (no reservation, no synthesis call).
- Off-topic evidence is rejected before it can be cited (`admitEvidence`).
- Screening semantics: operating margin = operating income / revenue, latest filed fiscal
  year; breadth = distinct comparable 13F managers (filed both quarters, CUSIP matched, SH
  only, no options); change = current minus prior. Conditions intersect per company; unknown
  is never a pass or a fail; near misses failed exactly one condition with every other one
  passing.
- A margin above 100% is kept as filed and flagged, never dropped.
- Every chart reads only the screen record; a chart missing its inputs states why.
- Cache keys: `landing:v9`, `sonar:qa:v3` (no shared key across distinct questions).
