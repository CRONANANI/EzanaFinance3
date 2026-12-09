# Help Center article content audit

Generated from `src/lib/help-center-content.js` by `scripts/help/write-help-docs.mjs` (December 2026). Counts are recomputed from the current branch, not carried over from earlier audits.

## How to read this

- **Words / minutes:** visible text, at 220 words a minute.
- **Inline links:** links to other Help Center articles in the body, outside the Related articles list. **Related:** links inside Related articles.
- **Steps / prerequisites / results / troubleshooting:** whether the article has a numbered procedure, a "Before you begin"-style section, a results section, and a troubleshooting section.
- **Status** is a structural classification. Product accuracy needs code review; the articles reviewed against code in this pass are listed in CONTENT_EXPANSION_REPORT.md. Every other article is marked "not re-verified in this pass" there, not assumed accurate.

## Totals

| Set | Articles | Words | Average | Median | Inline links | Related links |
|---|---|---|---|---|---|---|
| User, before | 106 | 46,810 | 442 | 408.5 | 209 | 371 |
| Partner, before | 43 | 18,748 | 436 | 406 | 108 | 148 |
| User, now | 115 | 52,418 | 456 | 421 | 282 | 407 |
| Partner, now | 58 | 24,060 | 415 | 392.5 | 164 | 198 |

## By category

| Audience | Category | Articles | Average words | Inline links | High priority |
|---|---|---|---|---|---|
| user | Getting Started | 15 | 470 | 51 | 0 |
| user | Portfolio & Trading | 16 | 447 | 41 | 0 |
| user | Stock Market Competitions | 9 | 508 | 24 | 0 |
| user | Watchlists & Alerts | 3 | 388 | 6 | 0 |
| user | Research Tools | 27 | 460 | 56 | 0 |
| user | Account & Security | 13 | 439 | 36 | 1 |
| user | Billing & Subscriptions | 7 | 543 | 13 | 0 |
| user | Community | 9 | 429 | 21 | 0 |
| user | Learning Center | 4 | 404 | 8 | 0 |
| user | Global Analysis | 5 | 400 | 10 | 0 |
| user | Teams & Organizations | 4 | 448 | 9 | 0 |
| user | Legal & Disclosures | 3 | 428 | 7 | 0 |
| partner | Partner Onboarding | 9 | 466 | 29 | 0 |
| partner | Hosting Stock Market Competitions | 15 | 333 | 45 | 2 |
| partner | Content Studio & Ezana Echo | 8 | 538 | 23 | 0 |
| partner | Copy Trading & Commissions | 9 | 405 | 29 | 0 |
| partner | Partner Dashboard | 6 | 393 | 13 | 0 |
| partner | Community & Engagement | 4 | 392 | 8 | 0 |
| partner | API & Technical | 4 | 403 | 8 | 0 |
| partner | Support & Troubleshooting | 3 | 465 | 9 | 0 |

## Every article

