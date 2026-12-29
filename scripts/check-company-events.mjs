/**
 * Lists of company filings, and answers that never send their reader elsewhere (Dec 29 2026).
 * The filings are written for this test in the shape filings use, with invented people and companies. The migration
 * runs as written on a throwaway local Postgres. No network, no model.
 *   npm run test:company-events
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
import { fakeAdmin } from './lib/fake-admin.mjs';
import { officerChanges, officerSection } from '../src/lib/sonar/corporate/officer-changes.js';
import {
  eventScreenAsk,
  officerRows,
  screenAnswer,
  screenGap,
  screenLimits,
  screenReport,
  screenWindow,
} from '../src/lib/sonar/corporate/event-screen.js';
import { readEventScreen } from '../src/lib/sonar/corporate/event-screen-read.js';
import { membersFrom } from '../src/lib/filings/index-companies.js';
import { filingsOf, ingestEvents } from '../src/lib/filings/events-8k.js';
import {
  guardDeep,
  guardReferrals,
  NOT_ANSWERED,
  sendsAway,
  withoutReferrals,
} from '../src/lib/sonar/answer-guard.js';
import { panelComponents } from '../src/lib/sonar/presentation/panel-components.js';
import { plainText } from '../src/lib/sonar/corporate/events.js';
import { windowSpec } from '../src/lib/sonar/insider-windows.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const NOW = new Date('2026-12-29T15:00:00Z');
const ASKED =
  'which s&p 500 companies filed an 8-K announcing a CFO departure within the last six months?';
const one = (s, company = 'Test Corp') =>
  officerChanges(s, { company }).changes.map((c) => [c.change, c.person, c.role, c.effective]);

/* ── item 5.02 ─────────────────────────────────────────────────────────── */

test('officers: who leaves, who joins, which post and from when', () => {
  assert.deepEqual(
    one(
      'On October 3, 2026, Jane A. Doe, Executive Vice President and Chief Financial Officer of Test Corp (the “Company”), notified the Company of her decision to resign effective November 15, 2026.',
    ),
    [['leaves', 'Jane A. Doe', 'chief_financial', '2026-11-15']],
  );
  assert.deepEqual(
    one(
      'The Board of Directors appointed Mark Roe as Chief Financial Officer, effective December 1, 2026, succeeding Jane Doe.',
    ),
    [
      ['joins', 'Mark Roe', 'chief_financial', '2026-12-01'],
      ['leaves', 'Jane Doe', 'chief_financial', '2026-12-01'],
    ],
  );
  const both = officerChanges(
    "Effective November 2, 2026, Kevin O'Brien ceased serving as Chief Financial Officer of the Company and Laura Chen was appointed interim Chief Financial Officer.",
    { company: 'Test Corp' },
  ).changes;
  assert.deepEqual(both.map((c) => [c.change, c.person, c.interim]).sort(), [
    ['joins', 'Laura Chen', true],
    ['leaves', "Kevin O'Brien", false],
  ]);
  assert.deepEqual(
    one(
      'On December 1, 2026, the Company and Susan Park, the Company’s Chief Executive Officer, agreed that she will step down from her position effective January 4, 2027.',
    ),
    [['leaves', 'Susan Park', 'chief_executive', '2027-01-04']],
  );
});

test('officers: a clause, a past job, another company’s officer and a pay award are not a departure', () => {
  for (const s of [
    'If Mr. Smith resigns for Good Reason, he would be entitled to severance as Chief Financial Officer.',
    'Prior to joining the Company, Ms. Roe served as Chief Financial Officer of Other Corp from 2019 to 2024.',
    'On September 1, 2026, Mary Jones, who is the Chief Financial Officer of Acme Industries, resigned as a director of the Company.',
    'The Compensation Committee approved a retention award for Jane Doe, Chief Financial Officer, that vests on January 1, 2028.',
  ])
    assert.deepEqual(one(s), [], s);
});

