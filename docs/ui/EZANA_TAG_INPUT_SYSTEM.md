# Ezana tag input system

December 6 2026. One shared field for genuinely multi-value input (emails, research tags,
tickers, verified people), adapted from the Affect UI "Tag Input (clean)" reference to JSX on
Ezana tokens. Use it for a new multi-value field; do not hand-roll chips again. It does not
replace single-value inputs, dropdowns or comboboxes.

## Files

- `src/components/ds/TagInput.jsx`: `TagInput` and `TagList` (one implementation).
- `src/components/ds/TagInputVariants.jsx`: `EmailTagInput`, `ResearchTagInput`,
  `TickerTagInput`, `MemberChips`.
- `src/components/ds/tag-input.css`: the one stylesheet (the ds Input look, tokens only).
- `src/lib/tag-input.js`: the pure rules (`commitText`, email, research tag, ticker, Research
  Library tag helpers).
- `src/lib/org-invite-batch.js` and `POST /api/org/invites/batch`: bulk organization invites.
- `scripts/check-tag-input.mjs`: unit, integration and boundary tests (`npm run test:tag-input`).

All exported from `@/components/ds`.

## API

`TagInput` props:

| Prop                                                                                         | Meaning                                                                               |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `value` / `defaultValue` / `onChange`                                                        | Controlled or uncontrolled list                                                       |
| `label`, `hint`, `error`, `optional`, `placeholder`, `id`, `name`, `aria-label`, `className` | As the ds Input; `name` sends one hidden input per chip                               |
| `validate(v)`                                                                                | `true`, or a message; a failing value stays in the field                              |
| `normalize(v)`                                                                               | Cleans a value before the check (default: trim)                                       |
| `keyOf(v)`                                                                                   | How duplicates are compared (e.g. lowercase)                                          |
| `splitOnSpace`                                                                               | Spaces separate too (emails, symbols); off for names and phrases                      |
| `max`                                                                                        | At most this many chips; the counter shows `n/max`                                    |
| `disabled`, `readOnly`, `busy`                                                               | States; `busy` shows a spinner during a lookup                                        |
| `onAdd(values)`                                                                              | Resolved mode: the parent decides what becomes a chip; return `{ rejected, message }` |
| `onRemove(item)`                                                                             | Removal handled by the parent (e.g. a server call)                                    |
| `getKey`, `getLabel`, `renderLead`                                                           | Object chips (e.g. verified people) and something before the label                    |
| `showChips`                                                                                  | `false` for an entry-only field whose selection is shown elsewhere                    |
| `inputRef`                                                                                   | The text input element                                                                |

The forwarded `ref` exposes `focus()`, `commit()` (adds the unfinished text and returns the next
list synchronously) and `flush()` (the same, plus the text that could not be added). **Call
`commit()` or `flush()` before submitting**, so the last typed value is never lost.

`TagList` renders the same chips outside a field (`items`, `getKey`, `getLabel`, `renderLead`,
`onRemove`, `label`).

## Variants

| Variant            | Normalization                                                       | Validation                                                             | Duplicates                            |
| ------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------- |
| `EmailTagInput`    | trim, lowercase, `mailto:` and `<>` removed                         | the invite route's pattern; the organization's `domain`                | exact                                 |
| `ResearchTagInput` | trim, inner spaces collapsed, `<` `>` removed, 40 characters        | none                                                                   | case-insensitive, first spelling kept |
| `TickerTagInput`   | `sanitizeTicker` (uppercase, letters, digits, `.` `-`), `$` dropped | symbol syntax only; pass `onAdd` to resolve through an existing lookup | exact                                 |
| `MemberChips`      | the chosen members from an existing authorized picker               | n/a: never free text                                                   | by member id                          |

A valid email chip is a format check only. It never says whether the address exists or has an
Ezana account.

## Keyboard and behaviour

- Enter, comma and semicolon add the typed value (spaces too with `splitOnSpace`).
- Tab adds the typed value and still moves focus on; with nothing typed it is untouched.
- Pasting a list (newlines, commas, semicolons) adds every good value at once.
- A value that fails stays in the field with a message; good values in the same paste still add.
- A duplicate is announced in words ("banks is already added.") and its chip flashes.
- Backspace on an empty field marks the last chip; a second press removes it.
- Left from the start of the field focuses the chips; Left and Right walk them; Delete or
  Backspace removes the focused chip and focus moves to the next chip or back to the field.
