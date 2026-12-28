# Ezana Sonar: card colour system

Each card gets one role colour that says what kind of content it holds. Emerald is kept for the answer and for things that passed. Status sits on chips and never borrows a card's role colour.

## Files

| File                     | What it is                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `sonar-card-colors.css`  | CSS custom properties plus ready classes (`.sonar-card`, `.role-*`, `.status--*`, `.source-badge--*`) |
| `sonar-card-colors.json` | The same values as JSON, for a Tailwind config, a theme file or chart code                            |
| `preview.html`           | Open it in a browser to see every role, status chip and source badge                                  |
| `canvas-source/`         | The two artboards from the Claude Design canvas (`.dc.html`), for reference only                      |

## Rules

1. **Emerald means the answer.** Use it for findings, verified figures and passed checks. Don't use it on card frames, dividers or decoration.
2. **Role colour goes on the header only.** The icon tile and eyebrow label carry the role. The frame stays a neutral hairline (white at 7%).
3. **Status is its own layer.** There are six chip styles: pass, flag, load, fail, no data, count. Loading is never amber.
4. **Red only for a real failure.** A company that missed a screen condition is slate, not red.

## Role map

| Role     | Ink       | Cards                                                        |
| -------- | --------- | ------------------------------------------------------------ |
| Answer   | `#34d399` | Desk summary, key metrics, takeaways, ranking chart          |
| Evidence | `#60a5fa` | Evidence and sources, evidence explorer                      |
| Method   | `#94a3b8` | Screen checks, how the screen narrowed, read-as, methodology |
| Caveat   | `#fbbf24` | Coverage and data gaps, risks and counterevidence            |
| Explore  | `#a78bfa` | Suggested follow-ups, next steps, scenarios, deep research   |

## Usage

```html
<link rel="stylesheet" href="sonar-card-colors.css" />

<section class="sonar-card role-caveat">
  <div class="sonar-card__header">
    <span class="sonar-card__icon"><!-- lucide AlertTriangle --></span>
    <span class="sonar-card__eyebrow">Coverage and data gaps</span>
  </div>
  ...
</section>

<span class="status status--load">Loading</span>
```

The desk summary card also takes `.sonar-card--answer` for its emerald frame. It is the only card that gets one.

## Also changed

- Cards sit on `#0f151c` over the `#0a0e13` page, so they separate without gradients.
- The faint caption grey moves from `#6b7280` (3.8:1, fails) to `#7d8796` (5.0:1).
- This departs from the design system's "cards match page background, emerald-tinted borders" rule on purpose. If you keep the flat look, the role colours still work with only the border change.
