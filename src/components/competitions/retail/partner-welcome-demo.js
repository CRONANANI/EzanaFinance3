/**
 * The one fictional competition every Partner Launch preview shows (Dec 2026).
 * Static data only: no API calls, no database rows. Every figure on every step comes
 * from here, so the six previews never contradict each other.
 */
export const DEMO_LABEL = 'Example competition';

export const DEMO_GAME = {
  name: 'Spring Investing Challenge',
  host: 'Your community',
  slug: 'spring-investing-challenge',
  startingCash: 100000,
  players: 48,
  capacity: 60,
  pending: 3,
  trades: 412,
  weeks: 6,
  registration: 'Mar 2 to Mar 13',
  trading: 'Mar 16 to Apr 24',
  status: 'Trading live',
  registrationState: 'Registration closed Mar 13',
  day: 'Week 3 of 6',
};

/* Standings: return on starting cash, rounded the way the leaderboard shows it. */
export const DEMO_STANDINGS = [
  { name: 'Maya Chen', ret: 8.42, trades: 31, move: 2 },
  { name: 'Daniel Okafor', ret: 7.15, trades: 18, move: 0 },
  { name: 'Priya Raman', ret: 6.03, trades: 44, move: 1 },
  { name: 'Lucas Martin', ret: 4.88, trades: 12, move: -2 },
  { name: 'Sofia Alvarez', ret: 3.61, trades: 27, move: 3 },
  { name: 'Ethan Brooks', ret: 2.97, trades: 9, move: -1 },
  { name: 'Amara Nwosu', ret: 2.14, trades: 22, move: 0 },
  { name: 'Noor Haddad', ret: 1.36, trades: 15, move: -3 },
];

/* Leader's portfolio value by trading day, starting cash = 100,000. */
export const DEMO_SERIES = [
  100000, 100420, 99880, 100910, 101640, 101220, 102380, 103050, 102710, 103960, 104820, 104310, 105690,
  106240, 107010, 106580, 107930, 108420,
];

export const DEMO_PENDING = ['Jordan Lee', 'Hana Sato', 'Omar Farouk'];

export const DEMO_ACTIVITY = [
  { who: 'Priya Raman', what: 'bought 40 MSFT', when: '2 min ago' },
  { who: 'Maya Chen', what: 'sold 25 NVDA', when: '9 min ago' },
  { who: 'Sofia Alvarez', what: 'bought 120 XLE', when: '14 min ago' },
  { who: 'Ethan Brooks', what: 'placed a limit order on AAPL', when: '21 min ago' },
];

export const DEMO_INVITES = [
  { label: 'Tuesday section', used: 22, max: 30 },
  { label: 'Club members', used: 19, max: null },
];

export const DEMO_ANNOUNCEMENT = 'Week 4 starts Monday. Standings update after every market close.';
