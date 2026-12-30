/**
 * Notification tray (Nov 30 2026).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-notification-tray.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  externalDestination,
  notificationDestination,
  notificationSummary,
} from '../src/lib/notifications/destination.js';
import { notificationCategory } from '../src/lib/notifications/category.js';

test('outside links: https only, marked external, Ezana URLs stay internal', () => {
  const n = {
    type: 'market_news',
    content: 'Fed minutes out.\n↗ https://www.federalreserve.gov/minutes',
  };
  const d = notificationDestination(n);
  assert.equal(d.external, true);
  assert.equal(d.label, 'federalreserve.gov');
  assert.equal(notificationSummary(n.content), 'Fed minutes out.');
  assert.equal(externalDestination({ content: '↗ http://insecure.example' }), null);
  assert.equal(externalDestination({ content: '↗ javascript:alert(1)' }), null);
  const own = notificationDestination({ content: '↗ https://ezana.world/sonar' });
  assert.equal(own.external, undefined);
  assert.equal(own.href, '/sonar');
  /* "↳" stays internal-only. */
  assert.notEqual(
    notificationDestination({ content: '↳ https://evil.example' }).href,
    'https://evil.example',
  );
});

test('tray replaces the left bell and warns before leaving', () => {
  const nav = fs.readFileSync('src/components/Layout/Navbar.js', 'utf8');
  assert.doesNotMatch(nav, /<NavNotifications \/>/);
  assert.match(nav, /<NotificationTray \/>/);
  /* Dec 2 2026: on the left, first, with the checklist after it (swapped at Noah's request). */
  const left = nav.slice(
    nav.indexOf('className="nav-left-zone"'),
    nav.indexOf('className="nav-actions"'),
  );
  assert.ok(left.indexOf('<NotificationTray />') < left.indexOf('<GettingStartedChecklist />'));
  const tray = fs.readFileSync('src/components/nav/NotificationTray.jsx', 'utf8');
  for (const s of [
    'You are leaving Ezana',
    'NotificationStack',
    'onDismiss',
    'aria-modal="true"',
    "'noopener,noreferrer'",
  ])
    assert.ok(tray.includes(s), s);
});

test('every category has its own colour and icon; the list and Discard are there', () => {
  const types = [
    'market_news',
    'city_news',
    'inside-the-capitol',
    'portfolio_alerts',
    'watchlist',
    'community',
    'learning',
  ];
  const all = types.map((t) => notificationCategory(t));
  assert.equal(new Set(all.map((c) => c.tone)).size, types.length);
  assert.equal(new Set(all.map((c) => c.icon)).size, types.length);
  assert.equal(notificationCategory('other', 'Billing').label, 'Billing');
  const tray = fs.readFileSync('src/components/nav/NotificationTray.jsx', 'utf8');
  assert.match(tray, /discardLabel="Discard"/);
  assert.match(tray, /List view/);
});
