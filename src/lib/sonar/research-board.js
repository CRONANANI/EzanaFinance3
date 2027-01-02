/**
 * The research answer board (Nov 2026): pure view helpers for ResearchBoard.jsx, the
 * dashboard layout of a standard or deep research report ("Which countries produce the most
 * crude oil?"). No I/O and no React, so every number on the board is testable in node
 * (scripts/check-sonar-research-board.mjs).
 *
 * Every figure comes from the report, its metrics, its visualizations or its evidence. The
 * two derived figures (the leader's lead over second place, the top five's share of the
 * listed total) are plain arithmetic on one record's values and say which record and which
 * total they use. Copy rules: sentence case, no em dashes, findings only.
 */

import { valueParts, valueText } from './presentation/value-text.js';
import { visualDomain } from './dashboard/ownership.js';
import { findingKind } from './insight/select.js';
import { isRankRestatement } from './insight/redundancy.js';
import { measuresOf } from './insight/intent.js';
import { distinctFindings } from './presentation/emphasis.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const toNum = (v) => (num(v) ? v : Number.isFinite(Number(v)) ? Number(v) : null);
const minus = (s) => String(s).replace(/(^|\s|\()-(?=\d)/g, '$1−');
const firstSentence = (t) => (String(t || '').split(/(?<=[.!?])\s+(?=[A-Z])/)[0] || '').trim();

/** "13791.94" -> "13,791.9"; up to `decimals`, grouped; `fixed` pads (table columns). */
export function fmtNum(v, { decimals = 1, fixed = false, compact = false } = {}) {
  const n = toNum(v);
  if (n == null) return 'n/a';
  /* compact (Nov 29 2026): axis ticks and range labels for large values (75B, 1.3M), so a
     12-digit tick never spills out of its card. */
  if (compact && Math.abs(n) >= 1e6) {
    const [d, s] = Math.abs(n) >= 1e12 ? [1e12, 'T'] : Math.abs(n) >= 1e9 ? [1e9, 'B'] : [1e6, 'M'];
    return minus(`${(n / d).toLocaleString('en-US', { maximumFractionDigits: 2 })}${s}`);
  }
  return minus(
    n.toLocaleString('en-US', {
      maximumFractionDigits: decimals,
      minimumFractionDigits: fixed ? decimals : 0,
    }),
  );
}

/** A metric value for a tile: percent with a sign, ratio as a percent, else grouped. */
export function fmtMetric(m) {
  const n = toNum(m?.value);
  if (n == null) return 'n/a';
  if (m.unit === 'percent') return minus(`${n >= 0 ? '+' : ''}${n.toFixed(1)}%`);
  if (m.unit === 'ratio' || m.unit === 'share of revenue') return minus(`${(n * 100).toFixed(1)}%`);
  if (m.unit === 'USD') {
    const a = Math.abs(n);
    if (a >= 1e9) return minus(`$${(n / 1e9).toFixed(1)}B`);
    if (a >= 1e6) return minus(`$${(n / 1e6).toFixed(1)}M`);
    return minus(`$${Math.round(n).toLocaleString('en-US')}`);
  }
  return minus(valueText(n, m.unit) ?? fmtNum(n));
}

/** A metric for a tile: the number, and the unit set small beside it. */
const tileOf = (m) => {
  const p = valueParts(m?.value, m?.unit);
  return p ? { value: minus(p.text), per: p.per } : { value: fmtMetric(m), per: null };
};

/* ------------------------------------------------------------------ the ranking */

/**
 * The report's ranking, if it has one: the first bars or leaderboard visualization with at
 * least two rows, a country ranking (macro_rank_*) first.
 * -> { id, title, unit, source, period, method, rows: [{ label, value, note }], total, of }
 */
export function rankingOf(visualizations) {
  const list = (visualizations || []).filter(
    (v) => v && (v.type === 'bars' || v.type === 'leaderboard') && (v.rows || []).length >= 2,
  );
  const v = list.find((x) => /^macro_rank_/.test(x.id || '')) || list[0];
  if (!v) return null;
  const rows = v.rows
    .map((r) => ({
      label: r.label,
      value: toNum(r.value),
      note: r.note || r.sub || null,
      iso3: r.iso3 || null,
    }))
    .filter((r) => r.label && r.value != null);
  if (rows.length < 2) return null;
  const periodLabel =
    v.period?.label || [v.period?.from, v.period?.to].filter(Boolean).join(' to ') || '';
  /* "latest data: Jun 2026 for 215 countries" -> 215 (how many the source ranks). */
  const m = /for (\d[\d,]*) (countries|economies|companies|members)/i.exec(periodLabel);
  return {
    id: v.id,
    title: v.title || 'Ranking',
    unit: v.unit && v.unit !== 'value' ? v.unit : '',
    source: v.source || '',
    period: periodLabel,
    method: v.method || '',
    rows,
    total: rows.reduce((s, r) => s + r.value, 0),
    of: m ? { count: Number(m[1].replace(/,/g, '')), noun: m[2].toLowerCase() } : null,
  };
}

/** The top `n` rows with their share of the listed total, for the table and the snapshot. */
export function rankingRows(rank, n = 10) {
  if (!rank) return [];
  const top = rank.rows.slice(0, n);
  const total = top.reduce((s, r) => s + Math.max(0, r.value), 0) || 1;
  const max = Math.max(...top.map((r) => Math.abs(r.value)), 1e-9);
  /* One decimal across the column when any value has one, so the figures line up. */
  const fixed = top.some((r) => !Number.isInteger(r.value));
  return top.map((r, i) => ({
    rank: i + 1,
    label: r.label,
    value: r.value,
    iso3: r.iso3 || null,
    display: fmtNum(r.value, { fixed }),
    note: r.note,
    share: (Math.max(0, r.value) / total) * 100,
    width: Math.max(2, (Math.abs(r.value) / max) * 100),
  }));
}

/* ------------------------------------------------------------------ executive answer */

/**
 * The headline: the conclusion's first sentence, else the leading finding's title.
 * A ranking with no conclusion that names its leader gets the ranking as the headline.
 */
export function boardHeadline(report, rank) {
  const c = report?.executiveConclusion?.text;
  /* The headline reads as a sentence: figures in brackets stay for the summary below. */
  if (c && (!rank || c.toLowerCase().includes(rank.rows[0].label.toLowerCase())))
    return firstSentence(c).replace(/\s*\([^)]*\d[^)]*\)/g, '');
  if (rank) {
    const rest = rank.rows.slice(1, 5).map((r) => r.label);
    const list = rest.length > 1 ? `${rest.slice(0, -1).join(', ')} and ${rest.at(-1)}` : rest[0];
    const measure = rank.title.replace(/^(highest|largest|most)\s+/i, '').toLowerCase();
    return `${rank.rows[0].label} ranks first on ${measure}, followed by ${list}.`;
  }
  return report?.keyFindings?.[0]?.title || null;
}

