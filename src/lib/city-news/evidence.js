/**
 * City evidence lexicon for the city news classifier (Dec 4 2026).
 *
 * The canonical city list stays in src/config/cityNewsSources.js (CITIES). This file adds what
 * the classifier needs to tie an article to a city on evidence, not loose keywords:
 *
 *   aliases       the city's own names. `ambiguous: true` when the name is commonly something
 *                 else (London, Ontario; Santiago de Compostela; Lagos, Portugal): an ambiguous
 *                 alias counts at half weight unless country evidence appears in the same text.
 *   exclude       phrases that use the name for something that is not this financial centre.
 *   institutions  exchanges and market bodies physically based in the city. A hit is
 *                 city-specific evidence.
 *   companies     organisations headquartered in the city (or, where `basis: 'metro'`, its
 *                 metropolitan area). A hit is related-company evidence, never proof that an
 *                 event happened in the city. Only headquarters that are public and stable are
 *                 listed; a company is never placed here because of where it is listed.
 *
 * National terms (central bank, currency, benchmark index, national regulator, country names)
 * live in NATIONAL by ISO country code. A hit there is regional market evidence.
 *
 * "Wall Street" is a national term (Dec 4 2026): in live data it is used for the US market and
 * analyst consensus ("Wall Street's top analyst calls"), not for events in New York.
 *
 * Terms written in CAPITALS are matched case-sensitively (acronyms: TSX, JSE, LME), everything
 * else case- and accent-insensitively on word boundaries. Broad words ("tech", "finance", "AI",
 * "energy", "American") are deliberately absent: on their own they never place a story.
 */

export const NATIONAL = {
  US: [
    'wall street',
    'united states',
    'u.s. economy',
    'us economy',
    'federal reserve',
    'FOMC',
    'u.s. treasury',
    'treasury yields',
    'securities and exchange commission',
    'S&P 500',
    'dow jones industrial average',
    'nasdaq composite',
    'nasdaq 100',
    'u.s. inflation',
    'nonfarm payrolls',
  ],
  CA: [
    'canada',
    'canadian',
    'bank of canada',
    'canadian dollar',
    'loonie',
    'S&P/TSX composite',
    'OSFI',
  ],
  BR: [
    'brazil',
    'brazilian',
    'banco central do brasil',
    'central bank of brazil',
    'brazilian real',
    'copom',
  ],
  CL: ['chile', 'chilean', 'banco central de chile', 'central bank of chile', 'chilean peso'],
  PE: ['peru', 'peruvian', 'central reserve bank of peru', 'BCRP', 'peruvian sol'],
  CO: ['colombia', 'colombian', 'banco de la república', 'banco de la republica', 'colombian peso'],
  AR: [
    'argentina',
    'argentine',
    'argentinian',
    'banco central de la república argentina',
    'BCRA',
    'argentine peso',
  ],
  GB: [
    'united kingdom',
    'britain',
    'british',
    'uk economy',
    'bank of england',
    'sterling',
    'gilts',
    'gilt yields',
    'FTSE 100',
    'FTSE 250',
    'financial conduct authority',
    'prudential regulation authority',
  ],
  DE: ['germany', 'german economy', 'german', 'bundesbank', 'DAX', 'BaFin'],
  FR: ['france', 'french economy', 'banque de france', 'CAC 40'],
  CH: ['switzerland', 'swiss', 'swiss national bank', 'swiss franc', 'FINMA'],
  IE: ['ireland', 'irish economy', 'irish', 'central bank of ireland'],
  SE: ['sweden', 'swedish', 'riksbank', 'swedish krona'],
  AE: ['united arab emirates', 'UAE', 'emirati', 'central bank of the uae', 'uae dirham'],
  IL: ['israel', 'israeli economy', 'bank of israel', 'shekel'],
  IN: [
    'india',
    'indian economy',
    'reserve bank of india',
    'RBI',
    'indian rupee',
    'SEBI',
    'sensex',
    'nifty 50',
  ],
  SG: ['monetary authority of singapore', 'singapore dollar'],
  HK: ['hong kong monetary authority', 'HKMA', 'hong kong dollar'],
  CN: ['china', 'chinese economy', "people's bank of china", 'PBOC', 'yuan', 'renminbi', 'CSRC'],
  JP: ['japan', 'japanese economy', 'bank of japan', 'BOJ', 'japanese yen', 'nikkei 225', 'TOPIX'],
  KR: ['south korea', 'korean economy', 'bank of korea', 'korean won', 'KOSPI'],
  AU: [
    'australia',
    'australian',
    'australian economy',
    'reserve bank of australia',
    'RBA',
    'australian dollar',
    'ASX 200',
  ],
  NZ: ['new zealand', 'kiwi dollar', 'reserve bank of new zealand', 'RBNZ', 'new zealand dollar'],
  ZA: ['south africa', 'south african', 'south african reserve bank', 'SARB', 'south african rand'],
  ET: ['ethiopia', 'ethiopian', 'national bank of ethiopia', 'ethiopian birr'],
  NG: ['nigeria', 'nigerian', 'central bank of nigeria', 'naira'],
  KE: ['kenya', 'kenyan', 'central bank of kenya', 'kenyan shilling'],
  RU: ['russia', 'russian economy', 'bank of russia', 'central bank of russia', 'ruble', 'rouble'],
  BM: ['bermuda', 'bermuda monetary authority'],
};

