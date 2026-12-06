# Ezana context menu system

Dec 6 2026. One menu for right-click, long press, Shift+F10 / the ContextMenu key, and a
visible overflow button. Integration status lives in `docs/ui/CONTEXT_MENU_INTEGRATION_AUDIT.md`.

## Files

| File                                     | Role                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `src/components/ui/context-menu.jsx`     | `ContextMenu`, `ActionMenuButton`                                                                   |
| `src/lib/ui/context-menu-core.js`        | Pure helpers: `normalizeItems`, placement, keyboard, type-ahead, `formatShortcut`                   |
| `src/lib/ui/resource-actions.js`         | Action definitions per resource                                                                     |
| `src/styles/context-menu.css`            | Styles, loaded once from `src/app/layout.js`                                                        |
| `scripts/check-context-menu.mjs`         | Unit tests (`npm run test:context-menu`)                                                            |
| `scripts/check-context-menu-browser.mjs` | Real-browser tests (`npm run test:context-menu-browser`, needs esbuild and Chrome; skips otherwise) |

Adapted from the Affect UI Context Menu reference: same placement and key handling, rewritten
in JSX, Bootstrap Icons instead of Hugeicons, Ezana tokens instead of injected styles, a
portal (React 18.3 has no `<style>` hoisting), the top layer through `popover="manual"` when
supported, and a bottom sheet for a long press on a phone.

## API

```jsx
import { ActionMenuButton, ContextMenu } from '@/components/ui/context-menu';
import { savedResearchActions } from '@/lib/ui/resource-actions';

const actions = savedResearchActions(item, { folders, onOpen, onMove, onCopyShareLink, onRemove });

<ContextMenu label={`Actions for "${item.title}"`} items={actions}>
  <li>…row…</li>
</ContextMenu>
<ActionMenuButton label={`More actions for "${item.title}"`} items={actions} />
```

`ContextMenu` props: `items` (array, or `(target) => array` for one delegated menu over a
list), `label` (accessible name), `title` (visible heading), `disabled`, `onOpenChange`,
`width`, `menuClassName`. It wraps exactly one element that takes a ref. The child's own
handlers run first; if they call `preventDefault`, the menu stays out of the way.

`ActionMenuButton` props: `items`, `label`, `icon` (default `bi-three-dots`), `className`,
`menuTitle`, `width`, `disabled`. It renders nothing when there are no items.

### Item definition

```js
{
  id: 'remove',               // stable id (tests, analytics, data-id on the row)
  label: 'Remove from dossier…',
  description: 'History is kept; the file is not deleted', // optional second line
  icon: 'bi-x-circle',        // Bootstrap Icons class
  shortcut: 'mod+c',          // only if the shortcut really works; shown per platform
  checked: true, type: 'checkbox' | 'radio', // a choice
  danger: true,               // red, for destructive or removing actions
  disabled: false,            // shown, announced, skipped by the arrow keys
  divider: true,              // a line above this item
  keepOpen: false,            // stay open after selection
  hidden: false,              // dropped
  submenu: [/* items */],     // side panel; drill-in on the phone sheet
  onSelect: () => {},
}
```

`normalizeItems` drops falsy and hidden items, empty submenus, and stray dividers, so builders
can write `condition && { … }`.

## Rules

**Presentation only.** The menu never calls Supabase or `fetch`, and never decides access.
Builders in `resource-actions.js` take server-supplied rights (`noteRights`, dossier `caps`,
`viewer.canAssign`, `nextAction`) and the page's existing handlers. A hidden item is not a
security boundary: every route still authorises the request.

**One definition per action.** The row's right-click menu, its overflow button and the phone
sheet all use the same builder output. Visible row buttons call the same handler functions
(see `DossierWorkspace.jsx`).

**Destructive actions confirm.** Selecting one opens the page's existing confirmation
(`ds/Modal`, `setConfirm`, `window.confirm` where the page already used it), naming the
resource. Labels are precise: "Remove from dossier…" unlinks; "Delete" is only for real
deletion. Undo toasts count as the safeguard where the page already uses them (watchlist).

**Copy link** only when an authorised URL already exists. Saved research copies the share
link the user already made, read from the server on selection. Never raw storage paths,
never tokens, never a new public link, never sharing switched on by a copy.

