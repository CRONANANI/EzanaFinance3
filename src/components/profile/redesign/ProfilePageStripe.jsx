'use client';

/**
 * A member's profile (/profile/<username>), Dec 30 2026.
 *
 * Top band: who they are, and their achievements beside it, ending on one line. Then two
 * independent columns, the year of activity, and its analytics. Another member's profile also has
 * one line of six figures and their posts in the first column. On your own profile the chart and the holdings read the
 * same snapshot as the Dashboard (usePortfolioSnapshot), so the two pages never disagree. On
 * someone else's you see what they share: identity, rating, posts, shared trades and notes.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/components/AuthProvider';
import { useElo } from '@/hooks/useElo';
import { useAchievements } from '@/hooks/useAchievements';
import { usePortfolioSnapshot } from '@/hooks/usePortfolioSnapshot';
import { usePerformanceComparison } from '@/hooks/usePerformanceComparison';
import { supabase } from '@/lib/supabase-browser';
import { shareLink } from '@/lib/share';
import { enableNativePush } from '@/lib/native-push-client';
import ContentActionsMenu from '@/components/moderation/ContentActionsMenu';
import { ActionButton } from '@/components/ds';
import { EmptyState, Skeleton, cx, k } from '@/components/dashboard/kit';
import { PerformanceCard } from '@/components/dashboard/home/sections';
import { ProfileHeader } from './ProfileHeader';
import { Achievements } from './Achievements';
import { MemberFigures } from './ProfileFigures';
import {
  AboutCard,
  LearningCard,
  NextStepsCard,
  PostsCard,
  RatingCard,
  TopHoldingsCard,
} from './ProfileCards';
import { ProfileTradeNotes } from '../ProfileTradeNotes';
import { ProfileActivity } from './ProfileActivity';
import { mapAchievements, mapProfileUser, nextSteps } from './mappers';
import s from './profile.module.css';
import '@/styles/home-canvas.css';

const CreatorTrackRecord = dynamic(() =>
  import('./CreatorTrackRecord').then((m) => m.CreatorTrackRecord),
);

function OwnProfile({ user, profile, header, side }) {
  const [range, setRange] = useState('1Y');
  const [custom, setCustom] = useState(null);
  const { data, mode, holdingsLoading } = usePortfolioSnapshot();
  const perf = usePerformanceComparison({ mode, range, custom, data, ready: !holdingsLoading });
  const positions = data?.holdings ?? [];
  const achieved = useAchievements({
    positions,
    totalReturnPct: data?.totals.totalReturnPct ?? 0,
  });
  const achievements = useMemo(() => mapAchievements(achieved), [achieved]);
  const steps =
    holdingsLoading || achieved.loading
      ? []
      : nextSteps({
          hasHoldings: positions.length > 0,
          diversification: data?.scores.diversification,
          earned: achieved.earnedCount,
          hasBio: Boolean(profile.bio),
        });
  return (
    <>
      <div className={s.top}>
        {header}
        <Achievements achievements={achievements} loading={achieved.loading} />
      </div>
      <div className={s.main}>
        <div className={s.col}>
          <PerformanceCard
            perf={perf}
            range={range}
            onRange={(r) => {
              setRange(r);
              setCustom(null);
            }}
            custom={custom}
            onCustom={(r) => {
              setCustom(r);
              setRange('CUSTOM');
            }}
            mode={mode}
          />
          <div className={s.pair}>
            <TopHoldingsCard data={data} loading={holdingsLoading} />
            <LearningCard />
          </div>
        </div>
        <div className={s.col}>
          <AboutCard profile={profile} isOwn />
          <RatingCard user={user} />
          {side}
          <NextStepsCard steps={steps} />
        </div>
      </div>
    </>
  );
}

function MemberProfile({ user, profile, header, side, trades, hidden, posts }) {
  return (
    <>
      <div className={s.top} data-solo="">
        {header}
      </div>
      <MemberFigures user={user} trades={trades} hidden={hidden} posts={posts} />
      <div className={s.main}>
        <div className={s.col}>
          <PostsCard userId={user.id} />
          {side}
        </div>
        <div className={s.col}>
          <AboutCard profile={profile} />
          <RatingCard user={user} />
        </div>
      </div>
    </>
  );
}

export function ProfilePageStripe({ username }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [profile, setProfile] = useState(null);
  const [followerCount, setFollowerCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [trades, setTrades] = useState([]);
  const [privacyBlocked, setPrivacyBlocked] = useState(false);
  const [posts, setPosts] = useState(null);
  const [meData, setMeData] = useState(null);
  const [totalTraders, setTotalTraders] = useState(0);
  const {
    rating: eloRating,
    tier: eloTier,
    peak: eloPeak,
    transactions: eloTransactions,
  } = useElo(profile?.id);
  const isOwn = Boolean(user?.id && profile?.id === user.id);

  const load = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      // public_profiles: the public columns of profiles that are visible to
      // this viewer (privacy on, or the viewer's own). Never the profiles table:
      // it holds email, phone and billing fields and is readable by its owner only.
      let prof = null;
      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        username,
      );

      if (isUUID) {
        const { data: p1, error: e1 } = await supabase
          .from('public_profiles')
          .select('*')
          .eq('id', username)
          .maybeSingle();
        if (e1 || !p1) {
          setNotFound(true);
          setProfile(null);
          return;
        }
        prof = p1;
      } else {
        const { data: p1, error: e1 } = await supabase
          .from('public_profiles')
          .select('*')
          .eq('username', username)
          .maybeSingle();
        if (e1) {
          setNotFound(true);
          setProfile(null);
          return;
        }
        if (p1) {
          prof = p1;
        } else {
          const { data: p2 } = await supabase
            .from('public_profiles')
            .select('*')
            .ilike('username', username)
            .maybeSingle();
          prof = p2;
        }
      }

      if (!prof) {
        setNotFound(true);
        setProfile(null);
        return;
      }
      setProfile(prof);

      // A count-only RPC: signed-out visitors see the number, never who follows whom.
      const { data: followers } = await supabase.rpc('profile_follower_count', {
        p_user_id: prof.id,
      });
      setFollowerCount(Number(followers) || 0);

      if (user?.id && user.id !== prof.id) {
        const { data: fo } = await supabase
          .from('user_follows')
          .select('id')
          .eq('follower_id', user.id)
          .eq('following_id', prof.id)
          .maybeSingle();
        setFollowing(!!fo);
      } else {
        setFollowing(false);
      }

      const { count } = await supabase
        .from('community_posts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', prof.id)
        .is('parent_post_id', null);
      setPosts(Number.isFinite(count) ? count : null);

      const viewerIsOwner = user?.id === prof.id;
      const showTrades = viewerIsOwner || prof.privacy_show_trades === true;

      if (!showTrades) {
        setPrivacyBlocked(true);
        setTrades([]);
      } else {
        setPrivacyBlocked(false);
        const { data: tr } = await supabase
          .from('user_trades')
          .select('*')
          .eq('user_id', prof.id)
          .order('created_at', { ascending: false });
        setTrades(tr || []);
      }

      if (viewerIsOwner) {
        try {
          const meRes = await fetch('/api/leaderboard/me');
          if (meRes.ok) {
            setMeData(await meRes.json());
          }
        } catch {
          setMeData(null);
        }
      } else {
        setMeData(null);
      }

      try {
        const statsRes = await fetch('/api/leaderboard/stats');
        if (statsRes.ok) {
          const stats = await statsRes.json();
          setTotalTraders(stats.totalTraders ?? stats.total_users ?? 0);
        }
      } catch {
        setTotalTraders(0);
      }
    } catch (e) {
      console.error(e);
      setNotFound(true);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [username, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const eloState = useMemo(
    () =>
      profile
        ? {
            elo: {
              current_rating: eloRating,
              tier: eloTier,
              peak_rating: eloPeak,
            },
            transactions: eloTransactions,
          }
        : null,
    [profile, eloRating, eloTier, eloPeak, eloTransactions],
  );

  const profileUser = useMemo(
    () =>
      profile
        ? mapProfileUser({
            profile,
            followerCount,
            eloState,
            meData,
            totalTraders,
          })
        : null,
    [profile, followerCount, eloState, meData, totalTraders],
  );

  const toggleFollow = useCallback(async () => {
    if (!user?.id || !profile?.id || isOwn) return;
    if (following) {
      await supabase
        .from('user_follows')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', profile.id);
      setFollowing(false);
      setFollowerCount((c) => Math.max(0, c - 1));
    } else {
      await supabase
        .from('user_follows')
        .insert({ follower_id: user.id, following_id: profile.id });
      setFollowing(true);
      setFollowerCount((c) => c + 1);
      enableNativePush();
    }
  }, [user?.id, profile?.id, isOwn, following]);

  const handleShare = useCallback(async () => {
    const url = `${window.location.origin}/profile/${profile?.username || username}`;
    await shareLink({ title: profile?.full_name || profile?.username || username, url });
  }, [profile, username]);

  if (loading)
    return (
      <div className={cx('ez-canvas', k.page)} aria-busy="true">
        <Skeleton rows={6} height={64} gap={24} />
      </div>
    );

  if (notFound || !profileUser)
    return (
      <div className={cx('ez-canvas', k.page)}>
        <h1 className={k.srOnly}>Profile</h1>
        <EmptyState
          icon="bi-person"
          message="This profile was not found, or is private."
          action={<ActionButton href="/community">Back to Community</ActionButton>}
        />
      </div>
    );

  const header = (
    <ProfileHeader
      user={profileUser}
      isOwn={isOwn}
      canFollow={!isOwn && Boolean(user?.id)}
      following={following}
      onFollow={toggleFollow}
      onShare={handleShare}
      moreMenu={
        !isOwn && user?.id ? (
          <ContentActionsMenu
            contentType="profile"
            contentId={profile.id}
            authorId={profile.id}
            authorName={profileUser.name || 'this member'}
          />
        ) : null
      }
    />
  );
  const side = (
    <>
      {profile.is_partner ? <CreatorTrackRecord creatorId={profile.id} canCreate={isOwn} /> : null}
      <ProfileTradeNotes userId={profile.id} isOwn={isOwn} />
    </>
  );

  return (
    <div className="ez-canvas">
      <div className={k.page}>
        {isOwn ? (
          <OwnProfile user={profileUser} profile={profile} header={header} side={side} />
        ) : (
          <MemberProfile
            user={profileUser}
            profile={profile}
            header={header}
            side={side}
            trades={trades}
            hidden={privacyBlocked}
            posts={posts}
          />
        )}
        {/* The home activity card and the analytics its figures link to
            (/profile/<slug>#activity-...). Hidden on other members' profiles when they turned
            activity off; the API enforces the same rule. */}
        {isOwn || profile.privacy_show_activity !== false ? (
          <ProfileActivity
            userId={profile.id}
            isOwn={isOwn}
            posts={isOwn ? <PostsCard userId={profile.id} isOwn /> : null}
          />
        ) : null}
      </div>
    </div>
  );
}
