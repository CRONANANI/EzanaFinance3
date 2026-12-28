# Public navigation (Nov 29, 2026)

## Current state (supersedes the redesign below)

At the founder's request the five-item Platform header was rolled back the
same day. The landing header is the **previous landing nav, same styling and
positioning** (the landing branch of `src/components/Layout/Navbar.js`), with
these changes:

- **Removed:** Social and Quant.
- **Added:** API & AI Tools as its own item, linking straight to the existing
  documentation at `/ezana-api` (public). The Datasets mega menu's foot link
  to the same page is relabelled "API & AI Tools".
- **Kept:** Sonar (`/#sonar`), the Datasets mega menu, Pricing, Ezana Echo,
  FAQ (`/#faq`), Help Center; on the right Login (`/auth/continue`) and
  **Become a Partner** (`/auth/partner/apply`).
- Desktop order: Sonar, Datasets, API & AI Tools, Pricing, Ezana Echo, FAQ,
  Help Center. The mobile sheet has the same items in the same order, with
  Become a Partner and Log in at its foot.

Kept from the redesign: the public `/organizations` overview (marketing nav,
sitemap entry) and the footer's Organizations column. Removed:
`PublicNav.jsx`, `public-nav.css`, `src/lib/public-nav.js`.
`scripts/check-public-nav.mjs` (`npm run test:public-nav`) now checks the
restored header: items and order, right-side actions, mobile sheet, that every
destination resolves, unchanged access rules, the untouched signed-in nav and
the footer.

---

## Historical: the five-item redesign (rolled back)

The public (marketing) header now presents Ezana as one platform: five
destinations, two account actions, and a two-column Platform menu. The
signed-in app navigation (`NavDial`, `MobileAuthNavDrawer`) is unchanged.

## 1. Previous structure

Social (`/#social`), Sonar (`/#sonar`), Quant (`/#quant`), Datasets (mega
menu of every dataset, plus Ezana API and View all datasets), Pricing, Ezana
Echo, FAQ (`/#faq`), Help Center; right side: Login (`/auth/continue`) and
Become a Partner (`/auth/partner/apply`).

## 2. New structure

`Platform ▾ · Sonar · Quant Lab · Organizations · Pricing` in the centre,
`Log in · Get started` on the right, the Ezana mark on the left. 72px tall on
desktop, on the 1400px marketing envelope.

## 3. Platform menu

| Investment intelligence | Community & resources |
| ----------------------- | --------------------- |
| Portfolio Intelligence  | Community             |
| Market Intelligence     | Learning Center       |
| Datasets                | Ezana Echo            |
| API & AI Tools          |                       |

Each entry: a Bootstrap icon in an emerald tile, title, one-line description,
whole row clickable, hover wash, visible focus ring. The menu is data-driven:
`src/lib/public-nav.js` (`PLATFORM_GROUPS`). Adding an entry there adds it to
the desktop menu, the mobile sheet and the tests.

## 4 and 5. API & AI Tools

Links straight to the existing documentation at **`/ezana-api`**
(`src/app/ezana-api/page.js`). Verified: the page exists, it is not in
`USER_DASHBOARD_ROUTES`, so it is public, and `Navbar.js` always gives it the
marketing header. No intermediate page, no new route, no external-link icon.
The documentation page itself is unchanged.

## 6. Route map

Signed-out visitors get `href`; signed-in visitors get `authedHref` where one
is set. Protected pages keep the middleware's sign-in redirect (with
`?redirect=` back to the page).

| Item                   | Signed out                           | Signed in         | Access                            |
| ---------------------- | ------------------------------------ | ----------------- | --------------------------------- |
| Sonar                  | `/#sonar` (landing section)          | `/sonar`          | `/sonar` protected                |
| Quant Lab              | `/#quant` (landing section)          | `/for-the-quants` | protected, entitlements unchanged |
| Organizations          | `/organizations`                     | same              | public                            |
| Pricing                | `/pricing`                           | same              | public                            |
| Portfolio Intelligence | `/home-dashboard`                    | same              | protected, redirects to sign-in   |
| Market Intelligence    | `/market-analysis`                   | same              | protected, redirects to sign-in   |
| Datasets               | `/datasets`                          | same              | public                            |
| API & AI Tools         | `/ezana-api`                         | same              | public                            |
| Community              | `/#social` (the old "Social" target) | `/community`      | protected                         |
| Learning Center        | `/learning-center`                   | same              | protected, redirects to sign-in   |
| Ezana Echo             | `/ezana-echo`                        | same              | public                            |
| Log in                 | `/auth/continue`                     | same              |                                   |
| Get started            | `/auth/continue?intent=signup`       | same              |                                   |

`scripts/check-public-nav.mjs` checks that every one of these resolves to a
page file (or a landing element id for `/#` links) in both states.

