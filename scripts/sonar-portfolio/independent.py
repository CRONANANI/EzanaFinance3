#!/usr/bin/env python3
"""Expected values for the portfolio engine, computed WITHOUT it (Dec 27 2026).

Generates its own synthetic prices with numpy, computes every figure from textbook definitions
with numpy and scipy, and writes both to independent.json. check-sonar-portfolio-numbers.mjs
feeds the same prices to the engine and compares. Nothing here imports or copies engine code;
if the two disagree, one of them is wrong. Rerun only to add cases:

    python3 scripts/sonar-portfolio/independent.py
"""
import json, os
import numpy as np
from scipy import optimize, stats

rng = np.random.default_rng(20261227)
N = 260
days = [str(d) for d in np.busday_offset('2025-12-26', np.arange(N + 1), roll='forward')]
mk = 0.0003 + 0.009 * rng.standard_normal(N)
spec = {'AA': (1.4, .012), 'BB': (0.8, .010), 'CC': (0.3, .008), 'DD': (1.1, .015), 'EE': (0.6, .007)}
rets = {k: b * mk + s * rng.standard_normal(N) for k, (b, s) in spec.items()}
fund = {'FF': 0.05 * mk + 0.004 * rng.standard_normal(N)}
px = lambda r, p0: np.round(p0 * np.cumprod(np.concatenate([[1], 1 + r])), 6)
P = {k: px(r, 100) for k, r in rets.items()}
P['FF'] = px(fund['FF'], 50); B = px(mk, 400)
R = {k: p[1:] / p[:-1] - 1 for k, p in P.items()}; m = B[1:] / B[:-1] - 1
qty = {'AA': 300, 'BB': 250, 'CC': 200, 'DD': 120, 'EE': 90}; cash = 20000.0
sector = {'AA': 'Information Technology', 'BB': 'Information Technology', 'CC': 'Health Care', 'DD': 'Energy', 'EE': 'Health Care'}
ann = np.sqrt(252)
cov = lambda a, b: np.cov(a, b, ddof=1)[0, 1]
val = {k: q * P[k][-1] for k, q in qty.items()}; inv = sum(val.values()); tot = inv + cash
w = {k: v / tot for k, v in val.items()}; wi = {k: v / inv for k, v in val.items()}
port = sum(w[k] * R[k] for k in qty)
def dd(r):
    c = np.cumprod(np.concatenate([[1], 1 + r])); return float((c / np.maximum.accumulate(c) - 1).min())
def stat(r):
    return dict(volatility=float(r.std(ddof=1) * ann), beta=float(cov(r, m) / m.var(ddof=1)),
                correlation=float(np.corrcoef(r, m)[0, 1]), maxDrawdown=dd(r),
                trackingError=float((r - m).std(ddof=1) * ann), cumulative=float(np.prod(1 + r) - 1))
out = {'days': days, 'prices': {k: p.tolist() for k, p in P.items()}, 'benchmark': B.tolist(),
       'quantity': qty, 'cash': cash, 'sector': sector, 'expected': {}}
E = out['expected']
E['weights'] = w; E['investedWeights'] = wi
E['replay'] = stat(port)
E['effective'] = 1 / sum(x * x for x in wi.values())
E['riskShare'] = {k: float(w[k] * cov(R[k], port) / port.var(ddof=1)) for k in qty}
E['pairAA_BB'] = float(np.corrcoef(R['AA'], R['BB'])[0, 1])
# account history: buy on day 60 with the cash, hold
acct = sum(q * P[k] for k, q in qty.items()) + cash
a = acct[60:]; b = B[60:]; ar = a[1:] / a[:-1] - 1; br = b[1:] / b[:-1] - 1
E['study'] = dict(portfolioReturn=float(a[-1] / a[0] - 1), benchmarkReturn=float(b[-1] / b[0] - 1),
    correlation=float(np.corrcoef(ar, br)[0, 1]), beta=float(cov(ar, br) / br.var(ddof=1)),
    trackingError=float((ar - br).std(ddof=1) * ann), volatility=float(ar.std(ddof=1) * ann), maxDrawdown=dd(ar))
