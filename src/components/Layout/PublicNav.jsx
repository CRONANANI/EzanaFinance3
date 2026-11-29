'use client';

/* Public (marketing) header, Nov 29, 2026. Prefix pnav-.
   Five destinations (Platform, Sonar, Quant Lab, Organizations, Pricing),
   Log in and Get started on the right, a two-column Platform menu, and a
   full-screen mobile sheet (the shared mnav- styles) with Platform as an
   accordion. Everything renders from src/lib/public-nav.js. The signed-in app
   navigation is a separate branch of Navbar.js and is not touched here. */

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { EzanaNavLogo } from '@/components/brand/EzanaNavLogo';
import {
  NAV_ACTIONS,
  PLATFORM_GROUPS,
  PRIMARY_NAV,
  activePrimaryId,
  navHref,
} from '@/lib/public-nav';
import './mobile-nav-sheet.css';
import './public-nav.css';

const OPEN_DELAY_MS = 80;
const CLOSE_GRACE_MS = 260;

const isMouse = (e) => !e?.pointerType || e.pointerType === 'mouse';

function PlatformLink({ item, isAuthenticated, onNavigate, className, compact = false }) {
  return (
    <Link href={navHref(item, isAuthenticated)} className={className} onClick={onNavigate}>
      <span className="pnav-item-icon" aria-hidden="true">
        <i className={`bi ${item.icon}`} />
      </span>
      <span className="pnav-item-body">
        <span className="pnav-item-title">{item.title}</span>
        {compact ? null : <span className="pnav-item-desc">{item.description}</span>}
      </span>
    </Link>
  );
}

