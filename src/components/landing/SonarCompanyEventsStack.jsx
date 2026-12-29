'use client';

/**
 * The cards for a question about company filings across the S&P 500 (Dec 29 2026): "Which S&P 500 companies filed an
 * 8-K announcing a CFO departure within the last six months?" Built from Ezana's own record of Form 8-K filings by
 * src/lib/sonar/corporate/event-screen.js; no figure and no name comes from a model.
 *
 *   The list        one row per company and person, newest first, each with its filing
 *   Not certain     filings that name the post beside a departure and could not be read with certainty
 *   Limits          what the list may miss, in plain sentences
 */
import { useId, useState } from 'react';
import { day, screenAnswer, screenLimits } from '@/lib/sonar/corporate/event-screen';
import './sonar-company-events.css';

const FIRST = 15;
const HOW = { leaves: 'Leaves', joins: 'Joins' };

function Filing({ url, children }) {
  return url ? (
    <a className="snr-ce-link" href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="snr-ce-sr"> (opens the filing in a new tab)</span>
    </a>
  ) : (
    children
  );
}

function Head({ id, children }) {
  return (
    <div className="snr-card-head">
      <span className="snr-panel-title" id={id}>
        {children}
      </span>
      <span className="snr-rule-soft" aria-hidden="true" />
    </div>
  );
}

function ListCard({ d }) {
  const id = useId();
  const [all, setAll] = useState(false);
  const officer = d.ask.kind === 'officer';
  const rows = all ? d.rows : d.rows.slice(0, FIRST);
  const leaves = officer && d.rows.some((r) => r.change === 'leaves');
  const both = officer && new Set(d.rows.map((r) => r.change)).size > 1;
  return (
    <section className="snr-news snr-sec-card snr-ce-card snr-ce-span" aria-labelledby={id}>
      <Head id={id}>
        {d.title}: {day(d.window.from)} to {day(d.window.to)}
      </Head>
      <p className="snr-ce-lead">{screenAnswer(d).headline}</p>
      {rows.length ? (
        <div className="snr-ce-wrap" tabIndex={0} role="region" aria-labelledby={id}>
          <table className="snr-ce-table">
            <thead>
              <tr>
                <th scope="col">Company</th>
                {officer ? <th scope="col">Person</th> : null}
                {both ? <th scope="col">Change</th> : null}
                <th scope="col">Filed</th>
                <th scope="col">{officer ? 'Effective' : 'Event date'}</th>
                {leaves ? <th scope="col">Successor</th> : null}
                <th scope="col">Filing</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.accession}-${r.person || ''}-${r.role || ''}-${r.change || ''}`}>
                  <th scope="row">
                    <b>{r.ticker}</b> <span>{r.company}</span>
                  </th>
                  {officer ? (
                    <td>
                      {r.person}
                      {r.interim ? <span className="snr-ce-faint"> (interim)</span> : null}
                    </td>
                  ) : null}
                  {both ? <td>{HOW[r.change]}</td> : null}
                  <td className="snr-ce-num">{day(r.filedAt)}</td>
                  <td className="snr-ce-num">
                    {day(officer ? r.effective : r.eventDate) || (
                      <span className="snr-ce-faint">Not stated</span>
                    )}
                  </td>
                  {leaves ? (
                    <td>
                      {r.returned ? (
                        <>Returned, filed {day(r.returned)}</>
                      ) : r.successor ? (
                        <>
                          {r.successor.person}
                          {r.successor.interim ? (
                            <span className="snr-ce-faint"> (interim)</span>
                          ) : null}
                        </>
                      ) : r.change === 'leaves' ? (
                        <span className="snr-ce-faint">None found yet</span>
                      ) : null}
                    </td>
                  ) : null}
                  <td>
                    <Filing url={r.url}>Form 8-K</Filing>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {d.rows.length > FIRST ? (
        <button
          type="button"
          className="snr-ce-more"
          aria-expanded={all}
          onClick={() => setAll((v) => !v)}
        >
          {all ? `Show the newest ${FIRST}` : `Show all ${d.rows.length}`}
        </button>
      ) : null}
      <p className="snr-ce-note">Source: Form 8-K filings with the SEC, read by Ezana.</p>
    </section>
  );
}

function UnclearCard({ d }) {
  const id = useId();
  if (!d.unclear?.length) return null;
  return (
    <section className="snr-news snr-sec-card snr-ce-card" aria-labelledby={id}>
      <Head id={id}>Could not be read with certainty</Head>
      <p className="snr-ce-copy">
        These filings mention {d.ask.post ? 'the post' : 'an executive post'} beside a departure.
        They are not counted above.
      </p>
      <ul className="snr-ce-list">
        {d.unclear.map((r) => (
          <li key={r.url}>
            <Filing url={r.url}>
              <b>{r.ticker}</b> {r.company}
            </Filing>
            <span className="snr-ce-num snr-ce-faint">{day(r.filedAt)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LimitsCard({ d }) {
  const id = useId();
  const limits = screenLimits(d);
  if (!limits.length) return null;
  return (
    <section className="snr-news snr-sec-card snr-ce-card" aria-labelledby={id}>
      <Head id={id}>What this list may miss</Head>
      <ul className="snr-ce-limits">
        {limits.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  );
}

export function SonarCompanyEventsStack({ dossier: d, topSlot = null, newsSlot = null }) {
  if (d?.kind !== 'company_events' || d.status !== 'ready') return null;
  return (
    <div className="snr-stack snr-stack--ce">
      {topSlot}
      <ListCard d={d} />
      <LimitsCard d={d} />
      <UnclearCard d={d} />
      {newsSlot}
    </div>
  );
}

export default SonarCompanyEventsStack;