/** The paragraph under the headline: the rest of the conclusion, else the ranking's figures. */
export function boardSummary(report, rank) {
  const c = report?.executiveConclusion?.text || '';
  const head = firstSentence(c);
  const rest = c.slice(head.length).trim();
  if (rest) return rest;
  if (rank) {
    const unit = rank.unit ? ` ${rank.unit}` : '';
    const top = rank.rows.slice(0, 5);
    return `${rank.title}${unit ? ` (${rank.unit})` : ''}, latest observation per country: ${top
      .map((r) => `${r.label} ${fmtNum(r.value)}`)
      .join(', ')}.${rank.source ? ` Source: ${rank.source}.` : ''}`;
  }
  return c && head !== c ? '' : null;
}

/**
 * Up to five bullets: the ranking's two derived facts (lead over second, top five's share of
 * the listed total), then each other finding's title, then the first interpretation.
 * -> [{ text, kind: 'derived'|'finding'|'interpretation' }]
 */
export function boardBullets(report, rank) {
  const out = [];
  /* A concentration finding (insight/derived.js) owns that figure: the bullet does not
     repeat it. */
  const concentrationFinding = (report?.keyFindings || []).some(
    (f) => f?.insight === 'concentration',
  );
  if (rank && rank.rows.length >= 2) {
    const [a, b] = rank.rows;
    if (b.value > 0) {
      const lead = ((a.value - b.value) / b.value) * 100;
      out.push({
        kind: 'derived',
        text: `${a.label} leads at ${fmtNum(a.value)}${rank.unit ? ` ${rank.unit}` : ''}, ${fmtNum(lead, { decimals: 0 })}% above ${b.label}.`,
      });
    }
    const listed = rank.rows.slice(0, 10);
    if (listed.length >= 6 && !concentrationFinding) {
      const total = listed.reduce((s, r) => s + Math.max(0, r.value), 0);
      const five = listed.slice(0, 5).reduce((s, r) => s + Math.max(0, r.value), 0);
      if (total > 0)
        out.push({
          kind: 'derived',
          text: `The top five hold ${fmtNum((five / total) * 100, { decimals: 0 })}% of the top ${listed.length} listed.`,
        });
    }
  }
  const leader = rank?.rows?.[0]?.label?.toLowerCase();
  /* Nov 2026: after the insight step the key findings have their own section, so the
     bullets carry the supporting facts (true, descriptive, worth a line) instead of
     repeating the findings' titles. A report from before the step has no supportingFacts
     and keeps the old behaviour. */
  const facts = Array.isArray(report?.supportingFacts)
    ? report.supportingFacts.filter(
        (x) => x.placement !== 'ranking' && x.placement !== 'limitations',
      )
    : null;
  for (const f of facts ?? report?.keyFindings ?? []) {
    if (out.length >= 4) break;
    if (f.id === 'finding_rank') continue;
    if (
      leader &&
      String(f.title || '')
        .toLowerCase()
        .startsWith(leader)
    )
      continue;
    if (f.title)
      out.push({ kind: 'finding', text: /[.!?]$/.test(f.title) ? f.title : `${f.title}.` });
  }
  const a = (report?.analysis || [])[0];
  if (a?.text && out.length < 5) out.push({ kind: 'interpretation', text: firstSentence(a.text) });
  return out.slice(0, 5);
}