export function PublicNav({ pathname, isAuthenticated = false, logoPriority = false, navRef }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobilePlatformOpen, setMobilePlatformOpen] = useState(false);
  const platformRef = useRef(null);
  const triggerRef = useRef(null);
  const hamburgerRef = useRef(null);
  const closeBtnRef = useRef(null);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);
  /* Opened by a click or the keyboard: hover leaving does not close it. */
  const pinned = useRef(false);
  const panelId = useId();
  const mobilePlatformId = useId();
  const active = activePrimaryId(pathname);

  const clearTimers = useCallback(() => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }, []);

  const closeMenu = useCallback(() => {
    clearTimers();
    pinned.current = false;
    setMenuOpen(false);
  }, [clearTimers]);

  const onPointerEnter = (e) => {
    if (!isMouse(e)) return;
    clearTimeout(closeTimer.current);
    if (menuOpen) return;
    clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => setMenuOpen(true), OPEN_DELAY_MS);
  };

  const onPointerLeave = (e) => {
    if (!isMouse(e)) return;
    clearTimeout(openTimer.current);
    if (pinned.current) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setMenuOpen(false), CLOSE_GRACE_MS);
  };

  /* A click pins an open menu rather than toggling it, so hover then click
     never undoes itself; a click on a pinned menu closes it. */
  const onTriggerClick = () => {
    clearTimers();
    if (menuOpen && pinned.current) {
      closeMenu();
      return;
    }
    pinned.current = true;
    setMenuOpen(true);
  };

  /* Keyboard focus leaving the Platform item closes the menu. */
  const onBlurCapture = (e) => {
    if (platformRef.current && !platformRef.current.contains(e.relatedTarget)) {
      if (e.relatedTarget) closeMenu();
    }
  };

  useEffect(() => clearTimers, [clearTimers]);

  /* Route change: everything closes. */
  useEffect(() => {
    closeMenu();
    setMobileOpen(false);
    setMobilePlatformOpen(false);
  }, [pathname, closeMenu]);

  /* Escape and outside clicks while the desktop menu is open. */
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        closeMenu();
        triggerRef.current?.focus();
      }
    };
    const onDown = (e) => {
      if (platformRef.current && !platformRef.current.contains(e.target)) closeMenu();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [menuOpen, closeMenu]);

  /* Mobile sheet: lock the page behind it, Escape closes, focus moves into
     the sheet and returns to the menu button on close. */
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = 'hidden';
    document.body.classList.add('nav-mobile-open');
    const hamburger = hamburgerRef.current;
    requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = prev;
      document.body.classList.remove('nav-mobile-open');
      window.removeEventListener('keydown', onKey);
      hamburger?.focus();
    };
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);

  return (
    <nav ref={navRef} className="navbar navbar-sticky pnav" aria-label="Main">
      <div className="pnav-inner">
        <Link href="/" className="pnav-brand" aria-label="Ezana Finance home">
          <EzanaNavLogo priority={logoPriority} />
        </Link>

        <ul className="pnav-menu">
          {PRIMARY_NAV.map((entry) => {
            const isActive = active === entry.id;
            if (entry.menu) {
              return (
                <li
                  key={entry.id}
                  ref={platformRef}
                  className="pnav-li pnav-li--menu"
                  onPointerEnter={onPointerEnter}
                  onPointerLeave={onPointerLeave}
                  onBlurCapture={onBlurCapture}
                >
                  <button
                    ref={triggerRef}
                    type="button"
                    className={`pnav-link pnav-trigger${isActive ? ' is-active' : ''}`}
                    aria-expanded={menuOpen}
                    aria-controls={panelId}
                    onClick={onTriggerClick}
                  >
                    {entry.title}
                    <i
                      className={`bi bi-chevron-down pnav-caret${menuOpen ? ' is-open' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    id={panelId}
                    className={`pnav-panel${menuOpen ? ' is-open' : ''}`}
                    hidden={!menuOpen}
                  >
                    <div className="pnav-cols">
                      {PLATFORM_GROUPS.map((group) => (
                        <div key={group.id} className="pnav-col">
                          <p className="pnav-col-head" id={`${panelId}-${group.id}`}>
                            {group.heading}
                          </p>
                          <ul className="pnav-col-list" aria-labelledby={`${panelId}-${group.id}`}>
                            {group.items.map((item) => (
                              <li key={item.id}>
                                <PlatformLink
                                  item={item}
                                  isAuthenticated={isAuthenticated}
                                  onNavigate={closeMenu}
                                  className="pnav-item"
                                />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                </li>
              );
            }
            return (
              <li key={entry.id} className="pnav-li">
                <Link
                  href={navHref(entry, isAuthenticated)}
                  className={`pnav-link${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {entry.title}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="pnav-actions">
          <a href={NAV_ACTIONS.login.href} className="pnav-login">
            {NAV_ACTIONS.login.title}
          </a>
          <a href={NAV_ACTIONS.start.href} className="pnav-start">
            {NAV_ACTIONS.start.title}
          </a>
        </div>

        <button
          ref={hamburgerRef}
          type="button"
          className="pnav-burger"
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(true)}
        >
          <i className="bi bi-list" aria-hidden="true" />
        </button>
      </div>

      {mobileOpen && typeof document !== 'undefined'
        ? createPortal(
            <div className="mnav pnav-sheet" role="dialog" aria-modal="true" aria-label="Menu">
              <div className="mnav-top">
                <Link href="/" className="mnav-logo" onClick={closeMobile}>
                  <EzanaNavLogo />
                </Link>
                <button
                  ref={closeBtnRef}
                  type="button"
                  className="mnav-close"
                  aria-label="Close menu"
                  onClick={closeMobile}
                >
                  <i className="bi bi-x-lg" aria-hidden="true" />
                </button>
              </div>

              <nav className="mnav-body" aria-label="Mobile">
                {PRIMARY_NAV.map((entry) =>
                  entry.menu ? (
                    <div key={entry.id}>
                      <button
                        type="button"
                        className="mnav-link mnav-link--group"
                        aria-expanded={mobilePlatformOpen}
                        aria-controls={mobilePlatformId}
                        onClick={() => setMobilePlatformOpen((o) => !o)}
                      >
                        {entry.title}
                        <i
                          className={`bi bi-plus-lg mnav-plus${mobilePlatformOpen ? ' is-open' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <div
                        id={mobilePlatformId}
                        className="mnav-group pnav-sheet-group"
                        hidden={!mobilePlatformOpen}
                      >
                        {PLATFORM_GROUPS.map((group) => (
                          <div key={group.id} className="pnav-sheet-col">
                            <p className="pnav-col-head">{group.heading}</p>
                            {group.items.map((item) => (
                              <PlatformLink
                                key={item.id}
                                item={item}
                                isAuthenticated={isAuthenticated}
                                onNavigate={closeMobile}
                                className="pnav-item pnav-item--sheet"
                                compact
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <Link
                      key={entry.id}
                      href={navHref(entry, isAuthenticated)}
                      className="mnav-link"
                      aria-current={active === entry.id ? 'page' : undefined}
                      onClick={closeMobile}
                    >
                      {entry.title}
                    </Link>
                  ),
                )}
              </nav>

              <div className="mnav-foot">
                <a
                  href={NAV_ACTIONS.login.href}
                  className="mnav-btn mnav-btn--ghost"
                  onClick={closeMobile}
                >
                  {NAV_ACTIONS.login.title}
                </a>
                <a
                  href={NAV_ACTIONS.start.href}
                  className="mnav-btn mnav-btn--solid"
                  onClick={closeMobile}
                >
                  {NAV_ACTIONS.start.title}
                </a>
              </div>
            </div>,
            document.body,
          )
        : null}
    </nav>
  );
}

export default PublicNav;
