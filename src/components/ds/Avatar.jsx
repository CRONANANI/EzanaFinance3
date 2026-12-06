'use client';

/**
 * Avatar (Dec 6 2026): Ezana's identity mark, adapted from the Affect UI "Avatar (clean)"
 * reference to JSX on Ezana tokens (avatar.css, class prefix ds-avatar).
 *
 *   Avatar              a person's picture, falling back to initials on a tone of their own;
 *                       square for workspaces and teams; an agent's pixel mark
 *   AvatarGroup         overlapping avatars of known collaborators, ending in +N
 *   MemberAvatar        an org member from any org payload shape (lib/avatar-identity)
 *   OrganizationAvatar  a council or workspace: rounded square, approved logo or initials
 *   AgentAvatar         a real AI agent: pixel mark, animated only while it actually works
 *
 * Rules (docs/org/ORG_AVATAR_SYSTEM_INTEGRATION.md): no invented pictures (only Ezana's own
 * Storage is loaded), no fabricated presence (the `status` dot exists for a real presence
 * source; nothing passes it today), no avatars on blind ballots or anonymous screening.
 * An avatar is presentation only: wrap it in an existing link or button to make it act.
 *
 * Accessibility: an avatar beside the person's visible name is `decorative` (hidden from
 * screen readers, so the name is not read twice); a standalone avatar is announced by name.
 */
import { Children, cloneElement, isValidElement, useState } from 'react';
import {
  AVATAR_SIZES,
  agentPattern,
  groupSummary,
  initialsOf,
  memberIdentity,
  orgIdentity,
  safeImage,
  toneOf,
} from '@/lib/avatar-identity';
import './avatar.css';

const STATUS_LABEL = { online: 'online', away: 'away', busy: 'busy' };
/* The twinkle order of the agent mark: a diagonal wave from the top left. */
const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const sizeOf = (size) => (AVATAR_SIZES.includes(size) ? size : 32);

function Initials({ name }) {
  const text = initialsOf(name);
  return (
    <span className="ds-avatar__initials" dir="auto" aria-hidden="true">
      {text || <i className="bi bi-person ds-avatar__anon" />}
    </span>
  );
}

function Mark({ cells }) {
  return (
    <span className="ds-avatar__mark" aria-hidden="true">
      {cells.map((on, i) => (
        <i
          key={i}
          data-on={on ? '' : undefined}
          className={`ds-avatar__px ds-avatar__px--${WAVE[i]}`}
        />
      ))}
    </span>
  );
}

export function Avatar({
  name,
  src,
  size = 32,
  shape,
  status,
  kind = 'person',
  seed,
  working = false,
  decorative = false,
  className,
  ...rest
}) {
  /* The picture that failed or finished loading, kept per src so a new src tries again. */
  const [failed, setFailed] = useState(null);
  const [loaded, setLoaded] = useState(null);

  const agent = kind === 'agent';
  const scale = sizeOf(size);
  const form = shape === 'circle' || shape === 'square' ? shape : agent ? 'square' : 'circle';
  const key = String(seed ?? name ?? '').trim();
  const picture = agent ? null : safeImage(src);
  const showImage = Boolean(picture) && failed !== picture;
  const ready = showImage && loaded === picture;
  const who = typeof name === 'string' ? name.trim() : '';
  const dot = !agent && STATUS_LABEL[status] ? status : null;
  const label = decorative
    ? undefined
    : (rest['aria-label'] ?? (who ? (dot ? `${who}, ${STATUS_LABEL[dot]}` : who) : undefined));
  const tone = agent ? null : toneOf(key);

  return (
    <span
      {...rest}
      className={['ds-avatar', className].filter(Boolean).join(' ')}
      data-size={scale}
      data-shape={form}
      data-kind={agent ? 'agent' : 'person'}
      data-tone={tone == null ? undefined : tone}
      data-ready={ready ? '' : undefined}
      data-working={agent && working ? '' : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className="ds-avatar__face">
        {agent ? <Mark cells={agentPattern(key || 'agent')} /> : <Initials name={who} />}
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- a 20 to 40px Storage picture with an initials fallback
          <img
            className="ds-avatar__img"
            src={picture}
            alt=""
            width={scale}
            height={scale}
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setLoaded(picture)}
            onError={() => setFailed(picture)}
            ref={(el) => {
              /* A cached picture can finish before React listens. */
              if (el?.complete && el.naturalWidth > 0 && loaded !== picture) setLoaded(picture);
            }}
          />
        ) : null}
      </span>
      {dot ? <span className="ds-avatar__status" data-status={dot} aria-hidden="true" /> : null}
    </span>
  );
}

/**
 * Overlapping avatars of known collaborators, in the order given, ending in +N.
 * `total` counts everyone when only the first few are passed. `label` names the set
 * ("Assignees"); the group is announced with its exact count and the visible names.
 * `decorative` hides it from screen readers when the names are already in the text beside it.
 */
export function AvatarGroup({
  max = 4,
  size = 32,
  total,
  label,
  noun = 'member',
  decorative = false,
  className,
  children,
  ...rest
}) {
  const items = Children.toArray(children).filter(isValidElement);
  const scale = sizeOf(size);
  const limit = Math.max(1, Math.floor(Number.isFinite(max) ? max : 4));
  const shown = items.slice(0, limit);
  const names = shown.map((el) => el.props.name || memberIdentity(el.props.member)?.name || null);
  const sum = groupSummary({
    shown: shown.length,
    total: Math.max(items.length, total || 0),
    names,
    noun,
  });
  if (!items.length && !sum.all) return null;
  const last = shown[shown.length - 1];
  const lastShape = last?.props.shape || (last?.props.kind === 'agent' ? 'square' : 'circle');

  return (
    <span
      {...rest}
      role={decorative ? undefined : 'group'}
      aria-label={decorative ? undefined : label ? `${label}: ${sum.label}` : sum.label}
      aria-hidden={decorative ? true : undefined}
      className={['ds-avatar-group', className].filter(Boolean).join(' ')}
      data-size={scale}
    >
      {shown.map((el) => cloneElement(el, { size: scale, decorative: true }))}
      {sum.more > 0 ? (
        <span className="ds-avatar-group__more" data-shape={lastShape} aria-hidden="true">
          {sum.moreText}
        </span>
      ) : null}
    </span>
  );
}

/** An org member from any org payload (member row, assignee, author, roster entry). */
export function MemberAvatar({ member, orgId, size = 24, decorative = true, ...rest }) {
  const id = memberIdentity(member, { orgId });
  if (!id) return null;
  return (
    <Avatar
      {...rest}
      name={id.name || undefined}
      seed={id.key || undefined}
      src={id.src || undefined}
      size={size}
      decorative={decorative}
    />
  );
}

/** A council, workspace or team: a rounded square with its approved logo or initials. */
export function OrganizationAvatar({ org, size = 32, decorative = true, ...rest }) {
  const id = orgIdentity(org);
  if (!id) return null;
  return (
    <Avatar
      {...rest}
      name={id.name || undefined}
      seed={id.key || undefined}
      src={id.src || undefined}
      size={size}
      shape="square"
      decorative={decorative}
    />
  );
}

/** A genuine AI agent. `working` only while it is really executing; idle never animates. */
export function AgentAvatar({ id, name, working = false, size = 24, decorative = false, ...rest }) {
  return (
    <Avatar
      {...rest}
      kind="agent"
      seed={id || name || 'agent'}
      name={name}
      working={working}
      size={size}
      decorative={decorative}
    />
  );
}

export default Avatar;
