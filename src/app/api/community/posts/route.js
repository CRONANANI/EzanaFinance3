import { articleHeaderImage } from '@/lib/echo/article-header';
import { NextResponse } from 'next/server';
import { requireUser, getCurrentUser, getUserClient, getLazyAdminClient } from '@/lib/supabase';
import { awardXP } from '@/lib/rewards';
import { sanitizeInput } from '@/lib/sanitize';
import { withDemoPosts } from '@/lib/community/demo-data';
import { ALLOWED_POST_TYPES } from '@/lib/post-types';
import { insertNotificationAndPush } from '@/lib/push/fanout';
import { visibleTo, isBlockedPair } from '@/lib/moderation/blocks';
import { communityTermsGate } from '@/lib/moderation/terms';
import { councilMemberPostingRefusal } from '@/lib/community/council-member-gate';

import { validateTitle, normalizeTopic } from '@/lib/community/redesign';
import { V3_POST_TYPES, canUseType, isTypeRejected, isMissingSchema } from '@/lib/community/v3';
import { hasCapability } from '@/lib/admin/identity';
import { isActivePartner } from '@/lib/partner-access';
import { isPublishable } from '@/lib/sonar/data-scope';
import { shareIsLive } from '@/lib/sonar/workspace';

/* Community v3 (Nov 23, 2026): what a post may link to, built here from the
   source after an ownership and sharing check. Never the private object. */
async function buildAttachment(admin, user, type, raw) {
  const a = raw && typeof raw === 'object' ? raw : {};
  if (type === 'sonar_share') {
    const id = typeof a.saved_id === 'string' ? a.saved_id : '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: 'Choose a Sonar report to share.' };
    const { data: r } = await admin
      .from('sonar_saved_research')
      .select('id, user_id, run_id, share_token, shared_at, public_page')
      .eq('id', id)
      .maybeSingle();
    if (!r || r.user_id !== user.id) return { error: 'That Sonar report was not found.' };
    if (!r.share_token || !shareIsLive(r.shared_at))
      return {
        error: 'Make the report public by link in Sonar first (Share), then share it here.',
      };
    /* The words are the approved public page's (lib/sonar/publication.js), never from the saved copy, which the reader can write. */
    const { data: run } = await admin
      .from('sonar_research_runs')
      .select('user_id, org_id, attachment_name, subject, depth, report')
      .eq('id', r.run_id)
      .maybeSingle();
    if (!isPublishable(run, user.id))
      return { error: 'Only research made in Personal from public data can be shared here.' };
    let shown = null;
    try {
      shown = JSON.parse(r.public_page).content;
    } catch {
      /* no approved page: nothing to post */
    }
    if (!shown?.headline) return { error: 'Share the report by link in Sonar again first.' };
    return {
      attachment: {
        kind: 'sonar',
        url: `/sonar/shared/${encodeURIComponent(r.share_token)}`,
        title: String(shown.headline).slice(0, 200),
        question: String(shown.question || '').slice(0, 300),
        subject: run.subject?.label ? String(run.subject.label).slice(0, 120) : null,
        ticker:
          run.subject?.kind === 'company' && run.subject.id
            ? String(run.subject.id).toUpperCase().slice(0, 12)
            : null,
        depth: run.depth ? String(run.depth).slice(0, 20) : null,
      },
    };
  }
  if (type === 'echo_discussion') {
    const slug = typeof a.slug === 'string' ? a.slug.trim().toLowerCase() : '';
    if (!/^[a-z0-9][a-z0-9-]{1,160}$/.test(slug)) return { error: 'Choose an Echo article.' };
    const { data: art } = await admin
      .from('echo_articles')
      .select(
        'article_slug, article_title, article_excerpt, hero_image, cover_image_url, read_time_minutes, article_status',
      )
      .eq('article_slug', slug)
      .eq('article_status', 'published')
      .maybeSingle();
    if (!art) return { error: 'That Echo article was not found.' };
    /* The picture the article itself shows, or none: never a path with no file behind it. */
    const img = articleHeaderImage({
      slug: art.article_slug,
      heroImage: art.hero_image,
      coverImage: art.cover_image_url,
    })?.src;
    return {
      attachment: {
        kind: 'echo',
        url: `/ezana-echo/${art.article_slug}`,
        title: String(art.article_title || '').slice(0, 200),
        excerpt: String(art.article_excerpt || '').slice(0, 300),
        image: typeof img === 'string' && img.startsWith('/') ? img : null,
        read_minutes: Number(art.read_time_minutes) || null,
      },
    };
  }
  return { attachment: null };
}

