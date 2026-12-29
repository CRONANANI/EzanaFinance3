/**
 * Ezana Sonar — grounded synthesis guard (Oct 30, SpaceX IPO false negative).
 *
 * The brief for "what was the ipo value of spacex" said SpaceX had not held an
 * IPO. No source said that: the datasets returned four unrelated snippets,
 * live web did not run, and the model filled the gap from training data that
 * predates the listing. A brief may only say something did NOT happen when a
 * retrieved source says so. Two layers:
 *
 *   1. GROUNDING_RULES, appended to every brief's system prompt.
 *   2. A cheap post-check on the draft: a sentence with a negative claim
 *      ("has not", "never", "remains private") that no source supports is
 *      rejected. The caller regenerates once through its existing synthesis
 *      call when it has the time; whatever still fails is removed.
 *
 * "Supported" means a source passage itself makes a negative statement and
 * shares a subject word with the sentence.
 *
 * Oct 30 (v2): a brief no longer talks about Ezana's own coverage at all.
 * "Our datasets returned no record of a SpaceX initial public offering" read
 * as a claim about SpaceX, sat above cards that did show SpaceX, and the
 * rules used to ask for exactly that line. The rules now forbid it, and
 * stripCoverageNotes removes any sentence about what the datasets, sources
 * or web search did or did not return, whatever the model writes.
 */
import { sendsAway } from './answer-guard.js';

export const GROUNDING_RULES = `
Grounding rules:
- State only facts that appear in the sources below or in a web search result you read here. Every factual sentence must rest on at least one of them.
- Your own background knowledge may be out of date. Never use it to state whether an event happened, or did not happen.
- Never say something has not happened, does not exist, never occurred, or that a company is not public or remains private, unless a source or web result explicitly says so.
- Never write that a dataset, source or search has no record of something, returned nothing, or does not cover it, and never mention whether web search ran. If the sources answer only part of the question, answer that part and leave the rest out.
- Findings only. No recommendations of your own and no buy or sell language in Ezana's voice; a named firm's published rating or price target, reported and attributed, is a finding.`;

/* Claims that something did not happen or is not so. Deliberately the
   event-shaped negations, not every "not": "this is not advice" or "the award
   does not include options" are not what went wrong. */
