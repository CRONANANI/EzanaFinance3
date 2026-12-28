/**
 * Long-form Ezana Echo article: China's reactor construction against everyone
 * else's, prompted by a viral chart built on World Nuclear Association data.
 * The chart's numbers match the source; the article adds what a count hides:
 * size, stalled sites, cost, and what the US zero means.
 *
 * Sources are numbered inline ([[src:N]]) and current to December 28th, 2026.
 * WNA lists operable capacity net and capacity under construction gross, so
 * sums of the two are approximate and say so. Averages, shares and per-kilowatt
 * costs are Ezana arithmetic from the figures cited. Not investment advice.
 */
const WNA_TABLE =
  '[[src:1]]World Nuclear Association, World Nuclear Power Reactors & Uranium Requirements, updated December 22nd, 2026 · https://world-nuclear.org/information-library/facts-and-figures/world-nuclear-power-reactors-and-uranium-requireme[[/src]]';
const WNISR =
  '[[src:3]]World Nuclear Industry Status Report 2026, September 2026 · https://www.worldnuclearreport.org/IMG/pdf/wnisr2026-v1.pdf[[/src]]';
const WNA_USA =
  '[[src:5]]World Nuclear Association, Nuclear Power in the USA · https://world-nuclear.org/information-library/country-profiles/countries-t-z/usa-nuclear-power[[/src]]';
const WNA_CHINA =
  '[[src:7]]World Nuclear Association, Nuclear Power in China, updated December 14th, 2026 · https://world-nuclear.org/information-library/country-profiles/countries-a-f/china-nuclear-power[[/src]]';

