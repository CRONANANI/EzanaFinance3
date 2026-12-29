# Database changes: one workflow

## Where a change lives

| Kind of change                                                                           | File                                                                         |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Who may read or write what, sign-in, councils, administration, records that must be kept | `docs/security/sql/<number>_<NAME>.md`, with Before, Run, Check and recovery |
| Everything else: a table for a dataset, an index, a column                               | `supabase/migrations/<YYYYMMDDHHMMSS>_<what_it_does>.sql`                    |

## The steps

1. **Write the file on a branch.** Tables get row security in the same file, functions a fixed `search_path`, and both
   a line in `protected-resources.json`. `npm run migrations:lock` for a file in `supabase/migrations`.
2. **Test it** on a throwaway database, run twice, with the wrong person refused.
3. **Merge it.** The gate checks that merged files never change, that a new one comes last with a number of its own,
   and that anything that removes data names the owner's approval in the file.
4. **Apply it** with the Supabase connector (`apply_migration`, named after the file, so production's own record can be
   matched to it), after the owner's yes and a backup from today. Staging first, once it exists.
5. **Check it**, then add it to the private register.

Never through the dashboard's SQL editor: that leaves no record. In an emergency, write the file the same day.

## What the old files are

The 360 files up to December 27, 2026 are history. Some ran by the connector and got another number there, some ran by hand
and are in no record, some were replaced before they ran. **They do not build a database, and must never be run from the
start.** A database is built from the structure of a running one, without a row:

```
SOURCE_DB_URL=… TARGET_DB_URL=… node scripts/db/structure.mjs copy      # an empty project
SOURCE_DB_URL=… TARGET_DB_URL=… node scripts/db/structure.mjs compare   # the same rules, functions, permissions?
```

It reads the source in a read-only session and refuses production, or anything that is not empty, as a target.
`npm run test:db-structure` proves it on every pull request. The workflow `db-structure.yml` runs it with the addresses from the
protected environment `staging`, so nobody has to paste one.

## The "Supabase Preview" check on GitHub

It compares file names in `supabase/migrations` with production's record of names. They have been two different lists since
June 2026, so it is red. It says nothing about whether a change is safe, and it is **not** part of the release gate: ours is
`test:migrations`, `test:db-structure` and the database suites.

**Do not make it green by renaming or marking files as applied.** That integration can be set to run every file it does not
find in the record, and here that would be most of the history. Production's record is not edited either. The integration should be
switched off instead (Supabase, Project Settings, Integrations, GitHub). Turning it on again needs a clean start: one file with
the structure of that day, the old files moved out of `supabase/migrations`, and a trial on staging.
