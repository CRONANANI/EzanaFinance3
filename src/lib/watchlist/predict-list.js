/**
 * Which watchlist an asset belongs on (Jan 1 2027). Ezana reads what the asset is (its class, and
 * its group inside it: precious metals, energy, memecoins) and compares that with each of the
 * member's lists: what the list is called and what it already holds. Plain rules, no model and no
 * request, so the answer is instant and can say why. Tested by scripts/check-watchlist-monitor.mjs.
 */
import { displayTicker } from '@/lib/watchlist/asset-classes';

/** One name for one asset: 'BTC' and 'BTCUSD', 'GC' and 'GC=F' are stored by different screens. */
export function assetKey({ type, ticker }) {
  const t = String(ticker || '').toUpperCase();
  const bare =
    type === 'crypto'
      ? t.replace(/(?<=.)USD$/, '')
      : type === 'commodity'
        ? t.replace(/=F$/, '')
        : t;
  return `${type}:${bare}`;
}

/* Each group: the list Ezana would make for it, the words a list about it uses, and its members. */
const GROUPS = {
  commodity: [
    {
      list: 'Precious Metals',
      about: 'precious metals',
      words: ['metal', 'metals', 'gold', 'silver', 'platinum', 'bullion'],
      members: ['GC', 'SI', 'PL', 'PA'],
    },
    {
      list: 'Industrial Metals',
      about: 'industrial metals',
      words: ['metal', 'metals', 'copper', 'industrial', 'aluminum'],
      members: ['HG', 'ALI'],
    },
    {
      list: 'Energy Commodities',
      about: 'energy',
      words: ['energy', 'oil', 'crude', 'gas', 'petroleum', 'fuel'],
      members: ['CL', 'BZ', 'NG', 'RB'],
    },
    {
      list: 'Agriculture',
      about: 'agriculture',
      words: ['agriculture', 'agricultural', 'farm', 'food', 'grain', 'grains', 'crop', 'crops'],
      members: ['ZW', 'ZC', 'ZS', 'KC', 'SB', 'CT'],
    },
  ],
  crypto: [
    {
      list: 'Memecoins',
      about: 'memecoins',
      words: ['meme', 'memes', 'memecoin', 'memecoins'],
      members: ['DOGE', 'SHIB', 'PEPE', 'WIF'],
    },
    {
      list: 'DeFi',
      about: 'decentralized finance',
      words: ['defi', 'decentralized', 'decentralised'],
      members: ['UNI', 'LINK'],
    },
    {
      list: 'Major Crypto',
      about: 'the largest coins',
      words: ['major', 'majors', 'large', 'blue'],
      members: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP'],
    },
    {
      list: 'Altcoins',
      about: 'smaller coins',
      words: ['alt', 'alts', 'altcoin', 'altcoins', 'layer'],
      members: ['ADA', 'AVAX', 'DOT', 'LTC', 'SUI', 'NEAR', 'APT', 'TRX'],
    },
  ],
};
const CLASS_WORDS = {
  crypto: ['crypto', 'cryptos', 'cryptocurrency', 'coin', 'coins', 'token', 'tokens', 'blockchain'],
  commodity: ['commodity', 'commodities', 'futures', 'materials'],
};
const CLASS_NAMES = { crypto: 'crypto assets', commodity: 'commodities' };

const wordsOf = (text) =>
  String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
const symbolOf = (item) => assetKey(item).split(':')[1];

export function groupOf(asset) {
  const symbol = symbolOf(asset);
  return (GROUPS[asset?.type] || []).find((g) => g.members.includes(symbol)) || null;
}

const nameOf = (item) => item.name || displayTicker(item.ticker);

function scoreList(list, asset, group) {
  const items = list.stocks || [];
  const title = new Set(wordsOf(list.label));
  const named = [...wordsOf(asset.name), symbolOf(asset).toLowerCase()].some(
    (w) => w.length > 2 && title.has(w),
  );
  const groupWord = group?.words.some((w) => title.has(w));
  const classWord = (CLASS_WORDS[asset.type] || []).some((w) => title.has(w));
  const peers = group ? items.filter((i) => i.type === asset.type && groupOf(i) === group) : [];
  const kin = items.filter((i) => i.type === asset.type);

  /* A list named for another group of the same class (wheat and "Precious Metals") is not for it,
     unless the name covers the whole class as well ("Major Crypto"). */
  const elsewhere =
    !named &&
    !groupWord &&
    (GROUPS[asset.type] || []).some((g) => g !== group && g.words.some((w) => title.has(w)));
  if (elsewhere && !classWord) return { score: 0, reason: '' };

  const score =
    (named ? 6 : 0) +
    (groupWord ? 5 : 0) +
    (classWord ? 4 : 0) +
    Math.min(peers.length, 3) * 3 +
    Math.min(kin.length, 3) +
    (items.length ? (kin.length / items.length) * 3 : 0);

  const reason = named
    ? `Its name mentions ${asset.name}.`
    : groupWord
      ? `Its name is about ${group.about}.`
      : peers.length
        ? `It already holds ${peers.slice(0, 2).map(nameOf).join(' and ')}.`
        : classWord
          ? `Its name is about ${CLASS_NAMES[asset.type]}.`
          : `It already holds ${kin.length === 1 ? nameOf(kin[0]) : `${kin.length} ${CLASS_NAMES[asset.type] || 'similar assets'}`}.`;
  return { score, reason };
}

/**
 * asset  { type, ticker, name }
 * lists  useWatchlists() lists
 * Returns { listId, reason } for the best of the member's lists, or { listId: null, label, reason }
 * with the name of a new list when none of them is about this kind of asset. A list that already
 * holds the asset is never suggested. A tie goes to the list that comes first.
 */
export function predictWatchlist(asset, lists) {
  const key = assetKey(asset);
  const group = groupOf(asset);
  let best = null;
  for (const list of lists || []) {
    if ((list.stocks || []).some((i) => assetKey(i) === key)) continue;
    const s = scoreList(list, asset, group);
    if (s.score > 0 && (!best || s.score > best.score)) best = { ...s, listId: list.id };
  }
  /* One stray coin on a list of shares does not make it a list for coins. */
  if (best && best.score >= 2) return { listId: best.listId, reason: best.reason };
  const label =
    group?.list || { crypto: 'Crypto', commodity: 'Commodities' }[asset.type] || 'New Watchlist';
  const other = listsHolding(asset, lists).length ? 'other ' : '';
  return {
    listId: null,
    label,
    reason: `You have no ${other}list for ${group?.about || CLASS_NAMES[asset.type] || 'this kind of asset'} yet.`,
  };
}

/** The lists that hold an asset, and the row in each (its stored ticker may be written another way). */
export function listsHolding(asset, lists) {
  const key = assetKey(asset);
  return (lists || [])
    .map((list) => ({ list, item: (list.stocks || []).find((i) => assetKey(i) === key) }))
    .filter((x) => x.item);
}
