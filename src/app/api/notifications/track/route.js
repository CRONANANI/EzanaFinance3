import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase';

import { QUESTION_EVENTS, cleanQuestionEvent } from '@/lib/sonar/companion/question-usefulness';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_EVENT_TYPES = new Set([
  'page_view',
  'ticker_view',
  'search',
  'article_open',
  'article_read',
  'article_save',
  'article_share',
  'keyword_click',
  'article_meta_click',
  'watchlist_add',
  'watchlist_remove',
  'trade_executed',
  'notification_click',
  'notification_dismiss',
  'course_start',
  'course_complete',
  'post_create',
  'post_like',
  'session_start',
  'dwell_time',
  /* Sonar widget (components/sonar/companion/track.js): template ids and page category only. */
  'sonar_launcher_click',
  'sonar_questions_shown',
  'sonar_question_click',
  'sonar_question_started',
  'sonar_question_completed',
  'sonar_question_failed',
  'sonar_question_followup',
  'sonar_question_rated',
  'sonar_questions_off',
]);

export async function POST(request) {
  let user;
  let client;
  try {
    ({ user, client } = await requireUser(request));
  } catch (err) {
    if (err?.status === 401) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    throw err;
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const { event_type, event_data } = body;
  if (!event_type) return NextResponse.json({ ok: false }, { status: 400 });
  if (!ALLOWED_EVENT_TYPES.has(event_type)) {
    return NextResponse.json({ ok: false, error: 'Invalid event_type' }, { status: 400 });
  }

  /* Sonar question events store ids and categories only, whatever was sent. */
  const data = QUESTION_EVENTS.includes(event_type)
    ? cleanQuestionEvent(event_type, event_data)
    : event_data || {};

  const { error } = await client.from('activity_breadcrumbs').insert({
    user_id: user.id,
    event_type,
    event_data: data,
  });

  if (error) {
    console.warn('[notifications/track]', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
