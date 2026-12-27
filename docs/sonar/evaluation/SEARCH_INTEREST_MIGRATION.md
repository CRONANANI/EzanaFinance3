# Search Interest `attention_type`: migration assessment

File: `supabase/migrations/20261203170000_whispers_wiki_attention_type.sql`. **Not applied in production.** Production was read on Dec 27, 2026 with read-only queries.

| Question       | Finding                                                                                                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schema change  | One column on `whispers_wiki_topics`: `attention_type text not null default 'company'`, and a check that it is `company` or `brand`.                                                                                               |
| Existing rows  | 26 topics, 25 switched on (Electronic Arts is off). 3,694 daily view rows, Aug 6 to Dec 26, 2026. The view rows are not touched.                                                                                                   |
| Backfill       | None needed beyond the default. All 26 are companies' own articles, including Netflix, Inc. and Roblox Corporation, so `company` is right for every one.                                                                           |
| Classification | A brand is a product's article owned by a tracked company. Brands are added later by hand, each checked. None exists today.                                                                                                        |
| Indexes        | None needed for 26 rows.                                                                                                                                                                                                           |
| Application    | Works before and after. Before the column exists the app falls back and treats every topic as a company. After it, companies and brands have separate limits of 25.                                                                |
| Locking        | Brief. A constant default does not rewrite the table, and the check scans 26 rows.                                                                                                                                                 |
| Row security   | On, with no policies, so only the server reads the table. The migration changes neither.                                                                                                                                           |
| Permissions    | The table still carries the default `anon` and `authenticated` grants, although the first migration's comment says it has none. Row security blocks reads and writes through them. Removing them is a separate, optional clean-up. |
| Order          | Any. The deployed app already handles both states. Apply it before the first brand is added.                                                                                                                                       |
| Benefit now    | None that a reader sees. It makes room for brands: the 25 places are full, so a 26th topic would be dropped without it.                                                                                                            |
| Risk           | Low.                                                                                                                                                                                                                               |

## Tested locally

`npm run test:wiki-attention-migration` applies it to a throwaway PostgreSQL with 26 invented topics (4 tests pass): every topic becomes a company, no view row changes, the old read still works, a brand gets its own limit, a wrong value is refused, a second run changes nothing, row security stays on. Local PostgreSQL is 16 and production is 17.6; the statements used are the same in both.

## Rollback

Switch brands off first. Without the column they would be read as companies.

```sql
update public.whispers_wiki_topics set enabled = false where attention_type = 'brand';
alter table public.whispers_wiki_topics drop column attention_type;
```

## Recommendation

Approve it when brands are wanted. Nothing is blocked until then.