- Escape clears the draft (or returns from a chip to the field).
- IME composition never commits.
- The field grows with its chips and scrolls inside past 160px. Chips truncate long labels.
- Touch screens get 44px rows, 32px chips and 16px text (no iOS zoom).

## Accessibility

The label is tied to the input; hint and message are `aria-describedby`; errors and duplicate
notices are `aria-live`; additions and removals are announced in a `role="status"` region. Each
chip is focusable from the field and named "label. Press Delete to remove." Remove buttons are
labelled. Colour never carries meaning alone. Animations are off under reduced motion.

## Security

Client chips are not an authorization boundary. Every integration is revalidated on the server:

- **Research Library tags**: both note routes run the same `libraryTags` rule (trim, 40
  characters, no markup, case-insensitive duplicates, twelve at most).
- **Echo co-authors**: the route checks the article is the caller's and resolves the exact
  account. The username lookup was a pattern match where `%` and `_` were wildcards, so `%`
  could credit an arbitrary account; it now accepts only username characters and escapes them.
- **Bulk invites**: the batch route uses the single route's authorization (`inviterScope`):
  executives, or members granted `can_invite` (non-executive roles only, no passing the right
  on). It checks the domain, the team and cohort scope, pending invites and active members, and
  writes one audit entry per invite. At most 25 recipients per request, under the strict rate
  limit. "Already a member" only reveals membership of the inviter's own organization.
- **Members**: chips only ever show members chosen from the server's roster for the active
  organization.

## Integration inventory

| Surface                                                                               | Before                                       | Now                                                                                                                                       |
| ------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Org Research Library editor                                                           | Comma-separated text field                   | `ResearchTagInput`, twelve-tag limit with the ticker's place reserved, the ticker tag kept once                                           |
| Partner Echo article editor, co-authors                                               | Hand-rolled chips and a single @username box | `TagInput` in resolved mode: each @username verified by the server, chips are verified accounts with the shared avatar                    |
| Personal watchlist dialog, manual entry (crypto, commodities, bond ETFs, politicians) | One value per Add                            | `TagInput` entry mode: several at once, each through the dialog's own rules; the stock search and the rich Added items list are unchanged |
| Org Invite & Onboarding                                                               | One email per invite                         | `EmailTagInput` (up to 25) and the batch route with per-address results                                                                   |
| Org new assignment, chosen targets                                                    | Hand-rolled tokens                           | `TagList`: members with the shared avatar, groups with an icon; the pickers are unchanged                                                 |
| Quant Lab Correlation Matrix                                                          | Comma-separated text                         | `TickerTagInput`, 2 to 10                                                                                                                 |
| Quant Lab PCA                                                                         | Comma-separated text                         | `TickerTagInput`, 3 to 10                                                                                                                 |

Intentionally preserved:

| Surface                                                                                      | Why                                                                       |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Watchlist stock search and Added items list                                                  | Richer than chips (exchange, kind, name); not downgraded                  |
| Meeting attendee invite                                                                      | The API invites one member per call; a multi-select would loop the client |
| Send to Team                                                                                 | A single recipient by design; no multi-recipient message API              |
| Pitch Pipeline                                                                               | No free-text keyword or theme field; people come from the roster pickers  |
| Cohorts recruitment                                                                          | Blind screening; no identifying chips                                     |
| Partner Community                                                                            | Topics are a fixed list from the server, not free entry                   |
| Saved Sonar research, Research Dossiers, Creator Video Studio, Partner profile and campaigns | No persistent multi-value tag field exists; none was invented             |

## Deferred

- Tags for saved Sonar research or collections (would need a new column and API).
- Multi-attendee meeting invites (would need a batch attendee endpoint).
- Multi-recipient Send to Team (would need a multi-recipient message API).
- Resolving watchlist crypto and commodity symbols against a lookup (the dialog accepts any
  sanitized symbol today, as before).
