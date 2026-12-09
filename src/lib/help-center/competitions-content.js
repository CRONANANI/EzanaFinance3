/**
 * Help Center: stock market competitions (Dec 2026).
 *
 * Two categories, merged into src/lib/help-center-content.js:
 *   - User: "Stock Market Competitions", for players of host-run games.
 *   - Partner: "Hosting Stock Market Competitions", for partners with hosting on.
 *
 * Grounded in the implementation, not the plan. Evidence:
 *   src/lib/competitions/retail/{rules,engine,leaderboard,phase,market-calendar,cron}.js
 *   src/lib/competitions/retail/{service-games,service-trading,service-host,partner-invites}.js
 *   src/app/c/**, src/components/competitions/retail/** (Studio, HostConsole, Desk, Leaderboard)
 *   src/lib/auth/competition-scope.js, src/middleware.js (competition-only accounts)
 * Error messages are quoted from those files. Games are unrated and have no prizes.
 */
import { MIN_DRAWDOWN_DAYS } from '../competitions/retail/leaderboard.js';
import { PRESETS, RULE_DEFAULTS } from '../competitions/retail/rules.js';

const BLOCK = /^\s*<(h[1-6]|p|ul|ol|div|table|blockquote|pre|figure|section)\b/i;
const wrap = (blocks) => blocks.map((c) => (BLOCK.test(c) ? c : `<p>${c}</p>`)).join('');
const u = (slug, label) => `<a href="/help-center/user/article/${slug}">${label}</a>`;
const pa = (slug, label) => `<a href="/help-center/partner/article/${slug}">${label}</a>`;
const ul = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const ol = (items) => `<ol>${items.map((i) => `<li>${i}</li>`).join('')}</ol>`;
const faq = (q, a) => `<p><strong>Q:</strong> ${q}</p><p>A: ${a}</p>`;
const usd = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;

const STUCK_USER =
  '<p><strong>Still stuck?</strong> Use <strong>Still have questions? Contact support</strong> at the bottom of this article. Include the game&rsquo;s name or link, the exact message you saw, and when it happened. Never send a password or a verification code.</p>';
const STUCK_PARTNER =
  '<p><strong>Still stuck?</strong> Email <a href="mailto:partners@ezana.world">partners@ezana.world</a> from your partner account&rsquo;s address with the game&rsquo;s name, the exact message you saw and when it happened, or use Contact support at the bottom of this article.</p>';

const C = PRESETS.casual.rules;
const CL = PRESETS.classroom.rules;
const ST = PRESETS.strict.rules;
const onOff = (b) => (b ? 'on' : 'off');

/* ═════════════════════ USER: Stock Market Competitions ═════════════════════ */

const UCAT = 'Stock Market Competitions';

export const COMPETITION_USER_CATEGORY = {
  id: 'competitions',
  title: UCAT,
  description: 'Join host-run stock market games and climb the standings',
  iconName: 'Trophy',
  articles: [
    { title: 'Introduction to Ezana Stock Market Competitions', slug: 'competitions-introduction' },
    { title: 'How to Join a Stock Market Competition', slug: 'joining-a-competition' },
    { title: 'Joining Through a Private Invite Link', slug: 'joining-with-an-invite-link' },
    { title: 'Competition-Only Accounts and Platform Access', slug: 'competition-only-accounts' },
    { title: 'Understanding Competition Trading Rules', slug: 'competition-trading-rules' },
    { title: 'Placing Trades in a Competition', slug: 'placing-competition-trades' },
    { title: 'Competition Standings and How Rankings Are Calculated', slug: 'competition-standings' },
    { title: 'Portfolio Resets and Practice Periods', slug: 'competition-resets-and-practice' },
    { title: 'Fixing Competition Registration and Trading Problems', slug: 'competition-troubleshooting' },
  ],
};