test('officers: a departure nobody is named for is unclear, not absent', () => {
  const r = officerChanges(
    'On July 1, 2026, the Company reported on the departure of its Chief Financial Officer and the search for a successor.',
    { company: 'Test Corp' },
  );
  assert.deepEqual([r.changes.length, r.state], [0, 'unclear']);
  assert.equal(officerChanges('').state, 'unclear');
});

test('officers: as real filings put it, with invented people', () => {
  const says = (s, x = {}) =>
    officerChanges(s, { company: 'Test Corp', filedAt: '2026-10-05', ...x })
      .changes.filter((c) => c.role === 'chief_financial')
      .map((c) => [c.change, c.person, c.interim, c.effective]);
  /* A line that breaks in the middle, "Mr.", and a date named once and used after. */
  assert.deepEqual(
    says(
      'On October 1, 2026, Ivo Marlow notified Test Corp (the\n"Company") that he will step down as Executive\nVice President and Chief Financial Officer, effective on March 1, 2027 (the "Transition Date").\nThe Board promoted Nell Harker, currently Senior Vice President, to the position of Chief Financial Officer, effective on the Transition Date. Mr.\nMarlow will assist with the transition.',
    ),
    [
      ['leaves', 'Ivo Marlow', false, '2027-03-01'],
      ['joins', 'Nell Harker', false, '2027-03-01'],
    ],
  );
  /* The officer takes another post and somebody takes theirs. */
  assert.deepEqual(
    says(
      'Nell Harker, Executive Vice President and Chief Financial Officer of the Company, has been appointed Chief Executive Officer. Ivo Marlow has been appointed Chief Financial Officer of the Company.',
    ).sort(),
    [
      ['joins', 'Ivo Marlow', false, null],
      ['leaves', 'Nell Harker', false, null],
    ],
  );
  /* An interim holder who gives way. */
  assert.deepEqual(
    says(
      "Test Corp appointed Ivo Marlow as Chief Financial Officer, effective November 30, 2026. Mr. Marlow succeeds Una F. Pell, who has served as the Company's Interim Chief Financial Officer since June 1, 2026.",
    ),
    [
      ['joins', 'Ivo Marlow', false, '2026-11-30'],
      ['leaves', 'Una F. Pell', true, null],
    ],
  );
  for (const s of [
    /* The post only describes the person. */
    "The Board appointed Nell Harker, the Company's Chief Financial Officer, as interim principal accounting officer. In connection with her appointment, Ms. Harker will not receive additional compensation.",
    "Nell Harker, the Company's Chief Financial Officer, will no longer also act as principal accounting officer.",
    "Mr. Marlow will assume the position of special advisor to the Company's Chief Financial Officer.",
    /* Another company, a part of this one, a deputy, earlier years. */
    "Ivo Marlow, OtherCo's Senior Vice President, Chief Financial Officer and Treasurer, will depart from OtherCo effective January 1, 2027.",
    'Una Pell has been appointed as Business Unit Chief Financial Officer, effective January 1, 2027.',
    'The Board elected Una Pell as Chief Accounting Officer and Deputy Chief Financial Officer of the Company.',
    'Ms. Pell retired as president and chief financial officer of Acme Insight, Inc. in April 2026.',
  ])
    assert.deepEqual(says(s), [], s);
  /* An award, months after the appointment it goes back to. */
  assert.deepEqual(
    says(
      'In connection with the appointment of Ivo Marlow as Chief Financial Officer effective July 1, 2026, the Committee approved an award.',
      { filedAt: '2026-11-25' },
    ),
    [],
  );
  assert.match(
    plainText('<p>Max Brod&#233;n and Ren&eacute;e Pell</p>'),
    /Max Brodén and Renée Pell/,
  );
});