export const chinaReactorBuildout2026 = {
  id: 'china-reactor-buildout-2026',
  title:
    'China Is Building More Reactors Than Everyone Else Combined, and the Viral Chart Still Flatters America’s Plans',
  excerpt:
    'China has 41 of the 81 reactors under construction worldwide; the United States has none. The viral chart is right. But it counts reactors, not size: America’s six planned units add up to about 1,000 megawatts, a tenth of what France’s six would deliver.',
  heroImage: {
    src: '/images/ezana-echo/china-reactor-buildout-2026-hero.png',
    alt: 'Illustration of 81 reactor domes on a dark plain at dusk, 41 glowing green on the left and 40 amber on the right, with cranes above them and one empty dashed plot in the front row.',
    caption:
      'Forty-one for China, 40 for everyone else, and one empty plot for the United States. Illustration: Ezana.',
    position: '62% 72%',
  },
  category: 'commodities-energy',
  subcategory: 'Nuclear',
  author: 'Ezana Finance Editorial',
  meta: {
    sectors: ['Utilities', 'Energy', 'Industrials'],
    industries: [
      'Electric Utilities',
      'Coal & Consumable Fuels',
      'Heavy Electrical Equipment',
      'Construction & Engineering',
    ],
    institutions: [
      'World Nuclear Association',
      'China National Nuclear Power',
      'TerraPower',
      'Westinghouse',
      'Cameco',
      'Brookfield',
      'GE Vernova',
      'Constellation Energy',
      'NextEra Energy',
      'Georgia Power',
    ],
    government: [
      'State Council of China',
      'US Department of Energy',
      'US Nuclear Regulatory Commission',
      'US Energy Information Administration',
    ],
    geos: ['China', 'United States', 'Russia', 'India', 'France'],
    assetClasses: ['Equities', 'Commodities'],
    themes: ['Nuclear Power', 'Energy Security', 'Industrial Policy', 'Uranium', 'Geopolitics'],
    datasets: [
      'World Nuclear Association reactor table',
      'World Nuclear Industry Status Report 2026',
      'Cameco uranium price series',
    ],
    markets: ['NYSE'],
    investors: [],
  },
  tickers: ['CCJ', 'BEP', 'GEV', 'CEG', 'NEE'],
  entities: {
    people: [],
    terms: [
      { id: 'first-concrete', label: 'First concrete' },
      { id: 'net-gross-capacity', label: 'Net and gross capacity' },
      { id: 'small-modular-reactor', label: 'Small modular reactor' },
      { id: 'uranium-term-price', label: 'Uranium term price' },
    ],
  },
  readTime: 5,
  publishedAt: '2026-12-28',
  listMeta: 'Dec 28th, 2026',
  featured: false,
  articleOfMonth: false,
  likes: 0,
  comments: 0,
  reads: 0,
  status: 'published',
  contentBlocks: [
    {
      type: 'paragraph',
      text: `China is building 41 nuclear reactors. The rest of the world is building 40. The United States is building none. A chart making that point spread on Instagram this week, and it is accurate: the figures match the World Nuclear Association’s table of December 22nd.${WNA_TABLE} What the chart cannot show is size. Counted in reactors, America’s plans look equal to those of France, at six each. Counted in power, they are about a tenth as large.`,
    },
    {
      type: 'stat-grid',
      stats: [
        { label: 'Under construction, China', value: '41', change: '51% of the world total' },
        { label: 'Everyone else', value: '40', change: 'Across 15 countries' },
        { label: 'United States', value: '0', change: 'First concrete due 2027' },
        { label: 'US fleet today', value: '94', change: 'Still the world’s largest' },
      ],
    },
    { type: 'heading', text: 'The count is right, and may already be old', level: 2 },
    {
      type: 'paragraph',
      text: 'The table may already be a reactor behind. China National Nuclear Power announced that it poured the first concrete for Unit 2 at Xuwei, in Jiangsu province, on December 27th.[[src:2]]Zhitong Finance via Moomoo, report of the China National Nuclear Power filing, December 27th, 2026 · https://moomoo.com/news/post/1008635005/china-national-nuclear-power-601985-sh-first-concrete-poured-for[[/src]] [[kw:first-concrete]]First concrete[[/kw]] is the moment a reactor officially counts as under construction. If nothing else has changed, China now has 42.',
    },
    {
      type: 'paragraph',
      text: `The pace is the striking part. The association lists nine Chinese starts in 2026 before Xuwei 2, about one every five weeks, and most use the same home-grown design, the Hualong One.${WNA_CHINA} The United States last began building new reactors in 2013. It started four. Two were finished at Vogtle in Georgia, and the other two, at the Summer plant in South Carolina, were abandoned.`,
    },
    {
      type: 'donut',
      figureLabel: 'FIG. 1 · HALF THE WORLD’S BUILDING SITES',
      kicker:
        'REACTORS UNDER CONSTRUCTION BY COUNTRY, DECEMBER 22ND, 2026 · HOVER A SLICE FOR DETAIL',
      hint: 'No other country has more than eight.',
      source:
        'World Nuclear Association, updated December 22nd, 2026. Does not include Xuwei 2, reported as started on December 27th.',
      unit: '',
      totalLabel: 'Reactors',
      slices: [
        {
          label: 'China',
          value: 41,
          color: 'var(--echo-chart-green)',
          detail: '46,570 MW gross',
        },
        { label: 'India', value: 8, color: 'var(--echo-chart-orange)', detail: '6,600 MW gross' },
        { label: 'Russia', value: 7, color: 'var(--echo-chart-blue)', detail: '5,244 MW gross' },
        {
          label: 'Egypt, South Korea and Turkey',
          value: 12,
          color: 'var(--echo-chart-purple)',
          detail: 'Four each',
        },
        {
          label: 'Ten other countries',
          value: 13,
          color: 'var(--text-muted)',
          detail: 'Two each in Japan, the UK and Ukraine; one each in the rest',
        },
      ],
    },
    {
      type: 'paragraph',
      text: `The lead is wider than it looks. The association’s 40 for everyone else includes six reactors where it says work is suspended: two in Ukraine, two in Japan, and one each in Argentina and Brazil. Leave those out and China leads 41 to 34. Other trackers draw the line elsewhere. The World Nuclear Industry Status Report, a critical annual review, counted 37 in China out of 73 worldwide in mid-2026.${WNISR} Every version puts China at about half or more.`,
    },
    { type: 'heading', text: 'Six reactors are not always six reactors', level: 2 },
    {
      type: 'paragraph',
      text: `The chart’s second half shows reactors planned, and there the count misleads. France and the United States each have six. France’s are large plants that together would supply 9,900 megawatts. America’s total 1,021. They are one 316-megawatt unit at Clinch River in Tennessee, TerraPower’s 345-megawatt plant at Kemmerer in Wyoming, and four [[kw:small-modular-reactor]]small reactors[[/kw]] of about 90 megawatts each at Long Mott in Texas.${WNA_USA}`,
    },
    {
      type: 'dossier-bars',
      figureLabel: 'FIG. 2 · HOW BIG IS A PLANNED REACTOR?',
      kicker: 'AVERAGE SIZE OF PLANNED REACTORS, MEGAWATTS GROSS · COUNT AND TOTAL UNDER EACH NAME',
      hint: 'The same count hides a tenfold difference in power.',
      source:
        'World Nuclear Association, updated December 22nd, 2026. Averages are Ezana arithmetic: planned capacity divided by planned reactors.',
      headers: ['Country', 'Planned', 'Average size', ''],
      rows: [
        {
          name: 'France',
          tag: '6 PLANNED',
          role: '9,900 MW in total.',
          anchor: '1,650 MW',
          anchorValue: 1650,
        },
        {
          name: 'China',
          tag: '38 PLANNED',
          role: '43,735 MW in total.',
          anchor: '1,151 MW',
          anchorValue: 1151,
        },
        {
          name: 'Russia',
          tag: '23 PLANNED',
          role: '22,345 MW in total.',
          anchor: '972 MW',
          anchorValue: 972,
        },
        {
          name: 'India',
          tag: '14 PLANNED',
          role: '8,275 MW in total.',
          anchor: '591 MW',
          anchorValue: 591,
        },
        {
          name: 'United States',
          tag: '6 PLANNED',
          role: '1,021 MW in total.',
          anchor: '170 MW',
          anchorValue: 170,
        },
      ],
    },
    {
      type: 'paragraph',
      text: 'The American zero needs a footnote too. TerraPower announced the start of construction at Kemmerer in April 2026, a month after regulators granted its permit.[[src:4]]World Nuclear News, "TerraPower starts construction of first US utility-scale advanced nuclear plant," April 23rd, 2026 · https://world-nuclear-news.org/articles/terrapower-starts-construction-of-first-us-utility-scale-advanced-nuclear-plant[[/src]] But that work is on the non-nuclear side of the site. The first safety-related concrete is planned for 2027, and until it is poured the official count stays at zero.',
    },
    { type: 'heading', text: 'When China passes the United States', level: 2 },
    {
      type: 'paragraph',
      text: `For now America still runs the largest fleet: 94 reactors and 97 gigawatts, against China’s 66 reactors and 66 gigawatts. It also gets more from it, 786 terawatt-hours in 2025 to China’s 450. The sites already under way would change the order. Add them to China’s fleet and it reaches roughly 113 gigawatts, though that sum mixes [[kw:net-gross-capacity]]net and gross[[/kw]] figures and runs slightly high. Beijing’s own target is 110 gigawatts by 2030.${WNA_CHINA}`,
    },
    {
      type: 'revision-ledger',
      figureLabel: 'FIG. 3 · THE FLEETS IF EVERY CURRENT SITE IS FINISHED',
      kicker:
        'NUCLEAR CAPACITY, GIGAWATTS · HOLLOW = OPERABLE TODAY · FILLED = PLUS REACTORS UNDER CONSTRUCTION · CLICK A ROW FOR THE RECORD',
      hint: 'China moves from second place to first without starting another reactor.',
      source:
        'World Nuclear Association, updated December 22nd, 2026. Operable capacity is net and capacity under construction is gross, so the totals are approximate. No retirements or restarts assumed.',
      scale: 'linear',
      unit: 'GW',
      rows: [
        {
          label: 'China',
          sub: '66 operable, 41 being built',
          before: 66.3,
          after: 112.8,
          beforeDisplay: '66.3 GW',
          afterDisplay: '112.8 GW',
          deltaDisplay: 'up 46.6',
          favorable: 'up',
          record: '66,273 MW net operable plus 46,570 MW gross under construction.',
        },
        {
          label: 'United States',
          sub: '94 operable, none being built',
          before: 97.0,
          after: 97.0,
          beforeDisplay: '97.0 GW',
          afterDisplay: '97.0 GW',
          deltaDisplay: 'no change',
          favorable: 'up',
          record:
            '96,952 MW net operable and nothing under construction. Restarts are not counted.',
        },
        {
          label: 'France',
          sub: '57 operable, none being built',
          before: 63.0,
          after: 63.0,
          beforeDisplay: '63.0 GW',
          afterDisplay: '63.0 GW',
          deltaDisplay: 'no change',
          favorable: 'up',
          record: '63,000 MW net operable. Its six planned reactors have not started.',
        },
        {
          label: 'Russia',
          sub: '34 operable, seven being built',
          before: 28.0,
          after: 33.2,
          beforeDisplay: '28.0 GW',
          afterDisplay: '33.2 GW',
          deltaDisplay: 'up 5.2',
          favorable: 'up',
          record: '27,969 MW net operable plus 5,244 MW gross under construction at home.',
        },
        {
          label: 'India',
          sub: '24 operable, eight being built',
          before: 7.9,
          after: 14.5,
          beforeDisplay: '7.9 GW',
          afterDisplay: '14.5 GW',
          deltaDisplay: 'up 6.6',
          favorable: 'up',
          record: '7,935 MW net operable plus 6,600 MW gross under construction.',
        },
      ],
      verdict:
        'On paper the crossover needs no new approvals, only that China finishes what it has started.',
    },
    {
      type: 'paragraph',
      text: `None of this makes China a nuclear-powered country. Reactors supplied 4.6% of its electricity in 2025, against 17.3% in the United States and 68.2% in France. Solar grew 40% that year to 1,162 terawatt-hours, more than twice what China’s reactors produced.${WNISR} Nuclear is the slower, steadier part of a much larger power build.`,
    },
    { type: 'heading', text: 'Why China can and America has not', level: 2 },
    {
      type: 'paragraph',
      text: `The gap is mostly practice, and practice shows up in cost. In July, China’s State Council approved eight reactors at an estimated 170 billion yuan, or $25.2 billion.[[src:8]]Nuclear Engineering International, "China approves eight new reactors," August 4th, 2026 · https://www.neimagazine.com/news/china-approves-eight-new-reactors/[[/src]] The last two reactors finished in the United States, Vogtle 3 and 4 in Georgia, were put at $30.34 billion in 2022.${WNA_USA} Per unit of capacity, that is about five times as much. The comparison is rough: one figure is a budget and the other came late in the job, and wages and accounting differ.`,
    },
    {
      type: 'dossier-table',
      figureLabel: 'FIG. 4 · EIGHT REACTORS OR TWO',
      kicker: 'WHAT ABOUT $25 TO $30 BILLION BUYS IN EACH COUNTRY · CLICK DOSSIER FOR THE WORKINGS',
      hint: 'China’s number is an estimate made before building; Georgia’s came near the end.',
      source:
        'Nuclear Engineering International; Construction Review; World Nuclear Association. Costs per kilowatt are Ezana estimates, rounded, and not adjusted for wages, financing or inflation.',
      headers: ['Project', 'What it is', 'Total cost', 'Cost per kilowatt', ''],
      rows: [
        {
          name: 'China, July 2026',
          tag: '8 REACTORS',
          role: 'Four sites approved in one meeting, about 10,300 MW.',
          anchor: '$25.2bn',
          keyRisk: 'About $2,400, as budgeted.',
          dossier: [
            {
              label: 'Workings',
              text: 'Four units at 1,217 MW, two at 1,543 MW, and two whose size was not published, assumed here at 1,200 MW each.',
            },
            {
              label: 'Check',
              text: 'The World Nuclear Association cites about $2,650 per kilowatt for the same design, from a 2015 company figure.',
            },
          ],
        },
        {
          name: 'Vogtle 3 and 4',
          tag: '2 REACTORS',
          role: 'Georgia, on the grid in April 2023 and March 2024, about 2,500 MW.',
          anchor: '$30.3bn',
          keyRisk: 'About $12,100, as estimated in 2022.',
          dossier: [
            {
              label: 'Workings',
              text: '$30.34 billion divided by two AP1000 units at 1,250 MW gross each.',
            },
            {
              label: 'Check',
              text: 'The estimate was over $28 billion in November 2021 and $30.34 billion by May 2022.',
            },
          ],
        },
      ],
    },
    {
      type: 'paragraph',
      text: 'Time follows the same pattern. Between 2012 and 2021, building a reactor took about six years in China and nine worldwide, according to the US Energy Information Administration.[[src:9]]US Energy Information Administration, "China’s nuclear power capacity nearly doubled since 2016" · https://www.eia.gov/todayinenergy/detail.php?id=67746[[/src]] China repeats a handful of designs, one after another, with crews that move from site to site. America stopped starting reactors for a decade and has to relearn.',
    },
    { type: 'heading', text: 'The other builder is Russia', level: 2 },
    {
      type: 'paragraph',
      text: `The map of who builds is narrower than the map of who buys. Russia has seven reactors under way at home, but its industry is building 29 in all, 22 of them in nine other countries, by the status report’s mid-2026 count. Of the 52 reactors started worldwide from 2020 to 2025, all but one were the work of Chinese or Russian companies.${WNISR} For a country that wants a new plant and has never built one, the practical choice of supplier has been short. That is the gap American, French and South Korean suppliers are trying to fill.`,
    },
    {
      type: 'paragraph',
      text: 'A reactor under construction is also not a reactor finished. At least 25 of the 73 projects in the same report were behind schedule. None of the 16 reactors connected to a grid between 2023 and 2025 was on time, and on average they took 10.9 years from first concrete to first power. China does better than that average, but its 41 sites are a pipeline, not a fleet. This year’s starts will mostly deliver electricity in the early 2030s.',
    },
    { type: 'heading', text: 'Where the money goes', level: 2 },
    {
      type: 'paragraph',
      text: 'China’s building boom is mostly closed to foreign investors in one sense: Chinese state companies design, build and run the plants. The fuel is different, because every new reactor anywhere adds to demand for uranium. The [[kw:uranium-term-price]]long-term contract price[[/kw]], which utilities pay, has not fallen in any month this year. It reached $98.50 a pound in November, up 14% since December 2025. The spot price rose 10%.[[src:10]]Cameco, uranium price series, to November 30th, 2026 · https://www.cameco.com/invest/markets/supply-demand[[/src]]',
    },
    {
      type: 'glow-line',
      figureLabel: 'FIG. 5 · THE PRICE OF FUEL',
      kicker: 'URANIUM, US$ PER POUND, MONTH-END, DECEMBER 2025 TO NOVEMBER 2026 · HOVER A MONTH',
      hint: 'Spot jumps around; the contract price only climbs.',
      source:
        'Cameco, averages of month-end prices published by UxC and TradeTech, to November 30th, 2026.',
      yLabel: 'US$ per pound',
      categories: [
        'Dec',
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
      ],
      series: [
        {
          key: 'term',
          label: 'Long-term price',
          color: 'var(--echo-chart-green)',
          values: [86.5, 89, 90, 91.5, 91.5, 94, 95.5, 95.5, 96.5, 96.5, 98, 98.5],
        },
        {
          key: 'spot',
          label: 'Spot price',
          color: 'var(--echo-chart-blue)',
          values: [81.55, 94.28, 86.95, 84.25, 86.35, 84.18, 85, 86.38, 89.68, 89.63, 91.55, 89.78],
        },
      ],
      annotations: [
        { x: 'Jan', y: 94.28, label: 'Spot high', sub: '$94.28' },
        { x: 'Nov', y: 98.5, label: 'Term', sub: '$98.50' },
      ],
    },
    {
      type: 'paragraph',
      text: `Washington is trying to catch up. The Department of Energy has offered up to $17.5 billion in conditional loans for five projects of two large reactors each, and wants ten under construction by 2030. A separate $80 billion partnership involves Westinghouse and its owners, Brookfield (BEP) and Cameco (CCJ), which also mines uranium. GE Vernova (GEV) co-developed the Kemmerer design. The quickest gains are restarts: Constellation (CEG) expects its Crane plant in Pennsylvania back in 2027, and NextEra (NEE) is aiming for early 2029 at Duane Arnold in Iowa.${WNA_USA} Restarts add power but never appear in a count of reactors being built.`,
    },
    {
      type: 'cta-callout',
      headline: 'Compare the power builders',
      body: 'Ask Ezana Sonar how much nuclear capacity each country is adding, which US utilities own the most reactors, or how uranium has moved this year. Answers come with sources.',
      ctaLabel: 'Open Ezana Sonar',
      ctaHref: '/sonar',
      ctaAuthGate: false,
    },
    { type: 'heading', text: 'What would change the picture', level: 2 },
    {
      type: 'paragraph',
      text: 'The base case is that China’s lead grows in 2027. It has approved 49 reactors since 2022.[[src:6]]Construction Review, "China Nuclear Power Projects Worth US$25 Billion Clear State Council Approval," August 2026 · https://constructionreviewonline.com/china-nuclear-power-projects-worth-us25-billion-clear-state-council-approval/[[/src]] The United States can end its zero with one pour of concrete in Wyoming, but one small reactor would not alter the balance. The test of the American plan is whether any of the ten large reactors breaks ground.',
    },
    {
      type: 'dossier-table',
      figureLabel: 'FIG. 6 · FOUR THINGS TO WATCH',
      kicker: 'THE SIGNAL, WHERE IT STANDS, AND WHAT WOULD PROVE THIS ARTICLE WRONG',
      hint: 'Count large American reactors, not announcements.',
      source: 'World Nuclear Association; Cameco; Construction Review. Thresholds are Ezana’s.',
      headers: ['Signal', 'Why it matters', 'Today', 'What would change the view', ''],
      rows: [
        {
          name: 'China’s fleet',
          tag: 'TARGET 2030',
          role: 'The 110-gigawatt goal needs most current sites finished on time.',
          anchor: '66 GW',
          keyRisk: 'Fewer than four reactors connected in 2027.',
          dossier: [
            {
              label: 'Pace needed',
              text: 'About 44 GW in four years, or roughly nine to ten large reactors a year.',
            },
          ],
        },
        {
          name: 'Kemmerer',
          tag: 'WYOMING',
          role: 'It would end the American zero.',
          anchor: '0 poured',
          keyRisk: 'First nuclear concrete slips past the end of 2027.',
          dossier: [
            { label: 'Status', text: 'Permit granted in March 2026; non-nuclear work under way.' },
          ],
        },
        {
          name: 'Large US reactors',
          tag: 'GOAL: 10',
          role: 'Only big plants close a gap measured in gigawatts.',
          anchor: 'None started',
          keyRisk: 'Two or more start by the end of 2028.',
          dossier: [
            {
              label: 'Status',
              text: 'Conditional loans of up to $17.5 billion were announced in June 2026.',
            },
          ],
        },
        {
          name: 'Uranium',
          tag: 'TERM PRICE',
          role: 'It shows whether utilities believe the build-out.',
          anchor: '$98.50/lb',
          keyRisk: 'The contract price falls for three months running.',
          dossier: [
            { label: 'Record', text: 'No monthly fall between December 2025 and November 2026.' },
          ],
        },
      ],
    },
    {
      type: 'paragraph',
      text: 'The viral chart asks who is building the most reactors, and China is the answer by any count. The more useful question for investors is who is building power, at what price, and how soon. On that measure the gap is larger than 41 to zero suggests, because America’s six planned reactors together would not match one of France’s.',
    },
    {
      type: 'cta-callout',
      headline: 'See what is driving US demand',
      body: 'Our report on the datacenter power crunch covers the other half of the story: why American electricity demand is rising again, and who gets paid to supply it.',
      ctaLabel: 'Read the power report',
      ctaHref: '/ezana-echo/datacenter-power-crunch-2026',
      ctaAuthGate: false,
    },
  ],
  globeRail: {
    metric: {
      title: 'URANIUM LONG-TERM PRICE, US$ PER POUND',
      data: [
        { x: 0, y: 86.5 },
        { x: 1, y: 95.5 },
        { x: 2, y: 98.5 },
      ],
      startLabel: 'Dec 2025 · $86.50',
      endLabel: 'Nov 2026 · $98.50',
      note: 'Cameco month-end averages for December 2025, June 2026 and November 2026.',
    },
    cities: [
      {
        name: 'Xuwei',
        region: 'Jiangsu',
        country: 'China',
        lat: 34.6,
        lng: 119.5,
        impact:
          'First concrete for Unit 2 was reported poured on December 27th, 2026, which may lift China’s count to 42.',
      },
      {
        name: 'Kemmerer',
        region: 'Wyoming',
        country: 'United States',
        lat: 41.79,
        lng: -110.54,
        impact:
          'TerraPower’s 345-megawatt plant has its permit. First safety-related concrete is planned for 2027.',
      },
      {
        name: 'Vogtle',
        region: 'Georgia',
        country: 'United States',
        lat: 33.14,
        lng: -81.76,
        impact:
          'Units 3 and 4, the last reactors finished in the United States, were put at $30.34 billion in 2022.',
      },
    ],
  },
};

export default chinaReactorBuildout2026;
