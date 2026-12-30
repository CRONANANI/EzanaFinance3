/**
 * How a notification's category looks: its name, its icon and its colour token. The colour is
 * never the only sign of a category: the icon and the name are always beside it.
 */
const CATEGORY = {
  market_news: { label: 'Market', icon: 'bi-graph-up', tone: 'var(--chart-cat-3)' },
  city_news: { label: 'City news', icon: 'bi-geo-alt', tone: 'var(--chart-cat-7)' },
  'inside-the-capitol': {
    label: 'Inside the Capitol',
    icon: 'bi-bank',
    tone: 'var(--chart-cat-4)',
  },
  portfolio_alerts: { label: 'Portfolio', icon: 'bi-briefcase', tone: 'var(--emerald-text)' },
  watchlist: { label: 'Watchlist', icon: 'bi-star', tone: 'var(--orange)' },
  community: { label: 'Community', icon: 'bi-people', tone: 'var(--chart-cat-6)' },
  learning: { label: 'Learning', icon: 'bi-mortarboard', tone: 'var(--gold)' },
};
const OTHER = { label: 'Notification', icon: 'bi-bell', tone: 'var(--text-primary)' };

export function notificationCategory(type, name) {
  const c = CATEGORY[type] || { ...OTHER, label: name || OTHER.label };
  /* A step towards the text colour, so every hue reads on the page in light and dark. */
  return { ...c, tone: `color-mix(in oklab, ${c.tone} 78%, var(--text-primary))` };
}
