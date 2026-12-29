do $$
declare t record; c text;
begin
  perform set_config('lock_timeout', '3s', true), set_config('statement_timeout', '30s', true);
  if not pg_try_advisory_xact_lock(hashtext('ezana:sql-7')) then
    raise exception 'SQL 7 is already running somewhere else' using errcode = '55P03';
  end if;
  for t in select g.name, g.access, r.public_rows from public.second_step_gaps() g
           join public.protected_resources r on r.kind = 'table' and r.name = g.name
           where g.kind = 'table' and g.problem = 'rule missing' limit 25 loop
    if t.access = 'private' then
      execute format('drop policy if exists "second sign-in step" on public.%I', t.name);
      execute format('create policy "second sign-in step" on public.%I as restrictive for all to authenticated
        using ((select public.second_step_done())) with check ((select public.second_step_done()))', t.name);
      continue;
    end if;
    foreach c in array array['read', 'add', 'update', 'delete'] loop
      execute format('drop policy if exists "second sign-in step: %s" on public.%I', c, t.name);
    end loop;
    if t.access = 'drafts' then
      execute format('create policy "second sign-in step: read" on public.%I as restrictive for select to authenticated
        using ((%s) or (select public.second_step_done()))', t.name, t.public_rows);
    end if;
    execute format('create policy "second sign-in step: add" on public.%I as restrictive for insert to authenticated
      with check ((select public.second_step_done()))', t.name);
    foreach c in array array['update', 'delete'] loop
      execute format('create policy "second sign-in step: %s" on public.%I as restrictive for %s to authenticated
        using ((select public.second_step_done()))', c, t.name, c);
    end loop;
  end loop;
  -- How far this is, on record: done_at stays empty until nothing is left.
  insert into public.security_changes as x (id, done_at, details)
    select '7B second step', case when count(*) = 0 then now() end, jsonb_build_object('runs', 1, 'left', count(*))
    from public.second_step_gaps()
    on conflict (id) do update set done_at = case when (excluded.details ->> 'left')::int = 0 then coalesce(x.done_at, now()) end,
      updated_at = now(), details = excluded.details || jsonb_build_object('runs', (x.details ->> 'runs')::int + 1);
end $$;