**Native menus stay** on inputs, textareas, selects, editable content, a text selection inside
the area, and anything marked `data-native-context-menu` (charts with drag/zoom, links whose
browser menu matters). There is no document-level right-click handler.

**Overflow equivalence.** Every surface with a context menu also has a visible
`ActionMenuButton` (or visible buttons for the same actions). Right-click is never the only
route.

**Shortcuts.** The app has no shortcut system, so no menu shows hints today. When one is added,
pass `shortcut` only for bindings that work, never bind destructive actions globally, and
never intercept copy/paste in editors.

## Interaction

| Input                                       | Behaviour                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Right-click                                 | Opens at the pointer, flips to stay inside the window (8px gutter), scrolls if too tall                                                     |
| Shift+F10, ContextMenu key                  | Opens at the focused element; focus moves to the first enabled item                                                                         |
| ArrowUp/Down, Home/End, PageUp/Down         | Move between enabled items (wraps)                                                                                                          |
| ArrowRight / ArrowLeft                      | Open a submenu and focus it / go back                                                                                                       |
| Enter, Space                                | Select                                                                                                                                      |
| Letters                                     | Type-ahead (runs reset after 700 ms)                                                                                                        |
| Escape                                      | Close a submenu, then the menu; focus returns to the trigger                                                                                |
| Tab                                         | Closes and moves on from the trigger                                                                                                        |
| Outside press, window resize or blur        | Close                                                                                                                                       |
| Scrolling a container that holds the target | Close, so no menu floats over the wrong row                                                                                                 |
| Touch long press (500 ms, 10 px slop)       | Opens; moving or scrolling cancels; the lift does not click the row; under 640px it is a bottom sheet with drill-in submenus and a Back row |

After a selection, focus returns to the trigger unless the action moved it (a dialog keeps its
focus).

## Styling

A transient overlay, so it takes the standard dropdown menu surface (branding guide 6.7):
frosted `--bg-primary` at 92%, a 1px border at 14% of `--text-primary`, `--radius-lg`,
`--shadow-lg`, 4px padding, 36px rows like `.ezdd-option` (44px on coarse pointers, 48px in the
sheet). Danger rows use `--negative`; checked rows bold `--emerald-text`. Font: `--font-sans`
(the panel is portalled to `<body>`, so it takes the token explicitly); no font declarations.
Every selector is scoped under `.ezcm`; no other dropdown or button changes. Reduced motion
removes the open animation. Sonar's search shell keeps its dark ground.

## Performance

Lists use one delegated `ContextMenu` with `items` as a function of the target, resolving the
row by a stable key (`tr[data-key]` on the watchlist). Items are built when the menu opens,
from data already on the page: opening never fetches. Timers and listeners are cleaned up on
close and unmount.

## Integration inventory

Built (P0): Saved Sonar research, Watchlist rows, Research Library, Assignments, Research
Dossiers. Next: see the audit's P1 list.

### Examples

- Retail, watchlist: `watchlistItemActions(item, { lists, activeListId, canPaperTrade, onOpenResearch, onPingSonar, onMockTrade, onStar, onMove, onRemove })`.
- Partner, Creator Video Studio (P1): `{ id: 'delete', label: 'Delete video…', danger: true, onSelect: () => askDelete(video) }` where `askDelete` is the studio's existing confirm.
- Organizations, dossier: `dossierDeliverableActions(x, { index, count, caps, personal, busy, onOpen, onMove, … })`.

## Testing

- `npm run test:context-menu`: core helpers, placement, every builder's permission and label
  rules, no data access in the menu, scoped CSS, stage-2 wiring.
- `npm run test:context-menu-browser` (local; set `CM_ESBUILD` to an installed esbuild package,
  `CM_SHOTS` to a folder for screenshots): right-click position, re-sorted rows, Shift+F10 and
  the ContextMenu key, arrows skipping disabled items, type-ahead, submenus by key and hover,
  outside click, native menus on inputs/links/selections/empty areas, right and bottom edges,
  scroll close, overflow button, confirmation focus, long press, scroll-cancel, phone sheet and
  drill-in, 320 to 1440px, light theme, reduced motion.
- New integrations add their builder to `resource-actions.js` with unit tests for visibility
  per right, and keep a visible overflow route.
