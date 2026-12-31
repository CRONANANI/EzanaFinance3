import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { embedViaSupabase, supaEmbedConfigured } from '@/lib/embeddings-gte';
import { chunkDocument } from '@/lib/rag/chunker';
import { cronRoute } from '@/lib/cron/with-cron-lock';

/**
 * Populate echo_articles.embedding for the research copilot's Echo retriever.
 * Pulls PUBLISHED Echo articles, embeds title + excerpt + body via the Supabase
 * gte-small edge function (384-dim), and writes the vector back on id.
 *
 * Also maintains the chunk-level index (echo_article_chunks, RAG_SYSTEM.md §3 P1):
 * each article body is chunked heading-aware (~500-token chunks), every chunk is
 * embedded, and the article's chunk rows are replaced (delete-then-insert so a
 * re-chunk after an edit never leaves stale trailing chunks). The article-level
 * pass is the fallback; the chunk pass is additive.
 *
 * An article is read again only when its text changed (index_hash), so a run that stops early goes
 * on with the rest next time and an unchanged article costs nothing. Writing the index moves
 * updated_at (a trigger), so that date cannot say whether the text changed. An article that is no
 * longer published loses its chunks. Uses the project's own gte-small function: no paid model.
 * Bearer cron secret (cronRoute). Re-run after publishing new articles.
 *   GET /api/cron/index-echo-articles?limit=500[&force=1]
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const EMBED_CONCURRENCY = 5;
const DEFAULT_LIMIT = 500;
const BUDGET_MS = 230_000;

/** Build the text to embed from an article row (title carries the most signal). */
function embedTextFor(a) {
  return [a.article_title, a.article_excerpt, a.article_body]
    .filter(Boolean)
    .join('. ')
    .replace(/\s+/g, ' ')
    .slice(0, 4000);
}

const hashOf = (a) =>
  createHash('md5')
    .update([a.article_title, a.article_excerpt, a.article_body].join('\u0000'))
    .digest('hex');

async function embedAll(items) {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor;
      cursor += 1;
      // eslint-disable-next-line no-await-in-loop
      items[i].embedding = await embedViaSupabase(items[i].text);
    }
  }
  await Promise.all(Array.from({ length: Math.min(EMBED_CONCURRENCY, items.length) }, worker));
  return items;
}

async function run(request) {
  const started = Date.now();
  if (!supaEmbedConfigured()) {
    return NextResponse.json({ ok: false, error: 'Supabase not configured' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(Math.max(Number(searchParams.get('limit')) || DEFAULT_LIMIT, 1), 2000);
  const admin = getAdminClient();

  const force = searchParams.get('force') === '1';

  const { data, error } = await admin
    .from('echo_articles')
    .select('id, article_title, article_excerpt, article_body, index_hash')
    .eq('article_status', 'published')
    .limit(limit);
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  const articles = Array.isArray(data) ? data : [];
  if (!articles.length) {
    return NextResponse.json({ ok: true, published: 0, embedded: 0, updated: 0 });
  }

  const errors = [];
  /* Chunks of an article that was unpublished. A deleted one takes its chunks with it (cascade). */
  const { data: closed, error: closedErr } = await admin
    .from('echo_articles')
    .select('id')
    .neq('article_status', 'published')
    .not('index_hash', 'is', null);
  if (closedErr) errors.push(`unpublished: ${closedErr.message}`);
  let removed = 0;
  for (const a of closed || []) {
    // eslint-disable-next-line no-await-in-loop
    const { error: gone } = await admin.from('echo_article_chunks').delete().eq('article_id', a.id);
    // eslint-disable-next-line no-await-in-loop
    const { error: cleared } = await admin
      .from('echo_articles')
      .update({ embedding: null, embedded_at: null, index_hash: null })
      .eq('id', a.id);
    if (gone || cleared) errors.push(`unpublished ${a.id}: ${(gone || cleared).message}`);
    else removed += 1;
  }

  let updated = 0;
  let chunksWritten = 0;
  let unchanged = 0;
  for (const a of articles) {
    if (Date.now() - started > BUDGET_MS) {
      errors.push('stopped before the end: the rest is indexed next run');
      break;
    }
    const hash = hashOf(a);
    if (!force && a.index_hash === hash) {
      unchanged += 1;
      continue;
    }
    const whole = { text: embedTextFor(a) };
    const parts = chunkDocument(a.article_body || '').map((c) => ({ ...c, text: c.content }));
    // eslint-disable-next-line no-await-in-loop
    await embedAll([whole, ...parts]);
    /* All of an article or none: a chunk without its vector would be missing from search with no sign of it. */
    if (![whole, ...parts].every((x) => Array.isArray(x.embedding) && x.embedding.length === 384)) {
      errors.push(`${a.id}: the embedding function did not answer`);
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const { error: old } = await admin.from('echo_article_chunks').delete().eq('article_id', a.id);
    const { error: put } =
      old || !parts.length
        ? { error: old }
        : // eslint-disable-next-line no-await-in-loop
          await admin.from('echo_article_chunks').insert(
            parts.map((c) => ({
              article_id: a.id,
              chunk_index: c.chunkIndex,
              section_anchor: c.sectionAnchor,
              section_title: c.sectionTitle,
              content: c.content,
              token_estimate: c.tokenEstimate,
              embedding: JSON.stringify(c.embedding),
            })),
          );
    if (put) {
      errors.push(`chunks ${a.id}: ${put.message}`);
      continue;
    }
    /* Last, so an article whose chunks did not save is read again. */
    // eslint-disable-next-line no-await-in-loop
    const { error: up } = await admin
      .from('echo_articles')
      .update({
        embedding: JSON.stringify(whole.embedding),
        embedded_at: new Date().toISOString(),
        index_hash: hash,
      })
      .eq('id', a.id);
    if (up) errors.push(`update ${a.id}: ${up.message}`);
    else {
      updated += 1;
      chunksWritten += parts.length;
    }
  }

  return NextResponse.json({
    ok: errors.length === 0 || updated > 0,
    published: articles.length,
    written: updated,
    unchanged,
    removed,
    chunksWritten,
    errors: errors.slice(0, 10),
  });
}

export const GET = cronRoute('index-echo-articles', run, { ttlSeconds: 360 });
