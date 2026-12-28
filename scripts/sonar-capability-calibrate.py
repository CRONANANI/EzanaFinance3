"""
Fits semantic/calibration.js from the scores that /api/sonar/semantic-calibration?set=capabilities
returns for the fixed routing questions, and the cases exported by sonar-capability-cases.mjs.

  node --import ./scripts/register-sonar-loader.mjs scripts/sonar-capability-cases.mjs cases.json
  python3 scripts/sonar-capability-calibrate.py scores.json cases.json

A question's similarities are first compared with each other (the embedder scores every finance
sentence high), then a regularised logistic model turns them into a share for each objective. The
held-out set h5 is never read here. Needs numpy and scikit-learn; not part of the app.
"""
import json
import sys

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold

scores = json.load(open(sys.argv[1]))
cases = json.load(open(sys.argv[2]))
assert scores["key"] == cases["key"], "the scores were measured with other descriptions"
FIT = ("dev", "val", "h1", "h2", "h3", "h4", "il")
rows = [r for r in cases["cases"] if r["id"].split(":")[0] in FIT and not r["skip"]]
y = np.array([r["primary"][0] for r in rows])
raw = np.array([scores["rows"][r["id"]] for r in rows]) / 1e4
x = (raw - raw.mean(1, keepdims=True)) / raw.std(1, keepdims=True)
C = 0.3

held = []
for seed in range(4):
    for i, j in StratifiedKFold(5, shuffle=True, random_state=seed).split(x, y):
        m, s = x[i].mean(0), x[i].std(0)
        fit = LogisticRegression(C=C, max_iter=5000).fit((x[i] - m) / s, y[i])
        for k, p in zip(j, fit.predict_proba((x[j] - m) / s)):
            held.append((p.max(), fit.classes_[p.argmax()] in rows[k]["primary"]))
held = np.array(held, float)
table = [
    {
        "share": t,
        "answered": round(float((held[:, 0] >= t).mean()), 2),
        "right": round(float(held[held[:, 0] >= t][:, 1].mean()), 2),
    }
    for t in (0.3, 0.4, 0.5, 0.6, 0.7)
]
m, s = x.mean(0), x.std(0)
fit = LogisticRegression(C=C, max_iter=5000).fit((x - m) / s, y)
r3 = lambda a: [round(float(v), 3) for v in a]
out = {
    "key": scores["key"],
    "fittedOn": len(rows),
    "crossValidated": table,
    "capabilities": scores["capabilities"],
    "mean": r3(m),
    "sd": r3(s),
    "objectives": list(fit.classes_),
    "weights": [r3(w) for w in fit.coef_],
    "bias": r3(fit.intercept_),
    "accept": 0.5,
    "acceptAgainst": 0.6,
    "alsoLift": 1.25,
}
print(json.dumps(out))
