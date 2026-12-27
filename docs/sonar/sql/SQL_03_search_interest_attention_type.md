# SQL 3: Search Interest topic type

Adds one column to `whispers_wiki_topics`. No row is deleted and no view count is touched. Safe to run twice. Nothing a reader sees changes until a brand is added.

```sql
alter table public.whispers_wiki_topics
  add column if not exists attention_type text not null default 'company';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'whispers_wiki_topics_attention_type_check'
      and conrelid = 'public.whispers_wiki_topics'::regclass
  ) then
    alter table public.whispers_wiki_topics
      add constraint whispers_wiki_topics_attention_type_check
      check (attention_type in ('company', 'brand'));
  end if;
end $$;

-- Check: 26 topics, all company, 3,694 or more view rows, row security on.
select (select count(*) from public.whispers_wiki_topics) as topics,
       (select count(*) from public.whispers_wiki_topics where attention_type = 'company') as companies,
       (select count(*) from public.whispers_wiki_pageviews) as view_rows,
       (select relrowsecurity from pg_class where oid = 'public.whispers_wiki_topics'::regclass) as row_security;
```

To undo it, before any brand is added: `alter table public.whispers_wiki_topics drop column attention_type;`
