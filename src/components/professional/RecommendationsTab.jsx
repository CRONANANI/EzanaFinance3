'use client';

import { useState } from 'react';
import { ActionButton, Input, Select, Textarea } from '@/components/ds';
import { EmptyState } from '@/components/dashboard/kit';
import { RELATIONSHIPS, labelIn } from '@/lib/professional/model';
import s from './professional.module.css';

const STATE = {
  asked: 'Waiting for their answer',
  written: 'Written, not shown',
  shown: 'Shown on your page',
  hidden: 'Hidden',
};

function Write({ r, run, busy }) {
  const [body, setBody] = useState(r.body || '');
  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        run(
          `recommendations/${r.id}`,
          'POST',
          { step: 'write', body },
          'Sent. They decide whether to show it.',
        );
      }}
    >
      <Textarea
        id={`rec-${r.id}`}
        label={`Your recommendation of ${r.about || 'this member'}`}
        rows={4}
        minLength={20}
        maxLength={1500}
        required
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className={s.actions}>
        <ActionButton size="sm" variant="primary" type="submit" loading={busy}>
          {r.state === 'asked' ? 'Send it' : 'Save the new wording'}
        </ActionButton>
        <ActionButton
          size="sm"
          disabled={busy}
          onClick={() =>
            run(
              `recommendations/${r.id}`,
              'POST',
              { step: r.state === 'asked' ? 'decline' : 'withdraw' },
              r.state === 'asked' ? 'Declined.' : 'Withdrawn.',
            )
          }
        >
          {r.state === 'asked' ? 'Decline' : 'Withdraw'}
        </ActionButton>
      </div>
    </form>
  );
}

export function RecommendationsTab({ desk, run, busy }) {
  const [ask, setAsk] = useState({ username: '', relationship: 'worked_with', note: '' });
  const set = (key) => (e) => setAsk((x) => ({ ...x, [key]: e.target.value }));
  const mine = desk.recommendations.filter((r) => r.mine);
  const theirs = desk.recommendations.filter((r) => !r.mine);
  const act = (r, step, done) => run(`recommendations/${r.id}`, 'POST', { step }, done);
  return (
    <div className={s.view}>
      {theirs.length ? (
        <section>
          <h2 className={s.title}>Written by you</h2>
          <ul className={s.list}>
            {theirs.map((r) => (
              <li key={r.id}>
                {r.note ? <p className={s.quote}>{r.note}</p> : null}
                <Write r={r} run={run} busy={busy} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h2 className={s.title}>About you</h2>
        {mine.length ? (
          <ul className={s.list}>
            {mine.map((r) => (
              <li key={r.id} className={s.row}>
                <div>
                  <h3 className={s.itemTitle}>{r.author || 'Former member'}</h3>
                  {r.body ? <p className={s.quote}>{r.body}</p> : null}
                  <p className={s.muted}>
                    {[labelIn(RELATIONSHIPS, r.relationship), r.author_role, STATE[r.state]]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
                <div className={s.actions}>
                  {r.state === 'asked' ? (
                    <ActionButton
                      size="sm"
                      disabled={busy}
                      onClick={() => act(r, 'cancel', 'Taken back.')}
                    >
                      Take back
                    </ActionButton>
                  ) : r.state === 'shown' ? (
                    <ActionButton
                      size="sm"
                      disabled={busy}
                      onClick={() => act(r, 'hide', 'Hidden.')}
                    >
                      Hide
                    </ActionButton>
                  ) : (
                    <ActionButton
                      size="sm"
                      variant="primary"
                      disabled={busy}
                      onClick={() => act(r, 'show', 'Shown on your page.')}
                    >
                      Show on my page
                    </ActionButton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="bi-chat-quote"
            message="No recommendations yet. Ask someone who knows your work."
          />
        )}
      </section>
      <section>
        <h2 className={s.title}>Ask for a recommendation</h2>
        <form
          className={s.form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run('recommendations', 'POST', ask, 'Asked. You will hear when they answer.'))
              setAsk({ username: '', relationship: 'worked_with', note: '' });
          }}
        >
          <div className={s.pair}>
            <Input
              id="rec-user"
              label="Their Ezana username"
              maxLength={60}
              required
              value={ask.username}
              onChange={set('username')}
            />
            <Select
              id="rec-rel"
              label="How they know your work"
              options={RELATIONSHIPS}
              value={ask.relationship}
              onChange={set('relationship')}
            />
          </div>
          <Textarea
            id="rec-note"
            label="Note (optional)"
            rows={2}
            maxLength={300}
            value={ask.note}
            onChange={set('note')}
          />
          <div>
            <ActionButton variant="primary" type="submit" loading={busy}>
              Ask
            </ActionButton>
          </div>
        </form>
      </section>
    </div>
  );
}
