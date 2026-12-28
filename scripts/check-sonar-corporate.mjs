/**
 * Company events, leadership records, balance sheet and contractor exposure: what each record may
 * claim, and what a plan leaves out. Fixture records only, no network.
 *   npm run test:sonar-corporate
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventsFrom, itemSection, itemsOf, plainText } from '../src/lib/sonar/corporate/events.js';
import { factsFrom, pressReleaseUrl } from '../src/lib/sonar/corporate/filing-facts.js';
import {
  fromForm8k,
  fromInsiderFilings,
  fromMarkets,
  fromNews,
  isoDate,
  leadershipOf,
  personName,
  recordText,
  rolesIn,
} from '../src/lib/sonar/corporate/leadership.js';
import { balanceFrom, leadershipRecords } from '../src/lib/sonar/engine/sources-corporate.js';
import { setCacheClient } from '../src/lib/sonar/engine/cache.js';

test('an 8-K is typed and dated from its item numbers, exhibits alone are not an event', () => {
  assert.deepEqual(itemsOf('9.01'), []);
  assert.equal(itemsOf('9.01,5.02,2.02')[0].type, 'earnings');
  const list = eventsFrom(
    {
      filings: {
        recent: {
          form: ['8-K', '10-Q', '8-K/A', '8-K'],
          filingDate: ['2026-12-10', '2026-11-01', '2026-10-02', '2024-01-01'],
          reportDate: ['2026-12-07', '', '2026-09-30', '2023-12-30'],
          items: ['5.02,9.01', '', '2.01', '8.01'],
          accessionNumber: ['a', 'b', 'c', 'd'],
          primaryDocument: ['x.htm', 'y.htm', 'z.htm', 'w.htm'],
        },
      },
    },
    { since: '2026-01-01' },
  );
  assert.deepEqual(
    list.map((e) => [e.type, e.filedAt, e.eventDate, e.amended]),
    [
      ['leadership', '2026-12-10', '2026-12-07', false],
      ['acquisition', '2026-10-02', '2026-09-30', true],
    ],
  );
  assert.deepEqual(eventsFrom(null), []);
});

test('titles: a division president is not the president; "See Remarks" says nothing', () => {
  assert.deepEqual(
    rolesIn('President & CEO').map((r) => r.id),
    ['chief_executive', 'president'],
  );
  assert.deepEqual(rolesIn('President, Cloud Division'), []);
  assert.deepEqual(rolesIn('Senior Vice President'), []);
  assert.deepEqual(rolesIn('EVP, Pres. & CEO, BDS'), []);
  assert.deepEqual(rolesIn('CEO, North America'), []);
  assert.equal(rolesIn('CEO, President and Director')[0].id, 'chief_executive');
  assert.deepEqual(rolesIn('See Remarks'), []);
  assert.equal(personName('SMITH JANE A'), 'Jane A. Smith');
  assert.equal(isoDate('on January 1, 2027'), '2027-01-01');
});

const FILING = `<html><body><p>Item 5.02 Departure of Directors or Certain Officers</p>
<p>On December 7, 2026, John Doe notified the Board that he will retire as Chief Executive Officer, effective January 31, 2027.</p>
<p>On December 7, 2026, the Board appointed Jane Smith as Chief Executive Officer, effective February 1, 2027.</p>
<p>Item 9.01 Exhibits</p><p>On May 1, 2020 the Board appointed Someone Else as Chief Executive Officer.</p></body></html>`;

test('an announced appointment is not in effect until its date, and only the item is read', () => {
  const text = plainText(FILING);
  assert.doesNotMatch(itemSection(text, '5.02'), /Someone Else/);
  const read = (now) =>
    fromForm8k(text, { company: 'Acme', filedAt: '2026-12-10', url: 'https://www.sec.gov/a', now });
  const before = read(new Date('2026-12-28'));
  assert.deepEqual(
    before.map((r) => [r.person, r.status, r.effective]),
    [
      ['John Doe', 'announced', '2027-01-31'],
      ['Jane Smith', 'announced', '2027-02-01'],
    ],
  );
  assert.match(recordText(before[1]), /has not passed/);
  assert.equal(before[1].appointed, null);
  const after = read(new Date('2027-02-02'));
  assert.deepEqual(
    after.map((r) => r.status),
    ['departed', 'took_effect'],
  );
  assert.equal(after[1].appointed, '2027-02-01');
});

test('a news report or a market price never becomes the current chief', () => {
  const news = fromNews(
    [
      {
        title: 'Acme names Jane Smith CEO',
        published_utc: '2026-12-11T01:00:00Z',
        publisher_name: 'Wire',
      },
      { title: 'Acme CEO talks about chips', published_utc: '2026-12-12T01:00:00Z' },
    ],
    'Acme',
  );
  assert.equal(news.length, 1);
  const odds = fromMarkets(
    [
      {
        question: 'Will Jane Smith be the next Acme CEO?',
        probability: 0.97,
        platform: 'polymarket',
      },
    ],
    'Acme',
  );
  const none = leadershipOf([...news, ...odds], { company: 'Acme' });
  assert.equal(none.leader, null);
  assert.equal(none.state, 'not_established');
  assert.match(recordText(odds[0]), /An opinion, not a decision/);
  const seat = fromInsiderFilings(
    [
      {
        is_officer: true,
        reporter_title: 'Chief Executive Officer',
        reporter_name: 'DOE JOHN',
        filed_at: '2026-11-02',
        form_type: '4',
      },
      {
        is_officer: true,
        reporter_title: 'Chief Executive Officer',
        reporter_name: 'DOE JOHN',
        filed_at: '2026-10-02',
        form_type: '4',
      },
      {
        is_officer: false,
        reporter_title: 'CEO',
        reporter_name: 'NOT AN OFFICER',
        filed_at: '2026-12-02',
      },
    ],
    'Acme',
  );
  assert.equal(seat.length, 1);
  const s = leadershipOf([...seat, ...news], { company: 'Acme' });
  assert.equal(s.leader.person, 'John Doe');
  assert.equal(s.state, 'change_on_record');
  assert.match(s.note, /later record/);
  /* The title on an insider filing alone names a signature and its date, never the person now. */
  const alone = leadershipOf(seat, { company: 'Acme' });
  assert.equal(alone.state, 'last_seen');
  assert.match(alone.note, /does not show who holds the post today/);
  assert.match(recordText(alone.leader), /signed as Chief Executive Officer on 2026-11-02/);
  /* A company disclosure that has taken effect settles it, over an older signature. */
  const filed = fromForm8k(plainText(FILING), {
    company: 'Acme',
    filedAt: '2026-12-10',
    now: new Date('2027-02-02'),
  });
  const now = leadershipOf([...seat, ...filed], { company: 'Acme' });
  assert.equal(now.leader.person, 'Jane Smith');
  assert.equal(now.state, 'last_confirmed');
  assert.equal(now.confirmedOn, '2027-02-01');
  assert.match(now.note, /shows the day it covers and not the present/);
});

