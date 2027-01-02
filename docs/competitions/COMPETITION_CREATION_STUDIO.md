# Competition creation studio

`/partner-dashboard/competitions/new` (and `/[id]/edit`), component `src/components/competitions/retail/Studio.jsx`.

## Steps

1. **Details**: name, description, banner (uploaded, cropped to 1600 by 560 and stored as WebP), host name and organization, contact email, group, expected participants, participant limit.
2. **Schedule**: time zone, registration open and close (both optional), trading start and end, optional practice period. A timeline draws the result. Times that a clock change skips or repeats are pointed out (`timezone.js`).
3. **Market and portfolio**: template, starting cash ($1,000 to $10,000,000), lowest share price, commission, securities (US stocks and ETFs; the rest shown as not available, with the reason), order types.
4. **Trading and scoring**: trades needed to be ranked, position limit, trades per day; under Advanced settings short selling, margin, day trading, fractional shares and resets.
5. **Access and invitations**: open registration, private invitation, host approval or password; public or unlisted; how the first invitation link works; the weekly email.
6. **Review and publish**: everything, with what is missing at the top.

The preview beside the form is the component participants see, so the two cannot drift apart.

## Templates

`PRESETS` in `rules.js`: Beginner (`casual`), University classroom (`classroom`), Standard investment competition (`standard`), Advanced trading competition (`strict`). The keys are old and stay, because stored rules and links use them. Competition templates on the list page offers these and the host's earlier competitions. A copy takes settings only: no people, trades, results, links or dates in the past.

## Behaviour

- A draft is made on the server after the first name of three characters, and saves itself about a second after a change. `clientDraftId` makes the first save safe to repeat. Saves run one after another.
- Autosave keeps every valid field and says which one it could not keep. Save draft and Publish refuse instead.
- The step is stored, so a draft opens where it was left, on any device. The password is never sent back to the browser.
- Publishing asks once, emails nobody, and answers with the first private link when access is by invitation. That link is shown that one time.
- Starting cash is fixed once one person has joined. After trading starts `LOCKED_AFTER_START` is locked in the form and refused by the server. Any other change makes a new rules version and tells participants.
