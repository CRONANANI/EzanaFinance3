'use client';

/**
 * TeamHubSidebar: the one sidebar of everyone using a council. Three sections: Team Hub (the
 * council's own work), Investment Network and Professional (ORG_NAV_SECTIONS, team-hub-nav.js).
 * Rendered by TeamHubShell; pages never render it themselves.
 *
 * Everything it shows is real: the member comes from the org context, the
 * current item from the route, and the counts from one batched request that
 * refreshes every minute and whenever a page dispatches
 * 'ezana:org-nav-counts-refresh'. A count that is zero or unavailable is not
 * drawn.
 *
 * It has three widths (January 2, 2027), kept per reader (useOrgWorkspace): expanded, compact
 * (icons, each with its name on hover and on focus) and hidden, where no column is left and a
 * small button in the page's own side margin brings it back. Under 900px there is no column at
 * all: a slim bar names the page and opens the same list in a side panel.
 *
 * Props are all optional overrides (previews and tests pass them; the app
 * passes none):
 *   selected  item key, href or label to mark as the current page
 *   role      'executive' | 'portfolio_manager' | 'analyst'
 *   member    { name, title }
 *   loading   show the member skeleton
 *   counts    the nav-counts payload; when given, nothing is fetched
 *
 * Hiding an item by role is a convenience. Each page and route checks
 * permission again on the server.
 */

import { MemberAvatar } from '@/components/ds/Avatar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ds/Modal';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useOrg } from '@/contexts/OrgContext';
import {
  isTeamHubNavActive,
  orgNavSectionsFor,
  resolveTeamHubSelected,
  teamHubCompactName,
  teamHubCount,
  teamHubMemberLine,
} from './team-hub-nav';
import { useOrgNavState } from './shared/useOrgWorkspace';
import './team-hub-shell.css';

const COUNTS_URL = '/api/org/nav-counts';
const REFRESH_EVENT = 'ezana:org-nav-counts-refresh';

