/**
 * Ezana Echo — keyword registry.
 *
 * Keywords are pedagogically-relevant terms surfaced inside articles. When a
 * reader clicks one, a popup opens with a short definition + a visual template
 * (timeline / comparison / formula / schema) + a link to a learning-center course.
 *
 * To add a keyword:
 *   1. Add an entry to KEYWORDS keyed by slug
 *   2. Reference it in article text using [[kw:slug]]display text[[/kw]]
 */

export const KEYWORDS = {
  /* ════════════════════════════════════════════════════════════════════════
     Sector Dominance article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'sector-rotation': {
    id: 'sector-rotation',
    term: 'Sector Rotation',
    definition:
      'The pattern of investors moving capital between different sectors of the economy as economic conditions change. Different sectors tend to outperform at different stages of the business cycle.',
    template: 'schema',
    templateData: {
      title: 'Sectors that lead at each economic stage',
      nodes: [
        {
          label: 'Early recovery',
          sectors: ['Technology', 'Consumer Discretionary'],
          color: '#10b981',
        },
        { label: 'Mid-expansion', sectors: ['Industrials', 'Materials'], color: '#3b82f6' },
        { label: 'Late expansion', sectors: ['Energy', 'Financials'], color: '#f59e0b' },
        {
          label: 'Recession',
          sectors: ['Utilities', 'Consumer Staples', 'Healthcare'],
          color: '#a855f7',
        },
      ],
    },
    realWorld:
      'The article shows sector rotation playing out across CENTURIES instead of business cycles. The same logic applies on shorter timescales: when interest rates fall, defensive sectors lose favor and growth sectors take the lead.',
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Sector Analysis',
  },

  antitrust: {
    id: 'antitrust',
    term: 'Antitrust Law',
    definition:
      'Federal laws designed to prevent monopolies, cartels, and anti-competitive business practices. The Sherman Act (1890) and Clayton Act (1914) are the foundations of US antitrust regulation, used to break up Standard Oil, AT&T, and others.',
    template: 'timeline',
    templateData: {
      title: 'Major US antitrust actions',
      events: [
        { year: '1890', label: 'Sherman Act passed', detail: 'First federal antitrust law' },
        { year: '1911', label: 'Standard Oil broken up', detail: 'Split into 34 companies' },
        { year: '1914', label: 'Clayton Act passed', detail: 'Strengthened Sherman Act' },
        { year: '1982', label: 'AT&T breakup', detail: 'Created the "Baby Bells"' },
        {
          year: '2001',
          label: 'Microsoft case settled',
          detail: 'Avoided breakup, restricted practices',
        },
        {
          year: '2024+',
          label: 'Big Tech scrutiny',
          detail: 'Google, Amazon, Apple, Meta cases ongoing',
        },
      ],
    },
    realWorld:
      "When the article describes Standard Oil being broken up in 1911 into 34 companies, Exxon, Chevron, Mobil, Amoco, that's antitrust law in action. The same legal framework is now being applied to today's tech giants.",
    courseId: 'stocks-advanced-7',
    courseTitle: 'Macroeconomics for Traders',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Fiber Optic Cable article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'producer-price-index': {
    id: 'producer-price-index',
    term: 'Producer Price Index (PPI)',
    definition:
      'The PPI measures the average change over time in selling prices received by domestic producers. Unlike CPI (which tracks consumer prices), PPI captures price movements at the wholesale/factory level, before goods reach retail shelves.',
    template: 'comparison',
    templateData: {
      title: 'PPI vs CPI',
      headers: ['Metric', 'What it measures', 'Who uses it'],
      rows: [
        {
          label: 'PPI',
          cells: ['Prices received by producers', 'Manufacturers, commodity traders'],
        },
        { label: 'CPI', cells: ['Prices paid by consumers', 'Fed policy, wage negotiations'] },
      ],
      footnote:
        'Rising PPI often leads CPI, factory price increases eventually pass through to consumers.',
    },
    realWorld:
      "When the PPI for fiber optic cable rises, it signals that demand is outrunning supply at the factory level. Cable installers and data center operators will soon pay more, which flows into Corning's revenue and margins.",
    courseId: 'macro-indicators-2',
    courseTitle: 'Understanding Economic Indicators',
  },

  'compound-annual-growth-rate': {
    id: 'compound-annual-growth-rate',
    term: 'CAGR (Compound Annual Growth Rate)',
    definition:
      'CAGR measures the mean annual growth rate of an investment or market over a specified time period longer than one year. It smooths out volatility to show a steady trajectory, useful for comparing growth across different time horizons.',
    template: 'formula',
    templateData: {
      formula: 'CAGR = (End Value / Start Value)^(1/n) – 1',
      example: {
        title: 'Fiber optic market example',
        substitution: 'Start (2024): $6.7B · End (2034): $30.6B · Years: 10 · CAGR: ~16.4%',
      },
    },
    realWorld:
      'A 16% CAGR means the fiber optic cable market roughly doubles every 4.5 years. For investors, CAGR is more honest than "total growth" because it accounts for compounding and time.',
    courseId: 'valuation-101-3',
    courseTitle: 'Growth Rate Analysis',
  },

  'multicore-fiber': {
    id: 'multicore-fiber',
    term: 'Multicore Fiber (MCF)',
    definition:
      'An optical fiber strand containing multiple light-carrying cores within a single 125-micron cladding. Traditional fiber has one core; MCF packs 4+ cores in the same diameter, multiplying data density without increasing cable bulk.',
    template: 'comparison',
    templateData: {
      title: 'Single-core vs Multicore fiber',
      headers: ['Type', 'Cores', 'Density', 'Use case'],
      rows: [
        { label: 'Single-core', cells: ['1', '1× baseline', 'Telecom backhaul, submarine cables'] },
        { label: 'MCF (4-core)', cells: ['4', '4× density', 'AI data centers, rack-to-rack'] },
      ],
      footnote: "Corning's MCF reduces cable count by 75% in data center deployments.",
    },
    realWorld:
      "When a data center needs to connect 100,000 GPU racks, the difference between 1-core and 4-core fiber is the difference between 200,000 cable runs and 50,000. That's not just cost savings, it's physical space savings in conduits and trays.",
    courseId: 'tech-fundamentals-6',
    courseTitle: 'Fiber Optic Technology Basics',
  },

  hyperscale: {
    id: 'hyperscale',
    term: 'Hyperscale',
    definition:
      'Refers to the massive scale at which cloud providers (Meta, Amazon, Microsoft, Google) build and operate infrastructure. Hyperscale data centers have 100,000+ servers and are designed for horizontal scaling, adding capacity by adding more identical units.',
    template: 'comparison',
    templateData: {
      title: 'Hyperscale vs enterprise data centers',
      headers: ['Feature', 'Enterprise', 'Hyperscale'],
      rows: [
        { label: 'Servers', cells: ['100–10,000', '100,000–1,000,000+'] },
        { label: 'Capex', cells: ['$5M–$50M', '$500M–$2B+'] },
        { label: 'Operators', cells: ['Company IT teams', 'Big Tech (Meta, AWS, Azure, GCP)'] },
      ],
      footnote: 'Hyperscale operators are the primary buyers of fiber optic cable today.',
    },
    realWorld:
      "When Corning signs a $6B deal with Meta for optical fiber, that's hyperscale purchasing power. A single hyperscale customer can justify building an entire new factory.",
    courseId: 'tech-fundamentals-7',
    courseTitle: 'Cloud Computing Economics',
  },

  'single-mode-vs-multi-mode': {
    id: 'single-mode-vs-multi-mode',
    term: 'Single-Mode vs Multi-Mode Fiber',
    definition:
      'Single-mode fiber has a narrow core (~9 microns) that carries one light mode over long distances with low attenuation. Multi-mode fiber has a wider core (~50 microns) that carries multiple light modes over short distances. Data centers use both: multi-mode for rack-to-rack, single-mode for building-to-building.',
    template: 'comparison',
    templateData: {
      title: 'Single-mode vs multi-mode fiber',
      headers: ['Feature', 'Single-Mode', 'Multi-Mode'],
      rows: [
        { label: 'Core diameter', cells: ['~9 µm', '~50 µm'] },
        { label: 'Distance', cells: ['Up to 100+ km', 'Up to 500 m'] },
        { label: 'Cost', cells: ['Higher (precision laser)', 'Lower (LED source)'] },
        { label: 'Use case', cells: ['Telecom backhaul, submarine', 'Data center, campus'] },
      ],
      footnote: 'AI data centers consume massive quantities of both types.',
    },
    realWorld:
      'Submarine cables spanning oceans use single-mode exclusively. Inside a data center, multi-mode handles the short rack-to-rack connections. Both segments are growing because AI drives demand across the full distance spectrum.',
    courseId: 'tech-fundamentals-6',
    courseTitle: 'Fiber Optic Technology Basics',
  },

  'margin-of-safety': {
    id: 'margin-of-safety',
    term: 'Margin of Safety',
    definition:
      'A principle from Benjamin Graham: only buy a stock when its market price is significantly below your estimate of intrinsic value. The gap between price and value is your "margin of safety", it protects you if your analysis is wrong.',
    template: 'formula',
    templateData: {
      formula: 'Margin of Safety = (Intrinsic Value – Market Price) / Intrinsic Value',
      example: {
        title: 'Example',
        substitution: 'Intrinsic value: $150 · Market price: $120 · Margin of safety: 20%',
      },
    },
    realWorld:
      "Graham's Golden Fleece, the concept that protects investors from overpaying. If you estimate a stock is worth $150 but only buy at $120, you have a 20% buffer if your valuation is off. Infrastructure companies like Corning often trade with visible margins of safety during cyclical lows.",
    courseId: 'valuation-101-1',
    courseTitle: 'Value Investing Foundations',
  },

  'dot-com-bubble': {
    id: 'dot-com-bubble',
    term: 'Dot-Com Bubble',
    definition:
      'The speculative bubble in internet-related stocks from 1995–2001. The NASDAQ rose 400% before crashing 78%. Many telecom companies overbuilt fiber optic networks during the bubble, creating a supply glut that depressed prices for over a decade.',
    template: 'timeline',
    templateData: {
      events: [
        { year: '1995', label: 'Netscape IPO, internet mania begins' },
        { year: '1999', label: 'NASDAQ peaks above 5,000' },
        { year: '2000', label: 'Bubble bursts: NASDAQ crashes 78%' },
        { year: '2001–2003', label: 'Fiber optic overcapacity, Corning stock drops 99%' },
        { year: '2017–present', label: '5G + AI drive fiber demand recovery' },
      ],
    },
    realWorld:
      'The dot-com bust left millions of miles of unused fiber optic cable buried underground ("dark fiber"). It took nearly two decades for demand to catch up to supply. The AI buildout is the first time since the bubble that demand has genuinely outpaced installed capacity.',
    courseId: 'market-history-2',
    courseTitle: 'Market Bubbles & Crashes',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Iran / Commodities article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'strait-of-hormuz': {
    id: 'strait-of-hormuz',
    term: 'Strait of Hormuz',
    definition:
      "A narrow waterway between Iran and Oman connecting the Persian Gulf to the Gulf of Oman. Roughly 20% of the world's oil supply passes through this chokepoint. Any disruption (military, political, or logistical) can spike global oil prices instantly.",
    template: 'schema',
    templateData: {
      title: 'Strait of Hormuz: key facts',
      nodes: [
        { label: 'Width: ~39 km at narrowest', sectors: [], color: '#ef4444' },
        { label: '~20% of global oil transit', sectors: [], color: '#f59e0b' },
        { label: '~25% of global LNG transit', sectors: [], color: '#10b981' },
        { label: 'Iran controls the northern shore', sectors: [], color: '#64748b' },
        {
          label: 'Key for: Saudi, Iraq, Kuwait, UAE, Qatar exports',
          sectors: [],
          color: '#3b82f6',
        },
      ],
    },
    realWorld:
      'When tensions rise between Iran and the US, oil traders immediately price in "Hormuz risk", the possibility that Iran could mine, blockade, or disrupt shipping through the strait. Even a partial disruption can add $10–20/barrel to crude prices.',
    courseId: 'geopolitics-101-1',
    courseTitle: 'Geopolitical Risk in Markets',
  },

  'commodity-supercycle': {
    id: 'commodity-supercycle',
    term: 'Commodity Supercycle',
    definition:
      'A prolonged period (10–25 years) of above-trend commodity prices driven by structural demand shifts. Previous supercycles: 1900s (US industrialization), 1950s (post-WWII rebuilding), 1970s (oil shocks), 2000s (China urbanization).',
    template: 'timeline',
    templateData: {
      events: [
        { year: '1900–1920', label: 'US industrialization supercycle' },
        { year: '1945–1965', label: 'Post-WWII reconstruction' },
        { year: '1970–1980', label: 'Oil embargo / stagflation' },
        { year: '2000–2011', label: 'China urbanization demand' },
        { year: '2020–?', label: 'Energy transition + AI infrastructure (ongoing?)' },
      ],
    },
    realWorld:
      'Some analysts argue we are in the early stages of a new commodity supercycle driven by the energy transition (copper, lithium, nickel for EVs), AI infrastructure (power, cooling), and geopolitical supply disruptions (sanctions, reshoring).',
    courseId: 'commodities-101-1',
    courseTitle: 'Understanding Commodity Markets',
  },

  'strategic-reserves': {
    id: 'strategic-reserves',
    term: 'Strategic Petroleum Reserve (SPR)',
    definition:
      "Government-held stockpiles of crude oil maintained for emergency supply disruptions. The US SPR is the world's largest at ~370M barrels (down from 700M+ after drawdowns in 2022). The SPR acts as a buffer, releasing barrels can temporarily moderate price spikes.",
    template: 'timeline',
    templateData: {
      events: [
        { year: '1975', label: 'US SPR created after 1973 oil embargo' },
        { year: '2011', label: '30M barrel release during Libya conflict' },
        { year: '2022', label: '180M barrel release (largest ever), Ukraine war' },
        { year: '2024–26', label: 'Partial refill at ~$70–80/barrel' },
      ],
    },
    realWorld:
      'After the 2022 drawdown, the US SPR dropped to its lowest level since 1984. With less buffer available, future supply disruptions (like the Iran conflict) have a larger impact on prices because the government has fewer barrels to release.',
    courseId: 'commodities-101-3',
    courseTitle: 'Oil Markets & Government Policy',
  },

  backwardation: {
    id: 'backwardation',
    term: 'Backwardation',
    definition:
      'A futures curve shape where near-term contracts trade at a higher price than longer-dated ones. It signals that the market wants supply NOW, buyers are willing to pay a premium for immediate delivery. Opposite of contango.',
    template: 'comparison',
    templateData: {
      title: 'Backwardation vs Contango',
      headers: ['Curve shape', 'Signal', 'What it means'],
      rows: [
        { label: 'Backwardation', cells: ['Near > Far', 'Current supply shortage, urgency'] },
        { label: 'Contango', cells: ['Near < Far', 'Ample supply, storage costs priced in'] },
      ],
      footnote:
        'Oil markets shifted into steep backwardation during the Iran conflict, a clear supply-fear signal.',
    },
    realWorld:
      'When oil is in backwardation, refiners and airlines are scrambling for barrels today, not next month. For investors, backwardation in commodity futures is one of the strongest signals that a supply disruption is real, not just media noise.',
    courseId: 'commodities-101-4',
    courseTitle: 'Futures Curves & Trading',
  },

  tungsten: {
    id: 'tungsten',
    term: 'Tungsten',
    definition:
      'A rare metal with the highest melting point of any element (3,422°C). Used in ammunition, armor-piercing projectiles, cutting tools, and electronics. China controls ~80% of global tungsten supply, making it a critical strategic mineral during geopolitical conflicts.',
    template: 'schema',
    templateData: {
      title: 'Tungsten supply chain',
      nodes: [
        { label: 'Mining (80% China)', sectors: [], color: '#ef4444' },
        { label: 'Processing (APT conversion)', sectors: [], color: '#f59e0b' },
        { label: 'Alloy manufacturing', sectors: [], color: '#10b981' },
        { label: 'End uses: defense, tooling, electronics', sectors: [], color: '#3b82f6' },
      ],
    },
    realWorld:
      'Tungsten prices surged 557% since the Iran conflict began, the largest gain of any commodity tracked. Military demand for ammunition and armor-piercing rounds, combined with China restricting exports as geopolitical leverage, created a perfect supply squeeze.',
    courseId: 'commodities-101-5',
    courseTitle: 'Strategic Minerals & Defense',
  },

  'fertilizer-market': {
    id: 'fertilizer-market',
    term: 'Fertilizer Markets',
    definition:
      'The global market for nitrogen, phosphorus, and potassium (NPK) compounds used in agriculture. Natural gas is the primary feedstock for nitrogen fertilizers. When energy prices spike (oil, gas), fertilizer costs follow, directly impacting food prices worldwide.',
    template: 'schema',
    templateData: {
      title: 'Energy → fertilizer → food price chain',
      nodes: [
        { label: 'Natural gas price rises', sectors: [], color: '#ef4444' },
        { label: 'Ammonia production costs up', sectors: [], color: '#f59e0b' },
        { label: 'Urea/NPK fertilizer prices up', sectors: [], color: '#eab308' },
        { label: 'Farm input costs up', sectors: [], color: '#10b981' },
        { label: 'Food prices up', sectors: [], color: '#3b82f6' },
        { label: 'Consumer inflation', sectors: [], color: '#64748b' },
      ],
    },
    realWorld:
      'The Iran conflict disrupted Middle East energy flows, pushing natural gas prices higher. Since natural gas is ~70–80% of the cost of producing ammonia (the base for nitrogen fertilizers), fertilizer prices surged ~75%, directly threatening food security in import-dependent nations.',
    courseId: 'commodities-101-6',
    courseTitle: 'Agricultural Commodities',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Hantavirus article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'hantavirus-definition': {
    id: 'hantavirus-definition',
    term: 'Hantavirus',
    definition:
      'A family of viruses carried by rodents that cause two main diseases in humans: Hantavirus Pulmonary Syndrome (HPS) in the Americas and Hemorrhagic Fever with Renal Syndrome (HFRS) in Europe and Asia. HPS has a ~38% case fatality rate. There is no approved vaccine or antiviral treatment.',
    template: 'comparison',
    templateData: {
      title: 'Two forms of hantavirus disease',
      headers: ['Disease', 'Region', 'Fatality rate', 'Primary carrier'],
      rows: [
        { label: 'HPS', cells: ['Americas', '~38%', 'Deer mouse (Peromyscus maniculatus)'] },
        { label: 'HFRS', cells: ['Europe, Asia', '1–15%', 'Bank vole, striped field mouse'] },
      ],
      footnote:
        '~150,000 HFRS cases reported annually worldwide, mainly in China. HPS cases are rarer but far more lethal.',
    },
    realWorld:
      'Hantavirus is named after the Hantan River in South Korea, where it was first isolated in 1978. In the US, it was identified in 1993 after a cluster of mysterious deaths on a Navajo reservation in the Four Corners region.',
    courseId: 'health-101-1',
    courseTitle: 'Infectious Disease & Markets',
  },

  'andes-virus': {
    id: 'andes-virus',
    term: 'Andes Virus',
    definition:
      'A strain of hantavirus endemic to South America, primarily carried by the long-tailed pygmy rice rat. It is the ONLY hantavirus with documented human-to-human transmission, all other strains are "dead-end infections" that pass from rodent to human but not person to person.',
    template: 'schema',
    templateData: {
      title: 'Why Andes virus is unique',
      nodes: [
        { label: 'Carried by rice rats in Argentina/Chile' },
        { label: 'Can spread person-to-person (respiratory droplets)' },
        { label: 'All other hantaviruses: rodent → human only' },
        { label: 'Incubation: 1–8 weeks' },
        { label: 'Cruise ship outbreak: possible first closed-environment cluster' },
      ],
    },
    realWorld:
      'The 2018–2019 Epuyen outbreak in Argentina confirmed person-to-person transmission of Andes virus for the first time. That outbreak infected 34 people and killed 11. The MV Hondius cruise ship outbreak in 2026 may be the second.',
    courseId: 'health-101-2',
    courseTitle: 'Emerging Infectious Disease',
  },

  'who-notification': {
    id: 'who-notification',
    term: 'WHO Outbreak Notification',
    definition:
      'Under the International Health Regulations (IHR), WHO member states must notify the WHO within 24 hours of any event that may constitute a Public Health Emergency of International Concern (PHEIC). The WHO then coordinates global response through its GOARN (Global Outbreak Alert and Response Network).',
    template: 'timeline',
    templateData: {
      events: [
        { year: 'Day 0', label: 'Outbreak detected in a member state' },
        { year: '24 hours', label: 'National IHR Focal Point notifies WHO' },
        { year: '48 hours', label: 'WHO assesses risk, notifies all member states' },
        { year: '72 hours', label: 'GOARN coordination, lab networks activated' },
      ],
    },
    realWorld:
      'The US withdrew from WHO in January 2025. This means the US no longer receives IHR notifications through the formal cascade, it gets outbreak information on the same timeline as anyone reading the news. For the 2026 World Cup across 11 American cities, this gap in early warning capability is a tangible epidemiological risk.',
    courseId: 'geopolitics-101-3',
    courseTitle: 'Global Health Governance',
  },

  nndss: {
    id: 'nndss',
    term: 'NNDSS (National Notifiable Diseases Surveillance System)',
    definition:
      'The CDC system that collects and publishes data on nationally notifiable infectious diseases in the United States. Physicians and labs are required by law to report certain diseases, including hantavirus, to state health departments, which relay the data to the CDC through NNDSS.',
    template: 'schema',
    templateData: {
      title: 'How disease surveillance flows',
      nodes: [
        { label: 'Patient presents symptoms' },
        { label: 'Lab confirms pathogen' },
        { label: 'Physician reports to state' },
        { label: 'State reports to CDC/NNDSS' },
        { label: 'CDC publishes weekly MMWR tables' },
      ],
    },
    realWorld:
      'NNDSS is how we know there have been 864 hantavirus cases in the US since 1993. Without this surveillance system, outbreaks in rural areas would go undetected and uncounted.',
    courseId: 'health-101-3',
    courseTitle: 'Public Health Infrastructure',
  },

  'rodent-population-dynamics': {
    id: 'rodent-population-dynamics',
    term: 'Rodent Population Dynamics',
    definition:
      'The cyclical rise and fall of rodent populations driven by food availability, weather patterns, and predator pressure. Deer mouse populations boom after wet years (El Niño) when vegetation and seed production increase. More mice = more hantavirus exposure for humans.',
    template: 'schema',
    templateData: {
      title: 'El Niño → mice → hantavirus cycle',
      nodes: [
        { label: 'Heavy rains (El Niño)' },
        { label: 'Abundant vegetation/seeds' },
        { label: 'Deer mouse population boom' },
        { label: 'Mice invade human structures' },
        { label: 'Humans inhale aerosolized excreta' },
        { label: 'Hantavirus cases spike' },
      ],
    },
    realWorld:
      'The 1993 hantavirus discovery year, with 48 cases, the highest ever, followed a period of heavy El Niño rains in the Four Corners region. Researchers at UNM have found over 30 small mammal species in New Mexico that carry live hantavirus, beyond just the deer mouse.',
    courseId: 'health-101-4',
    courseTitle: 'Environmental Drivers of Disease',
  },

  'four-corners-region': {
    id: 'four-corners-region',
    term: 'Four Corners Region',
    definition:
      'The geographic area where Utah, Colorado, New Mexico, and Arizona meet, the only place in the US where four states share a single boundary point. This arid, rural region is the epicenter of US hantavirus cases due to the high density of deer mice in proximity to human dwellings.',
    template: 'comparison',
    templateData: {
      title: 'Four Corners states: hantavirus cases (1993–2023)',
      headers: ['State', 'Cases', '% of US total'],
      rows: [
        { label: 'New Mexico', cells: ['129', '14.9%'] },
        { label: 'Colorado', cells: ['121', '14.0%'] },
        { label: 'Arizona', cells: ['92', '10.6%'] },
        { label: 'Utah', cells: ['48', '5.6%'] },
      ],
      footnote: 'Combined: 390 of 864 US cases (45%) from just four states.',
    },
    realWorld:
      'Hantavirus was originally called "Four Corners disease" before it was formally named. The Navajo Nation, which spans parts of all four states, was particularly affected in 1993. Traditional Navajo knowledge already recognized a connection between increased mouse populations and respiratory illness, long before Western medicine identified the virus.',
    courseId: 'health-101-5',
    courseTitle: 'Geography of Disease',
  },

  ecmo: {
    id: 'ecmo',
    term: 'ECMO (Extracorporeal Membrane Oxygenation)',
    definition:
      'A life-support machine that pumps blood outside the body through an artificial lung (oxygenator) and back in. Used when the lungs are too damaged to oxygenate blood on their own. In severe hantavirus cases, ECMO can keep patients alive while their lungs recover, but it requires specialized ICU equipment and trained perfusionists.',
    template: 'schema',
    templateData: {
      title: 'How ECMO works',
      nodes: [
        { label: 'Blood drawn from patient via catheter' },
        { label: 'Pumped through artificial oxygenator' },
        { label: 'CO₂ removed, O₂ added' },
        { label: 'Blood returned to patient' },
        { label: 'Buys time for lung recovery (days to weeks)' },
      ],
    },
    realWorld:
      'ECMO machines cost $100K-$250K each and require 24/7 specialist staffing. Most rural hospitals in the Four Corners region, where hantavirus is most common, do not have ECMO capability. Patients must be airlifted to urban tertiary care centers, adding critical delay.',
    courseId: 'health-101-8',
    courseTitle: 'Critical Care Technology',
  },

  'pandemic-preparedness': {
    id: 'pandemic-preparedness',
    term: 'Pandemic Preparedness',
    definition:
      "Government and institutional programs to develop countermeasures (vaccines, antivirals, diagnostics) for pathogens with pandemic potential BEFORE an outbreak occurs. The NIH's ReVAMPP program and BARDA's medical countermeasure stockpile are the primary US mechanisms.",
    template: 'comparison',
    templateData: {
      title: 'US pandemic preparedness agencies',
      headers: ['Agency', 'Role', 'Budget (est.)'],
      rows: [
        { label: 'BARDA', cells: ['Develop & stockpile countermeasures', '~$8B/year'] },
        { label: 'NIH/NIAID', cells: ['Basic research, grants, clinical trials', '~$6B/year'] },
        { label: 'CDC', cells: ['Surveillance, outbreak response', '~$9B/year'] },
        { label: 'ASPR', cells: ['Strategic National Stockpile', '~$3B/year'] },
      ],
      footnote:
        'Hantavirus is classified by NIH as a Category A priority pathogen for biodefense research.',
    },
    realWorld:
      'In 2024, the NIH identified hantaviruses as one of several pathogen families with no effective vaccines or treatments, making them "of special concern for pandemic potential." The ReVAMPP grants fund structural biology, vaccine candidates, and antibody therapies, but progress is slow without a commercial market to incentivize pharma investment.',
    courseId: 'health-101-9',
    courseTitle: 'Biodefense & Market Implications',
  },

  'pcr-diagnostics': {
    id: 'pcr-diagnostics',
    term: 'PCR Diagnostics',
    definition:
      "Polymerase Chain Reaction (PCR) testing amplifies tiny amounts of viral genetic material to detectable levels. It is the gold standard for confirming hantavirus infection. The MV Hondius outbreak was confirmed when PCR testing at South Africa's National Institute for Communicable Diseases detected hantavirus RNA in a critically ill patient.",
    template: 'schema',
    templateData: {
      title: 'PCR testing process',
      nodes: [
        { label: 'Patient blood/tissue sample' },
        { label: 'RNA extraction' },
        { label: 'Reverse transcription to cDNA' },
        { label: 'PCR amplification (30-40 cycles)' },
        { label: 'Detection: positive if viral RNA present' },
        { label: 'Sequencing to identify strain (Andes, Sin Nombre, etc.)' },
      ],
    },
    realWorld:
      'On the MV Hondius, initial testing for influenza, COVID-19, and legionella all came back negative. It took two rounds of negative results before clinicians in South Africa tested for hantavirus, a rarely considered diagnosis. This diagnostic delay cost critical time. Companies like Cepheid (Danaher) and BioMérieux make multiplexed PCR platforms that could include hantavirus on respiratory panels.',
    courseId: 'health-101-10',
    courseTitle: 'Diagnostic Technology',
  },

  'ihr-notifications': {
    id: 'ihr-notifications',
    term: 'IHR (International Health Regulations)',
    definition:
      'A legally binding framework of 196 countries that requires WHO member states to detect, assess, report, and respond to public health events that may cross borders. The IHR notification cascade compresses the time between outbreak detection and global response from weeks to hours.',
    template: 'timeline',
    templateData: {
      events: [
        { year: '2005', label: 'Current IHR adopted after SARS' },
        { year: '2009', label: 'H1N1 declared PHEIC under IHR' },
        { year: '2020', label: 'COVID-19 PHEIC: IHR stress-tested' },
        { year: '2025', label: 'US withdraws from WHO, exits IHR framework' },
        { year: '2026', label: 'MV Hondius outbreak: US gets no formal IHR notification' },
      ],
    },
    realWorld:
      'The IHR notification cascade is not a diplomatic nicety, it is the system that compresses outbreak detection-to-response timelines. Without it, the US receives the same information as anyone with an internet connection, on the same timeline. During the 2026 FIFA World Cup, this gap means American public health authorities may learn about relevant outbreaks later than countries still in the WHO system.',
    courseId: 'geopolitics-101-3',
    courseTitle: 'Global Health Governance',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Semiconductor / Silicon Shield article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'nanometer-process': {
    id: 'nanometer-process',
    term: 'Nanometer Process Node',
    definition:
      'The "nm" number (e.g., 2nm, 7nm) refers to the size of transistor features on a chip. Smaller nodes pack more transistors per square millimeter, delivering higher performance and lower power consumption. TSMC leads at 2nm; China\'s SMIC targets 7nm domestically.',
    template: 'comparison',
    templateData: {
      title: 'Process node comparison',
      headers: ['Node', 'Transistor density', 'Performance vs 7nm', 'Leading producer'],
      rows: [
        { label: '2nm', cells: ['~490M/mm²', '+45% perf, −75% power', 'TSMC (2025+)'] },
        { label: '3nm', cells: ['~290M/mm²', '+30% perf, −35% power', 'TSMC, Samsung'] },
        { label: '5nm', cells: ['~170M/mm²', '+15% perf, −20% power', 'TSMC, Samsung'] },
        { label: '7nm', cells: ['~96M/mm²', 'Baseline', 'TSMC, Samsung, SMIC (limited)'] },
      ],
      footnote: 'Smaller node = more powerful, more efficient, and much harder to manufacture.',
    },
    realWorld:
      'Each node shrink costs $15-20 billion in fab construction and takes 3-5 years of R&D. This is why only TSMC and Samsung can manufacture at the leading edge, the capital barrier is insurmountable for most companies.',
    courseId: 'tech-fundamentals-8',
    courseTitle: 'Semiconductor Manufacturing',
  },

  chokepoint: {
    id: 'chokepoint',
    term: 'Economic Chokepoint',
    definition:
      "A single point in a supply chain where disruption would cascade through the entire global economy. Taiwan's chip manufacturing is the most consequential chokepoint, more concentrated than oil (multiple producers) or rare earths (substitutes exist).",
    template: 'comparison',
    templateData: {
      title: 'Global economic chokepoints',
      headers: ['Chokepoint', 'Controls', 'Disruption impact'],
      rows: [
        {
          label: 'Taiwan (TSMC)',
          cells: ['90% advanced chips', 'Global tech, AI, military, $600B-$1T GDP hit'],
        },
        {
          label: 'Strait of Hormuz',
          cells: ['20% global oil', 'Energy prices, inflation, $200-400B GDP hit'],
        },
        {
          label: 'ASML (Netherlands)',
          cells: ['100% EUV lithography machines', 'No new advanced fabs without ASML'],
        },
      ],
      footnote:
        'TSMC + ASML together form a two-node chokepoint, you need both to make advanced chips.',
    },
    realWorld:
      'The concentration of advanced chip manufacturing in Taiwan is more extreme than oil in the Middle East. At least 13 countries produce significant oil. Only one company produces 90%+ of advanced chips.',
    courseId: 'geopolitics-101-4',
    courseTitle: 'Supply Chain Geopolitics',
  },

  'pure-play-foundry': {
    id: 'pure-play-foundry',
    term: 'Pure-Play Foundry Model',
    definition:
      'A business model where a company manufactures chips designed by other companies, without designing or selling its own branded chips. Invented by Morris Chang at TSMC in 1987. This eliminated the conflict of interest that prevented chip designers from outsourcing to competitors.',
    template: 'schema',
    templateData: {
      title: 'How the foundry model works',
      nodes: [
        { label: 'Chip designer (Nvidia, Apple, AMD) creates design' },
        { label: 'Sends design files to TSMC' },
        { label: 'TSMC manufactures on its fab lines' },
        { label: 'Ships finished wafers back to designer' },
        { label: 'Designer packages, tests, and sells to end customers' },
      ],
    },
    realWorld:
      'Before TSMC, every major chip company had to build its own fabs ($10B+ each). The foundry model let startups like Nvidia focus entirely on design while TSMC handled the capital-intensive manufacturing. This unlocked the fabless revolution.',
    courseId: 'tech-fundamentals-9',
    courseTitle: 'Semiconductor Business Models',
  },

  'silicon-shield': {
    id: 'silicon-shield',
    term: 'Silicon Shield',
    definition:
      "The geopolitical theory that Taiwan's semiconductor manufacturing dominance deters Chinese invasion, because disrupting TSMC would cause catastrophic global economic damage, compelling Taiwan's allies to intervene militarily.",
    template: 'schema',
    templateData: {
      title: 'Silicon shield deterrence logic',
      nodes: [
        { label: 'China considers invasion' },
        { label: 'TSMC operations disrupted/destroyed' },
        { label: 'Global chip supply collapses' },
        { label: 'Tech, auto, defense industries halt' },
        { label: '$600B-$1T global GDP loss' },
        { label: 'US/Japan/allies compelled to intervene' },
      ],
    },
    realWorld:
      'Former President Tsai Ing-wen explicitly named this strategy in Foreign Affairs in 2021. Critics argue the shield is weakening as the US and China build domestic chip capacity, reducing dependence on Taiwan and potentially reducing the deterrent.',
    courseId: 'geopolitics-101-5',
    courseTitle: 'Taiwan & Semiconductor Geopolitics',
  },

  'chips-act': {
    id: 'chips-act',
    term: 'CHIPS and Science Act',
    definition:
      'A US federal law signed in 2022 providing $52 billion in subsidies and tax credits to incentivize domestic semiconductor manufacturing. The largest recipients include TSMC ($6.6B for Arizona fab), Intel ($8.5B for Ohio/Arizona), and Samsung ($6.4B for Texas).',
    template: 'comparison',
    templateData: {
      title: 'Major CHIPS Act recipients',
      headers: ['Company', 'Award', 'Location', 'Commitment'],
      rows: [
        { label: 'Intel', cells: ['$8.5B', 'Ohio, Arizona, Oregon', '$100B total investment'] },
        { label: 'TSMC', cells: ['$6.6B', 'Phoenix, Arizona', '$165B total investment'] },
        { label: 'Samsung', cells: ['$6.4B', 'Taylor, Texas', '$45B total investment'] },
        { label: 'Micron', cells: ['$6.1B', 'New York, Idaho', '$50B total investment'] },
      ],
      footnote: 'Total CHIPS Act funding: $52.7B in manufacturing incentives + $13.2B in R&D.',
    },
    realWorld:
      'The CHIPS Act is the largest US industrial policy intervention since the Interstate Highway Act. It reflects bipartisan recognition that semiconductor manufacturing is a national security priority, not just an economic one.',
    courseId: 'policy-101-1',
    courseTitle: 'Industrial Policy & Markets',
  },

  'made-in-china-2025': {
    id: 'made-in-china-2025',
    term: 'Made in China 2025',
    definition:
      "A Chinese industrial policy announced in 2015 aiming to transform China into a high-tech manufacturing superpower by 2025. Semiconductors were a key target, China aimed for 70% chip self-sufficiency by 2025 but achieved only ~33%, making it the strategy's biggest shortfall.",
    template: 'timeline',
    templateData: {
      events: [
        { year: '2015', label: 'Made in China 2025 announced, 70% chip self-sufficiency target' },
        { year: '2020', label: 'US export controls block ASML EUV sales to China' },
        { year: '2023', label: "Huawei's Mate 60 Pro uses SMIC 7nm chip, surprise breakthrough" },
        { year: '2025', label: 'China reaches ~33% self-sufficiency, misses 70% target' },
        { year: '2026', label: 'New 80% target set for 2030 by Chinese chip executives' },
      ],
    },
    realWorld:
      "China's chip ambitions are real but constrained. Without access to ASML's EUV lithography machines (blocked by US/Dutch export controls), Chinese fabs cannot manufacture below ~7nm using standard techniques. SMIC's 7nm breakthrough used older DUV equipment in a multi-patterning process that is slower, more expensive, and lower-yield than EUV.",
    courseId: 'geopolitics-101-6',
    courseTitle: "China's Technology Strategy",
  },

  'two-nanometer': {
    id: 'two-nanometer',
    term: '2-Nanometer Chips',
    definition:
      "The current leading edge of semiconductor manufacturing. TSMC's 2nm (N2) process uses Gate-All-Around (GAA) transistor architecture, a fundamental redesign from FinFET transistors used since 2012. 2nm chips deliver 45% more performance at 75% less power vs 7nm.",
    template: 'comparison',
    templateData: {
      title: '2nm vs 7nm chips',
      headers: ['Metric', '7nm', '2nm', 'Improvement'],
      rows: [
        { label: 'Performance', cells: ['Baseline', '+45%', '1.45× faster'] },
        { label: 'Power', cells: ['Baseline', '−75%', '4× more efficient'] },
        { label: 'Density', cells: ['96M/mm²', '~490M/mm²', '5× more transistors'] },
        { label: 'Fab cost', cells: ['~$5B', '~$20B+', '4× more expensive to build'] },
      ],
      footnote:
        'Only TSMC and Samsung are attempting 2nm production. Intel targets 18A (roughly equivalent).',
    },
    realWorld:
      'For AI training, the difference between 7nm and 2nm is roughly the difference between training a model in 6 months versus 6 weeks, same compute, fraction of the power bill. This is why every hyperscaler is competing for TSMC 2nm allocation.',
    courseId: 'tech-fundamentals-8',
    courseTitle: 'Semiconductor Manufacturing',
  },

  'fabless-model': {
    id: 'fabless-model',
    term: 'Fabless Semiconductor Company',
    definition:
      'A company that designs chips but does not own fabrication facilities (fabs). Instead, it outsources manufacturing to foundries like TSMC. Nvidia, AMD, Qualcomm, Apple, and Broadcom are all fabless, they design the chips that TSMC manufactures.',
    template: 'comparison',
    templateData: {
      title: 'Fabless vs IDM vs Foundry',
      headers: ['Model', 'Design?', 'Manufacture?', 'Examples'],
      rows: [
        { label: 'Fabless', cells: ['Yes', 'No (outsource)', 'Nvidia, AMD, Qualcomm, Apple'] },
        { label: 'IDM', cells: ['Yes', 'Yes (own fabs)', 'Intel, Micron, Texas Instruments'] },
        {
          label: 'Foundry',
          cells: ['No', 'Yes (for others)', 'TSMC, Samsung Foundry, GlobalFoundries'],
        },
      ],
      footnote:
        "Fabless companies capture the highest margins, Nvidia's net margin is ~52% vs Intel's negative.",
    },
    realWorld:
      'The fabless model is why Nvidia can be worth $5 trillion without owning a single factory. All the manufacturing risk, capital expenditure, and yield headaches belong to TSMC. Nvidia focuses purely on design, software, and ecosystem, the highest-margin activities.',
    courseId: 'tech-fundamentals-9',
    courseTitle: 'Semiconductor Business Models',
  },

  idm: {
    id: 'idm',
    term: 'Integrated Device Manufacturer (IDM)',
    definition:
      'A semiconductor company that both designs AND manufactures its own chips in its own fabrication facilities. Intel is the most prominent IDM. The model requires massive capital expenditure ($20B+ per fab) but provides full control over the manufacturing process.',
    template: 'schema',
    templateData: {
      title: 'IDM value chain (fully vertical)',
      nodes: [
        { label: 'Chip design (in-house)' },
        { label: 'Wafer fabrication (own fabs)' },
        { label: 'Testing & packaging' },
        { label: 'Sales to OEMs and consumers' },
      ],
    },
    realWorld:
      "Intel's struggle illustrates the IDM challenge: you must be world-class at BOTH design and manufacturing simultaneously. When Intel fell behind TSMC in manufacturing (stuck at 10nm while TSMC shipped 5nm), its entire product line suffered, because unlike Nvidia, Intel couldn't just switch to a better foundry.",
    courseId: 'tech-fundamentals-9',
    courseTitle: 'Semiconductor Business Models',
  },

  'idm-2-0': {
    id: 'idm-2-0',
    term: 'IDM 2.0 Strategy',
    definition:
      "Intel's strategic pivot announced in 2021: splitting into separate design and foundry divisions, and opening Intel's fabs to manufacture chips for external customers (Intel Foundry Services / IFS). The goal is to combine IDM vertical integration with foundry-model revenue.",
    template: 'timeline',
    templateData: {
      events: [
        { year: '2021', label: 'Pat Gelsinger announces IDM 2.0 at Intel' },
        { year: '2022', label: 'IFS launched: Intel accepts external foundry orders' },
        { year: '2024', label: 'Intel 18A process in development (comparable to 2nm)' },
        { year: '2025', label: 'CHIPS Act awards Intel $8.5B for Ohio/Arizona fabs' },
        { year: '2026', label: 'Intel reports -$20.5B net income TTM, turnaround uncertain' },
      ],
    },
    realWorld:
      "IDM 2.0 is Intel's bet-the-company strategy. If it works, Intel becomes both a leading chip designer AND a TSMC competitor. If it fails, Intel may need to split or sell its foundry business. The -$20.5B net income shows the cost of this transition, Intel is spending massively on new fabs while its existing products lose market share to AMD and Nvidia.",
    courseId: 'tech-fundamentals-10',
    courseTitle: "Intel's Transformation",
  },

  terafab: {
    id: 'terafab',
    term: 'Terafab',
    definition:
      "Elon Musk's planned advanced chip fabrication facility in Texas for Tesla and SpaceX. The concept consolidates every stage of semiconductor production, design, fabrication, packaging, testing, under one roof. Estimated cost: $25 billion.",
    template: 'schema',
    templateData: {
      title: 'Terafab concept: vertically integrated chip production',
      nodes: [
        { label: 'Chip design (Tesla AI team)' },
        { label: 'Wafer fabrication (on-site)' },
        { label: 'Advanced packaging' },
        { label: 'Testing & validation' },
        { label: 'Direct integration into Tesla/SpaceX products' },
      ],
    },
    realWorld:
      "Musk's motivation: TSMC cannot produce enough chips for Tesla's Full Self-Driving compute needs and SpaceX's Starlink satellite processors. Building a captive fab eliminates supply chain dependence but requires replicating capabilities that took TSMC 37 years to develop.",
    courseId: 'tech-fundamentals-11',
    courseTitle: 'Vertical Integration in Tech',
  },

  /* Africa $1B+ Companies article keywords */
  'frontier-markets': {
    id: 'frontier-markets',
    term: 'Frontier Markets',
    definition:
      'A classification for countries that are less developed than emerging markets but have functioning capital markets. They offer high growth potential paired with higher political, currency, and liquidity risk. MSCI classifies markets into Developed, Emerging, and Frontier tiers.',
    template: 'comparison',
    templateData: {
      title: 'Market classification tiers',
      headers: ['Tier', 'Examples', 'Risk profile'],
      rows: [
        { label: 'Developed', cells: ['US, UK, Japan, Germany', 'Lowest risk, deep liquidity'] },
        {
          label: 'Emerging',
          cells: ['China, India, Brazil, South Africa', 'Moderate risk, growing liquidity'],
        },
        {
          label: 'Frontier',
          cells: ['Nigeria, Kenya, Vietnam, Morocco', 'High risk, thin liquidity'],
        },
      ],
      footnote:
        'Many African markets sit in the Frontier tier, high potential return, high volatility.',
    },
    realWorld:
      "When the article says Africa's corporate landscape is deeper than investors realize, it's referring to opportunities in frontier markets that don't show up in standard emerging-market indices. Most global portfolios have zero frontier-market exposure.",
    courseId: 'global-1',
    courseTitle: 'Frontier vs Emerging Markets',
  },

  jse: {
    id: 'jse',
    term: 'Johannesburg Stock Exchange (JSE)',
    definition:
      "Africa's largest and oldest stock exchange, founded in 1887 in Johannesburg, South Africa. The JSE hosts most of Africa's largest companies and is the primary capital markets infrastructure for the continent.",
    template: 'comparison',
    templateData: {
      title: 'Major African stock exchanges',
      headers: ['Exchange', 'Country', 'Listed companies'],
      rows: [
        { label: 'JSE', cells: ['South Africa', '~330 companies'] },
        { label: 'EGX', cells: ['Egypt', '~220 companies'] },
        { label: 'NSE', cells: ['Nigeria', '~150 companies'] },
        { label: 'NSE Kenya', cells: ['Kenya', '~60 companies'] },
        { label: 'Casablanca', cells: ['Morocco', '~75 companies'] },
      ],
      footnote: 'The JSE alone accounts for over 80% of African market capitalization.',
    },
    realWorld:
      "South Africa's 147 billion-dollar companies are almost all listed on the JSE. Names like Naspers, FirstRand, Sasol, and MTN Group are JSE primary listings and are how foreign investors get the cleanest exposure to African corporate value.",
    courseId: 'global-2',
    courseTitle: 'African Capital Markets',
  },

  'extractive-industries': {
    id: 'extractive-industries',
    term: 'Extractive Industries',
    definition:
      'Sectors that extract natural resources from the earth, primarily oil & gas, mining (metals and minerals), and forestry. African economies are often heavily exposed to extractives, which creates both opportunity and concentration risk.',
    template: 'schema',
    templateData: {
      title: 'African extractive concentrations',
      nodes: [
        {
          label: 'Oil & Gas',
          sectors: ['Nigeria', 'Angola', 'Algeria', 'Libya'],
          color: '#f59e0b',
        },
        { label: 'Mining (Metals)', sectors: ['South Africa', 'DRC', 'Zambia'], color: '#10b981' },
        { label: 'Phosphates', sectors: ['Morocco'], color: '#3b82f6' },
        { label: 'Diamonds', sectors: ['Botswana', 'Namibia'], color: '#a855f7' },
      ],
    },
    realWorld:
      "Angola's 9 billion-dollar companies are almost entirely petroleum. The DRC's 4 are dominated by copper and cobalt, both critical for EV batteries. Resource concentration means these economies are highly exposed to commodity price cycles.",
    courseId: 'sector-2',
    courseTitle: 'Commodities & Extractives',
  },

  'm-pesa': {
    id: 'm-pesa',
    term: 'M-Pesa & Mobile Money',
    definition:
      'M-Pesa is a mobile-phone-based money transfer service launched by Safaricom in Kenya in 2007. It processes more annual transactions in sub-Saharan Africa than PayPal does globally and is the textbook example of African financial technology leapfrogging traditional banking infrastructure.',
    template: 'timeline',
    templateData: {
      events: [
        { date: '2007', label: 'M-Pesa launches in Kenya' },
        { date: '2010', label: 'Crosses 10M users' },
        { date: '2014', label: 'Expands to Tanzania, India, Romania' },
        { date: '2020', label: '50M active users across 7 countries' },
        { date: '2024', label: 'Processes >$300B annual transaction volume' },
      ],
    },
    realWorld:
      "Safaricom (Kenya's flagship telecom) is one of Eastern Africa's 6 billion-dollar companies almost entirely because of M-Pesa. The platform has more users than the entire Kenyan banking system serves, a perfect example of mobile-first financial leapfrogging.",
    courseId: 'fintech-3',
    courseTitle: 'Mobile Money & Fintech in EM',
  },

  'currency-controls': {
    id: 'currency-controls',
    term: 'Currency Controls / Capital Controls',
    definition:
      'Government restrictions on the movement of money into and out of a country. Common forms include limits on foreign currency purchases, restrictions on repatriating profits, and forced conversion of foreign earnings at official rates rather than market rates.',
    template: 'schema',
    templateData: {
      title: 'Common forms of capital controls',
      nodes: [
        {
          label: 'Inflow controls',
          sectors: ['Limits on foreign equity stakes', 'Reserve requirements on inflows'],
          color: '#f59e0b',
        },
        {
          label: 'Outflow controls',
          sectors: ['Limits on dividend repatriation', 'Forced FX conversion'],
          color: '#ef4444',
        },
        {
          label: 'Exchange rate',
          sectors: ['Multi-tier official rates', 'Black-market premia'],
          color: '#a855f7',
        },
      ],
    },
    realWorld:
      'Capital controls are a major risk for investors in many African markets. Egypt, Nigeria, and Ethiopia have all imposed restrictions on dollar conversion at various points. A 30% return in local currency can become a 0% return after FX conversion, or worse if the official rate diverges from market.',
    courseId: 'risk-3',
    courseTitle: 'EM Capital Controls',
  },

  'leapfrog-development': {
    id: 'leapfrog-development',
    term: 'Leapfrog Development',
    definition:
      'When an economy skips an entire stage of technology development that more advanced economies passed through. African markets famously leapfrogged fixed-line telephones (going straight to mobile) and traditional banking (going straight to mobile money).',
    template: 'comparison',
    templateData: {
      title: 'African technology leapfrog examples',
      headers: ['Technology', 'Skipped stage', 'Adopted stage'],
      rows: [
        { label: 'Telecom', cells: ['Fixed landlines', 'Mobile (1G/2G/3G/4G/5G)'] },
        { label: 'Finance', cells: ['Bank branches & checks', 'Mobile money (M-Pesa)'] },
        { label: 'Internet', cells: ['Dial-up + DSL', 'Mobile data + fiber'] },
        { label: 'Energy', cells: ['Centralized grids', 'Solar microgrids'] },
      ],
      footnote:
        'Leapfrogging means new infrastructure can be deployed without first decommissioning old infrastructure.',
    },
    realWorld:
      "The MTN Group is Africa's largest telecom company precisely because the continent skipped the fixed-line phase. The same dynamic is now playing out with solar microgrids replacing the need to extend centralized national power grids to rural areas.",
    courseId: 'global-4',
    courseTitle: 'Leapfrog Development',
  },

  'demographic-dividend': {
    id: 'demographic-dividend',
    term: 'Demographic Dividend',
    definition:
      "The economic growth that can result from a shift in a country's age structure, specifically when the working-age population grows larger relative to dependents (children + elderly). Africa has the youngest population of any continent, with 60% under age 25.",
    template: 'schema',
    templateData: {
      title: 'Africa demographic profile (2026)',
      nodes: [
        { label: 'Under 15', sectors: ['~40% of population'], color: '#10b981' },
        { label: '15-24', sectors: ['~20% of population'], color: '#3b82f6' },
        { label: '25-64', sectors: ['~37% of population'], color: '#f59e0b' },
        { label: '65+', sectors: ['~3% of population'], color: '#a855f7' },
      ],
    },
    realWorld:
      "Africa's demographic dividend is the structural bull case for the continent. Over the next 30 years, the working-age population is expected to nearly double. If those workers find productive employment, it's the largest growth tailwind in the global economy.",
    courseId: 'macro-4',
    courseTitle: 'Demographic Investing',
  },

  'phosphate-reserves': {
    id: 'phosphate-reserves',
    term: 'Phosphate Reserves',
    definition:
      "Phosphate rock is a non-renewable mineral that is the primary source of phosphorus, a critical input for synthetic fertilizers. Without phosphorus, modern agricultural yields would collapse. Morocco controls roughly 70% of the world's economically extractable phosphate reserves.",
    template: 'comparison',
    templateData: {
      title: 'World phosphate reserves (USGS estimates)',
      headers: ['Country', 'Reserves (Mt)', 'Share'],
      rows: [
        { label: 'Morocco + W. Sahara', cells: ['~50,000', '~70%'] },
        { label: 'China', cells: ['~3,200', '~4.5%'] },
        { label: 'Egypt', cells: ['~2,800', '~4%'] },
        { label: 'Algeria', cells: ['~2,200', '~3%'] },
        { label: 'Others', cells: ['~13,000', '~18%'] },
      ],
      footnote:
        'Phosphate dependence makes OCP Group (state-controlled Moroccan producer) strategically critical to global food security.',
    },
    realWorld:
      "OCP Group is one of Morocco's most valuable companies and a key reason Morocco has 20 billion-dollar firms. As global food demand grows and finite phosphate reserves deplete, Morocco's position is structurally appreciating, similar to OPEC's position in oil.",
    courseId: 'sector-3',
    courseTitle: 'Critical Minerals',
  },

  'imf-program': {
    id: 'imf-program',
    term: 'IMF Structural Adjustment Program',
    definition:
      'A lending arrangement where the International Monetary Fund provides financing to a country experiencing balance-of-payments problems in exchange for the country implementing specific economic reforms, typically including currency devaluation, subsidy reduction, fiscal tightening, and market liberalization.',
    template: 'timeline',
    templateData: {
      events: [
        { date: '1980s', label: 'Original "structural adjustment" era, controversial in Africa' },
        { date: '2016', label: 'Egypt $12B program, floats EGP, reforms subsidies' },
        { date: '2019', label: 'Argentina program collapses, $57B unwinds' },
        { date: '2022', label: 'Egypt + Pakistan + Sri Lanka all back at IMF table' },
        { date: '2024', label: 'Egypt expands program to $8B addition' },
      ],
    },
    realWorld:
      "Egypt's economic reforms since 2016 have been driven by IMF program conditions: floating the pound, slashing subsidies, raising interest rates. The short-term cost was painful for consumers but improved the operating environment for large corporates, which is why Egypt now has 33 billion-dollar companies.",
    courseId: 'macro-5',
    courseTitle: 'IMF & Sovereign Debt',
  },

  /* NVIDIA Most Valuable article keywords */
  cuda: {
    id: 'cuda',
    term: 'CUDA',
    definition:
      "CUDA (Compute Unified Device Architecture) is NVIDIA's proprietary programming platform and API for running general-purpose computation on its GPUs. Released in 2007, CUDA has become the standard for high-performance computing, and the network effect locks in NVIDIA's market position.",
    template: 'schema',
    templateData: {
      title: "CUDA's lock-in effect",
      nodes: [
        {
          label: 'Developers',
          sectors: ['~4 million CUDA developers worldwide'],
          color: '#10b981',
        },
        {
          label: 'Libraries',
          sectors: ['cuDNN, cuBLAS, TensorRT', 'Optimized for NVIDIA only'],
          color: '#3b82f6',
        },
        {
          label: 'Frameworks',
          sectors: ['PyTorch + TensorFlow', 'Default CUDA backend'],
          color: '#f59e0b',
        },
        {
          label: 'Switching cost',
          sectors: ['Port CUDA code to AMD ROCm', 'Months of engineering work'],
          color: '#ef4444',
        },
      ],
    },
    realWorld:
      "AMD's MI300X chip has performance comparable to NVIDIA's H100, but enterprise buyers still choose NVIDIA because their existing code runs on CUDA. Switching to AMD's ROCm framework requires re-engineering software, most teams won't pay that cost even for cheaper hardware.",
    courseId: 'tech-5',
    courseTitle: 'CUDA & AI Software Stacks',
  },

  hyperscalers: {
    id: 'hyperscalers',
    term: 'Hyperscalers',
    definition:
      "The largest cloud computing providers, primarily Amazon AWS, Microsoft Azure, Google Cloud, and Meta. They operate hundreds of data centers globally and represent the bulk of enterprise AI capex. NVIDIA's revenue is concentrated in selling GPUs to this small group of buyers.",
    template: 'comparison',
    templateData: {
      title: 'Hyperscaler AI capex (2025-26 estimates)',
      headers: ['Company', '2025 capex', '2026 estimate'],
      rows: [
        { label: 'Amazon', cells: ['~$83B', '~$110B'] },
        { label: 'Microsoft', cells: ['~$80B', '~$95B'] },
        { label: 'Google', cells: ['~$75B', '~$85B'] },
        { label: 'Meta', cells: ['~$40B', '~$55B'] },
      ],
      footnote:
        'A large share of this capex flows directly into NVIDIA GPUs, networking, and software.',
    },
    realWorld:
      "Roughly 40-50% of NVIDIA's data center revenue comes from just 4-5 hyperscaler customers. That concentration is the bull case (these customers have endless demand) AND the bear case (if any of them slows, NVIDIA revenue decelerates fast).",
    courseId: 'tech-6',
    courseTitle: 'Cloud Hyperscalers',
  },

  'tsmc-foundry': {
    id: 'tsmc-foundry',
    term: 'TSMC & Foundry Model',
    definition:
      "Taiwan Semiconductor Manufacturing Company (TSMC) is the world's largest contract chip manufacturer. Under the 'foundry model', TSMC manufactures chips designed by other companies (NVIDIA, AMD, Apple, Qualcomm) instead of designing its own. TSMC owns ~60% of the global foundry market and 90%+ of the advanced (5nm and below) node market.",
    template: 'schema',
    templateData: {
      title: 'Semiconductor value chain',
      nodes: [
        { label: 'Design', sectors: ['NVIDIA, AMD, Apple, Qualcomm'], color: '#10b981' },
        { label: 'Manufacture', sectors: ['TSMC, Samsung, Intel Foundry'], color: '#3b82f6' },
        { label: 'Equipment', sectors: ['ASML, Applied Materials, LAM'], color: '#f59e0b' },
        { label: 'Packaging', sectors: ['ASE, Amkor, TSMC-CoWoS'], color: '#a855f7' },
      ],
    },
    realWorld:
      "Every NVIDIA H100, B100, and GB200 is physically manufactured at TSMC in Taiwan on 4nm or 3nm process nodes. TSMC's $2.04T market cap reflects its role as the critical-path supplier for the entire AI build-out, without TSMC capacity, NVIDIA can't ship chips no matter how high demand goes.",
    courseId: 'tech-7',
    courseTitle: 'Foundry Model & TSMC',
  },

  'blackwell-architecture': {
    id: 'blackwell-architecture',
    term: 'Blackwell Architecture',
    definition:
      "NVIDIA's chip architecture announced in March 2024, succeeding the Hopper architecture (H100). Blackwell GPUs (B100, B200, GB200) deliver roughly 4x the training throughput and 30x the inference throughput of H100, in a similar power envelope. The Blackwell ramp began at scale in Q1 2026.",
    template: 'timeline',
    templateData: {
      events: [
        { date: '2017', label: 'Volta (V100), first datacenter Tensor Cores' },
        { date: '2020', label: 'Ampere (A100), early generative AI training' },
        { date: '2022', label: 'Hopper (H100): ChatGPT era workhorse' },
        { date: '2024', label: 'Blackwell announced at GTC 2024' },
        { date: '2026', label: 'Blackwell scale ramp + Rubin announced' },
      ],
    },
    realWorld:
      "The Blackwell ramp is the single biggest factor in NVIDIA's $5T+ valuation. Each Blackwell unit ships at higher ASPs (average selling prices) and higher margins than Hopper, AND the performance jump pulls forward hyperscaler capex that would have been spread over 2-3 years.",
    courseId: 'tech-8',
    courseTitle: 'GPU Architecture Generations',
  },

  'mag-7': {
    id: 'mag-7',
    term: 'Magnificent 7',
    definition:
      'Term coined by Bank of America in 2023 to describe the seven largest US technology stocks driving market returns: Apple, Microsoft, Alphabet (Google), Amazon, Meta, NVIDIA, and Tesla. These seven companies have together accounted for the majority of S&P 500 returns since 2023.',
    template: 'comparison',
    templateData: {
      title: 'Magnificent 7 market caps (May 2026)',
      headers: ['Company', 'Market cap', 'Primary business'],
      rows: [
        { label: 'NVIDIA', cells: ['$5.34T', 'AI accelerators'] },
        { label: 'Alphabet', cells: ['$4.66T', 'Search + cloud + AI'] },
        { label: 'Apple', cells: ['$4.39T', 'Consumer hardware + services'] },
        { label: 'Microsoft', cells: ['$3.10T', 'Cloud + enterprise software'] },
        { label: 'Amazon', cells: ['$2.79T', 'E-commerce + AWS cloud'] },
        { label: 'Meta', cells: ['~$1.5T', 'Social + ads + AI infra'] },
        { label: 'Tesla', cells: ['~$1T', 'EVs + energy storage'] },
      ],
      footnote:
        '6 of these 7 are exposed to AI infrastructure either as buyer or seller, NVIDIA sits at the center of the trade.',
    },
    realWorld:
      'When NVIDIA became the #2 most valuable asset behind only gold, it reshuffled the order INSIDE the Magnificent 7. Three years ago, Apple was the clear leader. Now NVIDIA, GOOG, and AAPL all sit above $4T, and NVIDIA is on top.',
    courseId: 'stocks-3',
    courseTitle: 'Magnificent 7 Stocks',
  },

  'inference-vs-training': {
    id: 'inference-vs-training',
    term: 'AI Training vs Inference',
    definition:
      'Two distinct workloads in AI computing. Training is the one-time (or periodic) process of building a model from data, it requires massive compute clusters running for weeks. Inference is running the trained model to answer queries, it requires less compute per request but happens billions of times per day across all users.',
    template: 'comparison',
    templateData: {
      title: 'Training vs inference characteristics',
      headers: ['Property', 'Training', 'Inference'],
      rows: [
        { label: 'Frequency', cells: ['Periodic (weeks-months)', 'Continuous (every user query)'] },
        { label: 'Compute pattern', cells: ['Huge bursts', 'Steady stream'] },
        { label: 'Cost per query', cells: ['N/A (one-time)', 'Pennies to dollars'] },
        {
          label: 'Growth trajectory',
          cells: ['Slowing as models mature', 'Accelerating with adoption'],
        },
        { label: 'Hardware', cells: ['NVIDIA dominant', 'NVIDIA dominant + custom ASICs'] },
      ],
      footnote:
        'The inference workload is becoming the larger market, every enterprise needs continuous inference capacity.',
    },
    realWorld:
      "NVIDIA Blackwell's 30x inference throughput improvement over Hopper is more important than its 4x training improvement, because inference workloads are growing faster than training. Every ChatGPT query is an inference call, and there are billions per day.",
    courseId: 'tech-9',
    courseTitle: 'AI Training & Inference',
  },

  'gold-store-of-value': {
    id: 'gold-store-of-value',
    term: 'Gold as Store of Value',
    definition:
      'Gold has functioned as a monetary asset for ~5,000 years because of its scarcity, durability, and divisibility. Roughly 215,000 tonnes have been mined globally, most of it still exists in jewelry, bullion, and central bank reserves. Gold is the asset most often bought as a hedge against currency debasement, inflation, and crisis.',
    template: 'schema',
    templateData: {
      title: "Where the world's gold sits",
      nodes: [
        { label: 'Jewelry', sectors: ['~46% of stock'], color: '#f59e0b' },
        { label: 'Private investment', sectors: ['~22% (bullion + coins)'], color: '#10b981' },
        { label: 'Central bank reserves', sectors: ['~17% (35,000+ tonnes)'], color: '#3b82f6' },
        { label: 'Industrial / other', sectors: ['~15%'], color: '#a855f7' },
      ],
    },
    realWorld:
      "When the article puts NVIDIA's $5.34T next to gold's $31.19T, the comparison is about durability vs growth. Gold has been accumulating value for millennia and has zero counterparty risk. NVIDIA has been at this scale for 30 months and depends entirely on AI capex continuing.",
    courseId: 'macro-6',
    courseTitle: 'Gold & Monetary Assets',
  },

  'capex-cycle': {
    id: 'capex-cycle',
    term: 'AI Capex Cycle',
    definition:
      'Capital expenditure (capex) cycles are multi-year periods of elevated industry investment that eventually peak and unwind. The current AI capex cycle began in early 2023 with the launch of ChatGPT. The market is pricing in 30%+ annual growth in hyperscaler AI spending continuing for years, any deceleration would reprice the sector aggressively.',
    template: 'timeline',
    templateData: {
      events: [
        { date: 'Nov 2022', label: 'ChatGPT launches, kicks off cycle' },
        { date: '2023', label: 'Hyperscaler AI capex ramps from ~$130B to ~$200B' },
        { date: '2024', label: 'Capex hits ~$220B: NVIDIA data center revenue 3x YoY' },
        { date: '2025', label: 'Capex hits ~$300B: Blackwell ramp begins' },
        { date: '2026 est.', label: 'Capex ~$345B+, sustained growth or peak?' },
      ],
    },
    realWorld:
      "NVIDIA's $5T+ valuation is fundamentally a bet that hyperscalers will keep growing their AI capex at 30-50% annually. The bear case is that AI model efficiency improves faster than expected, same intelligence, less compute, causing capex growth to stall or reverse.",
    courseId: 'macro-7',
    courseTitle: 'Capex Cycles & Cyclicals',
  },

  'sovereign-ai': {
    id: 'sovereign-ai',
    term: 'Sovereign AI',
    definition:
      'The push by national governments to build their own AI infrastructure, domestic data centers, locally-trained models, and indigenous compute capacity, rather than depending on US-hosted services. Sovereign AI initiatives are now active in the UK, EU, India, Japan, Saudi Arabia, UAE, Singapore, and others.',
    template: 'schema',
    templateData: {
      title: 'Major sovereign AI initiatives (2026)',
      nodes: [
        { label: 'Saudi Arabia', sectors: ['Humain', '$15B+ NVIDIA commitment'], color: '#10b981' },
        { label: 'UAE', sectors: ['G42 + Falcon model', 'TII NVIDIA cluster'], color: '#3b82f6' },
        { label: 'India', sectors: ['IndiaAI Mission', '$1.2B compute fund'], color: '#f59e0b' },
        { label: 'UK', sectors: ['AI Research Resource', '~£900M for GPUs'], color: '#a855f7' },
      ],
    },
    realWorld:
      "Sovereign AI is the underappreciated leg of NVIDIA's bull case. Hyperscaler demand is concentrated in 4-5 customers, but sovereign AI adds new buyers (national governments) whose demand has different drivers and is less correlated with US enterprise capex.",
    courseId: 'tech-10',
    courseTitle: 'Sovereign AI & Geopolitics',
  },

  /* Niche article-specific keywords (replaced general terms) */
  'buttonwood-agreement': {
    id: 'buttonwood-agreement',
    term: 'Buttonwood Agreement',
    definition:
      'A compact signed on May 17, 1792 by 24 stockbrokers under a buttonwood tree at 68 Wall Street, establishing rules for securities trading in New York. It created the precursor to the New York Stock Exchange by setting fixed commission rates and requiring brokers to trade only with each other. Before this, securities changed hands informally in coffeehouses and on street corners.',
    template: 'timeline',
    templateData: {
      events: [
        { year: '1790', label: 'First US government bonds issued, traded informally' },
        { year: '1792', label: 'Buttonwood Agreement signed: 24 brokers formalize trading' },
        { year: '1817', label: 'New York Stock & Exchange Board formed (becomes NYSE)' },
        { year: '1863', label: 'Renamed New York Stock Exchange' },
        { year: '1878', label: 'Telephones installed on NYSE trading floor' },
      ],
    },
    realWorld:
      'The Buttonwood Agreement matters because it established the principle of organized, rule-bound securities trading. Before it, buying shares meant finding a willing seller on the street. After it, there was a centralized marketplace with standardized rules, the seed of everything the modern stock market became.',
    courseId: 'market-history-1',
    courseTitle: 'Origins of US Capital Markets',
  },

  'hamiltonian-finance': {
    id: 'hamiltonian-finance',
    term: 'Hamiltonian Finance',
    definition:
      "Alexander Hamilton's economic program (1790-1791) that created the institutional architecture of American capital markets: federal assumption of state war debts, a national bank (First Bank of the United States), a mint, and customs revenue to service the debt. Hamilton's system made US government bonds the first widely traded securities and established the creditworthiness that attracted foreign capital.",
    template: 'timeline',
    templateData: {
      events: [
        { year: '1789', label: 'Hamilton becomes first Secretary of the Treasury' },
        { year: '1790', label: 'Federal assumption of $25M in state war debts' },
        { year: '1791', label: 'First Bank of the United States chartered (20-year term)' },
        { year: '1792', label: 'Panic of 1792, first US financial crisis, Hamilton intervenes' },
        { year: '1811', label: 'First Bank charter expires; Second Bank chartered 1816' },
      ],
    },
    realWorld:
      "Hamilton's genius was recognizing that public debt, properly managed, could be a national asset. By making US bonds safe and liquid, he created the first instruments that attracted institutional capital, and the exchanges that emerged to trade them became the foundation of American capitalism.",
    courseId: 'market-history-1',
    courseTitle: 'Origins of US Capital Markets',
  },

  'coupon-clipping-era': {
    id: 'coupon-clipping-era',
    term: 'Coupon-Clipping Era',
    definition:
      'The period from roughly 1945-1980 when equity investing was dominated by income-oriented strategies. Institutional portfolios were constructed primarily around dividend yield and bond coupons rather than capital appreciation. The term "coupon clipper" described investors who literally cut interest coupons from physical bearer bonds to redeem them. During this era, a stock that didn\'t pay a generous dividend was considered speculative.',
    template: 'comparison',
    templateData: {
      title: 'Investment philosophy shift',
      headers: ['Era', 'Primary return source', 'Valuation metric'],
      rows: [
        {
          label: '1945-1980 (Coupon era)',
          cells: ['Dividends & coupons (income)', 'Dividend yield, payout ratio'],
        },
        {
          label: '1980-2000 (Growth era)',
          cells: ['Capital appreciation', 'P/E ratio, revenue growth'],
        },
        {
          label: '2010-present (Tech era)',
          cells: ['Share buybacks + appreciation', 'EV/Revenue, FCF yield'],
        },
      ],
      footnote:
        'The shift from income to growth investing fundamentally changed which sectors dominated the market.',
    },
    realWorld:
      'When the article describes energy and materials stocks paying "generous dividends" in the post-war era, it\'s describing the coupon-clipping mentality: investors held US Steel or Standard Oil for the quarterly checks, not for share price appreciation. That entire investment philosophy had to die for technology stocks, which reinvest everything, to dominate.',
    courseId: 'stocks-intermediate-5',
    courseTitle: 'Dividend Investing',
  },

  'marshall-plan-capital-formation': {
    id: 'marshall-plan-capital-formation',
    term: 'Marshall Plan Capital Formation',
    definition:
      "The European Recovery Program (1948-1952) channeled $13.3 billion ($173 billion in 2024 dollars) from the US to rebuild Western Europe. For American industrial companies, it created a captive export market: US Steel, Caterpillar, and energy majors sold materials and equipment at scale with payment guaranteed by the US government. This demand boom propelled the energy & materials sector's dominance of the US equity market through the 1950s-60s.",
    template: 'schema',
    templateData: {
      title: 'How the Marshall Plan fueled US equity sectors',
      nodes: [
        { label: 'US government funds $13.3B to Europe', sectors: [], color: '#10b981' },
        { label: 'European nations buy US steel, machinery, fuel', sectors: [], color: '#3b82f6' },
        { label: 'US industrials book massive export revenue', sectors: [], color: '#f59e0b' },
        { label: 'Energy & materials stocks dominate S&P', sectors: [], color: '#a855f7' },
      ],
    },
    realWorld:
      'The Marshall Plan was one of the most powerful demand catalysts in market history. American steel, oil, and heavy equipment companies had a government-backed customer (all of Western Europe) for over a decade. The sector dominance chart shows energy & materials peaking during exactly this window.',
    courseId: 'market-history-3',
    courseTitle: 'Post-War Economic Boom',
  },

  'revenue-multiple-valuation': {
    id: 'revenue-multiple-valuation',
    term: 'Revenue Multiple Valuation',
    definition:
      'A valuation method that prices a company as a multiple of its annual revenue (EV/Revenue or Price/Sales), rather than earnings. It emerged in the 1990s because many high-growth technology companies had no earnings, traditional P/E ratios were undefined. Revenue multiples allowed investors to compare and price companies like Amazon, Netscape, and Yahoo that were reinvesting all revenue into growth.',
    template: 'formula',
    templateData: {
      formula: 'EV/Revenue = Enterprise Value ÷ Annual Revenue',
      example: {
        title: 'Early Microsoft (1990)',
        substitution: '$6B market cap ÷ $1.18B revenue = 5.1× revenue',
      },
      tiers: [
        { label: 'Legacy industrial', value: '0.5–2× revenue', color: '#64748b' },
        { label: 'Mature tech', value: '3–8× revenue', color: '#3b82f6' },
        { label: 'High-growth SaaS', value: '10–30× revenue', color: '#f59e0b' },
        { label: 'Dot-com peak', value: '50–200× revenue', color: '#ef4444' },
      ],
    },
    realWorld:
      'When the article says the market "learned to value tech differently," this is what it means. Steel companies were valued on earnings. Software companies were valued on revenue, because earnings were deliberately zero (reinvested into growth). That conceptual leap changed which sectors could command premium valuations.',
    courseId: 'valuation-101-2',
    courseTitle: 'Valuation Methods',
  },

  'speculative-mania': {
    id: 'speculative-mania',
    term: 'Speculative Mania',
    definition:
      'A self-reinforcing cycle where rising asset prices attract more buyers, whose purchases drive prices higher still, detaching valuations from fundamentals. Manias follow a pattern identified by economist Hyman Minsky: displacement (new technology), boom (credit expansion), euphoria (everyone participates), profit-taking (smart money exits), panic (crash). The dot-com bubble of 1999-2000 is a textbook Minsky cycle.',
    template: 'timeline',
    templateData: {
      title: 'Minsky cycle in the dot-com bubble',
      events: [
        { year: '1995', label: 'Displacement: Netscape IPO proves internet is commercial' },
        { year: '1997-98', label: 'Boom, venture capital floods in, IPOs multiply' },
        { year: '1999', label: 'Euphoria, day traders, pets.com, $10T NASDAQ' },
        { year: 'Mar 2000', label: 'Profit-taking, insiders begin selling' },
        { year: '2001-02', label: 'Panic: NASDAQ falls 78%, $5T in value destroyed' },
      ],
    },
    realWorld:
      'The dot-com mania followed Minsky\'s pattern precisely. The "displacement" was real (the internet DID change everything), but the euphoria phase detached stock prices from any rational valuation. The crash destroyed temporary companies but left permanent infrastructure, the fiber, the data centers, the software platforms that the next era was built on.',
    courseId: 'market-history-2',
    courseTitle: 'Market Bubbles & Crashes',
  },

  'glass-preform-oligopoly': {
    id: 'glass-preform-oligopoly',
    term: 'Glass Preform Oligopoly',
    definition:
      "The fiber optic industry's critical bottleneck: glass preforms, cylindrical rods of ultra-pure silica from which optical fiber is drawn. Only three companies (Corning, Prysmian, YOFC) control ~60% of global preform manufacturing capacity. Preform production requires proprietary vapor deposition techniques (OVD, VAD, MCVD) and 18-24 months of lead time to add capacity. This concentration gives manufacturers pricing power during demand surges.",
    template: 'schema',
    templateData: {
      title: 'Fiber optic preform manufacturing process',
      nodes: [
        {
          label: 'Vapor deposition of SiO₂ onto a mandrel (OVD/VAD/MCVD)',
          sectors: [],
          color: '#10b981',
        },
        {
          label: 'Consolidation at 1,500°C into solid glass preform',
          sectors: [],
          color: '#3b82f6',
        },
        {
          label: 'Fiber drawing at 2,000°C, 1 preform = 8,000 km of fiber',
          sectors: [],
          color: '#f59e0b',
        },
        { label: 'Coating, testing, spooling into cable', sectors: [], color: '#a855f7' },
      ],
    },
    realWorld:
      'A single glass preform, about 1 meter long and 20 cm in diameter, yields up to 8,000 kilometers of optical fiber when drawn. The manufacturing process requires ultra-pure synthetic silica with impurities below 1 part per billion. This extreme precision is why only three companies dominate global production, and why expanding capacity takes years, not months.',
    courseId: 'tech-fundamentals-6',
    courseTitle: 'Fiber Optic Technology Basics',
  },

  'hyperscaler-pull-through': {
    id: 'hyperscaler-pull-through',
    term: 'Hyperscaler Pull-Through Demand',
    definition:
      'The cascading demand effect when a hyperscale cloud provider (Meta, Amazon, Microsoft, Google) commits capital expenditure to a data center buildout. A single $1 billion data center order "pulls through" demand across dozens of suppliers: GPUs (NVIDIA), networking (Arista), fiber optic cable (Corning), power equipment (Eaton), cooling systems (Vertiv), and construction services. The pull-through multiplier from hyperscaler capex to total supply chain revenue is estimated at 3-5×.',
    template: 'formula',
    templateData: {
      formula: 'Pull-Through Revenue = Hyperscaler CapEx × Supply Chain Multiplier',
      example: {
        title: "Meta's $6B Corning order",
        substitution:
          'Meta $40B data center capex → $6B Corning fiber alone → total pull-through ~$120-200B across supply chain',
      },
    },
    realWorld:
      "When Meta commits $6 billion to Corning for fiber optic cable, that's just the networking layer. The same data center buildout also requires GPUs, cooling, power infrastructure, steel, concrete, and land. Corning's order signals the scale of the entire AI infrastructure spend, not just the fiber market.",
    courseId: 'tech-fundamentals-7',
    courseTitle: 'Cloud Computing Economics',
  },

  'ai-supercluster': {
    id: 'ai-supercluster',
    term: 'AI Supercluster',
    definition:
      'A purpose-built data center facility designed specifically for training and running large AI models, distinct from traditional cloud or enterprise data centers. AI superclusters concentrate 50,000-100,000+ GPUs in a single facility with specialized power (100+ MW), liquid cooling, and ultra-low-latency fiber optic interconnects between GPU racks. The networking requirements per rack are 10-100× greater than a traditional cloud data center.',
    template: 'comparison',
    templateData: {
      title: 'AI supercluster vs traditional data center',
      headers: ['Feature', 'Traditional cloud DC', 'AI supercluster'],
      rows: [
        { label: 'Power per rack', cells: ['5-15 kW', '40-120 kW'] },
        { label: 'Cooling', cells: ['Air cooling', 'Liquid/immersion cooling'] },
        { label: 'Network per rack', cells: ['10-25 Gbps', '400 Gbps - 1.6 Tbps'] },
        { label: 'Fiber density', cells: ['Moderate', '10-100× more fiber per rack'] },
        { label: 'Cost per MW', cells: ['$8-12M', '$15-25M'] },
      ],
      footnote:
        'AI superclusters consume 10-100× more fiber optic cable per square foot than traditional data centers.',
    },
    realWorld:
      "The reason Corning's demand outlook is transformational, not incremental, is that AI superclusters consume fiber at 10-100× the density of traditional data centers. Every GPU rack needs multiple high-bandwidth fiber connections to every other rack. The networking bill for a single AI supercluster can exceed $500 million in fiber alone.",
    courseId: 'tech-fundamentals-5',
    courseTitle: 'Understanding Cloud Infrastructure',
  },

  'secondary-sanctions': {
    id: 'secondary-sanctions',
    term: 'Secondary Sanctions',
    definition:
      'Penalties imposed not on the sanctioned country directly, but on third-party companies and countries that do business with the sanctioned entity. Secondary sanctions are the enforcement mechanism that makes US sanctions extraterritorial, a Chinese bank that processes Iranian oil payments can itself be cut off from the US dollar system. This "long arm" reach is why US sanctions are far more effective than those of other nations.',
    template: 'schema',
    templateData: {
      title: 'How secondary sanctions work',
      nodes: [
        { label: "US sanctions Iran's oil exports", sectors: [], color: '#ef4444' },
        { label: 'Chinese refiner wants to buy Iranian crude', sectors: [], color: '#f59e0b' },
        { label: 'Chinese bank processes the payment', sectors: [], color: '#eab308' },
        {
          label: 'US threatens to cut Chinese bank off from USD/SWIFT',
          sectors: [],
          color: '#3b82f6',
        },
        {
          label: 'Chinese bank refuses the transaction (compliance)',
          sectors: [],
          color: '#10b981',
        },
      ],
    },
    realWorld:
      'Secondary sanctions are why Iranian oil exports dropped from 2.5 million barrels/day to under 500,000 even though China and India wanted to keep buying. The threat of losing access to the US dollar clearing system forces foreign banks to comply with American sanctions, even against their own commercial interests.',
    courseId: 'geopolitics-101-2',
    courseTitle: 'Sanctions & Market Impact',
  },

  'force-majeure-cascade': {
    id: 'force-majeure-cascade',
    term: 'Force Majeure Cascade',
    definition:
      'A chain reaction in commodity markets triggered when a major producer declares force majeure, a legal clause excusing non-delivery due to extraordinary circumstances (war, natural disaster, embargo). When one supplier invokes force majeure, buyers scramble to replace contracted volumes on the spot market, spiking prices. This forces downstream buyers (refiners, manufacturers) to invoke their own force majeure clauses, cascading disruption through the entire supply chain.',
    template: 'schema',
    templateData: {
      title: 'Force majeure cascade in commodity markets',
      nodes: [
        { label: "Producer declares force majeure (can't deliver)", sectors: [], color: '#ef4444' },
        { label: 'Buyer seeks replacement on spot market', sectors: [], color: '#f59e0b' },
        { label: 'Spot prices spike on sudden demand', sectors: [], color: '#eab308' },
        { label: 'Refiner/manufacturer passes cost through', sectors: [], color: '#10b981' },
        { label: 'End consumer prices rise (food, fuel, goods)', sectors: [], color: '#3b82f6' },
        { label: 'Insurance markets reprice country risk', sectors: [], color: '#64748b' },
      ],
    },
    realWorld:
      'The Iran conflict triggered force majeure declarations across Middle Eastern oil and gas contracts. When a single LNG producer in Qatar declares force majeure on a 20-year supply contract, the buyer (often a Japanese or Korean utility) must immediately source replacement cargoes on the spot market, at 2-4× the contracted price.',
    courseId: 'commodities-101-2',
    courseTitle: 'Commodity Price Dynamics',
  },

  'enterprise-value-decomposition': {
    id: 'enterprise-value-decomposition',
    term: 'Enterprise Value Decomposition',
    definition:
      "Breaking a company's total valuation into the implicit assumptions the market is pricing in. For a $5 trillion company like NVIDIA, decomposition asks: what revenue growth rate, margin profile, and terminal multiple does the stock price require to be justified? If NVIDIA needs to sustain 40% revenue growth for 5+ years to justify its valuation, any deceleration reprices the entire company.",
    template: 'formula',
    templateData: {
      formula: 'EV = Σ [FCF_t / (1 + WACC)^t] + Terminal Value',
      example: {
        title: 'NVIDIA implied assumptions (May 2026)',
        substitution:
          '$5.34T EV implies: ~$200B revenue by 2028, ~55% FCF margins, 30× terminal multiple, or ~40% annual revenue CAGR for 5 years',
      },
    },
    realWorld:
      "At $5.34 trillion, NVIDIA's stock price embeds an extraordinary set of assumptions. Decomposing the enterprise value reveals that the market is pricing in AI infrastructure spending roughly doubling every 2-3 years through 2030. If hyperscaler capex merely grows at 20% instead of 40%, NVIDIA's valuation could compress by 40-50%.",
    courseId: 'valuation-101-4',
    courseTitle: 'DCF & Reverse Engineering Valuations',
  },

  'tensor-core-parallelism': {
    id: 'tensor-core-parallelism',
    term: 'Tensor Core Parallelism',
    definition:
      "The architectural innovation that makes NVIDIA GPUs dominant in AI: specialized processing units called Tensor Cores that perform matrix multiplication, the core mathematical operation in neural networks, in a single clock cycle. A single H100 GPU contains 528 Tensor Cores, each capable of performing 256 FP16 multiply-accumulate operations per clock. This massive parallelism (vs. a CPU's 8-64 cores) is why GPUs train AI models 100-1,000× faster than CPUs.",
    template: 'comparison',
    templateData: {
      title: 'Why GPUs dominate AI workloads',
      headers: ['Architecture', 'Cores', 'Matrix ops/second', 'AI training speed'],
      rows: [
        { label: 'CPU (Intel Xeon)', cells: ['32-64 cores', '~1 TFLOPS', 'Baseline (1×)'] },
        {
          label: 'GPU H100',
          cells: ['16,896 CUDA + 528 Tensor', '~990 TFLOPS', '~100-500× faster'],
        },
        {
          label: 'GPU B200 (Blackwell)',
          cells: ['~21,000 CUDA + Tensor', '~4,500 TFLOPS', '~400-2,000× faster'],
        },
      ],
      footnote:
        "Tensor Cores are NVIDIA's key differentiator, they're purpose-built for the linear algebra that AI requires.",
    },
    realWorld:
      'When NVIDIA sells a $30,000+ H100 GPU to a hyperscaler, the buyer is paying for Tensor Core parallelism, the ability to perform trillions of matrix multiplications per second. This is why NVIDIA commands 80-90% market share: their Tensor Cores, combined with the CUDA software ecosystem, deliver AI training performance that no competitor matches at scale.',
    courseId: 'tech-4',
    courseTitle: 'AI Hardware Basics',
  },

  'maritime-epidemiological-investigation': {
    id: 'maritime-epidemiological-investigation',
    term: 'Maritime Epidemiological Investigation',
    definition:
      "The specialized process of investigating disease outbreaks aboard ships, which presents unique challenges: a closed population in a confined space, multiple port exposures across jurisdictions, passengers dispersing globally upon disembarkation, and limited onboard diagnostic capabilities. Maritime outbreaks fall under International Health Regulations and require coordination between the flag state (ship's registry), port states (where it docked), and the WHO.",
    template: 'schema',
    templateData: {
      title: 'MV Hondius investigation complexity',
      nodes: [
        { label: '147 passengers from 23 countries', sectors: [], color: '#ef4444' },
        { label: 'Multiple port stops across 4 countries', sectors: [], color: '#f59e0b' },
        { label: 'Medical evacuations to South Africa', sectors: [], color: '#10b981' },
        { label: 'Flag state: Netherlands', sectors: [], color: '#3b82f6' },
        { label: '5+ national health authorities coordinating', sectors: [], color: '#a855f7' },
      ],
    },
    realWorld:
      "The MV Hondius outbreak is a worst-case scenario for maritime epidemiology: a novel pathogen on an expedition vessel visiting remote locations with no hospital infrastructure. Passengers scattered to 23 countries before the pathogen was even identified. Each country's health surveillance system must independently trace and monitor its returning nationals.",
    courseId: 'health-101-7',
    courseTitle: 'Outbreak Response Methods',
  },

  'prodromal-phase': {
    id: 'prodromal-phase',
    term: 'Prodromal Phase',
    definition:
      'The early symptomatic period of hantavirus infection (3-5 days) characterized by nonspecific symptoms, fever, myalgia, fatigue, nausea, that mimic influenza or altitude sickness. The prodromal phase is diagnostically treacherous because patients appear to have a common illness. By the time HPS-specific symptoms appear (sudden respiratory distress, pulmonary edema), the disease has progressed to the cardiopulmonary phase where the fatality rate exceeds 38%.',
    template: 'timeline',
    templateData: {
      title: 'Hantavirus disease progression',
      events: [
        { year: 'Day 0-14', label: 'Incubation, no symptoms, virus replicating' },
        {
          year: 'Day 14-19',
          label: 'Prodromal phase, fever, muscle aches, fatigue (looks like flu)',
        },
        {
          year: 'Day 19-24',
          label: 'Cardiopulmonary phase, sudden respiratory failure, pulmonary edema',
        },
        { year: 'Day 24+', label: 'Recovery or death, ~38% case fatality rate' },
      ],
    },
    realWorld:
      'On the MV Hondius, the first patient developed what appeared to be flu symptoms, fever and muscle aches. During the prodromal phase, hantavirus is clinically indistinguishable from influenza, altitude sickness, or seasickness. This is why initial testing focused on common pathogens (COVID, influenza, legionella), all of which came back negative, delaying the correct diagnosis by critical days.',
    courseId: 'health-101-6',
    courseTitle: 'Epidemiology Basics',
  },

  'yield-ramp-parity': {
    id: 'yield-ramp-parity',
    term: 'Yield Ramp Parity',
    definition:
      'The critical milestone where a new semiconductor fab achieves manufacturing yields (percentage of usable chips per wafer) comparable to established fabs. TSMC\'s Taiwan fabs typically achieve 90%+ yields within 6-12 months of production start. New overseas fabs (Arizona, Japan, Germany) face a "yield gap", they may take 18-36 months to match Taiwan yields due to workforce inexperience, equipment calibration differences, and supply chain immaturity.',
    template: 'comparison',
    templateData: {
      title: 'Yield ramp timelines',
      headers: ['Fab location', 'Process', 'Yield target', 'Timeline to 90%+ yield'],
      rows: [
        { label: 'TSMC Taiwan (mature)', cells: ['N3/N2', '90%+', '6-12 months (benchmark)'] },
        {
          label: 'TSMC Arizona Fab 1',
          cells: ['N4', '~80-85% (current)', '24-36 months (ongoing)'],
        },
        { label: 'Intel Ohio', cells: ['Intel 18A', 'Unknown', '2026+ (not yet producing)'] },
        {
          label: 'Samsung Taylor TX',
          cells: ['4nm', 'Below target', 'Delayed, workforce issues'],
        },
      ],
      footnote:
        'Until overseas fabs achieve yield parity, they cannot compete on cost with Taiwan production.',
    },
    realWorld:
      "Yield ramp parity is the real test of semiconductor reshoring, not whether you can build a $20 billion fab, but whether it can produce chips as efficiently as Taiwan. If TSMC Arizona achieves only 80% yield vs Taiwan's 95%, every chip costs 19% more to produce. That cost gap determines whether reshoring is viable or just expensive symbolism.",
    courseId: 'tech-fundamentals-8',
    courseTitle: 'Semiconductor Manufacturing',
  },

  'profit-repatriation-leakage': {
    id: 'profit-repatriation-leakage',
    term: 'Profit Repatriation Leakage',
    definition:
      'The economic phenomenon where multinational corporations generate revenue in African markets but book profits, pay taxes, and distribute dividends in their home jurisdiction (typically London, Paris, or Zurich). This "leakage" means that African GDP benefits from employment and local spending, but the equity value creation, share price appreciation and dividends, accrues to foreign shareholders. An estimated 60-70% of corporate profits generated in sub-Saharan Africa are repatriated to headquarters outside the continent.',
    template: 'schema',
    templateData: {
      title: 'How profit repatriation leakage works',
      nodes: [
        {
          label: 'Multinational operates in Nigeria, Kenya, South Africa',
          sectors: [],
          color: '#f59e0b',
        },
        {
          label: 'Revenue generated locally, wages, taxes paid locally',
          sectors: [],
          color: '#10b981',
        },
        {
          label: 'Profits transferred to HQ (London, Paris, Zurich)',
          sectors: [],
          color: '#3b82f6',
        },
        { label: 'Dividends paid to foreign shareholders', sectors: [], color: '#a855f7' },
        {
          label: 'Equity value listed on LSE/Euronext, not JSE/NSE',
          sectors: [],
          color: '#ef4444',
        },
      ],
    },
    realWorld:
      'The 54 companies headquartered outside Africa but generating $1B+ from African operations represent the scale of profit repatriation leakage. Unilever sells soap in Lagos, Total pumps oil in Luanda, Vodafone runs cell towers in Accra, but the share price appreciation and dividends flow to shareholders in London, Paris, and Amsterdam.',
    courseId: 'global-3',
    courseTitle: 'Foreign Direct Investment',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Peter Thiel worldview article keywords
     ════════════════════════════════════════════════════════════════════════ */

  palantir: {
    id: 'palantir',
    term: 'Palantir Technologies (PLTR)',
    definition:
      'A data-analytics software company co-founded by Peter Thiel in 2003. Its platforms integrate and analyze large, fragmented datasets for government and commercial clients. Government and defense contracts have historically driven much of its growth, making it the clearest public-market expression of Thiel’s "state + data" thesis.',
    template: 'comparison',
    templateData: {
      title: 'Palantir at a glance',
      headers: ['Aspect', 'Detail'],
      rows: [
        { label: 'Founded', cells: ['2003: Thiel, Karp, Lonsdale, Cohen, Stephens'] },
        { label: 'Core platforms', cells: ['Gotham (gov), Foundry (commercial), AIP (AI)'] },
        { label: 'Anchor customers', cells: ['US defense & intelligence, then enterprise'] },
        { label: 'Why it matters', cells: ['A pure-play bet on state power fused with data'] },
      ],
      footnote:
        'Palantir’s revenue mix has shifted toward commercial, but government remains a cornerstone of the business.',
    },
    realWorld:
      "Palantir is where Thiel's worldview meets the market: the article notes its growth has tracked the same defense and intelligence priorities championed by figures in the Dialog network.",
    courseId: 'geopolitics-101-4',
    courseTitle: 'Supply Chain Geopolitics',
  },

  'paypal-mafia': {
    id: 'paypal-mafia',
    term: 'The PayPal Mafia',
    definition:
      'The informal network of PayPal’s early founders and employees who, after eBay acquired PayPal in 2002, went on to found or fund a remarkable share of Silicon Valley’s most valuable companies, concentrating influence among a small, interconnected group.',
    template: 'schema',
    templateData: {
      title: 'Where the PayPal Mafia went next',
      nodes: [
        {
          label: 'Peter Thiel',
          sectors: ['Palantir', 'Founders Fund', 'Facebook (early)'],
          color: '#8b5cf6',
        },
        { label: 'Elon Musk', sectors: ['Tesla', 'SpaceX'], color: '#3b82f6' },
        { label: 'Reid Hoffman', sectors: ['LinkedIn'], color: '#10b981' },
        { label: 'Hurley · Chen · Karim', sectors: ['YouTube'], color: '#ef4444' },
      ],
    },
    realWorld:
      'Thiel co-founded PayPal and seeded this network; its members’ companies now define social platforms, EVs, space launch, and defense data, a vivid example of how concentrated the founder class has become.',
    courseId: 'market-history-2',
    courseTitle: 'Market Bubbles & Crashes',
  },

  'regulatory-capture': {
    id: 'regulatory-capture',
    term: 'Regulatory Capture',
    definition:
      'When the agencies meant to regulate an industry come to serve that industry’s interests instead of the public’s, through shared personnel, social ties, information asymmetry, or revolving-door careers. It is the structural risk the Dialog leak crystallized.',
    template: 'schema',
    templateData: {
      title: 'How capture tends to form',
      nodes: [
        { label: 'Shared private venues & social ties', sectors: [], color: '#ef4444' },
        { label: 'Revolving door between government and industry', sectors: [], color: '#f59e0b' },
        { label: 'Information asymmetry favors incumbents', sectors: [], color: '#eab308' },
        { label: 'Rules quietly drift toward the regulated', sectors: [], color: '#10b981' },
      ],
    },
    realWorld:
      'The leak’s significance is structural: officials who write rules on financial data and defense procurement sharing an off-the-record venue with the executives whose firms those rules govern.',
    courseId: 'policy-101-1',
    courseTitle: 'Industrial Policy & Markets',
  },

  'mimetic-desire': {
    id: 'mimetic-desire',
    term: 'Mimetic Desire',
    definition:
      'René Girard’s theory that people desire things not intrinsically but by imitating what others desire. Because everyone converges on the same objects, mimetic desire breeds rivalry. Thiel studied under Girard at Stanford and built his investing philosophy, avoid competition, seek monopoly, directly on it.',
    template: 'schema',
    templateData: {
      title: 'The mimetic loop',
      nodes: [
        { label: 'A model wants something', sectors: [], color: '#8b5cf6' },
        { label: 'Others imitate the desire', sectors: [], color: '#3b82f6' },
        { label: 'All now compete for the same object', sectors: [], color: '#f59e0b' },
        { label: 'Rivalry escalates; value gets distorted', sectors: [], color: '#ef4444' },
      ],
    },
    realWorld:
      "Thiel's famous advice, avoid competition, build monopolies, is mimetic theory inverted: competition is mimetic rivalry, and escaping it is how he argues you create durable value.",
    courseId: 'market-history-2',
    courseTitle: 'Market Bubbles & Crashes',
  },

  seasteading: {
    id: 'seasteading',
    term: 'Seasteading',
    definition:
      'The idea of building permanent, autonomous settlements in international waters, beyond the jurisdiction of existing nation-states. Thiel was an early funder of the Seasteading Institute, framing it as a literal "exit" from conventional politics.',
    template: 'schema',
    templateData: {
      title: 'The seasteading premise',
      nodes: [
        { label: 'International waters sit outside national law', sectors: [], color: '#3b82f6' },
        { label: 'New jurisdictions compete for residents', sectors: [], color: '#10b981' },
        { label: '“Exit” rather than reform from within', sectors: [], color: '#f59e0b' },
        {
          label: 'Critics cite weak accountability & capital flight',
          sectors: [],
          color: '#ef4444',
        },
      ],
    },
    realWorld:
      "Seasteading is the literal expression of Thiel's 2009 call to seek 'an escape from politics in all its forms.'",
    courseId: 'geopolitics-101-1',
    courseTitle: 'Geopolitical Risk in Markets',
  },

  'great-stagnation': {
    id: 'great-stagnation',
    term: 'The Great Stagnation ("Bits, Not Atoms")',
    definition:
      'The thesis, associated with Thiel and economist Tyler Cowen, that outside computing and the internet, technological and productivity growth slowed sharply after roughly 1970: fast progress in "bits" (software) but stalled progress in "atoms" (energy, transit, biotech).',
    template: 'timeline',
    templateData: {
      title: 'The "atoms vs bits" divergence',
      events: [
        {
          year: '≤1970',
          label: 'Broad-based progress',
          detail: 'Energy, aviation, space, medicine all advancing',
        },
        {
          year: '1970s–2000s',
          label: 'Atoms slow',
          detail: 'Transit, energy, construction costs flatten or rise',
        },
        {
          year: '1990s–now',
          label: 'Bits accelerate',
          detail: 'Software, internet, mobile, and AI compound',
        },
        {
          year: 'The debate',
          label: 'What caused it?',
          detail: 'Thiel: regulation. Critics: public R&D underinvestment',
        },
      ],
    },
    realWorld:
      'If stagnation is caused by regulation, the remedy is concentrated private power; if by underinvestment, the remedy is public capacity. Your answer largely decides whether Thiel reads as a visionary or as someone rationalizing control.',
    courseId: 'stocks-advanced-7',
    courseTitle: 'Macroeconomics for Traders',
  },

  'surveillance-infrastructure': {
    id: 'surveillance-infrastructure',
    term: 'Surveillance Infrastructure',
    definition:
      'The data-collection and analytics systems, sensors, databases, and the software that fuses them, that let a state or firm monitor populations at scale. The same tools that power security and logistics can enable mass surveillance, which is why their concentration raises civil-liberties concerns.',
    template: 'comparison',
    templateData: {
      title: 'Dual-use data analytics',
      headers: ['Capability', 'Benign framing', 'Critical framing'],
      rows: [
        { label: 'Data fusion', cells: ['Faster decisions, fraud detection', 'Mass profiling'] },
        { label: 'Gov deployment', cells: ['Defense, disaster response', 'Population monitoring'] },
        { label: 'Concentration', cells: ['One trusted vendor', 'Single point of control'] },
      ],
      footnote:
        'Thiel warns a centralized, all-seeing state is the ultimate danger, while Palantir builds tools such a state would use.',
    },
    realWorld:
      'As the article puts it: the man warning that a surveillance superstate is the ultimate evil is among the people best positioned to build it.',
    courseId: 'geopolitics-101-4',
    courseTitle: 'Supply Chain Geopolitics',
  },

  'concentration-risk': {
    id: 'concentration-risk',
    term: 'Concentration Risk',
    definition:
      'The risk that arises when exposure is clustered in a few holdings, sectors, or, as here, decision-makers. Diversification reduces it; concentration amplifies both the upside and the damage from a single failure or shared blind spot.',
    template: 'comparison',
    templateData: {
      title: 'Diversified vs concentrated exposure',
      headers: ['Dimension', 'Diversified', 'Concentrated'],
      rows: [
        { label: 'Single-point failure', cells: ['Contained', 'Systemic'] },
        { label: 'Outcomes', cells: ['Smoothed', 'Amplified'] },
        { label: 'Governance', cells: ['Many actors', 'Few actors, shared ideology'] },
      ],
      footnote:
        'The article’s concern is concentration of influence, a small, aligned network spanning platforms, defense, and appointments.',
    },
    realWorld:
      'A remarkably small group, bound by shared ideology and personal ties, holds outsized influence over the platforms, defense systems, and political appointments that define the era.',
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Sector Analysis',
  },

  'exit-vs-voice': {
    id: 'exit-vs-voice',
    term: 'Exit vs. Voice',
    definition:
      'Albert O. Hirschman’s framework: when an organization or state declines, members can use "voice" (stay and push for reform) or "exit" (leave). Thiel’s philosophy consistently favors exit, new jurisdictions, additional citizenships, and technologies that route around politics rather than reform it.',
    template: 'comparison',
    templateData: {
      title: 'Two responses to decline',
      headers: ['Response', 'What it means', "Thiel's pattern"],
      rows: [
        { label: 'Voice', cells: ['Reform from within', 'Largely skeptical'] },
        { label: 'Exit', cells: ['Leave or build outside', 'Seasteading, passports, Argentina'] },
      ],
      footnote:
        'For people who cannot "exit," the system Thiel hedges against is the only one they have.',
    },
    realWorld:
      'The risks Thiel hedges against, runaway AI, instability, are precisely the ones his companies help accelerate. The young inherit the system; they do not get to escape it.',
    courseId: 'geopolitics-101-1',
    courseTitle: 'Geopolitical Risk in Markets',
  },

  'in-q-tel': {
    id: 'in-q-tel',
    term: 'In-Q-Tel',
    definition:
      'The not-for-profit strategic investor founded by the CIA in 1999 to back startups whose technology could serve U.S. intelligence. In-Q-Tel was an early funder reported behind Palantir, an illustration of how national-security capital can seed a company years before it ever reaches public markets.',
    template: 'schema',
    templateData: {
      title: 'How In-Q-Tel works',
      nodes: [
        {
          label: 'Intelligence community identifies a technology gap',
          sectors: [],
          color: '#ef4444',
        },
        { label: 'In-Q-Tel invests in a startup addressing it', sectors: [], color: '#f59e0b' },
        {
          label: 'Startup builds a dual-use (gov + commercial) product',
          sectors: [],
          color: '#10b981',
        },
        { label: 'Agencies become anchor customers', sectors: [], color: '#3b82f6' },
      ],
    },
    realWorld:
      'Palantir’s reported early In-Q-Tel backing helped it win the government contracts that became its core business, a head start most startups never get, and a reason its growth tracks defense and intelligence budgets.',
    courseId: 'geopolitics-101-4',
    courseTitle: 'Supply Chain Geopolitics',
  },

  'political-patronage': {
    id: 'political-patronage',
    term: 'Political Patronage',
    definition:
      'The practice of an established power-holder using money and access to identify, fund, and elevate political talent who will carry the patron’s priorities into office. Thiel’s backing of JD Vance, from a 2011 lecture to a record-setting 2022 Senate campaign, is a textbook case.',
    template: 'timeline',
    templateData: {
      title: 'Thiel → Vance: patronage in action',
      events: [
        {
          year: '2011',
          label: 'Vance hears Thiel speak at Yale Law',
          detail: 'Later calls the talk formative',
        },
        {
          year: '2010s',
          label: 'Vance works in Thiel’s orbit',
          detail: 'Silicon Valley venture roles',
        },
        {
          year: '2022',
          label: '$15M+ to Vance’s Senate run',
          detail: 'A record for a single race at the time',
        },
        {
          year: '2024',
          label: 'Vance on the presidential ticket',
          detail: 'Thiel reportedly brokered the Trump introduction',
        },
      ],
    },
    realWorld:
      'Thiel rarely runs for anything. His political method is patronage: back the right individual early and let proximity compound, mimetic theory applied to power.',
    courseId: 'geopolitics-101-1',
    courseTitle: 'Geopolitical Risk in Markets',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Private credit / BDC maturity-wall article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'business-development-company': {
    id: 'business-development-company',
    term: 'Business Development Company (BDC)',
    definition:
      'A publicly traded or non-traded fund that lends to mid-sized private companies, giving ordinary investors access to private credit. BDCs must distribute most of their income as dividends, which makes them high-yield vehicles, and exposes them directly to the credit quality of the loans they hold.',
    template: 'comparison',
    templateData: {
      title: 'BDC vs. traditional bond fund',
      headers: ['Feature', 'BDC', 'Bond fund'],
      rows: [
        { label: 'Holdings', cells: ['Direct private loans', 'Tradable public bonds'] },
        { label: 'Liquidity', cells: ['Often gated / quarterly', 'Daily'] },
        { label: 'Income signal', cells: ['PIK + non-accruals', 'Coupon + price'] },
      ],
      footnote:
        'Because BDC loans are private and marked to model, the income statement (PIK, non-accruals) often reveals stress before the NAV does.',
    },
    realWorld:
      'When a BDC reports rising payment-in-kind income, it is collecting less cash than its headline yield implies, a leading indicator that the maturity wall ahead could be harder to refinance than the dividend suggests.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  'amend-and-extend': {
    id: 'amend-and-extend',
    term: 'Amend-and-Extend',
    definition:
      'A liability-management transaction in which a borrower and its lenders renegotiate an existing loan to push out the maturity date rather than repaying or refinancing it. It defers the refinancing question, useful for healthy credits, a way to delay recognition of trouble for weak ones.',
    template: 'comparison',
    templateData: {
      title: 'Why the maturity wall moved to 2028-2029',
      headers: ['Action', 'Effect', 'Risk'],
      rows: [
        {
          label: 'Amend-and-extend',
          cells: ['Pushes maturity out 1-3 years', 'Stacks weak credits later'],
        },
        { label: 'Refinance', cells: ['New loan repays old', 'Reprices to current rates'] },
        { label: 'Repay', cells: ['Debt retired', 'Needs cash or asset sale'] },
      ],
      footnote:
        'Repricings and refinancings made up 75-85% of leveraged-loan issuance in 2024-2025 (Fitch), thinning near-term maturities.',
    },
    realWorld:
      'Each extension bets the borrower will be healthier, or rates lower, when the new maturity arrives. For marginal credits, repeated extensions quietly turn a refinancing question into a solvency one.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  'payment-in-kind': {
    id: 'payment-in-kind',
    term: 'Payment-in-Kind (PIK)',
    definition:
      'Interest a borrower defers by adding it to the loan’s principal instead of paying it in cash. PIK lets a lender book income it has not actually collected, flattering reported yield and the appearance of credit health, which is why a rising PIK share is a classic early-warning sign.',
    template: 'comparison',
    templateData: {
      title: 'Cash interest vs. PIK',
      headers: ['Type', 'Cash received', 'What it signals'],
      rows: [
        { label: 'Cash interest', cells: ['Yes', 'Borrower is servicing debt'] },
        { label: 'PIK', cells: ['No, added to principal', 'Borrower is conserving cash'] },
      ],
      footnote:
        'PIK above ~10% of a BDC’s interest income is a flag worth scrutinizing; the sector average is around 8% and rising (2026).',
    },
    realWorld:
      'When PIK climbs, a fund’s yield can look healthy while the cash behind it thins out. Analysts estimate the industry’s true stress rate is near 5%, roughly double the sub-2% carried in reported NAVs.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  'long-term-debt-cycle': {
    id: 'long-term-debt-cycle',
    term: 'Long-Term Debt Cycle',
    definition:
      'The multi-year pattern in which debt builds up while borrowing feels cheap and safe, until the accumulated debt-service burden eventually forces a reckoning, refinancing, restructuring, or default. A sector’s maturity wall is a small instance of this larger, recurring rhythm.',
    template: 'timeline',
    templateData: {
      title: 'Phases of a long-term debt cycle',
      events: [
        {
          year: 'Accumulation',
          label: 'Cheap money lifts leverage',
          detail: 'Debt grows faster than income; risk feels low',
        },
        {
          year: 'The squeeze',
          label: 'Rates rise, burden grows',
          detail: 'Debt service outpaces cash flow',
        },
        {
          year: 'Reckoning',
          label: 'Roll, cut, sell, or hand over equity',
          detail: 'Maturities must be serviced or settled',
        },
        {
          year: 'Deleveraging',
          label: 'Orderly or disorderly',
          detail: 'Extensions and paydowns, or defaults and markdowns',
        },
      ],
    },
    realWorld:
      'Private credit scaled to ~$1.7 trillion during a decade of near-zero rates. The 2028-2029 maturity wall is the back end of that accumulation phase, the point where the borrowing has to be settled.',
    courseId: 'macro-indicators-2',
    courseTitle: 'Understanding Economic Indicators',
  },

  deleveraging: {
    id: 'deleveraging',
    term: 'Deleveraging',
    definition:
      'The process by which an over-indebted borrower, sector, or economy reduces its debt burden. It runs along a spectrum from orderly (extensions, equity injections, gradual paydown) to disorderly (forced asset sales, defaults, and sharp markdowns).',
    template: 'comparison',
    templateData: {
      title: 'Orderly vs. disorderly deleveraging',
      headers: ['Path', 'Mechanics', 'Outcome'],
      rows: [
        {
          label: 'Orderly',
          cells: ['Extend, refinance, equity cures', 'Debt works down gradually'],
        },
        {
          label: 'Disorderly',
          cells: ['Forced sales, defaults', 'NAV markdowns, clustered losses'],
        },
      ],
      footnote:
        'What tips one to the other is flexibility, refinancing access, equity cushions, and income trajectory.',
    },
    realWorld:
      'For private credit, the fork shows up in the income statement before the maturity schedule: rising PIK, climbing non-accruals, and widening discounts to NAV signal the soft resolution slipping toward the hard one.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  'maturity-wall': {
    id: 'maturity-wall',
    term: 'Maturity Wall',
    definition:
      'A maturity wall is a concentration of debt that all comes due within a short, specific window, here, the cluster of private-credit and BDC loans maturing in 2028 and 2029. When too much debt matures at once into tight financing conditions, borrowers can struggle to refinance, which turns a scheduling issue into a potential credit event.',
    template: 'comparison',
    templateData: {
      title: 'Near-term maturities vs. the wall',
      headers: ['Period', 'BDC maturities', 'Risk'],
      rows: [
        { label: '2026 (near-term)', cells: ['~$15B (<20% of total)', 'Benign'] },
        { label: '2028–2029 (the wall)', cells: ['Peak concentration', 'Elevated'] },
      ],
      footnote: 'Only ~$15B of ~$84B in BDC assets mature in 2026; the load peaks in 2028–2029.',
    },
    realWorld:
      'The danger of a maturity wall is timing: refinancing a few loans is easy, but refinancing a wall of them at once, into higher rates and thinner liquidity, is where defaults cluster.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  'leveraged-loan': {
    id: 'leveraged-loan',
    term: 'Leveraged Loan',
    definition:
      'A leveraged loan is a floating-rate loan made to a company that already carries significant debt, a below-investment-grade, or “B”-tier, borrower. These loans finance buyouts and refinancings and are the raw material of both the syndicated market and private credit. Because their rate floats, the borrower’s interest cost rises directly with policy rates.',
    template: 'comparison',
    templateData: {
      title: 'Leveraged loan vs. investment-grade bond',
      headers: ['Feature', 'Leveraged loan', 'IG bond'],
      rows: [
        { label: 'Borrower', cells: ['Below investment grade', 'Investment grade'] },
        { label: 'Rate', cells: ['Floating', 'Usually fixed'] },
        { label: 'Default risk', cells: ['Higher', 'Lower'] },
      ],
      footnote:
        'Issuers rated ‘B-’ or below make up roughly 68% of 2028 leveraged-loan maturities.',
    },
    realWorld:
      'Because leveraged loans float, the climb in base rates raised borrowers’ debt-service costs in real time, the squeeze that sits behind the maturity wall.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  'dry-powder': {
    id: 'dry-powder',
    term: 'Dry Powder',
    definition:
      'Dry powder is capital that investors have committed to a fund but that the manager has not yet deployed. In private credit it is firepower available to make new loans or refinance existing ones, a buffer that can absorb part of a maturity wall, though lenders deploy it on their own terms and at current pricing.',
    template: 'comparison',
    templateData: {
      title: 'Private credit firepower',
      headers: ['Metric', 'Value'],
      rows: [
        { label: 'Undeployed dry powder', cells: ['$500B+ (mid-2025)'] },
        { label: 'Total private credit', cells: ['~$1.7 trillion'] },
      ],
      footnote:
        'Dry powder can refinance the strongest borrowers into the wall, but only at the price the lender sets.',
    },
    realWorld:
      'More than $500 billion of committed-but-undeployed capital is the system’s main shock absorber against the 2028–2029 wall.',
    courseId: 'fixed-income-101-1',
    courseTitle: 'Credit and Fixed Income',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Critical minerals reserve-concentration article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'mineral-reserves': {
    id: 'mineral-reserves',
    term: 'Mineral Reserves',
    definition:
      'Reserves are the portion of a mineral deposit that is economically extractable at the time of assessment, not the total amount in the earth’s crust, which is the broader "resource." Because economics decide the boundary, reserves grow or shrink as prices and mining technology change: a deposit uneconomic at one price becomes a reserve at a higher one.',
    template: 'comparison',
    templateData: {
      title: 'Reserves vs. resources',
      headers: ['Term', 'What it counts', 'Moves with'],
      rows: [
        { label: 'Reserves', cells: ['Economically mineable now', 'Prices, technology, policy'] },
        { label: 'Resources', cells: ['All identified material', 'Geology (mostly fixed)'] },
      ],
      footnote:
        'Reserve shares, not resource shares, constrain the next decade of supply, which is why the USGS reserve figures are the relevant chokepoint measure.',
    },
    realWorld:
      'A country’s reserve share is what gives it near-term leverage: China’s ~48% of rare-earth reserves and South Africa’s 83% of platinum-group metals are reserve positions, and they set the supply constraints the energy transition has to work around.',
    courseId: 'macro-indicators-2',
    courseTitle: 'Reading Macro Data',
  },

  'platinum-group-metals': {
    id: 'platinum-group-metals',
    term: 'Platinum-Group Metals (PGMs)',
    definition:
      'A set of six related metals, platinum, palladium, rhodium, ruthenium, iridium, and osmium, prized for catalytic and high-temperature properties. They are essential to catalytic converters, hydrogen electrolyzers, jet-engine coatings, and chip fabrication, and their reserves are the most geographically concentrated of any major mineral.',
    template: 'comparison',
    templateData: {
      title: 'Where PGM reserves sit',
      headers: ['Holder', 'Position'],
      rows: [
        { label: 'South Africa', cells: ['~83% of world reserves'] },
        { label: 'Russia', cells: ['Most of the remainder'] },
      ],
      footnote:
        'South Africa’s 83% reserve share (USGS 2026) is the single most concentrated position in the entire mineral map.',
    },
    realWorld:
      'PGMs are both a green-tech input (autocatalysts, electrolyzers) and a defense input (engine coatings, sensors), so an 83% single-country reserve share registers as a security concern, not just a commodity one.',
    courseId: 'geopolitics-101-1',
    courseTitle: 'Resources and Power',
  },

  'rare-earth-elements': {
    id: 'rare-earth-elements',
    term: 'Rare-Earth Elements (REEs)',
    definition:
      'A group of 17 metals, including neodymium and dysprosium, used to make the high-strength permanent magnets in electric motors, wind turbines, guided munitions, and hard drives. They are not geologically rare, but their reserves and, far more so, their processing are concentrated in China.',
    template: 'comparison',
    templateData: {
      title: 'Rare-earth reserves vs. leverage',
      headers: ['Holder', 'Reserves', 'Note'],
      rows: [
        { label: 'China', cells: ['44.0 Mt (~48%)', 'Dominant processing share'] },
        { label: 'Brazil', cells: ['21.0 Mt (~23%)', 'Second-largest reserves'] },
        { label: 'United States', cells: ['1.9 Mt (~2%)', 'Import-dependent'] },
      ],
      footnote:
        'World reserve base is 91.9 Mt (USGS 2026). China’s real leverage rests on processing, where its share far exceeds its ~48% of reserves.',
    },
    realWorld:
      'Because the value and dependency concentrate in the midstream (processing), reserve share understates China’s position, the reason the U.S. response is a stockpile ("Project Vault") rather than mining alone.',
    courseId: 'geopolitics-101-4',
    courseTitle: 'Resources and Power',
  },

  'supply-chain-chokepoint': {
    id: 'supply-chain-chokepoint',
    term: 'Supply-Chain Chokepoint',
    definition:
      'A single point in a global supply chain, a country, a strait, a processing step, through which so much of a good passes that a disruption there ripples worldwide. In minerals, a chokepoint does not require a monopoly: a 25–50% reserve or processing share in one jurisdiction is enough for one government’s policy to move a global price.',
    template: 'comparison',
    templateData: {
      title: 'What makes a mineral a chokepoint',
      headers: ['Factor', 'Effect'],
      rows: [
        { label: 'High single-country share', cells: ['One policy moves the price'] },
        { label: 'No substitute', cells: ['Buyers cannot route around it'] },
        { label: 'Located in a fragile state', cells: ['Standing supply risk'] },
      ],
      footnote:
        'Cobalt (DRC ~50%) and bauxite (Guinea ~26%) combine high concentration with political fragility, the sharpest chokepoint profile.',
    },
    realWorld:
      'Morocco’s 69% of phosphate is a food-security chokepoint; the DRC’s ~50% of cobalt is a battery one. Neither is a monopoly, yet each lets one country’s decisions reverberate globally.',
    courseId: 'geopolitics-101-1',
    courseTitle: 'Resources and Power',
  },

  'critical-minerals-list': {
    id: 'critical-minerals-list',
    term: 'Critical Minerals List',
    definition:
      'The official U.S. roster of minerals deemed essential to the economy and national security and vulnerable to supply disruption, maintained by the USGS under the Energy Act of 2020 and updated periodically. Being on the list drives federal permitting priority, stockpiling, and supply-chain policy.',
    template: 'timeline',
    templateData: {
      title: 'How the list became policy',
      events: [
        {
          year: '2020',
          label: 'Energy Act',
          detail: 'Mandates a USGS critical-minerals methodology',
        },
        {
          year: '2022',
          label: 'List expanded',
          detail: 'USGS list grows to 50 mineral commodities',
        },
        {
          year: '2026',
          label: 'Stockpiling',
          detail: '"Project Vault" targets rare earths, lithium, nickel',
        },
      ],
    },
    realWorld:
      'The critical-minerals list is effectively a map of where U.S. import dependence meets strategic use, and it is redrawn only about once a year, which makes it a slow-moving, decisive macro variable.',
    courseId: 'geopolitics-101-1',
    courseTitle: 'Resources and Power',
  },

  /* ════════════════════════════════════════════════════════════════════════
     FDA peptide compounding vote article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'advisory-committee': {
    id: 'advisory-committee',
    term: 'FDA Advisory Committee',
    definition:
      'A panel of outside experts the FDA convenes to review a question and vote a recommendation. The vote is ADVISORY: the FDA is not obliged to follow it, and historically follows advisory committees most but not all of the time. A recommendation is the start of a process, not a decision.',
    template: 'comparison',
    templateData: {
      title: 'An advisory vote is not an approval',
      headers: ['', 'Advisory-committee vote', 'FDA approval / listing'],
      rows: [
        { label: 'Binding?', cells: ['No, recommendation only', 'Yes, the legal decision'] },
        { label: 'Who decides', cells: ['Outside expert panel', 'FDA itself, after review'] },
        { label: 'What follows', cells: ['FDA may accept or decline', 'The change takes effect'] },
      ],
      footnote:
        'Here the FDA’s own staff recommended AGAINST the peptides the panel voted to recommend.',
    },
    realWorld:
      'The 8–6 BPC-157 vote was an advisory-committee recommendation, not an FDA action. The agency can still decline it, and its scientists had argued to.',
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },

  '503a-bulks-list': {
    id: '503a-bulks-list',
    term: '503A Bulks List',
    definition:
      'The roster of bulk drug substances that a 503A compounding pharmacy is permitted to use in patient-specific preparations. Inclusion permits compounding with the substance; it is NOT an FDA approval and certifies nothing about safety or efficacy. Adding a substance requires formal rulemaking, not just a committee vote.',
    template: 'timeline',
    templateData: {
      title: 'The path from a vote to the 503A list',
      events: [
        { year: 'Step 1', label: 'Advisory committee votes', detail: 'A recommendation only' },
        {
          year: 'Step 2',
          label: 'FDA decides',
          detail: 'May accept or decline the recommendation',
        },
        { year: 'Step 3', label: 'Proposed rule', detail: 'Notice-and-comment rulemaking opens' },
        {
          year: 'Step 4',
          label: 'Public comment',
          detail: 'Often months; can change or halt the rule',
        },
        { year: 'Step 5', label: 'Final rule', detail: 'Only now is the substance actually added' },
      ],
    },
    realWorld:
      'The peptide vote cleared Step 1 only. Every later step can reverse it, and none had started when the stock moved 13%.',
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },

  'compounding-pharmacy': {
    id: 'compounding-pharmacy',
    term: 'Compounding Pharmacy',
    definition:
      'A pharmacy that prepares a customized medication for a specific patient, a different dose, an allergen removed, a swallowable form. Compounded drugs require a prescription and are NOT reviewed by the FDA for quality, safety, or efficacy the way an approved drug is. 503A pharmacies serve individual prescriptions; 503B outsourcing facilities make larger batches under tighter FDA oversight.',
    template: 'comparison',
    templateData: {
      title: '503A vs 503B compounding',
      headers: ['', '503A pharmacy', '503B outsourcing facility'],
      rows: [
        {
          label: 'Scale',
          cells: ['Patient-specific prescriptions', 'Larger batches, can be office stock'],
        },
        { label: 'FDA oversight', cells: ['State-board led; lighter', 'Registers with FDA; cGMP'] },
        { label: 'Reviewed for efficacy?', cells: ['No', 'No'] },
      ],
      footnote:
        'Neither route reviews a drug for efficacy, the point compounding is not meant to become a second approval path.',
    },
    realWorld:
      'The vote concerned the 503A list, widening what pharmacies may compound, not approving a peptide as a drug.',
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },

  'peptide-therapeutics': {
    id: 'peptide-therapeutics',
    term: 'Peptide Therapeutics',
    definition:
      'Peptides are short chains of amino acids; some are established medicines (insulin, GLP-1 drugs) built on large, well-characterized trials. Characterization, knowing exactly which molecule you have and at what purity, is the floor beneath any safety or efficacy claim. When multiple different molecules are sold under one name, that floor is missing.',
    template: 'comparison',
    templateData: {
      title: 'Well-characterized vs "same name, different molecule"',
      headers: ['', 'Approved peptide drug', 'BPC-157 as sold'],
      rows: [
        { label: 'Identity', cells: ['One defined molecule', 'Multiple molecules under one name'] },
        { label: 'Human data', cells: ['Large controlled trials', 'Roughly 30 humans tested'] },
        { label: 'Purity standard', cells: ['Specified and enforced', 'Not established'] },
      ],
      footnote:
        'FDA staff asked, on the record, "What is BPC-157?", characterization is exactly what was disputed.',
    },
    realWorld:
      'If a peptide is not well-characterized, an approval or listing in one form need not describe what a pharmacy compounds or a consumer buys.',
    courseId: 'tech-fundamentals-6',
    courseTitle: 'Reading the Science',
  },

  'bpc-157': {
    id: 'bpc-157',
    term: 'BPC-157',
    definition:
      'A peptide marketed for injury recovery and widely sold outside approved channels. At the July 2026 committee it was reviewed specifically for ulcerative colitis. The evidence FDA staff located was thin: one 46-person conference abstract using an enema formulation, not the injectable form sold, and roughly 30 humans tested with the substance overall. This entry is descriptive and makes no efficacy claim.',
    template: 'timeline',
    templateData: {
      title: 'The BPC-157 evidence base, as the FDA described it',
      events: [
        {
          year: 'Indication',
          label: 'Reviewed for ulcerative colitis',
          detail: 'Not general "healing"',
        },
        { year: 'Trial', label: '46-person meeting abstract', detail: 'Administered as an enema' },
        { year: 'Form sold', label: 'Injection', detail: 'Not the route the abstract studied' },
        {
          year: 'Humans tested',
          label: '~30 total',
          detail: 'vs hundreds of thousands for GLP-1s',
        },
        {
          year: 'Safety',
          label: '3 adverse-event reports',
          detail: 'Following injection; under-reported',
        },
      ],
    },
    realWorld:
      'The gap between BPC-157’s online popularity and its evidence base is the core tension of the vote.',
    courseId: 'tech-fundamentals-6',
    courseTitle: 'Reading the Science',
  },

  'notice-and-comment-rulemaking': {
    id: 'notice-and-comment-rulemaking',
    term: 'Notice-and-Comment Rulemaking',
    definition:
      'The formal process a US agency must follow to make or change a binding rule: publish a proposed rule, take public comment, respond, and issue a final rule. It typically runs many months to years, and can be narrowed, delayed, or abandoned along the way. It is the real gate standing between an advisory vote and any change to the 503A list.',
    template: 'timeline',
    templateData: {
      title: 'How a federal rule is actually made',
      events: [
        {
          year: 'NPRM',
          label: 'Proposed rule published',
          detail: 'Agency states the intended change',
        },
        {
          year: 'Comment',
          label: 'Public comment period',
          detail: 'Often 30–60+ days, frequently extended',
        },
        { year: 'Review', label: 'Agency responds', detail: 'Must address substantive comments' },
        {
          year: 'Final',
          label: 'Final rule issued',
          detail: 'Or withdrawn, completion is not guaranteed',
        },
      ],
    },
    realWorld:
      'None of this had begun on July 23. The market priced an outcome that depends on a process that had not started.',
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },

  'cash-pay-healthcare': {
    id: 'cash-pay-healthcare',
    term: 'Cash-Pay Healthcare',
    definition:
      'Care and products a patient pays for directly, outside insurance and pharmacy-benefit reimbursement. Compounded peptides are largely cash-pay, which lets a category grow without touching the rebate and formulary economics that pharmacy-benefit managers monetize, and also means it does not ride existing insurance rails.',
    template: 'comparison',
    templateData: {
      title: 'Cash-pay vs insured channels',
      headers: ['', 'Cash-pay (compounded peptides)', 'Insured / PBM channel'],
      rows: [
        { label: 'Who pays', cells: ['Patient, directly', 'Insurer, with rebates'] },
        { label: 'Grows via', cells: ['Demand + price', 'Formulary access + coverage'] },
        { label: 'PBM exposure', cells: ['Largely outside it', 'Central to it'] },
      ],
      footnote: 'This is why WBA/CVS exposure to a compounded-peptide market is real but diluted.',
    },
    realWorld:
      'A cash-pay boom can lift telehealth platforms while barely touching the pharmacy-benefit businesses next to them.',
    courseId: 'valuation-101-2',
    courseTitle: 'Business Models and Margins',
  },

  'regulatory-catalyst': {
    id: 'regulatory-catalyst',
    term: 'Regulatory Catalyst',
    definition:
      'A regulatory event, a vote, a designation, a ruling, that moves a stock. Markets often reprice hard on non-binding steps because a bullish headline compresses a long, uncertain, reversible process into one word. The size of the move can far exceed the actual change in probability the event delivered.',
    template: 'comparison',
    templateData: {
      title: 'Binding vs non-binding catalysts',
      headers: ['', 'Non-binding (this vote)', 'Binding (a final rule / approval)'],
      rows: [
        { label: 'Changes the odds by', cells: ['A little', 'A lot'] },
        { label: 'Reversible?', cells: ['Yes', 'Rarely'] },
        { label: 'Typical price reaction', cells: ['Often outsized', 'Priced more fully'] },
      ],
      footnote: 'HIMS moved ~13% on a recommendation that binds no one and starts no rule.',
    },
    realWorld:
      'The move bought an option on a rulemaking that had not begun, the classic shape of a mispriced procedural catalyst.',
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Catalysts and Event Risk',
  },

  'adverse-event-reporting': {
    id: 'adverse-event-reporting',
    term: 'Adverse Event Reporting',
    definition:
      'The system (in the US, the FDA’s FAERS database) through which harms from a drug are reported after use. Reports are voluntary for consumers and heavily under-reported for compounded and consumer-sold products, so a low count is a weak signal in both directions: not proof of safety, and not proof of harm. Three reports is a small number that should be read with that caveat.',
    template: 'comparison',
    templateData: {
      title: 'What a low adverse-event count does and does not mean',
      headers: ['', 'What it is NOT', 'What it IS'],
      rows: [
        { label: 'A safety guarantee', cells: ['No', '–'] },
        { label: 'Evidence of harm', cells: ['No', '–'] },
        { label: 'A weak, under-reported signal', cells: ['–', 'Yes'] },
      ],
      footnote:
        'Compounded and consumer products are under-reported, so absence of reports is not evidence of absence of harm.',
    },
    realWorld:
      'The FDA cited three adverse-event reports after BPC-157 injection, enough to note, too few to conclude much from either way.',
    courseId: 'tech-fundamentals-6',
    courseTitle: 'Reading the Science',
  },

  'total-addressable-market': {
    id: 'total-addressable-market',
    term: 'Total Addressable Market',
    definition:
      'The full revenue a product or category could theoretically capture. TAM estimates are built from stacked assumptions, adoption, price, capture rate, so two credible firms can produce very different numbers for the same market. Treat a TAM as a scenario, not a measurement.',
    template: 'comparison',
    templateData: {
      title: 'Two firms, one market, a billion dollars apart',
      headers: ['', 'Leerink', 'Needham'],
      rows: [
        { label: 'Market size', cells: ['~$2.2B', 'Up to $3.3B'] },
        { label: 'Key assumption', cells: ['~20% Hims capture', 'Higher category size'] },
        { label: 'Certainty', cells: ['Scenario', 'Scenario'] },
      ],
      footnote:
        'The spread comes from assumptions about rulemaking, characterization, and reimbursement that are not yet resolved.',
    },
    realWorld:
      'A $2.2B vs $3.3B gap for the same peptide market shows how much of a TAM is assumption rather than fact.',
    courseId: 'valuation-101-1',
    courseTitle: 'Sizing a Market',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Africa refining / Dangote inflection article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'downstream-sector': {
    id: 'downstream-sector',
    term: 'Downstream Sector',
    definition:
      'The refining, processing, and distribution end of the oil and gas industry, turning crude into gasoline, diesel, jet fuel, and petrochemicals and getting them to buyers. It is where raw barrels become finished, higher-value products.',
    template: 'schema',
    templateData: {
      title: 'The three stages of the oil value chain',
      nodes: [
        {
          label: 'Upstream',
          sectors: ['Exploration', 'Drilling', 'Crude extraction'],
          color: '#f59e0b',
        },
        {
          label: 'Midstream',
          sectors: ['Pipelines', 'Storage', 'Tanker transport'],
          color: '#3b82f6',
        },
        {
          label: 'Downstream',
          sectors: ['Refining', 'Fuel distribution', 'Petrochemicals'],
          color: '#10b981',
        },
      ],
    },
    realWorld:
      'Africa long exported upstream (raw crude) and imported downstream (finished fuel). Building refineries captures the downstream value, and margin, at home.',
  },

  'single-train-refinery': {
    id: 'single-train-refinery',
    term: 'Single-Train Refinery',
    definition:
      'A refinery built as one continuous, integrated processing line rather than several smaller parallel units ("trains"). It shares utilities, hydrogen, and heat across the whole plant, lowering cost per barrel, but an outage can idle the entire facility at once.',
    template: 'comparison',
    templateData: {
      title: 'Single-train vs multi-train refining',
      headers: ['Design', 'Cost per barrel', 'Outage risk'],
      rows: [
        {
          label: 'Single-train',
          cells: ['Lower (shared utilities)', 'High, one fault idles all'],
        },
        {
          label: 'Multi-train',
          cells: ['Higher (duplicated units)', 'Lower, units fail independently'],
        },
      ],
      footnote:
        'Dangote is the first single-train refinery to run at 650,000 bpd, a scale no other single line had reached.',
    },
  },

  'refining-capacity': {
    id: 'refining-capacity',
    term: 'Refining Capacity',
    definition:
      'The volume of crude a refinery can process, measured in barrels per day (bpd). It sets the ceiling on how much finished fuel a plant, or a country, can make, but the ceiling is only reached when the plant runs reliably.',
    template: 'comparison',
    templateData: {
      title: "The world's largest single-site refineries",
      headers: ['Site', 'Capacity', 'Status'],
      rows: [
        { label: 'Jamnagar (India)', cells: ['~1.36M bpd', 'Current record holder'] },
        { label: 'Dangote (Nigeria)', cells: ['650k → 1.4M planned', 'Would take the record'] },
      ],
      footnote:
        'At its planned 1.4M bpd, Dangote would surpass Jamnagar as the largest refining capacity at one site.',
    },
  },

  'foreign-exchange-reserves': {
    id: 'foreign-exchange-reserves',
    term: 'Foreign-Exchange Reserves',
    definition:
      'The hard-currency (mostly US dollar) holdings a country keeps to pay for imports and defend its currency. Fuel imports drain reserves every time a cargo lands; refining domestically removes that recurring dollar demand.',
    template: 'comparison',
    templateData: {
      title: 'How domestic refining eases FX pressure',
      headers: ['Fuel sourcing', 'Dollar demand', 'Effect on local currency'],
      rows: [
        {
          label: 'Import refined fuel',
          cells: ['Recurring, every cargo', 'Persistent downward pressure'],
        },
        {
          label: 'Refine at home',
          cells: ['Reduced / can earn dollars', 'Relieves pressure on the naira'],
        },
      ],
      footnote:
        'Analysts estimate domestic refining could save Nigeria up to $10 billion a year in FX.',
    },
  },

  'crude-oil-benchmark': {
    id: 'crude-oil-benchmark',
    term: 'Crude-Oil Benchmark',
    definition:
      "A reference crude grade whose price sets the basis for pricing other barrels. Brent and WTI are the global benchmarks; regional grades like Nigeria's Bonny Light trade at a differential to them based on quality and location.",
    template: 'comparison',
    templateData: {
      title: 'Major crude benchmarks',
      headers: ['Benchmark', 'Region', 'Grade'],
      rows: [
        { label: 'Brent', cells: ['North Sea / global', 'Light, sweet'] },
        { label: 'WTI', cells: ['US (Cushing)', 'Light, sweet'] },
        { label: 'Bonny Light', cells: ['Nigeria', 'Light, very low sulfur'] },
      ],
      footnote:
        'African barrels are typically priced at a differential to Brent, which anchors Atlantic-basin crude.',
    },
  },

  'refined-product-exports': {
    id: 'refined-product-exports',
    term: 'Refined-Product Exports',
    definition:
      'Sales of finished fuels, gasoline, diesel, jet fuel, rather than raw crude. Exporting products instead of crude captures the refining margin domestically and shifts a country up the value chain.',
    template: 'comparison',
    templateData: {
      title: 'Exporting crude vs exporting product',
      headers: ['Export type', 'Value captured', 'Who earns the margin'],
      rows: [
        { label: 'Raw crude', cells: ['Extraction only', 'The foreign refiner'] },
        { label: 'Refined product', cells: ['Extraction + refining', 'The domestic refiner'] },
      ],
      footnote:
        'A West Africa that exports product rather than crude keeps the refining margin on the continent.',
    },
  },

  'coal-to-liquids': {
    id: 'coal-to-liquids',
    term: 'Coal-to-Liquids (CTL)',
    definition:
      'A process that synthesizes liquid fuels from coal rather than crude oil, using gasification and Fischer-Tropsch synthesis. It is energy-intensive and carbon-heavy, and economical only in specific circumstances, such as a country with abundant coal and constrained oil access.',
    template: 'comparison',
    templateData: {
      title: 'Coal-to-liquids vs conventional refining',
      headers: ['Feedstock', 'Process', 'Carbon intensity'],
      rows: [
        { label: 'CTL (Secunda)', cells: ['Coal', 'Gasification + Fischer-Tropsch', 'Very high'] },
        { label: 'Crude refining', cells: ['Crude oil', 'Distillation + cracking', 'Lower'] },
      ],
      footnote:
        "South Africa's Secunda is the world's largest commercial coal-to-liquids plant, a legacy of sanctions-era fuel self-sufficiency.",
    },
  },

  'nameplate-capacity': {
    id: 'nameplate-capacity',
    term: 'Nameplate Capacity',
    definition:
      'The rate a plant is designed to process under ideal conditions, the number "on the plate." Achieved output is what it actually delivers; for aging or poorly maintained refineries the gap between the two can be enormous.',
    template: 'comparison',
    templateData: {
      title: 'Nameplate vs achieved output',
      headers: ['Measure', 'What it is', 'Example'],
      rows: [
        { label: 'Nameplate', cells: ['Designed max rate', 'Port Harcourt: 210k bpd'] },
        { label: 'Achieved', cells: ['Actual throughput', 'Often a small fraction, or zero'] },
      ],
      footnote:
        "A chunk of Africa's 3.5M bpd headline is nameplate capacity awaiting rehabilitation, not delivered barrels.",
    },
  },

  'import-substitution': {
    id: 'import-substitution',
    term: 'Import Substitution',
    definition:
      'An economic strategy of producing domestically what a country previously imported, to keep spending and jobs at home and reduce external dependence. Refining fuel locally instead of importing it is a textbook case.',
    template: 'comparison',
    templateData: {
      title: 'Importing vs substituting fuel supply',
      headers: ['Approach', 'Supply chain', 'Economic effect'],
      rows: [
        {
          label: 'Import fuel',
          cells: ['Long, overseas refiners', 'Spending and margin leave the country'],
        },
        {
          label: 'Substitute (refine locally)',
          cells: ['Short, regional', 'Spending and jobs stay home'],
        },
      ],
      footnote:
        'South Africa, Ghana, and Kenya sourcing Dangote product is import substitution at a regional scale.',
    },
  },

  'crack-spread': {
    id: 'crack-spread',
    term: 'Crack Spread',
    definition:
      "A refiner's core margin: the difference between the price of the crude it buys and the combined value of the refined products it sells. It is the single biggest driver of independent refiners' profitability.",
    template: 'formula',
    templateData: {
      formula: 'Crack Spread = Value of Refined Products − Cost of Crude',
      example: {
        title: 'Simplified 3-2-1 crack',
        substitution:
          '3 barrels crude in → 2 barrels gasoline + 1 barrel distillate out; the margin is the spread.',
      },
    },
    realWorld:
      'Independent refiners like Valero live and die by the crack spread, when product values outrun crude costs, margins expand regardless of the absolute oil price.',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Data-pipeline consolidation article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'reverse-acquihire': {
    id: 'reverse-acquihire',
    term: 'Reverse-Acquihire',
    definition:
      "A deal in which an acquirer hires a startup's founders and key team and licenses its data or IP, without buying the company itself. It captures the talent and the data pipeline while leaving the corporate shell, and the merger-review trigger, behind.",
    template: 'comparison',
    templateData: {
      title: 'Three ways to absorb a startup',
      headers: ['Structure', 'What is acquired', 'Merger review?'],
      rows: [
        { label: 'Full acquisition', cells: ['The whole company', 'Yes, if over the threshold'] },
        { label: 'Acquihire', cells: ['The company, mainly for its team', 'Often, if reportable'] },
        {
          label: 'Reverse-acquihire',
          cells: ['Team hired + data/IP licensed', 'Structured to avoid it'],
        },
      ],
      footnote:
        'Over $40B flowed through reverse-acquihires (Mar 2024–mid 2026), drawing FTC and Senate scrutiny.',
    },
  },

  platformization: {
    id: 'platformization',
    term: 'Platformization',
    definition:
      'The strategy of collapsing separate point-solution categories, firewall, EDR, SIEM, identity, and the rest, into a single integrated vendor platform, so a customer buys one console instead of dozens. It is the M&A engine of the consolidation phase: the platform acquires the categories it lacks and integrates away the redundancy.',
    template: 'comparison',
    templateData: {
      title: 'Point solutions vs a consolidated platform',
      headers: ['Model', 'What the buyer manages', 'Vendor outcome'],
      rows: [
        { label: 'Point solutions', cells: ['~45 tools, many consoles', 'Many independents'] },
        { label: 'Platform', cells: ['One integrated stack', 'A few consolidators'] },
      ],
      footnote:
        '~75% of organizations pursued security vendor consolidation in 2026 (up from <33% in 2020, Gartner); Wiz ($32B), CyberArk ($25B), and Splunk ($28B) are the deals that express it.',
    },
  },

  'data-moat': {
    id: 'data-moat',
    term: 'Data Moat',
    definition:
      'A competitive advantage rooted in proprietary, hard-to-replicate data rather than in an algorithm. As models commoditize, the exclusive dataset a model runs on becomes the defensible asset that appreciates with use.',
    template: 'comparison',
    templateData: {
      title: 'Model vs data as the moat',
      headers: ['Asset', 'Defensibility', 'Trend'],
      rows: [
        { label: 'The model', cells: ['Low, open weights close the gap', 'Commoditizing'] },
        {
          label: 'Proprietary data',
          cells: ['High, cannot be scraped or reproduced', 'Appreciating'],
        },
      ],
      footnote: 'Acquirers pay for governed data because the right to use it is itself scarce.',
    },
  },

  'workflow-lock-in': {
    id: 'workflow-lock-in',
    term: 'Workflow Lock-In',
    definition:
      "A moat created by owning the position inside a customer's daily workflow, the system of record where the work actually happens. The switching costs of ripping that out, plus the accumulated interaction data, make the incumbent hard to displace regardless of who has the better model.",
    template: 'comparison',
    templateData: {
      title: 'Model in isolation vs embedded in the workflow',
      headers: ['Deployment', 'Value', 'Replaceable?'],
      rows: [
        { label: 'Model on a blank page', cells: ['A demo', 'Easily'] },
        { label: 'Model in the system of record', cells: ['A product', 'High switching cost'] },
      ],
      footnote: "Salesforce's 2026 targets were workflow-embedded SaaS, not model labs.",
    },
  },

  'data-governance': {
    id: 'data-governance',
    term: 'Data Governance',
    definition:
      'The ownership, licensing, lineage and liability rules that determine who is allowed to move which data through which pipelines. In a data-defined market, the right to use data legally is part of the moat, governed data beats scraped data.',
    template: 'schema',
    templateData: {
      title: 'The four questions of data governance',
      nodes: [
        { label: 'Ownership', sectors: ['Who owns the dataset'], color: '#10b981' },
        { label: 'Licensing', sectors: ['Who may move / use it'], color: '#3b82f6' },
        { label: 'Lineage', sectors: ['Where it came from'], color: '#a855f7' },
        { label: 'Liability', sectors: ['Who is responsible'], color: '#f59e0b' },
      ],
    },
    realWorld:
      "Increasingly a company's edge is not 'who has the best model' but 'who is allowed to run a model on the best data.'",
  },

  'hart-scott-rodino': {
    id: 'hart-scott-rodino',
    term: 'Hart-Scott-Rodino (HSR)',
    definition:
      'The U.S. law requiring parties to a large merger or acquisition to notify antitrust regulators and wait before closing, so deals can be reviewed. It is triggered by a size-of-transaction threshold, adjusted annually.',
    template: 'formula',
    templateData: {
      formula: 'Deal value > HSR threshold → reportable + waiting period',
      example: {
        title: '2026 threshold',
        substitution:
          'Size-of-transaction test ≈ $133.9M (adjusted). Below it, many deals avoid mandatory review.',
      },
    },
    realWorld:
      'Reverse-acquihires can move the data and talent an acquirer wants while structuring around the reportable-acquisition trigger.',
  },

  'sahm-rule': {
    id: 'sahm-rule',
    term: 'Sahm Rule',
    definition:
      'A real-time recession signal: it flags a downturn when the three-month average unemployment rate rises at least half a percentage point above its lowest point of the prior twelve months. It has historically triggered early in recessions.',
    template: 'formula',
    templateData: {
      formula: 'Trigger = (3-mo avg unemployment) − (12-mo low) ≥ 0.50',
      example: {
        title: 'Mid-2026 reading',
        substitution: 'Currently ≈ 0.10 against a 0.50 trigger, nowhere near a recession signal.',
      },
    },
    realWorld:
      'At 0.10 the Sahm Rule is one of several indicators saying the 2026 macro backdrop is benign, not recessionary.',
  },

  'yield-curve-inversion': {
    id: 'yield-curve-inversion',
    term: 'Yield-Curve Inversion',
    definition:
      'When short-term government bond yields rise above long-term yields, an unusual state that has historically been one of the most reliable leading indicators of recession, typically preceding downturns by several months to two years.',
    template: 'comparison',
    templateData: {
      title: 'Normal vs inverted yield curve',
      headers: ['State', 'Short vs long yields', 'Signal'],
      rows: [
        { label: 'Normal', cells: ['Long > short', 'Expansion-consistent'] },
        { label: 'Inverted', cells: ['Short > long', 'Historically precedes recessions'] },
      ],
      footnote: 'The NY Fed recession model is built on the yield-curve spread.',
    },
  },

  acquihire: {
    id: 'acquihire',
    term: 'Acquihire',
    definition:
      'An acquisition made primarily to obtain a company\'s employees rather than its products or revenue, "acquisition-hire." The company is bought and usually wound down; the team is retained.',
    template: 'comparison',
    templateData: {
      title: 'Acquihire vs reverse-acquihire',
      headers: ['Feature', 'Acquihire', 'Reverse-acquihire'],
      rows: [
        { label: 'Company purchased?', cells: ['Yes', 'No'] },
        { label: 'Primary target', cells: ['The team', 'The team + licensed data/IP'] },
        { label: 'Review exposure', cells: ['Standard', 'Structured to avoid'] },
      ],
      footnote: 'The reverse structure is the newer, antitrust-avoiding variant.',
    },
  },

  'infrastructure-lock-in': {
    id: 'infrastructure-lock-in',
    term: 'Infrastructure Lock-In',
    definition:
      'A moat created by becoming the compute or data substrate that other software depends on. Once workloads, pipelines and integrations are built on your layer, migrating off is costly, so the dependency itself is the durable advantage.',
    template: 'comparison',
    templateData: {
      title: 'Application layer vs infrastructure layer',
      headers: ['Layer', 'Example', 'Stickiness'],
      rows: [
        { label: 'Application', cells: ['A single AI feature', 'Swappable'] },
        { label: 'Infrastructure', cells: ['The data/compute substrate', 'Deeply embedded'] },
      ],
      footnote: 'Snowflake, Datadog and Palantir are public proxies for the substrate layer.',
    },
  },

  'leading-vs-lagging-indicators': {
    id: 'leading-vs-lagging-indicators',
    term: 'Leading vs Lagging Indicators',
    definition:
      'Leading indicators move before the economy does (yield curve, new orders, corporate deal-making); lagging indicators confirm a turn after it happens (unemployment, GDP). The tension in 2026 is whether aggressive consolidation is a leading signal the lagging macro data has not yet registered.',
    template: 'comparison',
    templateData: {
      title: 'Leading vs lagging',
      headers: ['Type', 'Timing', 'Examples'],
      rows: [
        { label: 'Leading', cells: ['Moves first', 'Yield curve, orders, M&A behavior'] },
        { label: 'Lagging', cells: ['Confirms later', 'Unemployment, GDP'] },
      ],
      footnote:
        'Is pipeline-consolidation a leading warning, or decoupled from the cycle? Present-day evidence is benign.',
    },
  },

  /* ════════════════════════════════════════════════════════════════════════
     Tokenization-as-collateral article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'real-world-assets': {
    id: 'real-world-assets',
    term: 'Real-world assets (RWA)',
    definition:
      'Tokenized claims on off-chain assets, treasuries, private credit, real estate, commodities, and even livestock, recorded on open blockchain rails so they can be transferred, traded, and borrowed against like any other digital token.',
    template: 'timeline',
    templateData: {
      title: 'From $1B to a projected $16T',
      events: [
        {
          year: 'Mar 2024',
          label: 'Tokenized US Treasuries cross $1B',
          detail: 'First time on record',
        },
        {
          year: 'Mid-2026',
          label: 'Total tokenized RWAs pass $30B',
          detail: '~30x since 2024, ex-stablecoins',
        },
        { year: '2030', label: 'McKinsey conservative case', detail: '~$2T' },
        { year: '2030', label: 'BCG high case', detail: '~$16T' },
        { year: '2034', label: 'Standard Chartered projection', detail: '~$30T' },
      ],
    },
  },

  'collateral-utility': {
    id: 'collateral-utility',
    term: 'Collateral utility',
    definition:
      'The value unlocked when an illiquid asset becomes verifiable, transferable collateral that can be borrowed against instantly on open rails, the first thing an asset does once tokenized is get pledged for a loan.',
    template: 'comparison',
    templateData: {
      title: 'Illiquid asset vs tokenized collateral',
      headers: ['Stage', 'What a lender must do', 'Speed to a loan'],
      rows: [
        {
          label: 'Illiquid (today)',
          cells: ['Inspect, appraise, chase paperwork', 'Weeks, if at all'],
        },
        {
          label: 'Tokenized collateral',
          cells: ['Read the on-chain record + sensor feed', 'Minutes'],
        },
      ],
      footnote:
        '~$16T of illiquid assets sits outside the borrowing system today (BCG-derived); the Paraná cow pilot puts sensor-verified livestock collateral on B3 and deposit-and-borrow flows run against tokenized buildings on lending protocols.',
    },
  },

  'msme-finance-gap': {
    id: 'msme-finance-gap',
    term: 'MSME finance gap',
    definition:
      'The difference between what micro, small, and medium enterprises need to borrow and the formal credit actually available to them, the demand-side case for collateral tokenization in emerging markets.',
    template: 'comparison',
    templateData: {
      title: 'Sizing the gap',
      headers: ['Measure', 'Figure', 'Source'],
      rows: [
        { label: 'Formal MSME finance gap', cells: ['~$5.7T', 'IFC / SME Finance Forum'] },
        { label: 'Including informal enterprises', cells: ['~$8T', 'Aggregate estimate'] },
        { label: 'Sub-Saharan Africa share', cells: ['~$331B', 'Regional estimate'] },
        { label: 'African smallholders with credit', cells: ['6%', 'African Development Bank'] },
      ],
      footnote:
        'Much of the "missing" collateral is not missing, farmers own livestock they cannot borrow against for lack of a lender-ready registry and insurance.',
    },
  },

  /* ════════════════════════════════════════════════════════════════════════
     Empire Rankings (1500–2026) article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'reserve-currency-status': {
    id: 'reserve-currency-status',
    term: 'Reserve Currency Status',
    definition:
      "The share of global central-bank foreign-exchange reserves held in a given currency, as reported by the IMF's COFER survey. In the sequence of national power, reserve-currency status is the last dimension to arrive during a hegemonic ascent, and the last to decay during a decline, persisting decades after the underlying output, trade, and financial-center leads have eroded.",
    template: 'comparison',
    templateData: {
      title: 'Allocated FX reserves by currency (IMF COFER, 2025)',
      headers: ['Currency', 'Reserve share', 'Trend vs 1999'],
      rows: [
        { label: 'US dollar', cells: ['~58%', 'Down from ~71%'] },
        { label: 'Euro', cells: ['~20%', 'Broadly stable'] },
        { label: 'Japanese yen', cells: ['~5–6%', 'Broadly stable'] },
        { label: 'Chinese renminbi', cells: ['~2%', 'Up from ~0%'] },
      ],
      footnote:
        'One of the 18 power dimensions in Ezana\'s Empire Rankings. A COFER dollar share below 45% is this report\'s explicit "kill switch" for the incumbent-holds base case.',
    },
    realWorld:
      'When the article notes the dollar at 58% of reserves against a US output share between 15% (PPP) and 26% (nominal), that gap is the "overhang", reserve status outlasting the leads that built it, exactly as sterling did into the 1950s.',
    courseId: 'stocks-advanced-7',
    courseTitle: 'Macroeconomics for Traders',
  },

  'maddison-project': {
    id: 'maddison-project',
    term: 'Maddison Project',
    definition:
      'The academic convention (maintained at the University of Groningen, extending Angus Maddison\'s work) for long-run historical GDP estimates, expressing output on a purchasing-power-parity basis back over centuries. It is the standard basis for statements like "China and India produced roughly half of world output in 1500."',
    template: 'timeline',
    templateData: {
      title: "China's share of world output, Maddison convention",
      events: [
        {
          year: '1500',
          label: 'China ~25%, India ~24.5%',
          detail: "Asia's two giants ≈ half of world output",
        },
        { year: '1820', label: 'China ~33%', detail: 'Largest single-economy share on record' },
        { year: '1950', label: 'China <5%', detail: 'Trough after the century of humiliation' },
        {
          year: '2026',
          label: 'China ~19% (PPP)',
          detail: 'A return toward the historical baseline',
        },
      ],
    },
    realWorld:
      "Every long-run output figure in this article, the 1500 half-of-the-world share, China's 1820 peak, the 1950 American maximum, follows the Maddison convention. The values are scholarly estimates revised across editions, not measurements, which is why the piece rounds them.",
    courseId: 'stocks-advanced-7',
    courseTitle: 'Macroeconomics for Traders',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Sovereign Wealth League Table article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'sovereign-wealth-fund': {
    id: 'sovereign-wealth-fund',
    term: 'Sovereign Wealth Fund',
    definition:
      'A state-owned investment fund that invests national savings, such as commodity revenue, foreign-exchange reserves or stakes in state companies, across global markets over long horizons. Unlike a central bank, it is built to seek returns rather than to defend a currency.',
    template: 'timeline',
    templateData: {
      title: 'How the largest sovereign funds arrived',
      events: [
        {
          year: '1953',
          label: 'Kuwait Investment Board',
          detail: 'The first modern sovereign fund, today KIA at ~$1.0T',
        },
        {
          year: '1974',
          label: 'Temasek founded',
          detail: 'Singapore state companies under one owner',
        },
        {
          year: '1990',
          label: "Norway's petroleum fund legislated",
          detail: 'First transfer in 1996',
        },
        {
          year: '2007',
          label: 'China Investment Corporation',
          detail: 'Reserves diversified into higher-return assets',
        },
        {
          year: '2026',
          label: 'Norway leads at $2.28T',
          detail: 'Top 12 funds hold ~$12.4T (Global SWF)',
        },
      ],
    },
    realWorld:
      'Sovereign fund sizes are often estimates: five of the twelve largest funds publish no total of their own, so league tables mix audited figures with third-party models.',
    courseId: 'stocks-advanced-7',
    courseTitle: 'Macroeconomics for Traders',
  },

  'fiscal-rule': {
    id: 'fiscal-rule',
    term: 'Fiscal Rule (Norway)',
    definition:
      "Norway's budget rule lets the government run a structural non-oil deficit roughly equal to the expected real return on its sovereign fund, estimated at 3% of the fund's value. Oil revenue flows into the fund; only the expected return flows out.",
    template: 'formula',
    templateData: {
      formula: 'Spending ceiling ≈ 3% × Fund value',
      example: {
        title: 'Norway, 30 June 2026',
        substitution: 'Fund value: NOK 22,683bn · Rate: 3% · Ceiling: ~NOK 680bn a year',
      },
    },
    realWorld:
      'The rule is why the fund keeps compounding: it doubled from NOK 10,000bn in 2019 to more than NOK 20,000bn in 2025 while still financing the national budget.',
    courseId: 'stocks-advanced-7',
    courseTitle: 'Macroeconomics for Traders',
  },

  /* ════════════════════════════════════════════════════════════════════════
     Moderna cancer trial and disclosed trades article keywords
     ════════════════════════════════════════════════════════════════════════ */

  'recurrence-free-survival': {
    id: 'recurrence-free-survival',
    term: 'Recurrence-Free Survival',
    definition:
      'The time a patient lives after surgery without the cancer coming back or the patient dying. It is the standard primary endpoint for adjuvant trials, where the tumor has already been removed and the question is whether added treatment keeps it from returning.',
    template: 'comparison',
    templateData: {
      title: 'Common cancer trial endpoints',
      headers: ['Endpoint', 'What counts as an event', 'Why it matters'],
      rows: [
        {
          label: 'Recurrence-free survival',
          cells: ['Cancer returns anywhere, or death', 'Primary endpoint of INTerpath-001'],
        },
        {
          label: 'Distant metastasis-free survival',
          cells: [
            'Cancer spreads to distant organs, or death',
            'Secondary endpoint; spread is what kills',
          ],
        },
        {
          label: 'Overall survival',
          cells: ['Death from any cause', 'The hardest endpoint; still being assessed'],
        },
      ],
      footnote:
        'Regulators weigh all three. A recurrence-free survival win with overall survival still maturing is a strong but incomplete result.',
    },
    realWorld:
      'Moderna and Merck reported on 19 August 2026 that intismeran plus Keytruda improved recurrence-free survival over Keytruda alone in 1,137 melanoma patients. The size of the improvement is due at ESMO on 24 October.',
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Catalysts and Event Risk',
  },

  neoantigen: {
    id: 'neoantigen',
    term: 'Neoantigen',
    definition:
      "A protein fragment found only on a patient's tumor cells, created by the tumor's own mutations. Because healthy cells lack it, the immune system can be trained to attack cells that display it while leaving normal tissue alone.",
    template: 'comparison',
    templateData: {
      title: 'Off-the-shelf vs individualized cancer vaccines',
      headers: ['Approach', 'What it targets', 'How it is made'],
      rows: [
        {
          label: 'Shared antigen vaccine',
          cells: ['Proteins common to many tumors', 'One product for every patient'],
        },
        {
          label: 'Individualized neoantigen therapy',
          cells: [
            "Mutations unique to one patient's tumor",
            'Sequenced and manufactured per patient',
          ],
        },
      ],
      footnote:
        'Individualized therapies can be more precise, but each dose is a separate manufacturing run, which raises cost per patient.',
    },
    realWorld:
      "Moderna's intismeran is designed to target up to 34 neoantigens chosen from each patient's own tumor sequence, which is why analysts flag manufacturing cost alongside efficacy.",
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Catalysts and Event Risk',
  },

  'hazard-ratio': {
    id: 'hazard-ratio',
    term: 'Hazard Ratio',
    definition:
      'The rate at which events (such as a cancer returning) occur in the treated group divided by the rate in the control group. A hazard ratio of 0.60 means a 40% lower risk of the event at any point during follow-up; 1.00 means no difference.',
    template: 'formula',
    templateData: {
      formula: 'Risk reduction = 1 - Hazard ratio',
      example: {
        title: 'Moderna Phase 2b melanoma, five years',
        substitution:
          'Reported 49% lower risk of recurrence or death · implied hazard ratio about 0.51',
      },
    },
    realWorld:
      "Moderna's management set a 20% risk reduction, a hazard ratio of 0.80, as the clinical benchmark for its Phase 3 melanoma trial. The full figure is due at ESMO on 24 October 2026.",
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Catalysts and Event Risk',
  },

  hypernormalisation: {
    id: 'hypernormalisation',
    term: 'Hypernormalisation',
    definition:
      'A state in which everyone can see that the official story no longer matches reality, yet everyone keeps acting as if it does because no alternative seems imaginable. The term comes from studies of late Soviet life and gave Adam Curtis the title of his 2016 BBC film about the West.',
    template: 'timeline',
    templateData: {
      title: 'How the idea travelled',
      events: [
        {
          year: '1970s',
          label: 'Late Soviet stagnation',
          detail: 'The plan fails; daily life carries on as if it has not',
        },
        {
          year: '2005',
          label: 'Named in scholarship',
          detail: 'Alexei Yurchak’s study of the last Soviet generation',
        },
        {
          year: '2016',
          label: 'Curtis’s film',
          detail: 'HyperNormalisation applies it to the West since 1975',
        },
      ],
    },
  },

  'technological-singularity': {
    id: 'technological-singularity',
    term: 'Technological singularity',
    definition:
      'The hypothetical point at which machine intelligence improves faster than people can forecast its effects, so that the future beyond it becomes hard to predict. Vernor Vinge popularised the term in a 1993 essay; it is a debated idea, not a measured event.',
    template: 'timeline',
    templateData: {
      title: 'From essay to everyday software',
      events: [
        {
          year: '1966',
          label: 'ELIZA',
          detail: 'A scripted chatbot at MIT that users confided in',
        },
        {
          year: '1993',
          label: 'Vinge’s essay',
          detail: 'Names the coming technological singularity',
        },
        {
          year: '2020s',
          label: 'Consumer AI',
          detail: 'Capable models sold by monthly subscription',
        },
      ],
    },
  },

  tokenization: {
    id: 'tokenization',
    term: 'Tokenization',
    definition:
      'Recording ownership of a real-world asset, such as a bond, a building or a cow, as a digital token on a shared ledger. The token is a legal claim on the asset, so it can be transferred, verified and pledged as collateral in minutes instead of through paper registries and inspectors.',
    template: 'comparison',
    templateData: {
      title: 'The same asset, two ways to borrow against it',
      headers: ['', 'Paper collateral', 'Tokenized collateral'],
      rows: [
        {
          label: 'Proof of ownership',
          cells: ['Titles and registry filings', 'A token on a ledger'],
        },
        { label: 'Checking the asset', cells: ['Site inspections', 'Live data from the asset'] },
        { label: 'Double pledging', cells: ['Hard to detect', 'Blocked by the registry'] },
        { label: 'Time to a loan', cells: ['Weeks', 'Minutes to days'] },
      ],
      footnote: 'Tokenization changes how an asset is recorded and moved, not what it is worth.',
    },
    realWorld:
      "In July 2026 farmers in Parana, Brazil tokenized ten dairy cows, registered the tokens on the B3 exchange and borrowed nearly $20,000 against them, with AI collars streaming each animal's health and location to the lender.",
  },

  'circular-financing': {
    id: 'circular-financing',
    term: 'Circular financing',
    definition:
      'A loop in which a supplier invests in, lends to or guarantees debt for a customer, and the customer spends that money buying the supplier’s own products. It can speed up a buildout, but it also makes the supplier’s sales depend on its own balance sheet and ties the customer to one vendor.',
    template: 'comparison',
    templateData: {
      title: 'Ordinary sale versus a financing loop',
      headers: ['', 'Ordinary sale', 'Circular financing'],
      rows: [
        { label: 'Who funds the purchase', cells: ['The customer', 'Partly the supplier'] },
        { label: 'Where the money goes', cells: ['Any vendor', 'Back to the supplier'] },
        { label: 'Supplier risk', cells: ['Collecting the bill', 'The customer’s whole business'] },
        { label: 'What to check', cells: ['Margins', 'Investments, guarantees and backstops'] },
      ],
      footnote: 'A loop is not fraud; it is a reason to read who is financing whom.',
    },
    realWorld:
      'In February 2026 Nvidia agreed to take a $30 billion equity stake in OpenAI, one of its largest chip buyers, and in August it lined up six Wall Street firms to finance more than $500 billion of its customers’ AI buildouts, with an option to backstop up to $125 billion.',
  },

  'periodic-transaction-report': {
    id: 'periodic-transaction-report',
    term: 'Periodic Transaction Report',
    definition:
      'The form members of Congress and senior executive-branch officials, including the president, file to disclose securities trades above $1,000. Under the STOCK Act it is due within 45 days of the trade and reports the amount only as a dollar range.',
    template: 'timeline',
    templateData: {
      title: 'How a disclosed trade reaches the public',
      events: [
        {
          year: 'Day 0',
          label: 'Trade executes',
          detail: 'Exact price and size known to the account',
        },
        {
          year: 'Up to day 45',
          label: 'Report filed',
          detail: 'Amount shown as a range, e.g. $15,001 to $50,000',
        },
        {
          year: 'After filing',
          label: 'Public sees it',
          detail: 'Trackers and the press pick it up',
        },
      ],
    },
    realWorld:
      "Donald Trump's account bought $15,001 to $50,000 of Moderna on 2 March 2026. The range spans a 3.3-times difference in exposure, so any estimate of his gain is a bracket, not a figure.",
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },

  'refuse-to-file': {
    id: 'refuse-to-file',
    term: 'Refusal-to-File Letter',
    definition:
      'A letter in which the FDA declines to begin reviewing an application because it judges the submission incomplete or its evidence inadequate on its face. It is not a rejection of the product: the company can fix the problem, request a meeting and refile, and the review clock starts only once the agency accepts the filing.',
    template: 'timeline',
    templateData: {
      title: 'From filing to a review clock',
      events: [
        {
          year: 'Day 0',
          label: 'Application submitted',
          detail: 'The company files for approval',
        },
        {
          year: 'Within 60 days',
          label: 'Filing decision',
          detail: 'The FDA accepts the file or refuses to file it',
        },
        {
          year: 'After a refusal',
          label: 'Meeting and refile',
          detail: 'A Type A meeting can resolve the dispute quickly',
        },
        {
          year: 'Once accepted',
          label: 'Review clock runs',
          detail: 'A PDUFA date sets the decision deadline',
        },
      ],
    },
    realWorld:
      "On 10 February 2026 Moderna disclosed a refusal-to-file letter for its mRNA flu vaccine over the trial's comparator. Eight days later the FDA agreed to review an amended application, with a decision due 5 August; it approved the vaccine on that date.",
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },

  'relative-vaccine-efficacy': {
    id: 'relative-vaccine-efficacy',
    term: 'Relative Vaccine Efficacy',
    definition:
      'How much better a new vaccine prevents disease than an existing vaccine it is tested against, rather than against a placebo. Because the comparison group is also vaccinated, relative efficacy figures run lower than absolute efficacy figures and are not directly comparable with them.',
    template: 'formula',
    templateData: {
      formula:
        'Relative efficacy = 1 - (attack rate, new vaccine / attack rate, comparator vaccine)',
      example: {
        title: 'Moderna mFLUSIVA Phase 3, 40,805 adults aged 50 and older',
        substitution:
          'Reported relative efficacy of 26.6% against a standard-dose flu shot · about a quarter fewer confirmed cases than in the comparator group',
      },
    },
    realWorld:
      "An FDA advisory committee voted 9-0 on 18 June 2026 that the benefits of Moderna's mRNA flu vaccine outweigh its risks for adults 50 and older, on trial data showing 26.6% relative efficacy against a licensed standard-dose shot.",
    courseId: 'stocks-intermediate-4',
    courseTitle: 'Catalysts and Event Risk',
  },

  'accelerated-approval': {
    id: 'accelerated-approval',
    term: 'Accelerated Approval',
    definition:
      'An FDA pathway that approves a product on an earlier or indirect measure, such as an immune response, that is reasonably likely to predict real clinical benefit. The company must run a confirmatory study after approval, and the FDA can withdraw the approval if that study fails.',
    template: 'comparison',
    templateData: {
      title: 'Two ways to the same label',
      headers: ['', 'Traditional approval', 'Accelerated approval'],
      rows: [
        {
          label: 'Evidence',
          cells: ['Clinical outcome data', 'An earlier or indirect measure'],
        },
        {
          label: 'After approval',
          cells: ['Routine safety monitoring', 'A required confirmatory study'],
        },
        {
          label: 'Can be pulled?',
          cells: ['Only on new safety or efficacy findings', 'Yes, if confirmation fails'],
        },
      ],
      footnote:
        'Moderna sought traditional approval for adults 50 to 64 and accelerated approval for adults 65 and older.',
    },
    realWorld:
      "Moderna's mRNA flu vaccine was approved on 5 August 2026 with traditional approval for adults 50 to 64 and accelerated approval for adults 65 and older, based on an immune-response study against a high-dose shot.",
    courseId: 'policy-101-1',
    courseTitle: 'How Regulators Decide',
  },
  'lobbying-disclosure-act': {
    id: 'lobbying-disclosure-act',
    term: 'Lobbying Disclosure Act (LDA)',
    definition:
      'The 1995 federal law that requires companies and lobbying firms to register and report their lobbying of Congress and the executive branch. Reports are public and list the amount spent, the issue areas, the specific bills and the chambers or agencies contacted.',
    template: 'comparison',
    templateData: {
      title: 'The three LDA filings',
      headers: ['Form', 'When', 'What it discloses'],
      rows: [
        {
          label: 'LD-1',
          cells: [
            'Once, at registration',
            'Who is lobbying, for which client, on what issue areas',
          ],
        },
        {
          label: 'LD-2',
          cells: [
            'Quarterly, 20 days after quarter end',
            'Amount spent, issues, bills named, chambers and agencies contacted',
          ],
        },
        {
          label: 'LD-203',
          cells: ['Twice a year', 'Political contributions by the registrant and its lobbyists'],
        },
      ],
      footnote:
        "An in-house LD-2 covers a company's own staff costs; an outside firm's LD-2 covers only the fee billed to that client.",
    },
    realWorld:
      'LD-2 reports list subjects, not positions: a filing shows that a company lobbied a bill, not whether it argued for or against it.',
    courseId: 'policy-101-1',
    courseTitle: 'Industrial Policy & Markets',
  },

  'student-managed-investment-fund': {
    id: 'student-managed-investment-fund',
    term: 'Student-Managed Investment Fund (SMIF)',
    definition:
      'A real-money portfolio run by university students, usually seeded by a donor or the school endowment. Students pitch positions, defend them to a committee and report results against a stated benchmark, so the fund doubles as a training ground and a public track record.',
    template: 'comparison',
    templateData: {
      title: 'SMIF vs paper portfolio',
      headers: ['Dimension', 'SMIF', 'Paper portfolio'],
      rows: [
        { label: 'Capital', cells: ['Real, donor or endowment', 'Simulated'] },
        { label: 'Accountability', cells: ['Committee, annual report', 'None'] },
        { label: 'Benchmark', cells: ['Stated in the mandate', 'Optional'] },
      ],
    },
  },

  'blended-benchmark': {
    id: 'blended-benchmark',
    term: 'Blended Benchmark',
    definition:
      'A yardstick built from several indexes in fixed proportions, used when a fund holds more than one asset class. A 40/60 bond and stock blend lets a balanced fund be judged against what a passive mix of the same assets would have earned.',
    template: 'formula',
    templateData: {
      formula: 'R(benchmark) = sum of (index weight x index return)',
      example: {
        title: 'DFIC benchmark',
        substitution: '20% AGG + 20% XBB + 30% XIU + 30% SPY',
      },
    },
  },

  'portfolio-beta': {
    id: 'portfolio-beta',
    term: 'Portfolio Beta',
    definition:
      'How much a portfolio has historically moved relative to the market. A beta of 1.0 moves with the market; 1.21 moves about 21% more in both directions. Balanced funds normally run well below 1.0 because bonds dampen equity swings.',
    template: 'comparison',
    templateData: {
      title: 'Reading a beta',
      headers: ['Beta', 'Behaviour', 'Typical holder'],
      rows: [
        { label: 'Below 0.7', cells: ['Dampened', 'Balanced or income fund'] },
        { label: 'Around 1.0', cells: ['Moves with the market', 'Index fund'] },
        { label: 'Above 1.2', cells: ['Amplified', 'Concentrated growth fund'] },
      ],
    },
  },

  'unrealized-gain': {
    id: 'unrealized-gain',
    term: 'Unrealized Gain',
    definition:
      "The increase in a position's value above its cost that has not yet been locked in by selling. It can grow or disappear with the price, which is why a large unrealized gain is a decision point, not a result.",
    template: 'comparison',
    templateData: {
      title: 'Unrealized vs realized',
      headers: ['Dimension', 'Unrealized', 'Realized'],
      rows: [
        { label: 'Locked in', cells: ['No', 'Yes, on sale'] },
        { label: 'Exposed to price', cells: ['Yes', 'No'] },
        { label: 'Taxed (taxable accounts)', cells: ['Not yet', 'Yes'] },
      ],
    },
  },

  'position-sizing': {
    id: 'position-sizing',
    term: 'Position Sizing',
    definition:
      "How much of a portfolio is allocated to each holding. A position's contribution is its weight times its return, so a 2% holding that doubles adds 2 points while a 20% holding that falls 7% removes 1.4. Sizing often matters more than picking.",
    template: 'formula',
    templateData: {
      formula: 'Contribution = position weight x position return',
      example: {
        title: 'Two DFIC positions, May 2025 to Oct 2026 (CAD)',
        substitution: 'Hudbay: 1.87% x 179.4% = +3.35 pts · TLT: 18.54% x -5.9% = -1.09 pts',
      },
    },
  },

  'duration-risk': {
    id: 'duration-risk',
    term: 'Duration Risk',
    definition:
      "The sensitivity of a bond's price to interest rates. Duration in years approximates the percentage price change for a one-point move in yields, so long-dated Treasury funds swing several times harder than a broad bond index.",
    template: 'comparison',
    templateData: {
      title: 'Approximate duration by bond fund type',
      headers: ['Fund type', 'Duration', 'Price move per 1-pt yield rise'],
      rows: [
        {
          label: 'Universe bond index (AGG, XBB)',
          cells: ['About 6 to 7 years', 'About -6% to -7%'],
        },
        { label: '20+ year Treasury (TLT)', cells: ['About 16 to 17 years', 'About -16% to -17%'] },
      ],
    },
  },

  'total-return-vs-price-return': {
    id: 'total-return-vs-price-return',
    term: 'Total Return vs Price Return',
    definition:
      "Price return counts only the change in a security's price. Total return adds dividends or bond fund distributions, assumed reinvested. For income-heavy holdings like bond ETFs, the two can differ by several points a year.",
    template: 'formula',
    templateData: {
      formula: 'Total return = price return + income received (reinvested)',
      example: {
        title: 'Bond ETF',
        substitution:
          'Price -6.7% · plus monthly distributions · total return is several points higher',
      },
    },
  },

  /* Biggest M&A deals of 2026 article keywords */
  'enterprise-vs-equity-value': {
    id: 'enterprise-vs-equity-value',
    term: 'Enterprise Value vs Equity Value',
    definition:
      'Two ways to price the same acquisition. Equity value is what the buyer pays for the shares; enterprise value adds the debt the buyer takes on and subtracts cash. Deal tallies use either, so the same deal can be reported at very different sizes.',
    template: 'formula',
    templateData: {
      formula: 'Enterprise value = Equity value + Net debt',
      example: {
        title: 'NextEra and Dominion (May 2026)',
        substitution:
          'About $66.8B of equity value, and about $119B once Dominion’s debt is included',
      },
    },
    realWorld:
      'Paramount’s purchase of Warner Bros. Discovery was about $81 billion of equity and about $110 billion including debt. Both figures are correct; a leaderboard should say which one it uses.',
  },

  'regulatory-termination-fee': {
    id: 'regulatory-termination-fee',
    term: 'Regulatory Termination Fee',
    definition:
      'A payment the buyer owes the target if a signed deal is blocked or abandoned because regulators will not approve it. Its size signals how much antitrust risk the buyer agreed to carry.',
    template: 'timeline',
    templateData: {
      title: 'When a regulatory termination fee is paid',
      events: [
        {
          year: 'Step 1',
          label: 'Signing',
          detail: 'Buyer and target agree the fee in the merger agreement',
        },
        {
          year: 'Step 2',
          label: 'Review',
          detail: 'Antitrust and sector regulators examine the deal',
        },
        {
          year: 'Step 3',
          label: 'Block or walk',
          detail: 'If approval fails, the buyer pays the fee to the target',
        },
      ],
    },
    realWorld:
      'Marvell agreed to pay Lumentum $3.2 billion if regulators block their $115 billion deal; Paramount agreed to $7 billion in its Warner Bros. Discovery deal before winning approval.',
  },

  'tokenized-securities-venue': {
    id: 'tokenized-securities-venue',
    term: 'Tokenized Securities Venue (TSV)',
    definition:
      'A trading venue that lets screened participants trade tokenized versions of US exchange-listed stocks through automated market makers on a public blockchain. Under the SEC’s Innovation Exemption, a qualifying venue does not have to register as an exchange, but it must meet conditions on transparency, access and size.',
    template: 'comparison',
    templateData: {
      title: 'A stock exchange versus a tokenized securities venue',
      headers: ['', 'Registered exchange', 'Tokenized securities venue'],
      rows: [
        { label: 'Hours', cells: ['Market hours', 'Can run 24/7'] },
        { label: 'Matching', cells: ['Order book', 'Automated market maker pools'] },
        { label: 'Code', cells: ['Private systems', 'Public, auditable smart contracts'] },
        { label: 'Size limits', cells: ['None by symbol count', 'Symbol and volume caps'] },
      ],
      footnote: 'The exemption runs from September 17th, 2026 to September 17th, 2031.',
    },
    realWorld:
      'OKXICE, the venture between OKX and the NYSE’s owner, opened the first such venue to eligible US customers on November 23rd, 2026, with more than 70 assets.',
  },

  'settlement-cycle': {
    id: 'settlement-cycle',
    term: 'Settlement cycle',
    definition:
      'The time between agreeing a trade and the official transfer of securities to the buyer and cash to the seller. The US standard for most stock trades has shortened over the decades and is now one business day after the trade date, written T+1.',
    template: 'timeline',
    templateData: {
      title: 'How US stock settlement has shortened',
      events: [
        { year: '1993', label: 'T+3', detail: 'The SEC sets a three-business-day standard' },
        { year: '2017', label: 'T+2', detail: 'Shortened to two business days' },
        { year: '2024', label: 'T+1', detail: 'One business day, from May 28th, 2024' },
      ],
    },
    realWorld:
      'Tokenized securities can move between wallets around the clock, which is why tokenization is pitched as the next step after T+1.',
  },

  'operating-margin': {
    id: 'operating-margin',
    term: 'Operating margin',
    definition:
      'The share of revenue left after the costs of running the business, before interest and taxes. It shows how much profit each dollar of sales produces from operations, and it moves when costs grow faster or slower than revenue.',
    template: 'formula',
    templateData: {
      formula: 'Operating margin = Income from operations / Revenue',
      example: {
        title: 'Meta, full year 2024',
        substitution:
          'Income from operations: $69.38B · Revenue: $164.50B · Operating margin: 42.2%',
      },
    },
    realWorld:
      'Meta’s operating margin was 42% in 2024 and about 33% over the twelve months to September 30th, 2026, after legal charges and rising AI costs.',
  },

  'trailing-twelve-months': {
    id: 'trailing-twelve-months',
    term: 'Trailing twelve months (TTM)',
    definition:
      'A company’s results for the most recent four reported quarters added together. It gives a full year of data that is more current than the last annual report, at the cost of mixing two fiscal years.',
    template: 'formula',
    templateData: {
      formula: 'TTM = sum of the latest four quarterly results',
      example: {
        title: 'Meta revenue to September 30th, 2026',
        substitution:
          'Q4 2025 $59.89B + Q1 2026 $56.31B + Q2 2026 $60.80B + Q3 2026 $64.60B = $241.61B',
      },
    },
    realWorld:
      'A chart using an annual report can be almost two years out of date by the time the next annual report is due; a TTM figure is at most one quarter old.',
  },

  'tokenized-deposit': {
    id: 'tokenized-deposit',
    term: 'Tokenized deposit',
    definition:
      'An ordinary bank deposit recorded as a token on a blockchain. It remains a debt of the bank that issued it, stays on that bank’s balance sheet and can pay interest, which separates it from a stablecoin backed by a pool of reserves.',
    template: 'comparison',
    templateData: {
      title: 'Two ways to put a dollar onchain',
      headers: ['', 'Tokenized deposit', 'Stablecoin'],
      rows: [
        { label: 'What you hold', cells: ['A claim on a bank', 'A claim on a reserve pool'] },
        { label: 'Can fund loans', cells: ['Yes', 'No'] },
        { label: 'Typical holder', cells: ['The bank’s own clients', 'Anyone with a wallet'] },
      ],
      footnote: 'Rules differ by country.',
    },
    realWorld:
      'JPMorgan’s JPM Coin, a tokenized dollar deposit, moved onto public Ethereum for approved institutions on October 19th, 2026.',
  },

  'payment-stablecoin': {
    id: 'payment-stablecoin',
    term: 'Payment stablecoin',
    definition:
      'A token designed to hold a fixed value against a currency and to be used for payments, backed one to one by cash and short-term government debt. US law sets who may issue one and requires issuers to redeem it at face value.',
    template: 'timeline',
    templateData: {
      title: 'How US banks get to issue',
      events: [
        {
          year: '2025',
          label: 'GENIUS Act',
          detail: 'Federal framework for payment stablecoins becomes law in July',
        },
        { year: 'Dec 2026', label: 'FDIC final rule', detail: 'Approved on December 10th' },
        {
          year: 'Jan 2027',
          label: 'Issuance opens',
          detail: 'Supervised banks may issue through subsidiaries from January 18th',
        },
      ],
    },
    realWorld:
      'Twenty-one financial firms, including Bank of America, Citigroup and Goldman Sachs, plan a shared dollar stablecoin for the first half of 2027.',
  },

  'payment-versus-payment': {
    id: 'payment-versus-payment',
    term: 'Payment versus payment (PvP)',
    definition:
      'A way to settle a currency trade so that each side’s payment happens only if the other side’s does. It removes the risk that one bank pays out and the other fails before paying back.',
    template: 'comparison',
    templateData: {
      title: 'A currency trade with and without PvP',
      headers: ['', 'Separate payments', 'Payment versus payment'],
      rows: [
        { label: 'Timing', cells: ['Each leg settles on its own', 'Both legs settle together'] },
        {
          label: 'If one side fails',
          cells: ['The other can lose the full amount', 'Neither payment goes through'],
        },
      ],
      footnote: 'Shared ledgers make PvP possible outside normal hours.',
    },
    realWorld:
      'On November 30th, 2026, ten banks settled about 43 million yuan of spot currency trades this way on the mBridge network.',
  },

  'wholesale-cbdc': {
    id: 'wholesale-cbdc',
    term: 'Wholesale CBDC',
    definition:
      'Central bank money in digital form that only banks and other financial institutions can use, mainly to settle large payments and securities trades. A retail version is meant for the public.',
    template: 'comparison',
    templateData: {
      title: 'Two kinds of central bank digital money',
      headers: ['', 'Wholesale', 'Retail'],
      rows: [
        { label: 'Who can hold it', cells: ['Banks and institutions', 'The public'] },
        { label: 'Main use', cells: ['Large payments and securities', 'Everyday payments'] },
        { label: 'Example', cells: ['Singapore’s test network', 'China’s e-CNY'] },
      ],
      footnote: 'Several central banks are developing both.',
    },
    realWorld:
      'The European Central Bank expects more than 50 institutions to be connected to its Pontes settlement link by early 2027.',
  },

  'network-fragmentation': {
    id: 'network-fragmentation',
    term: 'Network fragmentation',
    definition:
      'What happens when many payment networks or tokens exist but do not connect. Money gets stuck in separate pools, conversions cost extra and users return to the older system that everyone accepts.',
    template: 'timeline',
    templateData: {
      title: 'How fragmentation sets in',
      events: [
        {
          year: 'Step 1',
          label: 'Many launches',
          detail: 'Banks and countries issue their own tokens',
        },
        {
          year: 'Step 2',
          label: 'Few links',
          detail: 'Tokens cannot be swapped at face value across networks',
        },
        {
          year: 'Step 3',
          label: 'Low use',
          detail: 'Companies stay with existing payment systems',
        },
      ],
    },
    realWorld:
      'Europe’s Qivalis was formed so that 37 banks could issue one euro stablecoin instead of many incompatible ones.',
  },

  'wcs-differential': {
    id: 'wcs-differential',
    term: 'WCS Differential',
    definition:
      'The discount at which Western Canadian Select, the benchmark for Canadian heavy oil, trades below West Texas Intermediate. Part of it reflects quality; the rest moves with pipeline space, widening when export lines run full and narrowing when new capacity opens.',
    template: 'timeline',
    templateData: {
      title: 'What moves the WCS discount',
      events: [
        {
          year: 'Step 1',
          label: 'Output grows',
          detail: 'Western Canadian production rises faster than pipeline space',
        },
        {
          year: 'Step 2',
          label: 'Pipes fill',
          detail: 'Barrels compete for space and the discount to WTI widens',
        },
        {
          year: 'Step 3',
          label: 'New egress',
          detail: 'A new pipeline or expansion opens room and the discount narrows',
        },
      ],
    },
    realWorld:
      'In the first week of November 2026 the WCS discount reached as wide as $31 a barrel below WTI, with Trans Mountain running near full, even as global prices stayed high during the Iran war.',
  },

  'egress-capacity': {
    id: 'egress-capacity',
    term: 'Egress Capacity',
    definition:
      'The total capacity of pipelines and rail to move oil out of a producing region to refineries or export terminals. When production approaches egress capacity, local prices fall relative to world prices until new capacity is built.',
    template: 'timeline',
    templateData: {
      title: 'How Canadian egress is being added',
      events: [
        {
          year: '2024',
          label: 'Trans Mountain expansion',
          detail: 'Capacity to 890,000 bbl/d and the first route to Pacific tidewater',
        },
        {
          year: '2027',
          label: 'Enbridge Mainline phase 1',
          detail: '150,000 bbl/d of Mainline capacity due in service',
        },
        {
          year: 'Planned',
          label: 'Pacific Link',
          detail:
            'A 1 million bbl/d line to the BC coast, designated in the national interest in October 2026',
        },
      ],
    },
    realWorld:
      'Enbridge postponed the 250,000 bbl/d second phase of its Mainline expansion in July 2026 because producers would not commit to the volumes, even as Canadian oil companies agreed C$48.8 billion of acquisitions that year.',
  },

  'key-person-discount': {
    id: 'key-person-discount',
    term: 'Key-Person Discount',
    definition:
      'The value a market subtracts from a company when its prospects depend heavily on one individual, usually a founder or long-serving CEO. It widens when that person’s future is in doubt and narrows when continuity is restored.',
    template: 'timeline',
    templateData: {
      title: 'How a key-person discount moves',
      events: [
        {
          year: 'Step 1',
          label: 'Doubt',
          detail: 'News puts the leader’s position or conduct in question',
        },
        {
          year: 'Step 2',
          label: 'Discount widens',
          detail: 'Investors price the cost of losing that person with no clear successor',
        },
        {
          year: 'Step 3',
          label: 'Resolution',
          detail:
            'A return or a credible successor narrows the discount; new findings can reopen it',
        },
      ],
    },
    realWorld:
      'Nvidia lost about $2.74 trillion of market value from its October 2026 peak to November 20th, including the days after Jensen Huang resigned, and regained roughly $1 trillion at the open when the board reinstated him on November 23rd.',
  },

  'take-private': {
    id: 'take-private',
    term: 'Take-Private',
    definition:
      "An acquisition in which buyers purchase all of a listed company's shares and delist it. Shareholders receive the deal price, usually in cash, which ends their position at a fixed value.",
    template: 'timeline',
    templateData: {
      title: 'How a take-private resolves a position',
      events: [
        {
          year: 'Step 1',
          label: 'Announcement',
          detail: 'Buyers agree a per-share price with the board',
        },
        { year: 'Step 2', label: 'Approval', detail: 'Shareholders and regulators sign off' },
        {
          year: 'Step 3',
          label: 'Close',
          detail: 'Shares are cashed out and the stock is delisted',
        },
      ],
    },
  },

  'risk-budget': {
    id: 'risk-budget',
    term: 'Risk Budget',
    definition:
      'A set of limits that decides how much risk a portfolio may take and where: caps on single positions, sector weights, beta or bond duration. It keeps a single wrong view from dominating the result.',
    template: 'comparison',
    templateData: {
      title: 'Common risk-budget limits',
      headers: ['Limit', 'What it caps'],
      rows: [
        { label: 'Single position', cells: ['Weight of any one holding'] },
        { label: 'Duration band', cells: ['Bond sleeve rate sensitivity vs benchmark'] },
        { label: 'Beta range', cells: ['Overall equity sensitivity'] },
      ],
    },
  },

  'implied-probability': {
    id: 'implied-probability',
    term: 'Implied Probability',
    definition:
      'The chance of an outcome that a market price implies. On event-contract exchanges such as Kalshi and Polymarket, a contract pays $1 if the event happens, so a price of 22 cents implies roughly a 22% probability.',
    template: 'formula',
    templateData: {
      formula: 'Implied probability = Contract price / Payout',
      example: {
        title: '2028 presidency contract',
        substitution:
          'Price: $0.22 · Payout: $1.00 · Implied probability: 22% · Implied chance of any other winner: 78%',
      },
    },
    realWorld:
      'Kalshi priced Jon Ossoff at 22% to win the 2028 presidency on 6 November 2026, up from about 12% before his Georgia reelection. A long-dated contract like this moves on news flow two years before it settles, so the price measures attention as well as odds.',
  },

  'unitemized-contributions': {
    id: 'unitemized-contributions',
    term: 'Unitemized Contributions',
    definition:
      'Campaign contributions from donors whose total for the election cycle stays at or below $200. Campaigns report these to the FEC as a lump sum without naming the donors, so the dollars are public but the donor count is not.',
    template: 'comparison',
    templateData: {
      title: 'Itemized vs unitemized money',
      headers: ['Type', 'Donor named?', 'Count in FEC data?'],
      rows: [
        { label: 'Unitemized (under $200)', cells: ['No', 'No, dollar total only'] },
        { label: 'Itemized ($200 and up)', cells: ['Yes', 'Yes, by size band'] },
      ],
      footnote: 'Small-dollar headcounts quoted by campaigns are self-reported.',
    },
    realWorld:
      "Jon Ossoff raised $84.5 million under $200 in the 2026 cycle, 75.3% of his sized contributions. His campaign's 474,000 second-quarter donations come from its own statement, not from FEC donor counts.",
  },

  'post-quantum-cryptography': {
    id: 'post-quantum-cryptography',
    term: 'Post-Quantum Cryptography',
    definition:
      'Encryption and digital-signature methods designed to stay secure against both ordinary computers and future quantum computers. They replace RSA and elliptic-curve cryptography, which a large enough quantum computer could break. NIST published the first three standards in August 2024.',
    template: 'comparison',
    templateData: {
      title: 'Today’s public-key cryptography vs the replacements',
      headers: ['Job', 'Today (quantum-vulnerable)', 'NIST replacement'],
      rows: [
        { label: 'Key exchange', cells: ['RSA, Diffie-Hellman, ECDH', 'ML-KEM (FIPS 203)'] },
        {
          label: 'Signatures',
          cells: ['RSA, ECDSA, EdDSA', 'ML-DSA (FIPS 204), SLH-DSA (FIPS 205)'],
        },
      ],
      footnote:
        'NIST deprecates the old algorithms after 2030 and disallows them after 2035 (IR 8547, October 2026).',
    },
    realWorld:
      'On December 2nd, 2026, Amazon, Anthropic, Apple, Cloudflare, Google, Microsoft, OpenAI and Oracle backed U.S. guidance urging organizations to move to these standards as soon as possible.',
  },

  'harvest-now-decrypt-later': {
    id: 'harvest-now-decrypt-later',
    term: 'Harvest Now, Decrypt Later',
    definition:
      'An attack in which encrypted data is stolen or recorded today and stored until a future quantum computer can decrypt it. It makes the quantum threat a present-day problem for any secret that must stay private for years.',
    template: 'timeline',
    templateData: {
      events: [
        { date: 'Today', label: 'Encrypted traffic is recorded and stored' },
        {
          date: 'Years pass',
          label: 'The data keeps its value: health, legal, trade, state secrets',
        },
        { date: 'Q-Day', label: 'A quantum computer breaks the old key exchange' },
        { date: 'After', label: 'Everything recorded under the old algorithms can be read' },
      ],
    },
    realWorld:
      'It is the main reason governments set deadlines before a quantum computer exists: U.S. federal high-value systems must use post-quantum key exchange by December 31st, 2030.',
  },

  'shors-algorithm': {
    id: 'shors-algorithm',
    term: 'Shor’s Algorithm',
    definition:
      'A quantum algorithm published by Peter Shor in 1994 that can factor large numbers and solve discrete logarithms exponentially faster than any known classical method. Those two problems are what keep RSA and elliptic-curve cryptography secure.',
    template: 'timeline',
    templateData: {
      events: [
        { date: '1994', label: 'Peter Shor publishes the algorithm' },
        { date: '2012', label: 'Estimates: about 1 billion physical qubits for RSA-2048' },
        { date: '2019', label: 'About 20 million qubits' },
        { date: '2025', label: 'Google Quantum AI: under 1 million qubits for about a week' },
        { date: '2026', label: 'Neutral-atom designs: about 102,000 qubits for about 97 days' },
      ],
    },
    realWorld:
      'No quantum computer has yet run Shor’s algorithm on a real-size key; the largest machines of 2026 have about 1,000 to 1,500 physical qubits.',
  },

  'q-day': {
    id: 'q-day',
    term: 'Q-Day',
    definition:
      'The day a quantum computer becomes powerful enough to break the public-key cryptography in wide use today. Nobody knows the date; the term is used to plan migrations that must finish before it arrives.',
    template: 'comparison',
    templateData: {
      title: 'Published post-quantum targets',
      headers: ['Who', 'Target'],
      rows: [
        { label: 'Google, Cloudflare, Microsoft', cells: ['Full migration by 2029'] },
        { label: 'U.S. federal systems', cells: ['Key exchange 2030, signatures 2031'] },
        { label: 'NIST standards', cells: ['Old algorithms disallowed after 2035'] },
      ],
      footnote: 'Targets set in 2026; none depends on a known Q-Day.',
    },
    realWorld:
      'Microsoft, Google and Cloudflare moved their own deadlines to 2029 in 2026, citing research that cut the qubits needed to break encryption.',
  },

  'ml-kem': {
    id: 'ml-kem',
    term: 'ML-KEM',
    definition:
      'Module-Lattice-Based Key-Encapsulation Mechanism, the NIST standard (FIPS 203) that replaces RSA and elliptic-curve Diffie-Hellman for agreeing on encryption keys. Its security rests on hard problems over structured mathematical lattices.',
    template: 'comparison',
    templateData: {
      title: 'ML-KEM parameter sets',
      headers: ['Set', 'Security category'],
      rows: [
        { label: 'ML-KEM-512', cells: ['Category 1'] },
        { label: 'ML-KEM-768', cells: ['Category 3, NIST’s recommended default'] },
        { label: 'ML-KEM-1024', cells: ['Category 5'] },
      ],
      footnote: 'NIST IR 8547 (October 2026) names ML-KEM-768 the default.',
    },
    realWorld:
      'Anthropic’s November 30th, 2026 papers described a faster theoretical attack on the mathematics behind ML-KEM, but only at key sizes far larger than those used in practice; reviewers recommended continuing the migration.',
  },

  'soft-fork': {
    id: 'soft-fork',
    term: 'Soft Fork',
    definition:
      'A backward-compatible change to a blockchain’s rules: upgraded nodes enforce the new rules while older nodes still accept the blocks. It needs broad support from miners and users to activate, which is why major Bitcoin upgrades take years.',
    template: 'timeline',
    templateData: {
      events: [
        { date: '2017', label: 'SegWit activates as a Bitcoin soft fork' },
        { date: '2021', label: 'Taproot activates as a soft fork' },
        { date: 'Feb 2026', label: 'BIP-360 enters the proposals repository' },
        { date: 'Apr 2026', label: 'BIP-361 proposes phasing out current signatures' },
      ],
    },
    realWorld:
      'Bernstein estimated in April 2026 that a BIP-360 soft fork would still leave about 8% of Bitcoin’s supply in inactive addresses exposed to a future quantum attack.',
  },

  'crypto-agility': {
    id: 'crypto-agility',
    term: 'Crypto-Agility',
    definition:
      'Designing software and hardware so the cryptographic algorithm can be replaced without rebuilding the system. It turns a future algorithm change from a multi-year project into a configuration update.',
    template: 'comparison',
    templateData: {
      title: 'Hard-wired vs agile cryptography',
      headers: ['Approach', 'What a new algorithm costs'],
      rows: [
        { label: 'Hard-wired', cells: ['Code rewrites, hardware swaps, re-certification'] },
        { label: 'Agile', cells: ['A tested configuration change'] },
      ],
      footnote: 'Agility starts with an inventory of where cryptography is used.',
    },
    realWorld:
      'After Anthropic’s November 2026 lattice papers, cryptographers urged organizations to keep migrating and to make algorithms easier to replace if weaknesses emerge.',
  },

  'survivorship-bias': {
    id: 'survivorship-bias',
    term: 'Survivorship Bias',
    definition:
      'The error of judging a whole group by the members that lasted. A list built from companies still in an index today leaves out those that failed, shrank or were bought, so past returns look better and easier to find than they were.',
    template: 'comparison',
    templateData: {
      title: 'Two ways to ask the same question',
      headers: ['Sample', 'What it includes'],
      rows: [
        { label: 'Today’s index members', cells: ['Only companies that made it to today'] },
        { label: 'Every stock ever listed', cells: ['Winners, failures and takeovers'] },
      ],
      footnote: 'Studies of long-run returns use the second sample.',
    },
    realWorld:
      'Counting every US common stock from 1926 to 2025, Hendrik Bessembinder found the median lost 6.9% over its listed life.',
  },

  'maximum-drawdown': {
    id: 'maximum-drawdown',
    term: 'Maximum Drawdown',
    definition:
      'The largest fall in an investment’s value from a peak to the following low. It shows the worst loss a holder would have sat through, which a long-run average return hides.',
    template: 'formula',
    templateData: {
      formula: 'Drawdown = (Peak Value – Lowest Value After It) / Peak Value',
      example: {
        title: 'Example',
        substitution: 'Peak: $100 · Low: $10 · Drawdown: 90% · Gain needed to recover: 900%',
      },
    },
    realWorld:
      'Amazon fell about 95% between December 1999 and October 2001. A holder needed roughly 20 times the money from the low to get back to even.',
  },

  /* US strikes on Cuba article (Dec 28 2026) */
  coltan: {
    id: 'coltan',
    term: 'Coltan',
    definition:
      'The trade name for columbite-tantalite, an ore that contains tantalum and niobium. Tantalum goes into small, reliable capacitors for electronics and into heat-resistant alloys. It is not the same as cobalt, a separate metal used in batteries and superalloys.',
    template: 'comparison',
    templateData: {
      title: 'Coltan vs. cobalt',
      headers: ['Name', 'What it is', 'Main uses'],
      rows: [
        { label: 'Coltan', cells: ['An ore of tantalum and niobium', 'Capacitors, alloys'] },
        {
          label: 'Cobalt',
          cells: ['A metal, often mined with nickel or copper', 'Batteries, superalloys'],
        },
      ],
      footnote: 'The Democratic Republic of the Congo is the largest mined source of both.',
    },
    realWorld:
      'The US Geological Survey estimates that Congo mined about 1,300 of the world’s 2,500 tonnes of tantalum in 2025. Its tables do not list Cuba as a source.',
  },

  'laterite-ore': {
    id: 'laterite-ore',
    term: 'Laterite Ore',
    definition:
      'A soft, reddish ore formed near the surface when heavy tropical rain weathers iron-rich rock over long periods. Many laterites hold nickel, with smaller amounts of cobalt. They are easy to dig but take a lot of energy and chemicals to process.',
    template: 'comparison',
    templateData: {
      title: 'Two kinds of nickel ore',
      headers: ['Ore', 'Where it forms', 'Trade-off'],
      rows: [
        {
          label: 'Laterite',
          cells: ['Near the surface, in the tropics', 'Easy to mine, costly to process'],
        },
        {
          label: 'Sulphide',
          cells: ['Usually deeper, in hard rock', 'Harder to mine, simpler to process'],
        },
      ],
    },
    realWorld:
      'The Moa mine in eastern Cuba works laterite grading about 1.01% nickel and 0.12% cobalt, so roughly 99% of what is dug up is something else.',
  },

  'ofac-specific-license': {
    id: 'ofac-specific-license',
    term: 'OFAC Specific License',
    definition:
      'Written permission from the US Treasury’s Office of Foreign Assets Control for one named party to do something sanctions would otherwise forbid. It covers only the activity it describes and can come with conditions.',
    template: 'comparison',
    templateData: {
      title: 'Two kinds of OFAC license',
      headers: ['License', 'Who can use it', 'How it is given'],
      rows: [
        { label: 'General', cells: ['Anyone who meets the terms', 'Published for all'] },
        { label: 'Specific', cells: ['The named applicant', 'Case by case, on request'] },
      ],
    },
    realWorld:
      'In October 2026 Sherritt received one for fuel and sulphur deliveries to the Moa nickel mine in Cuba. It did not allow mining to restart, which needs a further license.',
  },

  'helms-burton-act': {
    id: 'helms-burton-act',
    term: 'Helms-Burton Act',
    definition:
      'A 1996 US law, formally the LIBERTAD Act, that tightened the embargo on Cuba. Its Title III lets US nationals sue companies that profit from property the Cuban government confiscated after the 1959 revolution.',
    template: 'comparison',
    templateData: {
      title: 'Two parts that matter to investors',
      headers: ['Part', 'What it does', 'Who it reaches'],
      rows: [
        {
          label: 'Title III',
          cells: ['Allows lawsuits over confiscated property', 'Companies using it'],
        },
        {
          label: 'Title IV',
          cells: ['Bars entry to the United States', 'Their executives and owners'],
        },
      ],
    },
    realWorld:
      'Moa Bay Mining holds a certified claim tied to the Moa nickel mine. In September 2026 it agreed to allow interim fuel shipments in return for fees.',
  },

  /* China reactor build-out article (Dec 28 2026) */
  'first-concrete': {
    id: 'first-concrete',
    term: 'First Concrete',
    definition:
      'The pouring of the first permanent concrete for the building that will hold a reactor. It is the point at which a nuclear plant officially counts as under construction. Clearing land and putting up other buildings do not count.',
    template: 'comparison',
    templateData: {
      title: 'When does a reactor count?',
      headers: ['Stage', 'What has happened', 'Counted as'],
      rows: [
        {
          label: 'Planned',
          cells: ['Approval, funding or commitment in place', 'Not yet building'],
        },
        { label: 'First concrete', cells: ['Reactor building begun', 'Under construction'] },
      ],
    },
    realWorld:
      'TerraPower announced the start of construction in Wyoming in April 2026, but trackers still list no US reactor under construction because its first safety-related concrete is planned for 2027.',
  },

  'net-gross-capacity': {
    id: 'net-gross-capacity',
    term: 'Net and Gross Capacity',
    definition:
      'Gross capacity is all the power a plant generates. Net capacity is what is left for the grid after the plant runs its own pumps and equipment, so it is always a little lower.',
    template: 'comparison',
    templateData: {
      title: 'Net vs. gross',
      headers: ['Measure', 'What it counts', 'Often used for'],
      rows: [
        { label: 'Gross', cells: ['Everything generated', 'Plants being built'] },
        { label: 'Net', cells: ['Power sent to the grid', 'Plants in service'] },
      ],
    },
    realWorld:
      'The World Nuclear Association lists operating reactors in net terms and those under construction in gross terms, so adding the two slightly overstates the result.',
  },

  'small-modular-reactor': {
    id: 'small-modular-reactor',
    term: 'Small Modular Reactor',
    definition:
      'A nuclear reactor of up to about 300 megawatts, designed to be built largely in a factory and assembled on site. The hope is lower risk and faster building; few have been completed so far.',
    template: 'comparison',
    templateData: {
      title: 'Small vs. large reactors',
      headers: ['Type', 'Typical size', 'Main trade-off'],
      rows: [
        {
          label: 'Small modular',
          cells: ['Up to about 300 MW', 'Cheaper each, unproven cost per unit of power'],
        },
        {
          label: 'Large',
          cells: ['About 1,000 MW or more', 'Proven, but costly and slow to build'],
        },
      ],
    },
    realWorld:
      'Four of the six reactors listed as planned in the United States in December 2026 are units of about 90 megawatts each at one site in Texas.',
  },

  'uranium-term-price': {
    id: 'uranium-term-price',
    term: 'Uranium Term Price',
    definition:
      'The price for uranium delivered over several years under contracts between miners and power companies. Most uranium is bought this way, so it often says more about demand than the spot price for quick delivery.',
    template: 'comparison',
    templateData: {
      title: 'Term vs. spot',
      headers: ['Price', 'What it covers', 'How it moves'],
      rows: [
        { label: 'Term', cells: ['Deliveries over years', 'Slowly'] },
        { label: 'Spot', cells: ['Delivery soon', 'Quickly, on small volumes'] },
      ],
    },
    realWorld:
      'Cameco’s published term price rose from $86.50 a pound in December 2025 to $98.50 in November 2026 without falling in any month.',
  },
};

export function getKeywordById(id) {
  return KEYWORDS[id] || null;
}

/** @param {string} [_articleId] Reserved for per-article filtering (sprint 2). */
export function getKeywordsForArticle(_articleId) {
  return Object.values(KEYWORDS);
}
