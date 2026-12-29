"""
What each prepared description (semantic/descriptions-next.js) does to the reading of the fixed questions.

  node --import ./scripts/register-sonar-loader.mjs scripts/sonar-capability-cases.mjs cases.json --next
  python3 scripts/sonar-descriptions-trial.py scores-next.json cases.json [out.json]

Every choice is made by cross-validation on the sets the calibration may read. The locked and regression sets are read
once at the end and decide nothing. A share is a place on a fitted scale and not a chance of being right. No network.
"""
import json
import sys

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold

scores = json.load(open(sys.argv[1]))
cases = {c["id"]: c for c in json.load(open(sys.argv[2]))["cases"]}
caps = scores["capabilities"]
BASE = list(range(26))
NEXT = {caps[i]: i for i in range(26, len(caps))}
# What each one is about, among the objectives the match can return.
ABOUT = {
    "consumer_attention": {"fundamentals"},
    "event_expectations": {"price_move", "leadership", "macro", "political_regulatory"},
    "group_comparison": {"fundamentals", "valuation"},
    "group_screening": {"fundamentals", "valuation"},
    "materiality": {"government_dependency", "price_move", "fundamentals"},
    "divergence": {"valuation", "fundamentals", "technical"},
    "shared_dependency": {"company_risk", "government_dependency"},
    "guidance_change": {"fundamentals", "price_move"},
    "refinancing": {"fundamentals", "company_risk"},
    "segment_results": {"fundamentals"},
    "customer_concentration": {"company_risk", "government_dependency", "fundamentals"},
    "commodity_sensitivity": {"macro", "company_risk", "fundamentals"},
    "capital_spending_payback": {"fundamentals"},
    "point_in_time": {"macro", "valuation"},
}
FIT = ("dev", "val", "h1", "h2", "h3", "h4", "il")
ids = [k for k in scores["rows"] if k in cases and not cases[k]["skip"]]
fit_ids = [k for k in ids if k.split(":")[0] in FIT]
C = 0.3


def table(keys, cols):
    raw = np.array([[scores["rows"][k][c] for c in cols] for k in keys]) / 1e4
    return (raw - raw.mean(1, keepdims=True)) / raw.std(1, keepdims=True)


y = np.array([cases[k]["primary"][0] for k in fit_ids])
SPLITS = [s for seed in range(4) for s in StratifiedKFold(5, shuffle=True, random_state=seed).split(np.zeros(len(y)), y)]


def right(key, objective):
    return objective in cases[key]["primary"]


def crossed(cols):
    """For each question, how often it was right and how sure, over four rounds of being left out."""
    x = table(fit_ids, cols)
    ok, share, wrong = np.zeros(len(y)), np.zeros(len(y)), np.zeros(len(y))
    for i, j in SPLITS:
        m, s = x[i].mean(0), x[i].std(0)
        f = LogisticRegression(C=C, max_iter=5000).fit((x[i] - m) / s, y[i])
        for k, p in zip(j, f.predict_proba((x[j] - m) / s)):
            good = right(fit_ids[k], f.classes_[p.argmax()])
            ok[k] += good / 4
            share[k] += p.max() / 4
            wrong[k] += (not good and p.max() >= 0.5) / 4
    return ok, share, wrong


def locked(cols, name):
    keys = [k for k in ids if k.split(":")[0] == name]
    x, z = table(fit_ids, cols), table(keys, cols)
    m, s = x.mean(0), x.std(0)
    f = LogisticRegression(C=C, max_iter=5000).fit((x - m) / s, y)
    p = f.predict_proba((z - m) / s)
    good = [right(k, f.classes_[q.argmax()]) for k, q in zip(keys, p)]
    sure = [q.max() >= 0.5 for q in p]
    return {
        "questions": len(keys),
        "right": int(sum(good)),
        "accepted": int(sum(sure)),
        "acceptedRight": int(sum(a and b for a, b in zip(good, sure))),
        "acceptedWrong": int(sum((not a) and b for a, b in zip(good, sure))),
    }


base_ok, base_share, base_wrong = crossed(BASE)
raw = table(fit_ids, BASE + list(NEXT.values()))
usual = (raw - raw.mean(0)) / raw.std(0)
out = {}
for name, col in NEXT.items():
    ok, share, wrong = crossed(BASE + [col])
    d = ok - base_ok
    related = np.array([bool(ABOUT[name] & set(cases[k]["primary"])) for k in fit_ids])
    # Where it stands out more than any description in force, on a question it is not about.
    j = 26 + list(NEXT).index(name)
    tops = usual[:, j] >= usual[:, :26].max(1)
    rival = np.corrcoef(usual[:, : 26 + len(NEXT)].T)[j]
    rival[j] = -1
    out[name] = {
        "right": [round(float(base_ok.mean()), 3), round(float(ok.mean()), 3)],
        "sureAndWrong": [round(float(base_wrong.mean()), 3), round(float(wrong.mean()), 3)],
        "related": round(float(d[related].sum()), 2),
        "unrelated": round(float(d[~related].sum()), 2),
        "better": int((d > 0.2).sum()),
        "worse": int((d < -0.2).sum()),
        "standsOutOn": int(tops.sum()),
        "ofWhichUnrelated": int((tops & ~related).sum()),
        "closestTo": [[(caps[i]), round(float(rival[i]), 2)] for i in np.argsort(-rival)[:2]],
    }
allcols = BASE + list(NEXT.values())
ok, share, wrong = crossed(allcols)
# Kept only if it helps on its own by at least one whole question and makes no more sure mistakes.
chosen = [
    n for n, r in out.items()
    if (r["related"] + r["unrelated"]) >= 1 and r["better"] > r["worse"] and r["sureAndWrong"][1] <= r["sureAndWrong"][0]
]
cho = crossed(BASE + [NEXT[n] for n in chosen]) if chosen else (base_ok, base_share, base_wrong)
summary = lambda r: {"right": round(float(r[0].mean()), 3), "sureAndWrong": round(float(r[2].mean()), 3)}
result = {
    "measured": "2026-12-29",
    "embedder": "gte-small, 384 dimensions, on Supabase",
    "fittedOn": len(fit_ids),
    "each": out,
    "crossValidated": {"inForce": summary((base_ok, base_share, base_wrong)), "all14": summary((ok, share, wrong)), "chosen": summary(cho)},
    "chosen": chosen,
    "readOnce": {
        s: {"inForce": locked(BASE, s), "all14": locked(allcols, s), "chosen": locked(BASE + [NEXT[n] for n in chosen], s)}
        for s in ("h5", "h6", "h7")
    },
}
text = json.dumps(result, indent=2)
if len(sys.argv) > 3:
    open(sys.argv[3], "w").write(text + "\n")
print(text)
