'use client';

/**
 * Partner Launch previews (Dec 2026): one illustrative product surface per tour step,
 * all showing the same fictional competition (partner-welcome-demo.js). Nothing here
 * calls an API or changes data. Controls that only illustrate are spans, not buttons,
 * so they are not keyboard targets; the two small demos (workspace areas, presets) are
 * real buttons that change local state only.
 */
import { useState } from 'react';
import { Avatar, AvatarGroup } from '@/components/ds/Avatar';
import { PRESETS, SECURITY_CLASSES } from '@/lib/competitions/retail/rules';
import {
  DEMO_ACTIVITY,
  DEMO_ANNOUNCEMENT,
  DEMO_GAME,
  DEMO_INVITES,
  DEMO_LABEL,
  DEMO_PENDING,
  DEMO_SERIES,
  DEMO_STANDINGS,
} from './partner-welcome-demo';

const usd0 = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const pct = (n) => `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
const leaderValue = DEMO_SERIES[DEMO_SERIES.length - 1];

/** Compact line chart drawn as SVG: no chart library for a preview. */
function Spark({ height = 72, label }) {
  const w = 300;
  const min = Math.min(...DEMO_SERIES);
  const max = Math.max(...DEMO_SERIES);
  const pts = DEMO_SERIES.map((v, i) => {
    const x = (i / (DEMO_SERIES.length - 1)) * w;
    const y = height - 6 - ((v - min) / (max - min)) * (height - 12);
    return [x.toFixed(1), y.toFixed(1)];
  });
  const line = pts.map((p) => p.join(',')).join(' ');
  return (
    <svg
      className="pl-spark"
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <polygon className="pl-spark-area" points={`0,${height} ${line} ${w},${height}`} />
      <polyline className="pl-spark-line" points={line} pathLength="1" />
    </svg>
  );
}

function Frame({ title, meta, children, tone }) {
  return (
    <div className="pl-frame" data-tone={tone}>
      <div className="pl-frame-bar">
        <span className="pl-frame-title">{title}</span>
        <span className="pl-frame-tag">{DEMO_LABEL}</span>
      </div>
      {meta ? <div className="pl-frame-meta">{meta}</div> : null}
      <div className="pl-frame-body">{children}</div>
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className="pl-stat">
      <span className="pl-stat-label">{label}</span>
      <span className={`pl-stat-value${tone ? ` pl-${tone}` : ''}`}>{value}</span>
    </div>
  );
}

function Standings({ rows = DEMO_STANDINGS, compact = false }) {
  return (
    <table className={`pl-table${compact ? ' pl-table--compact' : ''}`}>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Player</th>
          <th scope="col" className="pl-num">
            Return
          </th>
          {compact ? null : (
            <>
              <th scope="col" className="pl-num">
                Trades
              </th>
              <th scope="col" className="pl-num">
                Change
              </th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.name}>
            <td className="pl-num pl-rank">{i + 1}</td>
            <td>
              <span className="pl-player">
                <Avatar name={r.name} seed={`demo:${r.name}`} size={20} decorative />
                {r.name}
              </span>
            </td>
            <td className="pl-num pl-pos">{pct(r.ret)}</td>
            {compact ? null : (
              <>
                <td className="pl-num">{r.trades}</td>
                <td
                  className={`pl-num ${r.move > 0 ? 'pl-pos' : r.move < 0 ? 'pl-neg' : 'pl-muted'}`}
                >
                  {r.move === 0 ? 'Same' : r.move > 0 ? `Up ${r.move}` : `Down ${-r.move}`}
                </td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* Illustrative chip: looks like a control, is not one. */
const Chip = ({ icon, children, tone }) => (
  <span className="pl-chip" data-tone={tone}>
    {icon ? <i className={`bi ${icon}`} aria-hidden="true" /> : null}
    {children}
  </span>
);

/* ── Step 1: the competition at a glance ── */
function OverviewPreview() {
  return (
    <Frame
      title={DEMO_GAME.name}
      meta={`${DEMO_GAME.status} · ${DEMO_GAME.day} · ${DEMO_GAME.registrationState}`}
    >
      <div className="pl-stats">
        <Stat label="Starting balance" value={usd0.format(DEMO_GAME.startingCash)} />
        <Stat label="Players" value={DEMO_GAME.players} />
        <Stat label="Duration" value={`${DEMO_GAME.weeks} weeks`} />
        <Stat label="Leader" value={pct(DEMO_STANDINGS[0].ret)} tone="pos" />
      </div>
      <div className="pl-split">
        <div>
          <div className="pl-sub">Leader&apos;s portfolio</div>
          <Spark
            label={`Leader's portfolio rising from ${usd0.format(DEMO_GAME.startingCash)} to ${usd0.format(leaderValue)}`}
          />
        </div>
        <div>
          <div className="pl-sub">Top of the standings</div>
          <Standings rows={DEMO_STANDINGS.slice(0, 3)} compact />
        </div>
      </div>
      <div className="pl-chips">
        <Chip icon="bi-link-45deg">Invite players</Chip>
        <Chip icon="bi-megaphone">Post announcement</Chip>
        <Chip icon="bi-download">Export standings</Chip>
      </div>
    </Frame>
  );
}

