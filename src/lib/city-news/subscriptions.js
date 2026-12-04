/**
 * City subscription rules (Dec 4 2026). Pure, shared by the API route, the drawer and
 * scripts/check-city-news.mjs.
 */
import { CITIES, PANEL_ID_TO_CITY_ID } from '@/config/cityNewsSources';

export const SUBSCRIPTION_TOPICS = [
  'all',
  'markets',
  'central-banks',
  'economy',
  'companies',
  'regulation',
];
export const SUBSCRIPTION_FREQUENCIES = ['breaking', 'daily', 'weekly'];
/* Email digests need a CASL-compliant sender, category switch and unsubscribe link that do not
   exist yet; the channel is accepted by the schema but refused here until they do. */
export const SUBSCRIPTION_CHANNELS = ['in_app', 'push'];
/* Abuse cap on followed cities per user. Unrelated to any provider quota. */
export const MAX_SUBSCRIPTIONS = 25;

export const FREQUENCY_LABELS = {
  breaking: 'Breaking news only',
  daily: 'Daily digest',
  weekly: 'Weekly digest',
};
export const TOPIC_OPTION_LABELS = {
  all: 'All relevant topics',
  markets: 'Markets and exchanges',
  'central-banks': 'Central banks',
  economy: 'Local economy',
  companies: 'Companies and industry',
  regulation: 'Regulation',
};

/** Canonical city id from a hyphenated id, a legacy snake_case key or a map panel id. */
export function resolveCityId(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase();
  if (!s) return null;
  if (CITIES[s]) return s;
  const hy = s.replace(/_/g, '-');
  if (CITIES[hy]) return hy;
  const fromPanel = PANEL_ID_TO_CITY_ID[s] || PANEL_ID_TO_CITY_ID[s.replace(/[-_]/g, '')];
  return fromPanel && CITIES[fromPanel] ? fromPanel : null;
}

/** Map panel id for a city id (inverse of PANEL_ID_TO_CITY_ID). */
export function panelIdForCity(cityId) {
  const hit = Object.entries(PANEL_ID_TO_CITY_ID).find(([, id]) => id === cityId);
  return hit ? hit[0] : null;
}

/**
 * Validate a subscription payload. Returns { ok, value } or { ok: false, error }.
 * Unknown topics/channels are rejected rather than dropped, so a client bug is visible.
 */
export function validateSubscription(input = {}) {
  const cityId = resolveCityId(input.cityId);
  if (!cityId) return { ok: false, error: 'Unknown city.' };

  let topics = Array.isArray(input.topics) ? [...new Set(input.topics.map(String))] : ['all'];
  if (!topics.length) return { ok: false, error: 'Choose at least one topic.' };
  if (topics.some((t) => !SUBSCRIPTION_TOPICS.includes(t)))
    return { ok: false, error: 'Unknown topic.' };
  if (topics.includes('all')) topics = ['all'];

  const frequency = input.frequency == null ? 'daily' : String(input.frequency);
  if (!SUBSCRIPTION_FREQUENCIES.includes(frequency))
    return { ok: false, error: 'Unknown frequency.' };

  const channels = Array.isArray(input.channels)
    ? [...new Set(input.channels.map(String))]
    : ['in_app'];
  if (!channels.length) return { ok: false, error: 'Choose at least one delivery channel.' };
  if (channels.includes('email'))
    return { ok: false, error: 'Email delivery is not available yet.' };
  if (channels.some((c) => !SUBSCRIPTION_CHANNELS.includes(c)))
    return { ok: false, error: 'Unknown delivery channel.' };

  const enabled = input.enabled == null ? true : input.enabled === true;
  return { ok: true, value: { cityId, topics, frequency, channels, enabled } };
}

/** Does a subscription want an article with this topic? */
export function wantsTopic(sub, topic) {
  const t = sub?.topics || ['all'];
  return t.includes('all') || t.includes(topic);
}

export function cityLabel(cityId) {
  return CITIES[cityId]?.name || cityId;
}