test('a post is followed through its filings: interim, moved dates, successors and departures', () => {
  const filed = (text, filedAt, now = '2027-06-01') =>
    fromForm8k(`Item 5.02 Officers\n${text}\nSignatures`, {
      company: 'Acme',
      filedAt,
      url: filedAt,
      now,
    });
  const at = (...rs) => leadershipOf(rs.flat(), { company: 'Acme', checkedThrough: '2027-06-01' });
  const interim = filed(
    'The Board appointed Ann Lee as interim Chief Executive Officer, effective March 1, 2027.',
    '2027-02-20',
  );
  const first = at(interim);
  assert.equal(first.leader.interim, true);
  assert.match(first.note, /as interim/);
  assert.match(first.note, /officer filings up to 2027-06-01 were checked/);
  const next = filed(
    'The Board appointed Bob Ray as Chief Executive Officer, effective May 1, 2027.',
    '2027-04-02',
  );
  const both = at(interim, next);
  assert.equal(both.leader.person, 'Bob Ray');
  assert.deepEqual(
    both.history.held.map((x) => [x.person, x.from, x.until]),
    [
      ['Ann Lee', '2027-03-01', '2027-05-01'],
      ['Bob Ray', '2027-05-01', null],
    ],
  );
  /* The start moved: one appointment, on the later date. */
  const moved = filed(
    'The Board appointed Bob Ray as Chief Executive Officer, effective May 20, 2027.',
    '2027-04-25',
  );
  const m = at(interim, next, moved);
  assert.equal(m.confirmedOn, '2027-05-20');
  assert.equal(m.records.filter((r) => r.status === 'superseded').length, 1);
  /* A signature by the same person confirms a later day; one by someone else does not settle it. */
  const signs = (name, filed_at) =>
    fromInsiderFilings(
      [{ is_officer: true, reporter_title: 'CEO', reporter_name: name, filed_at, form_type: '4' }],
      'Acme',
    );
  assert.equal(at(next, signs('RAY BOB', '2027-05-25')).confirmedOn, '2027-05-25');
  assert.equal(at(next, signs('OTHER JO', '2027-05-25')).state, 'change_on_record');
  const gone = filed(
    'Bob Ray resigned as Chief Executive Officer, effective May 28, 2027.',
    '2027-05-27',
  );
  const left = at(next, gone);
  assert.equal(left.state, 'left');
  assert.match(left.note, /No filing read here shows a successor/);
  assert.match(
    leadershipOf(next, { company: 'Acme', checkedThrough: '2027-06-01', unread: 2 }).note,
    /2 later officer filings could not be read/,
  );
});

/* ── what a filing says ────────────────────────────────────────────────── */

const RESULTS = plainText(`<p>Item 2.02 Results of Operations and Financial Condition</p>
<p>On October 28, 2026, Acme issued a press release announcing results. The release is furnished as Exhibit 99.1.</p>
<p>Item 5.02 Departure of Directors</p><p>On October 27, 2026, John Doe notified the Board that he will retire as Chief Financial Officer, effective March 31, 2027.</p><p>Signatures</p>`);
const RELEASE =
  plainText(`<p>Acme reported revenue of $12.4 billion for the third quarter, an increase of 18%.</p>
<p>For the fourth quarter, the company expects revenue between $13.0 billion and $13.4 billion.</p>
<p>These forward-looking statements are subject to risks and uncertainties that could change revenue by $1 billion.</p>`);
const EVENT = {
  items: [
    { item: '2.02', type: 'earnings' },
    { item: '5.02', type: 'leadership' },
  ],
  filedAt: '2026-10-28',
};

