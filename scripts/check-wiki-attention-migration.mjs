/**
 * The pending Search Interest migration (20261203170000), on a throwaway local Postgres with
 * invented topics: what it does to existing rows, that both versions of the application read
 * it, that it can run twice, and that it can be undone. Never touches production.
 *   npm run test:wiki-attention-migration
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startPg } from './lib/pg-harness.mjs';

const dir = new URL('../supabase/migrations', import.meta.url).pathname;
const BASE = path.join(dir, '20261203120000_whispers_wikipedia_attention.sql');
const NEXT = path.join(dir, '20261203170000_whispers_wiki_attention_type.sql');
const db = await startPg({ migrations: [BASE] });
after(() => db?.stop());
const T = { skip: db ? false : 'no local Postgres' };

/* The two reads in src/lib/whispers/topics.js. */
const COLS = 'id,label,ticker';
const OLD_READ = `select count(*) from (select ${COLS} from whispers_wiki_topics where enabled and verified_mapping order by id limit 25) t`;
const read = (type) =>
  `select count(*) from (select ${COLS},attention_type from whispers_wiki_topics where enabled and verified_mapping and attention_type='${type}' order by id limit 25) t`;

test('applies to a full table, and every existing topic becomes a company', T, () => {
  db.sql(`insert into whispers_wiki_topics(label,article_title,ticker,company_name,verified_mapping,enabled)
    select 'Topic '||i,'Article '||i,'SY'||i,'Company '||i,true,i<>21 from generate_series(1,26) i;
    insert into whispers_wiki_pageviews(topic_id,observation_date,views,project)
    select t.id,d::date,100,'en.wikipedia.org' from whispers_wiki_topics t, generate_series('2026-08-06'::date,'2026-12-26','1 day') d`);
  const views = db.sql('select count(*) from whispers_wiki_pageviews');
  assert.equal(db.sql(OLD_READ), '25');
  assert.throws(() => db.sql(read('company')), /attention_type/, 'the app then falls back');
  db.file(NEXT);
  assert.equal(db.sql(read('company')), '25', 'the same topics as before');
  assert.equal(db.sql(read('brand')), '0');
  assert.equal(
    db.sql("select count(*) from whispers_wiki_topics where attention_type<>'company'"),
    '0',
  );
  assert.equal(db.sql('select count(*) from whispers_wiki_pageviews'), views, 'no views touched');
});

test('the version of the app before it still works, a brand gets its own limit', T, () => {
  assert.equal(db.sql(OLD_READ), '25');
  db.sql(`insert into whispers_wiki_topics(label,article_title,ticker,company_name,verified_mapping,attention_type)
    values ('Brand','Brand article','SY1','Company 1',true,'brand')`);
  assert.equal(db.sql(read('company')), '25');
  assert.equal(db.sql(read('brand')), '1');
  assert.throws(
    () => db.sql("update whispers_wiki_topics set attention_type='person' where id=1"),
    /attention_type_check/,
  );
});

test('runs twice, keeps row security, and adds no policy', T, () => {
  db.file(NEXT);
  assert.equal(
    db.sql(
      "select count(*) from pg_constraint where conname='whispers_wiki_topics_attention_type_check'",
    ),
    '1',
  );
  assert.equal(
    db.sql("select relrowsecurity from pg_class where relname='whispers_wiki_topics'"),
    't',
  );
  assert.equal(
    db.sql("select count(*) from pg_policies where tablename='whispers_wiki_topics'"),
    '0',
  );
});

test('can be undone: brands are switched off first, or they would read as companies', T, () => {
  db.sql(`update whispers_wiki_topics set enabled=false where attention_type='brand';
    alter table whispers_wiki_topics drop column attention_type`);
  assert.equal(db.sql(OLD_READ), '25');
  assert.equal(db.sql('select count(*) from whispers_wiki_topics'), '27', 'no row lost');
});
