/**
 * An answer never sends its reader somewhere else (Dec 29 2026).
 *
 * Asked which S&P 500 companies announced a CFO departure, Sonar told the reader to search EDGAR, Bloomberg or FactSet.
 * Finding that out is Sonar's own job. Where Ezana does not have the data, the answer says so in one line and gives
 * what can be supported; where nothing can be, there is no answer and the ping is not spent.
 *
 * The prompts say the same (NO_REFERRAL). This is the check that does not rely on them. Pure.
 */
export const NO_REFERRAL = `Never send the reader to another source, website, terminal, data provider or regulator to find the answer, and never describe how they could search for it. If the material does not establish something, say in one short sentence what is not known here, then give what is supported. Never answer a request for a list of filings, companies, people or dates from general knowledge.`;

const PLACES =
  "(?:edgar|sec\\.gov|the sec(?:'s)? (?:website|site|database|filings? (?:search|database))|bloomberg|factset|refinitiv|lseg|capital iq|capiq|s&p global|morningstar|yahoo finance|google finance|marketwatch|seeking alpha|tradingview|finviz|koyfin|alphasense|pitchbook|crunchbase|opensecrets|capitol ?trades|quiver(?: quant\\w*)?|usaspending(?:\\.gov)?|whalewisdom|reuters|the wall street journal|cnbc|(?:a|your|any|another) (?:(?:financial|market|professional|dedicated|real-time|third-party)[ -]){0,2}(?:data (?:provider|platform|vendor|service|terminal)|broker(?:age)?|terminal|news (?:service|site|outlet)|screener|database)|financial (?:data|news) (?:providers?|platforms?|services?|terminals?|databases?|sites?|outlets?)|news (?:sites?|outlets?|databases?)|investor relations (?:pages?|websites?|sites?|sections?|teams?|departments?)|(?:the )?compan(?:y|ies)(?:'s|')? (?:websites?|investor relations))";
const SEND =
  '(?:use|using|check(?:ing)?|search(?:ing)?|consult(?:ing)?|visit(?:ing)?|query(?:ing)?|try|refer(?:ring)? to|turn(?:ing)? to|go(?:ing)? to|look(?:ing)? (?:at|on|up|to|through)|review(?:ing)?|monitor(?:ing)?|browse|access(?:ing)?|set(?:ting)? up|filter(?:ing)?|contact(?:ing)?|pull(?:ing)?|run(?:ning)?|see|find (?:\\w+ ){1,4}(?:in|on|at|through|via))';
/* An instruction: it opens the sentence, or follows a word that makes it one. */
const TOLD = new RegExp(
  `(?:^|[.;:,]\\s+|\\b(?:you|one|investors?|users?|readers?|analysts?) (?:can|could|should|would|may|might|will|must|need to|would need to|will need to|'ll need to|want to)(?: \\w+)? |\\b(?:please|instead,?|recommend(?:ed)?|suggest(?:ed)?|advis(?:e|ed)|best|better|would be|need(?:s|ed)?|requires?|required|try|by|to (?:find|get|identify|answer|obtain|confirm|verify|see|locate|compile|build)[^.]{0,90}?[,:]?|options?(?: include)?:?|start (?:by|with)|(?:can|could) be (?:found|obtained|identified|verified|confirmed) (?:by|through|via|on|in|at)) ?)${SEND}\\b[^.\\n]{0,90}?\\b${PLACES}(?![\\w'])`,
  'i',
);
const AVAILABLE = new RegExp(
  `\\b(?:available|accessible|searchable|found|obtained|tracked|listed|published|verif\\w+|confirm\\w+|identif\\w+)\\b[^.\\n]{0,30}\\b(?:on|from|through|via|at|in|using|with)\\b[^.\\n]{0,40}?\\b${PLACES}(?![\\w'])`,
  'i',
);
/* "Bloomberg reported" and "according to Reuters" name a source, and stay. */
const SOURCED =
  /\b(?:reported|according to|said|wrote|told|data from|figures from|estimates? from|published by|as reported by|filed with|files? with|disclosed (?:to|in))\b/i;