/* ------------------------------------------------------------------ key findings */

/**
 * The key findings as the board shows them, each with its kind (verified observation,
 * calculated, qualified interpretation, hypothesis, not established). A report saved before
 * the insight step can still carry a finding that only restates the ranking; it is left out
 * when other findings remain, because the ranking module already shows it.
 */
export function boardFindings(report, rank = null) {
  const all = (report?.keyFindings || []).filter((f) => f && (f.title || f.explanation));
  const leader = rank?.rows?.[0]?.label || null;
  const kept = leader
    ? all.filter((f) => f.id !== 'finding_rank' && !isRankRestatement(f, leader))
    : all;
  /* Two findings that say the same thing in nearly the same words are one (presentation/emphasis.js). */
  return distinctFindings(kept.length ? kept : all).map((f) => ({ ...f, kind: findingKind(f) }));
}

/* ------------------------------------------------------------------ KPI strip */

/**
 * Four tiles: the lead calculated metric (never a rank), confidence, what was screened, and
 * the methodology checks. Missing ones drop out.
 * -> [{ id, icon, value, label, sub }]
 */
export function boardKpis({
  metrics = [],
  run = null,
  plan = null,
  team = null,
  rank = null,
  intent = null,
} = {}) {
  const out = [];
  /* Nov 2026: the lead tile measures what the question asks about (never a price change on
     a production question) and is never a figure a key finding already owns (derived). */
  const onMeasure = (x) => {
    if (!intent?.measure) return true;
    const own = measuresOf(`${x.label} ${x.id || ''}`);
    return !own.length || own.includes(intent.measure);
  };
  const m = metrics.find(
    (x) => x && x.unit !== 'rank' && !x.derived && toNum(x.value) != null && onMeasure(x),
  );
  if (m)
    out.push({
      id: 'metric',
      icon: toNum(m.value) < 0 ? 'bi-graph-down-arrow' : 'bi-graph-up-arrow',
      ...tileOf(m),
      label: m.label.replace(/\s+over the period shown$/i, ''),
      sub: m.period?.label || null,
    });
  if (run?.confidence)
    out.push({
      id: 'confidence',
      icon: 'bi-shield-check',
      value: String(run.confidence).toUpperCase(),
      label: 'Confidence',
      sub: team?.audit?.total ? 'Multi-source, methodology-checked' : 'Multi-source',
    });
  if (rank?.of)
    out.push({
      id: 'universe',
      kind: 'base',
      icon: 'bi-globe2',
      value: rank.of.count.toLocaleString('en-US'),
      label: `${rank.of.noun[0].toUpperCase()}${rank.of.noun.slice(1)} ranked`,
      sub: rank.source ? rank.source.split(',')[0] : null,
    });
  else if (plan?.universe?.count > 0)
    out.push({
      id: 'universe',
      kind: 'base',
      icon: 'bi-buildings',
      value: Number(plan.universe.count).toLocaleString('en-US'),
      label: 'Companies screened',
      sub: plan.universe.basis || plan.universe.label || null,
    });
  const audit = team?.audit;
  const total = Number(audit?.total) || audit?.checks?.length || 0;
  if (total) {
    const passed = Number(audit?.passed ?? (audit?.checks || []).filter((c) => c.pass).length) || 0;
    out.push({
      id: 'checks',
      icon: 'bi-check2-circle',
      value: `${passed} of ${total}`,
      label: 'Methodology checks passed',
      sub: 'Calculation, data and source quality',
    });
  }
  return out;
}

/**
 * The four-slot KPI row above the Desk Summary (Nov 29 2026, universal dashboard repair).
 * Always four slots in one order; only their contents adapt, and every value is the run's
 * own (boardKpis), never an illustrative figure:
 *   1. the most relevant verified metric, or a labelled "no headline figure";
 *   2. the research confidence class (never turned into a percentage);
 *   3. what was actually screened: the ranked or screened universe, else the entities the
 *      question names (comparison subjects, the subject), else the sources reviewed;
 *   4. the methodology checks passed, linked to the failures, or "not run".
 */
