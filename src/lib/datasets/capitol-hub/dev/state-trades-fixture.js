/**
 * Development-only rows for the Trades by state card (Dec 16 2026), used when
 * PTK_DEV_FIXTURES=1 and NODE_ENV is not production so the card renders
 * without the database. A handful of real member totals (3-year window, as
 * of Dec 16 2026); never served in production.
 */
const ROWS = [
  ['C001123', 'Gilbert Ray Cisneros, Jr.', 'D', 'house', 'CA', 1727, 40888364, 1011, 710, '2026-11-04'],
  ['K000389', 'Ro Khanna', 'D', 'house', 'CA', 858, 10432429, 440, 418, '2026-10-30'],
  ['P000608', 'Scott H. Peters', 'D', 'house', 'CA', 263, 68859132, 152, 111, '2026-10-28'],
  ['P000197', 'Nancy Pelosi', 'D', 'house', 'CA', 49, 103132539, 33, 15, '2026-10-07'],
  ['A000383', 'Alan Armstrong', 'R', 'senate', 'OK', 1339, 56849170, 1249, 88, '2026-11-25'],
  ['H001082', 'Kevin Hern', 'R', 'house', 'OK', 350, 37336675, 85, 254, '2026-11-17'],
  ['M001190', 'Markwayne Mullin', 'R', 'senate', 'OK', 131, 5643066, 71, 60, '2026-02-25'],
  ['M001136', 'Lisa C. McClain', 'R', 'house', 'MI', 1441, 14084221, 732, 709, '2026-09-30'],
  ['J000307', 'John James', 'R', 'house', 'MI', 166, 1370068, 21, 145, '2026-06-12'],
  ['G000583', 'Josh Gottheimer', 'D', 'house', 'NJ', 1083, 63342542, 393, 690, '2026-10-26'],
  ['K000398', 'Thomas H. Kean, Jr.', 'R', 'house', 'NJ', 162, 2301081, 73, 77, '2026-10-27'],
  ['B001327', 'Robert P. Bresnahan, Jr.', 'R', 'house', 'PA', 615, 8110808, 263, 352, '2026-07-01'],
  ['M001243', 'David McCormick', 'R', 'senate', 'PA', 326, 83873163, 165, 161, '2026-11-16'],
  ['J000310', 'Julie Johnson', 'D', 'house', 'TX', 587, 4867794, 117, 466, '2026-10-07'],
  ['S001229', 'Jefferson Shreve', 'R', 'house', 'IN', 630, 192864315, 201, 427, '2026-05-20'],
  ['M001232', 'April McClain Delaney', 'D', 'house', 'MD', 528, 13133764, 237, 290, '2026-08-25'],
  ['G000596', 'Marjorie Taylor Greene', 'R', 'house', 'GA', 421, 8596711, 413, 8, '2025-12-12'],
  ['T000278', 'Tommy Tuberville', 'R', 'senate', 'AL', 174, 5745087, 30, 144, '2026-11-30'],
  ['D000617', 'Suzan K. DelBene', 'D', 'house', 'WA', 169, 37608085, 72, 97, '2026-11-04'],
  ['F000472', 'Scott Franklin', 'R', 'house', 'FL', 186, 11800339, 97, 89, '2026-08-26'],
];

export function devStateRows() {
  return ROWS.map(([bioguide_id, member_name, party, chamber, state, trades, volume, buys, sells, last_trade]) => ({
    bioguide_id, member_name, party, chamber, state, trades, volume, buys, sells, last_trade,
  }));
}
