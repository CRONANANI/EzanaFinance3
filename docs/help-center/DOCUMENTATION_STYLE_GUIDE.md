# Help Center documentation style guide

December 2026. Applies to every article in `src/lib/help-center-content.js` and the modules it imports (such as `src/lib/help-center/competitions-content.js`). Ezana's voice rules (plain English, no em dashes, no marketing copy) apply throughout; `npm run check:help-emdash` enforces the em-dash rule.

## The six questions

Every article answers, in this order where relevant:

1. What is this feature? (opening paragraphs)
2. Why and when would someone use it?
3. What do they need first? (**Before you begin**)
4. How do they do it? (**Step-by-step**, a numbered list)
5. How do they know it worked? (**What you'll see** or **Understanding the results**)
6. What if it goes wrong? (**Troubleshooting**, then the support route)

Then **Related articles** (3 to 5 links) and **FAQ** (questions the article has not already answered).

## Accuracy rules

- Describe only what the code does today. Before writing, open the component and API route; quote labels, buttons and error messages exactly as they appear in code.
- Label status honestly: live, live with limitations, selected accounts only, demo or sample data, not yet available, planned. Never describe a roadmap item as working.
- Do not hardcode prices; link to the pricing page or Understanding Ezana Plans. Facts that come from code constants (trial length, Sonar limits, backtest limits, writer application limits) are checked by `npm run test:help-content`.
- Use illustrative numbers only when labelled as illustrative, and make the arithmetic correct.
- Never ask readers to send passwords, codes, API keys or financial credentials to support.
- No review-time promises ("typically takes N days") unless the product guarantees them.

## Markup rules (the renderer depends on them)

- Each array entry passed to `wrap()` is one block. A plain string becomes a `<p>`; a string starting with `<h3>`, `<ul>`, `<ol>`, `<div>`, `<table>` and similar is left as is. Never nest a block inside a `<p>`.
- Sections are `<h3>`. The table of contents is built from them, so keep headings short and specific.
- The Related list is `<h3>Related articles</h3>` followed by one `<ul>` of links.
- FAQ pairs are exactly `<p><strong>Q:</strong> question</p><p>A: answer</p>`; `formatHelpArticle()` turns them into question blocks.
- Support routes use `stillStuck('user')` or `stillStuck('partner')` (or the same wording), so every troubleshooting section names a real channel.
- No inline `style` attributes on links; link colour comes from the Help Center CSS.

## Linking rules

- Links use `/help-center/user/article/<slug>` or `/help-center/partner/article/<slug>`, and the slug must exist (`npm run check:help-links` fails otherwise).
- Substantive articles carry at least two inline links in the body (the checker warns below two) and 3 to 5 Related links.
- Put links where the reader needs them: next to the step that depends on the other article.
- Anchor text says where the link goes ("configure your competition's trading rules"), never "click here".
- Partner articles may link to user articles to show the participant's view. User articles link to partner articles only when a user genuinely needs it.
- Do not create duplicate articles to add links.

## Search

- Add `keywords` only for terms people actually type and the article genuinely covers.
- Avoid repeating the same boilerplate sentence in many articles: it dilutes search ranking.
- Help Center Ask reads the same corpus from a database index refreshed daily by `/api/cron/index-help-center` (05:23 UTC). New or changed articles reach Ask only after that run, or after the cron is triggered manually.
