import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import { actionIds, parseActionPage, parseRecentActions } from '@/lib/sanctions/actions';
import { cronRoute } from '@/lib/cron/with-cron-lock';

/**
 * OFAC Recent Actions (Treasury's own dated notices) into ofac_actions, for the Sanctions page and
 * Sonar's sanctions research.
 *
 * The listing (https://ofac.treasury.gov/recent-actions) is read first. Since Dec 17 2026 it is
 * filled in by the browser and arrives without its notices, so the notices are then read from their
 * own pages: each has an address made of its date (/recent-actions/20261230, a second one of the
 * same day _33). A day without a notice answers 404 and is not an error. Every run looks back from
 * the newest notice stored, by at least LOOK_BACK days, so a missed run or a late notice is filled
 * in later. Requests are spaced and few.
 *
 * A known notice is read again as a check. If it no longer reads, the pages have changed: the run
 * fails and writes nothing.
 *   GET /api/cron/ingest-ofac-actions[?from=YYYY-MM-DD]
 * Auth: CRON_SECRET as a Bearer header only (cronRoute).
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

const LISTING = 'https://ofac.treasury.gov/recent-actions';
const PAGES = 3;
const LOOK_BACK = 12;
const PAUSE_MS = 400;
const BUDGET_MS = 90_000;
const HEADERS = {
  'User-Agent': 'EzanaFinance/1.0 (+https://ezana.world)',
  Accept: 'text/html',
};
const pause = (ms) =>
  new Promise((r) => {
    setTimeout(r, ms);
  });
const iso = (t) => new Date(t).toISOString().slice(0, 10);

const get = (url) =>
  fetch(url, {
    headers: HEADERS,
    cache: 'no-store',
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });

async function fromListing(found) {
  for (let n = 0; n < PAGES; n += 1) {
    // eslint-disable-next-line no-await-in-loop
    const res = await get(n ? `${LISTING}?page=${n}` : LISTING);
    if (!res.ok) return;
    // eslint-disable-next-line no-await-in-loop
    const items = parseRecentActions(await res.text());
    if (!items.length) return;
    for (const it of items) if (!found.has(it.id)) found.set(it.id, it);
  }
}

/** @returns {Promise<object|null>} the notice, or null on a day without one */
async function readNotice(id) {
  const res = await get(`${LISTING}/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${id}`);
  return parseActionPage(await res.text(), id);
}

async function handler(request) {
  const started = Date.now();
  const admin = getAdminClient();
  const errors = [];
  const found = new Map();
  await fromListing(found).catch((e) => errors.push(`listing: ${e?.message || e}`));
  const listed = found.size;
  if (!listed) {
    const { data: newest, error } = await admin
      .from('ofac_actions')
      .select('id, action_date')
      .order('action_date', { ascending: false })
      .limit(1);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    const known = newest?.[0];
    if (known) {
      const again = await readNotice(known.id).catch(() => null);
      if (!again)
        return NextResponse.json(
          {
            ok: false,
            error: `the notice of ${known.action_date} no longer reads; its page may have changed`,
          },
          { status: 502 },
        );
      found.set(again.id, again);
    }
    const asked = new URL(request.url).searchParams.get('from');
    const back = iso(Date.now() - LOOK_BACK * 864e5);
    const from = /^\d{4}-\d{2}-\d{2}$/.test(asked || '')
      ? asked
      : [known?.action_date, back].filter(Boolean).sort()[0];
    for (const day of actionIds(from, iso(Date.now()))) {
      for (const id of [day, `${day}_33`]) {
        if (found.has(id)) continue;
        if (Date.now() - started > BUDGET_MS) {
          errors.push(`stopped before ${day}: the rest is read next run`);
          break;
        }
        try {
          // eslint-disable-next-line no-await-in-loop
          const it = await readNotice(id);
          if (it) found.set(it.id, it);
        } catch (e) {
          errors.push(String(e?.message || e));
        }
        // eslint-disable-next-line no-await-in-loop
        await pause(PAUSE_MS);
      }
    }
  }
  const stamp = new Date().toISOString();
  const rows = [...found.values()].map((a) => ({
    id: a.id,
    action_date: a.date,
    title: a.title,
    url: a.url,
    kinds: a.kinds,
    program_hints: a.programHints,
    synced_at: stamp,
  }));
  const { error } = await admin.from('ofac_actions').upsert(rows, { onConflict: 'id' });
  if (error) {
    return NextResponse.json({ ok: false, error: `upsert: ${error.message}` }, { status: 500 });
  }
  revalidateTag('sanctions');
  return NextResponse.json({
    ok: true,
    rowsRead: rows.length,
    written: rows.length,
    validation: listed
      ? `${rows.length} notices from the listing`
      : `${rows.length} notices from their own pages`,
    errors,
  });
}

/* cronRoute logs every run to ingest_runs (started, then finished from this
   route's own JSON body) under the source name the Sanctions page reads. */
export const GET = cronRoute('ofac-actions', handler, { ttlSeconds: 120 });
