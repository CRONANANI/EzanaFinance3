/**
 * Sonar 6.7 architectural repair (Nov 30 2026): the live semiconductor screen regression.
 *
 * The fixture `live-semis-screen` (src/lib/sonar/dashboard/fixtures.js) is the production run
 * a9baf844 as it reached the reader: the computed screen plus the unrelated retrieval the plan
 * added and the writer's false sentences. This script runs it through the same path the
 * board takes (ownership -> candidate pool -> composeDashboard -> validate) and asserts the
 * approved decisions. The rendered page at six widths is checked separately by
 * scripts/sonar-live-regression-browser.mjs (Playwright, needs the dev server).
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-live-regression.mjs
 *
 * Deterministic: no network, no model call (the no-LLM guard fails the run on any request).
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const C = await import('../src/lib/sonar/dashboard/compose.js');
const Fx = await import('../src/lib/sonar/dashboard/fixtures.js');
const O = await import('../src/lib/sonar/dashboard/ownership.js');
const SC = await import('../src/lib/sonar/dashboard/screen-charts.js');
const U = await import('../src/lib/sonar/dashboard/units.js');
const RB = await import('../src/lib/sonar/research-board.js');
const DS = await import('../src/lib/sonar/desk-summary.js');
const SD = await import('../src/lib/sonar/composer/screen-detail.js');
const AS = await import('../src/lib/sonar/composer/analytics-server.js');
const { planPresentation } = await import('../src/lib/sonar/presentation/planner.js');

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const fixture = (key) => Fx.DASHBOARD_FIXTURES.find((f) => f.key === key);

/* ResearchBoard's candidate pool for a finished state, without nodes. */
function pool(state) {
  const vis = U.withUnits(state.analysis.visualizations);
  const rank = RB.rankingOf(vis);
  const plan = planPresentation(vis, {
    intent: state.analysis.intent,
    findings: state.report.keyFindings,
    depth: state.plan.spec.depth,
    spec: state.plan.spec,
    composition: Boolean(state.composition),
  });
  return {
    rank,
    vis,
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      rank ? { id: 'snapshot', type: 'ranking_snapshot', sourceVisId: rank.id || null } : null,
      state.composition ? { id: 'composition', type: 'composition_result' } : null,
      { id: 'findings', type: 'findings' },
      { id: 'team', type: 'research_team' },
      ...plan.items.map((it) => ({
        id: `chart:${it.id}`,
        type: 'visual',
        vis: it.vis,
        componentId: it.componentId,
        role: it.role,
        state: it.state,
        views: it.views,
        title: it.title || it.vis?.title,
      })),
      { id: 'limits', type: 'methodology' },
      { id: 'gaps', type: 'gaps' },
    ].filter(Boolean),
  };
}

function board(key) {
  const state = fixture(key).build();
  const owner = O.compositionOwner(state.composition);
  const { candidates, rank, vis } = pool(state);
  const spec = C.composeDashboard({
    question: state.run.researchQuestion,
    intent: state.analysis.intent,
    spec: state.plan.spec,
    depth: 'standard',
    owner,
    candidates,
  });
  return { state, owner, spec, rank, vis };
}

const live = board('live-semis-screen');
const detail = live.state.composition.analyses[0].screenDetail;
const UNRELATED = /contract|obligation|revenue_exposure|region|performance|price/i;

test('the live run has one analytical owner: the computed screen', () => {
  assert.equal(live.owner?.family, 'screen');
  assert.deepEqual(C.validateDashboardSpec(live.spec), { ok: true, errors: [] });
  assert.equal(live.spec.owner.family, 'screen');
  const types = live.spec.cards.map((c) => c.type);
  assert.equal(types.filter((t) => t === 'composition_result').length, 1, 'one composition');
  assert.equal(types.filter((t) => t === 'desk_summary').length, 1, 'one Desk Summary');
  for (const legacy of ['ranking_snapshot', 'findings', 'research_team', 'gaps', 'methodology'])
    assert.ok(!types.includes(legacy), `${legacy} is replaced by the screen`);
});

test('no unrelated dataset becomes a primary card; related ones are Additional context', () => {
  const visuals = live.spec.cards.filter((c) => c.type === 'visual');
  assert.equal(visuals.length, 0, 'the screen draws its own measures; no generic chart beside it');
  const rej = Object.fromEntries(live.spec.rejected.map((r) => [r.id, r.reason]));
  assert.equal(rej['chart:contracts_rank'], 'unrelated_to_question');
  assert.equal(rej['chart:revenue_exposure'], 'unrelated_to_question');
  assert.equal(rej['chart:performance_leaders'], 'unrelated_to_question');
  assert.equal(rej['chart:holders_leaders'], 'additional_context');
  assert.deepEqual(live.spec.context, ['chart:holders_leaders']);
  assert.ok(['owned_by_composition', 'redundant'].includes(rej.snapshot), 'no ranking snapshot');
});

