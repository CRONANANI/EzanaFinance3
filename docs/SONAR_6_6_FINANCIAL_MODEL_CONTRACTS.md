# Sonar 6.6 financial model contracts

## Units

Money is in currency units (not thousands or millions). Rates, margins and growth are decimals (0.09 means 9%). Every model has one currency; inputs in another currency are rejected, never converted silently.

## Statuses

| Status                      | Meaning                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `complete`                  | Every output computed from verified inputs                                                      |
| `complete_with_limitations` | Computed, with disclosed warnings (for example a dominant terminal value)                       |
| `partial`                   | Some outputs withheld (for example equity value without debt)                                   |
| `missing_critical_input`    | A required input is absent; no value is produced                                                |
| `unsupported_business_type` | The model does not apply to this kind of company                                                |
| `invalid_assumptions`       | Assumptions are inconsistent (WACC at or below terminal growth, currency mismatch, bad horizon) |
| `provider_unavailable`      | The data provider failed                                                                        |
| `calculation_failed`        | Arithmetic produced a non-finite number                                                         |
| `price_basis_unverified`    | The intrinsic value stands, but the comparison with the share price is withheld                 |

`worstStatus()` combines statuses by severity.

## Lineage and assumption sources

Lineage kinds: `reported_fact`, `derived_metric`, `model_assumption`, `scenario_assumption`, `model_output`, `market_observation`.

Assumption sources: `source_observed`, `user_provided`, `documented_default`, `derived_method`, `illustrative_scenario`. Every assumption is stored as `{ value, source, note }`; `valueOf()` and `sourceOf()` read either the wrapped or the bare form.

## DCF spec

```
{ entity, currency, valuationDate,
  baseline: { revenue: { value, currency, kind, source }, period: { label, end } },
  horizon,                                   // 1..10 years
  assumptions: { growth, ebitMargin, taxRate, daPct, capexPct, nwcPct,   // scalar or per-year path
                 wacc, terminal: { method: 'perpetuity', growth } | { method: 'exit_multiple', metric, multiple },
                 midYear },
  bridge: { cash, nonOperatingAssets, debt, preferred, minority, otherClaims, adjustments },
  shares: { diluted, asOf, basis },
  market: { price, asOf, currency, source, adjustment },
  requireBridge: ['cash', 'debt'] }
```

Per year: revenue = prior x (1 + growth); EBIT = revenue x margin; NOPAT = EBIT x (1 - tax); FCFF = NOPAT + D&A - capex - nwcPct x change in revenue. Discount factor (1 + WACC)^t, or t - 0.5 with mid-year.

Terminal value: perpetuity `FCFF_N x (1 + g) / (WACC - g)`, requiring WACC - g of at least 0.5 points; exit multiple `metric_N x multiple`. The implied exit multiple or implied perpetual growth is always reported, with the terminal share of enterprise value. Above 85% the model warns that the terminal value dominates.

## Withholding rules

| Condition                                                                                | Withheld                                      | Kept                              |
| ---------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------- |
| Cash or debt missing                                                                     | Equity value, value per share                 | Enterprise value                  |
| Non-positive enterprise value                                                            | Equity value, value per share                 | Enterprise value, disclosure      |
| Share count missing, stale (over 200 days) or not diluted                                | Value per share                               | Equity value                      |
| Price stale (over 10 days), in another currency, without a source, or not split-adjusted | Upside against the price                      | Intrinsic value                   |
| Revenue currency differs from model currency                                             | Everything (`invalid_assumptions`)            |                                   |
| Business type unsupported                                                                | DCF and (for insurers and banks) EV multiples | Equity multiples where they apply |

Missing values are never treated as zero.

## Comparable multiples

| Key          | Numerator             | Denominator           |
| ------------ | --------------------- | --------------------- |
| `ev_revenue` | Enterprise value      | Revenue               |
| `ev_ebitda`  | Enterprise value      | EBITDA                |
| `ev_ebit`    | Enterprise value      | EBIT                  |
| `ev_fcf`     | Enterprise value      | Unlevered FCF         |
| `pe`         | Market capitalisation | Net income            |
| `p_fcf`      | Market capitalisation | Free cash flow        |
| `fcf_yield`  | Free cash flow        | Market capitalisation |

Enterprise value never divides an equity-only denominator, and market capitalisation never divides a pre-debt denominator (`validateMultipleDef`). A zero or negative denominator is NM and excluded from statistics. Peers on another period basis or currency are excluded with a reason. Outliers are flagged beyond 1.5 interquartile ranges; the median includes them and the flag is shown. Implied values use the peer median times the subject's denominator, bridged with the subject's own cash and debt. Comparable values are never averaged with the DCF.

## Scenarios, sensitivity, attribution

Bear: growth -3 pts, margin -2 pts, capex +1 pt, working capital x1.5, WACC +1 pt, terminal growth -0.5 pt. Bull: growth +3 pts, margin +2 pts, capex -1 pt, working capital x0.75, WACC -0.5 pt, terminal growth +0.25 pt. Each scenario reruns the whole model; no probabilities are attached.

Sensitivity tables: WACC x terminal growth (or exit multiple x final-year EBITDA), growth x margin, capex x margin. Every cell is a full recalculation; the base cell is flagged.

Attribution: sequential substitution in the order growth, margin, tax, D&A, capex, working capital, WACC, terminal, bridge, shares. The steps sum to the total. A reverse-order walk is reported per driver; the difference is the interaction.

## Snapshots and follow-ups

`snapshot(spec)` returns `{ id, factsId, assumptionsId, spec }`, where the ids are FNV-1a hashes of canonical JSON. The same inputs always give the same id. A follow-up is parsed into assumption changes, applied to the previous snapshot with `source: user_provided`, and diffed so the answer can say which assumptions changed and that the facts did not.
