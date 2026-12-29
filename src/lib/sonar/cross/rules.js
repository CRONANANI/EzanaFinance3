/**
 * Federal Register documents as dated regulatory events, and whether one belongs beside a question (Phase VII,
 * Dec 29 2026). A proposed rule and a final one are never one thing, nor are publication and effect. The industry
 * comes from the agency's own document. A company is never named as affected here. Pure.
 */
const TYPE = { RULE: ['Final rule', true], PRORULE: ['Proposed rule', false] };
/* Lobbying issue areas (Senate and House lists) to the sectors a document is filed under. */
const ISSUE_SECTOR = [
  ['healthcare', /health|medicare|medicaid|pharma|medical|disease/i],
  ['finance', /bank|financ|securit|insurance|accounting/i],
  ['energy', /energy|nuclear|fuel|gas|oil|utilit|environment|clean air|clean water/i],
  ['technology', /computer|telecom|communication|scien|technolog|copyright|patent|cyber/i],
  [
    'industrials',
    /aviation|aerospace|transport|railroad|truck|automotive|manufactur|marine|maritime/i,
  ],
];
const NAME = {
  healthcare: 'healthcare',
  finance: 'financial companies',
  energy: 'energy',
  technology: 'technology',
  industrials: 'industrial companies and transport',
};
export const sectorsOfIssues = (issues) =>
  ISSUE_SECTOR.filter(([, re]) => (issues || []).some((i) => re.test(i))).map(([s]) => s);

/** @param {object} data  lib/federal-register/source.js getFederalRegister() */
export function ruleEvents(data, { max = 60 } = {}) {
  return (data?.documents || [])
    .filter((d) => TYPE[d.documentType])
    .map((d) => ({
      number: d.documentNumber || d.id,
      title: d.title,
      type: d.documentType,
      status: TYPE[d.documentType][0],
      final: TYPE[d.documentType][1],
      agency: d.primaryAgency || null,
      published: d.publicationDate || null,
      effective: d.effectiveDate || d.effectiveOn || null,
      comments: d.commentsCloseOn || d.commentsClose || null,
      sectors: d.sectors || [],
      jurisdiction: 'United States, federal',
      applies: null,
      url: d.officialUrl || null,
    }))
    .sort((a, b) => String(b.published).localeCompare(String(a.published)))
    .slice(0, max);
}
/** Why a rule stands beside this question, or null. */
export function ruleBears(rule, { issues = [], question = '' } = {}) {
  const lobbied = sectorsOfIssues(issues).find((s) => rule.sectors.includes(s));
  if (lobbied) return `it concerns ${NAME[lobbied]}, an area the company lobbies on`;
  const asked = sectorsOfIssues([question]).find((s) => rule.sectors.includes(s));
  return asked ? `the question asks about ${NAME[asked]}` : null;
}
