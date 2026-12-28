/**
 * Long-form Ezana Echo article: the December 28th, 2026 US strikes on Cuba and
 * what is, and is not, known about Washington's interest in the island's
 * minerals. Nickel and cobalt are documented; coltan is not on the US
 * Geological Survey's list for Cuba, and the piece says so plainly.
 *
 * Fact guard: no public evidence shows minerals motivated the strikes. US
 * interest is described only through documented acts (sanctions, a fuel
 * license, non-objection to the Gillon talks) and attributed reporting.
 *
 * Sources are numbered inline ([[src:N]]) and current to midday December 28th,
 * 2026. Shares, percentage changes, contained metal and gross values are Ezana
 * arithmetic from the figures cited here. Not investment advice.
 */
const USGS_COBALT =
  '[[src:4]]US Geological Survey, Mineral Commodity Summaries 2026, Cobalt · https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-cobalt.pdf[[/src]]';
const USGS_CUBA =
  '[[src:5]]US Geological Survey, National Minerals Information Center, Cuba · https://www.usgs.gov/centers/national-minerals-information-center/cuba[[/src]]';
const USGS_TANTALUM =
  '[[src:6]]US Geological Survey, Mineral Commodity Summaries 2026, Tantalum · https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-tantalum.pdf[[/src]]';
const USGS_NICKEL =
  '[[src:7]]US Geological Survey, Mineral Commodity Summaries 2026, Nickel · https://pubs.usgs.gov/periodicals/mcs2026/mcs2026-nickel.pdf[[/src]]';
const SHERRITT_Q3 =
  '[[src:10]]Sherritt International, third quarter 2026 report · https://sherritt.com/wp-content/uploads/2026/11/Q3-2026-Interim-Report-Final.pdf[[/src]]';
const SHERRITT_DEC =
  '[[src:12]]Sherritt International, interim financing and operations update, December 18th, 2026 · https://www.thecanadianpressnews.ca/businesswire_press_releases/sherritt-completes-interim-financing-with-ad-hoc-group-of-sherritt-noteholders-and-provides-updates-on/article_b4b91439-8b04-55c1-b961-8008e7a28b75.html[[/src]]';

