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
const usd = (n) =>
  `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;

const STUCK_USER =
  '<p><strong>Still stuck?</strong> Use <strong>Still have questions? Contact support</strong> at the bottom of this article. Include the game&rsquo;s name or link, the exact message you saw, and when it happened. Never send a password or a verification code.</p>';
const STUCK_PARTNER =
  '<p><strong>Still stuck?</strong> Email <a href="mailto:partners@ezana.world">partners@ezana.world</a> from your partner account&rsquo;s address with the game&rsquo;s name, the exact message you saw and when it happened, or use Contact support at the bottom of this article.</p>';

const C = PRESETS.casual.rules;
const CL = PRESETS.classroom.rules;
const ST = PRESETS.strict.rules;
const SD = PRESETS.standard.rules;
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
    {
      title: 'Competition Standings and How Rankings Are Calculated',
      slug: 'competition-standings',
    },
    { title: 'Portfolio Resets and Practice Periods', slug: 'competition-resets-and-practice' },
    {
      title: 'Fixing Competition Registration and Trading Problems',
      slug: 'competition-troubleshooting',
    },
  ],
};

export const COMPETITION_USER_ARTICLES = {
  'competitions-introduction': {
    title: 'Introduction to Ezana Stock Market Competitions',
    category: UCAT,
    keywords: [
      'stock market game',
      'competition',
      'contest',
      'virtual trading',
      'host',
      'class',
      'club',
    ],
    content: wrap([
      'An Ezana stock market competition is a game run by a host, usually a teacher, a club or a community leader with an Ezana partner account. Every player starts with the same amount of virtual cash, trades real US stocks and ETFs at delayed market prices, and is ranked on a shared leaderboard. Nothing you do in a game touches real money.',
      `Each game is separate. Your cash, holdings and trade history in one game have nothing to do with another game, or with your ${u('paper-trading', 'mock portfolio')}. The host sets the rules: starting cash, which orders are allowed, whether shorting or margin is on, commissions, and more. The rules are published on the game page before you join.`,
      'Host-run games are <strong>unrated</strong>: they do not change any Elo or skill rating, and in this version they carry <strong>no prizes</strong>. The point is to practise and to compete with people you know.',
      '<h3>What a game looks like</h3>',
      ul([
        '<strong>Game page:</strong> every game has its own page at <code>ezana.world/c/</code> followed by the game&rsquo;s name. It shows the host, starting cash, player count, dates, rules and announcements.',
        '<strong>Phases:</strong> a game moves from <em>Registration opens soon</em> to <em>Registration open</em>, optionally <em>Practice trading</em>, then <em>Trading</em>, <em>Ended, final standings pending</em> and <em>Final results</em>. A host can also cancel a game.',
        '<strong>Your workspace:</strong> once you are in, the competition page becomes your workspace: <strong>Portfolio</strong> (value, holdings, orders and the order ticket), <strong>Standings</strong>, <strong>Announcements</strong> and <strong>Rules</strong>.',
        '<strong>Standings:</strong> players are ranked by total return on starting cash, with published tie rules.',
      ]),
      '<h3>Before you begin</h3>',
      ul([
        'You need to be 18 or older.',
        'You need an email address you can open. If you have no Ezana account, you create one on the competition page itself. See ' +
          u('competition-only-accounts', 'Competition-Only Accounts and Platform Access') +
          '.',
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
      faq(
        'Is this real money?',
        'No. Every game uses virtual cash. Prices come from real US markets, delayed, but no real orders are placed.',
      ),
      faq(
        'Can I win a prize?',
        'Not in this version. Host-run games are unrated and carry no prizes.',
      ),
      faq(
        'Can I be in more than one game?',
        'Yes. Each game you join has its own separate account, cash and standings.',
      ),
    ]),
  },

  'joining-a-competition': {
    title: 'How to Join a Stock Market Competition',
    category: UCAT,
    keywords: [
      'join game',
      'register',
      'sign up',
      'leaderboard name',
      'request to join',
      'game password',
    ],
    content: wrap([
      'Joining takes about a minute: open the competition page, fill in one form, and type the six-digit code we email you. How you get in depends on how the host set up access.',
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
        'Registration must be open. The competition page shows the dates.',
        'You must be 18 or older.',
        'Have an email address you can open: joining requires a confirmed email.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open the link from the host, or go to <strong>ezana.world/c</strong> and choose a competition from the list, then select <strong>Join competition</strong>.',
        '<strong>New to Ezana?</strong> Enter your name, email and a password (at least 8 characters with upper and lower case, a number and a symbol). Choose a <strong>leaderboard name</strong> of 2 to 30 characters, which is what other participants see, or leave it empty to use your first name and initial.',
        'Type the competition password if there is one, tick <strong>I am 18 or older</strong> and accept the rules, then select <strong>Continue</strong>.',
        'Type the six-digit code from your inbox. You are in as soon as the code is right. Your registration is saved, so you can also finish later, or on another device.',
        '<strong>Already on Ezana?</strong> Choose <strong>I have an account</strong>, sign in, pick a leaderboard name and accept the rules.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'If the host lets people in at once, your portfolio opens with the starting cash, and a short tour shows you around.',
        'If the host approves each person, the page says <em>Your request is with the host</em>. You get an email as soon as they decide.',
        'Before trading starts, the page says when it opens. You can read the rules and standings meanwhile.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Registration is closed.&rdquo;</strong> The host is no longer accepting new participants. Ask them to extend registration.',
        '<strong>&ldquo;This competition is full.&rdquo;</strong> Every place is taken. Ask the host whether they can raise the limit.',
        '<strong>The code does not arrive.</strong> Check your spam folder, then select <strong>Send a new code</strong>. Only the newest code works.',
        '<strong>&ldquo;That password is not right.&rdquo;</strong> Check the competition password the host shared. Capitals matter. After several wrong attempts you have to wait about 15 minutes.',
        '<strong>&ldquo;You already have an Ezana account.&rdquo;</strong> Sign in with it. If you forgot the password, select <strong>Forgot your password?</strong>',
        '<strong>&ldquo;That leaderboard name is taken.&rdquo;</strong> Another participant uses it in this competition. Choose a different one.',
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
      faq(
        'Can I change my leaderboard name after joining?',
        'Not from the game page in this version. Choose a name you are happy to keep, or ask the host.',
      ),
      faq(
        'I already use Ezana. Do I need a new account?',
        'No. Choose I have an account and sign in with your existing login. Your full Ezana access stays as it is.',
      ),
      faq(
        'Why does joining ask me to read the rules?',
        'Rules such as starting cash, shorting and commissions decide results, so every player confirms they have seen them.',
      ),
    ]),
  },

  'joining-with-an-invite-link': {
    title: 'Joining Through a Private Invite Link',
    category: UCAT,
    keywords: ['invite link', 'private game', 'invitation', 'invite only', 'link expired'],
    content: wrap([
      'A host can send you a private invitation, by email or as a link, for example one link for each class. It lets you into a competition that is <em>by invitation</em>. Some invitations let you in at once; others still wait for the host&rsquo;s approval.',
      '<h3>Before you begin</h3>',
      ul([
        'Use the exact link the host sent. Opening it is safe: nothing is used up until you register.',
        `If you are new to Ezana, you create a free competition account on the same page; see ${u('competition-only-accounts', 'what a competition account includes')}.`,
        'Registration must be open, and the link must not have expired, been revoked or run out of uses.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open the link, or the button in the email. Your browser keeps the invitation for a week, so you can close the page and come back.',
        `Register or sign in, as described in ${u('joining-a-competition', 'How to Join a Stock Market Competition')}. You do not need a competition password with an invitation.`,
        'An invitation sent to you by email works only for the address it was sent to. Register with that address.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'If the invitation lets you in at once, your portfolio opens straight away.',
        'Otherwise the page says your request is with the host. You can trade once it is approved.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;This competition is by invitation.&rdquo;</strong> You opened the page without an invitation. Open the full link the host sent.',
        '<strong>&ldquo;This invitation has expired&rdquo;</strong>, <strong>&ldquo;is no longer active&rdquo;</strong> or <strong>&ldquo;has already been used.&rdquo;</strong> Ask the host for a new one; it takes them a moment.',
        '<strong>&ldquo;This invitation was sent to a different email address.&rdquo;</strong> Use the address it was sent to, or ask the host to invite the one you use.',
      ]),
      STUCK_USER,
      '<h3>Related articles</h3>',
      ul([
        u('joining-a-competition', 'How to Join a Stock Market Competition'),
        u('competition-only-accounts', 'Competition-Only Accounts and Platform Access'),
        u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'Can I share my invitation with a friend?',
        'A link for a group works for anyone who has it, but ask the host first. An invitation sent to your email works only for you.',
      ),
      faq(
        'Is the invitation the same as the competition link?',
        'No. The competition link opens the page. The invitation adds a private code that lets you in.',
      ),
    ]),
  },

  'competition-only-accounts': {
    title: 'Competition-Only Accounts and Platform Access',
    category: UCAT,
    keywords: [
      'competition account',
      'game account',
      'full access',
      'waitlist',
      'access denied',
      'full-access',
    ],
    content: wrap([
      'If you create an account from a game page, Ezana gives you a <strong>competition account</strong>. It opens your games: the trading desk, quotes for the stocks you trade, your history and the standings. The rest of Ezana, such as Sonar, research tools, Ezana Echo and the full trading tools, is not part of it yet.',
      `Your email is added to the Ezana waitlist at the same time. Select <strong>Ask for full access</strong> under your competition to let us know you want it. When your full account is approved, the same sign-in opens all of Ezana, and your competition history stays. To create one, follow ${u('joining-a-competition', 'How to Join a Stock Market Competition')}; once you are in, ${u('placing-competition-trades', 'placing trades')} works the same as for any player.`,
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
      faq(
        'Will I lose my game history when I get full access?',
        'No. It is the same account, so your games and their history stay.',
      ),
    ]),
  },

  'competition-trading-rules': {
    title: 'Understanding Competition Trading Rules',
    category: UCAT,
    keywords: [
      'game rules',
      'commission',
      'short selling',
      'margin',
      'position limit',
      'day trading',
      'minimum price',
      'market hours',
    ],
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
        `<strong>Beginner:</strong> no commission, shorting ${onOff(C.shortSelling)}, margin ${onOff(C.margin)}, one portfolio reset.`,
        `<strong>University classroom:</strong> ${usd(CL.commissionValue)} commission per trade, a ${CL.positionLimitPct}% position limit, day trading ${onOff(CL.dayTrading)}.`,
        `<strong>Standard investment competition:</strong> no commission, a ${SD.positionLimitPct}% position limit, ${SD.minTradesToRank} trades to be ranked.`,
        `<strong>Advanced trading competition:</strong> shorting ${onOff(ST.shortSelling)} and margin ${onOff(ST.margin)}, with ${usd(ST.commissionValue)} commission and a ${ST.positionLimitPct}% position limit.`,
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
      faq(
        'Why can I not buy a stock under $1?',
        'The game has a minimum price to buy, set by the host. The default is $1.00.',
      ),
      faq(
        'What happens to a short position overnight?',
        'If the host set a borrow fee, a day&rsquo;s fee is taken from your cash after each market close.',
      ),
    ]),
  },

  'placing-competition-trades': {
    title: 'Placing Trades in a Competition',
    category: UCAT,
    keywords: [
      'competition trade',
      'order ticket',
      'buy',
      'sell',
      'short',
      'cover',
      'limit order',
      'stop order',
      'cancel order',
      'desk',
    ],
    content: wrap([
      'Once you are in, the competition page opens on <strong>Portfolio</strong>. It shows your figures at the top, a performance chart, tabs for holdings, orders, history and cash, and the order ticket.',
      '<h3>Before you begin</h3>',
      ul([
        `You have joined and been approved. See ${u('joining-a-competition', 'How to Join a Stock Market Competition')}.`,
        'Trading has started. Before then, the ticket says when trading opens.',
        `You know the game&rsquo;s rules. See ${u('competition-trading-rules', 'Understanding Competition Trading Rules')}.`,
      ]),
      '<h3>Step-by-step: place an order</h3>',
      ol([
        'Open the competition page. You land on <strong>Portfolio</strong>.',
        'In <strong>Stock or ETF</strong>, type a name or a ticker, such as Apple or AAPL, and pick it from the list. The last price, previous close and exchange appear under it.',
        'Choose an <strong>Action</strong>: Buy or Sell, and Short or Cover a short if the host allows short selling.',
        'Choose an <strong>Order type</strong>: Market, or Limit or Stop if the game allows them, and enter the limit or stop price.',
        'Choose <strong>Size in</strong> Shares or Dollars, and enter the amount. The ticket shows an estimated value at the last price, before commission.',
        'Optionally add a <strong>Thesis note</strong> explaining the trade. It is saved with the order for your own record.',
        'Select <strong>Review order</strong>, check the summary, then select <strong>Place order</strong>.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'A filled market order shows a success message, and your cash and holdings update at once.',
        'An order that cannot fill yet, such as a limit order away from the price or any order while the market is closed, shows as <strong>Open</strong> under <strong>Orders</strong>. During market hours Ezana checks open orders several times a day, and whenever someone in the competition opens their portfolio. It fills at the price of that moment, so a limit or stop order is not watched second by second.',
        'A refused order shows the reason, such as the position limit or not enough cash. Nothing is charged.',
      ]),
      '<h3>Cancel an open order</h3>',
      ol([
        'Select the <strong>Orders</strong> tab.',
        'Find the order marked Open and select <strong>Cancel</strong>.',
      ]),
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
        '<strong>&ldquo;Trading is not open in this competition right now.&rdquo;</strong> It has not started, has ended, or is between practice and trading. Check the dates under Rules.',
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
      faq(
        'Can an order fill twice if I click twice?',
        'No. Every order carries a one-time request id, so a repeated click returns the first result instead of a second fill.',
      ),
      faq(
        'Example: what does a dollar order buy?',
        'If a stock&rsquo;s last price is $50 (illustrative) and you enter $1,000 with whole shares only, the order is for 20 shares; the fill uses the server&rsquo;s price at that moment, and commission is added.',
      ),
      faq('Can I edit an open order?', 'No. Cancel it and place a new one.'),
    ]),
  },

  'competition-standings': {
    title: 'Competition Standings and How Rankings Are Calculated',
    category: UCAT,
    keywords: ['leaderboard', 'standings', 'rank', 'tie', 'drawdown', 'unranked', 'final results'],
    content: wrap([
      `The <strong>Standings</strong> of a competition rank everyone in it. They show each participant&rsquo;s rank, leaderboard name, return on starting cash, portfolio value, number of trades, largest fall, and how far they moved since the last close. Your return comes from the trades you make in your ${u('placing-competition-trades', 'portfolio')}, under the competition&rsquo;s ${u('competition-trading-rules', 'trading rules')}.`,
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
        '<strong>Largest fall</strong> (maximum drawdown): the largest drop from a previous high in your daily valuations. Illustration: if your portfolio peaked at $110,000 and later fell to $99,000, it is 10%.',
        '<strong>Since last close:</strong> how many places you moved since the last market close.',
      ]),
      '<h3>When standings update</h3>',
      ul([
        'During the game, standings are <strong>live and provisional</strong>, priced at the latest quotes.',
        'After each market close, Ezana takes a valuation snapshot of every account, storing the positions and prices used, so results can be recomputed and checked.',
        'When trading ends, the final standings use the closing prices of the last trading day. They appear once every price is confirmed, usually the same evening, and the competition shows <strong>Final results</strong>. You get an email, and can save a record of your result.',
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
      faq(
        'Can the host change my rank?',
        'No. Hosts cannot edit balances, trades or scores. A host can disqualify an entry, with a reason that is kept on record; it then leaves the ranking.',
      ),
    ]),
  },

  'competition-resets-and-practice': {
    title: 'Portfolio Resets and Practice Periods',
    category: UCAT,
    keywords: ['reset portfolio', 'practice period', 'start over', 'resets left', 'reset cutoff'],
    content: wrap([
      `Two optional rules let you start fresh. A <strong>portfolio reset</strong> lets you start over during the game, a limited number of times. A <strong>practice period</strong> lets everyone trade during registration, then resets all portfolios when real trading starts. Whether either is on is listed with the game&rsquo;s ${u('competition-trading-rules', 'trading rules')}, and both affect your place in the ${u('competition-standings', 'standings')}.`,
      '<h3>Portfolio resets</h3>',
      'When a competition allows resets, your portfolio shows <strong>Reset portfolio</strong> with the number of resets you have left. A reset closes your positions, returns your cash to the starting amount and cancels open orders.',
      ol([
        'Open your competition on <strong>Portfolio</strong>.',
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
      faq(
        'Does a reset hurt my rank?',
        'A reset sets your portfolio value back to the starting cash, so your return becomes 0% from that point. Your trade count keeps counting.',
      ),
    ]),
  },

  'competition-troubleshooting': {
    title: 'Fixing Competition Registration and Trading Problems',
    category: UCAT,
    keywords: [
      'competition problem',
      'cannot join',
      'cannot trade',
      'game not found',
      'waiting for approval',
      'order rejected',
    ],
    content: wrap([
      'Find the message you saw below. Each entry gives the cause and what to do. Messages are quoted exactly as Ezana shows them.',
      '<h3>Troubleshooting: finding and joining a game</h3>',
      ul([
        '<strong>&ldquo;This competition could not be found.&rdquo;</strong> The link is incomplete, or the host has not published it yet. Ask the host for the current link.',
        '<strong>&ldquo;Registration is closed.&rdquo;</strong> Ask the host to extend registration if you missed it.',
        '<strong>&ldquo;This competition is full.&rdquo;</strong> Ask the host whether they can raise the limit.',
        '<strong>&ldquo;Confirm your email to finish.&rdquo;</strong> Type the newest six-digit code we sent. Your registration is saved meanwhile.',
        '<strong>&ldquo;This invitation link is not valid.&rdquo;</strong> The link was cut off or replaced. Ask the host for a new one.',
        '<strong>&ldquo;Your account is ready, but joining did not finish.&rdquo;</strong> Nothing is lost. Select <strong>Try again</strong>.',
        '<strong>&ldquo;Accept the competition rules to join.&rdquo;</strong> Tick the box to accept the rules, then join again.',
        '<strong>Too many requests.</strong> Joining and account creation are rate-limited to stop abuse. Wait about 15 minutes and try again.',
      ]),
      '<h3>Troubleshooting: trading</h3>',
      ul([
        '<strong>&ldquo;Your request is with the host.&rdquo;</strong> The host approves each person. You get an email when they decide.',
        '<strong>&ldquo;This entry was disqualified&rdquo;</strong> or <strong>&ldquo;You are no longer in this competition.&rdquo;</strong> The host decided this. Contact them if you have a question.',
        '<strong>&ldquo;Trading is not open in this competition right now.&rdquo;</strong> Check the trading dates under Rules.',
        '<strong>&ldquo;The market calendar does not cover today; trading is paused.&rdquo;</strong> Ezana&rsquo;s market calendar is published a year at a time; this date is not covered yet. Contact support so it is updated.',
        `<strong>An order was refused.</strong> The message names the rule, such as the position limit, minimum price or day trading. See ${u('placing-competition-trades', 'Placing Trades in a Competition')} for each one.`,
        '<strong>My open order has not filled.</strong> Open orders are checked several times a day during market hours, and fill at the price of that moment if it meets your limit or stop. Market orders placed while closed fill after the next open.',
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
      faq(
        'Who do I contact about a rule or a decision?',
        'The host runs the game and decides who plays. Contact them first; contact Ezana support for technical problems.',
      ),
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
    {
      title: 'Introduction to Hosting Competitions on Ezana',
      slug: 'hosting-competitions-introduction',
    },
    { title: 'Getting Competition Hosting Access', slug: 'getting-hosting-access' },
    {
      title: 'Creating Your First Competition: the Six-Step Studio',
      slug: 'creating-your-first-competition',
    },
    { title: 'Choosing a Competition Preset', slug: 'competition-presets' },
    { title: 'Configuring Registration and Trading Dates', slug: 'competition-dates' },
    {
      title: 'Starting Cash, Securities and Trading Rules',
      slug: 'competition-cash-securities-and-rules',
    },
    { title: 'Public, Unlisted and Private Competitions', slug: 'competition-joining-and-privacy' },
    { title: 'Creating and Sharing Competition Invite Links', slug: 'competition-invite-links' },
    { title: 'Approving and Managing Participants', slug: 'managing-competition-participants' },
    { title: 'Using the Competition Host Console', slug: 'using-the-host-console' },
    {
      title: 'Editing Rules After Publishing and Sending Announcements',
      slug: 'editing-rules-and-announcements',
    },
    { title: 'Managing Competition Co-Hosts', slug: 'competition-co-hosts' },
    {
      title: 'Ending, Cancelling and Exporting a Competition',
      slug: 'ending-and-exporting-competitions',
    },
    {
      title: 'Standings, Fairness and Competition Integrity',
      slug: 'competition-integrity-and-standings',
    },
    {
      title: 'Troubleshooting Competition Creation and Invitations',
      slug: 'hosting-troubleshooting',
    },
  ],
};

export const COMPETITION_PARTNER_ARTICLES = {
  'hosting-competitions-introduction': {
    title: 'Introduction to Hosting Competitions on Ezana',
    category: PCAT,
    keywords: [
      'host',
      'stock market game',
      'competition hosting',
      'class game',
      'how the market works',
    ],
    content: wrap([
      'Partners with competition hosting turned on can create stock market games for their own community: a class, a club, followers or friends. You set the rules, decide who joins, follow every trade, message your players and download results. Ezana runs the trading, pricing, valuations and standings.',
      'Hosting is a permission on your partner account, not a separate account type. It never needs, and never gives, Ezana administrator access. You can manage only the games you own or co-host; you cannot change balances, trades or scores.',
      '<h3>What you can do today</h3>',
      ul([
        `Create a game in a six-step studio, starting from a preset. See ${pa('creating-your-first-competition', 'Creating Your First Competition')}.`,
        `Let people in openly, by approval, by private invitation or by password, and invite them with a link, a QR code or an email. See ${pa('competition-joining-and-privacy', 'Public, Unlisted and Private Competitions')}.`,
        `Run it from the host console: participants, invitations, standings, trading activity, announcements, reports and co-hosts. See ${pa('using-the-host-console', 'Using the Competition Host Console')}.`,
        'Players trade US stocks and ETFs with virtual cash at delayed market prices.',
      ]),
      '<h3>Not available in this version</h3>',
      ul([
        'Prizes: games are unrated and carry no prizes.',
        'Mutual funds, OTC stocks, Toronto stocks and CAD accounts.',
        'Sector caps and minimum-holdings rules.',
        'Stock splits and dividends: they are not applied to holdings. Ezana flags a price that jumps like a split, so you can look before the results are final.',
      ]),
      '<h3>Before you begin</h3>',
      `You need a partner account with hosting turned on. See ${pa('getting-hosting-access', 'Getting Competition Hosting Access')}. To see the game from your players&rsquo; side, read ${u('competitions-introduction', 'the player guide to competitions')}.`,
      '<h3>Related articles</h3>',
      ul([
        pa(
          'creating-your-first-competition',
          'Creating Your First Competition: the Six-Step Studio',
        ),
        pa('competition-invite-links', 'Creating and Sharing Competition Invite Links'),
        pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity'),
        pa('hosting-troubleshooting', 'Troubleshooting Competition Creation and Invitations'),
        u('joining-a-competition', 'How players join a competition'),
      ]),
      '<h3>FAQ</h3>',
      faq('Does hosting cost anything?', 'There is no charge to host a game in this version.'),
      faq(
        'Can players who are not on Ezana join?',
        'Yes. They can create a free competition account from your game page.',
      ),
    ]),
  },

  'getting-hosting-access': {
    title: 'Getting Competition Hosting Access',
    category: PCAT,
    keywords: [
      'hosting permission',
      'partner invite',
      'invite link',
      'can host',
      'hosting not turned on',
    ],
    content: wrap([
      'Hosting is turned on for a partner account by Ezana. Ezana&rsquo;s servers check it on every hosting action, so it cannot be switched on from the browser. There are two ways to get it.',
      '<h3>Option 1: a private partner invite</h3>',
      'Ezana can send you a private link that sets up a partner account with hosting already on. The link works once and expires after 14 days.',
      ol([
        'Open the link. The page shows your name and the email it was made for.',
        'If you are <strong>new to Ezana</strong>, choose a password (at least 8 characters with upper and lower case, a number and a symbol) and type it again.',
        'If you <strong>already have an Ezana account</strong> with that email, the page asks you to sign in first. Select <strong>Sign in to continue</strong>; you come straight back to the invite. This protects your account: an invite never upgrades an account you are not signed in to.',
        'Tick <strong>I am 18 or older</strong> and <strong>I accept the terms of service</strong>, then select <strong>Create my partner account</strong>.',
        'You go to the Ezana Partner Launch tour. A new account first types the six-digit code Ezana emails, to confirm the address.',
      ]),
      `<h3>Option 2: you are already a partner</h3>`,
      `If you became a partner through the ${pa('becoming-a-partner', 'partner application')}, ask Ezana at partners@ezana.world to turn hosting on.`,
      `Once hosting is on, ${pa('creating-your-first-competition', 'create your first competition')} straight from Competitions.`,
      '<h3>How to check that it worked</h3>',
      'Open <strong>Competitions</strong> in the partner navigation. With hosting on, you see <strong>Create competition</strong>. Without it, the page says hosting is not turned on for your account yet.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;This invitation has expired&rdquo;</strong> or <strong>&ldquo;has already been used.&rdquo;</strong> If you already finished setting up, sign in to the partner area. Otherwise ask Ezana for a new link.',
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
      faq(
        'Can I replay the Partner Launch tour?',
        'Yes. Open Competitions and select Take the tour again.',
      ),
      faq(
        'Does hosting give me admin access?',
        'No. You can manage only games you own or co-host.',
      ),
    ]),
  },

  'creating-your-first-competition': {
    title: 'Creating Your First Competition: the Six-Step Studio',
    category: PCAT,
    keywords: ['create competition', 'studio', 'new game', 'draft', 'publish', 'six steps'],
    content: wrap([
      'The studio has six steps: Details, Schedule, Market and portfolio, Trading and scoring, Access and invitations, and Review and publish. Your draft saves itself as you go, and a preview beside the form shows what participants will see. Ezana&rsquo;s server re-checks every setting.',
      '<h3>Before you begin</h3>',
      ul([
        `Hosting is on for your partner account. See ${pa('getting-hosting-access', 'Getting Competition Hosting Access')}.`,
        'Know roughly when you want registration and trading to run, and how many players to expect.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open <strong>Competitions</strong> in the partner navigation and select <strong>Create competition</strong>, or <strong>Competition templates</strong> to start from a template or an earlier competition.',
        '<strong>Details:</strong> a name (at least 3 characters), a description, an optional banner picture you upload, the host name and organization participants see, a contact email, an optional group, and an optional participant limit.',
        `<strong>Schedule:</strong> choose the time zone, when registration opens and closes, and when trading starts and ends. A timeline shows how it plays out. Optionally turn on a practice period. See ${pa('competition-dates', 'Configuring Registration and Trading Dates')}.`,
        `<strong>Market and portfolio:</strong> pick a template, set starting cash, the lowest share price, the commission, and whether limit and stop orders are allowed. See ${pa('competition-presets', 'Choosing a Competition Preset')}.`,
        `<strong>Trading and scoring:</strong> trades needed to be ranked, the position limit and trades per day; under <strong>Advanced settings</strong>, short selling, margin, day trading and resets. See ${pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules')}.`,
        `<strong>Access and invitations:</strong> choose open registration, private invitation, host approval or password; whether it is listed publicly; and how your first invitation link works. See ${pa('competition-joining-and-privacy', 'Public, Unlisted and Private Competitions')}.`,
        '<strong>Review and publish:</strong> check everything, with what is still missing at the top. Select <strong>Publish competition</strong>. Nobody is emailed when you publish.',
      ]),
      '<h3>What you&rsquo;ll see</h3>',
      ul([
        'After publishing, a page shows your private invitation link, the competition page link and a QR code for each. The private link is shown only this once; copy it, or replace it later.',
        'A draft is kept on your account, so you can continue on another computer. It opens on the step where you stopped.',
        'If a field needs fixing, it is highlighted with the reason.',
      ]),
      '<h3>After publishing</h3>',
      ol([
        `Invite people with links, a QR code or emails: ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        'Share the game link from the console&rsquo;s Overview tab.',
        `Approve players as they ask to join: ${pa('managing-competition-participants', 'Approving and Managing Participants')}.`,
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Check the highlighted fields.&rdquo;</strong> Fix the highlighted field and continue.',
        '<strong>&ldquo;Choose when trading starts.&rdquo;</strong> Add both trading dates on Schedule, then publish.',
        '<strong>&ldquo;Trading must start in the future.&rdquo;</strong> Move the trading start later.',
        '<strong>Publish competition is greyed out.</strong> The list at the top of Review says what is missing.',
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
      faq(
        'Can I edit a draft?',
        'Yes. Open it from Competitions and select Continue. Almost everything stays editable until trading starts; starting cash is fixed once the first person joins.',
      ),
      faq(
        'Can players see a draft?',
        'No. Until you publish, its page says the competition could not be found, for everyone except its hosts.',
      ),
    ]),
  },

  'competition-presets': {
    title: 'Choosing a Competition Preset',
    category: PCAT,
    keywords: [
      'preset',
      'template',
      'beginner',
      'classroom',
      'standard',
      'advanced',
      'default rules',
    ],
    content: wrap([
      `Templates fill in the trading rules in one click on the Market and portfolio step of the ${pa('creating-your-first-competition', 'studio')}. Choose the closest one, then change anything you like. Every rule is explained in ${pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules')}.`,
      '<h3>The four templates</h3>',
      ul([
        `<strong>${PRESETS.casual.label}:</strong> ${PRESETS.casual.hint} Commission ${C.commissionValue ? usd(C.commissionValue) : 'none'}, day trading ${onOff(C.dayTrading)}.`,
        `<strong>${PRESETS.classroom.label}:</strong> ${PRESETS.classroom.hint} Commission ${usd(CL.commissionValue)} a trade, day trading ${onOff(CL.dayTrading)}, shorting ${onOff(CL.shortSelling)}, margin ${onOff(CL.margin)}.`,
        `<strong>${PRESETS.standard.label}:</strong> ${PRESETS.standard.hint}`,
        `<strong>${PRESETS.strict.label}:</strong> ${PRESETS.strict.hint} Commission ${usd(ST.commissionValue)}, position limit ${ST.positionLimitPct}%.`,
      ]),
      `All four start everyone with ${usd(RULE_DEFAULTS.startingCash)} unless you change it, and allow US stocks and ETFs only.`,
      '<h3>Step-by-step</h3>',
      ol([
        'In the studio, go to <strong>Market and portfolio</strong>.',
        'Under <strong>Start from a template</strong>, select one.',
        'Adjust any rule on this step or on Trading and scoring.',
        'Check the result on <strong>Review</strong>.',
      ]),
      'You can also pick a template first: select <strong>Competition templates</strong> on the Competitions page. Your earlier competitions are listed there too, and copying one never copies people, trades or links.',
      '<h3>Related articles</h3>',
      ul([
        pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules'),
        pa('creating-your-first-competition', 'Creating Your First Competition'),
        u('competition-trading-rules', 'How players see the rules'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'Which template should a first competition use?',
        'Beginner: it has the fewest rules to explain. University classroom suits courses that want realistic costs.',
      ),
    ]),
  },

  'competition-dates': {
    title: 'Configuring Registration and Trading Dates',
    category: PCAT,
    keywords: [
      'registration dates',
      'trading dates',
      'practice period',
      'extend end date',
      'time zone',
    ],
    content: wrap([
      'A competition has two windows: registration, when people can join, and trading, when they can trade. You set both on the Schedule step, in the time zone you choose. Participants see every date in their own. Markets trade 9:30 a.m. to 4 p.m. New York time on market days.',
      `Registration is when your ${pa('competition-joining-and-privacy', 'access settings')} apply. Leave the registration dates empty to open it on publication and keep it open until trading ends.`,
      '<h3>The rules the studio checks</h3>',
      ul([
        'Registration must open before trading starts.',
        'Registration must close after it opens, and before trading ends.',
        'Trading must start in the future when you publish, and end after it starts, with at least one market day between.',
      ]),
      '<h3>Step-by-step</h3>',
      ol([
        'Open the studio, go to <strong>Schedule</strong> and check the <strong>Time zone</strong>.',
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
      faq(
        'What happens on a market holiday?',
        'Trading follows the New York Stock Exchange calendar, so no orders fill on holidays and early closes end the day early.',
      ),
    ]),
  },

  'competition-cash-securities-and-rules': {
    title: 'Starting Cash, Securities and Trading Rules',
    category: PCAT,
    keywords: [
      'starting cash',
      'securities',
      'short selling',
      'margin',
      'commission',
      'position limit',
      'resets',
      'fractional shares',
    ],
    content: wrap([
      `Steps 3 and 4 of the ${pa('creating-your-first-competition', 'studio')} decide how trading works. Start from a ${pa('competition-presets', 'template')} to fill them in quickly. What Ezana does not support yet is shown as not available, and the server keeps it off whatever a browser sends.`,
      '<h3>Step 3: Market and portfolio</h3>',
      ul([
        '<strong>Starting cash:</strong> $1,000 to $10,000,000, the same for everyone. Fixed once the first person joins.',
        '<strong>Securities:</strong> US stocks and ETFs (on). US mutual funds, US OTC and Toronto stocks are shown off: not available yet.',
        `<strong>Minimum price to buy:</strong> default ${usd(RULE_DEFAULTS.minBuyPrice)}.`,
        '<strong>Fractional shares:</strong> on or off.',
        '<strong>Limit and stop orders:</strong> allow either or both. Market orders are always allowed.',
      ]),
      '<h3>Step 4: Trading and scoring</h3>',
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
      faq(
        'Why are mutual funds off?',
        'Mutual funds price once a day, which needs a different fill model than Ezana runs today.',
      ),
      faq(
        'Is margin interest real money?',
        'No. It is virtual, taken from the player&rsquo;s virtual cash.',
      ),
    ]),
  },

  'competition-joining-and-privacy': {
    title: 'Public, Unlisted and Private Competitions',
    category: PCAT,
    keywords: [
      'join mode',
      'public',
      'unlisted',
      'password',
      'request to join',
      'invite only',
      'player cap',
    ],
    content: wrap([
      'Two independent settings on the Access and invitations step decide who finds your competition and who can get in.',
      '<h3>Listing</h3>',
      ul([
        '<strong>Public:</strong> listed in the game directory at ezana.world/c; anyone can see its standings.',
        '<strong>Unlisted:</strong> only people with the link can find it, and only participants and hosts can see standings. An unlisted competition by invitation shows nothing, not even its name, without a working invitation.',
      ]),
      '<h3>How players join</h3>',
      ul([
        '<strong>Open registration:</strong> anyone who opens the page can join at once.',
        `<strong>Host approval:</strong> people ask, and you approve each one. See ${pa('managing-competition-participants', 'Approving and Managing Participants')}.`,
        `<strong>Private invitation:</strong> people need a link or an email from you. See ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        '<strong>Password:</strong> 6 to 64 characters, stored only as a secure hash. When editing, leave it empty to keep the current password.',
      ]),
      '<h3>Other settings</h3>',
      ul([
        '<strong>Participant limit:</strong> optional, 2 to 10,000, on the Details step. You cannot lower it below the number of people already in.',
        '<strong>Minimum trades to be ranked:</strong> 0 to 100. Players below it show as unranked.',
      ]),
      'Every player confirms their email before joining, and joining attempts are rate-limited, which also limits password guessing.',
      '<h3>Step-by-step: choose who can join</h3>',
      ol([
        'Open the studio (a new competition, or <strong>Edit</strong> under Settings in the console) and go to <strong>Access and invitations</strong>.',
        'Under <strong>Who can join</strong>, pick one. For Password, type a password of 6 to 64 characters.',
        'Choose whether it is listed publicly.',
        'Check the summary on <strong>Review</strong> and save.',
      ]),
      '<h3>Examples of common set-ups</h3>',
      ul([
        `<strong>A university class:</strong> Unlisted, Private invitation, and one ${pa('competition-invite-links', 'invitation link')} for each section, or an email to each student.`,
        '<strong>A public club challenge:</strong> Public, Host approval, so you can check each person.',
        '<strong>Friends:</strong> Unlisted, Password, shared in your group chat.',
      ]),
      '<h3>Related articles</h3>',
      ul([
        pa('competition-invite-links', 'Creating and Sharing Competition Invite Links'),
        pa('managing-competition-participants', 'Approving and Managing Participants'),
        u('joining-a-competition', 'What players see when they join'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'Can I combine a password with invite links?',
        'Yes. Players with an invite link do not need the password.',
      ),
      faq(
        'Can I see the trades of players in a public game?',
        'You can see every trade in every game you host, whatever the join mode.',
      ),
    ]),
  },

  'competition-invite-links': {
    title: 'Creating and Sharing Competition Invite Links',
    category: PCAT,
    keywords: [
      'invite link',
      'invitation',
      'share link',
      'revoke invite',
      'auto approve',
      'lost link',
    ],
    content: wrap([
      'There are three ways to invite: a link for a group, an email to one person, and emails to many people. Each has its own expiry and its own setting for letting people in at once. All of them are on the <strong>Invitations</strong> tab of the host console.',
      '<h3>Before you begin</h3>',
      ul([
        'Publish the competition. A private link is made for you at that moment, and you can make more at any time.',
        'People can register only while registration is open. A link sent earlier still works when it opens.',
      ]),
      '<h3>Step-by-step: create a link</h3>',
      ol([
        'Open <strong>Competitions</strong>, select the competition, then <strong>Invitations</strong>.',
        'Under <strong>Invitation link</strong>, optionally name the link for yourself, and set after how many days it expires and how many people can use it.',
        'Leave <strong>Let people in as soon as they register</strong> ticked, or untick it to approve each one yourself.',
        'Select <strong>Create link</strong>, then copy it, share it or show its QR code. <strong>It is shown only once</strong>; Ezana keeps only a secure hash of it.',
      ]),
      '<h3>Step-by-step: invite by email</h3>',
      ol([
        'Select <strong>Email one person</strong> or <strong>Email many people</strong>. For many, paste addresses or upload a CSV file, up to 200 at a time.',
        'Optionally write a personal message. Web addresses are not allowed in it: the email has its own button.',
        'Select <strong>Review recipients</strong>. Invalid and repeated addresses, people already in, and people who asked not to be invited are left out, and you see who.',
        'Send. Each person gets their own invitation, which works once and only for their address.',
      ]),
      'The table says how each email is doing. <strong>Sent</strong> means the email service accepted it; <strong>Delivered</strong> appears only when it confirms that the message arrived; <strong>Bounced</strong> means the address does not work.',
      '<h3>What players see</h3>',
      `The invitation opens your competition page. People register on it in one form, confirm their email with a code and are in, without a competition password. See ${u('joining-with-an-invite-link', 'Joining Through a Private Invite Link')}.`,
      `Who a link lets in depends on your ${pa('competition-joining-and-privacy', 'join settings')}; players waiting for approval appear under ${pa('managing-competition-participants', 'Players')}.`,
      '<h3>Managing links</h3>',
      ul([
        'The table shows each link and email, when it was sent, its delivery, who registered, and when it expires.',
        'Select <strong>Revoke</strong> to stop an invitation at once. People who already joined stay in.',
        '<strong>Lost a link?</strong> It cannot be shown again. Select <strong>Replace</strong>: you get a new link with the same settings, and the old one stops working. An emailed invitation can be sent again after an hour.',
      ]),
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;This invitation was sent less than an hour ago.&rdquo;</strong> Wait a little before you send it again, so the person is not flooded.',
        '<strong>&ldquo;Expiry is 1 to 365 days.&rdquo;</strong> Enter a number of days in that range, or leave it empty for no expiry.',
        '<strong>Someone says the link does not work.</strong> Ask what the page says: it gives the exact reason, such as expired, already used or sent to another address. Send a new invitation if needed.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('competition-joining-and-privacy', 'Public, Unlisted and Private Competitions'),
        pa('managing-competition-participants', 'Approving and Managing Participants'),
        u('joining-with-an-invite-link', 'Joining Through a Private Invite Link (player guide)'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'How many people can I invite by email?',
        'Up to 200 at a time, with a limit for each day that the review step shows. For a larger group, share a link.',
      ),
    ]),
  },

  'managing-competition-participants': {
    title: 'Approving and Managing Participants',
    category: PCAT,
    keywords: ['approve players', 'decline', 'remove player', 'pending', 'participants'],
    content: wrap([
      'The <strong>Participants</strong> tab of the host console lists everyone who has joined or asked to join, with their leaderboard name, email, status, where they came from and when. Select a name to see their portfolio and trades. A number beside the tab shows how many are waiting.',
      '<h3>Approve or decline</h3>',
      ol([
        'Open the competition and select <strong>Participants</strong>.',
        'Use <strong>Show</strong> to filter to Waiting.',
        'Select <strong>Approve</strong> on a row, or tick several rows and select <strong>Approve</strong> or <strong>Decline</strong> above the table.',
      ]),
      `An approved person&rsquo;s portfolio opens with the starting cash, and they get an email. To skip approvals for a group, give them an ${pa('competition-invite-links', 'invitation that lets them in at once')}.`,
      `Need to talk to everyone? Use ${pa('editing-rules-and-announcements', 'Announcements')}.`,
      '<h3>Remove or disqualify someone</h3>',
      ol([
        'Find the person and open the menu on their row. Choose <strong>Remove</strong> for someone who should not be in it, or <strong>Disqualify</strong> for a breach of the rules.',
        'Enter a reason (required, up to 300 characters) and confirm.',
      ]),
      'Their open orders are cancelled and they leave the ranking. Their trades stay on record, the reason is written to the record of what was done, and you can restore them later.',
      '<h3>Troubleshooting</h3>',
      ul([
        '<strong>&ldquo;Give a reason. It is kept in the record.&rdquo;</strong> Type a short reason in the dialog.',
        '<strong>&ldquo;Choose participants and an action.&rdquo;</strong> Tick at least one waiting person before using the buttons above the table.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('using-the-host-console', 'Using the Competition Host Console'),
        pa('competition-invite-links', 'Creating and Sharing Competition Invite Links'),
        u('joining-a-competition', 'What players see while they wait'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'Can a removed person come back?',
        'Only through you. Restore them from the menu on their row; their portfolio is as it was.',
      ),
    ]),
  },

  'using-the-host-console': {
    title: 'Using the Competition Host Console',
    category: PCAT,
    keywords: ['host console', 'activity', 'flags', 'rejected orders', 'audit log', 'monitor'],
    content: wrap([
      'The host console is your control room for one competition. Open it from <strong>Competitions</strong>. The header shows its state and dates, with buttons to open the participant page and to invite people.',
      '<h3>The tabs</h3>',
      ul([
        '<strong>Overview:</strong> the main figures, what needs your attention, the link to share, what happens next, who leads, and how many people went from invitation to first trade.',
        `<strong>Participants:</strong> approve, decline, remove, disqualify and restore. See ${pa('managing-competition-participants', 'Approving and Managing Participants')}.`,
        `<strong>Invitations:</strong> links, QR codes and emails. See ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        '<strong>Rules:</strong> the current rules and every version with its change note.',
        '<strong>Trading activity:</strong> findings to look at, every trade, refused orders with their reason, and the record of what hosts did.',
        '<strong>Standings:</strong> the live leaderboard.',
        `<strong>Announcements:</strong> post on the page, and by email if you choose. See ${pa('editing-rules-and-announcements', 'Sending Announcements')}.`,
        `<strong>Reports:</strong> CSV downloads. See ${pa('ending-and-exporting-competitions', 'Exporting a Competition')}.`,
        `<strong>Co-hosts:</strong> see ${pa('competition-co-hosts', 'Managing Competition Co-Hosts')}.`,
      ]),
      '<h3>Step-by-step: a daily routine while the game runs</h3>',
      ol([
        'Open the competition. <strong>Overview</strong> lists anything that needs you.',
        'On <strong>Participants</strong>, approve or decline anyone waiting.',
        'On <strong>Trading activity</strong>, look at new findings and refused orders; repeated refusals often mean a rule needs explaining.',
        'If something needs explaining, post it under <strong>Announcements</strong>.',
        'Glance at <strong>Standings</strong> to follow the game.',
      ]),
      '<h3>Understanding findings</h3>',
      'Ezana points out people who keep trading the same stocks in the same direction at nearly the same time, which can mean shared accounts, and prices that jump like a stock split. A finding is a prompt to look, not proof, and never acts by itself. Write down what you found to close it. While one is open, the final results wait up to three days for you.',
      '<h3>Related articles</h3>',
      ul([
        pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity'),
        pa('managing-competition-participants', 'Approving and Managing Participants'),
        pa('ending-and-exporting-competitions', 'Ending, Cancelling and Exporting a Competition'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'Can I undo a player&rsquo;s trade?',
        'No. Trades are permanent records; hosts cannot edit them.',
      ),
    ]),
  },

  'editing-rules-and-announcements': {
    title: 'Editing Rules After Publishing and Sending Announcements',
    category: PCAT,
    keywords: [
      'edit rules',
      'rules version',
      'announcement',
      'reminder',
      'change note',
      'extend game',
    ],
    content: wrap([
      `You can keep editing a published game, within limits that protect fairness, and talk to your players through announcements on the game page. Which settings lock at the trading start is listed in ${pa('competition-cash-securities-and-rules', 'Starting Cash, Securities and Trading Rules')}, and date changes are covered in ${pa('competition-dates', 'Configuring Registration and Trading Dates')}.`,
      '<h3>Edit a published game</h3>',
      ol([
        'In the host console, open <strong>Settings</strong> and select <strong>Edit</strong>.',
        'Change what you need. After trading starts, results-changing settings are greyed out.',
        'On <strong>Review</strong>, add an optional <strong>Change note for players</strong>.',
        'Select <strong>Save changes</strong>.',
      ]),
      'Each saved change creates a new rules version, listed under <strong>Rules</strong>. When rules or dates change, an announcement is posted with your change note, and everyone in the competition is emailed.',
      '<h3>Send an announcement</h3>',
      ol([
        'Open <strong>Announcements</strong>.',
        'Write your message (up to 4,000 characters). Tick <strong>Also send it by email</strong> to email everyone too, up to three times a day.',
        'Select <strong>Post</strong>.',
      ]),
      'Posts appear in every participant&rsquo;s workspace. Emails skip people who switched competition emails off.',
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
      faq(
        'Can I extend a game that is running?',
        'Yes. Move the trading end later on the Schedule step and save.',
      ),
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
        '<strong>Can:</strong> edit settings, publish, manage participants and invitations, post announcements, and download reports, for this competition only.',
        '<strong>Cannot:</strong> choose co-hosts, end trading early, cancel, or publish the results. Only the owner can.',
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
      faq(
        'Can I remove a co-host?',
        'Yes. Open Co-hosts and select Remove beside their name. They lose access at once.',
      ),
    ]),
  },

  'ending-and-exporting-competitions': {
    title: 'Ending, Cancelling and Exporting a Competition',
    category: PCAT,
    keywords: [
      'end game',
      'cancel game',
      'final results',
      'export csv',
      'finalize',
      'download standings',
    ],
    content: wrap([
      `A game ends on its own at the trading end date, which you can extend while it runs (see ${pa('competition-dates', 'Configuring Registration and Trading Dates')}). You can also end trading early or cancel the game, and download results at any time. How the final ranking is decided is explained in ${pa('competition-integrity-and-standings', 'Standings, Fairness and Competition Integrity')}.`,
      '<h3>How a game finishes on its own</h3>',
      ol([
        'At the trading end, the game moves to <em>Ended, final standings pending</em>, and open orders expire.',
        'Ezana values every portfolio at the closing prices of the last trading day, and waits if a price is missing.',
        'The final standings are written once, the competition shows <strong>Final results</strong>, and everyone is emailed.',
      ]),
      '<h3>End trading early (owner only)</h3>',
      ol([
        'In the host console, open <strong>Settings</strong> and select <strong>End trading</strong> (shown while trading runs).',
        'Confirm. Open orders expire, players see that you ended trading early, and final standings follow at the next close.',
      ]),
      '<h3>Cancel a game (owner only)</h3>',
      ol([
        'Open <strong>Settings</strong>, select <strong>Cancel</strong> and confirm.',
        'Everyone is told by email, and open orders expire.',
      ]),
      'Ending and cancelling cannot be undone.',
      '<h3>Export results</h3>',
      ol([
        'Open the <strong>Reports</strong> tab.',
        'Download registrations, participants, standings, trades, daily performance, final results or invitations as CSV files.',
      ]),
      'Files are built from the permanent records, so they match what participants saw. Some hold email addresses: use them only to run this competition. Each download is noted in the record.',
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
      faq(
        'How long until final results appear?',
        'Usually the evening of the last trading day. They wait if a closing price is missing, and up to three days if a finding is open. You can publish them yourself from the Overview once trading has ended.',
      ),
    ]),
  },

  'competition-integrity-and-standings': {
    title: 'Standings, Fairness and Competition Integrity',
    category: PCAT,
    keywords: [
      'fairness',
      'integrity',
      'tie break',
      'drawdown',
      'ledger',
      'reproducible',
      'server price',
    ],
    content: wrap([
      `This explains how Ezana keeps a competition fair and its results checkable, so you can answer questions. Participants see the same ranking rules in ${u('competition-standings', 'their standings guide')}, and you can watch for problems under Trading activity in the ${pa('using-the-host-console', 'host console')}.`,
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
    keywords: [
      'hosting problem',
      'cannot create game',
      'invite not working',
      'publish error',
      'not enabled',
    ],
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
        '<strong>&ldquo;Give the competition a name of at least 3 characters.&rdquo;</strong> Lengthen the name on Details.',
        '<strong>The banner is refused.</strong> Use a JPG, PNG or WebP picture, at least 800 by 280 pixels and at most 4 MB.',
        '<strong>&ldquo;A player cap is between 2 and 10,000.&rdquo;</strong> Enter a cap in that range or leave it empty.',
        '<strong>&ldquo;Set the password participants will use.&rdquo;</strong> or <strong>&ldquo;A game password is 6 to 64 characters.&rdquo;</strong> Enter a password on Access and invitations.',
        '<strong>&ldquo;Only a draft can be published.&rdquo;</strong> The game is already published.',
        `<strong>Date errors.</strong> See ${pa('competition-dates', 'Configuring Registration and Trading Dates')}.`,
        '<strong>&ldquo;The cap can&rsquo;t be below the N players already in the game.&rdquo;</strong> Raise the cap to at least the current player count.',
      ]),
      '<h3>Troubleshooting: invitations</h3>',
      ul([
        `<strong>Someone cannot use an invitation.</strong> Ask what the page says. Check its status and expiry under Invitations, and that registration is open. See ${pa('competition-invite-links', 'Creating and Sharing Competition Invite Links')}.`,
        '<strong>I lost an invitation link.</strong> Select <strong>Replace</strong> on its row; links are shown once.',
        '<strong>An email shows Bounced.</strong> The address does not work. Check its spelling and invite the right one.',
      ]),
      STUCK_PARTNER,
      '<h3>Related articles</h3>',
      ul([
        pa('creating-your-first-competition', 'Creating Your First Competition'),
        pa('getting-hosting-access', 'Getting Competition Hosting Access'),
        u('competition-troubleshooting', 'Player troubleshooting, to help your players'),
      ]),
      '<h3>FAQ</h3>',
      faq(
        'Where can players get help?',
        `Point them to ${u('competition-troubleshooting', 'Fixing Competition Registration and Trading Problems')}.`,
      ),
    ]),
  },
};