test('card order: Desk Summary, then the screen', () => {
  const ids = live.spec.cards.map((c) => c.id);
  assert.equal(ids[0], 'exec');
  assert.equal(ids[1], 'composition');
});

test('one evidence registry: unrelated retrieval is not evidence, counts agree', () => {
  const ev = O.answerEvidence(live.state.run.evidence, live.owner);
  const sources = new Set(ev.map((e) => e.source));
  for (const s of ['contracts_history', 'revenue_geo', 'price_performance', 'sec_filings'])
    assert.ok(!sources.has(s), `${s} is not evidence for the screen`);
  assert.ok(sources.has('research_composer') && sources.has('industry_registry'));
  assert.ok(ev.filter((e) => e.source === 'institutional_13f').every((e) => e.context));
  const scoped = {
    ...live.state,
    run: { ...live.state.run, evidence: ev },
    analysis: {
      ...live.state.analysis,
      visualizations: live.vis.filter(
        (v) => O.relevanceOf(O.visualDomain(v), live.owner) !== 'unrelated',
      ),
    },
  };
  const all = RB.researchResources(scoped, { max: Infinity });
  const rows = DS.deskSourceRows(all, Infinity);
  assert.equal(rows.length, all.length, 'the panel lists exactly what the Desk Summary counts');
  assert.ok(all.length > 0, 'the panel is never empty beside a non-zero count');
  assert.ok(!all.some((r) => /contract|usaspending|region|market data/i.test(r.label)));
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(
    rb,
    /sources: deskSourceRows\(allResources, Infinity\),\s*sourceCount: allResources\.length/,
  );
});

test('the Desk Summary meta never names an unrelated lead source', () => {
  assert.match(live.rank.title, /Federal contract/i, 'the captured failure: rank = contracts');
  const metaRank =
    live.owner && O.relevanceOf(O.visualDomain(live.rank), live.owner) !== 'direct'
      ? null
      : live.rank;
  const meta = RB.execMeta({ rank: metaRank, resources: [{ label: 'x' }] });
  assert.ok(!meta.some((m) => /Federal contract/i.test(m.text)));
});

test('data quality: SMTK is held for review, the verified ranking is seven, MU leads', () => {
  assert.deepEqual(
    detail.reviewMatches.map((r) => r.ticker),
    ['SMTK'],
  );
  assert.equal(detail.reviewMatches[0].quality.status, 'review');
  assert.equal(detail.qualifyingCount, 8);
  assert.equal(detail.verifiedCount, 7);
  assert.deepEqual(
    detail.matches.map((r) => r.ticker),
    ['MU', 'NVEC', 'NVDA', 'ADI', 'TXN', 'CRDO', 'MPWR'],
  );
  assert.equal(detail.matches[0].rank, 1);
  /* No default floors: NVEC (small revenue) stays a verified match. */
  assert.ok(detail.matches.some((r) => r.ticker === 'NVEC'));
  /* A 0 -> 1 holder change counts, with the small base disclosed. */
  const q = SD.rowQuality({
    operating_margin: 0.3,
    operating_margin_prior: 0.2,
    holders_now: 1,
    holders_prior: 0,
    revenue: 5e6,
    values: {},
  });
  assert.equal(q.status, 'comparable');
  assert.ok(q.notes.some((n) => /small holder base: 0 to 1/.test(n)));
  assert.ok(q.notes.some((n) => /small revenue base/.test(n)));
});

test('outlier-aware margin chart: the scale is set by verified rows, SMTK is off-scale', () => {
  const m = SC.marginBars(detail);
  assert.equal(m.ok, true);
  assert.ok(m.max <= 1, `scale ${m.max} is not blown out by 1841.5%`);
  assert.equal(m.max, 0.8);
  assert.equal(m.unit, 'pct');
  assert.equal(m.format, 'percent');
  assert.ok(m.period);
  assert.ok(!m.rows.some((r) => r.ticker === 'SMTK'));
  const smtk = m.review.find((r) => r.ticker === 'SMTK');
  assert.equal(smtk.offScale, true);
  assert.equal(smtk.value, m.max, 'the bar is capped at the axis');
  assert.equal(smtk.filed, 18.415, 'the filed value is kept');
  const sc = SC.marginBreadthScatter(detail);
  assert.ok(!sc.points.some((p) => p.ticker === 'SMTK'));
  assert.equal(sc.x.unit, 'pct');
  assert.equal(sc.y.unit, 'pct');
});

