/**
 * What a question is trying to find out (Phase IV-B, Dec 27 2026).
 *
 * The methods of Phase IV were matched by phrase patterns, so "Is it overvalued?" was read and
 * "Is the market paying too much for it?" was not. Here a question is read in two steps:
 *
 *   1 CONCEPTS    words are read as financial ideas (a judgement of price, a change of hands at
 *                 the top, reliance, movement together), whoever phrases them
 *   2 OBJECTIVES  an objective is a combination of ideas about a subject. "Reliance" with
 *                 "government" is government dependency; with a person it is leadership; with
 *                 "the market" and the reader's own account it is diversification
 *
 * A question with several clauses gets one reading per clause, the first leading. What Sonar has
 * no data for is recognised and named. When nothing is recognised the reading says so
 * (`status: 'unclear'`); it is never forced into the nearest method.
 *
 * This is an input of the existing planners, not a planner: engine/methodologies.js and
 * portfolio/intent.js decide what runs. Pure, deterministic, client-safe, no I/O.
 */
import { levelOf } from '../capabilities/levels.js';
import { definitionAsked } from '../finance/terms.js';
import { companyByPerson, knownFor } from './company-people.js';
import { COUNTRY_WORDS, SECTOR_WORDS } from './intent-words.js';

export const RESEARCH_INTENT_VERSION = 'research-intent-v2';

/* ── Step 1: ideas ─────────────────────────────────────────────────────── */

const w = (src) => new RegExp(String.raw`(?<![\w-])(?:${src})(?![\w])`, 'gi');