test('officers: a chief executive of a part, of another company, or who also takes the chair', () => {
  const says = (s, x = {}) =>
    officerChanges(s, { company: 'Harbor Foods Inc', filedAt: '2026-10-05', ...x })
      .changes.filter((c) => c.role === 'chief_executive')
      .map((c) => [c.change, c.person, c.effective]);
  /* None of these changes who runs the company. */
  for (const s of [
    'The Company announced that Nell Harker will become Chief Executive Officer of Harbor Asset Management, Inc., a subsidiary of the Company, effective January 1, 2027.',
    'On October 1, 2026, Ivo Marlow, Executive Vice President and Chief Executive Officer, Marine of Harbor Foods Inc (the "Company"), elected to resign from the Company effective as of December 1, 2026.',
    'The Company appointed Nell Harker, the current CEO of its Northern operations, as Chief Commercial Officer, effective November 1, 2026.',
    'Mr. Ivo Marlow is departing to assume a CEO role at a long-standing partner of the Company, effective November 1, 2026.',
    'Ivo Marlow resigned from his position as Bluefin CEO and all other positions effective October 1, 2026.',
    "The Board has appointed Nell Harker, the Company's President and Chief Executive Officer, to succeed Mr. Marlow as Chairman of the Board, effective January 1, 2027.",
    'Ivo Marlow, who currently serves as President and Chief Executive Officer, and as a director of Northern Harbor Company ("NHC"), has been elected a director. Mr. Marlow has served as Chief Executive Officer of NHC since 2021 and will resign from that position effective December 14, 2026.',
    'If, during the Performance Period, Mr. Ivo Marlow ceases to serve as Chief Executive Officer of the Company, the units remain outstanding.',
  ]) {
    const r = officerChanges(s, { company: 'Harbor Foods Inc', filedAt: '2026-10-05' });
    assert.deepEqual(says(s), [], s);
    assert.ok(!(r.state === 'unclear' && r.posts.includes('chief_executive')), s);
  }
  /* These do. */
  assert.deepEqual(
    says(
      'On October 1, 2026, the Board elected Nell Harker Chief Executive Officer of the Company effective January 1, 2027. Ms. Harker succeeds Ivo Marlow, who is retiring as Chief Executive Officer.',
    ),
    [
      ['joins', 'Nell Harker', '2027-01-01'],
      ['leaves', 'Ivo Marlow', null],
    ],
  );
  assert.deepEqual(
    says(
      'The Board appointed Nell Harker, 58, Chief Executive Officer ("CEO"), effective as of October 10, 2026.',
    ),
    [['joins', 'Nell Harker', '2026-10-10']],
  );
  assert.deepEqual(
    says(
      'On October 1, 2026, Ivo Marlow, Chief Executive Officer of the Company, notified the Board that he will retire from the Company effective March 1, 2027.',
    ),
    [['leaves', 'Ivo Marlow', '2027-03-01']],
  );
  assert.deepEqual(
    says(
      'The Board elected Nell Harker as Chief Executive Officer, effective January 1, 2027. At that time, Chairman and Chief Executive Officer Ivo Marlow will transition to Executive Chairman.',
    ).map((c) => c.slice(0, 2)),
    [
      ['joins', 'Nell Harker'],
      ['leaves', 'Ivo Marlow'],
    ],
  );
  assert.deepEqual(
    says(
      "The Company announced the passing of Ivo Marlow, the Company's Chief Executive Officer. The Board appointed Nell Marlow, age 38, to serve as Chief Executive Officer, effective October 3, 2026.",
    ).map((c) => c.slice(0, 2)),
    [
      ['leaves', 'Ivo Marlow'],
      ['joins', 'Nell Marlow'],
    ],
    'two people with one surname',
  );
  assert.deepEqual(
    says(
      'On October 2, 2026, the Board of Directors reinstated Ivo Marlow as Chief Executive Officer, effective immediately.',
    ).map((c) => c.slice(0, 2)),
    [['joins', 'Ivo Marlow']],
  );
});

test('officers: the section ends at the next item, not at an item named in a sentence', () => {
  const s = officerSection(
    'Item 5.02 Departure of Directors or Certain Officers; Election of Directors.\nAs described in Item 1.01 above, Jane Doe resigned.\nItem 9.01 Exhibits\nNothing.',
  );
  assert.equal(s, 'As described in Item 1.01 above, Jane Doe resigned.');
});

/* ── the question ──────────────────────────────────────────────────────── */