export const dynamic = 'force-dynamic';

const admin = getLazyAdminClient();

const LIMIT = 20;

// Posted images must come from our own Supabase Storage (the composer uploads to
// the `community-images` bucket and stores its public URL). Restricting to the
// project host blocks arbitrary external URLs that could be used as tracking
// pixels or to serve offensive content to other members. Additional trusted
// image hosts can be added via the ALLOWED_IMAGE_HOSTS env (comma-separated).
function allowedImageHosts() {
  const hosts = new Set();
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
      hosts.add(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host.toLowerCase());
    }
  } catch {
    /* ignore malformed env */
  }
  for (const h of (process.env.ALLOWED_IMAGE_HOSTS || '').split(',')) {
    const host = h.trim().toLowerCase();
    if (host) hosts.add(host);
  }
  return hosts;
}

function sanitizeImageUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  return allowedImageHosts().has(url.host.toLowerCase()) ? url.toString() : null;
}

function mapAuthor(prof, viewerId) {
  if (!prof) return null;
  const settings = prof.user_settings || {};
  const isPublic = settings.privacy_show_profile !== false;
  const isOwner = viewerId && prof.id === viewerId;
  if (!isPublic && !isOwner) {
    return {
      id: prof.id,
      display_name: 'Member',
      bio: '',
      avatar_url: '',
    };
  }
  return {
    id: prof.id,
    username: prof.username || '',
    display_name: settings.display_name || '',
    bio: settings.bio || '',
    avatar_url: settings.avatar_url || '',
    isPartner: !!prof.is_partner,
    partnerType: prof.partner_type || null,
    creatorTier: prof.creator_tier || (prof.is_partner ? 'creator' : null),
  };
}

/* ── Quote posts (QA RET-16) ──────────────────────────────────────────
   `community_posts.quoted_post_id` arrives with migration 20261026131000.
   Until it is applied, PostgREST answers 42703 (select) / PGRST204 (insert)
   for the column; both paths fall back to the pre-migration shape so the
   feed and posting keep working. */
const QUOTE_EXCERPT_LEN = 200;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingColumnError(error, column) {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') {
    return !column || String(error.message || '').includes(column);
  }
  return false;
}

/* Run a select with `quoted_post_id`, retrying without it when the column
   does not exist yet. `run(cols)` returns the supabase-js result. */
async function selectWithQuote(run, cols) {
  const res = await run(`${cols}, quoted_post_id`);
  if (isMissingColumnError(res.error, 'quoted_post_id')) return run(cols);
  return res;
}

/* Embed { id, author, excerpt, created_at } for each post's quoted post, or
   null when the quoted post is gone, hidden, or across a block. */
async function attachQuotedPosts(viewerId, posts, profileMap) {
  const ids = [...new Set(posts.map((p) => p.quoted_post_id).filter(Boolean))];
  if (!ids.length) return posts.map((p) => ({ ...p, quotedPost: null }));
  const { data: rows, error } = await admin
    .from('community_posts')
    .select('id, user_id, content, created_at, moderation_hidden_at')
    .in('id', ids);
  if (error) {
    console.error('[community posts] quoted posts', error.message);
    return posts.map((p) => ({ ...p, quotedPost: null }));
  }
  const visible = await visibleTo(admin, viewerId, rows || []);
  const missingAuthors = [...new Set(visible.map((r) => r.user_id))].filter(
    (id) => !profileMap[id],
  );
  let extra = {};
  if (missingAuthors.length) {
    const { data: profs } = await admin
      .from('profiles')
      .select('id, username, user_settings, is_partner, partner_type, creator_tier')
      .in('id', missingAuthors);
    extra = Object.fromEntries((profs || []).map((pr) => [pr.id, pr]));
  }
  const byId = new Map(
    visible.map((r) => {
      const text = String(r.content || '');
      return [
        r.id,
        {
          id: r.id,
          author: mapAuthor(profileMap[r.user_id] || extra[r.user_id], viewerId),
          excerpt: text.length > QUOTE_EXCERPT_LEN ? `${text.slice(0, QUOTE_EXCERPT_LEN)}…` : text,
          created_at: r.created_at,
        },
      ];
    }),
  );
  return posts.map((p) => ({
    ...p,
    quotedPost: p.quoted_post_id ? byId.get(p.quoted_post_id) || null : null,
  }));
}

