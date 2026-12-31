import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import {
  hasCongressKey,
  createRequestBudget,
  listBills,
  getBillActions,
  getBillSubjects,
  getBill,
  getCommitteeMeeting,
  listCommitteeMeetings,
} from '@/lib/congress/client';
import { deriveStage } from '@/lib/congress/stage';
import { estimatePassage } from '@/lib/congress/passage-model';
import { cronRoute } from '@/lib/cron/with-cron-lock';

/**
 * Scheduled incremental ingest of Congress.gov legislative data into Supabase.
 * Bounded per run (request budget << 5,000/hr): a page of recently-updated
 * current-Congress bills + their actions/subjects, plus recent committee
 * meetings. Stage is derived (stage.js) and a structural passage probability is
 * computed (passage-model.js) at write time.
 *
 * Auth: Bearer cron secret, checked by cronRoute. The key
 * (datagovapi) is server-only. No mock rows are ever written.
 *
 *   curl https://ezana.world/api/cron/ingest-congress -H "Authorization: Bearer <cron secret>"
 * Optional: ?congress=119&limit=100  (defaults to current Congress).
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const BILLS_MS = 170_000;
const MEETINGS_MS = 240_000;
const DEFAULT_CONGRESS = 119; // current Congress; override via ?congress=

function partyLetter(p) {
  const s = String(p || '').toUpperCase();
  if (s.startsWith('D')) return 'D';
  if (s.startsWith('R')) return 'R';
  if (s.startsWith('I')) return 'I';
  return null;
}

async function run(request) {
  const started = Date.now();
  if (!hasCongressKey()) {
    return NextResponse.json(
      { ok: false, error: 'Congress.gov key (datagovapi) not configured' },
      { status: 503 },
    );
  }

  const { searchParams } = new URL(request.url);
  const congress = Math.max(1, Number(searchParams.get('congress')) || DEFAULT_CONGRESS);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 60));
  const budget = createRequestBudget(400);
  const admin = getAdminClient();

  let billsUpserted = 0;
  let meetingsUpserted = 0;
  const errors = [];

  // 1 · recently-updated bills (incremental via updateDate sort)
  const billsRes = await listBills({ congress, limit, sort: 'updateDate desc' }, { budget });
  const bills = Array.isArray(billsRes.data?.bills) ? billsRes.data.bills : [];

  const one = async (listed) => {
    let b = listed;
    try {
      const type = String(b.type || '').toLowerCase();
      const number = Number(b.number);
      if (!type || !number) return;
      const id = `${congress}-${type}-${number}`;

      // enrich with actions + subjects (each 1 request, budget-guarded)
      const [billRes, actRes, subjRes] = await Promise.all([
        getBill(congress, type, number, { budget }).catch(() => ({ data: null })),
        getBillActions(congress, type, number, { budget }).catch(() => ({ data: null })),
        getBillSubjects(congress, type, number, { budget }).catch(() => ({ data: null })),
      ]);
      /* The list names a bill. Its sponsor, subject area and introduction are on the bill itself. */
      if (!billRes.data?.bill) {
        /* Saving without them would blank what an earlier run stored. */
        errors.push(`bill ${id}: ${billRes.error || 'details not read'}`);
        return;
      }
      b = { ...listed, ...billRes.data.bill };
      const actions = Array.isArray(actRes.data?.actions) ? actRes.data.actions : [];
      const subjects = Array.isArray(subjRes.data?.subjects?.legislativeSubjects)
        ? subjRes.data.subjects.legislativeSubjects.map((s) => s.name).filter(Boolean)
        : [];

      const sponsor = b.sponsors?.[0] || {};
      const stage = deriveStage({ latestActionText: b.latestAction?.text, actions });
      const record = {
        id,
        congress,
        type,
        number,
        title: b.title || null,
        policy_area: b.policyArea?.name || null,
        latest_action_text: b.latestAction?.text || null,
        latest_action_date: b.latestAction?.actionDate || null,
        sponsor_bioguide: sponsor.bioguideId || null,
        sponsor_party: partyLetter(sponsor.party),
        cosponsor_count: Number(b.cosponsors?.count ?? 0) || 0,
        cosponsor_dem: 0,
        cosponsor_rep: 0,
        cbo_estimate: null,
        introduced_date: b.introducedDate || null,
        update_date: b.updateDate || null,
        stage,
        raw: listed,
        synced_at: new Date().toISOString(),
      };
      const passage = estimatePassage({
        stage,
        cosponsorCount: record.cosponsor_count,
        sponsorParty: record.sponsor_party,
        // majority party of the current Congress is configured in the model;
        // richer features (companion bill, committee report) fill in over time.
      });
      record.model_probability = passage.probability;
      record.model_features = passage.features;

      const { error: upErr } = await admin
        .from('congress_bills')
        .upsert(record, { onConflict: 'id' });
      if (upErr) {
        errors.push(`bill ${id}: ${upErr.message}`);
        return;
      }
      billsUpserted += 1;

      if (subjects.length) {
        await admin.from('congress_bill_subjects').upsert(
          subjects.map((s) => ({ bill_id: id, subject: s })),
          { onConflict: 'bill_id,subject' },
        );
      }
      if (actions.length) {
        await admin.from('congress_bill_actions').upsert(
          actions.slice(0, 60).map((a, seq) => ({
            bill_id: id,
            action_date: a.actionDate || null,
            action_code: a.actionCode || null,
            text: a.text || null,
            seq,
          })),
          { onConflict: 'bill_id,seq' },
        );
      }
    } catch (e) {
      errors.push(e?.message || 'bill error');
    }
  };
  /* Four at a time and never past the time for bills: a run that is cut off leaves the rest to the next. */
  for (let i = 0; i < bills.length && Date.now() - started < BILLS_MS; i += 4)
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(bills.slice(i, i + 4).map(one));

  // 2 · recent committee meetings / hearings
  try {
    const mRes = await listCommitteeMeetings({ congress, limit: 40 }, { budget });
    const listed = Array.isArray(mRes.data?.committeeMeetings) ? mRes.data.committeeMeetings : [];
    /* Meetings stored before their details were read, newest first. */
    const { data: bare } = await admin
      .from('congress_meetings')
      .select('event_id, chamber, raw')
      .is('title', null)
      .order('synced_at', { ascending: false })
      .limit(60);
    const todo = new Map(listed.map((m) => [String(m.eventId || ''), m]));
    for (const r of bare || [])
      if (!todo.has(r.event_id) && r.chamber)
        todo.set(r.event_id, r.raw || { eventId: r.event_id, chamber: r.chamber });
    const queue = [...todo].filter(([id]) => id);
    const detail = async ([eventId, m]) => {
      const got = await getCommitteeMeeting(m.congress || congress, m.chamber, eventId, { budget });
      const d = got.data?.committeeMeeting;
      /* Without its details a meeting is a number. It is not stored as a hearing. */
      if (!d?.title && !d?.date) return;
      const { error } = await admin.from('congress_meetings').upsert(
        {
          event_id: eventId,
          chamber: d.chamber || m.chamber || null,
          committee:
            (d.committees || [])
              .map((c) => c.name)
              .filter(Boolean)
              .join('; ') || null,
          meeting_date: d.date || null,
          title: d.title || null,
          related_bills:
            (d.relatedItems?.bills || []).map((x) => `${x.congress}-${x.type}-${x.number}`) || null,
          document_urls: (d.meetingDocuments || []).map((x) => x.url).filter(Boolean),
          raw: { ...m, type: d.type || null, status: d.meetingStatus || null },
          synced_at: new Date().toISOString(),
        },
        { onConflict: 'event_id' },
      );
      if (error) errors.push(`meeting ${eventId}: ${error.message}`);
      else meetingsUpserted += 1;
    };
    for (let i = 0; i < queue.length && Date.now() - started < MEETINGS_MS; i += 4)
      // eslint-disable-next-line no-await-in-loop
      await Promise.all(
        queue
          .slice(i, i + 4)
          .map((x) => detail(x).catch((e) => errors.push(`meeting ${x[0]}: ${e?.message || e}`))),
      );
  } catch (e) {
    errors.push(`meetings: ${e?.message}`);
  }

  // The dimension hubs summarise this table.
  if (billsUpserted || meetingsUpserted) {
    revalidateTag('hubs');
    revalidateTag('api-v1-capitol');
    revalidateTag('api-v1-cross');
  }

  return NextResponse.json({
    ok: true,
    congress,
    billsUpserted,
    meetingsUpserted,
    requestsUsed: budget.used,
    errors: errors.slice(0, 10),
  });
}

export const GET = cronRoute('ingest-congress', run, { ttlSeconds: 360 });
