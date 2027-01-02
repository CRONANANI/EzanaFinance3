/**
 * The commodity prices Sonar compares (Jan 2 2027): one id for each benchmark, with what it is a price of.
 *
 * All are monthly averages in US dollars of the day, from the World Bank's commodity price data that Ezana
 * already stores (macro_series_values, source `pinksheet`). Each stands for one market. European, American and
 * Asian gas are three markets and never one, and Brent and WTI are two.
 *
 *   key      the stored series
 *   unit     what the price is for
 *   group    the market it belongs to, for the episodes that touch it (episodes.js)
 *   from     the first month used. Earlier months of the stored series describe something else
 *   why      how a supply shock could reach it. A mechanism, and not a finding
 */
const C = (id, label, name, unit, group, why, x = {}) => ({
  id,
  label,
  key: `PINK:${name}`,
  unit,
  group,
  why,
  from: '1960-01',
  note: null,
  ...x,
});

export const COMMODITIES = [
  C(
    'brent',
    'Brent crude',
    'Crude oil, Brent',
    'a barrel',
    'oil',
    'The world benchmark for oil that moves by sea.',
    {
      from: '1987-05',
    },
  ),
  C(
    'wti',
    'US crude (WTI)',
    'Crude oil, WTI',
    'a barrel',
    'oil',
    'The US benchmark. It follows Brent unless oil cannot leave the US easily.',
    {
      from: '1986-01',
    },
  ),
  C(
    'gas_eu',
    'European gas',
    'Natural gas, Europe',
    'per million Btu',
    'gas',
    'Depends on pipeline supply and on ships of liquefied gas, so a lost supplier is hard to replace quickly.',
    {
      note: 'For much of its history European gas was sold on contracts that followed oil, so older figures look closer to oil than today’s market is.',
    },
  ),
  C(
    'gas_us',
    'US gas',
    'Natural gas, US',
    'per million Btu',
    'gas',
    'Mostly supplied at home, so it often does not follow Europe or Asia.',
  ),
  C(
    'lng_jp',
    'Japanese LNG',
    'Liquefied natural gas, Japan',
    'per million Btu',
    'gas',
    'Many Japanese contracts are priced from oil, with a delay of some months.',
    {
      from: '1977-01',
    },
  ),
  C(
    'coal',
    'Australian coal',
    'Coal, Australian',
    'a tonne',
    'coal',
    'Power stations can burn coal when gas is scarce, and coal has supply problems of its own.',
    {
      from: '1970-01',
    },
  ),
  C(
    'wheat',
    'Wheat',
    'Wheat, US HRW',
    'a tonne',
    'grain',
    'Depends on harvests and on ports staying open. Fuel and fertilizer are costs.',
  ),
  C(
    'maize',
    'Corn',
    'Maize',
    'a tonne',
    'grain',
    'Depends on harvests and trade, and some is made into fuel.',
  ),
  C(
    'rice',
    'Rice (Thai)',
    'Rice, Thai 5%',
    'a tonne',
    'rice',
    'Little of it is traded, so an export ban moves the price.',
  ),
  C(
    'soybeans',
    'Soybeans',
    'Soybeans',
    'a tonne',
    'grain',
    'Depends on harvests in the Americas and on demand for feed.',
  ),
  C(
    'sunflower',
    'Sunflower oil',
    'Sunflower oil',
    'a tonne',
    'grain',
    'A large part comes from Ukraine and Russia.',
    {
      from: '2002-02',
    },
  ),
  C(
    'urea',
    'Urea fertilizer',
    'Urea',
    'a tonne',
    'fertilizer',
    'Made from natural gas, so gas is most of its cost.',
  ),
  C(
    'dap',
    'Phosphate fertilizer',
    'DAP',
    'a tonne',
    'fertilizer',
    'Needs ammonia, which is made from gas, and phosphate rock.',
    {
      from: '1967-01',
    },
  ),
  C(
    'potash',
    'Potash',
    'Potassium chloride **',
    'a tonne',
    'fertilizer',
    'Mined in a few countries, so access to them matters more than gas.',
  ),
  C(
    'gold',
    'Gold',
    'Gold',
    'an ounce',
    'haven',
    'Can gain when investors want safety, and lose when real interest rates or the dollar rise.',
  ),
  C(
    'silver',
    'Silver',
    'Silver',
    'an ounce',
    'haven',
    'Held for safety like gold, and used in industry.',
  ),
  C(
    'platinum',
    'Platinum',
    'Platinum',
    'an ounce',
    'metal',
    'Mined in few countries and used mostly in industry.',
  ),
  C(
    'copper',
    'Copper',
    'Copper',
    'a tonne',
    'metal',
    'Follows building and industry, so weak demand can outweigh a supply problem.',
  ),
  C(
    'aluminium',
    'Aluminum',
    'Aluminum',
    'a tonne',
    'metal',
    'Smelting uses a great deal of power, so energy is a large cost.',
  ),
  C('nickel', 'Nickel', 'Nickel', 'a tonne', 'metal', 'Mined and refined in few countries.'),
  C(
    'iron_ore',
    'Iron ore',
    'Iron ore, cfr spot',
    'a tonne',
    'metal',
    'Follows steel making, above all in China.',
  ),
  C(
    'arab_light',
    'Arabian Light crude',
    'Crude oil, Dubai',
    'a barrel',
    'oil',
    'The contemporary benchmark before Brent was traded.',
    {
      /* The series holds another crude after this, so it is used for the years before and for nothing else. */
      until: '1984-12',
      hidden: true,
      note: 'Before Brent was a benchmark. Saudi Arabian Light, which the World Bank publishes in its Dubai series up to 1984. Often a price set by producers, so it moves in steps.',
    },
  ),
];
export const COMMODITY = Object.fromEntries(COMMODITIES.map((c) => [c.id, c]));
/** What a question is compared with when it names nothing. */
export const COMPARED = [
  'brent',
  'gas_eu',
  'gas_us',
  'lng_jp',
  'coal',
  'wheat',
  'maize',
  'sunflower',
  'urea',
  'dap',
  'gold',
  'copper',
  'aluminium',
  'nickel',
];
export const COMMODITY_SOURCE = 'World Bank commodity price data, monthly averages';