function engagementScore(p) {
  return (p.likes_count || 0) + (p.comments_count || 0) + (p.reposts_count || 0);
}

const SKILL_RANK = { Novice: 0, Apprentice: 1, Journeyman: 2, Master: 3, Oracle: 4 };

async function applySkillFilter(list, minSkillRaw) {
  if (!minSkillRaw || minSkillRaw === 'All') return list;

  const normalized = String(minSkillRaw).replace('+', '').replace(' only', '').trim();
  const minRank = SKILL_RANK[normalized] ?? 0;
  const oracleOnly =
    String(minSkillRaw).toLowerCase().includes('oracle only') ||
    (normalized === 'Oracle' && String(minSkillRaw).toLowerCase().includes('only'));

  const userIds = [...new Set(list.map((p) => p.user_id))];
  if (!userIds.length) return list;

  const { data: profiles } = await admin
    .from('profiles')
    .select('id, user_settings')
    .in('id', userIds);

  const userRank = new Map();
  for (const prof of profiles || []) {
    const tier = prof.user_settings?.skill_tier || prof.user_settings?.skill_rating || 'Novice';
    userRank.set(prof.id, SKILL_RANK[tier] ?? 0);
  }

  return list.filter((p) => {
    const rank = userRank.get(p.user_id) ?? 0;
    if (oracleOnly) return rank === SKILL_RANK.Oracle;
    return rank >= minRank;
  });
}

async function fetchConvictionAvgs(postIds) {
  if (!postIds.length) return {};
  const { data: convictions } = await admin
    .from('post_convictions')
    .select('post_id, conviction_pct')
    .in('post_id', postIds);

  const map = {};
  for (const c of convictions || []) {
    map[c.post_id] = map[c.post_id] || [];
    map[c.post_id].push(Number(c.conviction_pct));
  }
  const avgs = {};
  for (const [id, arr] of Object.entries(map)) {
    avgs[id] = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
  }
  return avgs;
}

