-- Wikipedia Attention: company vs brand/service entity model (Dec 3 2026).
-- company = the company's own article (the public-company universe, max 25 in code)
-- brand   = a product or service article owned by a tracked company (max 25, separate)
-- Existing rows become 'company'. Nothing is deleted or reset.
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
