/**
 * Chart axes and end labels across Ezana (Dec 2 2026). Every Recharts axis spaces its labels
 * from the axis (CHART.xTickMargin / yTickMargin), so the first date and the lowest value never
 * crowd each other where the axes meet; every end-of-line value pill sits in a gutter right of
 * the plot, so no line is drawn over it. Deterministic, no network.
 *
 *   node --no-warnings --test scripts/check-chart-axes.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execSync("grep -rln '<XAxis\\|<YAxis' src", { encoding: 'utf8' }).trim().split('\n');

/** Every opening <XAxis ...> / <YAxis ...> tag in a file, brace-aware. */
function axisTags(src) {
  const out = [];
  const re = /<(XAxis|YAxis)\b/g;
  let m;
  while ((m = re.exec(src))) {
    let j = re.lastIndex;
    let depth = 0;
    for (; j < src.length; j += 1) {
      const ch = src[j];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      else if (ch === '>' && depth === 0) break;
    }
    out.push({ kind: m[1], tag: src.slice(m.index, j) });
  }
  return out;
}

test('the chart theme carries the axis label margins', () => {
  const theme = readFileSync('src/lib/chart-theme.js', 'utf8');
  assert.match(theme, /xTickMargin: 8,/);
  assert.match(theme, /yTickMargin: 4,/);
});

test('every Recharts axis on every page spaces its labels from the axis', () => {
  assert.ok(files.length >= 25, `found ${files.length} chart files`);
  const missing = [];
  for (const f of files) {
    for (const { kind, tag } of axisTags(readFileSync(f, 'utf8'))) {
      /* A hidden axis draws no labels, so it has nothing to space. */
      if (/\shide(\s|=\{true\}|\/|$)/.test(tag)) continue;
      if (!/tickMargin=/.test(tag)) missing.push(`${f}: ${kind}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('end-of-line value pills sit in a reserved gutter right of the plot', () => {
  for (const f of [
    'src/components/home/PortfolioComparisonChart.jsx',
    'src/components/sonar/adaptive/SonarResearchChart.jsx',
    'src/components/research/StockPriceChart.jsx',
  ]) {
    const src = readFileSync(f, 'utf8');
    assert.match(src, /const x = viewBox\.x \+ viewBox\.width \+ 6;/, f);
    assert.doesNotMatch(src, /const x = viewBox\.x \+ viewBox\.width - w;/, f);
    assert.match(src, /right:\s*[\s\S]{0,140}?\+ 10/, `${f} reserves the gutter`);
  }
});
