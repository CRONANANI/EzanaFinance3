# What goes in this repository, and what does not

The repository is public on purpose. Code, commit messages, pull requests, workflow logs and artifacts can be read
by anyone, and a copy someone took cannot be called back. Ezana stays safe because the server and the database
check, not because the code is hidden.

| Public, here                                          | Private, never here                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| Code, tests, access rules, SQL files with made-up ids | Whether a change has run, what it found, what is still open            |
| How a rule works and which test holds it              | A weakness that is not fixed yet, and how to use it                    |
| How releases, staging and upgrades work               | Which settings are missing or due for a change, steps to regain access |
| General plans                                         | Reports from production, incident notes, backup details                |
| Synthetic examples                                    | Real account, council or customer ids, emails, exports                 |
| Sonar's reviewed, general lessons                     | Research, questions or corrections of a person or a council            |
|                                                       | Pricing, growth and other business strategy                            |

## Four classes

| Class            | What                                                                                                                                                             | Where it may be                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Public**       | What a stranger may read: this repository, the site, the help center                                                                                             | Anywhere                                                                                                                                  |
| **Internal**     | Harmless but not meant for everyone: roadmaps, pricing and growth, design hand-offs                                                                              | `EzanaOperations`, or the owner's files                                                                                                   |
| **Confidential** | Helps an attacker, or is about our dealings: security reports, what is open, change and exception registers, incident records, recovery steps, licence questions | `EzanaOperations` only                                                                                                                    |
| **Restricted**   | Secrets, recovery codes, customer records, exports, backups, people's research                                                                                   | Never in any repository. Secrets in Vercel, GitHub or Supabase settings; recovery codes offline with the owner; data only in the database |

In doubt, take the stricter one. A private repository is not a safe for secrets. Someone who gives a document a lower class
says so in the pull request, and the owner agrees first.

## Where the private notes live

A private repository, `EzanaOperations`, with two people as members and two-step sign-in on both. It is free. Until it
exists the owner keeps the folder `ezana-operations`, which was handed over on December 29, 2026. An agent
that needs something from it asks the owner, and hands its own findings to the owner as a file.

`docs/private/` is ignored by git for working copies. A finding that is not fixed goes there, never into a commit.

## Before a commit

1. Would this help someone attack us today? Then fix first, describe later.
2. Is there a real id, email, name, key or number of a person or council in it? Take it out.
3. Does the commit message say more than the change needs? Shorten it: "Tighten who can read X" is enough.

A secret that was committed is **leaked**, also after the file is deleted: change it at the provider first.
