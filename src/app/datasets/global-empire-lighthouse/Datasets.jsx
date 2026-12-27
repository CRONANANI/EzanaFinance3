'use client';

/** Connected datasets, each with its real connection state. */
import Link from 'next/link';
import { Section } from './parts';

export const CONNECTION = {
  connected: { label: 'Connected', icon: 'bi-check-circle' },
  stale: { label: 'Stale', icon: 'bi-clock-history' },
  awaiting: { label: 'Awaiting ingestion', icon: 'bi-hourglass-split' },
  off: { label: 'Not connected', icon: 'bi-dash-circle' },
  unavailable: { label: 'Status unavailable', icon: 'bi-question-circle' },
};
const day = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'N/A';

export function DatasetsCard({ items }) {
  if (!items?.length) return null;
  return (
    <Section
      id="datasets"
      title="Connected Datasets"
      info="Connected means rows are loaded and recent. Stale means the last load is more than 45 days old. Awaiting ingestion means the page exists but nothing is loaded yet. Not connected means no live feed."
      sub="Other sources in the Global Empire Lighthouse"
    >
      <div className="gel-scroll">
        <table className="gel-table">
          <thead>
            <tr>
              <th scope="col">Dataset</th>
              <th scope="col">Status</th>
              <th scope="col">Source</th>
              <th scope="col" className="num">
                Records
              </th>
              <th scope="col" className="num">
                Last loaded
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((d) => {
              const s = CONNECTION[d.status] || CONNECTION.unavailable;
              return (
                <tr key={d.label}>
                  <th scope="row">
                    <Link className="gel-cname" href={d.href} title={d.about}>
                      <span>{d.label}</span>
                    </Link>
                  </th>
                  <td>
                    <span className={`gel-state is-${d.status}`}>
                      <i className={`bi ${s.icon}`} aria-hidden="true" /> {s.label}
                    </span>
                  </td>
                  <td>{d.source}</td>
                  <td className="num">
                    {d.records != null ? Number(d.records).toLocaleString('en-US') : 'N/A'}
                  </td>
                  <td className="num">{day(d.loaded)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