const REFUSES =
  /\b(?:unable to (?:answer|provide|identify|list|determine|access|search)|(?:I|we|sonar|this (?:tool|system|assistant|service|brief)) (?:can(?:no|')t|cannot|do(?:es)? not|don't|doesn't|am not able|is not able) (?:answer|provide|identify|list|access|search|browse|retrieve|have)\b|(?:outside|beyond) (?:this|the|my|our)(?: \w+){0,2} (?:scope|capabilit\w+|knowledge)|requires? (?:a )?(?:real-?time|live|direct|current|manual)[^.]{0,40}(?:search|access|quer\w+|lookup|data|feed)|(?:do(?:es)? not|don't|cannot|can't) (?:have )?access (?:to )?(?:real-?time|live|current)|knowledge (?:cutoff|cut-off)|training data|as an ai\b|as a language model|you (?:would|will|'ll) need to)\b/i;

const clean = (s) =>
  String(s || '')
    .replace(/[*_`#>]+/g, '')
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/, '')
    .trim();
/** One sentence that tells the reader to look somewhere else. */
export const sendsAway = (sentence) => {
  const s = clean(sentence).replace(/[’]/g, "'");
  if (!TOLD.test(s) && !AVAILABLE.test(s)) return false;
  return !SOURCED.test(s) || /\b(?:you|check|consult|search|visit|use|try|refer to)\b/i.test(s);
};
export const refuses = (sentence) => REFUSES.test(clean(sentence).replace(/[’]/g, "'"));

/* A full stop inside a name (sec.gov, U.S.) does not end a sentence. */
const parts = (line) => line.split(/(?<=[a-z0-9)\]”"%*][.!?])\s+(?=[A-Z“"[*(])/);

/**
 * @returns {{ text: string|null, removed: number, empty: boolean }}
 *   `text` is null when nothing is left that answers anything
 */
export function withoutReferrals(text, { part = false } = {}) {
  const src = String(text || '');
  if (!src.trim()) return { text: null, removed: 0, empty: true };
  let removed = 0;
  let refusals = 0;
  let kept = 0;
  const lines = src.split('\n').map((line) => {
    if (!line.trim()) return line;
    const lead = line.match(/^\s*(?:#{1,6}\s+|[-•*]\s+|\d+[.)]\s+)?/)[0];
    const out = parts(line.slice(lead.length)).filter((s) => {
      if (sendsAway(s)) {
        removed += 1;
        return false;
      }
      if (refuses(s)) refusals += 1;
      else if (clean(s).length > 30 && !/^#/.test(line.trim())) kept += 1;
      return true;
    });
    return out.length ? lead + out.join(' ') : null;
  });
  /* A heading whose whole section went. */
  const left = lines.filter((l) => l !== null);
  const tidy = left
    .filter((l, i) => {
      if (!/^\s*#{1,6}\s/.test(l) || !removed) return true;
      const next = left.slice(i + 1).find((x) => x.trim());
      return Boolean(next) && !/^\s*#{1,6}\s/.test(next);
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const hollow = !kept || (!part && (refusals || removed) && kept < 2 && tidy.length < 220);
  if (!removed && !refusals) return { text: src, removed: 0, empty: false };
  return hollow ? { text: null, removed, empty: true } : { text: tidy, removed, empty: false };
}
export const withoutReferralLines = (xs) =>
  (Array.isArray(xs) ? xs : []).filter((x) => !sendsAway(x) && !refuses(x));

/** What is said when there is no answer. One line about the gap, one about what it cost. */
export const NOT_ANSWERED =
  'Ezana does not have the data to answer this question yet, so Sonar has not guessed. Nothing was spent.';

const TEXTS = ['text', 'explanation', 'summary', 'detail', 'title'];
/** The same check over a research report's written parts. Returns how many sentences went. */
export function guardReferrals(report) {
  if (!report) return { removed: 0, empty: false };
  let removed = 0;
  const cut = (o, keys) => {
    for (const k of keys)
      if (typeof o?.[k] === 'string') {
        const g = withoutReferrals(o[k], { part: true });
        if (g.removed) {
          removed += g.removed;
          o[k] = g.text || '';
        }
      }
  };
  const main = report.executiveConclusion;
  const mainGuard = main?.text ? withoutReferrals(main.text) : null;
  cut(main, ['text']);
  cut(report, ['summary']);
  if (report.headline && (sendsAway(report.headline) || refuses(report.headline)))
    report.headline = null;
  for (const k of ['keyFindings', 'analysis', 'supportingFacts', 'sections', 'risks'])
    if (Array.isArray(report[k])) {
      for (const f of report[k]) if (f && typeof f === 'object') cut(f, TEXTS);
      report[k] = report[k].filter(
        (f) =>
          typeof f !== 'object' ||
          !f ||
          !('explanation' in f || 'text' in f) ||
          f.explanation ||
          f.text,
      );
    }
  for (const k of ['takeaways', 'limitations', 'followOnResearch'])
    if (Array.isArray(report[k])) {
      const n = report[k].length;
      report[k] = report[k].filter((x) => typeof x !== 'string' || !sendsAway(x));
      removed += n - report[k].length;
    }
  return { removed, empty: Boolean(mainGuard?.empty) && !(report.keyFindings || []).length };
}

/** Every written sentence of a structured report, wherever it sits. Links, ids and dates are left alone. */
export function guardDeep(x, depth = 0) {
  if (!x || typeof x !== 'object' || depth > 9) return x;
  for (const [k, v] of Object.entries(x)) {
    if (typeof v === 'string') {
      if (
        v.length > 40 &&
        !/^https?:/.test(v) &&
        !/^(?:quote|title|url|id|publisher|source)$/.test(k)
      ) {
        const g = withoutReferrals(v, { part: true });
        if (g.removed) x[k] = g.text || '';
      }
    } else if (!/^(?:sources|telemetry)$/.test(k)) guardDeep(v, depth + 1);
  }
  return x;
}