test('the question that failed is read as a list, with its period', () => {
  const a = eventScreenAsk(ASKED, NOW);
  assert.deepEqual(
    [a.kind, a.post, a.change, a.window, a.stated],
    ['officer', 'chief_financial', 'leaves', 'rolling:180', true],
  );
  assert.equal(screenWindow('rolling:180', NOW).from, '2026-06-29');
  assert.equal(screenWindow('rolling:60', new Date('2026-04-30T15:00:00Z')).from, '2026-02-28');
  assert.equal(windowSpec('over the last three weeks', NOW), 'rolling:21');
  const b = eventScreenAsk('Which companies lost their CEO?', NOW);
  assert.deepEqual([b.post, b.window, b.stated], ['chief_executive', 'rolling:180', false]);
  assert.equal(
    eventScreenAsk('List S&P 500 companies that changed auditors in 2026', NOW).item,
    '4.01',
  );
  assert.equal(eventScreenAsk('Which companies restated earnings this year?', NOW).item, '4.02');
  assert.equal(
    eventScreenAsk('Any S&P 500 tech companies with a new CFO since September?', NOW).group.id,
    'Information Technology',
  );
  assert.equal(eventScreenAsk('What companies filed an 8-K about a buyback?', NOW).kind, 'untyped');
});

test('questions that are about something else are left alone', () => {
  for (const q of [
    'Why did the CFO of Nvidia leave?',
    'How do stocks perform after a CFO departure?',
    'Which CFOs bought their own stock?',
    'Which cybersecurity companies are growing fastest?',
    'Which companies on my watchlist lost a CFO?',
    'Who has the highest margins in the S&P 500?',
    'Which stocks left the S&P 500 this year?',
    'Which leadership stocks lost momentum in the S&P 500?',
    'What is an 8-K?',
    'Which semiconductor companies have operating margins above 25%?',
  ])
    assert.equal(eventScreenAsk(q, NOW), null, q);
});

/* ── the companies ─────────────────────────────────────────────────────── */

test('companies: one row per company number, share classes joined, rights left out, gaps named', () => {
  const map = {
    0: { cik_str: 1, ticker: 'GOOGL', title: 'ALPHABET' },
    1: { cik_str: 2, ticker: 'BRK-B', title: 'BERKSHIRE' },
    2: { cik_str: 3, ticker: 'ALLE', title: 'ALLEGION' },
  };
  const { members, unmatched } = membersFrom(
    [
      { name: 'Alphabet Inc', cusip: 'A', ticker: 'GOOGL', asset_category: 'EC' },
      { name: 'Alphabet Inc', cusip: 'B', ticker: 'GOOG', asset_category: 'EC' },
      { name: 'Berkshire Hathaway Inc', cusip: 'C', ticker: 'BRK.B', asset_category: 'EC' },
      { name: 'Allegion plc', cusip: 'G0176J109', ticker: null, asset_category: 'EC' },
      { name: 'Some rights', cusip: null, ticker: null, asset_category: 'EC' },
      { name: 'Unknown Corp', cusip: 'Z', ticker: 'ZZZZ', asset_category: 'EC' },
      { name: 'Cash', cusip: 'Y', ticker: null, asset_category: 'STIV' },
    ],
    map,
  );
  assert.deepEqual(
    members.map((m) => m.cik),
    ['1', '2', '3'],
  );
  assert.deepEqual(unmatched, ['Unknown Corp']);
});

/* ── the job ───────────────────────────────────────────────────────────── */

const recent = (rows) => ({
  form: rows.map((r) => r[0]),
  filingDate: rows.map((r) => r[1]),
  reportDate: rows.map((r) => r[1]),
  items: rows.map((r) => r[2]),
  accessionNumber: rows.map((r) => r[3]),
  primaryDocument: rows.map(() => 'doc.htm'),
  acceptanceDateTime: rows.map(() => null),
});

