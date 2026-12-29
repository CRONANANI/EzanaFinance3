# Lists of company filings, and answers that stay on Ezana

"Which S&P 500 companies filed an 8-K announcing a CFO departure within the last six months?" asks for a list out of
filings. Sonar answers it from Ezana's own copy of those filings. No model writes the list.

| Part                                                             | Where                                                                      |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Tables: companies of the index, Form 8-K events, officer changes | `supabase/migrations/20261229160000_company_filing_events.sql`             |
| Job: two years at first, then daily; resumable, newest first     | `src/app/api/cron/ingest-8k-events`, `src/lib/filings/events-8k.js`        |
| Who leaves and joins, from item 5.02, by rule                    | `src/lib/sonar/corporate/officer-changes.js`                               |
| The question, the rows, the words                                | `src/lib/sonar/corporate/event-screen.js` (reader: `event-screen-read.js`) |
| The card on a quick answer                                       | `src/components/landing/SonarCompanyEventsStack.jsx`                       |
| The list in standard and deep research                           | panel `eventScreen` in `presentation/panel-components.js`                  |

**It also answers:** other executive posts, appointments, auditor changes (item 4.01), restatements (4.02),
cybersecurity incidents (1.05), and the other items with a meaning of their own.

**What every answer says about itself:** the day the list of companies is from (the newest holdings filed by an S&P 500
index fund, since the index itself is licensed), companies not read yet, and filings that name the post in words the
rules could not follow. Those are listed apart and never counted.

**Whose post it is:** a chief executive of a subsidiary, a division or a region is not the company's. Neither is a post
at another company in somebody's biography. A chief executive who only takes the chair as well has not left. One who
moves from chairman and chief executive to executive chairman has left the second post. Somebody who leaves and is given
the post back stays in the list, marked as returned.

**A better reader:** raise `OFFICER_PARSER`. The job then reads the stored text again and fetches nothing.

## No answer sends its reader elsewhere

`src/lib/sonar/answer-guard.js` holds the rule for the writer (`NO_REFERRAL`) and a check that does not rely on it. A
sentence that tells the reader to search a regulator, a terminal or a data provider is removed. Naming a source ("Reuters
reported") stays. If nothing is left, there is no answer: the reader is told in one line that Ezana does not have the
data, and the ping is not spent.

Test: `npm run test:company-events`.
