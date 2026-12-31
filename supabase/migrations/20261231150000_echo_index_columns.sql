-- Echo search index: the columns the index job writes (Dec 31 2026).
--
-- embedded_at was part of 20260726000100_echo_articles_rag.sql and is not on the table, so every run
-- failed before it read an article. index_hash is the md5 of the text that was indexed: an article is
-- indexed again only when its text changes. updated_at cannot say that, because a trigger moves it on
-- every write, the index's own included.
--
-- Additive and idempotent. Nullable columns without a default: no rewrite and no long lock.
-- Undo: alter table public.echo_articles drop column index_hash, drop column embedded_at;
set lock_timeout = '3s';
alter table if exists public.echo_articles
  add column if not exists embedded_at timestamptz,
  add column if not exists index_hash text;
reset lock_timeout;
