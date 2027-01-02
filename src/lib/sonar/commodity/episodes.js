/**
 * Dated episodes that prices can be measured around (Jan 2 2027).
 *
 * Each holds what economic research needs and no more: a name, the month, where, which markets it touched, how it
 * could reach prices, and a public economic source. They are here for their weight in the market and the
 * spread of regions and kinds of disruption, in a fixed order, and never for how far prices went: several are
 * episodes after which prices fell. What prices did is worked out from the stored series and written nowhere here.
 *
 *   month    the first month in which markets could respond. The month before it is the baseline
 *   dated    what happened when, in words, where the month alone would mislead
 *   day      the day it began, for daily prices where they are on record
 *   touches  commodity groups with a direct link (universe.js `group`)
 *   output   countries whose oil production is compared before and after, where the record goes back that far
 */
const E = (id, name, month, kinds, region, touches, x) => ({
  id,
  name,
  month,
  kinds,
  region,
  touches,
  dated: null,
  day: null,
  output: [],
  priorTo: null,
  ...x,
});
const src = (publisher, title, url) => ({ publisher, title, url });
const NBER = src(
  'National Bureau of Economic Research',
  'US business cycle expansions and contractions',
  'https://www.nber.org/research/data/us-business-cycle-expansions-and-contractions',
);
const recession = (id, name, month, peak, match, mechanism) =>
  E(id, name, month, ['recession'], 'United States', ['oil', 'metal', 'coal', 'gas'], {
    dated: `US activity peaked in ${peak}`,
    mechanism,
    source: NBER,
    match,
  });