export const CONCEPTS = {
  /* a judgement about price against worth */
  worth: w(
    String.raw`(?:over|under|mis|fairly|richly|highly|cheaply|fully|attractively)[- ]?(?:valued|priced)|valuations?|(?:is|are|be|really|what)(?: \w+){0,3} worth|worth(?: (?:it|buying|owning|the price|paying))?|expensive|pricey|pricier|cheap(?:er|est|ly)?|bargains?|a steal|rip-?off|value trap|overpa(?:y|ying|id)|pay(?:ing)? (?:too much|up|a premium)|(?:earnings |valuation )?multiples?|p\/?e(?: ratio)?|peg|ev ?\/ ?(?:ebitda|sales|revenue|fcf)|price[- ]to[- ]\w+|(?:fair|intrinsic|present) value|dcf|discount rate|discounted cash ?flows?|(?:priced|bak(?:e|ed|es|ing)|reflected) in(?: its (?:price|valuation))?|already in the price|margin of safety|stretched|frothy|bubble|price targets?|at a (?:discount|premium)|trad(?:e|es|ing) (?:at|on|below|above) (?:a |an |its )?(?:fair|premium|discount|\d|multiple)|good (?:value|deal)|justif(?:y|ied|ies)|upside(?: left)?|good news|makes? sense (?:at|given)|sensible price|ahead of itself|too rich|implied by|(?:enterprise|market) value|(?:growth|expectations?) (?:is|are) (?:built|baked|implied)|pay(?:ing)? for (?:the )?(?:growth|quality)|too (?:high|low) (?:a price|for)|value (?:test|case|play|proposition|for money)|rip(?:ped|ping)(?: \w+)? off|(?:at|for) (?:this|that|today's|the current|these) (?:price|level|levels|prices)|(?<!insurance )premium|on sale|price tag|price (?:is )?(?:right|fair)|overcharg\w*|over-?hyped|too (?:rich|steep|dear)|(?:reasonably|sensibly|modestly) priced|paying (?:for|over the odds)|(?:over|above) the odds|cost(?:s|ly)? (?:too much|relative)|undemanding|demanding|terminal (?:growth|value)|(?:the )?market (?:is )?(?:assum\w+|pric\w+|expect\w+)|rerat\w+|de-?rat\w+`,
  ),
  /* the business and its accounts */
  business: w(
    String.raw`revenues?|sales|top[- ]line|bottom[- ]line|earnings|profits?|profitab\w+|margins?|income statement|net income|operating income|(?:free )?cash ?flows?|cash (?:burn|pile|position)|burn(?:ing)? (?:rate|cash|through)|balance sheets?|debts?|leverage|indebted|liabilit\w+|eps|ebitda|roic|roe|roa|return on (?:invested |equity|capital|assets)\w*(?: capital)?|working capital|fundamentals?|financials|financial (?:health|condition|position|shape|strength)|healthy|solven\w+|bankrupt\w*|insolven\w+|segments?|business (?:lines?|model|units?|mix)|(?:makes?|gets?|earns?) (?:its|their|most of its|the)? ?money|guidance|results|capex|capital (?:spending|expenditures?)|products?|customers?|grow(?:s|ing|th)?|grew|sell(?:s|ing)? (?:the )?most|unit economics|buybacks?|earn(?:s|ed)?|mak(?:e|es|ing) money|made money|out of cash|(?:the|its) business|any good|(?:good|great|bad|strong|weak|quality|decent) (?:company|business)|well[- ]run|in (?:good|bad|great|poor|rough) shape|in trouble|doing well|r&d|research spending|inventor(?:y|ies)|backlog|orders|subscribers?|users|moat|competit\w+|market share|costs?|pricing power|efficien\w+|demand|book[- ]to[- ]bill|accounts|numbers`,
  ),
  /* price behaviour read from the price itself */
  chart: w(
    String.raw`technicals?|technically|charts?|rsi|macd|bollinger|stochastics?|ichimoku|fibonacci|moving averages?|\d+[- ]day(?: (?:average|line|ma|ema|sma))?|(?:support|resistance)(?: levels?| zones?)?|break(?:s|ing)[- ]?(?:out|down)|(?:to|will|could|might|may|did|about to) break (?:out|down)|break-?outs?|breakdown(?! (?:of|by))|broke(?:n)? (?:out|down|below|above|through)|over-?bought|over-?sold|momentum|(?:up|down)-?trends?|trend(?:line)?|golden cross|death cross|diverg\w+|topp(?:ed|ing)(?: out)?|bottom(?:ed|ing)(?: out)?|out of steam|losing steam|candlesticks?|range[- ]bound|relative strength|52[- ]week (?:high|low)|all[- ]time high|average true range|atr|too far,? too fast|run[- ]?up|over-?extended|overheated|running hot|pullback|consolidat\w+|rolled over|rolling over|setup|entry point|trading volume|volume|rebound\w*|oscillator\w*|(?:find|finds|finding|found|put|puts|putting|set|setting|form|forms|forming|near|nearing|hit|hits|hitting|reach|reached|reaching|establish\w*|has|have|had)(?: in)?(?: a| an| its| the| some)?(?: price| new| near-?term| solid| real)? (?:floor|bottom|base|ceiling|footing|feet|lows?)|(?:price )?floor under|stabili[sz]\w*|basing|bottom(?:s|ed)? out|falling knife|dead cat|capitulat\w+|rock bottom|out of (?:sellers|buyers|gas|puff)|(?:sellers|buyers) (?:\w+ )?(?:exhaust\w*|step\w*|com\w+|show\w*|return\w*|emerg\w*|left)|dip buyers|level(?:s|led|ed|ling|ing)? (?:off|out)|turn(?:s|ed|ing)? (?:a|the) corner|flatten\w*(?: out)?|settl(?:e|ed|es|ing)(?: down)?|(?:trend |price )?reversal|revers(?:e|ed|es|ing)|bounc\w+ back|plateau\w*|sideways|hold(?:s|ing)? (?:above|below|the line)|(?:done|finished|stop(?:s|ped)?|quit) (?:falling|dropping|sliding|declining|going down|selling off)|(?:worst|selling|sell-?off|bleeding|decline|slide) (?:is |be )?(?:over|behind it|exhausted|done|stopped)`,
  ),
  /* a change in price */
  moved: w(
    String.raw`f[ae]ll(?:s|en|ing)?|drop(?:s|ped|ping)?|declin\w+|slid(?:e|es|ing)?|sank|sink\w*|plung\w+|plummet\w*|tank(?:s|ed|ing)?|crash(?:ed|ing|es)?|crater\w*|tumbl\w+|collaps\w+|sell-?off|ris(?:e|es|en|ing)|rose|jump\w*|surg\w+|soar\w*|rall(?:y|ied|ies|ying)|climb\w*|spik\w+|ripp(?:ed|ing)|moon\w*|pop(?:ped|ping)|gain(?:ed|ing|s)?|lost \d+%|(?:price|share|stock)(?: price)? (?:moves?|movements?|action|swings?|changes?)|recent moves?|mov(?:e|es|ed|ing|ements?)|(?:gone|going|went|go|is|are|was|were|down|been) (?:down|up)|down|swings?|slipp\w+|slump\w*|bleed\w*|in the red|under pressure|weak(?:ness)?|lower|higher|dragg\w+|knocked|bounc\w+|tak(?:e|es|en|ing) off|took off|took a (?:hit|beating|dive)|excit\w*|frenzy|on fire|on a tear|hammered|crushed|punished|out of favou?r|round trip|nosediv\w*|skyrocket\w*|rebound\w*|comeback|slid\w*|melt(?:ed|ing)?[- ]?(?:up|down)|lift(?:ed|s|ing)?|sent (?:@|it|the stock|shares|the shares)`,
  ),
  shares: w(String.raw`shares?|stocks?|share price|stock price|ticker|the price`),
  /* a request for a cause */
  cause: w(
    String.raw`why|how come|what(?:'s| is| has| was)?(?: \w+)? (?:caus\w+|driv\w+|drove|behind|mov(?:ed|ing)|going on|up with|happen\w*(?: to| with)?|made|makes|weigh\w+)|going on with|up with|reasons?|explain\w*|trigger\w*|catalysts?|responsible for|because of|to blame|contributed|what(?:'s|s)? (?:\w+ )?(?:knock\w*|sent|send\w*|push\w*|pull\w*|dragg?\w*|hit\w*|hurt\w*|spark\w*|lift\w*|boost\w*|sank|spook\w*|shook|led to|ignit\w*|fuel\w*|kick\w*|lit|got into|prompt\w*|spur\w*|touch\w* off|set\w* off)|(?:set|sets|setting|touch\w*|kick\w*) off|(?:lit|lighting) (?:a fire|the fuse)|(?:ignit|fuel|spur|spark)\w*|(?:was|is|were|are) behind|what(?:'s|s| has| have)? got|all of a sudden|suddenly|(?:lifted|propelled|boosted|sank|sent|dragged|hammered|crushed|spooked) (?:@|it|the (?:stock|shares?))|what (?:lifted|propelled|crushed|hammered)|the reason|the story behind|whats (?:up|wrong)|wrong with`,
  ),
  /* something did it to the stock itself */
  jolt: w(
    String.raw`(?:lifted|propelled|boosted|sank|sent|dragged|hammered|crushed|spooked|knocked|pushed|drove|moved|took|lit up) (?:@|it|(?:the )?(?:stock|shares?))(?: (?:\w+ing|up|down|higher|lower|off))`,
  ),
  /* The company or its shares are what moved, whatever else the question mentions: "Why did @ fall
     while revenue grew?" is about the price, "Why did its margins fall?" is not. */
  itmoved: w(
    String.raw`(?:did|has|have|is|are|does) (?:the )?(?:@|it|shares?|stock)(?:'s)?(?: (?:stock|shares?|share price|stock price))? (?:(?:really|now|so|still|suddenly|recently|sharply|going|trading|been|just|falling|far) ){0,2}(?:fall(?:en|ing)?|drop(?:ped|ping)?|declin(?:e|ed|ing)|slid(?:e|ing)?|sink(?:ing)?|sunk|tumbl(?:e|ed|ing)|plung(?:e|ed|ing)|rise|risen|rising|rall(?:y|ied|ying)|climb(?:ed|ing)?|jump(?:ed|ing)?|soar(?:ed|ing)?|down|lower|higher)`,
  ),
  /* the state as a customer */
  state: w(
    String.raw`governments?|federal(?! reserve)|pentagon|defen[cs]e (?:department|budgets?|spending|contracts?|dollars|money)|dod|washington|uncle sam|taxpayers?|public[- ](?:sector|money|purse)|nasa|military|army|navy|air force|procurement|state contracts?|homeland security|medicare|medicaid|public-sector|agenc(?:y|ies)|tax dollars|budget cuts?|continuing resolution|government shutdown|doge`,
  ),
  contracts: w(String.raw`contracts?|contractors?|awards?|obligations?|tenders?`),
  rely: w(
    String.raw`depend\w*|rel(?:y|ies|ied|ying|iant|iance)|hing(?:e|es|ing) on|tied to|hooked on|lean(?:s|ing)? on|propp?(?:ed|ing|s)? up|(?:keep|keeps|keeping)(?: \w+){1,3} (?:alive|afloat|going)|live(?:s)? off|without|survive\w*|cut off|stopp?(?:ed|s)? (?:spending|buying)|share of|portion|proportion|percent\w*|how (?:much|big|large)|what part|exposed|exposure|vulnerab\w+|sensitiv\w+|at stake|concentrat\w+`,
  ),
  /* who holds the shares */
  holders: w(
    String.raw`who(?:'s| is| are| has| have)?(?: been)? (?:buying|selling|adding|accumulating|loading|dumping|piling)|institution\w*|13-?fs?|hedge funds?|(?:mutual|pension|index|big|large) funds?|funds|asset managers?|money managers?|whales?|smart money|big (?:money|players?|investors?)|shareholders?|stockholders?|holders|who (?:\w+ )?(?:owns?|holds?)|owners?|ownership|owned by|(?<!at )stakes?|wall street|vanguard|blackrock|berkshire|buffett|insiders?|float|(?:top|major|largest|biggest|large|long-term|activist|famous|well-known) investors?|activists?|backers|13d|13g`,
  ),
  accumulate: w(
    String.raw`buy(?:s|ing)?|bought|sell(?:s|ing)?|sold|accumulat\w+|load(?:ed|ing) up|dump(?:ed|ing|s)?|add(?:ed|ing)|pil(?:ed|ing) (?:in|into)|trimm\w+|exit(?:ed|ing)?|bailing|get(?:ting)? (?:in|out)|got (?:in|out)|dip`,
  ),
  /* rules and the people who make them */
  politics: w(
    String.raw`congress\w*|senat\w+|house members?|representatives?|politicians?|lawmakers?|legislat\w+|capitol hill|pelosi|lobby\w*|regulat\w+|anti-?trust|monopol\w+|ftc|doj|justice department|break(?:ing)? up|broken up|(?:new |pending )?(?:bills?|laws?|rules?|polic(?:y|ies))|subsid\w+|white house|administration|political\w*|elections?`,
  ),
  /* other countries */
  abroad: w(
    String.raw`tariffs?|trade wars?|export (?:controls?|bans?|restrictions?|curbs?|rules)|sanctions?|embargo\w*|geopolit\w+|(?<!star )wars?|invasion|invade\w*|overseas|abroad|foreign|international\w*|outside (?:of )?(?:america|north america|the (?:us|u\.s\.?|usa|united states|states|country)|its (?:home|own)(?: \w+)?)|(?:home|domestic) (?:market|country|turf|sales|revenue)|non-us|rest of the world|by (?:region|geography|country)|which (?:regions?|countries)|global(?:ly)?|worldwide|(?:emerging|developing|foreign|overseas) (?:markets?|countries|economies)|(?:an? |mostly |purely |mainly )(?:american|us|domestic) (?:business|company|story|name)|parts? of the (?:world|globe)|around the (?:world|globe)|(?:latin|south|central) america|africa|retaliat\w+|supply chains?|decoupl\w+|${COUNTRY_WORDS}|blockade\w*|customs|duties|import tax\w*|cross-?border|strait|exports? to|the chinese|beijing|brussels|currenc(?:y|ies)`,
  ),
  /* who runs it */
  leader: w(
    String.raw`ceos?|cfo|chief executives?|chair(?:man|woman)?|founders?|the boss|bosses|management|managers|leadership|executives?|exec team|corner office|at the (?:helm|top)|in charge|key[- ](?:man|person)|the board|c-suite|runs? the (?:company|show|place)|one (?:man|person|individual|woman)|groomed|(?:to|who(?:'s| is)?|who will|would) run(?:s|ning)?|deput(?:y|ies)|bench|new (?:boss|chief)|figurehead|(?:who(?:'s| is)?|person|man|woman|hands?) (?:\w+ )?(?:steer|run|lead|driv|head)(?:s|ing)?|(?:at|behind|take|taking) the (?:wheel|helm|reins)|call(?:s|ing)? the shots|torch|baton`,
  ),
  handover: w(
    String.raw`succe(?:ed|eds|ssion|ssor|ssors)|heirs?|heir apparent|replac\w+|step(?:s|ped|ping)? (?:down|aside|back)|resign\w*|retir\w+|leav(?:e|es|ing)|quits?|depart\w*|tak(?:e|es|ing) over|next in line|hand(?:s|ed|ing)? (?:over|the reins)|ousted|fired|walk(?:s|ed)? away|changed recently|groomed|in the wings|(?:him|her) gone|stay(?:s|ing)? on|gone tomorrow|(?:he|she|they) left|left (?:tomorrow|the company|suddenly|abruptly)|hit by a bus|(?:life|world|future|company|business|things|stock|era|look\w*|be|fare|like) (?:after|without) @|after @(?= (?:goes|is gone|leaves|retires|steps|look|$))|post-@|(?:fill\w*|step\w* into)(?: \w+){0,3} shoes|outlast\w*|carry on without|out of the picture|mov(?:e|es|ed|ing) on|hang(?:s|ing)? (?:it |\w+ )?up|(?:when|once|if|after|now that|the day) (?:@|he|she) (?:\w+ )?(?:goes|leaves|left|went|is|has|steps|moves|exits|hangs|dies|retires|quits)|bow(?:s|ed|ing)? out|call(?:s|ed)? it a day|exits?`,
  ),
  /* what could go wrong, however it is put */
  worry: w(
    String.raw`up at night|(?:los\w+|lose) sleep|sleepless|worr(?:y|ies|ied|ying|isome)|concern(?:s|ed|ing)?|nervous|anxious|uneasy|afraid|fears?|scares?|scared|red flags?|warning signs?|achilles\W? heel|weak(?:est)? (?:spots?|points?|links?)|soft underbelly|bear (?:case|thesis|argument)|(?:go|goes|going|gone|went) wrong|(?:could|might|would|can|may|to) (?:derail|sink|break|kill|wreck|undo|trip up|sour|unravel)\w*|(?:break|kill|wreck|derail|undo)\w* the (?:thesis|story|case|stock)|pitfalls?|landmines?|skeletons?|blind spots?|watch out for|what (?:are|am) (?:i|we|investors|people) missing|risk factors?|most (?:exposed|vulnerable|at risk)|turn(?:s|ed|ing)? (?:sour|ugly|south|against)|(?:ignor|overlook|gloss)\w*|under(?:estimat|appreciat)\w*|(?:case|argument|arguments|reasons?) (?:against|not to)|blow(?:s|n|ing)? up|(?:the|a) catch|downsides?|com(?:e|es|ing) undone|unravel\w*|fall(?:s|ing)? apart|go(?:es|ing)? (?:south|bad|badly)|bears (?:say|argue|see|think|worry|point)\w*|skeptics?|sceptics?|short thesis|devil's advocate|cracks?|hidden (?:risks?|dangers?|problems?)|shaky ground|(?:talk|scare) (?:me|you) (?:out of|off)|avoid (?:@|it|the stock)|uncomfortable|hurt (?:@|it|them)(?: most)?|(?:biggest|main|key|major|top|real|largest) (?:risks?|threats?|problems?|dangers?)`,
  ),
  /* a way of investing: the tests it applies, not a person who holds the shares */
  style: w(
    String.raw`(?:value|growth|quality|income|dividend|contrarian|garp|long[- ]term|patient|conservative|defensive|deep[- ]value|buy[- ]and[- ]hold)[- ](?:oriented |minded |focused )?(?:investors?|investing|buyers?|manager|managers|purists?|hunters?|crowd|shop|types?|stock|play|name)|bargain hunters?|graham(?: and dodd)?|(?:buffett|graham|munger|lynch)[- ](?:style|like|type)|(?:would|could) (?:buffett|graham|munger|peter lynch) (?:buy|like|touch|own|want)`,
  ),
  /* the economy */
  economy: w(
    String.raw`inflation\w*|cpi|pce|ppi|disinflation|prices (?:are )?rising(?: across)?|cost of living|interest rates?|(?:policy|fed funds|mortgage) rates?|rate (?:cuts?|hikes?|decision|path)|rates|borrowing costs?|the fed|fed\b|federal reserve|fomc|central banks?|ecb|bank of \w+|gdp|econom(?:y|ies|ic|ics)|recessions?|soft landing|hard landing|stagflation|unemployment|jobless\w*|payrolls?|jobs report|labou?r market|yield curve|treasur(?:y|ies)|bond yields?|yields|consumer (?:spending|confidence|sentiment)|retail sales data|housing (?:starts|market)|money supply|oil prices?|macro\w*|labou?r market|cooling|price pressures?|mortgages?|credit conditions|wages?|(?:real|bond|treasury) yields?|basis points?|consumers|manufacturing|pmi|deficit|dollar index`,
  ),
  /* rules tested on past prices */
  test: w(
    String.raw`back-?test\w*|monte carlo|simulat\w+|walk[- ]forward|trading (?:strateg\w+|rules?|systems?|signals?)|quant\w*|algorithm\w*|cross-?overs?|pairs? trad\w+|mean[- ]rever\w+|stat(?:istical)? arb\w*|garch|strateg\w+ (?:that|which|of) (?:buy|sell)\w*|buy(?:ing)? (?:when|whenever|every time|the (?:dip|open|close) (?:every|each))|expectancy|win rate|rules?[- ]based|systematic\w*`,
  ),
  /* a supposed event */
  suppose: w(
    String.raw`what (?:happens|would happen|could happen|if)|if|suppos\w+|imagine|assum\w+|scenarios?|stress[- ]?test\w*|worst[- ]case|hold up|hit by|screwed|(?:in|during) an?(?: \w+)? (?:recession|downturn|crash|sell-?off|bear market|crisis|shock|slump)|bear market|would(?: \w+){0,4} (?:lose|survive|fare|do|react|respond|perform|affect|impact)|could that|how would`,
  ),
  shockword: w(
    String.raw`recessions?|crash\w*|downturns?|sell-?offs?|bear markets?|shocks?|crisis|slumps?|correction|meltdown`,
  ),
  /* ── the reader's own account ── */
  spread: w(
    String.raw`diversif\w+|un-?diversified|eggs|one basket|spread (?:out|across|around|my|over)|well[- ]spread|(?:the )?same (?:risks?|bets?|things?|direction|way)|essentially the same|(?:really|actually|truly) (?:own|different|independent)|redundan\w+|duplicat\w+|independent bets?|lock-?step|in sync|(?:move|moves|moving|rise|rises|fall|falls)(?: and (?:rise|fall))? (?:together|in tandem)|together|concentrat\w+|dependence|(?:just|only|basically)(?: \w+){0,2} (?:holding|owning|buying|tracking|own|hold)|extra steps|closet index\w*|hedged|too much (?:in|of) (?:one|a single)|at the same time|all at once|in one place|overloaded|all in(?: on)?|basically(?: just)?|just long|long tech|doubling up|overlap\w*|same trade`,
  ),
  alike: w(
    String.raw`(?:mov(?:e|es|ed|ing)|behav\w+|act(?:s|ing)?|perform\w*)(?: \w+){0,2} (?:like|with|as|alongside)|(?:almost |nearly )?(?:exactly |just )?like|mirror\w*|mimic\w*|track(?:s|ing)?|follow\w*|copy|clone|same as|correlat\w+|beyond|resembl\w+|similar\w*`,
  ),
  market: w(
    String.raw`(?:the |broader |broad |overall |whole |stock |wider )*markets?|s&p(?: ?500)?|sp ?500|spy|voo|nasdaq(?:[- ]100)?|qqq|russell(?: 2000)?|iwm|dow(?: jones)?|(?:the |an |my )?(?:index|benchmark)(?: funds?)?`,
  ),
  danger: w(
    String.raw`risks?|risk(?:iest|ier|y)|volatil\w+|varianc\w*|ups and downs|bump(?:y|ier|s)|roller-?coaster|draw-?downs?|(?:largest|biggest|deepest) (?:fall|drop|loss|decline)|worst|tracking error|value at risk|var|danger\w*|scar(?:y|iest)|downside|hurt(?:s|ing)?|threat\w*|headwinds?|go wrong|jump(?:y|ier)|chopp(?:y|ier)|swings?|nerv\w+|shak(?:y|ier)|blow up|lose sleep|biggest losers?|vulnerab\w+`,
  ),
  result: w(
    String.raw`perform(?:ed|ing|ance|s)?|returns?|beat(?:s|en|ing)?|(?:out|under)-?perform\w*|(?:better|worse|more|less) than|(?:better|worse) off|ahead of|behind|keep(?:ing)? (?:up|pace)|kept (?:up|pace)|gains?|loss(?:es)?|losing|lost|making money|made money|alpha|attribut\w+|sharpe|risk[- ]adjusted|lag(?:s|ged|ging)?|doing|down|up|best performers?|winners?|carr(?:y|ied|ying)|(?:did|done|doing) (?:well|badly|better|worse)|up or down|money (?:from|on)`,
  ),
  factors: w(
    String.raw`factors?|betas?|loadings?|tilts?|tilted|(?:sensitiv\w+|react\w*) to(?: the)?(?: \w+){0,2}(?: markets?| rates?)?|(?:size|value|growth|momentum|quality|low[- ]vol\w*)(?:,| and| or| factor| tilt| exposure)`,
  ),
  makeup: w(
    String.raw`sectors?|industr(?:y|ies)|allocation|allocated|weight(?:s|ed|ing)?|over-?weight|under-?weight|geograph\w+|countr(?:y|ies)|regions?|asset class\w*|cash|bonds?|invested in|(?:largest|biggest|top) (?:position|holding|stock)s?|exposure|exposed|tied to|${SECTOR_WORDS}|what (?:am i|do i)(?: \w+)? (?:in|own|hold)|long \w+|split|breakdown|mix`,
  ),
  change: w(
    String.raw`re-?balanc\w*|re-?allocat\w*|re-?weight\w*|trim\w*|optimi[sz]\w*|efficient frontier|risk parity|(?:add|adding|swap|swapping|replace|replacing|cut|cutting|sell|selling|buy|buying|drop|dropping)(?: \w+){0,4}(?: from| to| into| in)?(?: my)?|(?:best|ideal|right|optimal) (?:mix|weights?|allocation)|reduc\w+|lower\w*|improv\w+|fix|make(?:s|ing)?(?: \w+){1,3} (?:less|more|safer|better)|get rid of|should i`,
  ),
  payout: w(
    String.raw`dividends?|pay(?:s|ing)? (?:me|out)|(?<!(?:real|bond|treasury|higher|lower|rising|falling) )yield(?:s|ing)?|passive income|income|liquid\w*|sell everything|cash out`,
  ),
};

