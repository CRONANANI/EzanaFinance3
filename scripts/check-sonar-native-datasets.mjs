/**
 * Agency rulings, public attention and campaign finance as Sonar sources (Dec 27 2026).
 * Synthetic rows through the pages' own normalizers, the real planner, no network, no model.
 *   npm run test:sonar-native-datasets
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  attentionChange,
  attentionEvidence,
  campaignEvidence,
  ruleActivity,
  ruleSectorOf,
  rulesEvidence,
} from '../src/lib/sonar/engine/native-datasets.js';
import { buildOverview } from '../src/lib/campaign-finance/aggregate.js';
import { understandDeterministic } from '../src/lib/sonar/understand/index.js';
import { liteResolution } from '../src/lib/sonar/research-mode-core.js';
import { buildResearchSpec } from '../src/lib/sonar/engine/research-spec.js';
import { planResearch } from '../src/lib/sonar/engine/planner.js';
import { DEFAULT_CONFIG, weightOf } from '../src/lib/sonar/engine/domains.js';
import { SOURCE_OPTIONS } from '../src/lib/sonar/research-controls.js';

const report = readFileSync(
  new URL('../src/components/sonar/research/ResearchReport.jsx', import.meta.url),
  'utf8',
);
const NATIVE = ['federal_rules', 'public_attention', 'campaign_finance'];
const day = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const END = '2026-12-24';
const plan = (q, entitledDatasets = ['echo', 'congress', 'macro']) => {
  const u = understandDeterministic(q);
  const r = liteResolution(u, []);
  const spec = buildResearchSpec(u, {
    query: q,
    resolution: r,
    depth: 'standard',
    now: new Date('2026-12-27T12:00:00Z'),
  });
  return planResearch(spec, r, { depth: 'standard', entitledDatasets }).tasks.map((t) => t.source);
};

test('the planner reads each dataset for its own questions, in other words too', () => {
  const cases = {
    federal_rules: [
      'What did the EPA propose? Show recent EPA rules',
      'Summarize recent federal rulemaking for banks',
      'Which proposed rules could affect chipmakers?',
    ],
    public_attention: [
      'Which consumer companies have rising public attention?',
      'Show Wikipedia page views for Costco',
    ],
    campaign_finance: [
      'Who has the most campaign cash in the Senate?',
      'How much do super PACs spend?',
      'Compare campaign contributions by party',
    ],
  };
  for (const [source, qs] of Object.entries(cases))
    for (const q of qs) assert.ok(plan(q).includes(source), `${q}: ${plan(q)}`);
});

test('and leaves every other question as it was', () => {
  for (const q of [
    'What moved US stocks in the latest session?',
    'Which companies spend the most on lobbying?',
    'Is NVIDIA profitable?',
    'How do interest rates affect stock prices?',
    'Which stocks are politicians buying?',
    'What is the rule of 40?',
    'Startup fundraising outlook for 2027',
  ])
    assert.ok(!plan(q).some((s) => NATIVE.includes(s)), `${q}: ${plan(q)}`);
});

test('access, controls, labels and an older saved config', () => {
  assert.ok(
    !plan('Which party has raised more campaign money?', ['echo']).includes('campaign_finance'),
  );
  for (const s of NATIVE) {
    assert.equal(SOURCE_OPTIONS.filter((o) => o.match?.test(s)).length, 1, s);
    assert.match(report, new RegExp(`\\b${s}: '`), s);
  }
  const old = { version: 'v0', weights: { company: { news: 1 } } };
  assert.equal(weightOf(old, 'regulation', 'federal_rules'), 1);
  assert.equal(DEFAULT_CONFIG.weights.campaign_finance.campaign_finance, 1);
  const src = readFileSync(
    new URL('../src/lib/sonar/engine/sources-native.js', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(src, /fetch\(|\.from\(/, 'reads the loaders the pages use');
});

/* ── agency rulings ───────────────────────────────────────────────────── */
const doc = (i, date, sectors, over = {}) => ({
  id: `2026-${i}`,
  title: `Rule ${i}`,
  documentType: 'RULE',
  sectors,
  primaryAgency: 'Environmental Protection Agency',
  publicationDate: date,
  effectiveDate: null,
  officialUrl: `https://www.federalregister.gov/d/2026-${i}`,
  ...over,
});
const register = {
  since: day(END, -60),
  until: END,
  lastPublished: END,
  complete: true,
  documents: [
    ...Array.from({ length: 20 }, (_, i) => doc(i, day(END, -i), ['energy'])),
    ...Array.from({ length: 10 }, (_, i) => doc(100 + i, day(END, -30 - i), ['energy'])),
    doc(200, END, ['healthcare'], { primaryAgency: 'Food and Drug Administration' }),
    doc(201, END, ['energy'], { documentType: 'NOTICE' }),
  ],
};