export const EPISODES = [
  E(
    'ukraine_2022',
    'Russia–Ukraine war',
    '2022-02',
    ['war', 'sanctions', 'trade', 'supply'],
    'Europe',
    ['oil', 'gas', 'coal', 'grain', 'fertilizer', 'metal', 'haven'],
    {
      day: '2022-02-24',
      dated: 'The full-scale invasion began on 24 February 2022',
      mechanism:
        'Supplies of oil, gas, coal, grain and fertilizer from two large exporters were at risk at once, when oil stocks were already low. Releases from reserves and weaker demand later eased oil.',
      output: ['RUS'],
      source: src(
        'US Energy Information Administration',
        'Review of crude oil prices in 2022',
        'https://www.eia.gov/todayinenergy/detail.php?id=55079',
      ),
      match:
        /\bukrain\w*|\brussia\w*\b.{0,24}\b(?:wars?|invasion|conflict)\b|\binvasion of ukraine\b/i,
    },
  ),
  E('gulf_1990', 'Gulf crisis', '1990-08', ['war', 'supply'], 'Persian Gulf', ['oil'], {
    dated: 'Iraq invaded Kuwait in August 1990',
    mechanism:
      'Exports from Iraq and Kuwait stopped. Other producers raised output, and concern eased once the fighting was short and supplies held.',
    source: src(
      'US Energy Information Administration',
      'Oil and petroleum products timeline',
      'https://www.eia.gov/kids/history-of-energy/timelines/oil-petroleum.php',
    ),
    match: /\bgulf (?:war|crisis)\b|\bkuwait\b|\bdesert storm\b/i,
  }),
  E('iraq_2003', 'Iraq war', '2003-03', ['war'], 'Persian Gulf', ['oil'], {
    dated: 'The invasion began on 20 March 2003',
    mechanism:
      'The war had been expected for months, so risk was in the price beforehand. Traders sold that premium as the war began and large losses of supply looked less likely.',
    source: src(
      'Oil & Gas Journal',
      'Markets whittle war premium ahead of US attack on Baghdad',
      'https://www.ogj.com/general-interest/article/17255310/market-watch-markets-whittle-war-premium-ahead-of-us-attack-on-baghdad',
    ),
    match: /\biraq war\b|\b(?:invasion of|war in) iraq\b/i,
  }),
  E('libya_2011', 'Libyan civil war', '2011-02', ['war', 'supply'], 'North Africa', ['oil'], {
    mechanism: 'Libyan exports were lost while the oil market was already tight.',
    output: ['LBY'],
    source: src(
      'US Energy Information Administration',
      'Review of Brent and the Libyan export disruption in 2011',
      'https://www.eia.gov/todayinenergy/detail.php?id=4550',
    ),
    match: /\blibya\w*/i,
  }),
  E('gaza_2023', 'Israel–Hamas war', '2023-10', ['war'], 'Middle East', ['oil'], {
    day: '2023-10-07',
    dated: 'The war began on 7 October 2023',
    mechanism:
      'Neither side is a large producer and oil kept flowing. The first rise faded as fear of a wider war eased and attention went back to demand.',
    source: src(
      'US Energy Information Administration',
      'Review of Brent prices in 2023',
      'https://www.eia.gov/todayinenergy/detail.php?id=61142',
    ),
    match: /\bgaza\b|\bhamas\b/i,
  }),
  E(
    'iran_2026',
    'Iran war',
    '2026-03',
    ['war', 'supply'],
    'Persian Gulf',
    ['oil', 'gas', 'fertilizer'],
    {
      day: '2026-02-28',
      dated:
        'Military action began on 28 February 2026, after the last trading day of that month, so March is the first month measured',
      mechanism:
        'Shipping through the Strait of Hormuz largely stopped, so Gulf producers cut output that could not be exported. Liquefied gas from the Gulf was held up too.',
      output: ['SAU', 'IRQ', 'ARE', 'KWT', 'IRN'],
      source: src(
        'US Energy Information Administration',
        'Crude oil and product prices in the first quarter of 2026',
        'https://www.eia.gov/todayinenergy/detail.php?id=67424',
      ),
      match: /\biran(?:ian)? (?:war|conflict)\b|\bwar (?:with|in|on|against) iran\b/i,
    },
  ),
  E(
    'abqaiq_2019',
    'Attack on Saudi oil plants',
    '2019-09',
    ['war', 'supply'],
    'Persian Gulf',
    ['oil'],
    {
      dated: 'The attack was on 14 September 2019',
      mechanism:
        'More than half of Saudi output stopped for days. It was restored within weeks and stocks covered exports, so a large one-day jump is small in the monthly average.',
      output: ['SAU'],
      source: src(
        'US Energy Information Administration',
        'Saudi outage affects crude oil and gasoline prices',
        'https://www.eia.gov/todayinenergy/detail.php?id=41413',
      ),
      match: /\babqaiq\b|\bsaudi (?:oil )?(?:attacks?|plants?|facilit\w+)\b/i,
    },
  ),
  E('iran_2025', 'Israel–Iran conflict', '2025-06', ['war'], 'Persian Gulf', ['oil'], {
    day: '2025-06-13',
    dated: 'It began on 13 June 2025 and a ceasefire followed within two weeks',
    mechanism: 'Prices jumped on the risk to Gulf supplies and fell back once a ceasefire held.',
    source: src(
      'US Energy Information Administration',
      'Petroleum prices in the second quarter of 2025',
      'https://www.eia.gov/todayinenergy/detail.php?id=65884',
    ),
    match: /\bisrael\w*\b.{0,12}\biran\w*|\b(?:twelve|12)[- ]day war\b/i,
  }),
  /* sanctions */
  E('iran_2018', 'US sanctions on Iran return', '2018-05', ['sanctions'], 'Iran', ['oil'], {
    mechanism:
      'Buyers cut purchases of Iranian oil before the sanctions took full effect in November.',
    output: ['IRN'],
    source: src(
      'US Energy Information Administration',
      'Iran has produced and exported less crude oil since the sanctions announcement',
      'https://www.eia.gov/todayinenergy/detail.php?id=37352',
    ),
    match: /\biran\w* sanctions?\b|\bsanctions? on iran\b/i,
  }),
  E('iran_2012', 'EU embargo on Iranian oil', '2012-07', ['sanctions'], 'Iran', ['oil'], {
    mechanism: 'Iranian exports fell by more than a third in 2012, while world supply grew.',
    output: ['IRN'],
    source: src(
      'US Energy Information Administration',
      'Sanctions reduced Iran’s oil exports and revenues in 2012',
      'https://www.eia.gov/todayinenergy/detail.php?id=11011',
    ),
    match: /\biran\w* sanctions?\b|\bsanctions? on iran\b/i,
  }),
  E(
    'russia_ban_2022',
    'EU ban on Russian oil by sea',
    '2022-12',
    ['sanctions'],
    'Russia',
    ['oil'],
    {
      day: '2022-12-05',
      dated: 'The ban and a price cap took effect on 5 December 2022',
      mechanism:
        'Announced half a year before, so trade had time to move. Russian oil found other buyers.',
      output: ['RUS'],
      source: src(
        'Bank of Finland',
        'Weekly review on Russia, 49/2022',
        'https://bofit.fi/en/monitoring/weekly/2022/vw202249_1',
      ),
      match:
        /\bprice cap\b|\bban on russian oil\b|\bsanctions? on russia\w*|\brussian? sanctions?\b/i,
    },
  ),
  /* trade in food */
  E('grain_2010', 'Russian grain export ban', '2010-08', ['trade'], 'Black Sea', ['grain'], {
    mechanism:
      'Drought cut the harvest and exports were stopped, so buyers turned to other suppliers.',
    source: src(
      'PBS NewsHour',
      'Russia wheat export ban pushes prices near two-year high',
      'https://www.pbs.org/newshour/economy/russia-export-ban-pushes-wheat-prices-near-two-year-high',
    ),
    match: /\brussia\w* (?:grain|wheat|export) ban\b/i,
  }),
  E('wheat_2022', 'Indian wheat export ban', '2022-05', ['trade'], 'South Asia', ['grain'], {
    mechanism: 'A second supplier closed while Ukrainian ports were shut.',
    source: src(
      'US Department of Agriculture',
      'India’s grain trade policies and world prices',
      'https://ers.usda.gov/sites/default/files/_laserfiche/publications/111465/ERR-352_Summary.pdf',
    ),
    match: /\bindia\w* wheat\b/i,
  }),
  E('rice_2023', 'Indian rice export ban', '2023-07', ['trade'], 'South Asia', ['rice'], {
    dated: 'The ban began on 20 July 2023',
    mechanism: 'India was the largest exporter, so buyers had to find rice elsewhere.',
    source: src(
      'US Department of Agriculture',
      'Global rice trade after India’s export restrictions',
      'https://www.ers.usda.gov/data-products/charts-of-note/107638',
    ),
    match: /\bindia\w* (?:rice|export ban)\b/i,
  }),
  E(
    'blacksea_2023',
    'End of the Black Sea grain deal',
    '2023-07',
    ['trade'],
    'Black Sea',
    ['grain'],
    {
      dated: 'Russia left the deal in July 2023',
      mechanism:
        'Ukrainian grain lost a protected sea route. Large harvests elsewhere kept supply up.',
      source: src(
        'PBS NewsHour',
        'Food prices after Russia ends the Ukraine grain deal',
        'https://www.pbs.org/newshour/economy/global-food-prices-rise-after-russia-ends-ukraine-grain-deal-and-india-restricts-rice-exports',
      ),
      match: /\bgrain deal\b|\bblack sea\b/i,
    },
  ),
  E(
    'redsea_2023',
    'Red Sea shipping attacks',
    '2023-11',
    ['trade', 'war'],
    'Red Sea',
    ['oil', 'gas'],
    {
      dated: 'Attacks on ships began in November 2023',
      mechanism:
        'Ships took the longer way round Africa, which raised freight costs more than it reduced supply.',
      source: src(
        'US Energy Information Administration',
        'Red Sea attacks increase shipping times and freight rates',
        'https://www.eia.gov/todayinenergy/detail.php?id=61363',
      ),
      match: /\bred sea\b|\bhouthi\w*/i,
    },
  ),
  /* recessions: the month after the peak, which is the first month of the recession */
  recession(
    'recession_2008',
    '2008 recession',
    '2008-01',
    'December 2007',
    /\b(?:2008|financial crisis|great recession)\b/i,
    'Oil and metals kept rising for half a year, then demand fell across the world.',
  ),
  recession(
    'recession_2020',
    '2020 recession',
    '2020-03',
    'February 2020',
    /\bcovid\w*|\bpandemic\b/i,
    'Travel and industry stopped within weeks, and support measures brought demand back quickly.',
  ),
  recession(
    'recession_2001',
    '2001 recession',
    '2001-04',
    'March 2001',
    /\bdot[- ]?com\b/i,
    'Industry slowed first and recovered late.',
  ),
  recession(
    'recession_1990',
    '1990 recession',
    '1990-08',
    'July 1990',
    /\b1990 recession\b/i,
    'It began in the month Iraq invaded Kuwait, so oil rose on supply while demand weakened.',
  ),
  recession(
    'recession_1981',
    '1981 recession',
    '1981-08',
    'July 1981',
    /\b1981\b/i,
    'High interest rates cut demand.',
  ),
  /* before Brent: measured on the benchmark of the time and shown on their own */
  E(
    'embargo_1973',
    'Arab oil embargo',
    '1973-10',
    ['war', 'sanctions', 'supply'],
    'Middle East',
    ['oil'],
    {
      priorTo: 'arab_light',
      mechanism:
        'Arab producers stopped shipments to countries that supported Israel, and producers raised posted prices.',
      source: src(
        'US Department of Energy',
        'Origins of the strategic petroleum reserve',
        'https://www.energy.gov/node/4040106',
      ),
      match: /\b(?:arab oil|oil) embargo\b|\byom kippur\b|\b1973\b/i,
    },
  ),
  E('iran_iraq_1980', 'Iran–Iraq war', '1980-09', ['war', 'supply'], 'Persian Gulf', ['oil'], {
    priorTo: 'arab_light',
    mechanism:
      'Output fell in both countries, after the Iranian revolution had already doubled prices.',
    source: src(
      'US Department of Energy',
      'Effects of the 1973 embargo, the Iranian revolution and the Iran–Iraq war',
      'https://www.osti.gov/servlets/purl/6797043',
    ),
    match: /\biran[-– ]+(?:and )?iraq war\b|\b1980\b/i,
  }),
];
export const EPISODE = Object.fromEntries(EPISODES.map((e) => [e.id, e]));
export const EPISODES_MAX = 6;

