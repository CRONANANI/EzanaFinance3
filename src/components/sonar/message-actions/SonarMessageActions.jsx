'use client';

/**
 * SonarMessageActions (Dec 6 2026): the message actions bar wired to Sonar. Used as the last
 * row of every finished answer on the Sonar page (SonarAnswerFrame `actions`: the ping,
 * country and research boards, and the adaptive report) and under the Companion's answer.
 *
 *   Copy        the answer's plain text (lib/sonar/message-actions *Text)
 *   Regenerate  asks the same question again through the host (`onRegenerate`); the new
 *               answer joins the versions and the switcher jumps to it
 *   Versions    earlier answers to the same question (`entries`, default the session thread);
 *               picking one shows it again from memory through `onShow`, no new request
 *   Rate        only on a stored research run (`runId`): thumbs up is "helpful", thumbs down
 *               asks for a reason and Send stores it, both as pending review
 *   Read aloud  the browser's own speech synthesis, offered only where it exists
 *
 * Mount it only once the answer is complete: while it streams the host shows its own stop
 * control. Each action is offered only when it can really happen.
 */
import { useMemo } from 'react';
import { MessageActions } from './MessageActions';
import { useSpeech } from './useSpeech';
import { useSessionThread } from '../session-thread';
import { sendFeedback } from '../research/useResearchStream';
import {
  SONAR_REASON_LABELS,
  canRate,
  feedbackBody,
  versionsFor,
} from '@/lib/sonar/message-actions';

export function SonarMessageActions({
  question,
  entryId = null,
  text = '',
  runId = null,
  onRegenerate = null,
  regenerating = false,
  onShow = null,
  entries = undefined,
  onRated = null,
  label = 'Answer actions',
  className = '',
}) {
  const thread = useSessionThread();
  const pool = entries === undefined ? thread : entries;
  const { list, index } = useMemo(
    () => versionsFor(pool, question, entryId),
    [pool, question, entryId],
  );
  const speech = useSpeech(text);

  const actions = [
    text ? 'copy' : null,
    onRegenerate ? 'regenerate' : null,
    canRate(runId) ? 'feedback' : null,
    speech.supported && text ? 'speak' : null,
  ].filter(Boolean);
  if (!actions.length) return null;

  return (
    <MessageActions
      className={className}
      label={label}
      text={text}
      actions={actions}
      versions={onShow ? list.length : 1}
      version={onShow ? index : 0}
      onVersionChange={(i) => {
        const e = list[i];
        if (e && e.id !== entryId) onShow?.(e);
      }}
      onRegenerate={onRegenerate || undefined}
      regenerating={regenerating}
      reasons={SONAR_REASON_LABELS}
      onFeedback={(kind, reason) => {
        const body = feedbackBody(runId, kind, reason);
        if (body) sendFeedback(body);
        /* The vote itself; a reason given after it is the same vote. */
        if (kind && !reason) onRated?.(kind === 'up' ? 'helpful' : 'not_helpful');
      }}
      speaking={speech.speaking}
      onSpeak={(on) => (on ? speech.start() : speech.stop())}
    />
  );
}

export default SonarMessageActions;