const NEGATION_RE =
  /\b(?:has not|hasn['’]t|have not|haven['’]t|had not|hadn['’]t|did not|didn['’]t|never|no (?:record|ipo|evidence|plans? to)|has yet to|have yet to|is yet to|(?:is|was|isn['’]t|wasn['’]t) not (?:yet )?(?:public|listed|publicly traded)|(?:isn['’]t|wasn['’]t) (?:yet )?(?:public|listed|publicly traded)|remains? (?:a )?private(?:ly held)?|still private|privately held|not (?:yet )?publicly traded|not held|does not exist|doesn['’]t exist)\b/i;

/* A sentence about Ezana's own coverage, not about the world. Never judged
   as a claim; stripCoverageNotes removes it from the brief instead. */
const META_RE =
  /\b(?:our|ezana['’]?s?|the|these|its|this)\s+(?:proprietary\s+)?(?:datasets?|sources?|snippets?|findings?|records?|data)\b|\bweb search\b|\bsearch results?\b|\bno (?:dataset|snippet|finding|source|match)(?:es|s)?\b|\b(?:financial|investment) advice\b/i;

const STOP = new Set(
  (
    'that this with from have has had been were was will would could should into onto over under ' +
    'about after before their there these those which while where when what than then them they ' +
    'also only just even still such more most some any each very much many does did done doing ' +
    'not never none nothing held hold public private remains remain company companies yet'
  ).split(' '),
);

function tokens(s) {
  return new Set(
    String(s || '')
      .toLowerCase()
      .replace(/\[s\d+\]/g, ' ')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 4 && !STOP.has(w)),
  );
}

/** Sentences, splitting only where a terminator meets whitespace and a new
    sentence: "$135.00" and "U.S." stay whole. */
export function splitSentences(text) {
  return String(text || '')
    .split(/(?<=[.!?])\s+(?=[A-Z"“(\[])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function findingText(f) {
  if (typeof f === 'string') return f;
  return [f?.title, f?.summary, f?.snippet, f?.text].filter(Boolean).join('. ');
}

/**
 * Sentences in `draft` that make a negative claim no finding supports.
 * @param {string} draft
 * @param {Array<string|{title?:string,summary?:string,snippet?:string,text?:string}>} findings
 */
export function findUnsupportedNegatives(draft, findings = []) {
  const negativePassages = (findings || [])
    .flatMap((f) => splitSentences(findingText(f)))
    .filter((s) => NEGATION_RE.test(s))
    .map(tokens);
  return String(draft || '')
    .split(/\n+/)
    .flatMap(splitSentences)
    .filter((s) => {
      if (!NEGATION_RE.test(s) || META_RE.test(s)) return false;
      const own = tokens(s);
      const supported = negativePassages.some((p) => [...own].some((w) => p.has(w)));
      return !supported;
    });
}

/** Drop the given sentences, keeping the paragraph breaks. May return ''. */
function removeSentences(text, bad) {
  let out = String(text || '');
  for (const s of bad) out = out.replace(s, '');
  return out
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

/* Sentences about what Ezana's datasets, the sources or a search did or did
   not return ("Our datasets returned no record of ...", "The provided
   sources do not include the offer price", "Web search was not available").
   Positive dataset sentences ("Ezana's datasets show 12 trades") are kept. */
const COVERAGE_RES = [
  /\bno record\b/i,
  /* Nov 4: first-person coverage talk ("I don't have sources that identify
     ...", "To answer this, I would need access to ...", "none contain"). */
  /\bI (?:do not|don['’]t|did not|didn['’]t) have\b/i,
  /\bI would need\b/i,
  /\b(?:none|neither) of (?:them|these|those|the (?:snippets?|sources?|records?|results?))\b/i,
  /\bthe (?:snippets?|sources?) (?:provided|given|above|below|supplied)\b/i,
  /\bnone (?:of them )?contains?\b/i,
  /\b(?:web search|live web|search results?)\b/i,
  /\bgeneral background\b/i,
  /\b(?:our|ezana['’]?s?|the|these|those|its|available|provided|retrieved)\s+(?:[\w-]+\s+){0,2}(?:datasets?|sources?|snippets?)\s+(?:[\w-]+\s+){0,3}?(?:do(?:es)?\s+not|don['’]t|doesn['’]t|did\s+not|didn['’]t|returned\s+no|return\s+no|contain\s+no|have\s+no|has\s+no|show\s+no|shows\s+no|include\s+no|lack|are\s+silent|is\s+silent|are\s+empty|is\s+empty)\b/i,
  /\b(?:not|isn['’]t|aren['’]t)\s+(?:yet\s+)?(?:covered|available|included)\s+(?:in|by)\s+(?:our|ezana|the)\b/i,
  /\b(?:datasets?|sources?)\s+(?:do\s+not|don['’]t)\s+(?:yet\s+)?cover\b/i,
  /* Nov 3: a brief never asks the visitor anything ("are you asking about
     the scope of current listings ... ?", "Please rephrase your question"). */
  /\?["”'’)\]]*\s*$/,
  /\b(?:please rephrase|rephrase your|could you (?:clarify|specify|rephrase)|i need to know what|what are you asking|i['’]?d be happy to help|let me know (?:if|what|which))\b/i,
];

/**
 * Remove every sentence that comments on coverage rather than the subject.
 * @param {string} text
 * @returns {string} the brief without those sentences ('' when nothing is left)
 */
export function stripCoverageNotes(text) {
  const notes = String(text || '')
    .split(/\n+/)
    .flatMap(splitSentences)
    .filter((s) => COVERAGE_RES.some((re) => re.test(s)));
  return notes.length ? removeSentences(text, notes) : String(text || '').trim();
}

/**
 * Enforce the negative-claim rule on a synthesized brief.
 *
 * @param {string} draft
 * @param {any[]} findings  dataset findings plus any web-cited passages
 * @param {((extraInstruction: string) => Promise<string|null>)|null} regenerate
 *   the caller's existing synthesis call with one extra instruction, or null
 *   when there is no time left to regenerate
 * @returns {Promise<{ text: string, flagged: string[], regenerated: boolean, removed: string[] }>}
 *   `text` is '' when nothing supported is left; the caller falls back.
 */
export async function enforceGrounding(draft, findings = [], regenerate = null) {
  const flagged = findUnsupportedNegatives(draft, findings);
  if (!flagged.length) {
    return { text: stripCoverageNotes(draft), flagged, regenerated: false, removed: [] };
  }

  let text = draft;
  let regenerated = false;
  if (typeof regenerate === 'function') {
    try {
      const retry = await regenerate(
        `Your previous draft made claims that no source supports: ${flagged
          .map((s) => `"${s}"`)
          .join(
            '; ',
          )}. Rewrite the brief using only the sources and web results. Do not say whether something happened unless a source says so, and never write that a source or dataset has no record of it.`,
      );
      if (retry) {
        text = retry;
        regenerated = true;
      }
    } catch {
      /* keep the draft and clean it below */
    }
  }

  const still = findUnsupportedNegatives(text, findings);
  if (!still.length) return { text: stripCoverageNotes(text), flagged, regenerated, removed: [] };
  return {
    text: stripCoverageNotes(removeSentences(text, still)),
    flagged,
    regenerated,
    removed: still,
  };
}

/**
 * Sentence gate for streamed briefs (Nov 2026). Text already on screen cannot be taken
 * back, so the streaming path checks each sentence before it is sent instead of
 * regenerating: a sentence is released only when complete, and dropped when it makes a
 * negative claim no finding supports or when it is a coverage note. Paragraph breaks are
 * kept; a break is only written before the next released sentence, so dropped sentences
 * leave no blank lines.
 *
 * `findings` is an array, or a function returning the current array (web-cited passages
 * grow while the model writes). Adding findings can only rescue a flagged sentence, never
 * flag a passing one, so with `holdFlagged` (web search on) the first flagged sentence and
 * everything after it is held until flush(), then re-checked against the final findings
 * in order. Without it a flagged sentence is dropped at once.
 *
 *   const gate = createSentenceGate(findings, { holdFlagged: true });
 *   send(gate.push(delta));   // '' until a sentence completes
 *   send(gate.flush());       // the tail, checked the same way
 *   gate.text();              // everything released, exactly
 *   gate.removed;             // the dropped sentences
 */
export function createSentenceGate(findings = [], { holdFlagged = false } = {}) {
  const currentFindings = () => (typeof findings === 'function' ? findings() || [] : findings);
  let buf = '';
  let out = '';
  let pendingBreak = '';
  const held = [];
  const removed = [];

  const isCoverage = (s) => stripCoverageNotes(s) === '';
  const isUnsupported = (s) => findUnsupportedNegatives(s, currentFindings()).length > 0;

  /* Append one checked sentence to the output; returns the text sent for it. */
  const emit = (sentence, brk) => {
    let piece = sentence;
    if (out) piece = (brk || ' ') + sentence;
    out += piece;
    return piece;
  };

  /* One complete sentence with the break that preceded it. */
  const take = (sentence, brk, final = false) => {
    /* A sentence that sends the reader elsewhere is never put on screen (answer-guard.js). */
    if (isCoverage(sentence) || sendsAway(sentence)) {
      removed.push(sentence);
      return '';
    }
    if (held.length && !final) {
      held.push({ sentence, brk });
      return '';
    }
    if (isUnsupported(sentence)) {
      if (holdFlagged && !final) {
        held.push({ sentence, brk });
        return '';
      }
      removed.push(sentence);
      return '';
    }
    return emit(sentence, brk);
  };

  /* Break carried to the next released sentence: a blank line is a paragraph break. */
  const breakFor = (newlines) => (newlines >= 2 ? '\n\n' : newlines === 1 ? '\n' : '');

  function drain(final) {
    let sent = '';
    for (;;) {
      const nl = buf.search(/\n/);
      if (nl >= 0) {
        /* A finished line: every sentence on it is complete. */
        const line = buf.slice(0, nl);
        const rest = buf.slice(nl);
        const run = /^\n+/.exec(rest)[0].length;
        for (const s of splitSentences(line)) {
          sent += take(s, pendingBreak);
          pendingBreak = '';
        }
        if (run === rest.length && !final) {
          /* The newlines end the buffer: wait for what follows, so a paragraph break
             split across two deltas is counted whole. */
          buf = rest;
          break;
        }
        buf = rest.slice(run);
        if (out || held.length) pendingBreak = pendingBreak || breakFor(run);
        continue;
      }
      /* Inside a line: release every sentence but the last, which may still grow. */
      const parts = splitSentences(buf);
      if (parts.length > 1) {
        const last = parts[parts.length - 1];
        for (const s of parts.slice(0, -1)) {
          sent += take(s, pendingBreak);
          pendingBreak = '';
        }
        buf = buf.slice(buf.lastIndexOf(last));
      }
      break;
    }
    if (final) {
      for (const s of splitSentences(buf)) {
        sent += take(s, pendingBreak);
        pendingBreak = '';
      }
      buf = '';
    }
    return sent;
  }

  return {
    removed,
    /** Feed a text delta; returns the text that passed the gate (may be ''). */
    push(delta) {
      buf += String(delta || '');
      return drain(false);
    },
    /** End of stream: check the tail and any held sentences against the final findings. */
    flush() {
      let sent = drain(true);
      const queue = held.splice(0);
      for (const { sentence, brk } of queue) {
        if (isUnsupported(sentence)) removed.push(sentence);
        else sent += emit(sentence, brk);
      }
      return sent;
    },
    /** Everything released so far, exactly as sent. */
    text: () => out,
  };
}
