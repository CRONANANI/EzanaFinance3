# Sonar universal response shell (P0, Nov 30 2026)

Every Sonar route ends in one of two states: an answer that passed the query-evidence-answer
contract, or a transparent state that says what the question needs and offers the run that
computes it. There is no third state where a mismatched answer is shown as a success.

| Route                             | Answer                                                       | Honest state                                                                                     |
| --------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Quick ping (landing band, /sonar) | Desk Summary over admitted evidence                          | `SonarComputedRequired`: universe, conditions and how each is read, "Run the screen as research" |
| Quick ping (/api/sonar/query)     | Live briefing over admitted evidence                         | Same component, from `computedRequired`                                                          |
| Standard and deep research        | ResearchBoard with the Composer's computed tables and charts | Engine audit, valuation gap, coverage notes (unchanged)                                          |
| Saved, history, follow-ups        | Rebuilt from the saved run                                   | Same as their source route                                                                       |

Header controls (Research Controls, Evidence and Sources, Next Steps) are the existing
`SonarAnswerFrame` tools row on research routes. Next Steps on a computed Quick state are the
contract's deterministic steps (`contractNextSteps`): run the computation, ask it in the
normalized wording, see the universe.

Evidence and Sources: the Quick payload now carries `rejected` (title, dataset, reason) next to
`searched` and the cited sections, so used and rejected evidence are distinguishable. Dataset
cards are labelled "Related datasets, background, not used in the answer" and are not shown
for a computed question.

## Compose

- A screen over a universe (a sector or named tickers) no longer opens with an empty Subject
  field: the universe is the subject. The row shows the suggested Subject and Instruction
  from `composeSuggestion` (for the semiconductor question: "Semiconductor companies" /
  "Screen for operating margin above 25% and increasing institutional ownership.").
- The row editor is a popover (`role="dialog"`, absolutely positioned on a solid ground): it
  does not push the answer down, closes on Escape (focus returns to the edit button) and on a
  click outside, and the Compose menu closes on submit as before.
- Smart matching (`normalizeScreenText`): "chip makers" to semiconductor companies, "twenty
  five percent" to 25%, "over" to above, "funds buying" to rising 13F holder count (with the
  note that this is holder count, not shares held), bare "margins" to operating margin (noted).
  Every rewrite that changes meaning is shown to the reader.