/* Data and analyses Sonar has no source for (searched for in the repository, Dec 27 2026). */
export const LIMITS = {
  portfolio_simulation: {
    label: 'simulation of a whole portfolio',
    re: /\bmonte carlo\b|\bsimulat\w+ (?:my|our)\b/i,
    subject: 'portfolio',
    serves: 'scenario_analysis',
    nearest: 'a stated market fall and the portfolio’s own past falls',
  },
  options: {
    label: 'options data',
    re: /\b(?:options?(?: (?:flow|chain|activity|market|volume|contracts?|trad\w+|impl(?:y|ies|ied))|(?=[?.!]*$))|implied vol\w*|iv (?:rank|percentile|crush)|put[- /]?call|(?:calls?|puts?) (?:open interest|volume)|open interest|gamma (?:exposure|squeeze)|gex|max pain|option greeks|unusual options?)\b/i,
    serves: 'technical',
    nearest: null,
    refuses: 'realized volatility presented as implied volatility or as options positioning',
    other: 'How volatile has @ been?',
  },
  short_interest: {
    label: 'short interest data',
    re: /\b(?:short(?:ed)? (?:interest|sellers?|positions?|float|squeeze|percent\w*)|days to cover|borrow (?:fee|rate)s?|(?:heavily|most) shorted|(?:sold|sell(?:s|ing)?) short|shares? short|shorted shares?|who(?:'s| is) short(?:ing)?|short (?:trade|bets?|book|side|base)|(?:bears?|traders?|investors?|funds?|people|anyone) (?:\w+ ){0,2}bet(?:ting|s)? against|borrow(?:ing|ed)? (?:its|the|their|\w+(?:'s)?) (?:shares|stock)|how (?:heavily )?shorted)\b/i,
    serves: 'ownership',
    nearest: null,
    refuses: '13F holdings, which list long positions only and say nothing about shorts',
    other: 'Which institutions reported owning @?',
  },
  patents: {
    label: 'patent records',
    re: /\bpatents?\b|\bintellectual property filings?\b/i,
    serves: 'fundamentals',
    nearest: null,
    refuses: 'research spending presented as patents',
    other: 'How much does @ spend on research?',
  },
  social_sentiment: {
    label: 'social media sentiment',
    re: /\b(?:reddit|wsb|wallstreetbets|stocktwits|twitter|tiktok|social (?:media|sentiment)|(?:retail|crowd|online) (?:sentiment|chatter|buzz))\b/i,
    nearest: null,
    refuses: 'news coverage or search interest presented as what investors feel',
    other: 'What has been reported about @ recently?',
  },
  esg: {
    label: 'ESG and emissions data',
    re: /\b(?:esg|carbon (?:footprint|emissions?|intensity)|emissions? (?:score|data)|sustainability (?:score|rating)|climate score|greenhouse)\b/i,
    serves: 'fundamentals',
    nearest: null,
    refuses: 'a score worked out from company statements',
    other: 'What does @ disclose in its filings?',
  },
  satellite: {
    label: 'satellite and foot-traffic data',
    re: /\b(?:satellite|foot[- ]?(?:traffic|fall)|parking lots?|geolocation|(?:phone|mobile|gps|cell) (?:location|tracking|mobility)|location data|(?:people|customers|shoppers) (?:\w+ )?visit(?:ed|s|ing)?|(?:cars|trucks|vehicles) (?:\w+ ){0,2}(?:outside|parked|at (?:its|the|their))|store visits)\b/i,
    serves: 'fundamentals',
    nearest: null,
    refuses: 'reported sales presented as visits',
    other: 'How fast are sales growing at @?',
  },
  consumer_panel: {
    label: 'card-spending, app and web-traffic data',
    re: /\b(?:credit[- ]card (?:data|spending|transactions?)|card (?:data|spending)|app (?:downloads?|usage|store)|downloads? (?:\w+ ){0,3}app|web(?:site)? (?:traffic|visits)|daily active users|(?:receipt|scanner|point[- ]of[- ]sale|panel) (?:\w+ )?data|shelf space)\b/i,
    serves: 'fundamentals',
    nearest: null,
    refuses: 'search interest presented as spending',
    other: 'How fast are sales growing at @?',
  },
  hiring: {
    label: 'hiring and job-posting data',
    re: /\b(?:job (?:postings?|listings?|openings) (?:at|for|from)|job (?:postings?|listings?|openings)|hiring (?:data|trends?)|headcount|glassdoor|employee (?:reviews|sentiment|satisfaction)|(?:employees|workers|staff) (?:say|think|feel)|(?:working|work) (?:at|for) .{2,30} like)\b/i,
    serves: 'fundamentals',
    nearest: null,
    refuses: 'spending figures presented as hiring',
    other: 'What does @ disclose in its filings?',
  },
  credit: {
    label: 'credit default swap and credit rating data',
    re: /\b(?:cds(?: spreads?)?|credit default swaps?|credit ratings?|moody'?s|junk rated|bond spreads?)\b/i,
    serves: 'fundamentals',
    nearest: null,
    refuses: 'a rating or default probability estimated from the accounts',
    other: 'How strong is the balance sheet at @?',
  },
  intraday: {
    label: 'order book and intraday tick data',
    re: /\b(?:order (?:book|flow)|level (?:2|ii)|dark pools?|tick data|bid[- ]ask|intraday (?:tape|flow))\b/i,
    serves: 'technical',
    nearest: null,
    refuses: 'daily volume presented as order flow',
    other: 'What does the technical picture look like for @?',
  },
};

