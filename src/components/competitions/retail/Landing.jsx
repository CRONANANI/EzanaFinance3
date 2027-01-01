'use client';

/**
 * The competition page, as someone invited sees it first. Used by /c/[slug] and, with the same
 * words, by the preview in the studio, so a host never publishes something they have not seen.
 */
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { zonedLabel } from '@/lib/competitions/retail/timezone';
import { money, when } from './client';
import { Banner, Status } from './ui';

const dollars = (n) => money(n).replace(/\.00$/, '');

export function registrationLine(game) {
  const full = game.capacity
    ? `${game.players} of ${game.capacity} places taken`
    : `${game.players} ${game.players === 1 ? 'participant' : 'participants'}`;
  if (game.phase === 'cancelled') return 'Cancelled';
  if (['ended', 'finalized'].includes(game.phase))
    return game.phase === 'finalized' ? 'Final results are in' : 'Trading has ended';
  if (game.phase === 'upcoming') return `Registration opens ${when(game.registrationStartsAt)}`;
  if (!game.registrationOpen) return 'Registration is closed';
  if (game.full) return 'Every place is taken';
  return game.players ? `Registration is open. ${full}` : 'Registration is open';
}

export function Hero({ game, children, compact = false }) {
  return (
    <header className={`hc-hero${compact ? ' hc-hero--compact' : ''}`}>
      <Banner url={game.bannerUrl} name={game.name} className="hc-hero-banner" />
      <div className="hc-hero-body">
        <Status state={game.phase}>{game.phaseLabel}</Status>
        {compact ? (
          <p className="hc-hero-title">{game.name || 'Your competition'}</p>
        ) : (
          <h1 className="hc-hero-title">{game.name}</h1>
        )}
        <p className="hc-hero-host">
          Hosted by <strong>{game.host?.name || 'you'}</strong>
          {game.host?.organization ? `, ${game.host.organization}` : ''}
        </p>
        {game.description ? (
          <p className="hc-hero-text">
            {compact && game.description.length > 180
              ? `${game.description.slice(0, 180)}…`
              : game.description}
          </p>
        ) : null}
        {children}
      </div>
    </header>
  );
}

