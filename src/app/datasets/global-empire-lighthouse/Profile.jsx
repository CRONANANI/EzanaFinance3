'use client';

/** One country's intelligence profile, opened from any list on the page. */
import Link from 'next/link';
import { countryProfile } from './empire-rankings-model';
import { REASON_LABEL } from './lighthouse-model';
import { TrendLine } from './charts';
import { Bar, Flag, Section, f1 } from './parts';

export function ProfileCard({
  model,
  iso,
  scope,
  scopeName,
  reason,
  trend,
  year,
  onClose,
  onDim,
  onCompare,
  sectionRef,
}) {
  const p = countryProfile(model, iso, scope);
  if (!p) return null;
  const meta = model.metaByCode.get(iso);
  const dims = model.liveDims.map(
    (d) => p.dims.find((x) => x.id === d.id) || { id: d.id, name: d.name, score: null },
  );
  return (
    <Section
      sectionRef={sectionRef}
      id="country-profile"
      className="gel-profile"
      title={
        <>
          <Flag iso2={meta?.iso2} /> {p.name}
        </>
      }
      sub={[
        p.rank != null
          ? `Ranked ${p.rank} of ${p.of} · ${scopeName}`
          : `Unranked: ${(REASON_LABEL[reason] || 'not ranked').toLowerCase()}`,
        p.composite != null ? `score ${f1(p.composite)}` : null,
        `${p.present} of ${p.live} dimensions`,
        meta?.region,
        year,
      ]
        .filter(Boolean)
        .join(' · ')}
      actions={
        <>
          {p.present ? (
            <button
              type="button"
              data-native-button
              className="gel-tab"
              onClick={() => onCompare(iso)}
            >
              <i className="bi bi-layout-split" aria-hidden="true" /> Compare
            </button>
          ) : null}
          <button type="button" data-native-button className="gel-tab" onClick={onClose}>
            <i className="bi bi-x-lg" aria-hidden="true" /> Close
          </button>
        </>
      }
    >
      {p.present ? (
        <div className="gel-profile-grid">
          <ul className="gel-pdims">
            {dims.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  data-native-button
                  className="gel-pname"
                  onClick={() => onDim(d.id)}
                >
                  {d.name}
                </button>
                <Bar value={d.score} />
                <span className="gel-mono">{f1(d.score)}</span>
                <span className="gel-mono gel-faint">
                  {d.rank != null ? `${d.rank} of ${d.of}` : 'no score'}
                </span>
              </li>
            ))}
          </ul>
          <div>
            {trend?.points.filter((x) => x.v != null).length > 1 ? (
              <TrendLine
                title="Composite score by year"
                years={trend.years}
                series={[{ name: p.name, values: trend.points.map((x) => x.v) }]}
              />
            ) : null}
            <p className="gel-note">
              Each year is scored against that year&rsquo;s reporters, and the indicators a country
              reports vary by year.
            </p>
            <p className="gel-links">
              <Link href="/datasets/world-bank">World Bank series</Link>
              <Link href={`/datasets/oecd-macro?a=${encodeURIComponent(iso)}`}>OECD explorer</Link>
              <Link href={`/datasets/geopolitical-risk?country=${encodeURIComponent(iso)}`}>
                Geopolitical risk
              </Link>
            </p>
          </div>
        </div>
      ) : (
        <p className="gel-empty">
          {reason === 'not_loaded'
            ? `The scoring indicators have not been loaded for ${p.name} yet, so it has no score or rank. That is a gap in this dataset, not a finding about the country.`
            : `No dimension has a ${year} score for ${p.name}.`}
        </p>
      )}
    </Section>
  );
}