export function kpiQuartet({
  kpis = [],
  spec = null,
  evidenceCount = 0,
  audit = null,
  metrics = null,
} = {}) {
  const by = Object.fromEntries((kpis || []).map((k) => [k.id, k]));
  const metric = by.metric || {
    id: 'metric',
    icon: 'bi-dash-circle',
    value: 'No headline figure',
    label: 'Primary metric',
    sub: 'No verified figure answers this question directly',
    muted: true,
  };
  const confidence = by.confidence || {
    id: 'confidence',
    icon: 'bi-shield',
    value: 'Not rated',
    label: 'Confidence',
    sub: 'The run did not report a confidence class',
    muted: true,
  };
  let universe = by.universe || null;
  if (!universe) {
    const cmp = (spec?.comparison?.subjects || []).filter(Boolean);
    const subj = spec?.subject || null;
    const noun = (k, n) =>
      ({ company: 'Company', country: 'Country', person: 'Person', sector: 'Sector' })[k]
        ? `${{ company: 'Company', country: 'Country', person: 'Person', sector: 'Sector' }[k]}${n === 1 ? '' : k === 'company' ? 'ies' : 's'} screened`.replace(
            'Companyies',
            'Companies',
          )
        : n === 1
          ? 'Entity screened'
          : 'Entities screened';
    if (cmp.length >= 2)
      universe = {
        id: 'universe',
        icon: 'bi-buildings',
        value: String(cmp.length),
        label: 'Entities compared',
        sub: cmp.slice(0, 4).join(', '),
      };
    else if (subj?.label || subj?.id)
      universe = {
        id: 'universe',
        icon: 'bi-building',
        value: '1',
        label: noun(subj.kind, 1),
        sub: `${subj.label || subj.id}, the subject of the question`,
      };
    else if (evidenceCount > 0)
      universe = {
        id: 'universe',
        icon: 'bi-journal-text',
        value: String(evidenceCount),
        label: evidenceCount === 1 ? 'Source reviewed' : 'Sources reviewed',
        sub: 'Records selected as evidence',
      };
    else
      universe = {
        id: 'universe',
        icon: 'bi-journal-x',
        value: 'None',
        label: 'Entities screened',
        sub: 'No entity or source was screened',
        muted: true,
      };
  }
  const total = Number(audit?.total) || audit?.checks?.length || 0;
  const failed = (audit?.checks || []).filter((c) => !c.pass);
  const checks = by.checks
    ? { ...by.checks, href: '#sa-methodology', failed: failed.map((c) => c.label || c.id) }
    : {
        id: 'checks',
        icon: 'bi-clipboard',
        value: total ? `${total - failed.length} of ${total}` : 'Not run',
        label: 'Methodology checks',
        sub: total ? 'Calculation, data and source quality' : 'No methodology audit for this run',
        muted: !total,
        href: total ? '#sa-methodology' : null,
        failed: failed.map((c) => c.label || c.id),
      };
  /* Benchmark validation (Nov 30 2026): the benchmarks lead with measures (FCF, capex and
     operating cash flow for a DCF; last close, one-month change, distance from the high and
     RSI for a technical read). When the run computed more than one measure, the strip is
     measure-led: the headline, up to three more computed measures, then only the tiles that
     carry information (two or more entities, an audit that ran, a confidence class). A
     single "1 Company screened", "Not run" or "Not rated" tile is filler and is dropped. */
  if (Array.isArray(metrics) && by.metric) {
    const seen = new Set([String(metric.label || '').toLowerCase()]);
    const extra = [];
    metrics.forEach((x, i) => {
      if (!x || x.unit === 'rank' || x.derived || toNum(x.value) == null) return;
      const label = String(x.label || '').replace(/\s+over the period shown$/i, '');
      const key = label.toLowerCase();
      if (!label || seen.has(key) || extra.length >= 3) return;
      seen.add(key);
      extra.push({
        id: `measure:${x.id || i}`,
        icon: toNum(x.value) < 0 ? 'bi-graph-down-arrow' : 'bi-graph-up-arrow',
        ...tileOf(x),
        label,
        sub: x.period?.label || null,
      });
    });
    if (extra.length) {
      const informative = [];
      if (universe && !universe.muted && Number(universe.value) >= 2) informative.push(universe);
      if (total) informative.push(checks);
      if (by.confidence) informative.push(confidence);
      return [metric, ...extra, ...informative].slice(0, 4);
    }
  }
  return [metric, confidence, universe, checks];
}

/**
 * The tiles a reader needs under the answer (Dec 31 2026): figures about the subject. What the
 * run says about itself (its confidence class, its checks, one company "screened", a figure it
 * does not have) is not a finding. It is stated once, in the methodology section.
 */
export function informativeTiles(tiles = []) {
  return (tiles || []).filter(
    (t) =>
      t &&
      !t.muted &&
      !['confidence', 'checks'].includes(t.id) &&
      !(t.id === 'universe' && !(toNum(t.value) >= 2)),
  );
}

/** A return is good or bad news; a level, a ratio or a debt is neither. The sign is in the text. */
export function metricTone(t) {
  if (!/\b(return|price change|against the (?:s&p|index|market))\b/i.test(String(t?.label || '')))
    return null;
  return /^\s*[-−]/.test(String(t.value)) ? 'neg' : /^\s*\+/.test(String(t.value)) ? 'pos' : null;
}

/* ------------------------------------------------------------------ methodology */

/**
 * The methodology card's four lines, in plain words: how the answer was computed, the
 * period, the sources, and the main caveat.
 */
import { plainMethod as plainMethodText } from './plain-method.js';

