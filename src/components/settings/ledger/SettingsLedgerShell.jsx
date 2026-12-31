'use client';

import Link from 'next/link';
import { VisuallyHidden } from '@/components/ds';

const NAV_GROUPS = [
  {
    label: 'Account',
    items: [
      { key: 'my-details', icon: 'bi-person', label: 'My details', sub: 'Identity & contact' },
      { key: 'appearance', icon: 'bi-palette', label: 'Appearance', sub: 'Theme & language' },
      { key: 'profile', icon: 'bi-card-heading', label: 'Profile', sub: 'Public bio & links' },
      { key: 'password', icon: 'bi-shield-lock', label: 'Password', sub: 'Security & 2FA' },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { key: 'family', icon: 'bi-people', label: 'Family', sub: 'Members & sharing' },
      { key: 'plan', icon: 'bi-gem', label: 'Plan', sub: 'Subscription' },
      { key: 'billing', icon: 'bi-credit-card', label: 'Billing', sub: 'Methods & history' },
      { key: 'referrals', icon: 'bi-gift', label: 'Referrals', sub: 'Invite & earn' },
      {
        key: 'partners',
        icon: 'bi-shield-check',
        label: 'Partners',
        sub: 'Admin',
        adminOnly: true,
      },
      {
        key: 'echo-articles',
        icon: 'bi-newspaper',
        label: 'Echo articles',
        sub: 'Admin',
        adminOnly: true,
      },
    ],
  },
  {
    label: 'Preferences',
    items: [
      { key: 'email', icon: 'bi-envelope', label: 'Email', sub: 'Transactional & marketing' },
      { key: 'notifications', icon: 'bi-bell', label: 'Notifications', sub: 'Push & in-app' },
      { key: 'integrations', icon: 'bi-plug', label: 'Integrations', sub: 'Connected services' },
    ],
  },
  {
    label: 'Developer',
    items: [
      { key: 'api', icon: 'bi-code-slash', label: 'API', sub: 'Keys & usage' },
      { key: 'privacy-data', icon: 'bi-database', label: 'Privacy & data', sub: 'Export & GDPR' },
      {
        key: 'platform-changelog',
        icon: 'bi-clock-history',
        label: 'Platform changelog',
        sub: 'Updates',
      },
    ],
  },
];

/* Single source for the visible nav: the shell renders exactly what this
   returns, and SettingsLedger derives eyebrow ordinals from the same list, so
   the two can never drift. */
export function buildNavGroups({ partnersTabAllowed, orgTabAllowed, isOrgUser, isPartner }) {
  // orgTabAllowed === (org user AND executive). Org members below executive
  // don't own the subscription, so the consumer billing/plan/family/api tabs
  // are hidden for them.
  const isExecutive = orgTabAllowed;
  const hideForOrgNonExec =
    isOrgUser && !isExecutive ? new Set(['plan', 'billing', 'family', 'api', 'referrals']) : null;

  // Every org member gets a "My role & access" tab; executives also get the
  // Organization admin tab.
  const orgWorkspaceItems = [
    ...(isOrgUser
      ? [
          {
            key: 'my-role',
            icon: 'bi-person-badge',
            label: 'My role & access',
            sub: 'Role, team & access',
          },
        ]
      : []),
    ...(orgTabAllowed
      ? [
          {
            key: 'organization',
            icon: 'bi-people',
            label: 'Organization',
            sub: 'Members & permissions',
          },
        ]
      : []),
  ];

  const partnerGroup = isPartner
    ? [
        {
          label: 'Partner',
          items: [
            { key: 'payouts', icon: 'bi-bank', label: 'Payouts', sub: 'Bank account & history' },
          ],
        },
      ]
    : [];

  return NAV_GROUPS.map((g) => ({
    ...g,
    items: [
      ...g.items.filter(
        (it) =>
          (!it.adminOnly || partnersTabAllowed) &&
          !(hideForOrgNonExec && hideForOrgNonExec.has(it.key)),
      ),
      ...(g.label === 'Workspace' ? orgWorkspaceItems : []),
    ],
  }))
    .flatMap((g) => (g.label === 'Workspace' ? [g, ...partnerGroup] : [g]))
    .filter((g) => g.items.length > 0);
}

export function SettingsLedgerShell({
  activeKey,
  onSelect,
  partnersTabAllowed,
  orgTabAllowed,
  isOrgUser,
  isPartner,
  pageTitle,
  saveStatus,
  backLabel = 'Dashboard',
  backHref = '/home',
  children,
}) {
  const groups = buildNavGroups({ partnersTabAllowed, orgTabAllowed, isOrgUser, isPartner });

  return (
    <div className="settings-ledger">
      <div className="sl-app">
        <aside className="sl-rail">
          <div className="sl-rail-top">
            <div className="sl-brand">
              <img src="/logo-tight.png" alt="" className="sl-brand-mark" />
              <span className="sl-brand-wm">Ezana</span>
              <span className="sl-brand-chip">SETTINGS</span>
            </div>
          </div>

          <nav className="sl-nav" aria-label="Settings sections">
            {groups.map((g) => (
              <div key={g.label} className="sl-nav-group">
                <div className="sl-nav-glabel">{g.label}</div>
                {g.items.map((it) => {
                  const active = activeKey === it.key;
                  return (
                    <button
                      key={it.key}
                      type="button"
                      className={`sl-nav-item ${active ? 'is-active' : ''}`}
                      onClick={() => onSelect(it.key)}
                    >
                      <i className={`bi ${it.icon} sl-nav-ico`} aria-hidden="true" />
                      <span className="sl-nav-txt">
                        <span className="sl-nav-lab">{it.label}</span>
                        <span className="sl-nav-sub">{it.sub}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <div className="sl-main">
          <div className="sl-topbar">
            <Link href={backHref} className="sl-crumb">
              <i className="bi bi-arrow-left sl-crumb-ico" aria-hidden="true" />
              <span>{backLabel}</span>
              <span className="sl-crumb-sep">/</span>
              <span>Settings</span>
              <span className="sl-crumb-sep">/</span>
              <span className="sl-crumb-here">{pageTitle}</span>
            </Link>
            <div className="sl-status">
              <span className={`sl-dot ${statusDotClass(saveStatus?.state)}`} />
              {statusLabel(saveStatus)}
            </div>
          </div>

          <div className="sl-content">
            <VisuallyHidden>
              <h1>{pageTitle}</h1>
            </VisuallyHidden>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function statusDotClass(state) {
  if (state === 'dirty' || state === 'saving') return 'sl-dot--amber';
  return 'sl-dot--em';
}

function statusLabel(s) {
  if (!s) return 'READY';
  if (s.state === 'saving') return 'SAVING…';
  if (s.state === 'dirty') return 'UNSAVED CHANGES';
  if (s.state === 'saved' && s.savedAgo) return `SAVED ${s.savedAgo.toUpperCase()}`;
  if (s.state === 'saved') return 'SAVED';
  return 'READY';
}