out['account'] = a.tolist(); out['accountDays'] = days[60:]
# risk-free: a yield that steps; the rate known at the start of each interval applies
y = np.where(np.arange(N + 1) < 150, 4.2, 3.8); out['bill'] = y.tolist()
rf = (1 + y[60:-1] / 100) ** (1 / 252) - 1
ex = ar - rf; exb = br - rf
E['sharpe'] = float(ex.mean() / ex.std(ddof=1) * ann)
lr = stats.linregress(exb, ex)
E['alpha'] = dict(value=float(lr.intercept * 252), se=float(lr.intercept_stderr * 252))
# rebalancing: AA capped at 20% of invested, proceeds to cash
cut = wi['AA'] - 0.20
E['rebalance'] = dict(turnover=cut, aaAccount=0.20 * inv / tot, aaAfter=0.20 / (1 - cut), cashAccount=(cash + cut * inv) / tot)
# sector cap 45% on IT, pro rata, after the position cap on AA
it = 0.20 + wi['BB']; scale = min(1, 0.45 / it)
E['sectorCap'] = dict(AA=0.20 * scale, BB=wi['BB'] * scale)
# sector shock: IT falls 25%
E['sectorShock'] = -0.25 * (w['AA'] + w['BB'])
E['marketShock'] = float(sum(-0.2 * w[k] * cov(R[k], m) / m.var(ddof=1) for k in qty))
# add FF at 10% of the account, sold pro rata from holdings
held = sum(w.values())
plus = sum(w[k] * (1 - 0.1 / held) * R[k] for k in qty) + 0.1 * R['FF']
E['withFF'] = stat(plus)
E['independenceFF'] = 1 - max(np.corrcoef(R['FF'], port)[0, 1] ** 2, np.corrcoef(R['FF'], m)[0, 1] ** 2)
# overlap of two funds
f1 = {'AA': 6, 'BB': 5, 'CC': 4}; f2 = {'BB': 7, 'CC': 2, 'DD': 3}
out['fund1'] = f1; out['fund2'] = f2
E['overlap'] = sum(min(f1[k], f2[k]) for k in f1 if k in f2) / 100
# regression on market and a second series, one at a time beside the market
dy = np.diff(y) + 0.03 * rng.standard_normal(N); lvl = 4 + np.concatenate([[0], np.cumsum(dy)]); out['rate'] = np.round(lvl, 6).tolist()
d = np.diff(np.round(lvl, 6)); X = np.column_stack([np.ones(N), m, d]); beta, res, *_ = np.linalg.lstsq(X, port, rcond=None)
s2 = res[0] / (N - 3); se = np.sqrt(np.diag(s2 * np.linalg.inv(X.T @ X)))
E['macro'] = dict(effect=float(beta[2] * 0.1), error=float(se[2] * 0.1), t=float(beta[2] / se[2]))
# optimizer: long only, cap 35%, on a plain covariance, by an independent solver
k5 = list(qty); C = np.cov(np.array([R[k] for k in k5]), ddof=0) * 252
def shrink(X):
    p, n = X.shape; X = X - X.mean(1, keepdims=True); S = X @ X.T / n; mu = np.trace(S) / p
    d2 = ((S - mu * np.eye(p)) ** 2).sum(); b2 = min(sum(((np.outer(X[:, t], X[:, t]) - S) ** 2).sum() for t in range(n)) / n**2, d2)
    k = b2 / d2; return (1 - k) * S + k * mu * np.eye(p), k
Sg, k = shrink(np.array([R[x] for x in k5])); Sg = Sg * 252
con = [{'type': 'eq', 'fun': lambda x: x.sum() - 1}]; bd = [(0, .35)] * 5; x0 = np.ones(5) / 5
opt = lambda f: optimize.minimize(f, x0, bounds=bd, constraints=con, method='SLSQP', options=dict(ftol=1e-14, maxiter=2000)).x
E['minVariance'] = dict(zip(k5, map(float, opt(lambda x: x @ Sg @ x * 100))))
E['maxDiversification'] = dict(zip(k5, map(float, opt(lambda x: -(x @ np.sqrt(np.diag(Sg))) / np.sqrt(x @ Sg @ x)))))
def rp(x): r = x * (Sg @ x); return ((r / r.sum() - 0.2) ** 2).sum() * 1e4
E['riskParity'] = dict(zip(k5, map(float, opt(rp))))
E['shrinkage'] = float(k)
# dividends: 4 regular payments and one special inside a year
E['income'] = dict(ttm=4 * 0.5, annual=4 * 0.5 * 300, yieldAA=2.0 / P['AA'][-1])
# liquidity: 10% participation
E['liquidity'] = dict(days=300 / (1000 * 0.1))
path = os.path.join(os.path.dirname(__file__), 'independent.json')
json.dump(out, open(path, 'w'))
print('wrote', path, os.path.getsize(path))
