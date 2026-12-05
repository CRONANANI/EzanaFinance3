'use client';

/**
 * Signal explainer (Market Monitor 2.0, Nov 2026): why the selected item is
 * on the list. Rule facts only: it states what the rule matched and gives no rating
 * or judgement.
 *
 *   Smart item   the stored added reason, the rule name, the matched
 *                conditions with their observed values and the evaluation
 *                time from the event's details (events written before match
 *                details exist show the reason and the added date only), then
 *                the live re-check from useSmartExplain:
 *                  matchesNow true   "Still matches as of {time}"
 *                  matchesNow false  "No longer matches: {condition} is now {observed}"
 *                  null or error     nothing
 *   Manual item  "Added manually" and the monitoring note, or an Add note prompt.
 *
 * The region is aria-live="polite" so a row change is announced once.
 */
import Link from 'next/link';
import { noteHeadline } from '@/lib/watchlist/notes';
import { displayTicker } from '@/lib/watchlist/asset-classes';
import { useAskSonar } from './useAskSonar';
import { fmtTime, sonarPrompt } from '@/lib/watchlist/watchlist-view';

const fmtDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

/**
 * item     the selected row
 * rule     the enabled smart rule for the active list, or null
 * event    the smart event that added this item (from smart.events), or null
 * explain  useSmartExplain() result
 * note     the item's monitoring note, or null
 */
export function SignalExplainer({ item, rule, event, explain, note, onNote, onEditRule }) {
  const askSonar = useAskSonar();
  const label = item ? (item.type === 'politician' ? item.name : displayTicker(item.ticker)) : '';
  const smartAdded = item?.addedBy === 'smart';
  const details = event?.details || null;
  const unmet = (explain?.conditions || []).filter((c) => c.met === false);

  return (
    <section className="wlm-card wlm-explain" aria-labelledby="wlm-explain-h">
      <header className="wlm-card__head">
        <i className="bi bi-bullseye wlm-card__icon" aria-hidden="true" />
        <h2 id="wlm-explain-h" className="wlm-card__title">
          Signal explainer
        </h2>
      </header>
      <div className="wlm-explain__body" aria-live="polite">
        {!item ? (
          <p className="wlm-empty">Pick a row to see why it is on this list.</p>
        ) : (
          <div className="wlm-explain__box">
            <p className="wlm-explain__lead">
              <span className="wlm-tick wlm-tick--plain">{label}</span>
              <span className="wlm-explain__headline">
                {smartAdded ? 'Added automatically because\u2026' : 'Added manually'}
              </span>
            </p>
            {smartAdded ? (
              <>
                <p className="wlm-explain__text">
                  {item.name && item.type !== 'politician' ? `${item.name} (${label})` : label}{' '}
                  matched
                  {rule ? (
                    <>
                      {' '}
                      your <span className="wlm-strong">{rule.label}</span> rule
                    </>
                  ) : (
                    ' a smart rule'
                  )}
                  {item.addedReason ? `: ${item.addedReason}.` : '.'}
                </p>
                {details?.conditions?.length ? (
                  <ul className="wlm-explain__conds">
                    {details.conditions.map((c) => (
                      <li key={c.description}>
                        <i className="bi bi-check-lg" aria-hidden="true" />
                        <span className="wlm-explain__cond">{c.description}</span>
                        {c.observed ? (
                          <span className="wlm-num wlm-explain__obs">{c.observed} at match</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {explain?.status === 'ready' && explain.matchesNow === true ? (
                  <p className="wlm-explain__now is-yes">
                    <i className="bi bi-check-lg" aria-hidden="true" /> Still matches
                    {explain.evaluatedAt ? ` as of ${fmtTime(explain.evaluatedAt)}` : ''}
                  </p>
                ) : null}
                {explain?.status === 'ready' && explain.matchesNow === false ? (
                  <ul className="wlm-explain__now is-no">
                    {(unmet.length ? unmet : [{ description: 'the rule', observed: null }]).map(
                      (c) => (
                        <li key={c.description}>
                          <i className="bi bi-exclamation-triangle" aria-hidden="true" /> Historical
                          match. No longer matches: {c.description}
                          {c.observed ? ` is now ${c.observed}` : ''}
                        </li>
                      ),
                    )}
                  </ul>
                ) : null}
                <p className="wlm-num wlm-explain__when">
                  {details?.evaluatedAt
                    ? `Evaluated ${fmtTime(details.evaluatedAt)}. Source: hourly rule scan`
                    : item.createdAt && fmtDate(item.createdAt)
                      ? `Added ${fmtDate(item.createdAt)}`
                      : null}
                </p>
              </>
            ) : (
              <>
                <p className="wlm-explain__text">
                  You added {label} to this list yourself, so no rule or signal put it here.
                </p>
                {note ? (
                  <p className="wlm-explain__text wlm-clamp2">{noteHeadline(note)}</p>
                ) : (
                  <p className="wlm-explain__text wlm-muted">
                    No monitoring note yet.{' '}
                    <button type="button" className="wlm-link" onClick={onNote}>
                      Add note
                    </button>
                  </p>
                )}
                {item.createdAt && fmtDate(item.createdAt) ? (
                  <p className="wlm-num wlm-explain__when">Added {fmtDate(item.createdAt)}</p>
                ) : null}
              </>
            )}
            <div className="wlm-explain__actions">
              <button
                data-native-button
                type="button"
                className="wlm-btn wlm-btn--accent wlm-btn--sm"
                aria-haspopup="dialog"
                onClick={() => askSonar(sonarPrompt(item))}
              >
                Review in Sonar <i className="bi bi-arrow-right" aria-hidden="true" />
              </button>
              {smartAdded && rule ? (
                <button
                  data-native-button
                  type="button"
                  className="wlm-btn wlm-btn--outline wlm-btn--sm"
                  onClick={() => onEditRule(rule)}
                >
                  View Matching Rule
                </button>
              ) : (
                <button
                  data-native-button
                  type="button"
                  className="wlm-btn wlm-btn--outline wlm-btn--sm"
                  onClick={onNote}
                >
                  {note ? 'Edit monitoring note' : 'Add monitoring note'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default SignalExplainer;