/**
 * The episodes for a question: those it names, then the ones of its kind that touch its market. A question that
 * names two or more gets those alone, because it asked to compare them.
 * @returns {{ main: object[], older: object[], named: boolean }}
 */
export function episodesFor({ kinds = [], named = [], group = null, years = null, asOf = null }) {
  const known = (e) => !asOf || e.month <= asOf;
  const asked = named.map((id) => EPISODE[id]).filter((e) => e && known(e));
  const older = asked.filter((e) => e.priorTo);
  const own = asked.filter((e) => !e.priorTo);
  const inYears = (e) =>
    !years || (e.month.slice(0, 4) >= years.from && e.month.slice(0, 4) <= years.to);
  const rest = EPISODES.filter(
    (e) => !e.priorTo && known(e) && inYears(e) && e.kinds.some((k) => kinds.includes(k)),
  );
  const close = rest.filter((e) => e.touches.includes(group));
  /* A market no episode of this kind touches directly is still measured around them, and the answer says so. */
  const pool = close.length > 1 ? close : rest;
  const main =
    own.length > 1 || (older.length && own.length)
      ? own
      : [...own, ...pool.filter((e) => !own.includes(e))].slice(0, EPISODES_MAX);
  return { main, older, named: asked.length > 0, direct: close.length > 1 };
}
