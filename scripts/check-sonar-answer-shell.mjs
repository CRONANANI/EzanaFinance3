/**
 * One page for every Sonar answer (Jan 2 2027; docs/EZANA_DESIGN_SYSTEM.md, section 17): the shell's margins, the
 * packing of its cards, what is left out, and that no answer type brings a container, a grid or a strip of its own.
 * Run: npm run test:sonar-answer-shell
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const L = await import('../src/lib/sonar/dashboard/layout.js');
const C = await import('../src/lib/sonar/dashboard/compose.js');
const S = await import('../src/lib/sonar/dashboard/skeleton.js');
const { sectionCell, CLOSING_SECTIONS } =
  await import('../src/lib/sonar/adaptive/section-cells.js');
const { tradedReturns } = await import('../src/lib/sonar/engine/asked-return.js');
const { pingKpis } = await import('../src/lib/sonar/ping-board.js');
const { panelComponents } = await import('../src/lib/sonar/presentation/panel-components.js');

const SHELL = read('src/components/sonar/sonar-shell.css');
const BOARDS = [
  'src/components/sonar/research/ResearchBoard.jsx',
  'src/components/landing/SonarPingBoard.jsx',
  'src/components/landing/SonarCountryBoard.jsx',
  'src/components/sonar/congress/CongressProfileReport.jsx',
  'src/components/sonar/adaptive/SonarAdaptiveReport.jsx',
  'src/components/sonar/portfolio/PortfolioAnswer.jsx',
];

/* ── the shell ─────────────────────────────────────────────────────────── */

const px = (v, width) => {
  const c = /clamp\((\d+)px, ([\d.]+)vw, (\d+)px\)/.exec(v);
  return c ? Math.max(+c[1], Math.min(+c[3], (width * +c[2]) / 100)) : parseFloat(v);
};
const token = (name) => new RegExp(`--${name}:\\s*([^;]+);`).exec(SHELL)[1].trim();

test('margins: one gutter on both sides, the menu, a gap, then the answer, at every width', () => {
  for (const [width, left, body, right] of [
    [1900, 48, 284, 48],
    [1440, 36, 272, 36],
    [1024, 26, 262, 26],
  ]) {
    const gutter = px(token('sonar-page-gutter'), width);
    assert.equal(Math.round(gutter), left, `${width}: left`);
    assert.equal(
      Math.round(gutter + px(token('sonar-menu-width')) + px(token('sonar-column-gap'))),
      body,
      `${width}: the answer starts`,
    );
    assert.equal(Math.round(gutter), right, `${width}: right`);
  }
  assert.ok(px(token('sonar-workspace-max')) > 1900, 'no narrower page inside the window');
  /* The rule is one rule, for a run, a stored answer, the research page and a ping. */
  for (const sel of ['html .sdr-run.sonar-theme,', 'html .srp {', '.snr-boarded'])
    assert.ok(SHELL.includes(sel), sel);
  assert.equal((SHELL.match(/padding-left: var\(--sonar-page-gutter\)/g) || []).length, 2);
});

test('the shell is loaded by the frame every answer uses, and no answer sets a width of its own', () => {
  assert.match(read('src/components/sonar/SonarAnswerFrame.jsx'), /import '\.\/sonar-shell\.css'/);
  assert.match(
    read('src/components/landing/SonarSection.jsx'),
    /isPage && anyBoard \? ' snr-boarded' : ''/,
    'the ping band opens to the shell whatever the ping was about',
  );
  for (const f of [
    'src/components/sonar/congress/congress-profile-report.css',
    'src/components/sonar/research/research-board.css',
    'src/components/landing/sonar-country-board.css',
    'src/components/landing/sonar-ping-board.css',
    'src/components/sonar/sonar-white.css',
  ]) {
    const css = read(f);
    assert.doesNotMatch(
      css,
      /--sonar-page-gutter:|--sonar-workspace-max:|--sonar-row-gap:\s*\d/,
      f,
    );
    assert.doesNotMatch(
      css,
      /\.(?:srb-grid|snr-bd-grid|cpr-row|cpr-col)\b/,
      `${f}: no second grid of cards`,
    );
    assert.doesNotMatch(css, /max-width: var\(--app-shell-max\)/, f);
  }
});

