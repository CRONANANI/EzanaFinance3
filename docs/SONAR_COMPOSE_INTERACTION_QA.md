# Sonar Compose interaction QA (Nov 30 2026)

- Suggestions: `composeSuggestion` gives Subject and Instruction from the question;
  `normalizeScreenText` maps "chip makers", "twenty five percent", "over", "funds buying"
  (holder count, not shares), bare "margins" (operating margin), each reading shown.
- Accept closes the editor; Reset restores the recommended analyses; editing uses the
  existing typed parameter controls; a universe screen needs no Subject.
- Overlay: the analysis editor is an absolutely positioned popover (`role="dialog"`) on a
  solid ground, inside the viewport (max-height 60vh, scrolls), closing on Escape (focus
  returns to the edit button), click outside and submit. The page does not reflow.
- The board's "Read as" strip repeats the reading above the KPI cards, with Edit focusing
  the query field.
- Not covered: choosing alternative readings from a list (only accept or edit).