test('a bank whose list comes in parts is read back to the start of the period', async () => {
  const asked = [];
  const { events, from } = await filingsOf('9', '2024-12-28', {
    list: async () => ({
      filings: {
        recent: recent([['8-K', '2026-12-01', '5.02', 'n-1']]),
        files: [
          { name: 'old.json', filingFrom: '2019-01-01', filingTo: '2024-01-01' },
          { name: 'mid.json', filingFrom: '2024-01-02', filingTo: '2026-10-01' },
        ],
      },
    }),
    part: async (u) => {
      asked.push(u);
      return recent([
        ['8-K', '2026-09-01', '5.02,9.01', 'n-2'],
        ['8-K', '2024-02-01', '5.02', 'n-3'],
        ['424B2', '2026-08-01', '', 'n-4'],
      ]);
    },
  });
  assert.equal(asked.length, 1);
  assert.deepEqual([events.map((e) => e.accession), from], [['n-1', 'n-2'], '2024-12-28']);
});

const html = (body) =>
  `<html><body><p>Item 5.02 Departure of Directors or Certain Officers</p><p>${body}</p><p>SIGNATURES</p></body></html>`;

test('job: loads, reads, counts what it could not read, and the next run fetches nothing again', async () => {
  const cos = Array.from({ length: 500 }, (_, i) => ({ cik: String(1000 + i), ticker: `T${i}` }));
  const alpha = (i) => String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
  cos.forEach((c, i) => {
    c.ticker = `Q${alpha(i)}`;
  });
  const tables = {
    sec_etf_funds: [{ series_id: 'S1', ticker: 'VOO', report_date: '2026-09-30' }],
    sec_etf_holdings: cos.map((c, i) => ({
      series_id: 'S1',
      report_date: '2026-09-30',
      line_no: i,
      name: `Company ${alpha(i)} Inc`,
      cusip: `X${i}`,
      ticker: c.ticker,
      asset_category: 'EC',
    })),
    index_companies: [],
    company_filing_events: [],
    officer_changes: [],
    company_industry: [],
  };
  const admin = fakeAdmin(tables, {
    rpc: {
      save_officer_changes: (a) => {
        const f = tables.company_filing_events.find((e) => e.accession_no === a.p_accession);
        Object.assign(f, {
          officer_state: a.p_state,
          officer_text: a.p_text,
          officer_posts: a.p_posts,
          officer_parser: a.p_parser,
        });
        tables.officer_changes = tables.officer_changes.filter(
          (c) => c.accession_no !== a.p_accession,
        );
        a.p_changes.forEach((c, i) =>
          tables.officer_changes.push({
            accession_no: a.p_accession,
            line_no: i,
            cik: f.cik,
            ticker: f.ticker,
            filed_at: f.filed_at,
            ...c,
          }),
        );
      },
    },
  });
  const seen = [];
  const real = globalThis.fetch;
  const setT = globalThis.setTimeout;
  /* The limiter's waits, without the waiting. */
  globalThis.setTimeout = (f, ms, ...x) => setT(f, ms < 1500 ? 0 : ms, ...x);
  globalThis.fetch = async (url) => {
    const u = String(url);
    seen.push(u);
    const json = (x) => new Response(JSON.stringify(x), { status: 200 });
    if (u.includes('company_tickers'))
      return json(
        Object.fromEntries(
          cos.map((c, i) => [i, { cik_str: Number(c.cik), ticker: c.ticker, title: c.ticker }]),
        ),
      );
    if (u.includes('/submissions/')) {
      const n = Number(u.match(/CIK0*(\d+)/)[1]) - 1000;
      const by = {
        0: [['8-K', '2026-10-05', '5.02', '0-1']],
        1: [
          ['8-K', '2026-12-02', '5.02', '1-2'],
          ['8-K', '2026-08-03', '5.02,9.01', '1-1'],
        ],
        2: [['8-K', '2026-11-01', '5.02', '2-1']],
        3: [['8-K', '2026-11-10', '4.01', '3-1']],
        4: [['8-K', '2025-06-10', '5.02', '4-1']],
        5: [['8-K', '2026-09-10', '5.02', '5-1']],
      };
      return json({ filings: { recent: recent(by[n] || [['10-K', '2026-02-01', '', `x-${n}`]]) } });
    }
    const doc = {
      '01': 'On October 3, 2026, Jane Doe, Chief Financial Officer of the Company, notified the Company of her decision to resign effective November 15, 2026.',
      11: 'On August 1, 2026, John Smith informed the Company that he will retire as Chief Financial Officer effective December 31, 2026.',
      12: 'On December 1, 2026, the Board appointed Mark Roe as Chief Financial Officer, effective January 1, 2027, to succeed John Smith.',
      21: 'The Company announced the departure of its Chief Financial Officer and is searching for a successor.',
      41: 'On June 9, 2025, Ann Lee resigned as Chief Financial Officer of the Company.',
    }[
      u
        .match(/\/(\d)(\d)\/doc\.htm$/)
        ?.slice(1)
        .join('')
    ];
    return doc ? new Response(html(doc), { status: 200 }) : new Response('no', { status: 503 });
  };
  try {
    const left = () => 200_000;
    const a = await ingestEvents({ admin, left, now: NOW });
    assert.deepEqual([a.members.members, a.lists, a.filings], [500, 500, 7]);
    assert.deepEqual([a.read, a.unclear, a.still_to_read], [5, 1, 1]);
    const n = seen.length;
    const b = await ingestEvents({ admin, left, now: new Date(NOW.getTime() + 36e5) });
    assert.deepEqual([b.lists, b.members.state, seen.length - n], [0, 'kept', 1]);
    /* A newer reader works on the stored text; only a filing that lost a letter is opened again. */
    const stored = tables.company_filing_events.filter((e) => e.officer_parser);
    for (const e of stored) e.officer_parser = 1;
    stored[0].officer_text = stored[0].officer_text.replace(/Doe|Smith/, 'Do n');
    const m = seen.length;
    const again = await ingestEvents({ admin, left, now: NOW });
    assert.deepEqual([again.reread, seen.length - m], [5, 2]);
    assert.equal(
      tables.company_filing_events.find((e) => e.accession_no === '5-1').officer_state,
      'unreadable',
    );
  } finally {
    globalThis.fetch = real;
    globalThis.setTimeout = setT;
  }

  /* The question, from what the job stored. */
  const d = await readEventScreen(admin, eventScreenAsk(ASKED, NOW), { now: NOW });
  assert.deepEqual(
    d.rows.map((r) => [r.ticker, r.person, r.filedAt, r.effective, r.successor?.person || null]),
    [
      [cos[0].ticker, 'Jane Doe', '2026-10-05', '2026-11-15', null],
      [cos[1].ticker, 'John Smith', '2026-08-03', '2026-12-31', 'Mark Roe'],
    ],
    'one row for a departure told twice, and none from before the period',
  );
  assert.equal(d.unclear.length, 2);
  const said = screenAnswer(d);
  assert.match(
    said.text,
    /^2 S&P 500 companies filed a Form 8-K saying that a chief financial officer is leaving/,
  );
  assert.match(said.text, /Jane Doe, filed Oct 5, 2026, effective Nov 15, 2026/);
  assert.ok(screenLimits(d).some((l) => /2 filings mention the post/.test(l)));
  assert.ok(screenLimits(d).some((l) => /held on Sep 30, 2026/.test(l)));
  const report = screenReport(d, ASKED);
  assert.deepEqual(report.executiveConclusion.markers, ['S1', 'S2']);
  const [chart] = panelComponents({ eventScreen: d }, []).charts;
  assert.deepEqual(
    [chart.id, chart.total, chart.rows.at(-1).status],
    ['eventScreen', 4, 'Not counted'],
  );

  const auditors = await readEventScreen(
    admin,
    eventScreenAsk('Which S&P 500 companies changed auditors this year?', NOW),
    { now: NOW },
  );
  assert.match(screenAnswer(auditors).text, /^1 S&P 500 company changed its auditor/);
  const none = await readEventScreen(
    admin,
    eventScreenAsk('Which S&P 500 companies restated earnings this year?', NOW),
    { now: NOW },
  );
  assert.match(
    screenAnswer(none).text,
    /^No S&P 500 company said that earlier financial statements/,
  );
  const early = await readEventScreen(
    admin,
    eventScreenAsk('Which S&P 500 companies lost a CFO in 2015?', NOW),
    { now: NOW },
  );
  assert.equal(early.status, 'before');
  assert.match(screenGap(early), /records start on/);
});