export function Facts({ game }) {
  const r = game.rules || {};
  const items = [
    ['Starting cash', dollars(r.startingCash), 'virtual, the same for everyone'],
    [
      'Trading',
      game.tradingStartsAt ? when(game.tradingStartsAt) : 'To be announced',
      game.tradingEndsAt ? `to ${when(game.tradingEndsAt)}` : null,
    ],
    [
      'Length',
      game.tradingDays
        ? `${game.tradingDays} market ${game.tradingDays === 1 ? 'day' : 'days'}`
        : 'N/A',
      r.practicePeriod ? 'plus practice before the start' : null,
    ],
    ['You can trade', 'US stocks and ETFs', 'at market prices'],
    [
      'Register by',
      game.registrationEndsAt
        ? when(game.registrationEndsAt)
        : game.tradingEndsAt
          ? when(game.tradingEndsAt)
          : 'To be announced',
      null,
    ],
    ['Ranked by', 'Total return', 'on starting cash'],
  ];
  return (
    <dl className="hc-facts">
      {items.map(([k, v, note]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>
            {v}
            {note ? <span>{note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Registration, practice and trading on one line, each as long as it really is. */
export function Timeline({ game, zone }) {
  const t = (v) => (v ? Date.parse(v) : null);
  const at = (v) => (zone ? zonedLabel(v, zone) : when(v));
  const start = t(game.tradingStartsAt);
  const end = t(game.tradingEndsAt);
  if (!start || !end || end <= start)
    return <p className="hc-muted">Choose when trading starts and ends to see the timeline.</p>;
  const regFrom =
    t(game.registrationStartsAt) || t(game.publishedAt) || Math.min(Date.now(), start);
  const regTo = t(game.registrationEndsAt) || end;
  const practice = Boolean(game.rules?.practicePeriod) && regFrom < start;
  const from = Math.min(regFrom, start);
  const total = Math.max(end, regTo) - from;
  const bar = (a, b) => ({
    left: `${((a - from) / total) * 100}%`,
    width: `${Math.max(1.5, ((b - a) / total) * 100)}%`,
  });
  const rows = [
    [
      'Registration',
      regFrom,
      regTo,
      'reg',
      game.registrationStartsAt ? at(game.registrationStartsAt) : 'From publication',
      at(game.registrationEndsAt || game.tradingEndsAt),
    ],
    ...(practice
      ? [
          [
            'Practice',
            regFrom,
            start,
            'practice',
            'From registration',
            `${at(game.tradingStartsAt)}, then portfolios reset`,
          ],
        ]
      : []),
    ['Trading', start, end, 'trade', at(game.tradingStartsAt), at(game.tradingEndsAt)],
  ];
  const now = Date.now();
  return (
    <div className="hc-timeline">
      {rows.map(([name, a, b, kind, one, two]) => (
        <div key={name} className="hc-timeline-row">
          <span className="hc-timeline-name">{name}</span>
          <div className="hc-timeline-track" aria-hidden="true">
            <span data-kind={kind} style={bar(a, b)} />
            {now > from && now < from + total ? (
              <i style={{ left: `${((now - from) / total) * 100}%` }} />
            ) : null}
          </div>
          <span className="hc-timeline-dates">
            {one} <i className="bi bi-arrow-right" aria-hidden="true" />
            <span className="sr-only">to</span> {two}
          </span>
        </div>
      ))}
    </div>
  );
}

export function RulesList({ game }) {
  return (
    <div className="hc-cols-2">
      <div>
        <h3 className="hc-sub-title">Trading rules</h3>
        <ul className="hc-list">
          {(game.ruleLines || []).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="hc-sub-title">Ranking</h3>
        <ol className="hc-list">
          {TIE_RULES.map((l, i) => (
            <li key={l}>{i === 0 ? l : `If level: ${l.charAt(0).toLowerCase()}${l.slice(1)}`}</li>
          ))}
        </ol>
        <p className="hc-muted">
          This competition does not change anyone&apos;s Ezana rating, and there are no cash prizes.
        </p>
      </div>
    </div>
  );
}

const HOW = [
  [
    'bi-person-check',
    'Join',
    'Create a free account with your email, choose a name for the leaderboard, and accept the rules.',
  ],
  [
    'bi-graph-up-arrow',
    'Trade',
    'Buy and sell US stocks and ETFs with virtual cash. Your portfolio moves with the market.',
  ],
  [
    'bi-list-ol',
    'Follow the ranking',
    'See where you stand at any time. The final ranking uses the closing prices of the last trading day.',
  ],
];

export function HowItWorks() {
  return (
    <ol className="hc-how">
      {HOW.map(([icon, title, text]) => (
        <li key={title}>
          <i className={`bi ${icon}`} aria-hidden="true" />
          <strong>{title}</strong>
          <p>{text}</p>
        </li>
      ))}
    </ol>
  );
}

const faqOf = (game) => [
  [
    'Is real money involved?',
    'No. Everyone trades with virtual cash. Joining is free, and nothing you do here can cost you money.',
  ],
  [
    'Do I need an Ezana subscription?',
    'No. Your account opens this competition and any other you join. The rest of Ezana is separate, and you can ask for it if you like.',
  ],
  ['Who can take part?', 'Anyone who is 18 or older and accepted under the host’s rules.'],
  [
    'When can I trade?',
    'Orders are filled while US markets are open, 9:30 a.m. to 4 p.m. New York time on market days. An order placed at another time waits and is filled after the next open.',
  ],
  [
    'What do other participants see?',
    'Your leaderboard name, your return, your portfolio value and your number of trades. Never your email, and never what you hold. The host can see your email and your trades, to run the competition.',
  ],
  ...(game.rules?.practicePeriod
    ? [
        [
          'What is the practice period?',
          'Until trading starts you can try everything out. Then every portfolio goes back to its starting cash, and practice trades do not count.',
        ],
      ]
    : []),
  [
    'Can I join after it has started?',
    game.registrationEndsAt
      ? `Yes, until registration closes on ${when(game.registrationEndsAt)}. You start with the same virtual cash, and have less time to grow it.`
      : 'Yes, while registration is open. You start with the same virtual cash, and have less time to grow it.',
  ],
];

export function Faq({ game }) {
  return (
    <div className="hc-faq">
      {faqOf(game).map(([q, a]) => (
        <details key={q}>
          <summary>
            {q}
            <i className="bi bi-chevron-down" aria-hidden="true" />
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}

export function HostCard({ host, contactEmail }) {
  return (
    <div className="hc-hostcard">
      {host.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a partner's own picture, from our storage
        <img src={host.avatarUrl} alt="" width="56" height="56" />
      ) : (
        <span className="hc-hostcard-mark" aria-hidden="true">
          {String(host.name || 'E')
            .trim()
            .charAt(0)
            .toUpperCase()}
        </span>
      )}
      <div>
        <strong>{host.name}</strong>
        {host.organization ? <span className="hc-muted">{host.organization}</span> : null}
        {host.bio ? <p className="hc-body">{host.bio}</p> : null}
        <p className="hc-muted">
          {contactEmail ? (
            <>
              Questions about the competition:{' '}
              <a className="hc-link" href={`mailto:${contactEmail}`}>
                {contactEmail}
              </a>
              .{' '}
            </>
          ) : null}
          Trouble with your account:{' '}
          <a className="hc-link" href="mailto:support@ezana.world">
            support@ezana.world
          </a>
          .
        </p>
      </div>
    </div>
  );
}
