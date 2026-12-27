/**
 * Display labels for Empire dimensions whose stored name claims more than
 * their indicators measure (Dec 26 2026 audit,
 * docs/empire/POWER_SCORE_AUDIT_2026-12.md). Labels only: ids, weights, scores
 * and ranks are unchanged. Applied where the dimension catalogue is read, so
 * every surface shows the same name.
 *
 *   military_strength      defence spending as a share of GDP. The second input,
 *                          armed forces personnel, ends in 2020 upstream, so
 *                          every year since is spending burden alone.
 *   innovation_technology  R&D spend, researchers and the high-tech share of
 *                          manufactured exports. In the 2024 snapshot most
 *                          countries carry the export share alone, which is
 *                          specialization, not innovation leadership.
 */
export const DIMENSION_LABELS = Object.freeze({
  military_strength: 'Military Expenditure Intensity',
  innovation_technology: 'R&D and Technology Exports',
});

/** What each score can and cannot be read as. Shown beside the dimension. */
export const DIMENSION_CAUTIONS = Object.freeze({
  military_strength:
    'Measures how much of GDP goes to defence, not military capability or absolute spending.',
  innovation_technology:
    'Often rests on high-tech exports as a share of manufactured exports, which shows specialization, not innovation leadership.',
  debt_burden:
    'Mixes two concepts: central government debt (% of GDP) and external debt (% of GNI). Countries are scored on whichever they report, so scores are not like for like. Low reported debt is not proof of financial strength.',
  economic_output:
    'Blends size (nominal and PPP GDP) with prosperity (GDP per capita, half weight).',
  expected_growth: 'One year of reported real GDP growth. Not a forecast.',
  trade:
    'Goods export value, plus exports as a share of GDP at half weight, which favours small open economies.',
});

export const dimensionLabel = (id, storedName) => DIMENSION_LABELS[id] ?? storedName;