async function buildEnrichedResponse(supabase, user, rawList) {
  /* Moderation-hidden posts and posts across a block never reach the feed. */
  const list = await visibleTo(admin, user?.id, rawList);
  const userIds = [...new Set(list.map((p) => p.user_id))];

  let profileMap = {};
  let tierMap = {};
  if (userIds.length > 0) {
    const [{ data: profs }, { data: eloRows }] = await Promise.all([
      admin
        .from('profiles')
        .select('id, username, user_settings, is_partner, partner_type, creator_tier')
        .in('id', userIds),
      admin.from('user_elo').select('user_id, tier').in('user_id', userIds),
    ]);
    profileMap = Object.fromEntries((profs || []).map((p) => [p.id, p]));
    tierMap = Object.fromEntries((eloRows || []).map((r) => [r.user_id, r.tier]));
  }

  const postIds = list.map((p) => p.id);

  let likedSet = new Set();
  let savedSet = new Set();
  let votedMap = {};
  if (user && postIds.length > 0) {
    /* Likes, saves and poll votes are three independent reads over the same
       post ids: one round trip instead of three. */
    const [{ data: likes }, { data: saves }, { data: votes }] = await Promise.all([
      supabase.from('post_likes').select('post_id').eq('user_id', user.id).in('post_id', postIds),
      supabase.from('post_saves').select('post_id').eq('user_id', user.id).in('post_id', postIds),
      supabase
        .from('poll_votes')
        .select('post_id, option_id')
        .eq('user_id', user.id)
        .in('post_id', postIds),
    ]);
    likedSet = new Set((likes || []).map((l) => l.post_id));
    savedSet = new Set((saves || []).map((s) => s.post_id));
    votedMap = Object.fromEntries((votes || []).map((v) => [v.post_id, v.option_id]));
  }

  const withQuotes = await attachQuotedPosts(user?.id, list, profileMap);
  const enrichedPosts = withQuotes.map((post) => ({
    ...post,
    author: {
      ...(mapAuthor(profileMap[post.user_id], user?.id) || {}),
      tier: tierMap[post.user_id] || 'novice',
    },
    liked_by_me: likedSet.has(post.id),
    saved_by_me: savedSet.has(post.id),
    my_vote: votedMap[post.id] ?? null,
  }));

  return NextResponse.json({ posts: withDemoPosts(user, enrichedPosts) });
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawTab = (searchParams.get('tab') || searchParams.get('type') || 'recent').toLowerCase();
    const tab = rawTab === 'latest' ? 'recent' : rawTab;
    const minSkill = searchParams.get('skill_min') || searchParams.get('min_skill');
    const page = Math.max(0, parseInt(searchParams.get('page') || '0', 10));

    const supabase = getUserClient();
    const user = await getCurrentUser(request);

    const from = page * LIMIT;
    const to = from + LIMIT - 1;

    const selectCols =
      'id, user_id, content, mentioned_ticker, image_url, poll_data, ticker_embed, post_type, disclosure, likes_count, comments_count, reposts_count, created_at, moderation_hidden_at';

    if (tab === 'signal') {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data: batch, error } = await selectWithQuote(
        (cols) =>
          supabase
            .from('community_posts')
            .select(cols)
            .gt('created_at', sevenDaysAgo)
            .is('parent_post_id', null)
            .limit(200),
        selectCols,
      );

      if (error) {
        console.error('Fetch signal posts error:', error);
        return NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      const ids = (batch || []).map((p) => p.id);
      const convAvgs = await fetchConvictionAvgs(ids);
      const ranked = [...(batch || [])]
        .map((p) => {
          const conv = convAvgs[p.id] ?? 0;
          const engagement = engagementScore(p);
          return { ...p, signal_score: conv * 0.6 + engagement * 0.4 };
        })
        .sort((a, b) => b.signal_score - a.signal_score);

      const list = ranked.slice(from, from + LIMIT);
      const filtered = await applySkillFilter(list, minSkill);
      return await buildEnrichedResponse(supabase, user, filtered);
    }

    if (tab === 'legendary') {
      const { data: legendaryProfiles } = await admin
        .from('profiles')
        .select('id')
        .filter('user_settings->>is_legendary', 'eq', 'true')
        .limit(50);

      const ids = (legendaryProfiles || []).map((p) => p.id);
      if (!ids.length) {
        return NextResponse.json({ posts: withDemoPosts(user, []) });
      }

      const { data: posts, error } = await selectWithQuote(
        (cols) =>
          supabase
            .from('community_posts')
            .select(cols)
            .in('user_id', ids)
            .is('parent_post_id', null)
            .order('created_at', { ascending: false })
            .range(from, to),
        selectCols,
      );

      if (error) {
        console.error('Fetch legendary posts error:', error);
        return NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      const filtered = await applySkillFilter(posts || [], minSkill);
      return await buildEnrichedResponse(supabase, user, filtered);
    }

    if (tab === 'discussions') {
      const { data: posts, error } = await selectWithQuote(
        (cols) =>
          supabase
            .from('community_posts')
            .select(cols)
            .is('parent_post_id', null)
            .ilike('content', '%#discussion%')
            .order('created_at', { ascending: false })
            .range(from, to),
        selectCols,
      );

      if (error) {
        console.error('Fetch discussions error:', error);
        return NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      const filtered = await applySkillFilter(posts || [], minSkill);
      return await buildEnrichedResponse(supabase, user, filtered);
    }

    /** Popular / trending: sort by likes + comments + reposts (batched then sliced) */
    if (tab === 'trending' || tab === 'popular') {
      const { data: batch, error } = await selectWithQuote(
        (cols) =>
          supabase.from('community_posts').select(cols).is('parent_post_id', null).limit(500),
        selectCols,
      );

      if (error) {
        console.error('Fetch posts error:', error);
        return NextResponse.json({ error: 'Server error' }, { status: 500 });
      }

      const sorted = [...(batch || [])].sort((a, b) => engagementScore(b) - engagementScore(a));
      const list = sorted.slice(from, from + LIMIT);
      const filtered = await applySkillFilter(list, minSkill);
      return await buildEnrichedResponse(supabase, user, filtered);
    }

    /* Filters are collected and applied per attempt so the quoted_post_id
       fallback can rebuild the query (QA RET-16). */
    const filters = [];

    if (tab === 'following' && user) {
      const { data: followingRows } = await supabase
        .from('user_follows')
        .select('following_id')
        .eq('follower_id', user.id);
      const followingIds = followingRows?.map((f) => f.following_id) || [];
      if (followingIds.length === 0) {
        return NextResponse.json({
          posts: withDemoPosts(user, []),
          message: 'Follow users to see their posts',
        });
      }
      const authorIds = [...new Set([...followingIds, user.id])];
      filters.push((q) => q.in('user_id', authorIds));
    } else if (tab === 'friends' && user) {
      const [{ data: outRows }, { data: inRows }] = await Promise.all([
        supabase.from('user_follows').select('following_id').eq('follower_id', user.id),
        supabase.from('user_follows').select('follower_id').eq('following_id', user.id),
      ]);
      const followingSet = new Set((outRows || []).map((r) => r.following_id));
      const followerSet = new Set((inRows || []).map((r) => r.follower_id));
      const mutualIds = [...followingSet].filter((id) => followerSet.has(id));
      if (mutualIds.length === 0) {
        return NextResponse.json({
          posts: withDemoPosts(user, []),
          message: 'No posts from friends yet',
        });
      }
      const authorIds = [...new Set([...mutualIds, user.id])];
      filters.push((q) => q.in('user_id', authorIds));
    } else if (tab === 'friends' && !user) {
      return NextResponse.json({ posts: [], message: "Sign in to see friends' posts" });
    } else if (tab === 'my-posts' && user) {
      filters.push((q) => q.eq('user_id', user.id));
    } else if (tab === 'my-posts' && !user) {
      return NextResponse.json({ posts: [], message: 'Sign in to see your posts' });
    } else if (tab === 'following' && !user) {
      return NextResponse.json({
        posts: [],
        message: 'Sign in to see posts from people you follow',
      });
    }

    const { data: posts, error } = await selectWithQuote((cols) => {
      let q = supabase.from('community_posts').select(cols).is('parent_post_id', null);
      for (const f of filters) q = f(q);
      return q.order('created_at', { ascending: false }).range(from, to);
    }, selectCols);

    if (error) {
      console.error('Fetch posts error:', error);
      return NextResponse.json({ error: 'Server error' }, { status: 500 });
    }

    const list = posts || [];
    const filtered = await applySkillFilter(list, minSkill);
    return await buildEnrichedResponse(supabase, user, filtered);
  } catch (error) {
    console.error('GET posts:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const content = sanitizeInput(typeof body.content === 'string' ? body.content : '');
    const mentioned_ticker = body.mentioned_ticker
      ? String(body.mentioned_ticker).slice(0, 8)
      : null;
    const parent_post_id =
      typeof body.parent_post_id === 'string' && body.parent_post_id.length > 0
        ? body.parent_post_id
        : null;

    const image_url = sanitizeImageUrl(body.image_url);

    let poll_data = null;
    if (body.poll_data && typeof body.poll_data === 'object') {
      const q = sanitizeInput(String(body.poll_data.question || '').trim());
      const opts = Array.isArray(body.poll_data.options) ? body.poll_data.options : [];
      if (q && opts.length >= 2 && opts.length <= 6) {
        poll_data = {
          question: q.slice(0, 200),
          options: opts.slice(0, 6).map((o, i) => ({
            id: `opt_${i}`,
            label: sanitizeInput(String(o.label || o).slice(0, 100)),
            votes: 0,
          })),
          total_votes: 0,
          ends_at: null,
        };
      }
    }

    let ticker_embed = null;
    if (body.ticker_embed && typeof body.ticker_embed === 'object') {
      const period = ['1D', '1W', '1M', '3M', '1Y'].includes(body.ticker_embed.period)
        ? body.ticker_embed.period
        : '1M';
      const symbols = [];
      if (Array.isArray(body.ticker_embed.symbols)) {
        for (const s of body.ticker_embed.symbols.slice(0, 3)) {
          const sym = String(s?.symbol || '')
            .toUpperCase()
            .trim();
          if (!sym) continue;
          const hp =
            typeof s.highlight_price === 'number' && Number.isFinite(s.highlight_price)
              ? s.highlight_price
              : null;
          symbols.push({ symbol: sym, highlight_price: hp });
        }
      } else if (body.ticker_embed.symbol) {
        const sym = String(body.ticker_embed.symbol).toUpperCase().trim();
        const hp =
          typeof body.ticker_embed.highlight_price === 'number' &&
          Number.isFinite(body.ticker_embed.highlight_price)
            ? body.ticker_embed.highlight_price
            : null;
        if (sym) symbols.push({ symbol: sym, highlight_price: hp });
      }
      if (symbols.length) {
        ticker_embed = { period, symbols };
      }
    }

    const isComment = !!parent_post_id;
    /* v3: a Sonar share or an Echo discussion may go without body text. */
    const linksSomething =
      !isComment &&
      ['sonar_share', 'echo_discussion'].includes(body.post_type) &&
      body.attachment &&
      typeof body.attachment === 'object';
    const hasAttachment = !!(image_url || poll_data || ticker_embed || linksSomething);
    if (isComment && !content.trim()) {
      return NextResponse.json({ error: 'Post content is required' }, { status: 400 });
    }
    if (!isComment && !content.trim() && !hasAttachment) {
      return NextResponse.json({ error: 'Post content is required' }, { status: 400 });
    }

    /* Nov 2026 (Community redesign): every top-level post carries a title
       (3 to 160 characters) and a topic from community_topics. Replies don't. */
    let title = null;
    let topic_slug = null;
    if (!isComment) {
      /* v3: a plain discussion or a share may go untitled (the feed falls
         back to the first line); every research type needs a title. */
      const rawTitle = sanitizeInput(typeof body.title === 'string' ? body.title : '').trim();
      const titleOptional = [
        undefined,
        null,
        'discussion',
        'sonar_share',
        'echo_discussion',
      ].includes(body.post_type);
      if (rawTitle || !titleOptional) {
        const t = validateTitle(rawTitle);
        if (!t.ok) return NextResponse.json({ error: t.error }, { status: 400 });
        title = t.value;
      }
      topic_slug = normalizeTopic(body.topic_slug ?? body.topic);
      if (!topic_slug) {
        return NextResponse.json({ error: 'Choose a topic for your post.' }, { status: 400 });
      }
      const { data: topicRow } = await admin
        .from('community_topics')
        .select('slug')
        .eq('slug', topic_slug)
        .eq('is_active', true)
        .maybeSingle();
      if (!topicRow) {
        return NextResponse.json({ error: 'Choose a topic for your post.' }, { status: 400 });
      }
    }

    /* Nov 23, 2026: research posts need room (a thesis has six sections). */
    const maxLen = isComment ? 500 : 4000;
    if (content.length > maxLen) {
      return NextResponse.json(
        {
          error: isComment
            ? `Comment must be under ${maxLen} characters`
            : `Post must be under ${maxLen} characters`,
        },
        { status: 400 },
      );
    }

    const quoted_post_id =
      !isComment && typeof body.quoted_post_id === 'string' && body.quoted_post_id
        ? body.quoted_post_id
        : null;
    if (quoted_post_id && !UUID_RE.test(quoted_post_id)) {
      return NextResponse.json({ error: 'Quoted post not found' }, { status: 400 });
    }

    let parentPostForNotif = null;
    if (isComment) {
      const { data: parent, error: pErr } = await admin
        .from('community_posts')
        .select('id, parent_post_id, user_id')
        .eq('id', parent_post_id)
        .maybeSingle();
      if (pErr || !parent || parent.parent_post_id != null) {
        return NextResponse.json({ error: 'Parent post not found' }, { status: 400 });
      }
      parentPostForNotif = parent;
    }

    const { user, client: supabase } = await requireUser(request);

    const termsGate = await communityTermsGate(admin, user.id);
    if (termsGate) return termsGate;
    /* Council members post in their council community, never in public. */
    const councilRefusal = await councilMemberPostingRefusal(supabase, user.id);
    if (councilRefusal) {
      return NextResponse.json({ error: councilRefusal.error }, { status: councilRefusal.status });
    }
    if (parentPostForNotif && (await isBlockedPair(admin, user.id, parentPostForNotif.user_id))) {
      return NextResponse.json({ error: 'You cannot reply to this post.' }, { status: 403 });
    }

    /* The quoted post must exist and be visible to the poster (not
       moderation-hidden, not across a block). */
    if (quoted_post_id) {
      const { data: quoted, error: qErr } = await admin
        .from('community_posts')
        .select('id, user_id, moderation_hidden_at')
        .eq('id', quoted_post_id)
        .maybeSingle();
      const visibleQuoted = quoted && !qErr ? await visibleTo(admin, user.id, [quoted]) : [];
      if (!visibleQuoted.length) {
        return NextResponse.json({ error: 'Quoted post not found' }, { status: 400 });
      }
    }

    // Partner-only post formats (Analyst Take / Trade Idea / Market Brief).
    // Gated server-side: only a partner's top-level post may carry a post_type,
    // and a disclosure is only stored alongside a valid type.
    /* Nov 23, 2026 (Community v3): research types for every member,
       product and announcement for admins, both checked here; a plain
       discussion is stored without a type. A Sonar share or an Echo
       discussion carries a safe attachment built from its source. */
    let post_type = null;
    let disclosure = null;
    let attachment = null;
    const requestedType = typeof body.post_type === 'string' ? body.post_type : null;
    if (!isComment && requestedType && V3_POST_TYPES.includes(requestedType)) {
      const [partner, publisher] = await Promise.all([
        isActivePartner(admin, user),
        hasCapability(user, 'content.manage'),
      ]);
      const who = { partner, admin: publisher };
      if (!canUseType(requestedType, who)) {
        return NextResponse.json(
          { error: "That post type isn't available on your account." },
          { status: 403 },
        );
      }
      post_type = requestedType === 'discussion' ? null : requestedType;
      if (
        ALLOWED_POST_TYPES.includes(requestedType) &&
        typeof body.disclosure === 'string' &&
        body.disclosure.trim()
      ) {
        disclosure = sanitizeInput(body.disclosure.trim()).slice(0, 200);
      }
      const built = await buildAttachment(admin, user, requestedType, body.attachment);
      if (built.error) return NextResponse.json({ error: built.error }, { status: 400 });
      attachment = built.attachment;
    }

    const insertRow = {
      user_id: user.id,
      content: content.trim(),
      mentioned_ticker: isComment ? null : mentioned_ticker || null,
      parent_post_id: parent_post_id || null,
      image_url: isComment ? null : image_url,
      poll_data: isComment ? null : poll_data,
      ticker_embed: isComment ? null : ticker_embed,
      post_type,
      disclosure,
      ...(attachment ? { attachment } : {}),
      ...(isComment ? {} : { title, topic_slug }),
    };
    const returnCols =
      'id, user_id, content, mentioned_ticker, image_url, poll_data, ticker_embed, post_type, disclosure, likes_count, comments_count, reposts_count, created_at, parent_post_id, title, topic_slug';
    let { data: post, error } = await supabase
      .from('community_posts')
      .insert(quoted_post_id ? { ...insertRow, quoted_post_id } : insertRow)
      .select(quoted_post_id ? `${returnCols}, quoted_post_id` : returnCols)
      .single();
    if (quoted_post_id && isMissingColumnError(error, 'quoted_post_id')) {
      /* Migration 20261026131000 not applied yet: keep the post, drop the quote. */
      console.warn('[community posts] quoted_post_id column missing; posting without the quote');
      ({ data: post, error } = await supabase
        .from('community_posts')
        .insert(insertRow)
        .select(returnCols)
        .single());
    }

    if (error && (isTypeRejected(error) || (attachment && isMissingSchema(error)))) {
      /* The Community v3 migration is not applied yet: keep the post as a
         plain discussion, with the attachment's link written into the body
         so nothing the member chose is lost. */
      console.warn('[community posts] v3 types not in the database yet; posting as a discussion');
      const fallback = { ...insertRow, post_type: null };
      delete fallback.attachment;
      if (attachment?.url)
        fallback.content =
          `${fallback.content}\n\n[${attachment.title || 'Linked research'}](${attachment.url})`.slice(
            0,
            4000,
          );
      ({ data: post, error } = await supabase
        .from('community_posts')
        .insert(fallback)
        .select(returnCols)
        .single());
    }

    if (error) {
      console.error('Insert post error:', error);
      return NextResponse.json({ error: 'Server error' }, { status: 500 });
    }

    try {
      if (isComment) {
        await awardXP(
          user.id,
          10,
          'Commented on a community post',
          'community',
          `comment:${post.id}`,
        );
      } else {
        await awardXP(user.id, 15, 'Made a community post', 'community', `post:${post.id}`);
      }
    } catch (e) {
      console.error('posts POST: awardXP', e);
    }

    if (isComment && parentPostForNotif?.user_id && parentPostForNotif.user_id !== user.id) {
      // ── Notify parent post author of comment ──
      try {
        const { data: authorPref } = await admin
          .from('user_interest_profiles')
          .select('notification_prefs')
          .eq('user_id', parentPostForNotif.user_id)
          .maybeSingle();
        const prefs = authorPref?.notification_prefs || {};
        if (prefs.community_interactions !== false) {
          let commenterName = 'Someone';
          const { data: cProfile } = await admin
            .from('profiles')
            .select('full_name, user_settings')
            .eq('id', user.id)
            .maybeSingle();
          if (cProfile) {
            commenterName =
              (cProfile.full_name || cProfile.user_settings?.display_name || '').trim() ||
              'Someone';
          }

          const commentContent = content.trim();
          await insertNotificationAndPush(admin, {
            user_id: parentPostForNotif.user_id,
            type: 'community',
            title: `${commenterName} commented on your post`,
            content: `${commentContent.slice(0, 80)}${commentContent.length > 80 ? '…' : ''}`,
          });
        }
      } catch (notifErr) {
        console.error('[comment] notification insert:', notifErr);
      }
    }

    const { data: prof } = await admin
      .from('profiles')
      .select('id, username, user_settings, is_partner, partner_type, creator_tier')
      .eq('id', user.id)
      .maybeSingle();

    const { data: eloRow } = await admin
      .from('user_elo')
      .select('tier')
      .eq('user_id', user.id)
      .maybeSingle();

    const [postWithQuote] = await attachQuotedPosts(user.id, [post], {
      [user.id]: prof,
    });

    return NextResponse.json({
      post: {
        ...postWithQuote,
        author: {
          ...(mapAuthor(prof, user.id) || {}),
          tier: eloRow?.tier || 'novice',
        },
        liked_by_me: false,
        saved_by_me: false,
        my_vote: null,
      },
    });
  } catch (error) {
    if (error?.status === 401) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('POST posts:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const body = await request.json();
    const post_id = typeof body.post_id === 'string' ? body.post_id : null;
    const option_id = typeof body.option_id === 'string' ? body.option_id : null;

    if (!post_id || !option_id) {
      return NextResponse.json({ error: 'post_id and option_id required' }, { status: 400 });
    }

    const { user } = await requireUser(request);

    const { data: row } = await admin
      .from('community_posts')
      .select('poll_data')
      .eq('id', post_id)
      .maybeSingle();

    if (!row?.poll_data) {
      return NextResponse.json({ error: 'Post has no poll' }, { status: 400 });
    }
    /* Validate the option BEFORE touching the existing vote (QA RET-19): an
       invalid option used to delete the caller's vote and then 400. */
    if (!(row.poll_data.options || []).some((o) => o?.id === option_id)) {
      return NextResponse.json({ error: 'Invalid option' }, { status: 400 });
    }

    const { data: existingVote } = await admin
      .from('poll_votes')
      .select('option_id')
      .eq('post_id', post_id)
      .eq('user_id', user.id)
      .maybeSingle();

    const pd = {
      ...row.poll_data,
      options: (row.poll_data.options || []).map((o) => ({ ...o })),
    };

    if (existingVote) {
      const oldOpt = pd.options.find((o) => o.id === existingVote.option_id);
      if (oldOpt) oldOpt.votes = Math.max(0, (oldOpt.votes || 0) - 1);
      pd.total_votes = Math.max(0, (pd.total_votes || 0) - 1);
      const { error: delErr } = await admin
        .from('poll_votes')
        .delete()
        .eq('post_id', post_id)
        .eq('user_id', user.id);
      if (delErr) {
        console.error('poll_votes delete:', delErr);
        return NextResponse.json({ error: 'Could not change your vote' }, { status: 500 });
      }
    }

    const newOpt = pd.options.find((o) => o.id === option_id);
    newOpt.votes = (newOpt.votes || 0) + 1;
    pd.total_votes = (pd.total_votes || 0) + 1;

    const { error: insErr } = await admin
      .from('poll_votes')
      .insert({ post_id, user_id: user.id, option_id });
    if (insErr) {
      console.error('poll_votes insert:', insErr);
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    const { error: updErr } = await admin
      .from('community_posts')
      .update({ poll_data: pd })
      .eq('id', post_id);
    if (updErr) {
      console.error('community_posts poll update:', updErr);
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ poll_data: pd, my_vote: option_id });
  } catch (err) {
    if (err?.status === 401) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    let post_id = searchParams.get('post_id') || searchParams.get('id');

    if (!post_id) {
      const body = await request.json().catch(() => null);
      post_id = body?.post_id || body?.id || null;
    }

    if (!post_id) {
      return NextResponse.json({ error: 'post_id required' }, { status: 400 });
    }

    const { user, client: supabase } = await requireUser(request);

    const { data: row, error: fetchErr } = await supabase
      .from('community_posts')
      .select('id, user_id')
      .eq('id', post_id)
      .maybeSingle();

    if (fetchErr || !row) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    if (row.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { error: delErr } = await supabase
      .from('community_posts')
      .delete()
      .eq('id', post_id)
      .eq('user_id', user.id);

    if (delErr) {
      console.error('Delete post error:', delErr);
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: post_id });
  } catch (error) {
    if (error?.status === 401) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('DELETE posts:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
