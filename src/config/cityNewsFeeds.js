/**
 * Verified official RSS feeds for the market-analysis city news engine.
 *
 * Every entry here was opened and checked on Dec 3 2026 (feed resolves, parses as RSS, items
 * carry a title, a link and a date). Only central-bank press feeds are listed: they are official
 * publications, the engine shows the headline and a link back to the institution and never
 * reproduces the release body. A feed is keyed by the ISO country codes it covers; the city
 * registry (cityNewsSources.js) attaches them to every city in those countries as `rss`.
 *
 * Do not add a feed without opening it first and recording the date. Never guess a URL.
 */

export const OFFICIAL_FEEDS = [
  {
    id: 'federal-reserve-press',
    publisher: 'Federal Reserve Board',
    publisherUrl: 'https://www.federalreserve.gov',
    url: 'https://www.federalreserve.gov/feeds/press_all.xml',
    format: 'rss2',
    countries: ['US'],
    topic: 'central-banks',
    rights: 'US government work. Headline and link shown, body not reproduced.',
    verifiedAt: '2026-12-03',
  },
  {
    id: 'bank-of-canada-press',
    publisher: 'Bank of Canada',
    publisherUrl: 'https://www.bankofcanada.ca',
    url: 'https://www.bankofcanada.ca/content_type/press-releases/feed/',
    format: 'rss1',
    countries: ['CA'],
    topic: 'central-banks',
    rights: 'Official release. Headline and link shown, body not reproduced.',
    verifiedAt: '2026-12-03',
  },
  {
    id: 'ecb-press',
    publisher: 'European Central Bank',
    publisherUrl: 'https://www.ecb.europa.eu',
    url: 'https://www.ecb.europa.eu/rss/press.html',
    format: 'rss2',
    countries: ['DE', 'FR', 'IE'],
    topic: 'central-banks',
    rights: 'Official release. Headline and link shown, body not reproduced.',
    verifiedAt: '2026-12-03',
  },
  {
    id: 'bank-of-england-news',
    publisher: 'Bank of England',
    publisherUrl: 'https://www.bankofengland.co.uk',
    url: 'https://www.bankofengland.co.uk/rss/news',
    format: 'rss2',
    countries: ['GB'],
    topic: 'central-banks',
    rights: 'Official release. Headline and link shown, body not reproduced.',
    verifiedAt: '2026-12-03',
  },
  {
    id: 'rba-media-releases',
    publisher: 'Reserve Bank of Australia',
    publisherUrl: 'https://www.rba.gov.au',
    url: 'https://www.rba.gov.au/rss/rss-cb-media-releases.xml',
    format: 'rss1',
    countries: ['AU'],
    topic: 'central-banks',
    rights: 'Official release. Headline and link shown, body not reproduced.',
    verifiedAt: '2026-12-03',
  },
  {
    id: 'boj-whats-new',
    publisher: 'Bank of Japan',
    publisherUrl: 'https://www.boj.or.jp/en/',
    url: 'https://www.boj.or.jp/en/rss/whatsnew.xml',
    format: 'rss2',
    countries: ['JP'],
    topic: 'central-banks',
    rights: 'Official release. Headline and link shown, body not reproduced.',
    verifiedAt: '2026-12-03',
    /* The BoJ feed also lists statistical spreadsheets; those are not news. */
    skipLinkPattern: '\\.(xlsx?|csv|zip)$',
  },
];

/** Feeds that cover a country code. */
export function feedsForCountry(countryCode) {
  const cc = String(countryCode || '').toUpperCase();
  return OFFICIAL_FEEDS.filter((f) => f.countries.includes(cc));
}