test('nothing stored is a gap, said in one line, and never a list of nothing', async () => {
  for (const tables of [{}, { index_companies: [] }]) {
    const d = await readEventScreen(fakeAdmin(tables), eventScreenAsk(ASKED, NOW), { now: NOW });
    assert.equal(d.status, 'missing');
    assert.equal(screenAnswer(d), null);
    assert.ok(!sendsAway(screenGap(d)));
  }
});

test('an interim holder gives way to the permanent successor', () => {
  const c = (x) => ({
    cik: '1',
    role: 'chief_financial',
    effective: null,
    quote: 'q',
    interim: false,
    ...x,
  });
  const [r] = officerRows(
    { kind: 'officer', post: 'chief_financial', change: 'leaves' },
    [
      c({ accession_no: 'a', filed_at: '2026-08-01', change: 'leaves', person: 'Jane Doe' }),
      c({
        accession_no: 'a',
        filed_at: '2026-08-01',
        change: 'joins',
        person: 'Ann Lee',
        interim: true,
      }),
      c({ accession_no: 'b', filed_at: '2026-10-01', change: 'joins', person: 'Mark Roe' }),
    ],
    {
      from: '2026-07-01',
      to: '2026-12-29',
      filings: new Map(),
      companies: new Map([['1', { ticker: 'T', company: 'Test' }]]),
    },
  );
  assert.deepEqual([r.successor.person, r.successor.interim], ['Mark Roe', false]);
  assert.equal(r.returned, null);
  const [back] = officerRows(
    { kind: 'officer', post: 'chief_financial', change: 'leaves' },
    [
      c({ accession_no: 'a', filed_at: '2026-08-01', change: 'leaves', person: 'Jane Doe' }),
      c({ accession_no: 'b', filed_at: '2026-08-20', change: 'joins', person: 'Jane Doe' }),
    ],
    {
      from: '2026-07-01',
      to: '2026-12-29',
      filings: new Map(),
      companies: new Map([['1', { ticker: 'T', company: 'Test' }]]),
    },
  );
  assert.deepEqual([back.returned, back.successor], ['2026-08-20', null]);
});