export function TeamHubSidebar({ selected, role, member, loading, counts: countsProp }) {
  const pathname = usePathname();
  const tab = useSearchParams()?.get('tab') || null;
  const org = useOrg();
  const activeRole = role || org.orgRole;
  const ctxMember = org.orgData?.member || null;
  const name = member?.name ?? ctxMember?.display_name ?? '';
  const title = member?.title ?? ctxMember?.title ?? '';
  const isLoading = loading ?? org.isLoading;

  const [fetched, setFetched] = useState(null);
  const counts = countsProp ?? fetched;
  const controlled = countsProp !== undefined;

  /* The clicked item reads as current straight away, before the next page
     resolves, so the click is acknowledged at once. */
  const [pendingKey, setPendingKey] = useState(null);
  useEffect(() => {
    setPendingKey(null);
  }, [pathname, tab]);

  const fetchCounts = useCallback(async () => {
    try {
      const res = await fetch(COUNTS_URL);
      if (res.ok) setFetched(await res.json());
    } catch {
      /* No counts when they cannot be loaded. */
    }
  }, []);

  /* Once on mount: the sidebar lives in the layout and survives navigation. */
  useEffect(() => {
    if (controlled) return undefined;
    fetchCounts();
    const poll = setInterval(fetchCounts, 60000);
    window.addEventListener(REFRESH_EVENT, fetchCounts);
    return () => {
      clearInterval(poll);
      window.removeEventListener(REFRESH_EVENT, fetchCounts);
    };
  }, [controlled, fetchCounts]);

  const selectedKey = resolveTeamHubSelected(selected);
  const sections = orgNavSectionsFor(activeRole, counts?.open);
  const isActive = (item) =>
    pendingKey
      ? pendingKey === item.key
      : selectedKey
        ? selectedKey === item.key
        : isTeamHubNavActive(pathname, item, tab);
  const here = sections.flatMap((s) => s.items).find(isActive);

  const [nav, setNav] = useOrgNavState();
  const [tip, setTip] = useState(null);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    setDrawer(false);
  }, [pathname, tab]);

  /* The list is longer than a short window: the current page is brought into the column's view,
     and the page itself never moves. */
  const sideRef = useRef(null);
  const hereKey = here?.key;
  useEffect(() => {
    const box = sideRef.current;
    const row = box?.querySelector('[aria-current="page"]');
    if (!row) return;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.bottom > b.bottom - 16) box.scrollTop += r.bottom - b.bottom + 48;
    else if (r.top < b.top) box.scrollTop += r.top - b.top - 48;
  }, [hereKey, nav]);

  /* Hiding or reopening the column removes the button that was pressed, so the keyboard is
     handed to the one that undoes it. */
  const reopenRef = useRef(null);
  const sizeRef = useRef(null);
  const moveFocus = useRef(false);
  const choose = (next) => {
    moveFocus.current = next === 'hidden' || nav === 'hidden';
    setTip(null);
    setNav(next);
  };
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (nav === 'hidden' ? reopenRef.current : sizeRef.current)?.focus();
  }, [nav]);

  /* The name of an icon in the compact column. Fixed to the window, because the column scrolls
     and would cut it off. */
  const compact = nav === 'compact';
  const showTip = (e, text) => {
    if (!compact) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ text, top: r.top + r.height / 2, left: r.right + 10 });
  };
  const tipProps = (text) => ({
    onMouseEnter: (e) => showTip(e, text),
    onFocus: (e) => showTip(e, text),
    onMouseLeave: () => setTip(null),
    onBlur: () => setTip(null),
  });

  const memberLine = isLoading ? (
    <div className="thub-member" aria-hidden="true">
      <span className="thub-skel thub-skel--avatar" />
      <span className="thub-member__text">
        <span className="thub-skel thub-skel--name" />
        <span className="thub-skel thub-skel--line" />
      </span>
    </div>
  ) : (
    <div className="thub-member">
      <MemberAvatar
        member={{ ...ctxMember, display_name: name || null }}
        orgId={ctxMember?.org_id}
        size={32}
      />
      <span className="thub-member__text">
        <span className="thub-member__name" title={name || undefined}>
          {teamHubCompactName(name)}
        </span>
        <span className="thub-member__line">{teamHubMemberLine(title, activeRole)}</span>
      </span>
    </div>
  );

  const row = (item) => {
    const active = isActive(item);
    const count = teamHubCount(item, counts);
    return (
      <Link
        key={item.key}
        href={item.href}
        prefetch
        className={`thub-item${active ? ' is-current' : ''}`}
        aria-current={active ? 'page' : undefined}
        onClick={() => {
          setPendingKey(item.key);
          setTip(null);
        }}
        {...tipProps(count ? `${item.label}, ${count.label}` : item.label)}
      >
        <i className={`bi ${item.icon} thub-item__icon`} aria-hidden="true" />
        <span className="thub-item__label">{item.label}</span>
        {count && (
          <span
            className={`thub-item__count${count.negative ? ' is-negative' : ''}`}
            title={compact ? undefined : count.label}
          >
            <span aria-hidden="true">{count.text}</span>
            <span className="thub-sr">{count.label}</span>
          </span>
        )}
      </Link>
    );
  };
  /* `where` keeps ids apart: the side panel and the column can both be on the page. */
  const listFor = (where) => (
    <nav className="thub-nav" aria-label="Council pages">
      {sections.map((s) => (
        <div
          key={s.key}
          className="thub-sec"
          role="group"
          aria-labelledby={`thub-${where}-${s.key}`}
        >
          <p id={`thub-${where}-${s.key}`} className="thub-sec__title">
            {s.label}
          </p>
          {s.items.map(row)}
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Phones and small tablets */}
      <div className="thub-bar">
        <button
          type="button"
          className="thub-bar__open"
          aria-haspopup="dialog"
          aria-expanded={drawer}
          onClick={() => setDrawer(true)}
        >
          <i className="bi bi-list" aria-hidden="true" />
          <span className="thub-sr">Open the council menu. Current page: </span>
          {here?.label || 'Menu'}
        </button>
      </div>
      <Modal
        open={drawer}
        onClose={() => setDrawer(false)}
        title="Menu"
        placement="side"
        size={320}
        className="thub-drawer"
      >
        {memberLine}
        {listFor('panel')}
      </Modal>

      {nav === 'hidden' ? (
        <div className="thub-reopen">
          <button
            ref={reopenRef}
            type="button"
            className="thub-ctl"
            aria-label="Show the sidebar"
            title="Show the sidebar"
            onClick={() => choose('expanded')}
          >
            <i className="bi bi-layout-sidebar" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <aside
          ref={sideRef}
          className={`thub-side${compact ? ' is-compact' : ''}`}
          aria-label="Council"
        >
          {memberLine}
          <div className="thub-ctls" role="group" aria-label="Sidebar">
            <button
              ref={sizeRef}
              type="button"
              className="thub-ctl"
              aria-label={compact ? 'Expand the sidebar' : 'Collapse the sidebar to icons'}
              title={compact ? undefined : 'Collapse to icons'}
              onClick={() => choose(compact ? 'expanded' : 'compact')}
              {...tipProps('Expand')}
            >
              <i
                className={`bi ${compact ? 'bi-chevron-double-right' : 'bi-chevron-double-left'}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="thub-ctl"
              aria-label="Hide the sidebar"
              title={compact ? undefined : 'Hide the sidebar'}
              onClick={() => choose('hidden')}
              {...tipProps('Hide')}
            >
              <i className="bi bi-layout-sidebar" aria-hidden="true" />
            </button>
          </div>
          {listFor('side')}
          {tip ? (
            <span className="thub-tip" aria-hidden="true" style={{ top: tip.top, left: tip.left }}>
              {tip.text}
            </span>
          ) : null}
        </aside>
      )}
    </>
  );
}

export default TeamHubSidebar;
