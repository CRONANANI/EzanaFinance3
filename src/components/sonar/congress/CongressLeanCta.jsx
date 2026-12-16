'use client';

/**
 * The call to action on every trading lean card (Dec 16 2026). One member's
 * lean (CongressProfileReport) or Congress on one stock (SonarCongressSentiment)
 * invites the reader on to the politician tracker's Congress-wide sentiment
 * card, where the market reading can be filtered to Democrats or Republicans.
 *
 * The link lands on /datasets/politician-tracker#congress-lean; ?lean=D or R
 * opens that card on one party. `party` (the member's own, when known) adds a
 * text link straight to their party's reading, beside the primary button.
 */
import Link from 'next/link';
import './congress-lean-cta.css';

const TRACKER = '/datasets/politician-tracker';
const PARTY = {
  D: { code: 'D', noun: 'Democrats' },
  R: { code: 'R', noun: 'Republicans' },
};

export const congressLeanHref = (party = null) =>
  `${TRACKER}${party && PARTY[party] ? `?lean=${PARTY[party].code}` : ''}#congress-lean`;

function partyKey(party) {
  const p = String(party || '')
    .trim()
    .toUpperCase();
  if (p.startsWith('D')) return 'D';
  if (p.startsWith('R')) return 'R';
  return null;
}

export default function CongressLeanCta({
  party = null,
  lead = 'How is all of Congress leaning?',
}) {
  const key = partyKey(party);
  return (
    <div className="clc">
      <p className="clc-lead">
        <span className="clc-title">{lead}</span>
        <span className="clc-sub">
          See the whole of Congress read the market as bull or bear, then filter to Democrats or
          Republicans.
        </span>
      </p>
      <div className="clc-actions">
        {key ? (
          <Link className="clc-text" href={congressLeanHref(key)}>
            Just {PARTY[key].noun}
          </Link>
        ) : null}
        <Link className="clc-btn" href={congressLeanHref()} data-native-button>
          See Congress&apos;s lean
          <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