test('KPIs and funnel show all qualifying and the verified subset', () => {
  const k = SC.screenKpis(detail);
  assert.equal(k.length, 4);
  assert.equal(k[0].value, '7 of 90');
  assert.match(k[0].sub, /8 qualify; 1 pending data review/);
  const f = SC.screenFunnel(detail);
  const last = f.steps[f.steps.length - 1];
  assert.equal(last.label, 'Verified comparable figures');
  assert.equal(last.count, 7);
  assert.equal(f.steps[f.steps.length - 2].count, 8);
});

test('facts-first Desk Summary: no false 280 claim, no "single quarter", scoped coverage', () => {
  const d = SC.screenDesk(detail);
  const text = [d.headline, ...d.summary, ...d.takeaways].join(' ');
  assert.match(d.headline, /^7 semiconductor companies with verified figures pass/);
  assert.ok(!/280 listed semiconductor/i.test(text));
  assert.ok(!/single (quarter|observation)/i.test(text));
  assert.match(text, /quarter-over-quarter change, not a multi-quarter trend/);
  assert.ok(!/\b280\b/.test(text), 'the coverage limit is stated once, in the coverage card');
  assert.match(text, /SMTK is held for data review and not ranked/);
  assert.ok(!/contract|China|Taiwan/i.test(text), 'no unrelated dataset in the summary');
  /* The stored writer text is the failure the board must not show. */
  assert.match(live.state.run.summary, /280 listed semiconductor/);
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /const headline =\s*desk\?\.headline \|\|/);
  assert.match(rb, /!desk && report\?\.conclusionLimits/);
});

test('coverage scope: the 280 count is all industries, never "unchecked" companies of this one', () => {
  const cov = AS.screenCoverage({
    eligible: 104,
    evaluated: 104,
    withData: 90,
    unclassified: 280,
  });
  assert.equal(cov.status, 'bounded');
  assert.equal(cov.unchecked, 0);
  assert.equal(cov.classification.listedUnclassified, 280);
  const line = AS.boundedLine(cov, 'Semiconductors (SIC 3674)');
  assert.match(line, /280 listed companies across all industries/);
  assert.ok(!/280 companies of the universe/.test(line));
  const checks = SC.screenChecks(detail);
  assert.ok(
    checks.some((c) => c.id === 'classification' && /see Coverage and data gaps/.test(c.label)),
  );
  /* Stated once in full: only the bounded line carries the count. */
  const lims = live.state.composition.analyses[0].limitations;
  assert.equal(lims.filter((l) => /\b280\b/.test(l)).length, 1);
  assert.ok(!checks.some((c) => c.id === 'coverage'), 'no false "N not checked" row');
});

test('the writer reads a two-quarter change as a change, not as missing history', () => {
  const src = read('src/lib/sonar/insight/intent.js');
  assert.match(src, /do not describe it as a single observation or as missing history/);
  assert.match(src, /Do not call a two-period change a sustained or multi-period trend/);
});

test('every generic chart states its unit and format', () => {
  const byId = Object.fromEntries(live.vis.map((v) => [v.id, v]));
  assert.equal(byId.contracts_rank.unit, 'USD');
  assert.equal(byId.contracts_rank.format, 'currency');
  assert.equal(byId.revenue_exposure.unit, 'ratio');
  assert.equal(byId.holders_leaders.unit, 'USD');
  assert.ok(['percent', 'ratio'].includes(byId.performance_leaders.unit));
  assert.ok(live.vis.every((v) => v.unit && v.format && !v.unitUnknown));
  assert.equal(U.withUnits([{ id: 'x', rows: [{ label: 'a', value: 3 }] }])[0].unitUnknown, true);
});

test('the screen layout pairs cards content-aware (no stranded card, no forced height)', () => {
  const jsx = read('src/components/sonar/research/ScreenDashboard.jsx');
  const css = read('src/components/sonar/research/screen-dashboard.css');
  /* Dec 1 2026: a 7/5 pair or a 1/1 split from screenLayout, top-aligned, never stretched. */
  assert.match(css, /\.ssd-row \{[^}]*align-items: start;/);
  assert.match(css, /grid-template-columns: minmax\(0, 7fr\) minmax\(0, 5fr\)/);
  assert.match(jsx, /screenLayout\(screenLayoutCards\(bp, detail\)\)/);
  assert.match(jsx, /Pending data review \(not ranked\)/);
  const rbcss = read('src/components/sonar/research/research-board.css');
  assert.match(rbcss, /\.srb \.srb-kpi \{[^}]*align-items: flex-start;[^}]*text-align: left;/);
});

/* ── the other families keep one owner too ──────────────────────────────── */