export const COMPETITION_USER_ARTICLES = {
  'competitions-introduction': {
    title: 'Introduction to Ezana Stock Market Competitions',
    category: UCAT,
    keywords: ['stock market game', 'competition', 'contest', 'virtual trading', 'host', 'class', 'club'],
    content: wrap([
      'An Ezana stock market competition is a game run by a host, usually a teacher, a club or a community leader with an Ezana partner account. Every player starts with the same amount of virtual cash, trades real US stocks and ETFs at delayed market prices, and is ranked on a shared leaderboard. Nothing you do in a game touches real money.',
      `Each game is separate. Your cash, holdings and trade history in one game have nothing to do with another game, or with your ${u('paper-trading', 'mock portfolio')}. The host sets the rules: starting cash, which orders are allowed, whether shorting or margin is on, commissions, and more. The rules are published on the game page before you join.`,
      'Host-run games are <strong>unrated</strong>: they do not change any Elo or skill rating, and in this version they carry <strong>no prizes</strong>. The point is to practise and to compete with people you know.',
      '<h3>What a game looks like</h3>',
      ul([
        '<strong>Game page:</strong> every game has its own page at <code>ezana.world/c/</code> followed by the game&rsquo;s name. It shows the host, starting cash, player count, dates, rules and announcements.',
        '<strong>Phases:</strong> a game moves from <em>Registration opens soon</em> to <em>Registration open</em>, optionally <em>Practice trading</em>, then <em>Trading</em>, <em>Ended, final standings pending</em> and <em>Final results</em>. A host can also cancel a game.',
        '<strong>Your desk:</strong> once you are approved, the game page gains a <strong>Trade</strong> tab with your portfolio value, cash, holdings, orders and an order ticket.',
        '<strong>Standings:</strong> players are ranked by total return on starting cash, with published tie rules.',
      ]),
      '<h3>Before you begin</h3>',
      ul([
        'You need to be 18 or older.',
        'You need an Ezana account with a confirmed email. If you do not have one, you can create a game account on the game page itself. See ' + u('competition-only-accounts', 'Competition-Only Accounts and Platform Access') + '.',
        'You need the game&rsquo;s link, or you can browse public games at <strong>ezana.world/c</strong>.',
      ]),
      '<h3>Where to go next</h3>',
      ol([
        `Find a game and join it: ${u('joining-a-competition', 'How to Join a Stock Market Competition')}.`,
        `Read the rules you agreed to: ${u('competition-trading-rules', 'Understanding Competition Trading Rules')}.`,
        `Make your first trade: ${u('placing-competition-trades', 'Placing Trades in a Competition')}.`,
        `Follow your rank: ${u('competition-standings', 'Competition Standings and How Rankings Are Calculated')}.`,
      ]),
      '<h3>Related articles</h3>',
      ul([
        u('joining-with-an-invite-link', 'Joining Through a Private Invite Link'),
        u('competition-resets-and-practice', 'Portfolio Resets and Practice Periods'),
        u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems'),
        u('paper-trading-vs-live', 'Paper Trading vs Live Trading'),
      ]),
      '<h3>FAQ</h3>',
      faq('Is this real money?', 'No. Every game uses virtual cash. Prices come from real US markets, delayed, but no real orders are placed.'),
      faq('Can I win a prize?', 'Not in this version. Host-run games are unrated and carry no prizes.'),
      faq('Can I be in more than one game?', 'Yes. Each game you join has its own separate account, cash and standings.'),
    ]),
  },

  'joining-a-competition': {
    title: 'How to Join a Stock Market Competition',
    category: UCAT,
    keywords: ['join game', 'register', 'sign up', 'leaderboard name', 'request to join', 'game password'],
    content: wrap([
      'Joining takes a few minutes: open the game page, sign in or create a game account, confirm your email with a six-digit code, then choose a leaderboard name and accept the rules. How you get in depends on how the host set up joining.',
      '<h3>How hosts let players in</h3>',
      ul([
        '<strong>Open:</strong> anyone with the link can join, and you are in straight away.',
        '<strong>Request to join:</strong> you ask, and the host approves you. You can trade once approved.',
        `<strong>Invite link only:</strong> you need a private link from the host. See ${u('joining-with-an-invite-link', 'Joining Through a Private Invite Link')}.`,
        '<strong>Password:</strong> the host shares a password; you type it when you join.',
      ]),
      'A game can also be <strong>public</strong> (listed at ezana.world/c) or <strong>unlisted</strong> (only people with the link can find it). That is separate from how you join.',
      '<h3>Before you begin</h3>',
      ul([
        'Registration must be open. The game page shows the registration dates under <strong>Rules</strong>.',
        'You must be 18 or older.',
        'Have an email address you can open: joining requires a confirmed email.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open the game&rsquo;s link, or go to <strong>ezana.world/c</strong> and choose a game from the list.',
        'Under <strong>Join this game</strong>, choose <strong>Create account</strong> if you are new, or <strong>I have an account</strong> to sign in.',
        'To create an account, enter your first name, last name, email and a password (at least 8 characters with upper and lower case, a number and a symbol), tick <strong>I am 18 or older</strong>, and select <strong>Create account</strong>. You are signed in automatically.',
        'Select <strong>Email me a code</strong>, then type the six-digit code from your inbox and select <strong>Confirm email</strong>.',
        'Choose a <strong>Leaderboard name</strong> of 2 to 30 characters. Other players see this name.',
        'If the game uses a password, type it in <strong>Game password</strong>.',
        'Tick <strong>I have read the game rules</strong>, then select <strong>Join game</strong> (or <strong>Ask to join</strong> in a request game).',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'In an open, password or auto-approved invite game, the <strong>Trade</strong> tab appears and your account opens with the game&rsquo;s starting cash.',
        'In a request game, the page says <em>Your request is with the host. You can trade once it is approved.</em> Come back to the page to check.',
        'Before trading starts, the Trade tab says when trading opens. You can read the rules and standings meanwhile.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Registration for this game is closed.&rdquo;</strong> The registration window has passed or has not started. Check the dates under Rules, or ask the host to extend registration.',
        '<strong>&ldquo;This game is full.&rdquo;</strong> The host set a player cap and it has been reached. Ask the host whether they can raise it.',
        '<strong>&ldquo;Confirm your email before joining.&rdquo;</strong> Select Email me a code and enter the newest code. Check your spam folder if it does not arrive within a few minutes.',
        '<strong>&ldquo;That password is not right.&rdquo;</strong> Passwords are case-sensitive. Copy it exactly from the host. After several wrong attempts you have to wait about 15 minutes.',
        '<strong>&ldquo;An account already exists for this email. Sign in to join.&rdquo;</strong> Use <strong>I have an account</strong> instead. If you forgot the password, use Forgot password.',
        '<strong>&ldquo;You cannot join this game.&rdquo;</strong> The host declined or removed your entry. Contact the host directly.',
      ]),
      `More fixes: ${u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems')}.`,
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('competition-only-accounts', 'Competition-Only Accounts and Platform Access'),
        u('competition-trading-rules', 'Understanding Competition Trading Rules'),
        u('placing-competition-trades', 'Placing Trades in a Competition'),
        u('resetting-your-password', 'Resetting Your Password'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I change my leaderboard name after joining?', 'Not from the game page in this version. Choose a name you are happy to keep, or ask the host.'),
      faq('I already use Ezana. Do I need a new account?', 'No. Choose I have an account and sign in with your existing login. Your full Ezana access stays as it is.'),
      faq('Why does joining ask me to read the rules?', 'Rules such as starting cash, shorting and commissions decide results, so every player confirms they have seen them.'),
    ]),
  },

  'joining-with-an-invite-link': {
    title: 'Joining Through a Private Invite Link',
    category: UCAT,
    keywords: ['invite link', 'private game', 'invitation', 'invite only', 'link expired'],
    content: wrap([
      'Hosts can create private invite links for a game, for example one link per class section. An invite link opens the game page with the invite attached, so you can join even when the game is <em>invite link only</em>. Some links approve you automatically; others still send your entry to the host for approval.',
      '<h3>Before you begin</h3>',
      ul([
        'Use the exact link the host sent. It ends in <code>?invite=</code> followed by a long code; a link without that part opens the game page without the invite.',
        `If you are new to Ezana, the link lets you create a free game account; see ${u('competition-only-accounts', 'what a competition account includes')}.`,
        'Registration must be open, and the link must not have expired, been revoked or run out of uses.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open the link from the host in your browser.',
        `Sign in or create a game account, and confirm your email, as described in ${u('joining-a-competition', 'How to Join a Stock Market Competition')}.`,
        'Choose your leaderboard name, tick <strong>I have read the game rules</strong> and select <strong>Join game</strong>. You do not need a game password when you join with an invite link.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'If the host set the link to approve players automatically, the <strong>Trade</strong> tab appears straight away.',
        'Otherwise the page says your request is with the host. You can trade once it is approved.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;This game is invite only. Ask the host for your link.&rdquo;</strong> You opened the game without the invite part of the link. Open the full link the host sent, including <code>?invite=</code>.',
        '<strong>&ldquo;This game needs a valid invite link.&rdquo;</strong> The link expired, was revoked, or reached its maximum uses. Ask the host for a new link; they can create one in seconds.',
        '<strong>The link opens but registration is closed.</strong> Invite links only work during registration. Ask the host to extend the registration dates.',
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('joining-a-competition', 'How to Join a Stock Market Competition'),
        u('competition-only-accounts', 'Competition-Only Accounts and Platform Access'),
        u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I share my invite link with a friend?', 'The link works for anyone who has it until it expires or runs out of uses, but the host decides who should play. Ask the host before sharing it.'),
      faq('Is the invite link the same as the game link?', 'No. The game link opens the game page; the invite link adds a private code that lets you join an invite-only game.'),
    ]),
  },

  'competition-only-accounts': {
    title: 'Competition-Only Accounts and Platform Access',
    category: UCAT,
    keywords: ['competition account', 'game account', 'full access', 'waitlist', 'access denied', 'full-access'],
    content: wrap([
      'If you create an account from a game page, Ezana gives you a <strong>competition account</strong>. It opens your games: the trading desk, quotes for the stocks you trade, your history and the standings. The rest of Ezana, such as Sonar, research tools, Ezana Echo and the full trading tools, is not part of it yet.',
      `Your email is added to the Ezana waitlist at the same time. When your full account is approved, the same sign-in opens all of Ezana, and your game history stays. To create one, follow ${u('joining-a-competition', 'How to Join a Stock Market Competition')}; once you are in, ${u('placing-competition-trades', 'placing trades')} works the same as for any player.`,
      '<h3>What a competition account can and cannot do</h3>',
      ul([
        '<strong>Can:</strong> join games, trade in them, see quotes, view your orders, trades and cash ledger, and read the standings and announcements.',
        '<strong>Cannot:</strong> open other parts of the app. Ezana&rsquo;s servers enforce this, not just the screens: if you open another page you are taken to a page that explains your account, and other app features answer that access is not available.',
      ]),
      '<h3>If you already have an Ezana account</h3>',
      'Sign in with it on the game page (choose <strong>I have an account</strong>). Joining a game never removes access you already have.',
      '<h3>Getting full access</h3>',
      ol([
        'Keep using the email you signed up with: it is your place on the waitlist.',
        'When your waitlist entry is approved, the competition-only limit is lifted automatically.',
        'Sign out and back in. Your account now opens all of Ezana, and your games are still there.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>I keep landing on &ldquo;This account is for stock market games&rdquo;.</strong> That page means your account is still a competition account. Select <strong>Back to games</strong> to return to your games. Full access arrives when your waitlist entry is approved.',
        '<strong>I was approved but still see the limit.</strong> Sign out and sign in again so your browser picks up the change.',
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('joining-a-competition', 'How to Join a Stock Market Competition'),
        u('competitions-introduction', 'Introduction to Ezana Stock Market Competitions'),
        u('creating-your-account', 'Creating Your Ezana Finance Account'),
        u('plans-overview', 'Understanding Ezana Plans'),
      ]),
      '<h3>FAQ</h3>',
      faq('Does a competition account cost anything?', 'No. Joining and playing games is free.'),
      faq('Will I lose my game history when I get full access?', 'No. It is the same account, so your games and their history stay.'),
    ]),
  },

  'competition-trading-rules': {
    title: 'Understanding Competition Trading Rules',
    category: UCAT,
    keywords: ['game rules', 'commission', 'short selling', 'margin', 'position limit', 'day trading', 'minimum price', 'market hours'],
    content: wrap([
      'Every game publishes its rules on the game page under <strong>Rules</strong>. The host chooses them when creating the game, often starting from a preset. This article explains what each rule means for your trades.',
      '<h3>Rules every game shares</h3>',
      ul([
        '<strong>What you can trade:</strong> US stocks and ETFs listed on NYSE, Nasdaq, NYSE American, NYSE Arca or Cboe. Mutual funds, OTC stocks and Toronto stocks are not available in this version.',
        '<strong>Prices:</strong> every fill uses a price Ezana fetches on its server. A price older than 20 minutes is refused, so you are never filled at a stale price, and a price sent by your browser is never used.',
        '<strong>Market hours:</strong> the New York Stock Exchange calendar, 9:30 a.m. to 4 p.m. New York time on market days, with holidays and early closes. A market order placed while the market is closed waits and fills at the next open.',
      ]),
      '<h3>Rules the host chooses</h3>',
      ul([
        '<strong>Starting cash:</strong> from $1,000 to $10,000,000. Everyone starts with the same amount.',
        `<strong>Order types:</strong> market orders always; limit and stop orders if the host allows them. See ${u('order-types', 'Understanding Order Types')} for how they work.`,
        '<strong>Fractional shares:</strong> on or off. When off, you trade whole shares only.',
        `<strong>Minimum prices:</strong> a minimum share price to buy (default ${usd(RULE_DEFAULTS.minBuyPrice)}) and to short (default ${usd(RULE_DEFAULTS.minShortPrice)}).`,
        '<strong>Commission:</strong> none, a flat dollar amount per trade, or a percentage of the trade value.',
        '<strong>Position limit:</strong> the largest share of your portfolio one stock may be after a buy, for example 25%.',
        '<strong>Day trading:</strong> when off, you must hold a position overnight before closing it. The host can also cap trades per day.',
        `<strong>Short selling:</strong> when on, you must keep collateral worth a set percentage of the short value (default ${RULE_DEFAULTS.shortCollateralPct}%), and the host may charge a yearly borrow fee, taken daily.`,
        `<strong>Margin:</strong> when on, you can borrow up to a set share of starting cash. Interest (default ${RULE_DEFAULTS.marginRatePct}% a year) is charged daily on a negative cash balance, and a margin-call level stops new positions when your equity falls too low.`,
        `<strong>Resets and practice:</strong> see ${u('competition-resets-and-practice', 'Portfolio Resets and Practice Periods')}.`,
        '<strong>Minimum trades to be ranked:</strong> players below it appear as unranked.',
      ]),
      '<h3>The presets hosts start from</h3>',
      ul([
        `<strong>Casual:</strong> no commission, shorting ${onOff(C.shortSelling)}, margin ${onOff(C.margin)}, one portfolio reset.`,
        `<strong>Classroom:</strong> ${usd(CL.commissionValue)} commission per trade, a ${CL.positionLimitPct}% position limit, day trading ${onOff(CL.dayTrading)}.`,
        `<strong>Strict:</strong> shorting ${onOff(ST.shortSelling)} and margin ${onOff(ST.margin)}, with ${usd(ST.commissionValue)} commission and a ${ST.positionLimitPct}% position limit.`,
      ]),
      'Hosts can change these, so always read the game&rsquo;s own Rules tab.',
      '<h3>Can the rules change during a game?</h3>',
      'Rules that decide results, such as starting cash, shorting, margin, commissions and limits, are locked once trading starts. A host can still extend the end date or change details like the description. Every change is versioned and posted under <strong>Announcements</strong>.',
      '<h3>Related articles</h3>',
      ul([
        u('placing-competition-trades', 'Placing Trades in a Competition'),
        u('competition-standings', 'Competition Standings and How Rankings Are Calculated'),
        u('order-types', 'Understanding Order Types'),
        u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems'),
      ]),
      '<h3>FAQ</h3>',
      faq('Why can I not buy a stock under $1?', 'The game has a minimum price to buy, set by the host. The default is $1.00.'),
      faq('What happens to a short position overnight?', 'If the host set a borrow fee, a day&rsquo;s fee is taken from your cash after each market close.'),
    ]),
  },

  'placing-competition-trades': {
    title: 'Placing Trades in a Competition',
    category: UCAT,
    keywords: ['competition trade', 'order ticket', 'buy', 'sell', 'short', 'cover', 'limit order', 'stop order', 'cancel order', 'desk'],
    content: wrap([
      'Once you are an approved player, the game page has a <strong>Trade</strong> tab: your desk. It shows your account at the top, a performance chart, tabs for holdings, orders, history and cash, and an order ticket on the right.',
      '<h3>Before you begin</h3>',
      ul([
        `You have joined and been approved. See ${u('joining-a-competition', 'How to Join a Stock Market Competition')}.`,
        'Trading has started. Before then, the ticket says when trading opens.',
        `You know the game&rsquo;s rules. See ${u('competition-trading-rules', 'Understanding Competition Trading Rules')}.`,
      ]),
      '<h3>Step-by-step: place an order</h3>',
      ol([
        'Open the game page and select the <strong>Trade</strong> tab.',
        'In <strong>Ticker</strong>, type a symbol such as AAPL, then move to the next field. The last price, previous close and exchange appear under it.',
        'Choose a <strong>Side</strong>: Buy, Sell, Short (if shorting is on) or Cover.',
        'Choose an <strong>Order type</strong>: Market, or Limit or Stop if the game allows them, and enter the limit or stop price.',
        'Choose <strong>Size by</strong> Shares or Dollars, and enter the amount. The ticket shows an estimated value at the last price, before commission.',
        'Optionally add a <strong>Thesis note</strong> explaining the trade. It is saved with the order for your own record.',
        'Select <strong>Review order</strong>, check the summary, then select <strong>Place order</strong>.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'A filled market order shows a success message, and your cash and holdings update at once.',
        'An order that cannot fill yet, such as a limit order away from the price or any order while the market is closed, shows as <strong>Open</strong> under <strong>Orders</strong>. Ezana re-checks open orders against fresh prices every few minutes during market hours and fills them when they trigger.',
        'A refused order shows the reason, such as the position limit or not enough cash. Nothing is charged.',
      ]),
      '<h3>Cancel an open order</h3>',
      ol(['Select the <strong>Orders</strong> tab.', 'Find the order marked Open and select <strong>Cancel</strong>.']),
      '<h3>Understanding your desk</h3>',
      ul([
        '<strong>Portfolio value:</strong> cash plus the value of your holdings at the latest prices, minus anything you owe on shorts.',
        '<strong>Return on starting cash:</strong> how far your portfolio value is above or below the starting cash. This is what the standings rank.',
        '<strong>Buying power:</strong> what you can spend now, including any margin the game allows.',
        '<strong>History</strong> lists every fill with price, commission and cash after. <strong>Cash ledger</strong> lists every cash movement: fills, commissions, fees, interest and resets.',
        'If a stock has no live price for a moment, it is valued at your cost until one is available, and the desk says so.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Trading is not open in this game right now.&rdquo;</strong> The game has not started, has ended, or is between practice and trading. Check the dates under Rules.',
        '<strong>&ldquo;A live price is not available for this ticker right now.&rdquo;</strong> or <strong>&ldquo;The latest price for this ticker is out of date.&rdquo;</strong> Wait a minute and review the order again; if it persists, the symbol may not be covered.',
        '<strong>&ldquo;Only US stocks and ETFs listed on NYSE, Nasdaq, NYSE American, NYSE Arca or Cboe can be traded in this game.&rdquo;</strong> Pick a symbol listed on one of those exchanges.',
        '<strong>&ldquo;This trade would put more of your portfolio in one stock than the game allows.&rdquo;</strong> Lower the quantity, or sell something first.',
        '<strong>&ldquo;Not enough cash or buying power for this trade.&rdquo;</strong> Reduce the size; remember commission is added to buys.',
        '<strong>&ldquo;Day trading is off in this game: hold a position overnight before closing it.&rdquo;</strong> Wait until the next market day to sell.',
        '<strong>&ldquo;You have reached the most trades allowed today in this game.&rdquo;</strong> The host caps trades per day. Try again on the next market day.',
        '<strong>&ldquo;Cover your short position before buying this stock.&rdquo;</strong> Use Cover to close the short first, then buy.',
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('competition-trading-rules', 'Understanding Competition Trading Rules'),
        u('order-types', 'Understanding Order Types'),
        u('competition-standings', 'Competition Standings and How Rankings Are Calculated'),
        u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can an order fill twice if I click twice?', 'No. Every order carries a one-time request id, so a repeated click returns the first result instead of a second fill.'),
      faq('Example: what does a dollar order buy?', 'If a stock&rsquo;s last price is $50 (illustrative) and you enter $1,000 with whole shares only, the order is for 20 shares; the fill uses the server&rsquo;s price at that moment, and commission is added.'),
      faq('Can I edit an open order?', 'No. Cancel it and place a new one.'),
    ]),
  },

  'competition-standings': {
    title: 'Competition Standings and How Rankings Are Calculated',
    category: UCAT,
    keywords: ['leaderboard', 'standings', 'rank', 'tie', 'drawdown', 'unranked', 'final results'],
    content: wrap([
      `The <strong>Standings</strong> tab on a game page ranks every approved player. It shows each player&rsquo;s rank, leaderboard name, portfolio value, return on starting cash, number of trades, maximum drawdown and change in rank since the last update. Your return comes from the trades you make on your ${u('placing-competition-trades', 'competition desk')}, under the game&rsquo;s ${u('competition-trading-rules', 'trading rules')}.`,
      '<h3>How the ranking works</h3>',
      ol([
        '<strong>Higher total return on starting cash</strong> ranks first.',
        `<strong>Tie:</strong> lower maximum drawdown ranks first, but only when both players have at least ${MIN_DRAWDOWN_DAYS} days of daily valuations. Drawdown over fewer days says too little, so it is skipped.`,
        '<strong>Still tied:</strong> fewer trades ranks first.',
        '<strong>Still level:</strong> the players share the rank, shown as <em>(tied)</em>.',
      ]),
      'Players with fewer trades than the game&rsquo;s minimum are listed as <strong>unranked</strong> until they reach it.',
      '<h3>Understanding the columns</h3>',
      ul([
        '<strong>Return on starting cash:</strong> (portfolio value minus starting cash) divided by starting cash. Illustration: with $100,000 starting cash and a portfolio worth $104,500, the return is +4.50%.',
        '<strong>Maximum drawdown:</strong> the largest fall from a previous high in your daily valuations, as a percentage. Illustration: if your portfolio peaked at $110,000 and later fell to $99,000, the drawdown is 10%.',
        '<strong>Change:</strong> Up or Down by how many places since the previous snapshot.',
      ]),
      '<h3>When standings update</h3>',
      ul([
        'During the game, standings are <strong>live and provisional</strong>, priced at the latest quotes.',
        'After each market close, Ezana takes a valuation snapshot of every account, storing the positions and prices used, so results can be recomputed and checked.',
        'When trading ends, the final standings are written once the last valuation is in, and the game shows <strong>Final results</strong>.',
      ]),
      '<h3>Who can see standings</h3>',
      'Anyone can see the standings of a public game. In an unlisted game, only its players and hosts can. Your holdings are never shown on the standings.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Standings are visible to players of this game.&rdquo;</strong> The game is unlisted. Join it, or ask the host for access.',
        '<strong>I show as unranked.</strong> Place enough trades to meet the game&rsquo;s minimum, listed under Rules.',
        '<strong>My rank looks different from my desk.</strong> The desk updates instantly; standings are recomputed periodically. Reload the Standings tab.',
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('placing-competition-trades', 'Placing Trades in a Competition'),
        u('competition-trading-rules', 'Understanding Competition Trading Rules'),
        u('leaderboard', 'Understanding the Leaderboard'),
      ]),
      '<h3>FAQ</h3>',
      faq('Do these standings affect my Elo rating?', 'No. Host-run games are unrated.'),
      faq('Can the host change my rank?', 'No. Hosts cannot edit balances, trades or scores. Standings come only from your trades and market prices.'),
    ]),
  },

  'competition-resets-and-practice': {
    title: 'Portfolio Resets and Practice Periods',
    category: UCAT,
    keywords: ['reset portfolio', 'practice period', 'start over', 'resets left', 'reset cutoff'],
    content: wrap([
      `Two optional rules let you start fresh. A <strong>portfolio reset</strong> lets you start over during the game, a limited number of times. A <strong>practice period</strong> lets everyone trade during registration, then resets all portfolios when real trading starts. Whether either is on is listed with the game&rsquo;s ${u('competition-trading-rules', 'trading rules')}, and both affect your place in the ${u('competition-standings', 'standings')}.`,
      '<h3>Portfolio resets</h3>',
      'When a game allows resets, the Trade tab shows <strong>Reset portfolio</strong> with the number of resets you have left. A reset closes your positions, returns your cash to the starting amount and cancels open orders.',
      ol([
        'Open the <strong>Trade</strong> tab.',
        'Select <strong>Reset portfolio (N left)</strong>.',
        'Read the confirmation and select <strong>Reset</strong>.',
      ]),
      'Your earlier trades are not erased. The reset is recorded in your cash ledger, together with the cash and positions you gave up, so your full history stays on record.',
      '<h3>Practice periods</h3>',
      'If the host turned on a practice period, you can trade from the moment you join during registration. When trading officially starts, every portfolio is reset to the starting cash. This practice reset does not count against your own resets.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Portfolio resets are off in this game.&rdquo;</strong> The host did not allow resets. Check the Rules tab.',
        '<strong>&ldquo;You have used all your resets.&rdquo;</strong> You have reached the game&rsquo;s limit; continue with your current portfolio.',
        '<strong>&ldquo;The last day for resets has passed.&rdquo;</strong> The host set a last reset date, shown in the rules.',
        '<strong>&ldquo;Resets are only allowed while the game runs.&rdquo;</strong> Resets are not available before trading or after the end.',
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('placing-competition-trades', 'Placing Trades in a Competition'),
        u('competition-trading-rules', 'Understanding Competition Trading Rules'),
        u('competition-standings', 'Competition Standings and How Rankings Are Calculated'),
      ]),
      '<h3>FAQ</h3>',
      faq('Does a reset hurt my rank?', 'A reset sets your portfolio value back to the starting cash, so your return becomes 0% from that point. Your trade count keeps counting.'),
    ]),
  },

  'competition-troubleshooting': {
    title: 'Fixing Competition Registration and Trading Problems',
    category: UCAT,
    keywords: ['competition problem', 'cannot join', 'cannot trade', 'game not found', 'waiting for approval', 'order rejected'],
    content: wrap([
      'Find the message you saw below. Each entry gives the cause and what to do. Messages are quoted exactly as Ezana shows them.',
      '<h3>Troubleshooting: finding and joining a game</h3>',
      ul([
        '<strong>&ldquo;Game not found.&rdquo;</strong> The link is wrong, or the game is still a draft the host has not published. Ask the host for the current link.',
        '<strong>&ldquo;Registration for this game is closed.&rdquo;</strong> Check the registration dates under Rules and ask the host to extend them if you missed the window.',
        '<strong>&ldquo;This game is full.&rdquo;</strong> The player cap was reached. Ask the host whether they can raise it.',
        '<strong>&ldquo;Confirm your email before joining.&rdquo;</strong> Select Email me a code on the game page and enter the newest six-digit code.',
        '<strong>&ldquo;This game needs a valid invite link.&rdquo;</strong> Ask the host for a new invite link.',
        '<strong>&ldquo;Choose a leaderboard name of 2 to 30 characters.&rdquo;</strong> Enter a name of that length.',
        '<strong>&ldquo;Read and accept the game rules to join.&rdquo;</strong> Tick I have read the game rules, then join again.',
        '<strong>Too many requests.</strong> Joining and account creation are rate-limited to stop abuse. Wait about 15 minutes and try again.',
      ]),
      '<h3>Troubleshooting: trading</h3>',
      ul([
        '<strong>&ldquo;Your entry is waiting for the host to approve it.&rdquo;</strong> The game requires approval. Wait for the host, or contact them.',
        '<strong>&ldquo;You have not joined this game.&rdquo;</strong> Join from the game page first.',
        '<strong>&ldquo;Trading is not open in this game right now.&rdquo;</strong> Check the trading dates under Rules.',
        '<strong>&ldquo;The market calendar does not cover today; trading is paused.&rdquo;</strong> Ezana&rsquo;s market calendar is published a year at a time; this date is not covered yet. Contact support so it is updated.',
        `<strong>An order was refused.</strong> The message names the rule, such as the position limit, minimum price or day trading. See ${u('placing-competition-trades', 'Placing Trades in a Competition')} for each one.`,
        '<strong>My open order has not filled.</strong> Open orders fill during market hours only, when the price reaches your limit or stop. Market orders placed while closed fill after the next open.',
      ]),
      '<h3>Troubleshooting: access</h3>',
      ul([
        `<strong>I am sent to &ldquo;This account is for stock market games&rdquo;.</strong> Your account is a competition account. See ${u('competition-only-accounts', 'Competition-Only Accounts and Platform Access')}.`,
        `<strong>I cannot sign in.</strong> See ${u('troubleshooting-login-issues', 'Troubleshooting Login Issues')} and ${u('resetting-your-password', 'Resetting Your Password')}.`,
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('joining-a-competition', 'How to Join a Stock Market Competition'),
        u('joining-with-an-invite-link', 'Joining Through a Private Invite Link'),
        u('competition-trading-rules', 'Understanding Competition Trading Rules'),
      ]),
      '<h3>FAQ</h3>',
      faq('Who do I contact about a rule or a decision?', 'The host runs the game and decides who plays. Contact them first; contact Ezana support for technical problems.'),
    ]),
  },
};

/* ═══════════════ PARTNER: Hosting Stock Market Competitions ═══════════════ */

const PCAT = 'Hosting Stock Market Competitions';

export const COMPETITION_PARTNER_CATEGORY = {
  id: 'hosting-competitions',
  title: PCAT,
  description: 'Create, run and finish stock market games for your community',
  iconName: 'Trophy',
  articles: [
    { title: 'Introduction to Hosting Competitions on Ezana', slug: 'hosting-competitions-introduction' },
    { title: 'Getting Competition Hosting Access', slug: 'getting-hosting-access' },
    { title: 'Creating Your First Competition: the Six-Step Studio', slug: 'creating-your-first-competition' },
    { title: 'Choosing a Competition Preset', slug: 'competition-presets' },
    { title: 'Configuring Registration and Trading Dates', slug: 'competition-dates' },
    { title: 'Starting Cash, Securities and Trading Rules', slug: 'competition-cash-securities-and-rules' },
    { title: 'Public, Unlisted and Private Competitions', slug: 'competition-joining-and-privacy' },
    { title: 'Creating and Sharing Competition Invite Links', slug: 'competition-invite-links' },
    { title: 'Approving and Managing Participants', slug: 'managing-competition-participants' },
    { title: 'Using the Competition Host Console', slug: 'using-the-host-console' },
    { title: 'Editing Rules After Publishing and Sending Announcements', slug: 'editing-rules-and-announcements' },
    { title: 'Managing Competition Co-Hosts', slug: 'competition-co-hosts' },
    { title: 'Ending, Cancelling and Exporting a Competition', slug: 'ending-and-exporting-competitions' },
    { title: 'Standings, Fairness and Competition Integrity', slug: 'competition-integrity-and-standings' },
    { title: 'Troubleshooting Competition Creation and Invitations', slug: 'hosting-troubleshooting' },
  ],
};

export const COMPETITION_PARTNER_ARTICLES = {
  'hosting-competitions-introduction': {
    title: 'Introduction to Hosting Competitions on Ezana',
    category: PCAT,
    keywords: ['host', 'stock market game', 'competition hosting', 'class game', 'how the market works'],
    content: wrap([
      'Partners with competition hosting turned on can create stock market games for their own community: a class, a club, followers or friends. You set the rules, decide who joins, follow every trade, message your players and download results. Ezana runs the trading, pricing, valuations and standings.',
      'Hosting is a permission on your partner account, not a separate account type. It never needs, and never gives, Ezana administrator access. You can manage only the games you own or co-host; you cannot change balances, trades or scores.',
      '<h3>What you can do today</h3>',
      ul([
        `Create a game in a six-step studio, starting from a preset. See ${pa('creating-your-first-competition', 'Creating Your First Competition')}.`,
        `Let players in openly, by approval, by invite link or by password. See ${pa('competition-joining-and-privacy', 'Public, Unlisted and Private Competitions')}.`,
        `Run it from the host console: players, invites, activity, standings, messages, exports and co-hosts. See ${pa('using-the-host-console', 'Using the Competition Host Console')}.`,
        'Players trade US stocks and ETFs with virtual cash at delayed market prices.',
      ]),
      '<h3>Not available in this version</h3>',
      ul([
        'Prizes: games are unrated and carry no prizes.',
        'Mutual funds, OTC stocks, Toronto stocks and CAD accounts.',
        'Sector caps, minimum-holdings rules and weekly standings emails.',
        'Email delivery of announcements: announcements appear on the game page.',
      ]),
      '<h3>Before you begin</h3>',
      `You need a partner account with hosting turned on. See ${pa('getting-hosting-access', 'Getting Competition Hosting Access')}. To see the game from your players&rsquo; side, read ${u('competitions-introduction', 'the player guide to competitions')}.`,
      '<h3>Related articles</h3>',
      ul([
        pa('creating-your-first-competition', 'Creating Your First Competition: the Six-Step Studio'),
        pa('competition-invite-links', 'Creating and Sharing Competition Invite Links'),
        pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity'),
        pa('hosting-troubleshooting', 'Troubleshooting Competition Creation and Invitations'),
        u('joining-a-competition', 'How players join a competition'),
      ]),
      '<h3>FAQ</h3>',
      faq('Does hosting cost anything?', 'There is no charge to host a game in this version.'),
      faq('Can players who are not on Ezana join?', 'Yes. They can create a free competition account from your game page.'),
    ]),
  },

  'getting-hosting-access': {
    title: 'Getting Competition Hosting Access',
    category: PCAT,
    keywords: ['hosting permission', 'partner invite', 'invite link', 'can host', 'hosting not turned on'],
    content: wrap([
      'Hosting is turned on for a partner account by Ezana. Ezana&rsquo;s servers check it on every hosting action, so it cannot be switched on from the browser. There are two ways to get it.',
      '<h3>Option 1: a private partner invite</h3>',
      'Ezana can send you a private link that sets up a partner account with hosting already on. The link works once and expires after 14 days.',
      ol([
        'Open the link. The page shows your name and the email it was made for.',
        'If you are <strong>new to Ezana</strong>, choose a password (at least 8 characters with upper and lower case, a number and a symbol) and type it again.',
        'If you <strong>already have an Ezana account</strong> with that email, the page asks you to sign in first. Select <strong>Sign in to continue</strong>; you come straight back to the invite. This protects your account: an invite never upgrades an account you are not signed in to.',
        'Tick <strong>I am 18 or older</strong> and <strong>I accept the terms of service</strong>, then select <strong>Create my partner account</strong>.',
        'You go to the Ezana Partner Launch tour. The first time your account signs in, Ezana emails a six-digit sign-in code to confirm the address.',
      ]),
      `<h3>Option 2: you are already a partner</h3>`,
      `If you became a partner through the ${pa('becoming-a-partner', 'partner application')}, ask Ezana at partners@ezana.world to turn hosting on.`,
      `Once hosting is on, ${pa('creating-your-first-competition', 'create your first competition')} straight from Competitions.`,
      '<h3>How to check that it worked</h3>',
      'Open <strong>Competitions</strong> in the partner navigation. With hosting on, you see <strong>Create a competition</strong>. Without it, the page says hosting is not turned on for your partner account.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;This invite link has expired or was already used.&rdquo;</strong> If you already finished setting up, sign in to the partner area. Otherwise ask Ezana for a new link.',
        '<strong>&ldquo;Could not finish setting up the account.&rdquo;</strong> Nothing was changed and the link still works. Open it again and retry; if it repeats, contact support with the time it happened.',
        '<strong>&ldquo;Your partner account does not have hosting turned on.&rdquo;</strong> Ask Ezana to turn hosting on for your account.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('hosting-competitions-introduction', 'Introduction to Hosting Competitions on Ezana'),
        pa('creating-your-first-competition', 'Creating Your First Competition'),
        pa('partner-account-access-issues', 'Partner Account Access Issues'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I replay the Partner Launch tour?', 'Yes. Open Competitions and select Replay the tour.'),
      faq('Does hosting give me admin access?', 'No. You can manage only games you own or co-host.'),
    ]),
  },

  'creating-your-first-competition': {
    title: 'Creating Your First Competition: the Six-Step Studio',
    category: PCAT,
    keywords: ['create competition', 'studio', 'new game', 'draft', 'publish', 'six steps'],
    content: wrap([
      'The creation studio walks through six steps: Basics, Dates, Cash and securities, Trading rules, Joining, and Review. You can move between steps freely, save a draft at any point, and publish from Review. Ezana&rsquo;s server re-checks every setting when you save, so a game can never be saved with impossible rules.',
      '<h3>Before you begin</h3>',
      ul([
        `Hosting is on for your partner account. See ${pa('getting-hosting-access', 'Getting Competition Hosting Access')}.`,
        'Know roughly when you want registration and trading to run, and how many players to expect.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open <strong>Competitions</strong> in the partner navigation and select <strong>Create a competition</strong>.',
        '<strong>Basics:</strong> enter a game name (at least 3 characters), an optional group type (class, club, community, friends, council), a description shown on the game page and in the directory, up to five tags, an optional banner image link starting with https://, and an expected player count.',
        `<strong>Dates:</strong> set when registration opens and closes, and when trading starts and ends, in your time zone. Optionally turn on a practice period. See ${pa('competition-dates', 'Configuring Registration and Trading Dates')}.`,
        `<strong>Cash and securities:</strong> pick a preset, set starting cash, the minimum price to buy, fractional shares, and whether limit and stop orders are allowed. See ${pa('competition-presets', 'Choosing a Competition Preset')}.`,
        `<strong>Trading rules:</strong> short selling, margin, day trading, max trades per day, commission, position limit and portfolio resets. See ${pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules')}.`,
        `<strong>Joining:</strong> choose open, request to join, invite link only or password; public or unlisted; an optional player cap; and the minimum trades to be ranked. See ${pa('competition-joining-and-privacy', 'Public, Unlisted and Private Competitions')}.`,
        '<strong>Review:</strong> read the plain-language rule list players will see. Select <strong>Save draft</strong> to keep working later, or <strong>Publish</strong> to open the game on your dates.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'After saving or publishing you land in the game&rsquo;s host console.',
        'A new, unsaved game keeps a draft in your browser (never the password) so you can come back to it.',
        'If a field needs fixing, the studio jumps to that step and highlights it.',
      ]),
      '<h3>After publishing</h3>',
      ol([
        `Create invite links if you need them: ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}. Invite links are created in the host console, not in the studio.`,
        'Share the game link from the console&rsquo;s Overview tab.',
        `Approve players as they ask to join: ${pa('managing-competition-participants', 'Approving and Managing Participants')}.`,
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Check the highlighted fields.&rdquo;</strong> The studio has moved to the step with the problem. Fix the highlighted field and save again.',
        '<strong>&ldquo;Set the trading start and trading end before publishing.&rdquo;</strong> Add both trading dates on the Dates step, then publish.',
        '<strong>&ldquo;Trading must end in the future.&rdquo;</strong> Move the trading end date later.',
        '<strong>Publish is greyed out.</strong> Publishing is on the Review step: go to step 6.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('competition-presets', 'Choosing a Competition Preset'),
        pa('competition-dates', 'Configuring Registration and Trading Dates'),
        pa('using-the-host-console', 'Using the Competition Host Console'),
        pa('editing-rules-and-announcements', 'Editing Rules After Publishing'),
        pa('hosting-troubleshooting', 'Troubleshooting Competition Creation and Invitations'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I edit a draft?', 'Yes. Open it from Competitions and select Edit settings. Everything stays editable until trading starts.'),
      faq('Can players see a draft?', 'No. A draft game page answers Game not found to everyone except its hosts.'),
    ]),
  },

  'competition-presets': {
    title: 'Choosing a Competition Preset',
    category: PCAT,
    keywords: ['preset', 'casual', 'classroom', 'strict', 'default rules'],
    content: wrap([
      `Presets fill in the trading rules in one click on the Cash and securities step of the ${pa('creating-your-first-competition', 'creation studio')}. Choose the closest one, then change anything you like; changing a rule simply leaves the preset unselected. Every rule a preset sets is explained in ${pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules')}.`,
      '<h3>The three presets</h3>',
      ul([
        `<strong>Casual:</strong> ${PRESETS.casual.hint} Shorting ${onOff(C.shortSelling)}, margin ${onOff(C.margin)}, commission ${C.commissionValue ? usd(C.commissionValue) : 'none'}, ${C.maxResets} portfolio reset, day trading ${onOff(C.dayTrading)}.`,
        `<strong>Classroom:</strong> ${PRESETS.classroom.hint} Commission ${usd(CL.commissionValue)} a trade, position limit ${CL.positionLimitPct}%, day trading ${onOff(CL.dayTrading)}, shorting ${onOff(CL.shortSelling)}, margin ${onOff(CL.margin)}.`,
        `<strong>Strict:</strong> ${PRESETS.strict.hint} Shorting ${onOff(ST.shortSelling)}, margin ${onOff(ST.margin)}, commission ${usd(ST.commissionValue)}, position limit ${ST.positionLimitPct}%.`,
      ]),
      `All three start players with ${usd(RULE_DEFAULTS.startingCash)} unless you change it, and allow US stocks and ETFs only.`,
      '<h3>Step-by-step</h3>',
      ol([
        'In the studio, go to <strong>Cash and securities</strong>.',
        'Under <strong>Start from a preset</strong>, select Casual, Classroom or Strict.',
        'Adjust any rule on this step or on Trading rules.',
        'Check the result on <strong>Review</strong>.',
      ]),
      'You can also open the studio straight on the Casual preset from the end of the Partner Launch tour.',
      '<h3>Related articles</h3>',
      ul([
        pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules'),
        pa('creating-your-first-competition', 'Creating Your First Competition'),
        u('competition-trading-rules', 'How players see the rules'),
      ]),
      '<h3>FAQ</h3>',
      faq('Which preset should a first game use?', 'Casual: it has the fewest rules to explain. Classroom suits courses that want realistic costs.'),
    ]),
  },

  'competition-dates': {
    title: 'Configuring Registration and Trading Dates',
    category: PCAT,
    keywords: ['registration dates', 'trading dates', 'practice period', 'extend end date', 'time zone'],
    content: wrap([
      'A game has two windows: registration, when players can join, and trading, when they can trade. You set both on the Dates step. Times are entered in your own time zone; markets trade 9:30 a.m. to 4 p.m. New York time on market days.',
      `Dates sit on step 2 of the ${pa('creating-your-first-competition', 'creation studio')}. Registration is when your ${pa('competition-joining-and-privacy', 'join settings')} apply.`,
      '<h3>The rules the studio checks</h3>',
      ul([
        'Registration must open before trading starts.',
        'Registration must close after it opens, and before trading ends.',
        'Trading must end after it starts, and in the future when you publish.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open the studio and go to <strong>Dates</strong>.',
        'Set <strong>Registration opens</strong> and <strong>Registration closes</strong>.',
        'Set <strong>Trading starts</strong> and <strong>Trading ends</strong>.',
        'Optionally turn on <strong>Practice period</strong>: players can trade from registration, and every portfolio is reset when trading starts.',
        'Save.',
      ]),
      '<h3>Changing dates later</h3>',
      ul([
        'Before trading starts, every date can change.',
        'Once trading starts, the registration-open and trading-start dates are fixed, but you can extend the registration close and the trading end.',
        `Every change is versioned and announced to players. See ${pa('editing-rules-and-announcements', 'Editing Rules After Publishing')}.`,
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Registration must open before trading starts.&rdquo;</strong> Move the registration open earlier, or trading start later.',
        '<strong>&ldquo;Registration must close before trading ends.&rdquo;</strong> Bring the registration close forward.',
        '<strong>&ldquo;Trading must end after it starts.&rdquo;</strong> Move the trading end later.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('creating-your-first-competition', 'Creating Your First Competition'),
        pa('ending-and-exporting-competitions', 'Ending, Cancelling and Exporting a Competition'),
        u('competition-resets-and-practice', 'How practice periods work for players'),
      ]),
      '<h3>FAQ</h3>',
      faq('What happens on a market holiday?', 'Trading follows the New York Stock Exchange calendar, so no orders fill on holidays and early closes end the day early.'),
    ]),
  },

  'competition-cash-securities-and-rules': {
    title: 'Starting Cash, Securities and Trading Rules',
    category: PCAT,
    keywords: ['starting cash', 'securities', 'short selling', 'margin', 'commission', 'position limit', 'resets', 'fractional shares'],
    content: wrap([
      `Steps 3 and 4 of the ${pa('creating-your-first-competition', 'creation studio')} decide how trading works. Start from a ${pa('competition-presets', 'preset')} to fill them in quickly. Settings Ezana does not support yet are shown switched off with the reason, and the server forces them off whatever a browser sends.`,
      '<h3>Step 3: Cash and securities</h3>',
      ul([
        '<strong>Starting cash:</strong> $1,000 to $10,000,000, the same for every player.',
        '<strong>Securities:</strong> US stocks and ETFs (on). US mutual funds, US OTC and Toronto stocks are shown off: not available yet.',
        `<strong>Minimum price to buy:</strong> default ${usd(RULE_DEFAULTS.minBuyPrice)}.`,
        '<strong>Fractional shares:</strong> on or off.',
        '<strong>Limit and stop orders:</strong> allow either or both. Market orders are always allowed.',
      ]),
      '<h3>Step 4: Trading rules</h3>',
      ul([
        `<strong>Short selling:</strong> with a minimum price to short (default ${usd(RULE_DEFAULTS.minShortPrice)}), collateral as a percentage of the short value (100% to 300%, default ${RULE_DEFAULTS.shortCollateralPct}%), and an optional yearly borrow fee charged daily.`,
        `<strong>Margin:</strong> borrow up to a share of starting cash (default ${RULE_DEFAULTS.marginBorrowPct}%), yearly interest charged daily on negative cash (default ${RULE_DEFAULTS.marginRatePct}%), and a margin-call level (default ${RULE_DEFAULTS.marginCallPct}% equity) below which players cannot open new positions.`,
        '<strong>Day trading:</strong> when off, a position bought today cannot be sold today.',
        '<strong>Max trades per day:</strong> optional, 1 to 500.',
        '<strong>Commission:</strong> flat dollars per trade or a percentage of the trade value; zero is allowed.',
        '<strong>Position limit:</strong> the most of a portfolio one stock may be, 1% to 100%.',
        '<strong>Sector cap</strong> and <strong>Minimum holdings:</strong> shown off, planned.',
        '<strong>Portfolio resets:</strong> on or off, resets per player, and an optional last reset date.',
      ]),
      '<h3>What locks when trading starts</h3>',
      'Settings that change results lock at the trading start: starting cash, securities, minimum prices, fractional shares, short selling and its collateral, margin and its levels, commissions, position limit, day trading and trade caps, among others. The studio greys them out, and the server refuses changes to them.',
      '<h3>Related articles</h3>',
      ul([
        pa('competition-presets', 'Choosing a Competition Preset'),
        pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity'),
        u('competition-trading-rules', 'How players see these rules'),
        u('placing-competition-trades', 'The messages players see when a rule refuses an order'),
      ]),
      '<h3>FAQ</h3>',
      faq('Why are mutual funds off?', 'Mutual funds price once a day, which needs a different fill model than Ezana runs today.'),
      faq('Is margin interest real money?', 'No. It is virtual, taken from the player&rsquo;s virtual cash.'),
    ]),
  },

  'competition-joining-and-privacy': {
    title: 'Public, Unlisted and Private Competitions',
    category: PCAT,
    keywords: ['join mode', 'public', 'unlisted', 'password', 'request to join', 'invite only', 'player cap'],
    content: wrap([
      'Two independent settings on the Joining step decide who finds your game and who can get in.',
      '<h3>Listing</h3>',
      ul([
        '<strong>Public:</strong> listed in the game directory at ezana.world/c; anyone can see its standings.',
        '<strong>Unlisted:</strong> only people with the link can find it, and only players and hosts can see standings.',
      ]),
      '<h3>How players join</h3>',
      ul([
        '<strong>Open:</strong> anyone with the link joins instantly.',
        `<strong>Request to join:</strong> you approve each player. See ${pa('managing-competition-participants', 'Approving and Managing Participants')}.`,
        `<strong>Invite link only:</strong> players need one of your invite links. See ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        '<strong>Password:</strong> 6 to 64 characters, stored only as a secure hash. When editing, leave it empty to keep the current password.',
      ]),
      '<h3>Other settings</h3>',
      ul([
        '<strong>Player cap:</strong> optional, 2 to 10,000. You cannot lower it below the number of players already in.',
        '<strong>Minimum trades to be ranked:</strong> 0 to 100. Players below it show as unranked.',
      ]),
      'Every player confirms their email before joining, and joining attempts are rate-limited, which also limits password guessing.',
      '<h3>Step-by-step: choose who can join</h3>',
      ol([
        'Open the studio (new game, or <strong>Edit settings</strong> on a draft) and go to <strong>Joining</strong>.',
        'Under <strong>How players join</strong>, pick Open, Request to join, Invite link only or Password. For Password, type a password of 6 to 64 characters.',
        'Under <strong>Listing</strong>, pick Public or Unlisted.',
        'Optionally set a <strong>Player cap</strong> and <strong>Minimum trades to be ranked</strong>.',
        'Check the summary on <strong>Review</strong> and save.',
      ]),
      '<h3>Examples of common set-ups</h3>',
      ul([
        `<strong>A university class:</strong> Unlisted, Invite link only, one auto-approving ${pa('competition-invite-links', 'invite link')} per section, a cap at the class size.`,
        '<strong>A public club challenge:</strong> Public, Request to join, so you can check each entrant.',
        '<strong>Friends:</strong> Unlisted, Password, shared in your group chat.',
      ]),
      '<h3>Related articles</h3>',
      ul([
        pa('competition-invite-links', 'Creating and Sharing Competition Invite Links'),
        pa('managing-competition-participants', 'Approving and Managing Participants'),
        u('joining-a-competition', 'What players see when they join'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I combine a password with invite links?', 'Yes. Players with an invite link do not need the password.'),
      faq('Can I see the trades of players in a public game?', 'You can see every trade in every game you host, whatever the join mode.'),
    ]),
  },

  'competition-invite-links': {
    title: 'Creating and Sharing Competition Invite Links',
    category: PCAT,
    keywords: ['invite link', 'invitation', 'share link', 'revoke invite', 'auto approve', 'lost link'],
    content: wrap([
      'Invite links let specific people join, even when the game is invite link only. You can make several, for example one per class section, each with its own label, use limit, expiry and approval setting. Links are created in the host console after the game is saved; the studio&rsquo;s Joining step only chooses the join mode.',
      '<h3>Before you begin</h3>',
      ul([
        'Save the game (a draft is fine) so it has a host console.',
        'Players can only use a link once the game is published and registration is open: before publishing, the game page is hidden.',
      ]),
      '<h3>Step-by-step: create a link</h3>',
      ol([
        'Open <strong>Competitions</strong>, select the game, then the <strong>Invites</strong> tab.',
        'Optionally enter a <strong>Label</strong> for yourself, a <strong>Max uses</strong> (1 to 10,000) and an expiry in days (1 to 365).',
        'Leave <strong>Approve players who use this link automatically</strong> ticked to let them in at once, or untick it to approve each one yourself.',
        'Select <strong>Create invite link</strong>.',
        'Copy the link shown in the green message. <strong>It is shown only once</strong>; Ezana keeps only a secure hash of it.',
      ]),
      '<h3>What players see</h3>',
      `The link opens your game page with the invite attached. Players sign in or create an account, confirm their email and join, without a password. See ${u('joining-with-an-invite-link', 'Joining Through a Private Invite Link')}.`,
      `Who a link lets in depends on your ${pa('competition-joining-and-privacy', 'join settings')}; players waiting for approval appear under ${pa('managing-competition-participants', 'Players')}.`,
      '<h3>Managing links</h3>',
      ul([
        'The Invites table shows each link&rsquo;s label, uses, expiry, approval setting and status.',
        'Select <strong>Revoke</strong> to stop a link working at once. Players who already joined stay in.',
        '<strong>Lost a link?</strong> It cannot be shown again. Revoke it and create a new one.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Uses must be a whole number from 1 to 10,000.&rdquo;</strong> Enter a whole number in that range, or leave it empty.',
        '<strong>&ldquo;Expiry is 1 to 365 days.&rdquo;</strong> Enter a number of days in that range, or leave it empty for no expiry.',
        '<strong>A player says the link does not work.</strong> Check its status, uses and expiry in the Invites table, and that registration is open. Create a fresh link if needed.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('competition-joining-and-privacy', 'Public, Unlisted and Private Competitions'),
        pa('managing-competition-participants', 'Approving and Managing Participants'),
        u('joining-with-an-invite-link', 'Joining Through a Private Invite Link (player guide)'),
      ]),
      '<h3>FAQ</h3>',
      faq('Are invite links emailed to players?', 'No. You share them yourself. Email invitations are planned.'),
    ]),
  },

  'managing-competition-participants': {
    title: 'Approving and Managing Participants',
    category: PCAT,
    keywords: ['approve players', 'decline', 'remove player', 'pending', 'participants'],
    content: wrap([
      'The <strong>Players</strong> tab of the host console lists everyone who has joined or asked to join, with their leaderboard name, email, status and join date. A number beside the tab shows how many are waiting.',
      '<h3>Approve or decline</h3>',
      ol([
        'Open the game in <strong>Competitions</strong> and select <strong>Players</strong>.',
        'Use <strong>Show</strong> to filter to Waiting.',
        'Select <strong>Approve</strong> on a row, or tick several rows and select <strong>Approve selected</strong> or <strong>Decline selected</strong>.',
      ]),
      `An approved player&rsquo;s game account opens with the starting cash, and they can trade once trading starts. A message confirms how many players were updated. To skip approvals for a group, give them an ${pa('competition-invite-links', 'invite link that approves automatically')}.`,
      `Need to talk to everyone after approving? Post on the ${pa('editing-rules-and-announcements', 'Messages tab')}.`,
      '<h3>Remove a player</h3>',
      ol([
        'Find the approved player and select <strong>Remove</strong>.',
        'Enter a reason (required, up to 300 characters) and select <strong>Remove player</strong>.',
      ]),
      'Their open orders are cancelled and they leave the standings. Their trades stay on record, and the reason is written to the game&rsquo;s audit log.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Give a reason for removing a player.&rdquo;</strong> Type a short reason in the dialog.',
        '<strong>&ldquo;Choose players and an action.&rdquo;</strong> Tick at least one waiting player before using the bulk buttons.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('using-the-host-console', 'Using the Competition Host Console'),
        pa('competition-invite-links', 'Creating and Sharing Competition Invite Links'),
        u('joining-a-competition', 'What players see while they wait'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can a removed player rejoin?', 'No. A removed or declined player sees You cannot join this game.'),
    ]),
  },

  'using-the-host-console': {
    title: 'Using the Competition Host Console',
    category: PCAT,
    keywords: ['host console', 'activity', 'flags', 'rejected orders', 'audit log', 'monitor'],
    content: wrap([
      'The host console is your control room for one game. Open it from <strong>Competitions</strong> by selecting the game. The header shows the phase, dates and rules version, with links to the game page and to edit settings; the strip below shows players, waiting, trades, starting cash and integrity flags.',
      '<h3>The tabs</h3>',
      ul([
        '<strong>Overview:</strong> the game link to share, its listing, the main rules and the top of the standings.',
        `<strong>Players:</strong> approve, decline and remove. See ${pa('managing-competition-participants', 'Approving and Managing Participants')}.`,
        `<strong>Invites:</strong> create and revoke invite links. See ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        '<strong>Rules and history:</strong> the current rules and every rules version with its change note.',
        '<strong>Activity:</strong> integrity flags, recent trades, rejected orders with their reason, and the audit log of host actions.',
        '<strong>Standings:</strong> the live leaderboard.',
        `<strong>Messages:</strong> post announcements and reminders. See ${pa('editing-rules-and-announcements', 'Sending Announcements')}.`,
        `<strong>Reports:</strong> CSV downloads. See ${pa('ending-and-exporting-competitions', 'Exporting a Competition')}.`,
        `<strong>Co-hosts:</strong> see ${pa('competition-co-hosts', 'Managing Competition Co-Hosts')}.`,
      ]),
      '<h3>Step-by-step: a daily routine while the game runs</h3>',
      ol([
        'Open <strong>Competitions</strong> and select the game. Check the <strong>Waiting</strong> count in the strip.',
        'On <strong>Players</strong>, approve or decline anyone waiting.',
        'On <strong>Activity</strong>, look at new integrity flags and rejected orders; repeated rejections often mean a rule needs explaining.',
        'If something needs explaining, post it on <strong>Messages</strong>.',
        'Glance at <strong>Standings</strong> to follow the game.',
      ]),
      '<h3>Understanding integrity flags</h3>',
      'The console flags pairs of players who keep trading the same stocks in the same direction at nearly the same time, which can mean shared accounts or coordination. A flag is a prompt to look, not proof; you decide what to do.',
      '<h3>Related articles</h3>',
      ul([
        pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity'),
        pa('managing-competition-participants', 'Approving and Managing Participants'),
        pa('ending-and-exporting-competitions', 'Ending, Cancelling and Exporting a Competition'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I undo a player&rsquo;s trade?', 'No. Trades are permanent records; hosts cannot edit them.'),
    ]),
  },

  'editing-rules-and-announcements': {
    title: 'Editing Rules After Publishing and Sending Announcements',
    category: PCAT,
    keywords: ['edit rules', 'rules version', 'announcement', 'reminder', 'change note', 'extend game'],
    content: wrap([
      `You can keep editing a published game, within limits that protect fairness, and talk to your players through announcements on the game page. Which settings lock at the trading start is listed in ${pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules')}, and date changes are covered in ${pa('competition-dates', 'Configuring Registration and Trading Dates')}.`,
      '<h3>Edit a published game</h3>',
      ol([
        'In the host console, select <strong>Edit settings</strong>.',
        'Change what you need. After trading starts, results-changing settings are greyed out.',
        'On <strong>Review</strong>, add an optional <strong>Change note for players</strong>.',
        'Select <strong>Save changes</strong>.',
      ]),
      'Each saved change creates a new rules version, listed under <strong>Rules and history</strong>. When trading rules change, an announcement is posted for players automatically with your change note.',
      '<h3>Send an announcement</h3>',
      ol([
        'Open the <strong>Messages</strong> tab.',
        'Choose <strong>Announcement</strong> or <strong>Reminder</strong>.',
        'Write your message (up to 4,000 characters) and select <strong>Post</strong>.',
      ]),
      'Posts appear on the game page under <strong>Announcements</strong>. Email delivery is planned, so tell players to check the page.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;These settings are locked while the game runs, because changing them would change results.&rdquo;</strong> That setting cannot change after the trading start. Explain the situation to players with an announcement instead.',
        '<strong>&ldquo;This game is over and can no longer be edited.&rdquo;</strong> Ended, finalized and cancelled games are read-only.',
        '<strong>&ldquo;Write the announcement first.&rdquo;</strong> Type a message before posting.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('competition-cash-securities-and-rules', 'What locks when trading starts'),
        pa('competition-dates', 'Configuring Registration and Trading Dates'),
        pa('using-the-host-console', 'Using the Competition Host Console'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I extend a game that is running?', 'Yes. Move the trading end later on the Dates step and save.'),
    ]),
  },

  'competition-co-hosts': {
    title: 'Managing Competition Co-Hosts',
    category: PCAT,
    keywords: ['co-host', 'cohost', 'teaching assistant', 'add host'],
    content: wrap([
      `A co-host helps you run one game, for example a teaching assistant. A co-host must be an Ezana partner with hosting turned on; see ${pa('getting-hosting-access', 'Getting Competition Hosting Access')}. Co-hosts work in the same ${pa('using-the-host-console', 'host console')} as you.`,
      '<h3>What co-hosts can do</h3>',
      ul([
        '<strong>Can:</strong> edit settings, publish, manage players and invite links, post messages, and download reports, for this game only.',
        '<strong>Cannot:</strong> add other co-hosts, end trading early or cancel the game. Only the owner can.',
      ]),
      '<h3>Add a co-host</h3>',
      ol([
        'Open the host console and select <strong>Co-hosts</strong>.',
        'Enter the partner&rsquo;s email and select <strong>Add co-host</strong>.',
        'The game appears in their Competitions list, marked co-host.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;No partner with hosting found for that email.&rdquo;</strong> The person needs a partner account with hosting on, under that exact email. Ask Ezana to set it up first.',
        '<strong>&ldquo;Only the game owner can add co-hosts.&rdquo;</strong> Ask the owner to add them.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('getting-hosting-access', 'Getting Competition Hosting Access'),
        pa('using-the-host-console', 'Using the Competition Host Console'),
      ]),
      '<h3>FAQ</h3>',
      faq('Can I remove a co-host?', 'Not from the console in this version. Contact partners@ezana.world.'),
    ]),
  },

  'ending-and-exporting-competitions': {
    title: 'Ending, Cancelling and Exporting a Competition',
    category: PCAT,
    keywords: ['end game', 'cancel game', 'final results', 'export csv', 'finalize', 'download standings'],
    content: wrap([
      `A game ends on its own at the trading end date, which you can extend while it runs (see ${pa('competition-dates', 'Configuring Registration and Trading Dates')}). You can also end trading early or cancel the game, and download results at any time. How the final ranking is decided is explained in ${pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity')}.`,
      '<h3>How a game finishes on its own</h3>',
      ol([
        'At the trading end, the game moves to <em>Ended, final standings pending</em>, and open orders expire.',
        'After the market close, Ezana takes the last valuation of every account.',
        'The final standings are written once, and the game shows <strong>Final results</strong>.',
      ]),
      '<h3>End trading early (owner only)</h3>',
      ol([
        'In the host console header, select <strong>End trading now</strong> (shown while trading runs).',
        'Confirm. Open orders expire, players see that you ended trading early, and final standings follow at the next close.',
      ]),
      '<h3>Cancel a game (owner only)</h3>',
      ol(['Select <strong>Cancel game</strong> and confirm.', 'Players are told the game was cancelled, and open orders expire.']),
      'Ending and cancelling cannot be undone.',
      '<h3>Export results</h3>',
      ol([
        'Open the <strong>Reports</strong> tab.',
        'Download <strong>Standings</strong>, <strong>Players</strong> or <strong>All trades</strong> as CSV files.',
      ]),
      'Files are built from the permanent trade and cash records, so they match what players saw.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Only a running game can be ended early.&rdquo;</strong> End trading is only available during trading. Before it, edit the dates or cancel instead.',
        '<strong>&ldquo;Only the game owner can end or cancel this game.&rdquo;</strong> Ask the game owner.',
        '<strong>&ldquo;This game is already over.&rdquo;</strong> It is finalized or cancelled already.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity'),
        pa('using-the-host-console', 'Using the Competition Host Console'),
        u('competition-standings', 'How players see final results'),
      ]),
      '<h3>FAQ</h3>',
      faq('How long until final results appear?', 'They are written after the market close following the end, once the last valuations are in.'),
    ]),
  },

  'competition-integrity-and-standings': {
    title: 'Standings, Fairness and Competition Integrity',
    category: PCAT,
    keywords: ['fairness', 'integrity', 'tie break', 'drawdown', 'ledger', 'reproducible', 'server price'],
    content: wrap([
      `This explains how Ezana keeps a game fair and its results checkable, so you can answer players&rsquo; questions. Players see the same ranking rules in ${u('competition-standings', 'their standings guide')}, and you can watch for problems in the ${pa('using-the-host-console', 'host console')}&rsquo;s Activity tab.`,
      '<h3>How players are ranked</h3>',
      ol([
        'Higher total return on starting cash.',
        `Tie: lower maximum drawdown, only when both players have at least ${MIN_DRAWDOWN_DAYS} days of valuations.`,
        'Still tied: fewer trades.',
        'Still level: the rank is shared.',
      ]),
      'Players below your minimum trades are unranked. The same rules are published on every game page.',
      '<h3>What keeps it fair</h3>',
      ul([
        '<strong>Server prices:</strong> every fill uses a price Ezana fetches on its server. A browser can never send an executable price, and quotes older than 20 minutes are refused.',
        '<strong>Permanent records:</strong> fills and cash entries cannot be edited or deleted. A reset is written as a new entry that records what was given up; nothing is erased.',
        '<strong>Safe cash handling:</strong> each order runs in a single database transaction that locks the account, and a repeated request returns the first result instead of filling twice.',
        '<strong>Versioned rules:</strong> every rules change is a new version, and each order records the version it ran under. Results-changing rules lock at the start.',
        '<strong>Checkable results:</strong> each daily valuation stores the positions and prices used. Ezana checks every account&rsquo;s cash against its records daily and logs any mismatch for review.',
        '<strong>No host overrides:</strong> hosts cannot change balances, trades or scores.',
      ]),
      'These protections reduce mistakes and make disputes checkable; they are not a guarantee against every form of misconduct, which is why the console shows integrity flags.',
      '<h3>Related articles</h3>',
      ul([
        pa('using-the-host-console', 'Using the Competition Host Console'),
        pa('ending-and-exporting-competitions', 'Ending, Cancelling and Exporting a Competition'),
        u('competition-standings', 'Competition Standings (player guide)'),
      ]),
      '<h3>FAQ</h3>',
      faq('Are games rated?', 'No. Host-run games never change Elo ratings, and carry no prizes.'),
    ]),
  },

  'hosting-troubleshooting': {
    title: 'Troubleshooting Competition Creation and Invitations',
    category: PCAT,
    keywords: ['hosting problem', 'cannot create game', 'invite not working', 'publish error', 'not enabled'],
    content: wrap([
      'Find the message you saw below. Messages are quoted exactly as Ezana shows them.',
      '<h3>Troubleshooting: access</h3>',
      ul([
        '<strong>&ldquo;Your partner account does not have hosting turned on.&rdquo;</strong> Ask Ezana at partners@ezana.world to turn hosting on.',
        '<strong>&ldquo;Partners only.&rdquo;</strong> Sign in with your partner account.',
        '<strong>&ldquo;Game not found.&rdquo;</strong> in the console: you are not the owner or a co-host of that game, or the link is wrong. Open it from your Competitions list.',
      ]),
      '<h3>Troubleshooting: creating and publishing</h3>',
      ul([
        '<strong>&ldquo;Give the game a name of at least 3 characters.&rdquo;</strong> Lengthen the name on Basics.',
        '<strong>&ldquo;Use a full https:// image link.&rdquo;</strong> Paste a banner link that starts with https://, or clear it.',
        '<strong>&ldquo;A player cap is between 2 and 10,000.&rdquo;</strong> Enter a cap in that range or leave it empty.',
        '<strong>&ldquo;Set a password for a password game.&rdquo;</strong> or <strong>&ldquo;A game password is 6 to 64 characters.&rdquo;</strong> Enter a password on Joining.',
        '<strong>&ldquo;Only a draft can be published.&rdquo;</strong> The game is already published.',
        `<strong>Date errors.</strong> See ${pa('competition-dates', 'Configuring Registration and Trading Dates')}.`,
        '<strong>&ldquo;The cap can&rsquo;t be below the N players already in the game.&rdquo;</strong> Raise the cap to at least the current player count.',
      ]),
      '<h3>Troubleshooting: invitations</h3>',
      ul([
        `<strong>A player cannot use an invite.</strong> Check the link&rsquo;s status, uses and expiry in Invites, that the game is published, and that registration is open. See ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        '<strong>I lost an invite link.</strong> Revoke it and create a new one; links are shown once.',
        '<strong>&ldquo;Invite not found.&rdquo;</strong> The link was already removed. Refresh the Invites tab.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('creating-your-first-competition', 'Creating Your First Competition'),
        pa('getting-hosting-access', 'Getting Competition Hosting Access'),
        u('competition-troubleshooting', 'Player troubleshooting, to help your players'),
      ]),
      '<h3>FAQ</h3>',
      faq('Where can players get help?', `Point them to ${u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems')}.`),
    ]),
  },
};