/* Euro-area terms count as national evidence for every euro-area city in the registry. */
export const EURO_AREA = ['european central bank', 'ECB', 'eurozone', 'euro area', 'euro zone'];
export const EURO_AREA_COUNTRIES = ['DE', 'FR', 'IE'];

const co = (name, tickers = [], extra = {}) => ({ name, tickers, ...extra });

export const CITY_EVIDENCE = {
  'new-york': {
    aliases: ['new york city', 'new york', 'manhattan', 'NYC'],
    exclude: [
      'new york state',
      'upstate new york',
      'new york yankees',
      'new york mets',
      'new york knicks',
      'new york giants',
      'new york jets',
    ],
    institutions: [
      'new york stock exchange',
      'NYSE',
      'nasdaq stock market',
      'nasdaq inc',
      'federal reserve bank of new york',
      'new york fed',
    ],
    companies: [
      co('JPMorgan', ['JPM'], { aliases: ['jpmorgan chase', 'j.p. morgan'] }),
      co('Goldman Sachs', ['GS'], { aliases: ['goldman'] }),
      co('Morgan Stanley', ['MS']),
      co('Citigroup', ['C'], { aliases: ['citibank'] }),
      co('BlackRock', ['BLK']),
      co('American Express', ['AXP']),
      co('MetLife', ['MET']),
      co("Moody's", ['MCO']),
      co('S&P Global', ['SPGI']),
      co('Pfizer', ['PFE']),
      co('Verizon', ['VZ']),
    ],
  },
  boston: {
    aliases: ['boston'],
    exclude: ['boston celtics', 'boston red sox', 'boston bruins', 'boston marathon'],
    institutions: ['federal reserve bank of boston', 'boston fed'],
    companies: [
      co('State Street', ['STT']),
      co('Fidelity Investments', [], { aliases: ['fidelity'] }),
      co('Vertex Pharmaceuticals', ['VRTX']),
      co('Moderna', ['MRNA'], { basis: 'metro' }),
      co('Biogen', ['BIIB'], { basis: 'metro' }),
    ],
  },
  miami: {
    aliases: ['miami'],
    exclude: ['miami heat', 'miami dolphins', 'miami university', 'miami, ohio'],
    institutions: [],
    companies: [
      co('Lennar', ['LEN']),
      co('Royal Caribbean', ['RCL']),
      co('Ryder System', ['R']),
      co('Carnival Corporation', ['CCL'], { basis: 'metro', aliases: ['carnival corp'] }),
    ],
  },
  'san-francisco': {
    aliases: ['san francisco', 'bay area', 'silicon valley'],
    exclude: ['san francisco 49ers', 'san francisco giants'],
    institutions: ['federal reserve bank of san francisco', 'san francisco fed'],
    companies: [
      co('Salesforce', ['CRM']),
      co('Uber', ['UBER']),
      co('Airbnb', ['ABNB']),
      co('Wells Fargo', ['WFC']),
      co('Visa', ['V'], { aliases: ['visa inc'] }),
      co('OpenAI'),
      co('Anthropic'),
    ],
  },
  chicago: {
    aliases: ['chicago'],
    exclude: [
      'chicago bulls',
      'chicago cubs',
      'chicago bears',
      'chicago white sox',
      'chicago blackhawks',
    ],
    institutions: [
      'CME Group',
      'chicago mercantile exchange',
      'Cboe',
      'chicago board options exchange',
      'chicago board of trade',
      'CBOT',
      'federal reserve bank of chicago',
      'chicago fed',
    ],
    companies: [
      co('Northern Trust', ['NTRS']),
      co("McDonald's", ['MCD']),
      co('United Airlines', ['UAL']),
      co('Mondelez', ['MDLZ']),
      co('Exelon', ['EXC']),
    ],
  },
  toronto: {
    aliases: ['toronto'],
    exclude: ['toronto raptors', 'toronto maple leafs', 'toronto blue jays', 'toronto fc'],
    institutions: [
      'toronto stock exchange',
      'TSX',
      'TSXV',
      'tsx venture exchange',
      'TMX Group',
      'ontario securities commission',
    ],
    companies: [
      co('TD Bank', ['TD'], { aliases: ['toronto-dominion', 'toronto dominion', 'td bank group'] }),
      co('Scotiabank', ['BNS'], { aliases: ['bank of nova scotia'] }),
      co('CIBC', ['CM']),
      co('Brookfield', ['BN'], {
        aliases: ['brookfield asset management', 'brookfield corporation'],
      }),
      co('Manulife', ['MFC']),
      co('Sun Life', ['SLF']),
      co('Thomson Reuters', ['TRI']),
    ],
  },
  montreal: {
    aliases: ['montreal', 'montréal'],
    exclude: ['montreal canadiens', 'montreal protocol'],
    institutions: ['montreal exchange', 'bourse de montréal', 'autorité des marchés financiers'],
    companies: [
      co('National Bank of Canada', ['NA.TO'], { aliases: ['banque nationale'] }),
      co('Bombardier', ['BBD-B.TO']),
      co('CN Rail', ['CNI'], { aliases: ['canadian national railway'] }),
      co('BCE', ['BCE'], { aliases: ['bell canada'] }),
      co('CGI', ['GIB'], { aliases: ['cgi inc', 'cgi group'] }),
      co('Power Corporation of Canada', ['POW.TO']),
      co('Couche-Tard', ['ATD.TO'], { basis: 'metro', aliases: ['alimentation couche-tard'] }),
    ],
  },
  'sao-paulo': {
    aliases: ['são paulo', 'sao paulo'],
    exclude: ['são paulo fc', 'sao paulo fc'],
    institutions: ['B3 exchange', 'brasil bolsa balcão', 'ibovespa', 'bovespa'],
    companies: [
      co('Itaú Unibanco', ['ITUB'], { aliases: ['itau unibanco', 'itaú', 'itau'] }),
      co('Ambev', ['ABEV']),
      co('Bradesco', ['BBD'], { basis: 'metro' }),
    ],
  },
  santiago: {
    aliases: ['santiago'],
    ambiguous: true,
    exclude: [
      'santiago de compostela',
      'santiago bernabéu',
      'santiago bernabeu',
      'santiago de cuba',
    ],
    institutions: ['santiago stock exchange', 'bolsa de santiago', 'IPSA'],
    companies: [
      co('SQM', ['SQM'], { aliases: ['sociedad química y minera'] }),
      co('Falabella'),
      co('LATAM Airlines', ['LTM']),
      co('Codelco'),
      co('Enel Chile'),
    ],
  },
  lima: {
    aliases: ['lima'],
    ambiguous: true,
    exclude: ['lima beans', 'lima, ohio'],
    institutions: ['lima stock exchange', 'bolsa de valores de lima', 'BVL'],
    companies: [co('Credicorp', ['BAP'], { basis: 'operational' })],
  },
  bogota: {
    aliases: ['bogotá', 'bogota'],
    exclude: [],
    institutions: ['bolsa de valores de colombia', 'colombia stock exchange', 'BVC'],
    companies: [co('Ecopetrol', ['EC']), co('Grupo Aval', ['AVAL'])],
  },
  medellin: {
    aliases: ['medellín', 'medellin'],
    exclude: ['medellín cartel', 'medellin cartel'],
    institutions: [],
    companies: [
      co('Bancolombia', ['CIB']),
      co('Grupo Argos'),
      co('Grupo Sura', [], { aliases: ['grupo sura', 'sura'] }),
      co('Empresas Públicas de Medellín', [], { aliases: ['EPM'] }),
    ],
  },
  'buenos-aires': {
    aliases: ['buenos aires'],
    exclude: [],
    institutions: ['BYMA', 'bolsas y mercados argentinos', 'merval', 'S&P Merval'],
    companies: [
      co('Grupo Galicia', ['GGAL'], { aliases: ['grupo financiero galicia'] }),
      co('YPF', ['YPF']),
    ],
  },
  london: {
    aliases: ['london'],
    ambiguous: true,
    exclude: ['london, ontario', 'london ontario', 'london marathon'],
    institutions: [
      'london stock exchange',
      'LSEG',
      'london stock exchange group',
      'london metal exchange',
      'LME',
      "lloyd's of london",
      'city of london',
      'canary wharf',
      'square mile',
      'AIM market',
    ],
    companies: [
      co('HSBC', ['HSBC']),
      co('BP', ['BP'], { aliases: ['bp plc'] }),
      co('Shell', ['SHEL'], { aliases: ['shell plc'] }),
      co('Barclays', ['BCS']),
      co('Lloyds Banking Group', ['LYG']),
      co('Unilever', ['UL']),
      co('Diageo', ['DEO']),
      co('Rio Tinto', ['RIO']),
      co('GSK', ['GSK']),
      co('NatWest', ['NWG']),
      co('Standard Chartered'),
    ],
  },
  frankfurt: {
    aliases: ['frankfurt'],
    exclude: ['frankfurt (oder)', 'eintracht frankfurt'],
    institutions: ['frankfurt stock exchange', 'deutsche börse', 'deutsche boerse', 'Xetra'],
    companies: [
      co('Deutsche Bank', ['DB']),
      co('Commerzbank', ['CBK.DE']),
      co('Deutsche Börse', ['DB1.DE']),
    ],
  },
  paris: {
    aliases: ['paris'],
    ambiguous: true,
    exclude: [
      'paris agreement',
      'paris climate',
      'paris saint-germain',
      'PSG',
      'paris hilton',
      'paris fashion week',
      'paris olympics',
    ],
    institutions: ['euronext paris', 'paris bourse'],
    companies: [
      co('LVMH', ['MC.PA']),
      co('BNP Paribas', ['BNP.PA']),
      co('AXA', ['CS.PA']),
      co('Société Générale', ['GLE.PA'], { aliases: ['societe generale', 'socgen'] }),
      co('Sanofi', ['SNY']),
      co('TotalEnergies', ['TTE'], { basis: 'metro' }),
      co("L'Oréal", ['OR.PA'], { basis: 'metro', aliases: ["l'oreal"] }),
    ],
  },
  geneva: {
    aliases: ['geneva', 'genève'],
    exclude: [
      'geneva convention',
      'geneva conventions',
      'geneva talks',
      'geneva, illinois',
      'geneva, new york',
    ],
    institutions: [],
    companies: [
      co('SGS', ['SGSN.SW']),
      co('Pictet'),
      co('Lombard Odier'),
      co('Union Bancaire Privée', [], { aliases: ['union bancaire privee'] }),
      co('Mercuria'),
      co('Gunvor'),
    ],
  },
  dublin: {
    aliases: ['dublin'],
    ambiguous: true,
    exclude: ['dublin, ohio', 'dublin, california'],
    institutions: ['euronext dublin', 'irish stock exchange'],
    companies: [
      co('CRH', ['CRH']),
      co('AIB', ['AIBG'], { aliases: ['allied irish banks'] }),
      co('Bank of Ireland'),
      co('Accenture', ['ACN']),
      co('Medtronic', ['MDT']),
      co('Eaton', ['ETN'], { aliases: ['eaton corp'] }),
      co('Ryanair', ['RYAAY'], { basis: 'metro' }),
    ],
  },
  stockholm: {
    aliases: ['stockholm'],
    exclude: ['stockholm syndrome'],
    institutions: ['nasdaq stockholm', 'stockholm stock exchange'],
    companies: [
      co('Ericsson', ['ERIC']),
      co('Spotify', ['SPOT'], { basis: 'operational' }),
      co('H&M', [], { aliases: ['hennes & mauritz'] }),
      co('Investor AB'),
      co('SEB', [], { aliases: ['skandinaviska enskilda banken'] }),
    ],
  },
  dubai: {
    aliases: ['dubai'],
    exclude: [],
    institutions: [
      'dubai financial market',
      'DFM',
      'dubai international financial centre',
      'DIFC',
      'nasdaq dubai',
      'dubai financial services authority',
      'DFSA',
    ],
    companies: [
      co('Emirates NBD'),
      co('Emaar Properties', [], { aliases: ['emaar'] }),
      co('DP World'),
      co('Emirates airline'),
    ],
  },
  'tel-aviv': {
    aliases: ['tel aviv', 'tel-aviv'],
    exclude: [],
    institutions: ['tel aviv stock exchange', 'TASE'],
    companies: [
      co('Bank Leumi', [], { aliases: ['leumi'] }),
      co('Bank Hapoalim', [], { aliases: ['hapoalim'] }),
      co('Check Point Software', ['CHKP'], { aliases: ['check point'] }),
      co('Teva', ['TEVA'], { aliases: ['teva pharmaceutical'] }),
    ],
  },
  mumbai: {
    aliases: ['mumbai', 'bombay'],
    exclude: [],
    institutions: [
      'bombay stock exchange',
      'BSE',
      'national stock exchange of india',
      'NSE India',
      'dalal street',
    ],
    companies: [
      co('Reliance Industries', ['RELIANCE.NS'], { aliases: ['reliance'] }),
      co('Tata Consultancy Services', ['TCS.NS'], { aliases: ['TCS'] }),
      co('HDFC Bank', ['HDB']),
      co('ICICI Bank', ['IBN']),
      co('State Bank of India', ['SBIN.NS'], { aliases: ['SBI'] }),
      co('Kotak Mahindra Bank', [], { aliases: ['kotak'] }),
    ],
  },
  singapore: {
    aliases: ['singapore'],
    exclude: ['singapore grand prix', 'singapore airshow'],
    institutions: ['singapore exchange', 'SGX'],
    companies: [
      co('DBS', ['D05.SI'], { aliases: ['dbs bank', 'dbs group'] }),
      co('OCBC', [], { aliases: ['oversea-chinese banking'] }),
      co('UOB', [], { aliases: ['united overseas bank'] }),
      co('Singtel'),
      co('Sea Limited', ['SE'], { aliases: ['sea ltd'] }),
      co('Grab', ['GRAB'], { aliases: ['grab holdings'] }),
    ],
  },
  'hong-kong': {
    aliases: ['hong kong'],
    exclude: [],
    institutions: [
      'hong kong stock exchange',
      'HKEX',
      'hong kong exchanges and clearing',
      'hang seng index',
      'hang seng',
    ],
    companies: [
      co('AIA Group', [], { aliases: ['aia'] }),
      co('CK Hutchison'),
      co('Hang Seng Bank'),
      co('Sun Hung Kai Properties', [], { aliases: ['sun hung kai'] }),
      co('Link REIT'),
    ],
  },
  shanghai: {
    aliases: ['shanghai'],
    exclude: ['shanghai cooperation organisation', 'shanghai cooperation organization'],
    institutions: [
      'shanghai stock exchange',
      'shanghai composite',
      'SSE composite',
      'STAR market',
      'shanghai futures exchange',
    ],
    companies: [
      co('SAIC Motor', [], { aliases: ['saic'] }),
      co('Bank of Communications'),
      co('NIO', ['NIO']),
      co('Trip.com', ['TCOM'], { aliases: ['ctrip'] }),
    ],
  },
  tokyo: {
    aliases: ['tokyo'],
    exclude: ['tokyo olympics'],
    institutions: ['tokyo stock exchange', 'japan exchange group', 'JPX'],
    companies: [
      co('Sony', ['SONY']),
      co('Mitsubishi UFJ', ['MUFG'], { aliases: ['MUFG'] }),
      co('Nomura', ['NMR']),
      co('SoftBank Group', [], { aliases: ['softbank'] }),
      co('Mizuho', ['MFG']),
      co('Sumitomo Mitsui', ['SMFG']),
      co('Hitachi'),
      co('Honda', ['HMC']),
    ],
  },
  seoul: {
    aliases: ['seoul'],
    exclude: [],
    institutions: [],
    companies: [
      co('Hyundai Motor'),
      co('LG Electronics'),
      co('KB Financial', ['KB']),
      co('Shinhan Financial', ['SHG'], { aliases: ['shinhan'] }),
    ],
  },
  sydney: {
    aliases: ['sydney'],
    ambiguous: true,
    exclude: ['sydney, nova scotia', 'sydney sweeney'],
    institutions: ['australian securities exchange', 'ASX'],
    companies: [
      co('Commonwealth Bank', ['CBA.AX'], { aliases: ['commonwealth bank of australia'] }),
      co('Westpac', ['WBC.AX']),
      co('Macquarie Group', [], { aliases: ['macquarie'] }),
      co('Qantas'),
      co('Woolworths Group', [], { basis: 'metro' }),
    ],
  },
  melbourne: {
    aliases: ['melbourne'],
    ambiguous: true,
    exclude: ['melbourne, florida', 'melbourne cup'],
    institutions: [],
    companies: [
      co('BHP', ['BHP']),
      co('ANZ', [], { aliases: ['anz group'] }),
      co('National Australia Bank', [], { aliases: ['NAB'] }),
      co('Telstra'),
      co('CSL', [], { aliases: ['csl limited'] }),
    ],
  },
  auckland: {
    aliases: ['auckland'],
    exclude: [],
    institutions: [],
    companies: [
      co('Fonterra'),
      co('Air New Zealand', ['AIR.NZ']),
      co('Fisher & Paykel Healthcare', ['FPH.NZ']),
      co('Auckland International Airport'),
    ],
  },
  johannesburg: {
    aliases: ['johannesburg', 'joburg', 'sandton'],
    exclude: [],
    institutions: ['johannesburg stock exchange', 'JSE'],
    companies: [
      co('Standard Bank'),
      co('FirstRand', [], { basis: 'metro' }),
      co('Sasol', ['SSL']),
      co('MTN Group'),
      co('Absa', [], { aliases: ['absa group'] }),
    ],
  },
  'addis-ababa': {
    aliases: ['addis ababa'],
    exclude: [],
    institutions: ['ethiopian securities exchange', 'ESX'],
    companies: [co('Ethiopian Airlines'), co('Ethio Telecom'), co('Commercial Bank of Ethiopia')],
  },
  lagos: {
    aliases: ['lagos'],
    ambiguous: true,
    exclude: ['lagos, portugal'],
    institutions: ['nigerian exchange', 'NGX', 'nigerian stock exchange'],
    companies: [
      co('Dangote', [], { aliases: ['dangote group', 'dangote refinery', 'dangote cement'] }),
      co('GTCO', [], { aliases: ['guaranty trust'] }),
      co('Zenith Bank'),
      co('Access Bank', [], { aliases: ['access holdings'] }),
      co('MTN Nigeria'),
    ],
  },
  nairobi: {
    aliases: ['nairobi'],
    exclude: [],
    institutions: ['nairobi securities exchange', 'NSE Kenya'],
    companies: [
      co('Safaricom'),
      co('Equity Group', [], { aliases: ['equity bank'] }),
      co('KCB Group'),
    ],
  },
  moscow: {
    aliases: ['moscow'],
    exclude: ['moscow, idaho'],
    institutions: ['moscow exchange', 'MOEX'],
    companies: [co('Sberbank', [], { aliases: ['sber'] }), co('VTB'), co('Lukoil'), co('Rosneft')],
  },
  hamilton: {
    aliases: ['hamilton, bermuda'],
    exclude: [],
    institutions: ['bermuda stock exchange', 'BSX'],
    companies: [
      co('RenaissanceRe', ['RNR'], { basis: 'metro' }),
      co('Arch Capital', ['ACGL'], { basis: 'metro' }),
      co('Axis Capital', ['AXS'], { basis: 'metro' }),
    ],
  },
};

/** National term list for a country code (adds euro-area terms where they apply). */
export function nationalTerms(countryCode) {
  const cc = String(countryCode || '').toUpperCase();
  const base = NATIONAL[cc] || [];
  return EURO_AREA_COUNTRIES.includes(cc) ? [...base, ...EURO_AREA] : base;
}
