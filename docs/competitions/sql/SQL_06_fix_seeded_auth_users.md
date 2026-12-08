# Fix SQL-seeded auth users (NULL token columns)

42 test and demo accounts (`@ezanatest.edu`, `@demo.ezana.world`) were inserted straight into `auth.users` with NULL in four token columns. Supabase Auth expects empty strings there, so `auth.admin.listUsers` fails for the whole project with "Database error finding users". That is what stopped the partner invite for axmabeto@gmail.com.

The app no longer depends on that call (user lookups go through `profiles`, confirmed against the auth record), but this repairs the data so admin listings, the Supabase dashboard user list and any other `listUsers` caller work again. It only replaces NULL with an empty string, the value Supabase writes for every normal sign-up. Safe to re-run.

```sql
update auth.users
set confirmation_token     = coalesce(confirmation_token, ''),
    recovery_token         = coalesce(recovery_token, ''),
    email_change_token_new = coalesce(email_change_token_new, ''),
    email_change           = coalesce(email_change, '')
where confirmation_token is null
   or recovery_token is null
   or email_change_token_new is null
   or email_change is null;

-- Check: should return 0
select count(*) as rows_still_null
from auth.users
where confirmation_token is null
   or recovery_token is null
   or email_change_token_new is null
   or email_change is null;
```
