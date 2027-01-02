# Production change register

One row for each change to the production database. A public file, so it says what a change is for and where its
text is, and nothing about when it runs, what it found, or what is still open. Those are in the private operations
notes (`PUBLIC_AND_PRIVATE.md`), and an agent asks the owner for them.

| Change                                     | Purpose                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| `sql/1_ADMIN_ROLES.md`                     | administrative roles                                                                  |
| `sql/2_COUNCIL_MEMBERSHIP.md`              | the owner's place in the test council                                                 |
| `sql/3_PARTNER_FLAGS.md`                   | partner flags                                                                         |
| `sql/4_DATABASE_RULES.md`                  | database rules for councils and private data                                          |
| `sql/5_SECURITY_LOG.md`                    | protect and trim the security log                                                     |
| `sql/6_COUNCIL_GOVERNANCE.md`              | who may change what inside a council                                                  |
| `sql/7_PRIVATE_BY_DEFAULT.md`              | private by default, and the second sign-in step in the database                       |
| `sql/8_ADMIN_HARDENING.md`                 | a Super Admin who can always sign in                                                  |
| `sql/9_SONAR_MODEL_USAGE.md`               | one count of Sonar's model requests                                                   |
| `sql/10_ORGANIZATION_LICENCES.md`          | what a council's licence includes                                                     |
| `sql/11_SONAR_MODEL_USAGE_FORWARD.md`      | closing the gaps in the count of model requests                                       |
| `sql/12_ORGANIZATION_LICENCE_LIFECYCLE.md` | renewing a council's licence                                                          |
| 13                                         | Not used. It was for a sign-in code by email, which was retired before anything ran   |
| `sql/14_POLITICIAN_RETURNS.md`             | the results of the politician returns job can be stored                               |
| `sql/15_FILING_STATES.md`                  | every 13F filing has a state, and a quarter's count is honest                         |
| `sql/16_COMPANY_OUTLOOK.md`                | guidance, segments and debt read from company filings                                 |
| `sql/17_FACT_VERSIONS.md`                  | reported figures as first published, and each later change                            |
| `sql/18_13F_SIGNIFICANCE.md`               | which managers are missing from a 13F quarter, and how much they held                 |
| `sql/19_RESEARCH_UNIVERSES.md`             | one ownership count for many companies, and later changes to a figure told apart      |
| `sql/20_WATCH_FACTS.md`                    | two counts for the security watch                                                     |
| `sql/21_LEARNING_LIFECYCLE.md`             | the steps of a learning candidate and of a reviewed lesson, each named and audited    |
| `sql/22_INTELLIGENCE_REVIEW.md`            | feedback sorted with a reason, weaknesses a reviewer found, a trial that ends         |
| `sql/23_PROFESSIONAL_IDENTITY.md`          | a professional profile, private until its owner says otherwise                        |
| `sql/24_EMPLOYERS_CARDS_CONNECTIONS.md`    | approved employers, the card, event networking and connections, each with its own yes |
| `sql/25_DEMO_ACCESS.md`                    | demo links for prospects, and a demo account leaves nothing where members look        |
| `sql/26_COUNCIL_DIRECTORY.md`              | council listings, claims, pilots, public applications and demonstration passes        |

## Never done without a separate yes

Promoting or removing an administrator, joining a council, deleting security or council records, changing a
secret, turning on required two-step sign-in, buying infrastructure, or changing customers' money data.