| Audience | Category | Title | Slug | Words | Min | Inline | Related | Sections | Steps | Prereq | Results | Troubleshooting | Status | Priority |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| user | Getting Started | Creating Your Ezana Finance Account | `creating-your-account` | 740 | 3 | 6 | 4 | 8 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| user | Getting Started | Your First 5 Steps on Ezana | `first-steps` | 437 | 2 | 2 | 4 | 4 | Yes | No | No | No | Structurally complete | Medium |
| user | Getting Started | Login Streak & 30-Day Multiplier Reward | `login-streak-and-rewards` | 402 | 2 | 2 | 3 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Getting Started | Navigating Your Dashboard | `navigating-the-dashboard` | 480 | 2 | 5 | 4 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Getting Started | The Home Terminal Layout | `home-terminal-overview` | 414 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Getting Started | Understanding the Navigation Bar | `understanding-the-navbar` | 560 | 3 | 5 | 4 | 7 | Yes | Yes | No | Yes | Structurally complete | Low |
| user | Getting Started | The In-App Onboarding Walkthrough | `onboarding-walkthrough` | 458 | 2 | 2 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Getting Started | Keyboard Shortcuts and Global Search | `keyboard-shortcuts-and-search` | 409 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Getting Started | Supported Browsers and Devices | `browser-and-device-support` | 441 | 2 | 2 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Getting Started | Paper Trading vs Live Trading | `paper-trading-vs-live` | 460 | 2 | 2 | 4 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Getting Started | Setting Up Trade Alerts and Notifications | `setting-up-alerts` | 480 | 2 | 2 | 4 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Getting Started | Connecting Your External Brokerage Account | `connecting-your-brokerage` | 438 | 2 | 6 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Getting Started | Brokerage Access Levels: Read-Only vs Read & Write | `brokerage-access-levels` | 456 | 2 | 7 | 4 | 4 | No | No | No | No | Structurally complete | Medium |
| user | Getting Started | Opening an Ezana Brokerage Account | `opening-a-brokerage-account` | 411 | 2 | 2 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Getting Started | What to Know Before You Sign Up | `what-to-know-before-you-sign-up` | 461 | 2 | 3 | 5 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Portfolio & Trading | Understanding Your Portfolio Dashboard | `portfolio-overview` | 425 | 2 | 3 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Reading Your Recent Transactions | `reading-recent-transactions` | 459 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Total Profits Breakdown Explained | `total-profits-breakdown` | 463 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Sector Distribution Explained | `sector-distribution-explained` | 426 | 2 | 3 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Paper Trading: Practicing With $100,000 | `paper-trading` | 445 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Mock Trading: Practicing With Virtual Cash | `mock-trading-deep-dive` | 577 | 3 | 2 | 4 | 8 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Tracking Your Performance Metrics | `performance-metrics` | 418 | 2 | 2 | 3 | 5 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Comparing Your Performance to the Platform | `comparing-to-platform` | 388 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | The Underperforming Badge Explained | `understanding-underperforming-badge` | 392 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | How to Place a Trade | `placing-trades` | 427 | 2 | 3 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Fractional Share Investing | `fractional-shares` | 420 | 2 | 3 | 3 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Depositing and Withdrawing Funds | `funding-your-account` | 420 | 2 | 4 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Managing Your Watchlist | `watchlist-guide` | 408 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Understanding Order Types | `order-types` | 425 | 2 | 3 | 3 | 6 | Yes | No | No | No | Structurally complete | Medium |
| user | Portfolio & Trading | Importing Your Portfolio From a Brokerage | `importing-your-portfolio-from-a-brokerage` | 570 | 3 | 4 | 5 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Portfolio & Trading | Executing Trades From Ezana | `executing-trades-from-ezana` | 495 | 2 | 2 | 5 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Stock Market Competitions | Introduction to Ezana Stock Market Competitions | `competitions-introduction` | 459 | 2 | 6 | 4 | 5 | Yes | Yes | No | No | Structurally complete | Medium |
| user | Stock Market Competitions | How to Join a Stock Market Competition | `joining-a-competition` | 691 | 3 | 2 | 4 | 7 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| user | Stock Market Competitions | Joining Through a Private Invite Link | `joining-with-an-invite-link` | 442 | 2 | 2 | 3 | 6 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| user | Stock Market Competitions | Competition-Only Accounts and Platform Access | `competition-only-accounts` | 424 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Stock Market Competitions | Understanding Competition Trading Rules | `competition-trading-rules` | 539 | 2 | 2 | 4 | 6 | No | No | No | No | Structurally complete | Medium |
| user | Stock Market Competitions | Placing Trades in a Competition | `placing-competition-trades` | 767 | 3 | 2 | 4 | 8 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| user | Stock Market Competitions | Competition Standings and How Rankings Are Calculated | `competition-standings` | 450 | 2 | 2 | 3 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Stock Market Competitions | Portfolio Resets and Practice Periods | `competition-resets-and-practice` | 347 | 2 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Stock Market Competitions | Fixing Competition Registration and Trading Problems | `competition-troubleshooting` | 453 | 2 | 4 | 3 | 5 | No | No | No | Yes | Structurally complete | Low |
| user | Watchlists & Alerts | Creating and Organizing Watchlists | `creating-watchlists` | 357 | 2 | 2 | 3 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Watchlists & Alerts | Setting Up Price Alerts (±5%) | `price-alerts` | 408 | 2 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Watchlists & Alerts | Organizing Tickers Across Multiple Lists | `organizing-watchlists` | 399 | 2 | 2 | 3 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Research Tools | Using US Equities | `company-research` | 414 | 2 | 2 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | Researching With Ezana Sonar | `using-ezana-sonar` | 500 | 2 | 1 | 4 | 6 | Yes | No | Yes | No | Missing internal links | Medium |
| user | Research Tools | Saving and Sharing Sonar Research | `sonar-saving-and-sharing` | 505 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Fix Sonar Research That Fails or Won’t Save | `sonar-troubleshooting` | 695 | 3 | 1 | 3 | 8 | Yes | No | No | Yes | Missing internal links | Medium |
| user | Research Tools | Market Analysis Tools | `market-analysis` | 415 | 2 | 3 | 4 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | How Congressional Trading Data Works | `how-congressional-data-works` | 417 | 2 | 2 | 4 | 5 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | Understanding Congressional Disclosures | `understanding-disclosures` | 381 | 2 | 2 | 3 | 6 | Yes | No | No | No | Structurally complete | Medium |
| user | Research Tools | Following Specific Politicians | `following-politicians` | 414 | 2 | 3 | 3 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | Top Performing Politicians Methodology | `top-performing-politicians-methodology` | 398 | 2 | 2 | 3 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Research Tools | Interpreting Congressional Trade Data | `interpreting-trade-data` | 395 | 2 | 2 | 4 | 6 | Yes | No | Yes | No | Structurally complete | Medium |
| user | Research Tools | Filtering and Searching Congressional Trades | `using-filters` | 433 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Congressional Trade Alert System | `trade-alerts` | 434 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Quant Lab: Strategies, Backtests and Analytics | `quant-tools` | 1017 | 5 | 1 | 4 | 9 | Yes | Yes | No | No | Missing internal links | Medium |
| user | Research Tools | Financial Analytics Views | `financial-analytics-views` | 397 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Researching a Stock End-to-End | `research-workflow` | 401 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Crypto Research Workspace | `crypto-research` | 408 | 2 | 2 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Commodities Research Workspace | `commodities-research` | 404 | 2 | 3 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Economic Indicators Dashboard | `economic-indicators` | 406 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Using the Power-User Terminal | `using-the-terminal` | 399 | 2 | 2 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Betting Markets & Prediction Data | `betting-markets` | 500 | 2 | 2 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | Alternative Markets Aggregation | `alternative-markets` | 395 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Managing Your Ezana Echo Subscriptions | `managing-echo-subscriptions` | 391 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Centaur Intelligence: Your AI Research Assistant | `centaur-intelligence-overview` | 538 | 2 | 2 | 4 | 8 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Earnings Call Analyzer (NLP Sentiment) | `earnings-call-analyzer` | 444 | 2 | 2 | 3 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | Kairos Signal: Event-Driven Trading Indicator | `kairos-signal-overview` | 446 | 2 | 2 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Research Tools | Related Prediction Markets on Events | `polymarket-related-markets` | 446 | 2 | 2 | 3 | 8 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Research Tools | Reading and Subscribing on Ezana Echo | `ezana-echo-guide` | 417 | 2 | 2 | 4 | 5 | Yes | No | Yes | No | Structurally complete | Medium |
| user | Account & Security | Managing Your Account Settings | `account-settings` | 437 | 2 | 3 | 4 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Account & Security | Notification Preferences | `notifications-and-email` | 421 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Account & Security | Managing External Brokerage Connections | `managing-brokerage-connections` | 436 | 2 | 2 | 5 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Account & Security | Which Brokerages We Support | `supported-brokerages` | 410 | 2 | 5 | 4 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Account & Security | Supported Banks and Brokerages | `supported-institutions` | 190 | 1 | 2 | 3 | 4 | Yes | No | No | No | Accurate but insufficiently detailed (short) | High |
| user | Account & Security | Appearance: Light and Dark Mode | `appearance-theme` | 360 | 2 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Account & Security | Enabling Two-Factor Authentication | `two-factor-auth` | 407 | 2 | 2 | 3 | 7 | Yes | Yes | No | Yes | Structurally complete | Low |
| user | Account & Security | Troubleshooting Login Issues | `troubleshooting-login-issues` | 1140 | 5 | 4 | 4 | 12 | Yes | Yes | No | No | Structurally complete | Medium |
| user | Account & Security | Resetting Your Password | `resetting-your-password` | 372 | 2 | 2 | 4 | 6 | Yes | Yes | No | Yes | Structurally complete | Low |
| user | Account & Security | How Your Data Is Protected | `data-security` | 426 | 2 | 5 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Account & Security | Personal API Access and Integrations | `user-api-access` | 369 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Account & Security | Exporting Your Data | `exporting-your-data` | 374 | 2 | 2 | 3 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Account & Security | Deleting Your Account | `deleting-account` | 369 | 2 | 3 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Billing & Subscriptions | Understanding Ezana Plans | `plans-overview` | 696 | 3 | 0 | 4 | 7 | Yes | No | No | Yes | Missing internal links | Medium |
| user | Billing & Subscriptions | How the 30-Day Free Trial Works | `free-trial-explained` | 569 | 3 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Billing & Subscriptions | Upgrading, Downgrading, or Canceling | `managing-subscription` | 655 | 3 | 2 | 4 | 8 | Yes | Yes | No | Yes | Structurally complete | Low |
| user | Billing & Subscriptions | Canceling Your Subscription | `canceling-subscription` | 481 | 2 | 3 | 3 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Billing & Subscriptions | Earn a Free Year of Personal Advanced With the Ezana Referral Program | `referral-program` | 598 | 3 | 2 | 3 | 7 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| user | Billing & Subscriptions | Managing Payment Methods | `payment-methods` | 390 | 2 | 2 | 4 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Billing & Subscriptions | Viewing Invoices and Billing History | `billing-history` | 413 | 2 | 2 | 4 | 5 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Community | Using the Ezana Community | `community-overview` | 504 | 2 | 2 | 4 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Community | Sending Messages to Other Investors | `messages` | 420 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Community | Understanding the Leaderboard | `leaderboard` | 352 | 2 | 2 | 3 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Community | Learning From Legendary Investors | `legendary-investors` | 354 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Community | Earning and Displaying Badges | `badges` | 398 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Community | Privacy on Your Public Profile | `privacy-on-profile` | 397 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Community | Community Guidelines and Posting Rules | `posting-rules` | 665 | 3 | 3 | 4 | 6 | Yes | No | No | No | Structurally complete | Medium |
| user | Community | Following Users and Managing Friends | `following-users` | 434 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Community | Reporting and Blocking | `reporting-and-blocking` | 337 | 2 | 3 | 4 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Learning Center | Browsing and Enrolling in Courses | `courses-overview` | 402 | 2 | 2 | 3 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| user | Learning Center | Completing Lessons, Quizzes, and Earning Certificates | `completing-lessons` | 414 | 2 | 2 | 4 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Learning Center | Tracking Your Learning Progress | `course-progress` | 403 | 2 | 2 | 4 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Learning Center | The Learning Report and Certificates | `learning-report-and-certificates` | 395 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Global Analysis | Empire Rankings Overview | `empire-rankings-overview` | 364 | 2 | 2 | 3 | 6 | Yes | No | No | No | Structurally complete | Medium |
| user | Global Analysis | Empire Rankings: 18-Dimension Power Index | `empire-rankings-deep-dive` | 460 | 2 | 2 | 3 | 8 | Yes | No | No | Yes | Structurally complete | Low |
| user | Global Analysis | Reading the Big Cycle Chart | `big-cycle-chart` | 395 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Global Analysis | Geopolitical Events Feed (ISR) | `geopolitical-events-feed` | 402 | 2 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Global Analysis | Prediction Markets on Ezana | `prediction-markets` | 381 | 2 | 2 | 3 | 6 | Yes | No | No | No | Structurally complete | Medium |
| user | Teams & Organizations | Team Hub Overview (B2B) | `team-hub-overview` | 372 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Teams & Organizations | Inviting Team Members and Managing Seats | `inviting-team-members` | 407 | 2 | 2 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| user | Teams & Organizations | Team Roles, Permissions, and Billing | `team-roles-and-billing` | 507 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| user | Teams & Organizations | Importing Positions From a CSV | `importing-positions-from-a-csv` | 507 | 2 | 3 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| user | Legal & Disclosures | Terms of Service | `terms-of-service` | 453 | 2 | 2 | 4 | 5 | Yes | No | No | No | Structurally complete | Medium |
| user | Legal & Disclosures | Privacy Policy | `privacy-policy` | 431 | 2 | 2 | 4 | 6 | Yes | No | No | No | Structurally complete | Medium |
| user | Legal & Disclosures | Important Disclosures | `disclosures` | 400 | 2 | 3 | 4 | 6 | No | No | No | No | Structurally complete | Medium |
| partner | Partner Onboarding | The Ezana Partner Program: Overview | `partner-program-overview` | 361 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Onboarding | How to Become an Ezana Partner | `becoming-a-partner` | 492 | 2 | 6 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Onboarding | Partner Verification & Approval Timeline | `verification-and-approval` | 406 | 2 | 4 | 3 | 7 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Onboarding | Partner Account vs Regular User Account | `partner-vs-user` | 531 | 2 | 5 | 5 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Onboarding | Brokerage Access for Partner Accounts | `partner-brokerage-access` | 496 | 2 | 3 | 4 | 4 | Yes | No | No | No | Structurally complete | Medium |
| partner | Partner Onboarding | Setting Up Your Partner Profile | `setting-up-profile` | 473 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Onboarding | New Partner Onboarding Checklist | `partner-onboarding-checklist` | 468 | 2 | 3 | 3 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| partner | Partner Onboarding | Understanding the Partner Badge System | `understanding-badges` | 452 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Onboarding | Before You Apply: Partner Checklist | `before-you-apply-checklist` | 514 | 2 | 2 | 4 | 6 | Yes | No | No | No | Structurally complete | Medium |
| partner | Hosting Stock Market Competitions | Introduction to Hosting Competitions on Ezana | `hosting-competitions-introduction` | 303 | 1 | 5 | 5 | 5 | No | Yes | No | No | Structurally complete | Medium |
| partner | Hosting Stock Market Competitions | Getting Competition Hosting Access | `getting-hosting-access` | 437 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Creating Your First Competition: the Six-Step Studio | `creating-your-first-competition` | 555 | 3 | 7 | 5 | 7 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Choosing a Competition Preset | `competition-presets` | 242 | 1 | 2 | 3 | 4 | Yes | No | No | No | Accurate but insufficiently detailed (short) | High |
| partner | Hosting Stock Market Competitions | Configuring Registration and Trading Dates | `competition-dates` | 303 | 1 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Starting Cash, Securities and Trading Rules | `competition-cash-securities-and-rules` | 363 | 2 | 2 | 4 | 5 | No | No | No | No | Missing important procedures | Medium |
| partner | Hosting Stock Market Competitions | Public, Unlisted and Private Competitions | `competition-joining-and-privacy` | 344 | 2 | 3 | 3 | 7 | Yes | No | No | No | Structurally complete | Medium |
| partner | Hosting Stock Market Competitions | Creating and Sharing Competition Invite Links | `competition-invite-links` | 423 | 2 | 3 | 3 | 7 | Yes | Yes | No | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Approving and Managing Participants | `managing-competition-participants` | 278 | 1 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Using the Competition Host Console | `using-the-host-console` | 296 | 1 | 5 | 3 | 5 | Yes | No | Yes | No | Structurally complete | Medium |
| partner | Hosting Stock Market Competitions | Editing Rules After Publishing and Sending Announcements | `editing-rules-and-announcements` | 295 | 1 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Managing Competition Co-Hosts | `competition-co-hosts` | 209 | 1 | 2 | 2 | 5 | Yes | No | No | Yes | Accurate but insufficiently detailed (short) | High |
| partner | Hosting Stock Market Competitions | Ending, Cancelling and Exporting a Competition | `ending-and-exporting-competitions` | 326 | 1 | 2 | 3 | 7 | Yes | No | Yes | Yes | Structurally complete | Low |
| partner | Hosting Stock Market Competitions | Standings, Fairness and Competition Integrity | `competition-integrity-and-standings` | 301 | 1 | 2 | 3 | 4 | Yes | No | No | No | Structurally complete | Medium |
| partner | Hosting Stock Market Competitions | Troubleshooting Competition Creation and Invitations | `hosting-troubleshooting` | 319 | 1 | 3 | 3 | 5 | No | No | No | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Content Studio Overview | `content-studio-overview` | 533 | 2 | 4 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Applying to Write for Ezana Echo | `applying-to-write` | 1387 | 6 | 3 | 5 | 10 | Yes | Yes | Yes | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Writing and Submitting Articles | `writing-articles` | 419 | 2 | 3 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | The Editorial Review Process | `article-review-process` | 369 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Echo Publishing Workflow for Partners | `echo-publishing-for-partners` | 407 | 2 | 3 | 3 | 5 | Yes | No | Yes | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Tracking Your Article Performance | `tracking-article-performance` | 388 | 2 | 2 | 3 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Ezana Echo Content Guidelines | `content-guidelines` | 422 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Content Studio & Ezana Echo | Building and Selling Courses on Ezana | `building-courses` | 377 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | Copy Trading Roadmap (Coming Soon) | `copy-trading-roadmap` | 380 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | How Copy Trading Works for Partners | `how-copy-trading-works` | 436 | 2 | 4 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | Creating and Managing Trading Strategies | `managing-strategies` | 406 | 2 | 3 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | Understanding Partner Commissions | `commission-structure` | 387 | 2 | 7 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | The Referral Program | `referral-program` | 381 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | Partner Earnings and Taxes | `partner-earnings-and-taxes` | 386 | 2 | 3 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | How and When You Get Paid | `payout-schedule` | 369 | 2 | 3 | 3 | 5 | Yes | No | Yes | Yes | Structurally complete | Low |
| partner | Copy Trading & Commissions | How Copiers Are Attributed to You | `how-copiers-are-attributed-to-you` | 466 | 2 | 3 | 4 | 5 | Yes | No | No | No | Structurally complete | Medium |
| partner | Copy Trading & Commissions | Payout Accounts and Tax Forms | `payout-accounts-and-tax-forms` | 435 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Dashboard | Partner Dashboard Overview | `dashboard-overview` | 399 | 2 | 2 | 3 | 5 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Dashboard | Using Dashboard Timeframes | `partner-dashboard-timeframes` | 350 | 2 | 2 | 3 | 5 | Yes | No | No | No | Structurally complete | Medium |
| partner | Partner Dashboard | Understanding Your Partner Metrics | `reading-metrics` | 425 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Dashboard | How Copier Metrics Update in Real Time | `realtime-copier-metrics` | 416 | 2 | 2 | 4 | 6 | No | No | No | Yes | Missing important procedures | Low |
| partner | Partner Dashboard | Top Copiers and Managing Relationships | `top-copiers-and-relationships` | 380 | 2 | 3 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Partner Dashboard | Tips for Growing Your Copier Base | `growing-copiers` | 385 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Community & Engagement | Using the Partner Community Hub | `community-hub` | 394 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Community & Engagement | Partner Community Guidelines | `partner-community-guidelines` | 393 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Community & Engagement | Best Practices for Follower Engagement | `engaging-followers` | 392 | 2 | 2 | 4 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Community & Engagement | Earning Badges and Building Your Reputation | `badges-and-achievements` | 387 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | API & Technical | Ezana Partner API Overview | `api-overview` | 432 | 2 | 2 | 4 | 5 | Yes | No | No | No | Structurally complete | Medium |
| partner | API & Technical | Managing Your API Keys | `api-keys` | 444 | 2 | 2 | 3 | 6 | Yes | No | Yes | Yes | Structurally complete | Low |
| partner | API & Technical | Setting Up Webhooks | `webhook-setup` | 374 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | API & Technical | API Endpoints Reference | `api-endpoints-reference` | 360 | 2 | 2 | 3 | 6 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Support & Troubleshooting | Partner Troubleshooting Guide | `partner-troubleshooting` | 408 | 2 | 3 | 4 | 4 | Yes | No | No | Yes | Structurally complete | Low |
| partner | Support & Troubleshooting | Partner Account Access Issues | `partner-account-access-issues` | 621 | 3 | 4 | 4 | 7 | Yes | No | No | No | Structurally complete | Medium |
| partner | Support & Troubleshooting | Payout Problems and How to Fix Them | `partner-payouts-troubleshooting` | 365 | 2 | 2 | 3 | 5 | Yes | No | Yes | Yes | Structurally complete | Low |