export function methodologyLines({
  rank = null,
  metrics = [],
  run = null,
  limitations = [],
  sourceLabels = {},
} = {}) {
  const lines = [];
  /* Benchmark validation (Nov 30 2026): the country wording only for a country ranking.
     Any bars chart reaches here as `rank` (an agency split, a technical relative chart), and
     every such answer used to say "Rank by each country's latest observation". */
  const countryRank =
    rank && (/^macro_rank_/.test(rank.id || '') || (rank.rows || []).some((r) => r.iso3));
  if (countryRank)
    lines.push({
      id: 'approach',
      icon: 'bi-list-ol',
      label: 'Approach',
      text: `Rank by each country's latest observation (${/^lowest/i.test(rank.title) ? 'lowest' : 'highest'} first), one source for all.`,
    });
  else if (metrics[0]?.method)
    lines.push({
      id: 'approach',
      icon: 'bi-calculator',
      label: 'Approach',
      text: `${metrics[0].label}: ${plainMethodText(metrics[0].method)}.`,
    });
  else if (rank?.method)
    lines.push({
      id: 'approach',
      icon: 'bi-list-ol',
      label: 'Approach',
      text: `${rank.title}: ${plainMethodText(rank.method)}.`,
    });
  const periods = [
    rank?.period ? `Ranking: ${rank.period}.` : null,
    ...metrics
      .filter((m) => m.unit !== 'rank' && m.period?.label)
      .slice(0, 1)
      .map((m) => `${m.label.replace(/\s+over the period shown$/i, '')}: ${m.period.label}.`),
  ].filter(Boolean);
  if (periods.length)
    lines.push({ id: 'period', icon: 'bi-calendar3', label: 'Period', text: periods.join(' ') });
  const searched = (run?.methodology?.plan?.tasks || []).map(
    (t) => sourceLabels[t.source] || t.source,
  );
  const named = [rank?.source, ...searched].filter(Boolean);
  if (named.length)
    lines.push({
      id: 'sources',
      icon: 'bi-database',
      label: 'Sources',
      text: `${[...new Set(named)].join('; ')}.`,
    });
  if (limitations[0])
    lines.push({
      id: 'caveat',
      icon: 'bi-exclamation-triangle',
      label: 'Key caveat',
      text: limitations[0],
    });
  return lines;
}

/* ------------------------------------------------------------------ evidence */

/** Evidence grouped by category for the sources strip: [{ id, label, count }], in order. */
export function evidenceGroups(evidence = [], categories = []) {
  const by = new Map();
  for (const e of evidence || [])
    if (e?.category) by.set(e.category, (by.get(e.category) || 0) + 1);
  return categories
    .filter(([id]) => by.has(id))
    .map(([id, label]) => ({ id, label, count: by.get(id) }));
}

/** The evidence a finding cites, in marker order: [{ marker, title, text, url }]. */
export function citedEvidence(finding, evidence = []) {
  const byMarker = new Map((evidence || []).map((e) => [e.marker, e]));
  return (finding?.markers || [])
    .map((m) => byMarker.get(String(m).replace(/[[\]]/g, '')))
    .filter(Boolean);
}

/* ------------------------------------------------------------------ resources belt */

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/**
 * Every resource a research run used, for the sources belt (SonarSourceBelt `items`):
 * the Ezana sources it searched and that returned evidence, the publishers named on its
 * charts, then each evidence record with a link. -> belt items.
 */
export function researchResources(state, { sourceLabels = {}, max = 40 } = {}) {
  const out = [];
  const seen = new Set();
  const add = (r) => {
    const key = `${r.kind}:${(r.href || r.label || '').toLowerCase()}`;
    if (!r.label || seen.has(key)) return;
    seen.add(key);
    out.push({ ...r, key });
  };
  const evidence = state?.run?.evidence || [];
  const used = new Set(evidence.map((e) => e.source));
  for (const t of state?.run?.methodology?.plan?.tasks || []) {
    if (used.has(t.source))
      add({
        kind: 'dataset',
        label: sourceLabels[t.source] || t.source,
        sub: 'Ezana dataset',
        href: null,
      });
  }
  for (const v of state?.analysis?.visualizations || []) {
    if (!v?.source) continue;
    const label = String(v.source).replace(/\s*\(public domain\)\s*$/i, '');
    add({
      kind: 'publisher',
      label: label.length > 60 ? `${label.slice(0, 59)}…` : label,
      sub: 'Data publisher',
      href: null,
    });
  }
  /* A computed correlation names the price data it used (correlationEvidence). */
  for (const e of evidence) {
    if (e?.source !== 'price_history' || e.category !== 'market_data') continue;
    add({
      kind: 'dataset',
      label: e.publisher || e.title,
      sub: e.publisher ? e.title.replace(`${e.publisher}: `, '') : 'Daily prices',
      href: null,
    });
  }
  for (const e of evidence) {
    if (!e?.url || !/^https?:/i.test(e.url)) continue;
    add({
      kind: e.source === 'news' ? 'news' : 'web',
      label: e.title?.length > 60 ? `${e.title.slice(0, 59)}…` : e.title || hostOf(e.url),
      sub: hostOf(e.url),
      href: e.url,
      external: true,
    });
  }
  return out.slice(0, max);
}

