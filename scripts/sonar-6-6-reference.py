#!/usr/bin/env python3
"""
Sonar 6.6 frozen reference calculations (independent of the JavaScript engine).

Written separately in Python from the textbook formulas, so the expected outputs in
tests/fixtures/sonar-6-6/reference.json are not produced by the code under test.

    python3 scripts/sonar-6-6-reference.py   # rewrites the fixture

Formulas (end-of-year discounting unless mid_year):
  revenue_t = revenue_{t-1} * (1 + g_t)
  EBIT_t = revenue_t * m_t ; taxes_t = max(EBIT_t, 0) * tax_t
  D&A_t = revenue_t * da_t ; capex_t = revenue_t * cx_t
  dNWC_t = (revenue_t - revenue_{t-1}) * nwc_t
  FCFF_t = EBIT_t - taxes_t + D&A_t - capex_t - dNWC_t
  TV (perpetuity) = FCFF_N * (1 + g) / (r - g) ; TV (exit) = metric_N * multiple
  EV = sum FCFF_t / (1+r)^t + TV / (1+r)^N
  equity = EV + cash - debt - minority ; per share = equity / diluted shares
  WACC = E/(D+E) * (rf + beta*erp) + D/(D+E) * kd * (1 - t)
"""
import json
import os


def dcf(c):
    n = c["horizon"]
    rev = c["revenue"]
    r = c["wacc"]
    pv = 0.0
    years = []
    for k in range(n):
        prev = rev
        rev = prev * (1 + c["growth"][k])
        ebit = rev * c["margin"][k]
        taxes = max(ebit, 0.0) * c["tax"][k]
        da = rev * c["da"][k]
        capex = rev * c["capex"][k]
        dnwc = (rev - prev) * c["nwc"][k]
        fcff = ebit - taxes + da - capex - dnwc
        e = (k + 1) - (0.5 if c.get("mid_year") else 0.0)
        pv += fcff / (1 + r) ** e
        years.append({"revenue": rev, "ebit": ebit, "ebitda": ebit + da, "fcff": fcff})
    last = years[-1]
    if c["terminal"]["method"] == "perpetuity":
        g = c["terminal"]["growth"]
        tv = last["fcff"] * (1 + g) / (r - g)
    else:
        tv = last[c["terminal"]["metric"]] * c["terminal"]["multiple"]
    pvtv = tv / (1 + r) ** n
    ev = pv + pvtv
    out = {"fcff": [y["fcff"] for y in years], "pv_forecast": pv, "terminal_value": tv, "pv_terminal": pvtv, "ev": ev, "terminal_share": pvtv / ev}
    if "cash" in c and "debt" in c:
        eq = ev + c["cash"] - c["debt"] - c.get("minority", 0.0)
        out["equity"] = eq
        if c.get("shares"):
            out["per_share"] = eq / c["shares"]
    return out


def flat(v, n=5):
    return [v] * n


BASE = {
    "horizon": 5,
    "revenue": 1000.0,
    "growth": flat(0.10),
    "margin": flat(0.20),
    "tax": flat(0.21),
    "da": flat(0.05),
    "capex": flat(0.06),
    "nwc": flat(0.10),
    "wacc": 0.09,
    "terminal": {"method": "perpetuity", "growth": 0.025},
    "cash": 200.0,
    "debt": 300.0,
    "minority": 10.0,
    "shares": 100.0,
}

cases = {}
cases["simple"] = {"input": BASE, "expected": dcf(BASE)}
c2 = dict(BASE, margin=[0.15, 0.17, 0.19, 0.21, 0.23], growth=[0.20, 0.16, 0.12, 0.08, 0.04])
cases["changing_margin"] = {"input": c2, "expected": dcf(c2)}
c3 = dict(BASE, capex=flat(0.20))
cases["high_capex"] = {"input": c3, "expected": dcf(c3)}
c4 = dict(BASE, nwc=flat(0.40))
cases["working_capital_intensive"] = {"input": c4, "expected": dcf(c4)}
c5 = dict(BASE, terminal={"method": "exit_multiple", "metric": "ebitda", "multiple": 12.0})
cases["exit_multiple"] = {"input": c5, "expected": dcf(c5)}
c6 = dict(BASE, mid_year=True)
cases["mid_year"] = {"input": c6, "expected": dcf(c6)}