/* A source named by the question that is none of ours: "according to ship tracking data". The words after "not"
   are the ones Ezana does have, or that say no more than "its own figures". */
LIMITS.unlisted_dataset = {
  label: 'the data source you name',
  re: /\b(?:according to|based on|using|from|per|going by) (?!(?:[\w'’-]+ ){0,4}?(?:sec|edgar|filings?|filed|10-?[kq]|8-?k|reported?|reports|company|quarterly|annual|yearly|its|their|his|her|my|our|your|these|this|those|contracts?|awards?|government|federal|lobby\w*|congress\w*|13-?f|institution\w*|insider|ownership|holdings?|prices?|market|trading|volume|economic|macro|fed|census|treasury|bank|imf|oecd|world|wikipedia|prediction|analysts?|earnings|financials?|accounting|balance|cash|historical|past|sanctions?|ezana|available|public|existing|same|latest|recent|current|official)\b)(?:[\w'’-]+ ){1,4}(?:data|records|statistics|feeds?|tracking|surveys?)\b/i,
  serves: null,
  nearest: null,
  refuses: 'another dataset under that name',
  other: 'What does @ disclose in its filings?',
};

/* ── Step 2: objectives ────────────────────────────────────────────────── */

const COMPANY = ['company', 'sector', 'unknown'];

/* [objective, subjects, weight, all of these ideas, none of these ideas] */
const R = (objective, subjects, weight, all, none = []) => ({
  objective,
  subjects,
  weight,
  all: all.map((a) => a.split('|')),
  none,
});
const PF = ['portfolio'];
const RULES = [
  R('valuation', COMPANY, 4, ['worth']),
  R('technical', COMPANY, 3.6, ['chart']),
  R('price_move', COMPANY, 3.4, ['cause', 'moved'], ['business', 'handover']),
  R('price_move', COMPANY, 3.4, ['cause', 'shares'], ['handover', 'worth', 'chart']),
  R('price_move', COMPANY, 3, ['cause', 'moved', 'business'], ['handover']),
  R('price_move', COMPANY, 2.6, ['cause']),
  R('price_move', COMPANY, 4.1, ['jolt']),
  R('price_move', COMPANY, 4.1, ['cause', 'itmoved'], ['handover']),
  R('price_move', COMPANY, 1.5, ['moved', 'shares']),
  R('fundamentals', COMPANY, 3, ['business']),
  R('fundamentals', COMPANY, 3.8, ['cause', 'business'], ['shares']),
  R('government_dependency', COMPANY, 4.4, ['state', 'rely|business|contracts']),
  R('government_dependency', COMPANY, 3, ['state']),
  R('government_dependency', COMPANY, 2.6, ['contracts'], ['person']),
  R('ownership', COMPANY, 4.2, ['holders', 'accumulate']),
  R('ownership', COMPANY, 3.7, ['holders'], ['worry', 'style']),
  R('political_regulatory', COMPANY, 4.3, ['politics', 'accumulate']),
  R('political_regulatory', COMPANY, 3.7, ['politics']),
  R('geopolitical_exposure', COMPANY, 4.4, ['abroad', 'rely|danger|suppose|business|moved']),
  R('geopolitical_exposure', COMPANY, 3.5, ['abroad']),
  R('leadership', COMPANY, 4.6, ['leader', 'handover']),
  R(
    'leadership',
    COMPANY,
    4.5,
    ['person', 'handover|rely|suppose'],
    ['state', 'abroad', 'business'],
  ),
  R('leadership', COMPANY, 3.6, ['handover'], ['shares']),
  R('leadership', COMPANY, 3.6, ['leader']),
  R('fundamentals', COMPANY, 2.6, ['danger']),
  /* A worry that names its own subject (its chart, its price, a rule, a person) stays there. */
  R(
    'company_risk',
    COMPANY,
    4.6,
    ['worry'],
    ['business', 'chart', 'worth', 'state', 'politics', 'abroad', 'leader', 'handover', 'economy'],
  ),
  R('company_risk', COMPANY, 3.5, ['worry']),
  R('fundamentals', COMPANY, 3, ['payout']),
  R('valuation', COMPANY, 4.4, ['style']),
  R('fundamentals', COMPANY, 3.5, ['style']),
  R('macro', ['economy'], 4, ['economy']),
  R('macro', COMPANY, 2.7, ['economy']),
  R('geopolitical_exposure', ['economy'], 2.8, ['abroad'], ['economy']),
  R('political_regulatory', ['economy'], 3.7, ['politics']),
  R('ownership', ['economy'], 3.2, ['holders', 'accumulate']),
  R('quant_strategy', [...COMPANY, 'portfolio', 'economy'], 4.8, ['test']),

  R('portfolio_diversification', PF, 4.4, ['spread']),
  R('portfolio_diversification', PF, 4.2, ['alike', 'market']),
  R('portfolio_diversification', PF, 4.5, ['rely', 'market', 'change']),
  R('portfolio_factor', PF, 3.4, ['cause', 'alike', 'market']),
  R('portfolio_factor', PF, 4.5, ['factors'], ['makeup']),
  R('portfolio_factor', PF, 3, ['factors']),
  R('portfolio_factor', PF, 3.4, ['economy'], ['shockword']),
  /* A supposed change in the economy, with no fall in the market stated, asks how the holdings respond to it. */
  R('portfolio_factor', PF, 4.7, ['suppose', 'economy'], ['shockword']),
  R('portfolio_risk', PF, 4.1, ['danger|worry']),
  R('portfolio_performance', PF, 4.3, ['result', 'market'], ['spread']),
  R('portfolio_performance', PF, 3.4, ['result']),
  R('portfolio_performance', PF, 3.8, ['cause', 'result|moved'], ['danger', 'alike']),
  R('portfolio_exposure', PF, 3.9, ['makeup']),
  R('portfolio_exposure', PF, 3.6, ['abroad|state']),
  R('portfolio_change', PF, 3.3, ['change']),
  R('portfolio_change', PF, 3.9, ['change', 'makeup|holding'], ['spread', 'danger']),
  R('portfolio_income', PF, 4.2, ['payout']),

  R('scenario_analysis', PF, 4.6, ['suppose', 'moved|shockword|danger|economy']),
  R('scenario_analysis', PF, 3.5, ['shockword']),
  R('scenario_analysis', PF, 2.8, ['suppose'], ['spread']),
  R('scenario_analysis', COMPANY, 2.6, ['suppose', 'shockword|economy|moved']),
];

export const OBJECTIVES = {
  fundamentals: { label: 'Company fundamentals', subject: 'company' },
  valuation: { label: 'Valuation', subject: 'company' },
  technical: { label: 'Technical analysis', subject: 'company' },
  price_move: { label: 'Why a price moved', subject: 'company' },
  government_dependency: { label: 'Dependence on government customers', subject: 'company' },
  ownership: { label: 'Institutional ownership', subject: 'company' },
  political_regulatory: { label: 'Politics and regulation', subject: 'company' },
  geopolitical_exposure: { label: 'Geopolitical exposure', subject: 'company' },
  leadership: { label: 'Leadership and succession', subject: 'company' },
  company_risk: { label: 'What could go wrong', subject: 'company' },
  definition: { label: 'What a term means', subject: 'any' },
  macro: { label: 'The economy', subject: 'economy' },
  quant_strategy: { label: 'Testing a strategy', subject: 'any' },
  scenario_analysis: { label: 'What-if analysis', subject: 'any' },
  portfolio_performance: { label: 'Portfolio performance', subject: 'portfolio' },
  portfolio_diversification: { label: 'Portfolio diversification', subject: 'portfolio' },
  portfolio_risk: { label: 'Where portfolio risk comes from', subject: 'portfolio' },
  portfolio_factor: { label: 'Factor and market sensitivity', subject: 'portfolio' },
  portfolio_exposure: { label: 'What the portfolio is made of', subject: 'portfolio' },
  portfolio_change: { label: 'Changing the portfolio', subject: 'portfolio' },
  portfolio_income: { label: 'Income and liquidity', subject: 'portfolio' },
};

/** Under this a reading is a guess, and is reported as unclear. */
export const CLEAR = 2.5;
/** From here an idea of its own names the objective. Between the two it is read, and said to be a reading. */
export const FIRM = 3;
/** A second objective in the same clause counts only when it is about as well supported. */
const ALSO = 3.4;

/* ── whose question it is ──────────────────────────────────────────────── */

const HOLDING_NOUN = String.raw`(?:portfolio|holdings?|positions?|account|allocations?|investments?|stocks|shares|money|savings|stuff|bags?|funds?|etfs?|basket|book|picks|names|exposures?|gains|losses|returns?|performance|beta|alpha|risks?|diversification|dependence|weights?|sectors?|dividends?|income|yield|volatility|drawdowns?|sharpe|factor\w*|loadings?|cash)`;
const OWN = new RegExp(
  String.raw`\b(?:my|our|mine)\b(?:\s+[\w'-]+){0,3}?\s+${HOLDING_NOUN}\b|\b(?:my|our) own\b|\b(?:stocks|shares|funds|holdings|companies|names|things|everything|what) (?:that )?(?:i|we) (?:own|hold|have|bought)\b`,
  'i',
);
const FIRST =
  /\b(?:am i|are we|do i|did i|have i|has my|i am|i'm|i own|i hold|i have|i've|me|i)\b/i;
/* "What sectors am I in", "am I basically just long tech" */
const INSIDE = /\b(?:am i|are we)\b(?: \w+){0,3} (?:in|into|long|short|invested|exposed)\b/i;
const HERE =
  /\b(?:this|these|it|here|that|the) (?:portfolio|holdings?|positions?|allocation|book|account)\b/i;
const POINT = /\b(?:this|these|it|its|here|that|them|they|their)\b/i;
const OTHER_BOOK =
  /\b(?:buffett|berkshire|ackman|burry|dalio|pelosi|soros|citadel|bridgewater|\w+'s)(?:'s)? (?:portfolio|holdings?|positions?|book)\b/i;

/* Two capitalised words that are not a company: a person. */
const PERSON =
  /\b(?!(?:The|Is|Are|What|Who|How|Why|If|And|Would|Could|Does|Did|Has|Federal|Monte|Wall|Uncle|United|Hong|South|North|New|Middle|White|Free|Real)\b)[A-Z][a-z]+ [A-Z][a-z]+\b/;
const PRONOUN_PERSON = /\b(?:he|him|his|she|her|hers)\b/i;

function subjectOf(text, ideas, ctx) {
  const own = OWN.test(text) && !OTHER_BOOK.test(text);
  if (own) return 'portfolio';
  if (ctx.company) return 'company';
  const pf = ctx.portfolio;
  if (pf && (HERE.test(text) || POINT.test(text) || FIRST.test(text))) return 'portfolio';
  /* "Am I diversified?" names no account and can mean nothing else. */
  const personal = ['spread', 'result', 'factors', 'danger', 'shockword', 'alike'];
  /* "Can I diversify this?" with nothing selected points at something Sonar cannot see. */
  if (!pf && /\b(?:this|these|it|that)\b/i.test(text)) return ctx.sector ? 'sector' : 'unknown';
  if (FIRST.test(text) && (personal.some((i) => ideas.has(i)) || INSIDE.test(text)))
    return 'portfolio';
  if (pf && !ideas.has('economy') && personal.some((i) => ideas.has(i))) return 'portfolio';
  if (ctx.sector) return 'sector';
  const company = ['worth', 'chart', 'leader', 'handover', 'business'];
  if (ideas.has('economy') || (ideas.has('politics') && !company.some((i) => ideas.has(i))))
    return 'economy';
  if (ideas.has('abroad') && !company.some((i) => ideas.has(i))) return 'economy';
  return 'unknown';
}

/* ── reading ───────────────────────────────────────────────────────────── */

const tidy = (t) =>
  String(t || '')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/* "Forget the chart, is the business any good?" does not ask about the chart. */
const ASIDE =
  /\b(?:forget|ignore|ignoring|never mind|leave aside|leaving aside|setting aside|not counting|regardless of)(?: about)? (?:the |its |any )?[\w-]+(?: [\w-]+)?(?=[,.;:]| and\b| -)/gi;

/** The ideas in a text, each with where it first appears. */
export function conceptsIn(text, { names = [], ticker = null } = {}) {
  let t = tidy(text);
  /* Its own chief named beside a company: "Is Tesla anything without Elon Musk?". */
  const ctxPerson = knownFor(t, ticker);
  /* A company's own name is a name: "Bank of America", "General Dynamics", "Target". */
  for (const n of names.filter(Boolean))
    t = t.replace(
      new RegExp(`(?<![\\w])${String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'gi'),
      '@',
    );
  /* A person who stands for a company is part of its name: "life after Buffett". */
  const person = companyByPerson(t)?.person;
  if (person) t = t.replace(new RegExp(`(?:\\b[A-Z][a-z]+ )?${person}(?:'s)?`, 'g'), '@');
  t = t.replace(ASIDE, ' ');
  const out = new Map();
  for (const [id, re] of Object.entries(CONCEPTS)) {
    re.lastIndex = 0;
    const m = re.exec(t);
    if (m) out.set(id, m.index);
  }
  if (ctxPerson) out.set('leader', 0);
  const p = t.match(PERSON);
  if (p || PRONOUN_PERSON.test(t)) out.set('person', p ? p.index : t.search(PRONOUN_PERSON));
  if (/\b(?:position|holding|stock|name)s?\b/i.test(t)) out.set('holding', 0);
  return out;
}

/* Whose tests the question wants applied. A style is a set of tests, and its followers differ. */
const LENSES = [
  ['income', /\b(?:income|dividend)[- ](?:\w+ )?(?:invest\w+|buyers?|hunters?|crowd|stock|play)/i],
  ['growth', /\bgrowth[- ](?:\w+ )?(?:invest\w+|buyers?|managers?|crowd)|\bgarp\b/i],
  ['quality', /\bquality[- ](?:\w+ )?(?:invest\w+|buyers?|managers?|crowd)/i],
  [
    'value',
    /\b(?:deep[- ])?value[- ](?:\w+ )?(?:invest\w+|buyers?|managers?|hunters?|crowd|purists?|shop|types?)|\bbargain hunters?\b|\b(?:graham|munger|buffett)[- ](?:style|like|type)|\b(?:would|could) (?:buffett|graham|munger) \w+/i,
  ],
];
export const lensOf = (text) => LENSES.find(([, re]) => re.test(text))?.[0] || null;

const SPLIT =
  /[?;]\s+|[.!]\s+(?=[A-Z])|,?\s+(?:and|but|while|whereas|plus|also|then|or)\s+(?=(?:is|are|was|were|do|does|did|has|have|had|how|what|what's|which|who|why|would|could|should|can|will|where|when|if|hedge|insiders|institutions|congress)\b)|,?\s+(?:despite|even though|although|given that|yet)\s+/i;

/* "Is it overvalued given its growth and its contracts?" asks one thing and names what to weigh in it. */
const BASIS =
  /^(.{10,}?),? (?:given|considering|taking into account|in (?:light|view) of|on the strength of|based on)(?: that)? (?=\S+ \S)(.+)$/i;
/**
 * A clause as what it asks and what it rests on, in that order: the judgement leads and each thing named after it
 * is evidence for it. Left whole when the first part asks nothing clear on its own.
 */
function withBasis(clause, asks) {
  const m = BASIS.exec(clause);
  return m && asks(m[1]) ? [{ clause: m[1] }, { clause: m[2], basis: true }] : [{ clause }];
}

/** The clauses of a question that ask something of their own. */
export function clausesOf(text) {
  const parts = tidy(text)
    .split(SPLIT)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 2);
  return parts.length ? parts : [tidy(text)];
}

function score(ideas, subject) {
  const best = new Map();
  for (const r of RULES) {
    if (!r.subjects.includes(subject)) continue;
    if (r.none.some((i) => ideas.has(i))) continue;
    if (!r.all.every((any) => any.some((i) => ideas.has(i)))) continue;
    if ((best.get(r.objective) || 0) < r.weight) best.set(r.objective, r.weight);
  }
  return [...best.entries()]
    .map(([id, s]) => ({ id, score: s }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

/** Data a question asks for that Sonar does not have. */
export const limitsIn = (text, subject = null) =>
  Object.entries(LIMITS)
    .filter(([, l]) => (!l.subject || l.subject === subject) && l.re.test(tidy(text)))
    .map(([id, l]) => ({
      id,
      label: l.label,
      /* What may be read instead, under its own name; null when nothing measures it. */
      nearest: l.nearest,
      refuses: l.refuses || null,
      other: l.other || null,
    }));

/** Whether everything a question asks for is data that does not exist here. */
function onlyMissing(text, subject, limits, names, ticker) {
  if (!limits.length || limits.some((l) => LIMITS[l.id].subject)) return false;
  return clausesOf(text).every((clause) => {
    let rest = clause;
    let hit = false;
    for (const { id } of limits) {
      const cut = rest.replace(LIMITS[id].re, ' ');
      hit = hit || cut !== rest;
      rest = cut;
    }
    const [top] = score(conceptsIn(rest, { names, ticker }), subject);
    /* Beside the missing data a loose business word ("the most shorted names") asks for nothing. */
    return !top || top.score < (hit ? 3.4 : CLEAR);
  });
}

/* "Why do analysts look at backlog?" asks how something works in general. No company is missing from it, and the
   words it uses are the subject and not a request for one company's figures. */
const TEACHING =
  /^(?:so |ok(?:ay)?,? )?(?:how (?:do|does|can|would)|why (?:do|does|would|are|is)|what (?:happens|does it mean) (?:when|if)|when (?:do|does))\b.*\b(?:an? (?!lot\b|bit\b|good\b)\w+|analysts|investors|companies|businesses|banks|people|traders|funds)\b/i;
const POINTS =
  /\b(?:it|its|they|their|them|he|she|his|her|this|these|those|my|our|your|i|we|now|today|lately|recently|currently)\b/i;

/* "Which companies would struggle if..." asks for a list, and names no company on purpose. */
const LISTING =
  /\b(?:which|what|name(?: the)?|list(?: the)?|top|any)\b(?: \w+){0,3} (?:companies|stocks|firms|businesses|contractors|corporations|names)\b|\bwho (?:depends?|relies|gets|receives|would|benefits?|suffers?|loses?|wins?)\b/i;

/**
 * Read a question.
 * @param {string} question
 * @param {{ company?: { ticker, name }|null, companies?: Array, sector?: string|null,
 *   portfolio?: boolean, previous?: { primary, objectives }|null, level?: string|null }} ctx
 *   what the caller has already resolved. `previous` is the reading of the turn before, used
 *   only when this question has no objective of its own.
 */
export function readResearchIntent(question, ctx = {}) {
  const text = tidy(question);
  const names = [
    ...(ctx.companies || []).flatMap((c) => [c.name, c.surface, c.ticker]),
    ctx.company?.name,
    ctx.company?.surface,
    ctx.company?.ticker,
  ];
  const whole = conceptsIn(text, { names, ticker: ctx.company?.ticker });
  const subject = subjectOf(text, whole, ctx);
  /* "What does free cash flow mean?" asks about the term, whatever page it is asked on. */
  if (!ctx.company && !ctx.sector && !OWN.test(text) && definitionAsked(text))
    return {
      version: RESEARCH_INTENT_VERSION,
      question: text,
      status: 'clear',
      carried: false,
      subject: 'term',
      primary: 'definition',
      secondary: [],
      objectives: [{ id: 'definition', score: 5, clause: text }],
      compound: false,
      ideas: [...whole.keys()],
      level: 'descriptive',
      levels: ['descriptive'],
      limits: [],
      lens: null,
      ambiguity: null,
    };
  const limits = limitsIn(text, subject);
  const teaching =
    subject === 'unknown' &&
    !ctx.company &&
    !ctx.sector &&
    !ctx.previous?.primary &&
    !limits.length &&
    TEACHING.test(text) &&
    !POINTS.test(text.replace(/\bdoes it mean\b/i, ''));
  const asksAlone = (part) =>
    (score(conceptsIn(part, { names, ticker: ctx.company?.ticker }), subject)[0]?.score || 0) >=
    CLEAR;
  const clauses = clausesOf(text).flatMap((c) => withBasis(c, asksAlone));
  const read = clauses.map(({ clause, basis }) => {
    const ideas = conceptsIn(clause, { names, ticker: ctx.company?.ticker });
    /* A clause keeps the question's subject unless it names the reader's account itself. */
    const own = OWN.test(clause) && !OTHER_BOOK.test(clause);
    const s = own ? 'portfolio' : subject;
    /* Results are part of any judgement of a company, so naming them as the basis adds no part of its own. */
    const ranked = score(ideas, s).filter((x) => !basis || x.id !== 'fundamentals');
    return { clause, subject: s, ideas: [...ideas.keys()], ranked };
  });
  const picked = [];
  const add = (id, s, clause) => {
    if (!picked.some((x) => x.id === id)) picked.push({ id, score: s, clause });
  };
  for (const r of read) {
    const [first, ...rest] = r.ranked;
    if (!first || first.score < CLEAR) continue;
    add(first.id, first.score, r.clause);
    for (const x of rest)
      if (x.score >= ALSO && x.score >= first.score - 1) add(x.id, x.score, r.clause);
  }
  /* Cut into clauses a question can lose what the whole of it says. */
  if (!picked.length) {
    const [first] = score(whole, subject);
    if (first && first.score >= CLEAR) add(first.id, first.score, text);
  }
  /* The data is missing, the kind of question is not: its nearest evidence can still be read. */
  const served = LIMITS[limits[0]?.id]?.serves;
  if (served && (!picked.length || picked[0].score < 3 || LIMITS[limits[0].id].subject)) {
    picked.length = 0;
    add(served, CLEAR, text);
  }
  let carried = false;
  if (!picked.length && ctx.previous?.primary) {
    add(ctx.previous.primary, CLEAR, text);
    carried = true;
  }
  if (teaching) picked.length = 0;
  const primary = picked[0]?.id || null;
  const leadClause = picked[0]?.clause || text;
  const worded = levelOf(leadClause) === 'descriptive' ? levelOf(text) : levelOf(leadClause);
  /* "What knocked it lower?" asks for a cause without saying why. */
  const level =
    worded === 'descriptive' && primary === 'price_move' && whole.has('cause')
      ? 'diagnostic'
      : worded;
  const market = !ctx.company && subject !== 'portfolio' && LISTING.test(text);
  const needsSubject =
    !market &&
    !teaching &&
    !limits.length &&
    subject === 'unknown' &&
    primary !== 'quant_strategy' &&
    !ctx.company &&
    !ctx.sector;
  return {
    version: RESEARCH_INTENT_VERSION,
    question: text,
    /* A reading that rests on one loose word, on the turn before, or on a company nobody named is not clear. */
    status: !primary
      ? 'unclear'
      : carried || needsSubject || picked[0].score < FIRM
        ? 'tentative'
        : 'clear',
    carried,
    subject,
    primary,
    secondary: picked.slice(1).map((x) => x.id),
    objectives: picked,
    compound: new Set(picked.map((x) => x.clause)).size > 1,
    ideas: [...whole.keys()],
    level,
    levels: [...new Set(read.map((r) => levelOf(r.clause)))],
    limits,
    unsupportedOnly: onlyMissing(text, subject, limits, names, ctx.company?.ticker),
    scope: market ? 'market' : null,
    teaching,
    lens: subject === 'portfolio' ? null : lensOf(text),
    ambiguity: needsSubject
      ? { kind: 'subject', ask: 'Which company, fund or portfolio do you mean?' }
      : null,
  };
}