/* ------------------------------------------------------------------ line chart */

/** 3 to 5 round ticks spanning [min, max] -> { ticks, lo, hi }. */
export function niceScale(min, max, count = 5) {
  if (!num(min) || !num(max)) return { ticks: [0, 1], lo: 0, hi: 1 };
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw) || 10 * pow;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let t = lo; t <= hi + step / 2; t += step)
    ticks.push(+(Math.round(t / step) * step).toFixed(6));
  return { ticks, lo, hi };
}

/**
 * Geometry for the board's line chart in a 0..100 x 0..100 box (the SVG stretches; labels are
 * HTML): the line, the area under it, the y ticks and five x labels, plus the change chip.
 * series: [{ x, y }] oldest first. Null under two points.
 */
export function lineGeometry(series) {
  const s = (series || []).filter((p) => p && num(Number(p.y)));
  if (s.length < 2) return null;
  const ys = s.map((p) => Number(p.y));
  const lowV = Math.min(...ys);
  const highV = Math.max(...ys);
  const { ticks, lo, hi } = niceScale(lowV, highV, 5);
  const x = (i) => +((i / (s.length - 1)) * 100).toFixed(3);
  const y = (v) => +(100 - ((v - lo) / (hi - lo || 1)) * 100).toFixed(3);
  const line = s.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(Number(p.y))}`).join(' ');
  const first = ys[0];
  const last = ys[ys.length - 1];
  const xIdx = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (s.length - 1)));
  return {
    line,
    area: `${line} L100 100 L0 100 Z`,
    ticks: ticks.map((t) => ({ value: t, y: y(t) })),
    xLabels: [...new Set(xIdx)].map((i) => ({ x: x(i), label: String(s[i].x) })),
    end: { x: 100, y: y(last) },
    first,
    last,
    low: lowV,
    high: highV,
    changePct: first ? ((last - first) / Math.abs(first)) * 100 : null,
    from: String(s[0].x),
    to: String(s[s.length - 1].x),
  };
}

/**
 * Nov 7: the executive answer's meta line, three short facts under the headline: how recent
 * the data is, the lead source, and how many resources the run used.
 * -> [{ id, icon, text }]
 */
export function execMeta({ rank, resources = [], evidence = [] } = {}) {
  const out = [];
  const period = String(rank?.period || '');
  const m = /latest data:\s*([A-Za-z]{3,9}\s+\d{4}|\d{4}(?:-\d{2})?)/i.exec(period);
  const when = m ? m[1] : /^\d{4}-\d{2}/.test(period) ? period.slice(0, 7) : '';
  if (when) out.push({ id: 'when', icon: 'bi-calendar3', text: `Data to ${when}` });
  const src = String(rank?.source || '')
    .split(/[,(;]/)[0]
    .trim();
  if (src) out.push({ id: 'source', icon: 'bi-bank', text: src });
  const n = resources.length || evidence.length;
  if (n)
    out.push({
      id: 'used',
      icon: 'bi-collection',
      text: `${n} ${n === 1 ? 'source' : 'sources'} used`,
    });
  return out;
}

/**
 * Whether a finished report renders as the research board (Nov 29 2026 repair). Every report
 * with an answer does, an investment memo included: the memo's conclusion and findings feed
 * the Desk Summary and the composed dashboard, and its own body (financial statements,
 * ranked risks, analysis by angle) is supporting detail under them. Before this, a memo (any
 * deep, risk, dependence or "analyze" question about one company, including a DCF request)
 * bypassed the board and the 6.7 composer and rendered as a long document.
 */
export function isBoardReport(report) {
  return Boolean(report && (report.executiveConclusion || report.keyFindings?.length));
}

export { plainMethod } from './plain-method.js';

/* ── Sonar 6.7 final integration (Nov 30 2026) ─────────────────────────
   Government answers lead with coverage: the fiscal-year span the warehouse holds and any
   missing years, stated as missing, never as zero. Uses ownership.js's visualDomain. */
export function contractCoverage(visualizations = []) {
  const years = new Set();
  let source = null;
  for (const v of visualizations || []) {
    if (visualDomain(v) !== 'government') continue;
    source = source || v.source || null;
    for (const p of v.series || []) {
      const m = /(?:FY\s*)?((?:19|20)\d{2})/.exec(String(p.x ?? p.label ?? ''));
      if (m && Number.isFinite(Number(p.y ?? p.value))) years.add(Number(m[1]));
    }
    for (const r of v.rows || []) {
      const m = /^FY\s*((?:19|20)\d{2})$/.exec(String(r.label || ''));
      if (m && Number.isFinite(Number(r.value))) years.add(Number(m[1]));
    }
  }
  if (!source && !years.size) return null;
  const ys = [...years].sort((a, b) => a - b);
  const missing = [];
  for (let y = ys[0]; ys.length && y <= ys[ys.length - 1]; y += 1)
    if (!years.has(y)) missing.push(y);
  const span = ys.length ? `FY${ys[0]} to FY${ys[ys.length - 1]}` : null;
  const text = [
    `Coverage first: federal contract obligations${span ? ` cover ${span}` : ''}${source ? ` (${source})` : ''}.`,
    missing.length
      ? `No records for ${missing.map((y) => `FY${y}`).join(', ')}: shown as missing, not as zero obligations.`
      : null,
    'Obligations are funding commitments, not recognized revenue, and award-level history is partial; the absence of a record does not mean the absence of government business.',
  ]
    .filter(Boolean)
    .join(' ');
  return { span, missing, source, text };
}

/* ── correlation answers (benchmark 02) ───────────────────────────────── */

const r2 = (v) => (v == null ? 'n/a' : minus(v.toFixed(2)));

/** KPI tiles from the computed correlation section (never a filler tile). */
export function correlationKpis(sec) {
  if (!sec?.tickers?.length) return null;
  const top = sec.pairs?.[0];
  const low = sec.pairs?.[sec.pairs.length - 1];
  return [
    {
      id: 'metric',
      icon: 'bi-grid-3x3',
      value: r2(sec.average),
      label: 'Average pairwise correlation',
      sub: `Daily returns, ${sec.period?.label || ''}`.trim(),
    },
    top
      ? {
          id: 'measure:top',
          icon: 'bi-link-45deg',
          value: r2(top.r),
          label: `Most alike: ${top.a} and ${top.b}`,
          sub: `${top.n} shared sessions`,
        }
      : null,
    low && low !== top
      ? {
          id: 'measure:low',
          icon: 'bi-arrows-angle-expand',
          value: r2(low.r),
          label: `Least alike: ${low.a} and ${low.b}`,
          sub: `${low.n} shared sessions`,
        }
      : null,
    {
      id: 'universe',
      icon: 'bi-collection',
      value: String(sec.tickers.length),
      label: 'Stocks correlated',
      kind: 'base',
      sub: sec.universe?.label || null,
    },
  ].filter(Boolean);
}

/**
 * Computed-first Desk Summary for a correlation answer: the headline and summary state the
 * matrix's own figures, period and basis. The model's text is kept only when it states no
 * figure (it never saw the matrix).
 */
export function correlationDeskReport(sec, { modelSummary = '' } = {}) {
  if (!sec?.tickers?.length) return null;
  const top = sec.pairs?.[0];
  const low = sec.pairs?.[sec.pairs.length - 1];
  const strength = (r) => (r >= 0.7 ? 'closely' : r >= 0.4 ? 'moderately' : 'loosely');
  const headline = `${sec.universe?.label || 'These stocks'} moved ${strength(sec.average ?? 0)} together: average pairwise correlation ${r2(sec.average)} (${sec.period?.label}).`;
  const para = [
    `Computed from ${sec.observations} shared daily returns, ${sec.dates?.from} to ${sec.dates?.to}, for ${sec.tickers.join(', ')}. ${sec.basis}`,
    top
      ? `${top.a} and ${top.b} moved most alike (${r2(top.r)}); ${low && low !== top ? `${low.a} and ${low.b} least (${r2(low.r)}).` : ''}`
      : '',
    sec.excluded?.length
      ? `Not included: ${sec.excluded.map((e) => `${e.ticker} (${e.reason})`).join('; ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  const t = String(modelSummary || '');
  const takeaways = [];
  const vols = Object.entries(sec.stats || {}).filter(([, v]) => v.totalReturn != null);
  if (vols.length) {
    const best = vols.sort((a, b) => b[1].totalReturn - a[1].totalReturn)[0];
    takeaways.push(
      `${best[0]} returned the most over the period, ${minus((best[1].totalReturn * 100).toFixed(1))}%.`,
    );
  }
  if (sec.insufficient?.length)
    takeaways.push(
      `${sec.insufficient.length} pair${sec.insufficient.length === 1 ? ' has' : 's have'} too few shared sessions for a coefficient.`,
    );
  takeaways.push(
    'Correlation describes co-movement of daily returns, not cause, and changes over time.',
  );
  return {
    headline,
    paras: [para],
    takeaways: takeaways.slice(0, 3),
    interpretation: t && !/\d/.test(t) ? t : null,
    withheld: t && /\d/.test(t) ? ['states figures the computed matrix does not contain'] : [],
  };
}

/* ── correlation evidence (Sonar 6.7 release remediation) ──────────────────
   A computed correlation enters the same evidence registry as retrieved records: one
   market-data record per price provider (what was loaded, for which stocks and sessions,
   on which adjustment basis) and one calculated record for the matrix (method, minimum
   overlap, the pairwise overlap range, the missing sessions). The Desk Summary count, its
   source list and the Evidence and sources panel all read these records. */
const PROVIDER_NAMES = {
  fmp: ['Financial Modeling Prep', 'end-of-day prices, split-adjusted (not dividend-adjusted)'],
  alpaca: ['Alpaca market data', 'daily bars, IEX feed, split- and dividend-adjusted'],
};

export function correlationEvidence(sec) {
  if (!sec || sec.unavailable || !sec.tickers?.length || !sec.provenance) return [];
  const pv = sec.provenance;
  const cov = pv.coverage || {};
  const out = [];
  for (const p of pv.providers || []) {
    const tks = Object.entries(cov)
      .filter(([, c]) => c.provider === p)
      .map(([t]) => t);
    const [name, desc] = PROVIDER_NAMES[p] || [p, 'daily prices'];
    out.push({
      id: `corr-prices-${p}`,
      marker: `P${out.length + 1}`,
      source: 'price_history',
      category: 'market_data',
      title: `${name}: ${desc}`,
      publisher: name,
      date: sec.dates?.to || null,
      text: `Daily closes for ${tks.join(', ')}, ${sec.dates?.from} to ${sec.dates?.to}. ${sec.basis}`,
    });
  }
  const counts = (sec.pairs || []).map((x) => x.n).filter(Number.isFinite);
  const lo = counts.length ? Math.min(...counts) : null;
  const hi = counts.length ? Math.max(...counts) : null;
  const gaps = Object.entries(cov).filter(([, c]) => c.missing > 0);
  out.push({
    id: 'corr-matrix',
    marker: `P${out.length + 1}`,
    source: 'price_history',
    category: 'calculated',
    title: 'Pairwise correlation of daily returns (computed by Ezana)',
    publisher: 'Ezana',
    date: sec.dates?.to || null,
    text: [
      `${pv.returns}. Pearson correlation per pair; at least ${sec.minObservations} overlapping returns per coefficient.`,
      lo != null ? `Overlapping returns per pair: ${lo === hi ? lo : `${lo} to ${hi}`}.` : null,
      gaps.length
        ? `Sessions missing against the union of ${pv.unionSessions}: ${gaps.map(([t, c]) => `${t} ${c.missing}`).join(', ')}; those sessions are left out for every pair.`
        : `No stock is missing a session in the period (${pv.unionSessions} sessions).`,
      sec.insufficient?.length
        ? `${sec.insufficient.length} pair(s) below the minimum overlap have no coefficient.`
        : null,
      sec.excluded?.length
        ? `Not included: ${sec.excluded.map((e) => `${e.ticker} (${e.reason})`).join('; ')}.`
        : null,
    ]
      .filter(Boolean)
      .join(' '),
  });
  return out;
}

/* ── government contract years (Sonar 6.7 release remediation) ────────────
   A fiscal-year history of federal contract obligations distinguishes, year by year:
     observed       a record with obligations above zero
     observed_zero  a record with zero obligations (a real zero, drawn as one)
     missing        inside the recorded span, but no record: not zero, not drawn as a bar
     incomplete     the federal fiscal year still in progress (or a year the payload flags
                    as partially synced): what is recorded so far, marked as such
     unknown        inside the requested window but outside the dataset's declared coverage
   The federal fiscal year ends September 30 (FY2027 begins October 1 2026). */
const fyOf = (x) => {
  const m = /(?:FY\s*)?((?:19|20)\d{2})/.exec(String(x ?? ''));
  return m ? Number(m[1]) : null;
};
export const federalFiscalYear = (d) => {
  const t = d instanceof Date ? d : new Date(d);
  return t.getUTCMonth() >= 9 ? t.getUTCFullYear() + 1 : t.getUTCFullYear();
};

export function contractYearStates(vis, { now = new Date() } = {}) {
  if (!vis || visualDomain(vis) !== 'government') return null;
  const pts = (vis.series || vis.rows || [])
    .map((p) => ({
      fy: fyOf(p.x ?? p.label),
      y: p.y ?? p.value,
      partial: Boolean(p.partial || p.incomplete),
    }))
    .filter((p) => p.fy != null);
  if (pts.length < 2) return null;
  const fyNow = federalFiscalYear(now);
  const by = new Map(pts.map((p) => [p.fy, p]));
  const cov = vis.coverage || {};
  const win = vis.window || {};
  const flagged = new Set((vis.incompleteYears || []).map(Number));
  const first = Math.min(win.from ?? Infinity, ...pts.map((p) => p.fy));
  const last = Math.max(win.to ?? -Infinity, ...pts.map((p) => p.fy));
  const years = [];
  for (let fy = first; fy <= last; fy += 1) {
    const p = by.get(fy);
    const n = p && p.y != null && p.y !== '' ? Number(p.y) : null;
    const outside =
      (cov.from != null && fy < Number(cov.from)) || (cov.to != null && fy > Number(cov.to));
    let state;
    if (outside && n == null) state = 'unknown';
    else if (fy >= fyNow || flagged.has(fy) || p?.partial)
      state = n == null ? 'unknown' : 'incomplete';
    else if (n == null || !Number.isFinite(n)) state = 'missing';
    else state = n === 0 ? 'observed_zero' : 'observed';
    years.push({ fy, value: Number.isFinite(n) ? n : null, state });
  }
  return { years, fyNow, unit: vis.unit || 'USD', source: vis.source || null };
}