export const usStrikesCubaNickelCobaltColtan2026 = {
  id: 'us-strikes-cuba-nickel-cobalt-coltan-2026',
  title:
    'US Strikes Cuba: Nickel and Cobalt Are Already in Washington’s Sights, but Coltan Is Not on Record',
  excerpt:
    'US jets hit Havana on December 28th over drones, not mines. But Washington had already sanctioned Cuba’s nickel industry and licensed fuel for its biggest mine. Cuba holds 500,000 tonnes of cobalt, the fifth-largest reserve on earth. Coltan, the mineral many now mention, does not appear in US geological records for the island.',
  heroImage: {
    src: '/images/ezana-echo/us-strikes-cuba-nickel-cobalt-coltan-2026-hero.png',
    alt: 'Illustration of an island cut open at dusk: green and blue ore glows in red earth beneath palms and a processing plant, one pocket is outlined but empty, and two jets cross the sky.',
    caption:
      'Green for nickel, blue for cobalt, and an empty pocket where the coltan is supposed to be. Illustration: Ezana.',
    position: '70% 45%',
  },
  category: 'commodities-energy',
  subcategory: 'Critical Minerals',
  author: 'Ezana Finance Editorial',
  meta: {
    sectors: ['Materials', 'Industrials'],
    industries: ['Diversified Metals & Mining', 'Aerospace & Defense', 'Electrical Components'],
    institutions: [
      'Sherritt International',
      'Moa Nickel',
      'Gillon Capital',
      'Moa Bay Mining',
      'Glencore',
      'Vale',
      'CMOC',
      'Chilean Cobalt',
    ],
    government: [
      'US Department of State',
      'US Department of the Treasury',
      'US Geological Survey',
      'US Southern Command',
      'Government of Cuba',
    ],
    geos: [
      'Cuba',
      'United States',
      'Canada',
      'Democratic Republic of the Congo',
      'Indonesia',
      'Australia',
      'Rwanda',
    ],
    assetClasses: ['Commodities', 'Equities'],
    themes: ['Geopolitics', 'Critical Minerals', 'Sanctions', 'Supply Chains', 'Import Dependence'],
    datasets: ['USGS Mineral Commodity Summaries 2026', 'Sherritt third quarter 2026 report'],
    markets: ['LME', 'TSX'],
    investors: [],
  },
  tickers: ['SHERF', 'GLNCY', 'VALE', 'CMCLF', 'COBA'],
  entities: {
    people: [
      { id: 'donald-trump', label: 'Donald Trump', role: 'President of the United States' },
      { id: 'pete-hegseth', label: 'Pete Hegseth', role: 'US Defense Secretary' },
      { id: 'miguel-diaz-canel', label: 'Miguel Díaz-Canel', role: 'President of Cuba' },
      { id: 'marco-rubio', label: 'Marco Rubio', role: 'US Secretary of State' },
      {
        id: 'marjorie-taylor-greene',
        label: 'Marjorie Taylor Greene',
        role: 'Former US Representative, Georgia',
      },
      {
        id: 'ray-washburne',
        label: 'Ray Washburne',
        role: 'Investor linked to Gillon Capital; former Trump administration official',
      },
    ],
    terms: [
      { id: 'laterite-ore', label: 'Laterite ore' },
      { id: 'coltan', label: 'Coltan' },
      { id: 'mineral-reserves', label: 'Mineral reserves' },
      { id: 'secondary-sanctions', label: 'Secondary sanctions' },
      { id: 'ofac-specific-license', label: 'OFAC specific license' },
      { id: 'helms-burton-act', label: 'Helms-Burton Act' },
      { id: 'supply-chain-chokepoint', label: 'Supply-chain chokepoint' },
      { id: 'critical-minerals-list', label: 'Critical minerals list' },
    ],
  },
  readTime: 6,
  publishedAt: '2026-12-28',
  listMeta: 'Dec 28th, 2026',
  featured: true,
  articleOfMonth: true,
  likes: 0,
  comments: 0,
  reads: 0,
  status: 'published',
  contentBlocks: [
    {
      type: 'paragraph',
      text: 'The United States bombed Havana at 2 a.m. Eastern on December 28th, 2026. The stated target was drones: officials said F-35s hit four warehouse units holding Cuban aerial and underwater drones, and President [[person:donald-trump]]Donald Trump[[/person]] said the jets dropped 32 guided bombs.[[src:1]]CBS News, "U.S. military launches strikes against Cuba following weeks of anticipated action," December 28th, 2026 · https://www.cbsnews.com/news/cuba-us-military-strikes/[[/src]] Within hours, attention had turned to what lies under the other end of the island. Cuba does have minerals Washington cares about. They are nickel and cobalt. The third name in circulation, coltan, appears nowhere in the US Geological Survey’s record of what Cuba produces.',
    },
    {
      type: 'stat-grid',
      stats: [
        {
          label: 'Cuban cobalt reserves',
          value: '500,000 t',
          change: 'Fifth-largest in the world',
        },
        { label: 'Cuban nickel mined, 2024', value: '44,000 t', change: '1.2% of world output' },
        { label: 'Coltan listed for Cuba', value: 'None', change: 'USGS country record' },
        { label: 'Finished metal from Moa ore', value: 'Zero', change: 'Sherritt, Q3 2026' },
      ],
    },
    { type: 'heading', text: 'What was hit, and what was not', level: 2 },
    {
      type: 'paragraph',
      text: 'The strike fell on Havana’s port. The mines are at Moa, in Holguín province, roughly 500 miles to the east. Defense Secretary [[person:pete-hegseth]]Pete Hegseth[[/person]] said Cuba had been covertly buying and testing attack drones, but offered no evidence, according to Al Jazeera, which called it the most direct US attack on the island since the Bay of Pigs in 1961.[[src:2]]Al Jazeera, "US launches strike against Cuba, Trump says," December 28th, 2026 · https://www.aljazeera.com/news/2026/12/28/trump-says-us-launched-strike-against-cuba[[/src]] President [[person:miguel-diaz-canel]]Miguel Díaz-Canel[[/person]] said one person was injured and denied that Cuba holds offensive weapons meant for the United States. Two US officials told CBS News that no further strikes were planned.',
    },
    {
      type: 'paragraph',
      text: 'We found no US official publicly naming minerals as a reason. The best-known version of that theory came on December 24th from [[person:marjorie-taylor-greene]]Marjorie Taylor Greene[[/person]], the former congresswoman, who asked on X whether the aim was Cuba’s nickel and cobalt for the AI race with China. She put it as a question and offered no evidence that the administration had discussed it.[[src:3]]Political.org, "Greene Links Trump’s Cuba Push to AI Race With China," December 24th, 2026 · https://political.org/2026/12/24/greene-links-trumps-cuba-push-to-ai-race-with-china-citing-nickel-and-cobalt-reserves/[[/src]] What can be documented is narrower and still significant: a year of US decisions about who may mine, fuel and own Cuban nickel.',
    },
    {
      type: 'wall-timeline',
      figureLabel: 'FIG. 1 · THE MINERALS CAME FIRST',
      kicker:
        'US ACTIONS AND THE MOA MINE, FEBRUARY TO DECEMBER 2026 · CLICK A PLAQUE FOR THE RECORD',
      hint: 'Cuba’s nickel industry was under US sanctions nearly eight months before the bombs.',
      source:
        'White House; US Department of State; Sherritt International reports and releases; CiberCuba; CBS News. Dates are placed to the nearest week.',
      startYear: 2026,
      endYear: 2027,
      windows: [
        {
          id: 'squeeze',
          label: 'Fuel squeeze and sanctions',
          from: 2026.12,
          to: 2026.8,
          color: 'var(--echo-chart-orange)',
        },
        {
          id: 'license',
          label: 'Licensed, idle',
          from: 2026.8,
          to: 2026.98,
          color: 'var(--echo-chart-blue)',
        },
      ],
      plaques: [
        {
          year: 2026.13,
          lane: 0,
          label: 'Feb 17th · Fuel runs short',
          detail:
            'Sherritt cuts back operations at Moa after being told that planned fuel deliveries will not arrive.',
        },
        {
          year: 2026.33,
          lane: 1,
          label: 'May 1st · Executive order',
          detail:
            'Executive Order 14404 allows sanctions on foreign companies working in Cuba’s energy, defense, metals and mining, financial and security sectors.',
        },
        {
          year: 2026.35,
          lane: 2,
          label: 'May 7th · Moa sanctioned',
          detail:
            'The State Department designates Moa Nickel. Sherritt suspends its direct participation the same day.',
        },
        {
          year: 2026.47,
          lane: 0,
          label: 'Late June · Mine stops',
          detail:
            'Mining and processing at Moa end for lack of fuel and supplies. The Alberta refinery runs out of Cuban feed on June 22nd.',
        },
        {
          year: 2026.71,
          lane: 1,
          label: 'Sep 17th · Four more names',
          detail:
            'The State Department sanctions four state companies that service, engineer, research and survey Cuban nickel.',
        },
        {
          year: 2026.8,
          lane: 2,
          label: 'Oct 19th · Fuel license',
          detail:
            'The US Treasury licenses fuel and sulphur deliveries to Moa. A further license is needed before the mine can restart.',
        },
        {
          year: 2026.98,
          lane: 0,
          label: 'Dec 28th · Strikes',
          detail:
            'US F-35s hit warehouse units at the port of Havana. The stated target is Cuba’s drone and missile program.',
        },
      ],
    },
    { type: 'heading', text: 'Nickel and cobalt, yes. Coltan, no', level: 2 },
    {
      type: 'paragraph',
      text: `Cuba’s metal sits in [[kw:laterite-ore]]laterite[[/kw]], a soft red ore formed where tropical rain weathers iron-rich rock. It carries nickel and cobalt together. The USGS estimates Cuba mined 44,000 tonnes of nickel and 3,450 tonnes of cobalt in 2024, and reports 112 million tonnes of ore reserves at Moa, grading 1.01% nickel and 0.12% cobalt.${USGS_CUBA} That works out to about 1.13 million tonnes of nickel and 134,000 tonnes of cobalt in the ground at one mine.`,
    },
    {
      type: 'paragraph',
      text: `[[kw:coltan]]Coltan[[/kw]] is a different thing. It is the trade name for columbite-tantalite, the ore of tantalum, used in capacitors and jet-engine alloys. The USGS country record for Cuba lists about 20 mineral products, from zeolites to marble, and neither coltan, tantalum nor niobium is among them.${USGS_CUBA} Its world tantalum table does not list Cuba either. About half of mined tantalum came from the Democratic Republic of the Congo in 2025, with Rwanda and Nigeria next.${USGS_TANTALUM} The likeliest source of the mix-up is simple: Congo is famous for both cobalt and coltan, and the two words sound alike. An absence from the tables does not prove that no trace exists, but there is no reported Cuban coltan to want.`,
    },
    {
      type: 'dossier-table',
      figureLabel: 'FIG. 2 · THREE MINERALS, CHECKED',
      kicker: 'WHAT THE PUBLIC RECORD SHOWS FOR EACH · CLICK DOSSIER FOR THE EVIDENCE',
      hint: 'The US needs all three. Cuba offers two.',
      source:
        'USGS Mineral Commodity Summaries 2026 and Cuba country page; US Department of State; Sherritt International.',
      headers: ['Mineral', 'What it is for', 'Mined in Cuba, 2024', 'On the Cuban record?', ''],
      rows: [
        {
          name: 'Nickel',
          tag: 'IN CUBA',
          role: 'Stainless steel, superalloys and batteries.',
          anchor: '44,000 t',
          keyRisk: 'Yes. Moa’s ore grades 1.01% nickel.',
          dossier: [
            {
              label: 'US need',
              text: 'Imports covered an estimated 41% of US consumption in 2025.',
            },
            {
              label: 'US action',
              text: 'Moa Nickel was sanctioned in May 2026 and four more nickel companies in September.',
            },
          ],
        },
        {
          name: 'Cobalt',
          tag: 'IN CUBA',
          role: 'Jet-engine superalloys and batteries.',
          anchor: '3,450 t',
          keyRisk: 'Yes. Reserves of 500,000 tonnes, fifth in the world.',
          dossier: [
            {
              label: 'US need',
              text: 'Imports covered an estimated 79% of US consumption in 2025.',
            },
            {
              label: 'US action',
              text: 'Cobalt comes out of the same sanctioned Moa ore. The September action was framed around nickel.',
            },
          ],
        },
        {
          name: 'Coltan',
          tag: 'NOT LISTED',
          role: 'The ore of tantalum, used in capacitors and alloys.',
          anchor: 'none',
          keyRisk: 'No. Absent from the USGS tables for Cuba and for tantalum.',
          dossier: [
            {
              label: 'US need',
              text: 'The US relies on imports for 100% of its tantalum, with Australia the main source of ore.',
            },
            {
              label: 'US action',
              text: 'We found no mention of coltan or tantalum in the Cuba sanctions announcements reviewed for this article.',
            },
          ],
        },
      ],
    },
    { type: 'heading', text: 'How big the prize is', level: 2 },
    {
      type: 'paragraph',
      text: `In cobalt, Cuba’s position is real. Its 500,000 tonnes of [[kw:mineral-reserves]]reserves[[/kw]] are 4.2% of the world total and seven times what the United States holds. Only Congo, Australia, Russia and Indonesia have more.${USGS_COBALT} In output, Cuba is minor. It mined an estimated 2,000 tonnes in 2025, down 42% in a year and under 1% of world supply. Congo mined 230,000.`,
    },
    {
      type: 'dossier-bars',
      figureLabel: 'FIG. 3 · WHO HOLDS THE COBALT',
      kicker: 'COBALT RESERVES, TONNES · 2025 MINE OUTPUT UNDER EACH NAME',
      hint: 'Cuba ranks fifth in the ground and far lower at the mine gate.',
      source:
        'US Geological Survey, Mineral Commodity Summaries 2026. 2025 output is estimated. Selected countries.',
      headers: ['Country', 'Mined in 2025', 'Reserves', ''],
      rows: [
        {
          name: 'DR Congo',
          tag: '50%',
          role: '230,000 tonnes mined.',
          anchor: '6,000,000',
          anchorValue: 6000000,
        },
        {
          name: 'Australia',
          tag: '14%',
          role: '3,700 tonnes mined.',
          anchor: '1,700,000',
          anchorValue: 1700000,
        },
        {
          name: 'Russia',
          tag: '7%',
          role: '7,700 tonnes mined.',
          anchor: '800,000',
          anchorValue: 800000,
        },
        {
          name: 'Indonesia',
          tag: '6%',
          role: '44,000 tonnes mined.',
          anchor: '760,000',
          anchorValue: 760000,
        },
        {
          name: 'Cuba',
          tag: '4%',
          role: '2,000 tonnes mined, down from 3,450 in 2024.',
          anchor: '500,000',
          anchorValue: 500000,
        },
        {
          name: 'Canada',
          tag: '2%',
          role: '3,500 tonnes mined.',
          anchor: '220,000',
          anchorValue: 220000,
        },
        {
          name: 'United States',
          tag: '0.6%',
          role: '300 tonnes mined.',
          anchor: '70,000',
          anchorValue: 70000,
        },
      ],
    },
    {
      type: 'paragraph',
      text: `Nickel is a weaker case. World mines produced about 3.9 million tonnes in 2025, and Indonesia alone supplied 2.6 million of them. The average London price has fallen from $25,815 a tonne in 2022 to about $15,000 in 2025.${USGS_NICKEL} At the third-quarter 2026 prices Sherritt reports, the metal in Moa’s ore has a gross value near $26 billion: about $19 billion of nickel and $8 billion of cobalt, before rounding. That is not what the mine is worth. It ignores the cost of digging, processing and refining, and the metal lost along the way.`,
    },
    { type: 'heading', text: 'What Washington has actually done', level: 2 },
    {
      type: 'paragraph',
      text: 'The interest shows up in paperwork. On May 1st, Executive Order 14404 opened the way to sanctions on foreign companies in Cuba’s metals and mining sector.[[src:8]]White House, Executive Order 14404 of May 1st, 2026 · https://www.whitehouse.gov/wp-content/uploads/2026/05/eo-14404.pdf[[/src]] Six days later, Secretary of State [[person:marco-rubio]]Marco Rubio[[/person]] designated Moa Nickel, the joint venture between Cuba and Canada’s Sherritt International. The threat of [[kw:secondary-sanctions]]secondary sanctions[[/kw]] did the rest: Sherritt suspended its direct role that day. In September the department sanctioned four more companies, under a fact sheet that named Cuba’s “mineral wealth” in its title and called nickel a critical source of revenue for the government.[[src:9]]US Department of State, fact sheet of September 17th, 2026, as republished by GlobalSecurity.org · https://www.globalsecurity.org/wmd/library/news/cuba/cuba-260917-state02.htm[[/src]] That language is about cutting off money, not acquiring metal.',
    },
    {
      type: 'paragraph',
      text: `The result was a shutdown. Moa stopped at the end of June, and Sherritt’s refinery in Fort Saskatchewan, Alberta, ran out of feed on June 22nd. It made no finished nickel or cobalt in the third quarter.${SHERRITT_Q3}`,
    },
    {
      type: 'revision-ledger',
      figureLabel: 'FIG. 4 · FROM THOUSANDS OF TONNES TO NONE',
      kicker:
        'SHERRITT’S REPORTED FINISHED METAL OUTPUT, TONNES · HOLLOW = 2025 · FILLED = 2026 · CLICK A ROW FOR BOTH VALUES',
      hint: 'By the third quarter, nothing was left to disrupt.',
      source: 'Sherritt International, third quarter 2026 report. Changes are Ezana arithmetic.',
      scale: 'sqrt',
      unit: 't',
      rows: [
        {
          label: 'Nickel, nine months',
          sub: 'January to September',
          before: 8804,
          after: 3204,
          beforeDisplay: '8,804 t',
          afterDisplay: '3,204 t',
          deltaDisplay: 'down 64%',
          favorable: 'up',
          record: '8,804 tonnes in the first nine months of 2025, against 3,204 tonnes in 2026.',
        },
        {
          label: 'Cobalt, nine months',
          sub: 'January to September',
          before: 940,
          after: 348,
          beforeDisplay: '940 t',
          afterDisplay: '348 t',
          deltaDisplay: 'down 63%',
          favorable: 'up',
          record: '940 tonnes in the first nine months of 2025, against 348 tonnes in 2026.',
        },
        {
          label: 'Nickel, third quarter',
          sub: 'July to September',
          before: 2426,
          after: 0,
          beforeDisplay: '2,426 t',
          afterDisplay: '0 t',
          deltaDisplay: 'stopped',
          favorable: 'up',
          record: '2,426 tonnes in the third quarter of 2025, against none in 2026.',
        },
        {
          label: 'Cobalt, third quarter',
          sub: 'July to September',
          before: 228,
          after: 0,
          beforeDisplay: '228 t',
          afterDisplay: '0 t',
          deltaDisplay: 'stopped',
          favorable: 'up',
          record: '228 tonnes in the third quarter of 2025, against none in 2026.',
        },
      ],
      verdict:
        'Sanctions and a fuel shortage had already taken this supply off the market six months before the strikes.',
    },
    { type: 'heading', text: 'The deal waiting behind the sanctions', level: 2 },
    {
      type: 'paragraph',
      text: 'Then came a buyer. On May 20th, Sherritt signed a non-binding term sheet with Gillon Capital that could give the Dallas firm 55% of its shares. The State and Treasury departments told Sherritt they did not object to the talks, though any deal needs their approval.[[src:11]]Sherritt International, term sheet announcement, May 20th, 2026 · https://sherritt.com/sherritt-provides-further-update-on-activities-in-cuba-announces-non-binding-term-sheet-and-positive-engagement-with-department-of-state/[[/src]] Gillon is linked to [[person:ray-washburne]]Ray Washburne[[/person]], a former Trump administration official.[[src:16]]Translating Cuba, "Sherritt Partners with Gillon Capital to Obtain a License to Ship Fuel to Cuba," 2026 · https://translatingcuba.com/sherritt-partners-with-gillon-capital-to-obtain-a-license-to-ship-fuel-to-cuba/[[/src]] In October the Treasury issued an [[kw:ofac-specific-license]]OFAC license[[/kw]] for fuel and sulphur to reach Moa. So the same government that shut the mine now decides whether it reopens and who may own it. None of this shows that the strikes were ordered to help a deal, and as of December 10th no final agreement had been signed.[[src:17]]Sherritt International, pro rata offer to noteholders, December 10th, 2026 · https://sherritt.com/sherritt-announces-pro-rata-offer-to-sherritt-noteholders/[[/src]]',
    },
    {
      type: 'paragraph',
      text: `Hurdles remain. Moa Bay Mining holds a US-certified claim to the property under the [[kw:helms-burton-act]]Helms-Burton Act[[/kw]], and the parties are in talks to settle it. Sherritt puts the cost of a restart above C$500 million, far more than the roughly C$50 million it has just raised, and hopes for a restart license in the first quarter of 2027.${SHERRITT_DEC} Separately, USA Today has reported that the administration pressed Havana this year to give up control of state industries, mining among them, in exchange for relief from sanctions.[[src:13]]CubaHeadlines, summary of the USA Today investigation, December 2026 · https://www.cubaheadlines.com/articles/348155[[/src]] That is the strongest reported sign of direct interest in Cuba’s mines, and it predates the bombing.`,
    },
    {
      type: 'cta-callout',
      headline: 'Trace the sanctions yourself',
      body: 'Ask Ezana Sonar who has been sanctioned in Cuba’s nickel industry, which countries supply US cobalt, or how a Moa restart would change the numbers. Answers come with sources.',
      ctaLabel: 'Open Ezana Sonar',
      ctaHref: '/sonar',
      ctaAuthGate: false,
    },
    { type: 'heading', text: 'Why the United States would want it at all', level: 2 },
    {
      type: 'paragraph',
      text: `The need is genuine. Nickel, cobalt and tantalum are all on the US [[kw:critical-minerals-list]]critical minerals list[[/kw]]. Imports covered an estimated 79% of American cobalt use in 2025, and about half of that cobalt goes into superalloys, mainly for jet engines.${USGS_COBALT} The dependence is most complete for tantalum, the metal in coltan, but Washington’s suppliers there are elsewhere: Australia provided 64% of US ore imports from 2021 to 2024.${USGS_TANTALUM}`,
    },
    {
      type: 'dossier-bars',
      figureLabel: 'FIG. 5 · WHAT AMERICA HAS TO IMPORT',
      kicker: 'NET IMPORTS AS A SHARE OF US CONSUMPTION, 2025 ESTIMATES, %',
      hint: 'Tantalum is the most import-dependent of the three, and the one Cuba does not offer.',
      source:
        'US Geological Survey, Mineral Commodity Summaries 2026: net import reliance as a share of apparent consumption.',
      headers: ['Metal', 'Cuba’s role', 'Import share', ''],
      rows: [
        {
          name: 'Tantalum',
          tag: 'FROM COLTAN',
          role: 'No Cuban supply on record.',
          anchor: '100%',
          anchorValue: 100,
        },
        {
          name: 'Cobalt',
          tag: 'IN CUBA',
          role: 'About 1% of world mine output in 2024.',
          anchor: '79%',
          anchorValue: 79,
        },
        {
          name: 'Nickel',
          tag: 'IN CUBA',
          role: 'About 1% of world mine output in 2024.',
          anchor: '41%',
          anchorValue: 41,
        },
      ],
    },
    {
      type: 'paragraph',
      text: 'Cuba would help less than the reserve ranking suggests. Even at its 2024 rate, the whole island’s cobalt equals about 36% of one year of US consumption, and it cannot simply be shipped north: the ore needs a refinery built for it, and Sherritt’s is in Canada. Critics of the minerals theory also point to ample low-cost supply from Indonesia and Congo and to the poor state of Cuba’s mines.[[src:14]]Yahoo News, "What Trump really wants with Cuba," December 27th, 2026 · https://www.yahoo.com/news/politics/articles/trump-really-wants-cuba-171326441.html[[/src]] The better argument for Cuba is strategic. It is 90 miles from Florida, and its ore does not have to pass through the Congolese [[kw:supply-chain-chokepoint]]chokepoint[[/kw]].',
    },
    { type: 'heading', text: 'Who is exposed, and what to watch', level: 2 },
    {
      type: 'paragraph',
      text: 'Sherritt (SHERF in New York over-the-counter trading) is the one listed company whose fortunes turn on Cuba, and it is a distressed one, with its credit facility in default at the third-quarter report. For the large producers, Moa is a rounding error. Glencore (GLNCY) and CMOC (CMCLF) mine cobalt in Congo, and Vale (VALE) mines nickel in Canada and Indonesia. Chilean Cobalt (COBA), an early-stage developer working with Glencore on a supply chain for the Americas, is a small bet on the same theme: cobalt from closer to home. Markets took the strikes calmly, with the S&P 500 down about half a percent in early trading on Monday.[[src:15]]Yahoo Finance, stock market live updates, December 28th, 2026 · https://finance.yahoo.com/markets/live/stock-market-today-monday-december-28-dow-sp-500-nasdaq-cuba-strike-143308358.html[[/src]]',
    },
    {
      type: 'scenario-chain',
      figureLabel: 'FIG. 6 · THREE PATHS FOR MOA',
      kicker:
        'EACH CHAIN RUNS FROM A 2027 SIGNAL TO WHAT IT MEANS FOR CUBAN NICKEL AND COBALT · RANGES ARE THE MINE’S OWN RECORD, NOT FORECASTS',
      hint: 'The first thing to watch is a license, not a battlefield.',
      source:
        'Sherritt International, third quarter 2026 report and December 18th, 2026 update; USGS for output. Scenarios are Ezana’s.',
      scenarios: [
        {
          id: 'base',
          label: 'BASE CASE · STILL IDLE',
          tone: 'base',
          range: 'no output',
          steps: [
            { label: 'No restart license by March 31st', sub: 'Washington keeps its leverage' },
            { label: 'Restart money not raised', sub: 'more than C$500 million needed' },
          ],
          result: { value: 'Moa stays shut', sub: 'no change to world supply' },
        },
        {
          id: 'alt',
          label: 'ALTERNATIVE · LICENSED RESTART',
          tone: 'alt',
          range: 'up to 3,450 t cobalt a year',
          steps: [
            { label: 'Restart license issued', sub: 'Gillon gains a board seat' },
            { label: 'Property claim settled', sub: 'Moa Bay, Gillon, Sherritt' },
          ],
          result: { value: 'US-approved ownership', sub: 'about 1% of world cobalt' },
        },
        {
          id: 'bear',
          label: 'BEAR CASE · ESCALATION',
          tone: 'bear',
          range: 'no output',
          steps: [
            { label: 'Cuba retaliates', sub: 'Trump has warned of a far heavier attack' },
            { label: 'Fuel deliveries stop', sub: 'licensed or not' },
          ],
          result: { value: 'Mine out of reach', sub: 'for any owner' },
        },
      ],
      killSwitch:
        'If a US official states on the record that access to Cuban minerals was an aim of the strikes, or a document shows it, the central caution of this article no longer holds.',
    },
    {
      type: 'paragraph',
      text: 'The base case is that Cuba’s nickel and cobalt stay in the ground into 2027, held there by a license, a legal claim and a bill of more than C$500 million. The bombs did not hit the mines, and no public evidence says the mines are why they fell. But the United States has spent nearly eight months deciding who can touch them. That story is real, and it does not need coltan to be worth following.',
    },
    {
      type: 'cta-callout',
      headline: 'See who controls the rest',
      body: 'Our critical minerals report maps the countries that hold the reserves behind batteries, chips and defense, from Congo’s cobalt to Indonesia’s nickel.',
      ctaLabel: 'Read the minerals report',
      ctaHref: '/ezana-echo/critical-minerals-reserve-concentration-2026',
      ctaAuthGate: false,
    },
  ],
  globeRail: {
    metric: {
      title: 'LME NICKEL, ANNUAL AVERAGE, US$ PER TONNE, 2023 TO 2025',
      data: [
        { x: 0, y: 21495 },
        { x: 1, y: 16812 },
        { x: 2, y: 15000 },
      ],
      startLabel: '2023 · $21,495',
      endLabel: '2025 · $15,000',
      note: 'USGS Mineral Commodity Summaries 2026. The 2025 figure is an estimate.',
    },
    cities: [
      {
        name: 'Havana',
        region: 'Havana',
        country: 'Cuba',
        lat: 23.14,
        lng: -82.36,
        impact:
          'US F-35s struck four warehouse units at the port on December 28th, 2026. Cuba’s president reported one person injured.',
      },
      {
        name: 'Moa',
        region: 'Holguín',
        country: 'Cuba',
        lat: 20.66,
        lng: -74.94,
        impact:
          'Home of the nickel and cobalt mine idle since the end of June, with 112 million tonnes of ore reserves.',
      },
      {
        name: 'Fort Saskatchewan',
        region: 'Alberta',
        country: 'Canada',
        lat: 53.71,
        lng: -113.21,
        impact:
          'Sherritt’s refinery ran out of Cuban feed on June 22nd, 2026 and made no finished nickel or cobalt in the third quarter.',
      },
    ],
  },
};

export default usStrikesCubaNickelCobaltColtan2026;
