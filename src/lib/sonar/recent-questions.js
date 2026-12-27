/**
 * Recent quick questions kept on this device, one list per application context, so a question
 * asked about a council's work is not offered back in Personal. Cleared at sign-out
 * (src/lib/clear-auth.js). Never an answer, only the question.
 */
const PREFIX = 'sonar_recent';
const keyFor = (context) => (context && context !== 'member' ? `${PREFIX}:${context}` : PREFIX);

export function readRecentQuestions(context) {
  try {
    const r = JSON.parse(window.localStorage.getItem(keyFor(context)) || '[]');
    return Array.isArray(r) ? r.filter((x) => x && typeof x.query === 'string') : [];
  } catch {
    return [];
  }
}

export function writeRecentQuestions(context, list) {
  try {
    window.localStorage.setItem(keyFor(context), JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export function clearRecentQuestions() {
  try {
    Object.keys(window.localStorage)
      .filter((k) => k === PREFIX || k.startsWith(`${PREFIX}:`))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* storage unavailable */
  }
}