test('rules: counted in two equal windows, notices left out, coverage stated', () => {
  const energy = ruleActivity(register).find((a) => a.id === 'energy');
  assert.deepEqual([energy.recent, energy.prior], [20, 10]);
  const items = rulesEvidence(register, 'How could recent rules affect energy companies?');
  assert.match(items[0].text, /energy: 20 rules and proposed rules .* 10 in the 28 days before/);
  assert.match(items[0].text, /not that a particular company is affected/);
  assert.ok(items.slice(1).every((i) => i.url && !/Notice/.test(i.text)));
  const fda = rulesEvidence(register, 'What are the latest FDA rules?');
  assert.deepEqual(
    fda.slice(1).map((i) => i.title),
    ['Rule 200'],
  );
  assert.match(rulesEvidence({ ...register, complete: false }, '')[0].text, /Not all documents/);
  /* A window that does not reach back far enough is not compared. */
  assert.deepEqual(ruleActivity({ ...register, since: day(END, -40) }), []);
  assert.deepEqual(rulesEvidence(null, 'x'), []);
  assert.equal(ruleSectorOf('rules for chipmakers'), 'technology');
});

/* ── public attention ─────────────────────────────────────────────────── */
const topic = (id, label, recent, prior, drop = 0) => ({
  id,
  label,
  company_name: `${label}, Inc.`,
  article_title: `${label}, Inc.`,
  ticker: label.slice(0, 4).toUpperCase(),
  points: Array.from({ length: 56 }, (_, i) => ({
    date: day(END, i - 55),
    views: i < 28 ? prior : recent,
  })).filter((_, i) => i !== 40 || !drop),
});
test('attention: complete windows only, the article named, never demand', () => {
  const up = topic(1, 'Acme', 200, 100);
  assert.equal(attentionChange(up).change, 1);
  assert.equal(attentionChange(topic(2, 'Gap', 200, 100, 1)), null, 'one missing day');
  const data = { topics: [up, topic(3, 'Borealis', 50, 100)], through: END };
  const all = attentionEvidence(data, 'Which companies are getting the most public attention?');
  assert.match(all[0].text, /Largest rises: Acme \(article "Acme, Inc\."\)/);
  const one = attentionEvidence(data, 'How has public attention on Borealis changed?');
  assert.equal(one.length, 1);
  assert.match(one[0].text, /-50\.0% against the 28 days before/);
  assert.ok([...all, ...one].every((i) => /not sales, sentiment or demand/.test(i.text)));
  assert.deepEqual(attentionEvidence({ topics: [] }, 'x'), []);
});

/* ── campaign finance ─────────────────────────────────────────────────── */
const total = (id, party, receipts, more = {}) => ({
  bioguide_id: id,
  name: `Member ${id}`,
  party,
  office: 'S',
  state: 'CA',
  receipts,
  disbursements: receipts / 2,
  cash_on_hand_end_period: receipts / 4,
  individual_itemized_contributions: receipts / 2,
  other_political_committee_contributions: receipts / 10,
  coverage_end_date: '2026-11-23',
  ...more,
});
test('campaign money: sums match the page, outside spending kept apart, coverage stated', () => {
  const o = buildOverview({
    cycle: 2026,
    totals: [total('A1', 'D', 4e6), total('B2', 'R', 6e6), total('C3', 'R', 1e6)],
    outside: [
      {
        bioguide_id: 'B2',
        support_total: 1e6,
        oppose_total: 3e6,
        by_committee: [{ committeeId: 'X', committeeName: 'Group X', total: 4e6 }],
      },
    ],
  });
  const items = campaignEvidence(o, 'Which members raised the most campaign money?');
  assert.match(items[0].title, /raised the most/);
  assert.match(items[0].text, /2026 cycle.*: Member B2 .*\$6\.0M; Member A1 .*\$4\.0M/);
  assert.match(items.find((i) => /held/.test(i.title)).text, /raised \$11\.0M/);
  assert.ok(items.every((i) => /Challengers .* are not included/.test(i.text)));
  const against = campaignEvidence(o, 'Which members face the most outside spending against them?');
  assert.match(against[0].text, /Member B2 .*\$3\.0M/);
  assert.match(items.find((i) => /Outside/.test(i.title)).text, /not given to the campaigns/);
  assert.deepEqual(campaignEvidence(buildOverview({ cycle: 2026 }), 'x'), []);
});