## 7. Organizations

New public overview at `src/app/organizations/page.js` (styles in
`organizations.css`, prefix `orgs-`). It describes only what the
organizational version ships (Team Hub, roles and permissions, pitch
pipeline, organization portfolio, fund analytics, inter-council
competitions) and links to existing flows:

- "Bring Ezana to your council" and "Contact us": `mailto:enterprise@ezana.world`, the same contact as the Organizations plan on `/pricing`.
- "Organization login": `/auth/org-login`.
- "Become a Partner": `/auth/partner/apply` (unchanged flow).

It never links into `/org-team-hub`. Added to `showLandingNav` in `Navbar.js`
and to `src/app/sitemap.js`.

## 8. Sign-up CTA

"Get started" uses `/auth/continue?intent=signup`, the one door every
marketing sign-up already uses: signed out it opens `/auth/signup` (the
waitlist sign-up), signed in it offers to continue as that account. No second
onboarding flow.

## 9. Mobile

Below 1024px the links and actions hide and a menu button opens the existing
full-screen sheet (`mobile-nav-sheet.css`, portalled to `<body>`). Platform
is an accordion (`aria-expanded`, `aria-controls`) with the seven items as
one-line rows grouped under their headings; the other four items are plain
rows; Log in and Get started are pinned at the foot with safe-area padding.
The page behind is scroll-locked, Escape closes, focus moves to the close
button on open and back to the menu button on close.

## 10. Accessibility and interaction

- Platform trigger is a `<button>` with `aria-expanded` and `aria-controls`.
- Hover opens after 80ms (mouse only), a 260ms grace and a hover bridge keep it open on the way into the panel; a click pins it; a second click closes.
- Escape closes and returns focus to the trigger; an outside click closes; focus leaving the item closes; navigating closes.
- Enter or Space opens; Tab moves through the seven links in order.
- Current page: emerald text and a short underline kept clear of the label, `aria-current="page"` on direct links. Platform reads active on any of its seven destinations.
- `prefers-reduced-motion` removes the panel fade and colour transitions.
- On the landing Sonar band's dark takeover the header text follows (`html.snr-takeover`).

## 11. Footer

`src/components/ui/footer-section.jsx`: new Organizations column (For
investment councils, Organization login, Become a Partner); the API link is
renamed "API & AI Tools"; FAQ, Home and Features links now use `/#…` so they
work from any page. FAQ, Help Center, Contact, Privacy Policy and Terms were
already present and stay.

## 12. Authentication preserved

No change to `src/middleware.js`, `src/lib/auth/protected-routes.js`,
subscription entitlements, organization permissions, API access or the
partner application. The test asserts the protected-route list and the
single public exception (`/sonar/shared`) are unchanged.

## 13. Files changed

- `src/lib/public-nav.js` (new): navigation data and helpers.
- `src/components/Layout/PublicNav.jsx`, `public-nav.css` (new): the header.
- `src/components/Layout/Navbar.js`: renders `PublicNav` for the public header; the old landing links and the Datasets mega menu removed; `/organizations` is a marketing page.
- `src/components/Layout/nav-datasets-light.css` (deleted, only the old Datasets menu used it) and its entry in `scripts/type-scale-baseline.json`.
- `src/app/organizations/page.js`, `organizations.css` (new).
- `src/components/ui/footer-section.jsx`, `footer-section.css`.
- `src/app/sitemap.js`.
- `scripts/check-public-nav.mjs` (new), `package.json` (`test:public-nav`).

## 14. Tests run

- `npm run test:public-nav`: 10 of 10 pass.
- `test:org-community`, `test:sonar-valuation`, `test:getting-started` (they read `Navbar.js`): pass.
- `lint:branding` clean; ESLint clean on the changed files; type-scale guard adds nothing.
- Browser run against `next dev` at 1440, 1280, 1024, 768, 390 and 320px: no horizontal scroll; the panel stays inside the viewport (left edge 247px at 1024); hover, hover into the panel, close on leave, click, Enter, Tab, Escape with focus return, mobile accordion, Escape on the sheet; clicking API & AI Tools lands on `/ezana-api` with Platform active; one header on `/organizations`.

## 15. Remaining limitations

- Portfolio Intelligence, Market Intelligence and Learning Center have no public overview yet, so signed-out visitors go through sign-in for them (existing behaviour).
- The old `.nav-datasets-*` and `.nav-menu-desktop` rules in `globals.css` and `mobile-nav-fix.css` no longer match anything and can be removed in a cleanup pass.
- `/datasets` and `/brokerages-integrations` keep their own `MarketingPageShell` header, and `/pricing` its logo-only bar, as before.
- The full `next build` and the Playwright e2e suite were not run here (no production environment variables in this workspace).