test('valuation, technical: the validated module owns the board; legacy cards do not stack', () => {
  for (const key of ['msft-dcf', 'nvda-technical']) {
    const f = fixture(key);
    if (!f || f.needsValuation) continue;
    const { spec } = board(key);
    const types = spec.cards.map((c) => c.type);
    if (!spec.owner) continue;
    for (const legacy of ['ranking_snapshot', 'findings', 'research_team', 'gaps'])
      assert.ok(!types.includes(legacy), `${key}: ${legacy} replaced by the ${spec.owner.family}`);
  }
});

test('no owner: the legacy layout stays as the fallback (nothing deleted)', () => {
  const s = C.composeDashboard({
    question: 'What is happening in semiconductors?',
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'findings', type: 'findings' },
      { id: 'limits', type: 'methodology' },
    ],
  });
  assert.equal(s.owner, null);
  assert.ok(s.cards.some((c) => c.type === 'findings'));
  assert.ok(s.cards.some((c) => c.type === 'methodology'));
});

test('no model call was made', () => {
  assert.equal(llmRequests.length, 0);
});

test('a light-mode account gets the dark tokens inside the Sonar run (no white follow-up cards)', () => {
  const css = read('src/app/theme-variables.css');
  const at = css.indexOf('body.light-mode .sdr-run.force-dark-theme');
  assert.ok(at > 0, 'the scoped dark block exists');
  const block = css.slice(at, css.indexOf('}', at));
  for (const v of [
    '--surface-tinted: rgba(16, 185, 129, 0.05)',
    '--emerald-text: #34d399',
    '--positive: #10b981',
    '--negative: #ef4444',
    '--chart-cat-3: #3b82f6',
  ])
    assert.ok(block.includes(v), v);
});

test('company names: registry names are shown as plain names', () => {
  assert.equal(SD.displayName('MICRON TECHNOLOGY INC'), 'Micron Technology');
  assert.equal(SD.displayName('NVE CORP /NEW/'), 'NVE');
  assert.equal(SD.displayName('NVIDIA CORP'), 'NVIDIA');
  assert.equal(SD.displayName('Credo Technology Group Holding Ltd'), 'Credo Technology');
  assert.equal(SD.displayName(null), null);
  const d = SC.screenDesk(detail);
  assert.match(
    d.headline,
    /: Micron Technology, NVE, NVIDIA, Analog Devices, Texas Instruments, Credo Technology and Monolithic Power Systems$/,
  );
});

test('the screen registers its own datasets: SEC XBRL backs the margin, SEC 13F the breadth', () => {
  const src = SC.screenSources(detail);
  assert.deepEqual(
    src.map((r) => r.label),
    ['SEC XBRL financial data', 'SEC Form 13F holdings'],
  );
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /const allResources = withOwn\(/);
  assert.match(rb, /execMeta\(\{ rank: metaRank, resources: allResources/);
});

test('review reasons name the anomaly: income above revenue vs a loss larger than revenue', () => {
  const up = SD.rowQuality({ operating_margin: 18.4, operating_margin_prior: 0.2, values: {} });
  assert.match(up.reasons[0], /operating income larger than revenue/);
  const down = SD.rowQuality({ operating_margin: -3.2, operating_margin_prior: 0.1, values: {} });
  assert.match(down.reasons[0], /operating loss larger than revenue/);
});

test('a freshness note does not sit between the answer and the screen', () => {
  const state = fixture('live-semis-screen').build();
  const owner = O.compositionOwner(state.composition);
  const spec = C.composeDashboard({
    question: state.run.researchQuestion,
    intent: state.analysis.intent,
    spec: state.plan.spec,
    owner,
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      { id: 'lead', type: 'lead' },
      { id: 'composition', type: 'composition_result' },
      { id: 'strip', type: 'sources' },
    ],
  });
  const ids = spec.cards.map((c) => c.id);
  assert.ok(ids.indexOf('lead') > ids.indexOf('composition'), ids.join(','));
  assert.ok(ids.indexOf('lead') < ids.indexOf('strip'), ids.join(','));
});

test('the sources strip says what each number counts (sources, records, citations)', () => {
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /evidence \{records === 1 \? 'record' : 'records'\}/);
  assert.match(rb, /cited in the answer/);
  assert.match(rb, /sourceCount=\{allResources\.length\}/);
});

test('Run deep research does not wait for an estimate keyed to the hero search text', () => {
  const dr = read('src/components/sonar/DeepResearch.jsx');
  assert.match(dr, /onDeep && !draft\.showing && deepState\(estimate\)\?\.available !== false/);
  assert.ok(!/estimate && onDeep && !draft\.showing \? \(\) => onDeep/.test(dr));
  const frame = read('src/components/sonar/SonarAnswerFrame.jsx');
  assert.match(frame, /Deep research is not available for this answer right now\./);
});