/* ── no answer sends its reader elsewhere ──────────────────────────────── */

const FAILED = `Unable to answer; requires real-time SEC filing search outside this research scope.

To find CFO departures, search the SEC EDGAR full-text search for Item 5.02 filings. You could also use Bloomberg, FactSet or your broker's news feed.`;

test('the answer that was given is no answer', () => {
  assert.deepEqual(withoutReferrals(FAILED), { text: null, removed: 2, empty: true });
  assert.ok(!sendsAway(NOT_ANSWERED));
});

test('a referral is cut and the rest stays; naming a source is not a referral', () => {
  const g = withoutReferrals(
    'Revenue rose 60% in the quarter, according to Reuters. Margins held near 75% as data center sales led. For more detail, check Yahoo Finance.',
  );
  assert.equal(
    g.text,
    'Revenue rose 60% in the quarter, according to Reuters. Margins held near 75% as data center sales led.',
  );
  for (const s of [
    'Bloomberg reported that the company will cut 500 jobs.',
    'Investors use FactSet estimates to compare.',
    'The company files its reports with the SEC every quarter.',
    'Morningstar is best known for fund ratings, and its margins expanded.',
    'Google parent Alphabet grew cloud revenue 30%.',
    'Members of Congress must file a report within 45 days.',
  ])
    assert.equal(sendsAway(s), false, s);
  for (const s of [
    'You can find this in the SEC EDGAR database.',
    'Consult your broker or a financial data provider.',
    "Check the company's investor relations page for the announcement.",
    'This information is available through Bloomberg or FactSet.',
    'Users would need to search EDGAR directly.',
  ])
    assert.equal(sendsAway(s), true, s);
});

