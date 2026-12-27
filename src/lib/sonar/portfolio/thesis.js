/**
 * The portfolio, and each proposed change, against what the reader wrote down (Dec 27 2026).
 * Pure. Only recorded fields are used: nothing about goals is inferred, and what the thesis
 * does not record (an exit condition, for one) is said to be unrecorded.
 */
const r = (x, d = 4) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const HORIZON = {
  lt_1y: 'under 1 year',
  '1_3y': '1 to 3 years',
  '3_5y': '3 to 5 years',
  '5y_plus': '5 years or more',
};
const clip = (s, n) => (s ? String(s).replace(/\s+/g, ' ').trim().slice(0, n) : null);

/** One shape for a personal mock thesis and a council fund's mandate. */
export function cleanThesis(row, source) {
  if (!row) return null;
  if (source === 'fund') {
    const focus = (row.focus_sectors || []).filter(Boolean);
    const out = (row.excluded_sectors || []).filter(Boolean);
    if (!row.investment_thesis && !focus.length && !out.length) return null;
    return {
      name: 'Fund mandate',
      objective: clip(row.investment_thesis, 280),
      horizon: clip(row.mandate_horizon, 60),
      risk: null,
      sectors: focus,
      excluded: out,
      cap: null,
      rules: clip(row.investment_style, 160),
    };
  }
  return {
    name: clip(row.name, 60) || 'Your thesis',
    objective: clip(row.objective, 280),
    horizon: HORIZON[row.time_horizon] || null,
    risk: row.risk_tolerance || null,
    sectors: (row.sector_focus || []).filter(Boolean),
    excluded: [],
    cap: Number(row.max_single_name_pct) > 0 ? Number(row.max_single_name_pct) / 100 : null,
    rules: clip(row.position_rules, 280),
  };
}

const BETA_MAX = { conservative: 0.9, moderate: 1.3, aggressive: Infinity };

/** One set of invested weights against the thesis: [{ id, label, pass, text }]. */
export function thesisChecks(thesis, { holdings, beta = null }) {
  const p = (x) => `${(x * 100).toFixed(1)}%`;
  const out = [];
  if (thesis.sectors.length) {
    const inside = holdings
      .filter((h) => thesis.sectors.includes(h.sector))
      .reduce((s, h) => s + h.weight, 0);
    const total = holdings.reduce((s, h) => s + h.weight, 0) || 1;
    out.push({
      id: 'focus',
      label: 'Sector focus',
      value: r(inside / total),
      pass: inside / total >= 0.5,
      text: `${p(inside / total)} is in ${thesis.sectors.join(', ')}`,
    });
  }
  if (thesis.excluded.length) {
    const bad = holdings.filter((h) => thesis.excluded.includes(h.sector) && h.weight > 0);
    out.push({
      id: 'excluded',
      label: 'Excluded sectors',
      pass: !bad.length,
      text: bad.length ? `${bad.map((h) => h.ticker).join(', ')} in excluded sectors` : 'none held',
    });
  }
  if (thesis.cap) {
    const over = holdings.filter((h) => h.weight > thesis.cap + 1e-6 && !h.fund);
    out.push({
      id: 'cap',
      label: `Position limit ${p(thesis.cap)}`,
      pass: !over.length,
      text: over.length
        ? `${over
            .map((h) => `${h.ticker} ${p(h.weight)}`)
            .slice(0, 3)
            .join(', ')} above it`
        : 'all within it',
    });
  }
  if (thesis.risk && BETA_MAX[thesis.risk] && beta != null)
    out.push({
      id: 'risk',
      label: `${thesis.risk[0].toUpperCase()}${thesis.risk.slice(1)} risk`,
      value: beta,
      pass: beta <= BETA_MAX[thesis.risk],
      text: `measured beta ${beta.toFixed(2)}`,
    });
  return out;
}

/** The current portfolio and each strategy's proposal, against the same thesis. */
export function thesisStudy({ thesis, holdings, beta, proposals = [], notes = [] }) {
  if (!thesis) return { status: 'none', reason: 'no thesis is recorded for this portfolio' };
  const now = thesisChecks(thesis, { holdings, beta });
  const failed = new Set(now.filter((c) => !c.pass).map((c) => c.id));
  return {
    status: 'ok',
    thesis,
    checks: now,
    proposals: proposals.map((x) => {
      const c = thesisChecks(thesis, { holdings: x.holdings, beta: x.beta ?? null });
      const broke = c.filter((y) => !y.pass && !failed.has(y.id)).map((y) => y.label);
      const fixed = c.filter((y) => y.pass && failed.has(y.id)).map((y) => y.label);
      return { id: x.id, name: x.name, broke, fixed, fits: !broke.length };
    }),
    notes: notes.length,
    unrecorded: ['conditions that would end the thesis'],
  };
}
