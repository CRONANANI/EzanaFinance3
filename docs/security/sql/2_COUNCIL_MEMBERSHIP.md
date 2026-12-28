# SQL 2: the owner's place in the test council

**Status: live in production.** Applied before December 28, 2026, 00:50 UTC, and checked then by
reading only: the owner is an active executive of the internal test council, and joined no other.

Adds the owner to the internal _Ezana Test University Investment Council_ as an executive, so
Organization opens for that account. It gives no access to any other council, and does nothing if
the council or the account is missing. Running it twice changes nothing.

```sql
insert into public.org_members (org_id, user_id, role, is_active)
select o.id, u.id, 'executive', true
from public.organizations o
join auth.users u on u.id = 'ab8ba1cb-3ea7-4c9f-835e-a9665eb9be75' -- gitleaks:allow
where o.id = 'a0000000-0000-0000-0000-000000000001'
  and o.name = 'Ezana Test University Investment Council'
  and not exists (
    select 1 from public.org_members m where m.org_id = o.id and m.user_id = u.id
  );
```

## Check

One row, for the test council only:

```sql
select o.name, m.role, m.is_active
from public.org_members m
join public.organizations o on o.id = m.org_id
where m.user_id = 'ab8ba1cb-3ea7-4c9f-835e-a9665eb9be75';
```

## Undo

```sql
update public.org_members set is_active = false
where org_id = 'a0000000-0000-0000-0000-000000000001'
  and user_id = 'ab8ba1cb-3ea7-4c9f-835e-a9665eb9be75';
```
