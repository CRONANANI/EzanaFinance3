/**
 * Least squares with errors that allow for days that are alike (Phase VI, Dec 28 2026).
 *
 * Daily returns come in quiet and wild stretches and are slightly linked from one day to the next, which
 * makes ordinary standard errors too small. Newey-West errors allow for both. VIF says how far one column
 * is already explained by the others: above 5, two columns cannot be told apart and neither coefficient
 * means much on its own. Pure.
 */
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

export function inverse(m) {
  const n = m.length;
  const a = m.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c += 1) {
    let p = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-14) return null;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    for (let j = 0; j < 2 * n; j += 1) a[c][j] /= d;
    for (let r = 0; r < n; r += 1) {
      if (r === c) continue;
      const f = a[r][c];
      if (f) for (let j = 0; j < 2 * n; j += 1) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((r) => r.slice(n));
}

/**
 * @param {number[]} y
 * @param {number[][]} cols  without the constant, which is added
 * @returns {{ n, r2, coef: Array<{ value, se, t }> }|null}  coef[0] is the constant
 */
export function fit(y, cols, { lags = null } = {}) {
  const n = y.length;
  const X = [y.map(() => 1), ...cols];
  const k = X.length;
  if (n < k + 10) return null;
  /* Each column on its own scale, so a yield in points and a return in shares can be inverted together. */
  const size = X.map((c) => Math.sqrt(dot(c, c) / n) || 0);
  if (size.some((s) => !(s > 0))) return null;
  const Z = X.map((c, i) => c.map((v) => v / size[i]));
  const inv = inverse(Z.map((a) => Z.map((b) => dot(a, b))));
  if (!inv) return null;
  const xy = Z.map((c) => dot(c, y));
  const beta = inv.map((r) => dot(r, xy));
  const e = y.map((v, i) => v - Z.reduce((s, c, j) => s + c[i] * beta[j], 0));
  const L = lags ?? Math.floor(4 * (n / 100) ** (2 / 9));
  const S = Array.from({ length: k }, () => Array(k).fill(0));
  for (let l = 0; l <= L; l += 1) {
    const w = l === 0 ? 1 : 1 - l / (L + 1);
    for (let i = l; i < n; i += 1)
      for (let a = 0; a < k; a += 1)
        for (let b = 0; b < k; b += 1) {
          const v = e[i] * e[i - l] * Z[a][i] * Z[b][i - l];
          S[a][b] += w * v;
          if (l) S[b][a] += w * v;
        }
  }
  const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, i) => s + v * B[i][j], 0)));
  const V = mul(mul(inv, S), inv);
  const mean = y.reduce((s, v) => s + v, 0) / n;
  const sst = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  return {
    n,
    r2: sst > 0 ? 1 - dot(e, e) / sst : null,
    coef: beta.map((b, i) => {
      const value = b / size[i];
      const se = Math.sqrt(Math.max(0, (V[i][i] * n) / (n - k))) / size[i];
      return { value, se, t: se > 0 ? value / se : null };
    }),
  };
}

/** How far each column is explained by the others: 1 is not at all. */
export function vif(cols) {
  if (cols.length < 2) return cols.map(() => 1);
  return cols.map((c, i) => {
    const f = fit(
      c,
      cols.filter((_, j) => j !== i),
      { lags: 0 },
    );
    return f?.r2 != null && f.r2 < 1 ? 1 / (1 - f.r2) : null;
  });
}
