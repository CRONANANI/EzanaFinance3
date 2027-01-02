'use client';

/** The person: ring and photo, name, tier, the facts that are true of any member, and actions. */
import { useEffect, useState } from 'react';
import { ActionButton } from '@/components/ds';
import { CreatorBadge } from '@/components/community/redesign_v2/CreatorBadge';
import { XPRing } from './XPRing';
import { TierChip } from './TierChip';
import s from './profile.module.css';

const int = (n) => Number(n || 0).toLocaleString('en-US');

/** The way to your professional profile. Not drawn while that feature is closed. */
function ProfessionalLink() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch('/api/professional/profile?status=1')
      .then((r) => alive && setReady(r.ok))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return ready ? (
    <ActionButton size="sm" href="/professional">
      Professional profile
    </ActionButton>
  ) : null;
}

export function ProfileHeader({ user, isOwn, canFollow, following, onFollow, onShare, moreMenu }) {
  const joined = user.joinedAt
    ? new Date(user.joinedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : null;
  return (
    <section className={s.who} aria-label="Profile">
      <XPRing user={user} size={92} strokeWidth={5} />
      <div className={s.whoText}>
        <div className={s.nameRow}>
          <h1 className={s.name}>{user.name}</h1>
          {user.isPartner ? (
            <CreatorBadge tierKey={user.creatorTier} type={user.partnerType} size={16} />
          ) : null}
          <TierChip tier={user.tier} />
        </div>
        <p className={s.facts}>
          {user.username ? <span>@{user.username}</span> : null}
          <span>
            <strong>{int(user.followerCount)}</strong>{' '}
            {user.followerCount === 1 ? 'follower' : 'followers'}
          </span>
          {user.rank > 0 ? (
            <span>
              Rank <strong>#{int(user.rank)}</strong>
              {user.totalTraders ? ` of ${int(user.totalTraders)}` : ''}
            </span>
          ) : null}
          {joined ? <span>Joined {joined}</span> : null}
        </p>
        <div className={s.whoActions}>
          {canFollow ? (
            <ActionButton
              size="sm"
              variant={following ? 'secondary' : 'primary'}
              aria-pressed={following}
              onClick={onFollow}
            >
              {following ? 'Following' : 'Follow'}
            </ActionButton>
          ) : null}
          {isOwn ? (
            <ActionButton size="sm" href="/settings">
              Edit profile
            </ActionButton>
          ) : null}
          {isOwn ? <ProfessionalLink /> : null}
          <ActionButton size="sm" onClick={onShare}>
            Share
          </ActionButton>
          {moreMenu}
        </div>
      </div>
    </section>
  );
}