const W = [
  [/\b(?:wti|west texas)\b/i, ['wti']],
  [/\bbrent\b/i, ['brent']],
  [/\b(?:oil|crude|petroleum)\b(?! (?:seeds?|palm))/i, ['brent']],
  [/\benergy\b/i, ['brent']],
  [/\beuropean (?:natural )?gas\b/i, ['gas_eu']],
  [/\b(?:henry hub|us (?:natural )?gas)\b/i, ['gas_us']],
  [/\b(?:natural gas|gas (?:prices?|markets?)|lng|liquefied)\b/i, ['gas_eu', 'gas_us', 'lng_jp']],
  [/\bcoal\b/i, ['coal']],
  [/\b(?:wheat|grains?|food|agricultur\w+|crops?)\b/i, ['wheat']],
  [/\b(?:corn|maize)\b/i, ['maize']],
  [/\brice\b/i, ['rice']],
  [/\bsoy\w*\b/i, ['soybeans']],
  [/\bsunflower\b/i, ['sunflower']],
  [/\bfertili[sz]ers?\b/i, ['urea', 'dap', 'potash']],
  [/\burea\b/i, ['urea']],
  [/\bpotash\b/i, ['potash']],
  [/\b(?:gold|bullion)\b/i, ['gold']],
  [/\bsilver\b/i, ['silver']],
  [/\bplatinum\b/i, ['platinum']],
  [/\bcopper\b/i, ['copper']],
  [/\balumini?um\b/i, ['aluminium']],
  [/\bnickel\b/i, ['nickel']],
  [/\biron ore\b/i, ['iron_ore']],
  [/\b(?:industrial|base) metals?\b/i, ['copper', 'aluminium', 'nickel']],
];
/** The commodities a question names, in the order it names them. */
export function commoditiesIn(text) {
  const q = String(text || '').replace(
    /\b(?:sunflower|palm|soybean|vegetable|olive) oil\b/gi,
    (m) => (/sunflower/i.test(m) ? 'sunflower' : ' '),
  );
  const found = W.map(([re, ids]) => ({ at: q.search(re), ids })).filter((x) => x.at >= 0);
  const ids = [...new Set(found.sort((a, b) => a.at - b.at).flatMap((x) => x.ids))];
  /* "WTI crude" and "Brent oil" name one benchmark. */
  return ids.includes('wti') && !/\bbrent\b/i.test(q) ? ids.filter((i) => i !== 'brent') : ids;
}
