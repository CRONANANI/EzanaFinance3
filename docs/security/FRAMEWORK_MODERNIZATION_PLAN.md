# Framework modernization plan

**Status: assessed and tried on the branch `framework/next-16`. Not merged, not deployed.** Vercel is
told not to build that branch.

## Recommendation

Upgrade to Next.js 16 with React 19 in January, on staging first. The installed version no longer gets
security fixes. The published weaknesses that could be used against Ezana today are covered another
way (below), so it does not need to be rushed into production.

## Where we are

|                            | Installed                | Target                       |
| -------------------------- | ------------------------ | ---------------------------- |
| Next.js                    | 14.2.35, unsupported     | 16.5.3, long-term support    |
| React and React DOM        | 18.3.1                   | 19.3.1                       |
| Node.js                    | 22 on GitHub and locally | 20.9 or newer, so no change  |
| `@supabase/ssr`            | 0.12.7                   | Same                         |
| `@sentry/nextjs`           | 10.76.2                  | Same, accepts Next.js 16     |
| ESLint, eslint-config-next | 8.57, 14.2.35            | 9, 16.5.3 (they go together) |

Next.js 15 gets security fixes only until January 31, 2027, so stopping there would mean doing this
twice. All page libraries in use (Recharts, Radix, React PDF, Framer Motion, Plaid Link) accept
React 19. Vercel supports the target.

## Published weaknesses and whether they reach Ezana

`npm audit` reported 32 findings. In-range updates brought it to 13. What is left:

| Weakness                                                                                             | Rating           | Reaches Ezana?                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Image optimizer, code execution through SVG (GHSA-2464-fhr4-w9xw)                                    | Critical         | Covered. The advisory's own fix is `sharp` 0.35.5, which is installed and pinned. SVG is also switched off                              |
| Image optimizer, code execution through AVIF (GHSA-2xp9-vwfh-vxw4)                                   | Critical         | Same library and the same pin. Upgrading is the complete fix                                                                            |
| Code execution on Windows servers (GHSA-p293-qw3h-jr36)                                              | Critical         | No. Vercel runs Linux                                                                                                                   |
| Script injection through security-policy nonces (GHSA-ffhc-5mcf-pf4q)                                | Moderate         | Covered. It needs the policy header of the visitor to be believed, and the middleware replaces it on every page                         |
| Overloading Server Components and Server Actions (five findings)                                     | High             | **Yes, in part.** The app uses Server Components. Effect: slow or failed requests, not data. The rate limits and Vercel's firewall help |
| Requests to other servers through rewrites (GHSA-p9j2-gv94-2wf4)                                     | High             | No. The only rewrite goes to our own `/api/v1`                                                                                          |
| Requests to other servers through WebSocket or a custom server                                       | High             | No. Neither is used                                                                                                                     |
| Middleware bypass with built-in translations                                                         | High             | No. It needs the Pages Router with i18n                                                                                                 |
| Cache confusion and poisoning (seven findings)                                                       | Low to moderate  | Possible in theory. Private answers are sent `no-store`                                                                                 |
| `xlsx` (two findings, no fix published to npm)                                                       | High             | No source file uses it. Remove it in a small separate change                                                                            |
| `eslint-config-next`, `glob`, `minimatch`, `brace-expansion`, `postcss` and the Sentry build plugins | Moderate to high | Build tools only. They never see a visitor's input                                                                                      |

## What the trial showed

Done on December 28, 2026 on the branch, with the official migration tool plus hand changes:
132 files, about 600 lines.

| Check                                                                             | Result                                                                                                  |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Production build (with webpack)                                                   | Succeeds                                                                                                |
| Administrators, versions, account checks, middleware, council rules, Sonar scopes | All pass (104 tests)                                                                                    |
| Signing in, switching versions, tabs and signing out in a browser                 | Works                                                                                                   |
| Admin pages at three widths                                                       | Work                                                                                                    |
| Browser console                                                                   | **One problem:** pages report React error 418 on first load: the server's and the browser's HTML differ |
| Full test list, lint, financial pages, build on Vercel                            | Not run                                                                                                 |

Those tests use a stand-in for Next.js request functions, so passing them says the rules are intact,
not that every page works.

## The three real risks

1. **Request data arrives later.** `cookies()`, `headers()` and page parameters became promises. Code
   that is missed does not crash: it reads "nothing". An organization member could quietly be shown
   Personal, and a page could answer "not found". On the branch this is handled in one place for API
   routes (`withApiGuard`), in the Supabase client, and in the two helpers that read the version and
   the chosen council. Nothing opened that should be closed, since missing means less access.
2. **Middleware.** The file is now called `proxy` and runs on Node.js instead of the edge. It holds
   the sign-in, lock, second-step, version and rate-limit checks. Keep the old name for the release
   and rename afterwards, as its own change.
3. **Build memory.** The settings that keep the build inside Vercel's 8 GB are for webpack. Keep
   webpack for the release (`next build --webpack`), then try the new bundler.

Caching: 49 files clear caches by tag and that call has a new second argument. The branch keeps
today's behavior (clear at once).

## Order of work

1. Staging exists (`STAGING_PLAN.md`), and the open security SQL has run and settled.
2. Bring the branch up to date with `main` and run the migration tool again on new code.
3. Fix the HTML difference (error 418). The likely place is the theme script in `layout.js`, which
   changes the page before React starts.
4. ESLint 9 and the new Next.js rules, as a separate commit.
5. Read by hand every route that takes a parameter and does not go through `withApiGuard`.
6. Everything in "Must pass" on staging, then one week of normal use there.
7. Release on a quiet morning. Keep the previous deployment ready: promoting it takes one click, and no
   database change is involved.
8. Afterwards, separately: rename middleware to proxy, try the new bundler, remove `xlsx`.

About two to three days of work and a week on staging.

## Must pass before release

- The full test list, all lints and a build on Vercel's own machine.
- Every line of `SECURITY_SIGN_OFF_CHECKLIST.md` on staging, with real sign-ins.
- Two councils side by side, a former member, a locked account, an ended partner.
- Sonar: quick answer, standard and deep research, council research, a shared link, an attached file.
- Money pages: portfolio, mock trading, brokerage connection (sandbox), billing with Stripe test cards.
- Every scheduled job once, by hand. The Stripe webhook with a signed test event.
- Pages with server caches: Echo, datasets, sitemap.
- Light and dark at 1280, 820 and 390 wide, with no console errors.
