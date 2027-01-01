'use client';

import { ActionButton, Alert } from '@/components/ds';
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { pct, timeLeft, when } from '../client';
import { Timeline } from '../Landing';
import { LinkPanel, Section } from '../ui';

const WORD = {
  created: 'Competition created',
  updated: 'Settings changed',
  publish: 'Published',
  cancel: 'Cancelled',
  end: 'Trading ended early',
  archive: 'Archived',
  unarchive: 'Moved out of the archive',
  joined: 'Someone registered',
  participant_approve: 'Participant approved',
  participant_reject: 'Request declined',
  participant_remove: 'Participant removed',
  participant_disqualify: 'Participant disqualified',
  participant_restore: 'Participant restored',
  participant_withdraw: 'A participant left',
  invite_created: 'Invitation link created',
  invite_revoked: 'Invitation revoked',
  invite_replaced: 'Invitation link replaced',
  invitations_queued: 'Email invitations sent',
  invitation_resent: 'Invitation sent again',
  announcement: 'Announcement posted',
  cohost_added: 'Co-host added',
  cohost_removed: 'Co-host removed',
  trading_started: 'Trading started',
  trading_ended: 'Trading ended',
  prices_missing: 'Waiting for closing prices',
  reconciliation_mismatch: 'Account check failed',
  finding_reviewed: 'Finding reviewed',
  finalized: 'Results published',
  export: 'Report downloaded',
};
export const auditWord = (a) => WORD[a.action] || a.action.replace(/_/g, ' ');

/** From invited to trading: how many made each step. Bars share one scale. */
function Funnel({ f }) {
  const rows = [
    ['Email invitations sent', f.invitationsSent],
    ['Page visits', f.visits],
    ['Started to register', f.started],
    ['New accounts', f.accounts],
    ['Registered', f.registered],
    ['Placed a trade', f.traded],
  ];
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <ul className="hc-funnel">
      {rows.map(([k, n]) => (
        <li key={k}>
          <span>{k}</span>
          <span className="hc-funnel-bar" aria-hidden="true">
            {n ? <i style={{ width: `${(n / max) * 100}%` }} /> : null}
          </span>
          <strong>{n.toLocaleString('en-US')}</strong>
        </li>
      ))}
    </ul>
  );
}

export function Overview({ data, openTab }) {
  const g = data.game;
  const next = [
    ['Registration opens', g.registration_starts_at],
    ['Registration closes', g.registration_ends_at],
    ['Trading starts', g.trading_starts_at],
    ['Trading ends', g.trading_ends_at],
  ]
    .filter(([, v]) => v && Date.parse(v) > Date.now())
    .sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]));
  const url = `${typeof window === 'undefined' ? '' : window.location.origin}/c/${g.slug}`;
  const open = !['ended', 'finalized', 'cancelled', 'draft'].includes(g.phase);
  return (
    <div className="hc-stack-lg">
      <SummaryMetrics label="This competition" edges>
        <SummaryMetric
          label="Participants"
          context={
            g.capacity
              ? `of ${g.capacity} places`
              : g.expected_players
                ? `${g.expected_players} expected`
                : 'no limit'
          }
        >
          {data.counts.approved}
        </SummaryMetric>
        <SummaryMetric
          label="Waiting for approval"
          tone={data.counts.pending ? 'warn' : undefined}
          context={data.counts.pending ? 'need your decision' : 'nothing to decide'}
        >
          {data.counts.pending}
        </SummaryMetric>
        <SummaryMetric label="Have traded" context="at least one trade">
          {data.counts.traders}
        </SummaryMetric>
        <SummaryMetric label="Trades" context="in total">
          {data.counts.trades.toLocaleString('en-US')}
        </SummaryMetric>
      </SummaryMetrics>

      {data.health.length ? (
        <div className="hc-stack" aria-label="What needs attention">
          {data.health.map((h) => (
            <Alert key={h.title} tone={h.tone} title={h.title}>
              {h.text}{' '}
              <button type="button" className="hc-inline" onClick={() => openTab(h.tab)}>
                Open
              </button>
            </Alert>
          ))}
        </div>
      ) : null}

      {open ? (
        <Section
          id="ov-share"
          title="Bring people in"
          tools={
            <button type="button" className="hc-inline" onClick={() => openTab('invitations')}>
              All invitations
            </button>
          }
        >
          <LinkPanel
            url={url}
            title={g.name}
            note={
              g.join_mode === 'invite'
                ? 'This is the competition page. On its own it lets nobody in: people need an invitation from you.'
                : 'This is the competition page. You can post it anywhere.'
            }
          />
        </Section>
      ) : null}

      <div className="hc-cols-2">
        <Section id="ov-dates" title="What happens next">
          {next.length ? (
            <ul className="hc-rows">
              {next.map(([k, v]) => (
                <li key={k}>
                  <span>{k}</span>
                  <span className="hc-muted">{when(v)}</span>
                  <strong>in {timeLeft(v)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hc-muted">Every date has passed.</p>
          )}
        </Section>
        <Section
          id="ov-top"
          title="Leading now"
          tools={
            data.standings.length ? (
              <button type="button" className="hc-inline" onClick={() => openTab('standings')}>
                All standings
              </button>
            ) : null
          }
        >
          {data.standings.some((s) => s.rank) &&
          ['trading', 'ended', 'finalized'].includes(g.phase) ? (
            <ol className="hc-rows">
              {data.standings
                .filter((s) => s.rank)
                .map((s) => (
                  <li key={s.participantId}>
                    <span>
                      {s.rank}. {s.displayName}
                    </span>
                    <strong
                      className={s.returnPct > 0 ? 'hc-pos' : s.returnPct < 0 ? 'hc-neg' : ''}
                    >
                      {pct(s.returnPct)}
                    </strong>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="hc-muted">The ranking starts with the first competitive trades.</p>
          )}
        </Section>
      </div>

      <Section id="ov-time" title="Schedule">
        <Timeline
          game={{
            registrationStartsAt: g.registration_starts_at,
            registrationEndsAt: g.registration_ends_at,
            tradingStartsAt: g.trading_starts_at,
            tradingEndsAt: g.trading_ends_at,
            publishedAt: g.published_at,
            rules: g.rules,
          }}
          zone={g.time_zone}
        />
      </Section>

      <div className="hc-cols-2">
        <Section id="ov-funnel" title="From invitation to first trade">
          <Funnel f={data.funnel} />
          <p className="hc-muted">
            Counts only. We do not record who visited.{' '}
            {data.funnel.fullAccess ? `${data.funnel.fullAccess} asked for the rest of Ezana.` : ''}
          </p>
        </Section>
        <Section id="ov-recent" title="Recent activity">
          {data.audit.length ? (
            <ul className="hc-rows">
              {data.audit.slice(0, 7).map((a) => (
                <li key={a.id}>
                  <span>{auditWord(a)}</span>
                  <span className="hc-muted">{when(a.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hc-muted">Nothing yet.</p>
          )}
        </Section>
      </div>
    </div>
  );
}