test('a research report and a structured one are held to the same rule', () => {
  const r = {
    executiveConclusion: { text: FAILED },
    keyFindings: [],
    limitations: ['Search EDGAR for later filings.', 'Coverage starts in 2024.'],
    takeaways: ['Consult Bloomberg for details.'],
  };
  assert.deepEqual(guardReferrals(r), { removed: 4, empty: true });
  assert.deepEqual([r.limitations, r.takeaways], [['Coverage starts in 2024.'], []]);
  const s = guardDeep({
    sections: [
      {
        body: 'Sales rose by a tenth in the year to June. You should check Bloomberg for the consensus figures.',
      },
    ],
    sources: [{ title: 'Check Bloomberg for the consensus figures and nothing else' }],
  });
  assert.equal(s.sections[0].body, 'Sales rose by a tenth in the year to June.');
  assert.match(s.sources[0].title, /Bloomberg/);
});

test('every place that writes an answer has the rule and the check', () => {
  const pipe = read('src/lib/sonar/landing-pipeline.js');
  assert.equal(pipe.split('${NO_REFERRAL}').length - 1, 2);
  assert.match(pipe, /const own = withoutReferrals\(res\.text\)/);
  assert.match(read('src/lib/sonar/engine/findings.js'), /- \$\{NO_REFERRAL\}/);
  assert.match(read('src/lib/sonar/engine/engine.js'), /guardReferrals\(report\)/);
  assert.match(read('src/app/api/sonar/query/route.js'), /withoutReferrals\(guarded\.text\)/);
  assert.match(read('src/lib/sonar/groundingGuard.js'), /sendsAway\(sentence\)/);
  /* No answer, no charge: the reservation is released before the reason is sent. */
  const route = read('src/app/api/sonar/landing-query/route.js');
  assert.ok(
    route.indexOf('if (result.notAnswered)') >
      route.indexOf("answered: Boolean(result.answer) }) === 'release'"),
  );
  assert.match(
    read('src/app/api/sonar/research/route.js'),
    /answered && !run\.clarification && !run\.notAnswered/,
  );
});

/* ── the database ──────────────────────────────────────────────────────── */

const pg = await startPg();
test(
  'migration: runs twice, keeps a filing’s reading whole, and only the server reads or writes',
  { skip: !pg && 'no local Postgres' },
  () => {
    const sql = read('supabase/migrations/20261229160000_company_filing_events.sql');
    pg.sql(sql);
    pg.sql(sql);
    pg.sql(`insert into index_companies (index_id, cik, ticker, company, as_of, source) values ('sp500','1','T','Test','2026-09-30','x');
    insert into company_filing_events (accession_no, cik, ticker, form, filed_at, items, url, officer_state)
    values ('a','1','T','8-K','2026-10-01','{5.02}','https://x','pending');`);
    const save = (rows) =>
      `select save_officer_changes('a','read','text','{chief_financial}',1,'${JSON.stringify(rows)}'::jsonb)`;
    const row = (person) => ({
      person,
      role: 'chief_financial',
      change: 'leaves',
      effective: '2026-11-15',
      quote: 'q',
    });
    assert.match(String(pg.sql(`set role service_role; ${save([row('A B'), row('C D')])}`)), /2/);
    pg.sql(save([row('A B')]));
    assert.match(String(pg.sql('select count(*), max(person) from officer_changes')), /1\|A B/);
    assert.throws(() => pg.sql(save([{ ...row('A B'), change: 'sideways' }])));
    assert.match(
      String(pg.sql('select count(*) from officer_changes')),
      /1/,
      'a refused reading leaves the one before it',
    );
    for (const who of ['anon', 'authenticated']) {
      for (const t of ['index_companies', 'company_filing_events', 'officer_changes'])
        assert.throws(
          () => pg.sql(`set role ${who}; select * from ${t}`),
          /permission denied/,
          `${who} ${t}`,
        );
      assert.throws(() => pg.sql(`set role ${who}; ${save([])}`), /permission denied/);
    }
  },
);
test.after(() => pg?.stop());