test('every kind of answer uses the shared grid and the shared figures', () => {
  for (const f of BOARDS) assert.match(read(f), /<AnswerGrid\b/, f);
  for (const f of BOARDS.slice(0, 4))
    if (!/Country/.test(f)) assert.match(read(f), /<AnswerFigures\b/, f);
  /* A subject never chooses the layout. */
  for (const f of ['src/components/sonar/AnswerGrid.jsx', 'src/lib/sonar/dashboard/layout.js'])
    assert.doesNotMatch(
      read(f).replace(/\/\*[\s\S]*?\*\//g, ''),
      /pelosi|anthropic|congress|valuation_[a-z]+'|kind ===/i,
      f,
    );
  /* A stored answer opens on the same page as a live one. */
  for (const f of ['PastRunClient', 'SavedItemClient'])
    assert.match(read(`src/components/sonar/workspace-pages/${f}.jsx`), /<StoredAnswerPage>/, f);
  assert.match(read('src/app/(dashboard)/layout.js'), /history\|saved/);
});

/* ── the grid ──────────────────────────────────────────────────────────── */

/* What a page looks like from its placement: rows that are full, in order, with the space left under each column. */
function check(cells) {
  const out = L.packRows(cells);
  const by = new Map(cells.map((c) => [c.id, c]));
  assert.deepEqual(
    out.map((p) => p.id),
    cells.map((c) => c.id),
    'reading order',
  );
  const rows = new Map();
  for (const p of out) {
    assert.ok(p.span >= Math.min(12, by.get(p.id).min || 1), `${p.id} keeps its least width`);
    const row = rows.get(p.row) || new Map();
    const key = p.stack || p.id;
    const col = row.get(key) || { span: p.span, h: -40 };
    assert.equal(col.span, p.span, 'a stack is one width');
    col.h += 40 + L.heightAt(by.get(p.id), p.span);
    row.set(key, col);
    rows.set(p.row, row);
  }
  let empty = 0;
  let area = 0;
  for (const row of rows.values()) {
    const cols = [...row.values()];
    assert.equal(
      cols.reduce((s, c) => s + c.span, 0),
      12,
      'no row stops short of the page',
    );
    const tall = Math.max(...cols.map((c) => c.h));
    for (const c of cols) empty += c.span * (tall - c.h);
    area += 12 * tall;
  }
  return { out, empty: empty / area };
}

test('a member of Congress: the portfolio beside the lean, and no column left empty', () => {
  const src = read('src/components/sonar/congress/CongressProfileReport.jsx');
  const cells = [
    ...src.matchAll(
      /^ {2}(\w+): \{ span: (\d+), min: (\d+)(?:, max: (\d+))?, h: (\d+)(?:, flow: ([\d.]+))? \}/gm,
    ),
  ].map(([, id, span, min, max, h, flow]) => ({
    id,
    span: +span,
    min: +min,
    max: +max || undefined,
    h: +h,
    flow: +flow || 0,
  }));
  assert.ok(cells.length >= 7);
  for (const gone of [[], ['news'], ['news', 'findings'], ['findings'], ['similar'], ['lean']]) {
    const { out, empty } = check(cells.filter((c) => !gone.includes(c.id)));
    assert.ok(
      empty < 0.16,
      `without ${gone.join(', ') || 'nothing'}: ${(empty * 100).toFixed(0)}% empty`,
    );
    if (!gone.includes('lean')) {
      const at = (id) => out.find((p) => p.id === id);
      assert.equal(at('portfolio').row, at('lean').row);
      assert.ok(at('portfolio').span >= 7 && at('lean').span >= 4);
    }
  }
});

test('any mix of cards: full rows, least widths kept, the same page every time', () => {
  /* A fixed sequence, so a failure can be read again. */
  let seed = 7;
  const r = (n) => (seed = (seed * 16807) % 2147483647) % n;
  const kinds = [
    { span: 12, min: 8, h: 420 },
    { span: 8, min: 6, h: 340 },
    { span: 6, min: 4, h: 200 },
    { span: 4, min: 4, h: 240 },
    { span: 3, min: 3, h: 120 },
    { span: 6, min: 5, h: 620, flow: 0.5 },
  ];
  for (let t = 0; t < 120; t += 1) {
    const cells = Array.from({ length: 1 + r(9) }, (_, i) => ({
      id: `c${i}`,
      ...kinds[r(kinds.length)],
    }));
    const { out } = check(cells);
    assert.deepEqual(L.packRows(cells), out);
  }
  assert.deepEqual(L.packRows([]), []);
});

test('four equal figures, three charts and a pair share rows by what they are', () => {
  const same = (n, span, min, h = 200) =>
    L.packRows(Array.from({ length: n }, (_, i) => ({ id: `x${i}`, span, min, h }))).map(
      (p) => p.span,
    );
  assert.deepEqual(same(4, 3, 3), [3, 3, 3, 3]);
  assert.deepEqual(same(3, 4, 4), [4, 4, 4]);
  assert.deepEqual(same(2, 6, 5), [6, 6]);
  assert.deepEqual(same(1, 6, 4), [12]);
});

test('a table is never squeezed to fill a hole, and a shared component has one size rule', () => {
  const table = {
    type: 'matrix',
    columns: [1, 2, 3, 4, 5, 6],
    rows: [{ cells: [] }, { cells: [] }],
  };
  assert.ok(L.componentSpan(table).min >= 8);
  assert.ok(L.componentSpan({ ...table, columns: [1, 2, 3, 4] }).min >= 6);
  assert.ok(
    L.componentHeight({ type: 'bars', rows: Array(12).fill({}) }).h >
      L.componentHeight({ type: 'bars', rows: Array(3).fill({}) }).h,
  );
  const s = (type, rows) => sectionCell({ type, rows });
  assert.ok(s('ranked_bars', Array(9).fill({})).h > s('ranked_bars', Array(2).fill({})).h);
  assert.deepEqual(
    { ...sectionCell({ type: 'a_new_kind' }) },
    { span: 12, min: 12, h: 320, flow: 0 },
    'an unknown section takes a row and is never clipped',
  );
});

test('the grid leaves out a card with nothing to show, and the reading order is the document order', () => {
  const src = read('src/components/sonar/AnswerGrid.jsx');
  assert.match(src, /MutationObserver/);
  assert.match(src, /hidden=\{!p \|\| undefined\}/);
  assert.doesNotMatch(
    SHELL.replace(/\/\*[\s\S]*?\*\//g, ''),
    /\border:\s*-?\d|grid-auto-flow: dense/,
  );
  /* Twelve columns, then six, then one, from the width the grid has and not the window's. */
  assert.match(
    SHELL,
    /@container sag \(min-width: 680px\)[\s\S]*repeat\(6,[\s\S]*@container sag \(min-width: 1040px\)[\s\S]*repeat\(12,/,
  );
});

/* ── order and composition ─────────────────────────────────────────────── */

test('the order of an answer, and what explains a chart may stand beside it', () => {
  const spec = C.composeDashboard({
    question: 'How do wars move oil?',
    candidates: [
      { id: 'limits', type: 'methodology' },
      { id: 'findings', type: 'findings', estHeight: 260 },
      {
        id: 'panel:cases',
        type: 'answer_panel',
        leads: true,
        estHeight: 420,
        span: { wide: 8, min: 6, mid: 6 },
      },
      { id: 'panel:bars', type: 'answer_panel', estHeight: 300, span: { wide: 6, min: 4, mid: 6 } },
      { id: 'exec', type: 'desk_summary' },
    ],
  });
  assert.deepEqual(C.validateDashboardSpec(spec), { ok: true, errors: [] });
  const ids = spec.cards.map((c) => c.id);
  assert.equal(ids[0], 'exec');
  assert.equal(ids[1], 'panel:cases', 'the chart comes straight after the summary');
  assert.equal(ids.at(-1), 'limits');
  assert.ok(spec.cards[1].span.wide >= 7, 'what answers the question is the widest of its row');
  const bands = S.bandsOf(spec.cards, new Map(spec.cards.map((c) => [c.id, c.region])));
  assert.equal(bands.length, 3, 'the answer, the analysis with what it means, the evidence');
  /* Without the optional parts nothing is held open for them. */
  const bare = C.composeDashboard({
    question: 'How do wars move oil?',
    candidates: [{ id: 'exec', type: 'desk_summary' }],
  });
  assert.equal(bare.cards.length, 1);
});

test('the summary is two short paragraphs at most, with no list, no chart and no call to action in it', () => {
  const sds = read('src/components/sonar/SonarDeskSummary.jsx');
  assert.doesNotMatch(sds, /SonarMarketContext|takeaways\.map|Run deep/);
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.match(rb, /summary=\{paras\.slice\(0, 2\)\}/);
  assert.ok(
    rb.indexOf('srb-exec-deep') > rb.indexOf('aria-label="Follow-up"'),
    'deep research is offered after the answer',
  );
  for (const f of [
    'src/components/landing/SonarPingBoard.jsx',
    'src/components/landing/SonarCountryBoard.jsx',
  ])
    assert.ok(read(f).lastIndexOf('{deepAction}') > read(f).indexOf('<AnswerGrid'), f);
});

test('the evidence is in one place: each cited record once, closed, and a citation opens it', () => {
  const rb = read('src/components/sonar/research/ResearchBoard.jsx');
  assert.equal((rb.match(/id=\{`evs-\$\{/g) || []).length, 1);
  assert.match(rb, /<details className="srb-cited"/);
  assert.match(rb, /if \(!out\.has\(e\.marker\)\) out\.set\(e\.marker, e\)/);
  assert.match(
    read('src/components/sonar/research/ResearchReport.jsx'),
    /el\.closest\('details'\)\?\.setAttribute\('open', ''\)/,
  );
  assert.deepEqual([...CLOSING_SECTIONS].sort(), ['ex_sources', 'limitations', 'sources']);
});

/* ── figures that mean what they say ───────────────────────────────────── */

test('a company listed for three weeks has no one-year return, and an older one keeps its own', () => {
  const row = {
    symbol: 'NEWCO',
    '1D': 1.2,
    '5D': 3,
    '1M': 18.4,
    '3M': 18.4,
    ytd: 18.4,
    '1Y': 18.4,
    max: 18.4,
  };
  const t = tradedReturns(row);
  assert.equal(t.short, true);
  for (const k of ['1M', '3M', 'ytd', '1Y']) assert.equal(t.row[k], null, k);
  assert.equal(t.row['5D'], 3);
  const old = { '1M': 2, ytd: 9, '1Y': 14, max: 812 };
  assert.deepEqual(tradedReturns(old), { row: old, short: false });
  assert.equal(tradedReturns({ '1Y': 4 }).row['1Y'], 4, 'no listing figure, nothing removed');
  assert.deepEqual(tradedReturns(null).row, {});
});

test('a multiple of a loss is not meaningful, never a negative number or a zero', () => {
  const tiles = pingKpis({
    dossier: {
      ticker: 'LOSS',
      fundamentals: { price: 10, marketCap: 1e9, peTtm: -14.2, evToEbitdaTtm: -3 },
    },
  });
  const at = (id) => tiles.find((t) => t.id === id);
  assert.equal(at('pe').value, 'Not meaningful');
  assert.equal(at('ev').value, 'Not meaningful');
  assert.ok(at('pe').sub);
  const fine = pingKpis({
    dossier: { fundamentals: { price: 10, peTtm: 16.2, evToEbitdaTtm: 13.4 } },
  });
  assert.equal(fine.find((t) => t.id === 'pe').value, '16.20');
});

test('a study that could not be worked out is a line beside the analysis, not a section', () => {
  const study = {
    id: 'worth',
    title: 'What it may be worth',
    status: 'none',
    why: 'No filed cash flow.',
    sources: [],
  };
  const alone = panelComponents({ forward: { studies: [study] } }, []);
  assert.equal(alone.forward.length, 1);
  assert.match(alone.forward[0].rows[0].text, /No filed cash flow/);
  const beside = panelComponents(
    {
      forward: { studies: [study] },
      performance: {
        asOf: '2026-12-31',
        rows: [
          { ticker: 'A', ytd: 4, y1: 9 },
          { ticker: 'B', ytd: 2, y1: 3 },
        ],
      },
    },
    [],
    { views: ['performance'] },
  );
  assert.equal(beside.forward.length, 0);
  assert.match(
    [...beside.charts, ...beside.facts][0].note,
    /What it may be worth was not calculated: No filed cash flow/,
  );
});

test('light and dark: the page takes its colours from tokens, and no card has a box', () => {
  const css = SHELL.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.match(css, /:is\(\.sds, \.cpr-card, \.snr-bd-card[\s\S]{0,200}padding: 0;\s*border: 0;/);
  assert.doesNotMatch(css.split('@media (prefers-contrast')[0], /box-shadow: (?!none)|border: 1px/);
});
