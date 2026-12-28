# Partner onboarding redesign: Ezana Partner Launch

December 2026. Route: `/partner-dashboard/welcome`.

## Original problems

The six-step tour was a heading and two paragraphs at the top of an otherwise empty page. It described the product instead of showing it, the Back and Next buttons moved as the copy changed length, and the progress was a "Step n of 6" line with no visual.

## New visual architecture

```
Partner navbar (unchanged)
Header     Ezana Partner Launch · Step n of 6: title · six-segment progress with labels
Main       Left 40%: eyebrow, headline, one-line description, three points, a note, optional link
           Right 60%: an illustrative product preview, tagged "Example competition"
Footer     Back | Skip the tour, Continue (step 6: Create your first competition)
```

The main area has a fixed floor (540px on desktop), so the footer sits in the same place on every step. Styles are scoped under `.pl` in `src/styles/partner-welcome.css`; the shared `hc-*` competition styles are not changed. Partner gold marks progress and selected states; emerald carries data, as elsewhere in the app. Preview surfaces are a 3% text tint with a hairline, no shadows.

## The six steps

| #   | Title                                  | Headline                                    | Preview                                                                                                                                                                          |
| --- | -------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Your partner journey starts here.      | Bring your investing community together.    | Competition overview: status, starting balance, players, duration, leader's portfolio chart, top three, host actions                                                             |
| 2   | Everything you need, in one place.     | Five areas, one top bar.                    | Partner workspace with numbered areas (Home, Dashboard, Competitions, Community, Content Studio) and the profile menu; choosing an area shows a caption. Link: Open partner home |
| 3   | Your competition. Your community.      | Every game gets its own page and standings. | Competition page led by the standings table, with players, invite link, chart; "Unrated, no prizes"                                                                              |
| 4   | Set the rules. Make it yours.          | Six short steps, three presets.             | Mini creation studio: six steps, Casual/Classroom/Strict switch, starting cash, dates, securities, joining modes, rule toggles                                                   |
| 5   | Stay in control, from start to finish. | Run the whole game from one console.        | Mini host console: players, waiting, trades, flags, approvals, invite links, recent trades, announcement, standings; "Rules locked"                                              |
| 6   | You're ready to launch.                | Let's create your first competition.        | Completion mark, the sample competition, a three-step invite flow, standings                                                                                                     |

## Shared preview data

`src/components/competitions/retail/partner-welcome-demo.js` holds one fictional competition, the Spring Investing Challenge: $100,000 starting cash, 48 of 60 players, 3 waiting, 412 trades, six weeks, trading live in week 3. The leader's chart ends at the leader's return on the standings (+8.42%); a test checks it. Previews make no API calls and create no records.

The studio preview reads the real presets from `rules.js`, so it always matches what the studio does: Casual and Classroom have shorting and margin off; Strict turns them on, because shorting and margin are implemented and tested in v1. Mutual funds, OTC and Toronto show as "not available yet".

## Component changes

- `PartnerWelcome.jsx`: rewritten shell and step content; exports `STEPS`, `SEEN_KEY`, `STEP_KEY`, `SKIP_TO`, `CREATE_TO`.
- `PartnerWelcomePreview.jsx`: new, the six previews.
- `partner-welcome-demo.js`: new, the shared fictional data.
- `src/styles/partner-welcome.css`: new, scoped styles.
- `welcome/page.js`: loads the new styles before `PartnerCanvas` so `home-canvas.css` stays last.
- `HostedCompetitionsList.jsx`: "Replay the tour" links to `/partner-dashboard/welcome?replay=1`.

## Navigation behaviour

- Back and Continue move one step; Back is disabled on step 1.
- Skip the tour and the final CTA store `ez-partner-welcome-seen = '1'` (unchanged key) and leave; moving between steps never does.
- Skip goes to `/partner-dashboard/competitions`; the CTA to `/partner-dashboard/competitions/new?preset=casual`.
- The current step is kept in `sessionStorage` (`ez-partner-welcome-step`), so a reload or a trip through the "Open partner home" link resumes it. It is cleared when the tour ends.
- `?replay=1` always starts at step 1, completed or not.

## Authorization

Unchanged. `/partner-dashboard/*` is a partner-protected route in middleware; the tour adds no API, no server write and no completion flag on the server. Creating a competition still goes through the studio, which requires the server-side hosting permission.

## Accessibility

- One `h1` per step (the headline). After Back or Continue, focus moves to it.
- The step line is an `aria-live="polite"` region; the progress bar is a `progressbar` with value and text.
- Preview controls that only illustrate are spans, not buttons. Only the workspace areas (step 2) and the presets (step 4) are buttons, with `aria-pressed`, and they change local state only.
- Focus rings on every control; `prefers-reduced-motion` turns off the step fade, chart draw and completion pop.

## Responsive decisions

- Above 1100px: 40/60 columns.
- 861 to 1100px: narrower gap, console in two columns.
- 860px and below: explanation above the preview, progress labels hidden.
- 640px and below: every preview grid becomes one column, and the footer sticks to the bottom so Continue is always in reach.

## Tests

`npm run test:partner-welcome` (`scripts/check-partner-welcome.mjs`) renders the real component in jsdom and covers: initial step, Continue and Back, focus after a step change, Skip, the final CTA, completion only on Skip or the CTA, the storage key, resume and replay, the workspace and preset demos (preset toggles match `rules.js`), no keyboard targets in illustrative previews, data consistency, no API calls, the protected route, CSS order, tokens only, reduced motion and the sticky phone footer. It runs in `npm test`.

## Screenshots

Captured Dec 8 2026 by rendering the real `PartnerWelcome` inside `PartnerCanvas` with the app's stylesheets in headless Chrome (a stand-in bar for the partner navbar; animations off for the capture). Not the signed-in production page.

- `screens/all-steps-dark-1440.png`, `screens/all-steps-light-1440.png`: all six steps at 1440 × 960.
- `screens/step-5-dark-1440.png`: the host console step at full size.
- `screens/step-4-dark-768.png`: tablet, stacked.
- `screens/steps-1-4-6-dark-390.png`: phone, steps 1, 4 and 6.

Fixed after review: in the host console preview the Approve and Decline chips wrapped onto two lines and the trade times broke over two lines; the chips now sit on one line, times never wrap, and the approvals column is a little wider.

On the Strict preset: the brief asked for short selling and margin never to show as on. They are implemented and tested in v1 (`rules.js` parity table) and the real Strict preset turns them on, so the preview shows them on for Strict only, matching the studio. Mutual funds, OTC and Toronto show as not available.

## Remaining limitations

- Completion is per browser (localStorage), as before; a partner on a new device sees the tour again only if they open the welcome route.
- Previews are static: they show what the product does, not the partner's own data.
- No automated visual regression; screenshots are manual.