/* ── Step 2: the partner workspace, with a small local demo ── */
const AREAS = [
  {
    id: 'home',
    label: 'Home',
    icon: 'bi-house-door',
    n: 1,
    caption: 'Your partner home: a shortcut to every area.',
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: 'bi-speedometer2',
    n: 2,
    caption: 'Audience growth, revenue, top content and recent activity.',
  },
  {
    id: 'competitions',
    label: 'Competitions',
    icon: 'bi-trophy',
    n: 3,
    caption: 'Create games, approve players and follow the standings.',
  },
  {
    id: 'community',
    label: 'Community',
    icon: 'bi-people',
    n: 4,
    caption: 'Engage your followers and members.',
  },
  {
    id: 'studio',
    label: 'Content Studio',
    icon: 'bi-mortarboard',
    n: 5,
    caption: 'Build courses and videos, and write articles.',
  },
];

function WorkspacePreview() {
  const [area, setArea] = useState('competitions');
  const active = AREAS.find((a) => a.id === area);
  return (
    <Frame
      title="Ezana Partners"
      meta="Choose an area to see what it is for. This preview does not open anything."
    >
      <div className="pl-ws">
        <div className="pl-ws-nav" role="group" aria-label="Partner areas">
          {AREAS.map((a) => (
            <button
              key={a.id}
              type="button"
              data-native-button
              className="pl-ws-item"
              aria-pressed={area === a.id}
              onClick={() => setArea(a.id)}
            >
              <span className="pl-callout" aria-hidden="true">
                {a.n}
              </span>
              <i className={`bi ${a.icon}`} aria-hidden="true" />
              {a.label}
            </button>
          ))}
          <span className="pl-ws-account">
            <i className="bi bi-person-circle" aria-hidden="true" /> Profile menu: settings and log
            out
          </span>
        </div>
        <div className="pl-ws-main">
          <p className="pl-ws-caption" aria-live="polite">
            <strong>{active.label}.</strong> {active.caption}
          </p>
          <div className="pl-ws-grid" aria-hidden="true">
            <div className="pl-ws-tile" data-on={area === 'competitions' ? '' : undefined}>
              <span className="pl-sub">Competitions</span>
              <span className="pl-ws-big">1 live</span>
              <span className="pl-muted">{DEMO_GAME.players} players</span>
            </div>
            <div
              className="pl-ws-tile"
              data-on={area === 'dashboard' || area === 'home' ? '' : undefined}
            >
              <span className="pl-sub">Dashboard</span>
              <span className="pl-ws-big">Audience</span>
              <span className="pl-muted">and recent activity</span>
            </div>
            <div className="pl-ws-tile" data-on={area === 'community' ? '' : undefined}>
              <span className="pl-sub">Community</span>
              <span className="pl-ws-big">Followers</span>
              <span className="pl-muted">and members</span>
            </div>
            <div className="pl-ws-tile" data-on={area === 'studio' ? '' : undefined}>
              <span className="pl-sub">Content Studio</span>
              <span className="pl-ws-big">Courses</span>
              <span className="pl-muted">videos and articles</span>
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ── Step 3: a competition page; the standings lead ── */
function CompetitionPreview() {
  return (
    <Frame title={DEMO_GAME.name} meta={`${DEMO_GAME.status} · Trading ${DEMO_GAME.trading}`}>
      <div className="pl-comp">
        <div className="pl-comp-main">
          <div className="pl-sub">Standings</div>
          <Standings rows={DEMO_STANDINGS.slice(0, 6)} />
        </div>
        <div className="pl-comp-side">
          <div className="pl-sub">Players</div>
          <div className="pl-players">
            <AvatarGroup max={5} size={24} total={DEMO_GAME.players} decorative>
              {DEMO_STANDINGS.map((r) => (
                <Avatar key={r.name} name={r.name} seed={`demo:${r.name}`} />
              ))}
            </AvatarGroup>
            <span className="pl-muted">
              {DEMO_GAME.players} of {DEMO_GAME.capacity} joined
            </span>
          </div>
          <div className="pl-sub">Invite link</div>
          <span className="pl-code">ezana.world/c/{DEMO_GAME.slug}</span>
          <div className="pl-sub">Leader&apos;s portfolio</div>
          <Spark height={56} label="Leader's portfolio over the first three weeks" />
          <div className="pl-muted">Unrated · no prizes</div>
        </div>
      </div>
    </Frame>
  );
}

/* ── Step 4: the creation studio; presets switch a local preview ── */
const STUDIO_STEPS = ['Basics', 'Dates', 'Cash', 'Rules', 'Joining', 'Review'];

function Toggle({ label, on, note }) {
  return (
    <div className="pl-toggle">
      <span>{label}</span>
      <span
        className="pl-switch"
        data-on={on ? '' : undefined}
        aria-label={on ? 'On' : 'Off'}
        role="img"
      />
      {note ? <span className="pl-muted pl-toggle-note">{note}</span> : null}
    </div>
  );
}

function StudioPreview() {
  const [preset, setPreset] = useState('casual');
  const r = PRESETS[preset].rules;
  const commission = r.commissionValue ? `$${r.commissionValue.toFixed(2)} a trade` : 'None';
  return (
    <Frame title="Create a competition" meta="Switch presets to compare. Nothing is saved.">
      <ol className="pl-steps" aria-label="Studio steps">
        {STUDIO_STEPS.map((s, i) => (
          <li key={s} data-on={i === 2 ? '' : undefined}>
            <span className="pl-mono">{i + 1}</span> {s}
          </li>
        ))}
      </ol>
      <div className="pl-presets" role="group" aria-label="Preset">
        {Object.entries(PRESETS).map(([key, p]) => (
          <button
            key={key}
            type="button"
            data-native-button
            className="pl-preset"
            aria-pressed={preset === key}
            onClick={() => setPreset(key)}
          >
            <strong>{p.label}</strong>
            <span>{p.hint}</span>
          </button>
        ))}
      </div>
      <div className="pl-studio">
        <div>
          <div className="pl-field">
            <span className="pl-sub">Starting cash</span>
            <span className="pl-input pl-mono">{usd0.format(r.startingCash)}</span>
          </div>
          <div className="pl-field">
            <span className="pl-sub">Trading dates</span>
            <span className="pl-input">{DEMO_GAME.trading}</span>
          </div>
          <div className="pl-field">
            <span className="pl-sub">Securities</span>
            <span className="pl-badges">
              {SECURITY_CLASSES.map((s) => (
                <span key={s.key} className="pl-badge" data-on={s.enabled ? '' : undefined}>
                  {s.label}
                  {s.enabled ? '' : ': not available yet'}
                </span>
              ))}
            </span>
          </div>
          <div className="pl-field">
            <span className="pl-sub">Joining</span>
            <span className="pl-badges">
              <span className="pl-badge" data-on="">
                Invite link
              </span>
              <span className="pl-badge">Open</span>
              <span className="pl-badge">Request</span>
              <span className="pl-badge">Password</span>
            </span>
          </div>
        </div>
        <div className="pl-toggles">
          <Toggle label="Short selling" on={r.shortSelling} />
          <Toggle label="Margin" on={r.margin} />
          <Toggle label="Day trading" on={r.dayTrading} />
          <Toggle label="Portfolio resets" on={r.resets} />
          <div className="pl-toggle">
            <span>Commission</span>
            <span className="pl-mono">{commission}</span>
          </div>
          <div className="pl-toggle">
            <span>Position limit</span>
            <span className="pl-mono">{r.positionLimitPct}%</span>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/* ── Step 5: the host console ── */
function ConsolePreview() {
  return (
    <Frame
      title={`Host console · ${DEMO_GAME.name}`}
      meta={`${DEMO_GAME.status} · ${DEMO_GAME.day} · Rules locked`}
    >
      <div className="pl-stats">
        <Stat label="Players" value={DEMO_GAME.players} />
        <Stat label="Waiting" value={DEMO_GAME.pending} tone="gold" />
        <Stat label="Trades" value={DEMO_GAME.trades} />
        <Stat label="Flags" value={0} />
      </div>
      <div className="pl-tabs" aria-hidden="true">
        {['Overview', 'Players', 'Invites', 'Activity', 'Standings', 'Messages'].map((t, i) => (
          <span key={t} data-on={i === 1 ? '' : undefined}>
            {t}
          </span>
        ))}
      </div>
      <div className="pl-console">
        <div>
          <div className="pl-sub">Waiting for approval</div>
          <ul className="pl-list">
            {DEMO_PENDING.map((n) => (
              <li key={n}>
                <span className="pl-player">
                  <Avatar name={n} seed={`demo:${n}`} size={20} decorative />
                  {n}
                </span>
                <span className="pl-chips pl-chips--tight">
                  <Chip tone="ok">Approve</Chip>
                  <Chip>Decline</Chip>
                </span>
              </li>
            ))}
          </ul>
          <div className="pl-sub">Invite links</div>
          <ul className="pl-list">
            {DEMO_INVITES.map((iv) => (
              <li key={iv.label}>
                <span>{iv.label}</span>
                <span className="pl-mono pl-muted">
                  {iv.used}
                  {iv.max ? ` / ${iv.max}` : ''} used
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="pl-sub">Recent trades</div>
          <ul className="pl-list">
            {DEMO_ACTIVITY.map((a) => (
              <li key={a.who + a.what}>
                <span>
                  <strong>{a.who}</strong> {a.what}
                </span>
                <span className="pl-muted">{a.when}</span>
              </li>
            ))}
          </ul>
          <div className="pl-sub">Latest announcement</div>
          <p className="pl-note">{DEMO_ANNOUNCEMENT}</p>
        </div>
        <div>
          <div className="pl-sub">Standings</div>
          <Standings rows={DEMO_STANDINGS.slice(0, 5)} compact />
        </div>
      </div>
    </Frame>
  );
}

/* ── Step 6: ready ── */
function LaunchPreview() {
  const flow = [
    ['bi-sliders', 'Set it up', 'Pick a preset and dates'],
    ['bi-link-45deg', 'Share the link', 'Players sign up and join'],
    ['bi-graph-up', 'Follow along', 'Standings after every close'],
  ];
  return (
    <div className="pl-launch">
      <div className="pl-done">
        <span className="pl-done-mark" aria-hidden="true">
          <i className="bi bi-check-lg" />
        </span>
        <div>
          <div className="pl-done-title">Your workspace is ready</div>
          <div className="pl-muted">Hosting is on for your partner account.</div>
        </div>
      </div>
      <Frame
        title={DEMO_GAME.name}
        meta={`${usd0.format(DEMO_GAME.startingCash)} starting cash · ${DEMO_GAME.players} players · ${DEMO_GAME.weeks} weeks`}
      >
        <ol className="pl-flow">
          {flow.map(([icon, title, sub], i) => (
            <li key={title}>
              <span className="pl-flow-n" aria-hidden="true">
                <i className={`bi ${icon}`} />
              </span>
              <span>
                <strong>
                  {i + 1}. {title}
                </strong>
                <span className="pl-muted">{sub}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="pl-sub">Standings</div>
        <Standings rows={DEMO_STANDINGS.slice(0, 3)} compact />
      </Frame>
    </div>
  );
}

const PREVIEWS = [
  OverviewPreview,
  WorkspacePreview,
  CompetitionPreview,
  StudioPreview,
  ConsolePreview,
  LaunchPreview,
];

export function PartnerWelcomePreview({ step }) {
  const Preview = PREVIEWS[step] || OverviewPreview;
  return <Preview />;
}

export const PREVIEW_COUNT = PREVIEWS.length;