# Sensitivity: WACC x terminal growth, every cell an independent run.
sens = []
for w in [0.08, 0.085, 0.09, 0.095, 0.10]:
    row = []
    for g in [0.015, 0.02, 0.025, 0.03, 0.035]:
        row.append(dcf(dict(BASE, wacc=w, terminal={"method": "perpetuity", "growth": g}))["per_share"])
    sens.append(row)
cases["sensitivity_wacc_g"] = {"rows": [0.08, 0.085, 0.09, 0.095, 0.10], "cols": [0.015, 0.02, 0.025, 0.03, 0.035], "cells": sens}

# Scenarios (the default bear/bull changes applied to the base assumptions).
bear = dict(BASE, growth=flat(0.07), margin=flat(0.18), capex=flat(0.07), nwc=flat(0.15), wacc=0.10, terminal={"method": "perpetuity", "growth": 0.02})
bull = dict(BASE, growth=flat(0.13), margin=flat(0.22), capex=flat(0.05), nwc=flat(0.075), wacc=0.085, terminal={"method": "perpetuity", "growth": 0.0275})
cases["scenarios"] = {"bear": dcf(bear)["per_share"], "base": dcf(BASE)["per_share"], "bull": dcf(bull)["per_share"]}

# WACC.
rf, beta, erp, kd, t, E, D = 0.042, 1.1, 0.05, 0.05, 0.21, 3000.0, 1000.0
ke = rf + beta * erp
cases["wacc"] = {"input": {"rf": rf, "beta": beta, "erp": erp, "kd": kd, "tax": t, "E": E, "D": D}, "expected": {"ke": ke, "wacc": E / (E + D) * ke + D / (E + D) * kd * (1 - t)}}

# Comparable multiples.
peers = [
    {"ticker": "AAA", "ev": 1200.0, "marketCap": 1000.0, "revenue": 400.0, "ebitda": 120.0, "netIncome": 50.0},
    {"ticker": "BBB", "ev": 2000.0, "marketCap": 1800.0, "revenue": 500.0, "ebitda": 160.0, "netIncome": 90.0},
    {"ticker": "CCC", "ev": 900.0, "marketCap": 700.0, "revenue": 300.0, "ebitda": 75.0, "netIncome": 30.0},
    {"ticker": "DDD", "ev": 1500.0, "marketCap": 1400.0, "revenue": 450.0, "ebitda": -20.0, "netIncome": -40.0},
]


def median(xs):
    xs = sorted(xs)
    n = len(xs)
    return xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2


ev_rev = {p["ticker"]: p["ev"] / p["revenue"] for p in peers}
ev_ebitda = {p["ticker"]: p["ev"] / p["ebitda"] for p in peers if p["ebitda"] > 0}
cases["comps"] = {
    "peers": peers,
    "ev_revenue": ev_rev,
    "ev_revenue_median": median(list(ev_rev.values())),
    "ev_ebitda": ev_ebitda,
    "ev_ebitda_median": median(list(ev_ebitda.values())),
    "nm": ["DDD"],
}

out = os.path.join(os.path.dirname(__file__), "..", "tests", "fixtures", "sonar-6-6")
os.makedirs(out, exist_ok=True)
with open(os.path.join(out, "reference.json"), "w") as f:
    json.dump({"version": "sonar-6.6-reference-1", "generator": "scripts/sonar-6-6-reference.py", "cases": cases}, f, indent=1)
print("wrote tests/fixtures/sonar-6-6/reference.json")
