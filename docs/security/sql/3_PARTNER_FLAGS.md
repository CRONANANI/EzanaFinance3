# SQL 3: partner flags

**Status: live in production.** Applied before December 28, 2026, 00:50 UTC, and checked then by

The account and council ids in this public copy are made up. The real ones are in the private notes.
reading only: part A: the leftover test flag is cleared. Part B (the badge on the company account) is still open and optional.
Since this release the flag grants nothing: partner access
needs an active row in `partners`. These statements only tidy the badge.

| Accounts | What they are                                                                | Recommendation                            |
| -------- | ---------------------------------------------------------------------------- | ----------------------------------------- |
| 8        | Made-up demo profiles (`is_demo`), flagged by the seed data, never signed in | Leave. The badge is part of the demo      |
| 1        | A real sign-up from June 2026, partner type `admin_test`, no partner record  | A leftover admin test. Clear the flag (A) |
| 1        | Ezana's own company account, active and verified partner, no flag            | Show the badge (B), or leave              |

## A. Clear the leftover test flag

```sql
update public.profiles p
set is_partner = false, partner_type = null
where p.id = '00000000-0000-4000-8000-000000000903'
  and p.partner_type = 'admin_test'
  and not exists (
    select 1 from public.partners x where x.user_id = p.id and x.status = 'active'
  );
```

Undo:

```sql
update public.profiles set is_partner = true, partner_type = 'admin_test'
where id = '00000000-0000-4000-8000-000000000903';
```

## B. Show the badge on the company account

```sql
update public.profiles p
set is_partner = true
where p.id = '00000000-0000-4000-8000-000000000904'
  and exists (
    select 1 from public.partners x where x.user_id = p.id and x.status = 'active'
  );
```

Undo:

```sql
update public.profiles set is_partner = false where id = '00000000-0000-4000-8000-000000000904';
```

## Check (reads only)

```sql
select p.id, p.is_partner, p.is_demo, p.partner_type, x.status as partner_record
from public.profiles p
left join public.partners x on x.user_id = p.id
where p.is_partner is distinct from (coalesce(x.status, '') = 'active');
```