test('facts are the filing’s own sentences, with the dates and figures in them', () => {
  const r = factsFrom({ text: RESULTS, exhibit: RELEASE }, EVENT);
  assert.equal(r.read, 'filing_and_release');
  const kinds = r.facts.map((f) => f.kind);
  assert.ok(
    kinds.includes('results') && kinds.includes('guidance') && kinds.includes('leadership'),
  );
  const all = `${RESULTS} ${RELEASE}`.replace(/\n/g, ' ');
  for (const f of r.facts) assert.ok(all.includes(f.text), f.text);
  const lead = r.facts.find((f) => f.kind === 'leadership');
  assert.equal(lead.effective, '2027-03-31');
  assert.equal(lead.forward, true, 'not in effect when filed');
  assert.deepEqual(r.facts.find((f) => f.kind === 'results').amounts, ['$12.4 billion', '18%']);
  assert.equal(r.facts.find((f) => f.kind === 'guidance').forward, true);
  assert.ok(!r.facts.some((f) => /risks and uncertainties/.test(f.text)));
});

test('what was not read is said', () => {
  const none = factsFrom({ text: null }, EVENT);
  assert.equal(none.read, 'none');
  assert.equal(none.facts.length, 0);
  assert.match(factsFrom({ text: RESULTS }, EVENT).limits.join(' '), /press release was not read/);
  assert.match(
    factsFrom({ text: 'Nothing here.' }, EVENT).limits.join(' '),
    /section for item 2\.02 was not found/,
  );
});

test('only a file of the same filing on sec.gov is opened', () => {
  const at = 'https://www.sec.gov/Archives/edgar/data/1/2/main.htm';
  assert.equal(
    pressReleaseUrl('<a href="acme-ex991.htm">Press release</a>', at),
    'https://www.sec.gov/Archives/edgar/data/1/2/acme-ex991.htm',
  );
  for (const href of [
    'https://evil.example/ex991.htm',
    '/Archives/edgar/data/9/9/ex991.htm',
    'http://www.sec.gov/Archives/edgar/data/1/2/ex991.htm',
    '../3/ex991.htm',
  ])
    assert.equal(pressReleaseUrl(`<a href="${href}">Exhibit 99.1</a>`, at), null, href);
});

/* A stand-in for the database client: every table returns its rows and records what was read. */
export function stub(tables) {
  const read = [];
  const q = (rows) =>
    new Proxy(
      {},
      {
        get: (_, k) =>
          k === 'then'
            ? (ok, no) => Promise.resolve({ data: rows, error: null }).then(ok, no)
            : () => q(rows),
      },
    );
  return {
    read,
    from: (t) => {
      read.push(t);
      return q(tables[t] || []);
    },
  };
}

test('a plan without filings or prediction markets does not read them', async () => {
  setCacheClient(() => null);
  const admin = stub({
    news_articles_cache: [
      {
        title: 'Acme names Jane Smith CEO',
        published_utc: '2026-12-11T01:00:00Z',
        publisher_name: 'Wire',
      },
    ],
    prediction_market_index: [{ question: 'Next Acme CEO?', probability: 0.9 }],
    sec_insider_transactions: [
      {
        is_officer: true,
        reporter_title: 'CEO',
        reporter_name: 'DOE JOHN',
        filed_at: '2026-11-02',
      },
    ],
  });
  const r = await leadershipRecords(
    { ticker: 'ACME', name: 'Acme Holdings', filings: false, markets: false },
    { admin, ms: 800 },
  );
  assert.deepEqual(admin.read, ['news_articles_cache']);
  assert.equal(r.layout.leadership.leader, null);
  assert.ok(!JSON.stringify(r).includes('Prediction market'));
  const all = await leadershipRecords(
    { ticker: 'ACME', name: 'Acme Holdings' },
    { admin, ms: 800 },
  );
  assert.equal(all.layout.leadership.leader.person, 'John Doe');
  assert.match(all.items.map((i) => i.text).join(' '), /not a company decision/);
});

test('a balance sheet uses one date, and debt that is not complete gives no net cash', () => {
  const at = '2026-09-26';
  const row = (concept, value, period_end = at) => ({ concept, value, period_end });
  const b = balanceFrom([
    row('assets', 100),
    row('liabilities', 60),
    row('equity', 40),
    row('cash', 20),
    row('debt_long_term_total', 30),
    row('cash', 99, '2025-09-27'),
    row('assets', 90, '2025-09-27'),
  ]);
  assert.equal(b.asOf, at);
  assert.equal(b.cash, 20);
  assert.equal(b.liabilitiesOverAssets, 0.6);
  if (b.debtStatus !== 'complete') assert.equal(b.netCash, null);
  assert.equal(balanceFrom([]), null);
});
