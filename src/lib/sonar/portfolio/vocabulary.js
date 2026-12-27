/** Words shared by the portfolio question readers (Dec 27 2026). */
/* Any sector, as readers write it: for patterns that need "a sector was named". */
export const ANY_SECTOR =
  '(?:tech(?:nology)?|health[- ]?care|financials?|energy|industrials?|utilit(?:y|ies)|staples|discretionary|materials|real estate|communications?)';
export const SECTOR_WORDS = [
  [/\b(tech(nology)?|information technology|IT)\b/, 'Information Technology'],
  [/\b(tech(nology)?|information technology)\b/i, 'Information Technology'],
  [/\bhealth[- ]?care\b/i, 'Health Care'],
  [/\bfinancials?\b/i, 'Financials'],
  [/\benergy\b/i, 'Energy'],
  [/\bindustrials?\b/i, 'Industrials'],
  [/\butilit(y|ies)\b/i, 'Utilities'],
  [/\b(consumer )?staples\b/i, 'Consumer Staples'],
  [/\b(consumer )?discretionary\b/i, 'Consumer Discretionary'],
  [/\bmaterials\b/i, 'Materials'],
  [/\breal estate\b/i, 'Real Estate'],
  [/\bcommunications?( services)?\b/i, 'Communication Services'],
];
