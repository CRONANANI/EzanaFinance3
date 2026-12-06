-- Meetings demo (Dec 6 2026): give the founder account the master admin flag the
-- sample routes already honour (isCommunityDemoViewer: app_metadata.role = 'admin').
-- app_metadata can only be written with the service role, so users cannot set it
-- themselves. Run once in the Supabase SQL editor. It changes no password, email,
-- membership or row policy, and creates no user.

-- 1. Check the account first (expect one row, role currently null).
select id, email, raw_app_meta_data ->> 'role' as app_role
from auth.users
where id = 'e9a6277b-7cc2-4395-b85b-6de8ddbada83';

-- 2. Set the flag on that account only.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
where id = 'e9a6277b-7cc2-4395-b85b-6de8ddbada83';

-- 3. Confirm (expect app_role = admin). Sign out and back in so the session token carries it.
select id, email, raw_app_meta_data ->> 'role' as app_role
from auth.users
where id = 'e9a6277b-7cc2-4395-b85b-6de8ddbada83';
