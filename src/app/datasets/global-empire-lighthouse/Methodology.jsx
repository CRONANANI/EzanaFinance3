'use client';

/** Data Coverage and Methodology. Every line is derived from the published
 *  snapshot, the indicator map or the scope rules, so it cannot go stale. */
import { useMemo } from 'react';
import { SCOPE_NOTE } from '@/lib/empire/scopes';
import { DIMENSION_CAUTIONS } from '@/lib/empire/dimension-labels';
import { coverageByRegion, dimensionEvidence } from './lighthouse-model';
import { Section } from './parts';

function Item({ title, children, open }) {
  return (
    <details className="gel-acc" open={open || undefined}>
      <summary>
        {title}
        <i className="bi bi-chevron-down" aria-hidden="true" />
      </summary>
      <div className="gel-acc-body">{children}</div>
    </details>
  );
}

export function MethodologyCard({ model, empire, counts, observed, open }) {
  const regions = useMemo(() => coverageByRegion(model, observed), [model, observed]);
  const m = empire.methodology || {};
  const set = model.liveDims.length;
  const policy = empire.yearPolicy || {};
  const skipped = (policy.skipped || []).filter((y) => y > empire.year);
  const share = (n) => `${((n / (counts.registered || 1)) * 100).toFixed(0)}%`;
  return (
    <Section
      id="methodology"
      title="Data Coverage and Methodology"
      sub={`Methodology ${m.version || 'N/A'} · dimension set ${m.dimensionSetVersion || 'N/A'} · World Bank World Development Indicators`}
    >
      <div className="gel-cov">
        <div>
          <h3 className="gel-kicker">Coverage</h3>
          <ul className="gel-covrows">
            {[
              ['Registered countries and economies', counts.registered],
              ['With any loaded indicator', counts.observed],
              [`With a ${model.year} dimension score`, counts.scored],
              ['Ranked on the composite', counts.ranked],
            ].map(([l, n]) => (
              <li key={l}>
                <span>{l}</span>
                <span className="gel-bar" aria-hidden="true">
                  <span className="gel-bar-fill is-base" style={{ width: share(n) }} />
                </span>
                <b className="gel-mono">{n}</b>
                <span className="gel-mono gel-faint">{share(n)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="gel-scroll">
          <table className="gel-table gel-table--tight">
            <caption>By UN region</caption>
            <thead>
              <tr>
                <th scope="col">Region</th>
                <th scope="col" className="num">
                  Registered
                </th>
                <th scope="col" className="num">
                  With data
                </th>
                <th scope="col" className="num">
                  Ranked
                </th>
                <th scope="col" className="num">
                  No data loaded
                </th>
              </tr>
            </thead>
            <tbody>
              {regions.map((r) => (
                <tr key={r.region}>
                  <th scope="row">{r.region}</th>
                  <td className="num">{r.registered}</td>
                  <td className="num">{r.observed}</td>
                  <td className="num">{r.ranked}</td>
                  <td className="num">{r.registered - r.observed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="gel-accs">
        <Item title="What the composite is" open={open}>
          <p>
            Ezana&rsquo;s own research framework, inspired by Ray Dalio&rsquo;s Changing World
            Order. It is not an official national power index. The composite is the plain average of
            a country&rsquo;s {model.year} dimension scores, each dimension counting equally.
          </p>
        </Item>
        <Item title="Dimensions, indicators and weights">
          <div className="gel-scroll">
            <table className="gel-table gel-table--tight">
              <thead>
                <tr>
                  <th scope="col">Dimension</th>
                  <th scope="col">Indicator</th>
                  <th scope="col">Series</th>
                  <th scope="col" className="num">
                    Weight in dimension
                  </th>
                  <th scope="col">Stronger when</th>
                  <th scope="col" className="num">
                    Countries, {empire.year}
                  </th>
                </tr>
              </thead>
              <tbody>
                {model.liveDims.flatMap((d) =>
                  dimensionEvidence(empire, d.id).map((e, i) => (
                    <tr key={`${d.id}-${e.id}`}>
                      <th scope="row">
                        {i === 0 ? d.name : <span className="sr-only">{d.name}</span>}
                      </th>
                      <td>{e.label}</td>
                      <td className="gel-mono">{e.series || 'N/A'}</td>
                      <td className="num">
                        {e.share != null ? `${Math.round(e.share * 100)}%` : 'N/A'}
                      </td>
                      <td>{e.invert ? 'Lower' : 'Higher'}</td>
                      <td className="num">{e.inYear}</td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </Item>
        <Item title="Normalization and score direction">
          <p>
            Each indicator is scaled 0 to 100 between the lowest and highest value among the
            countries that reported it in that year (min-max). Indicators where lower is better are
            inverted once. One extreme value therefore stretches the scale for everyone, which is
            why most military expenditure scores sit close to zero.
          </p>
        </Item>
        <Item title="Missing data and eligibility">
          <p>
            Nothing is estimated or filled in. A missing indicator is left out and the remaining
            weights are used, so two countries can be scored on different indicators in the same
            dimension. A country is ranked with scores on at least {m.minDimensions ?? 8} of the{' '}
            {set} dimensions; every other registered entity is listed as unranked with the reason.
          </p>
        </Item>
        <Item title="Reporting year">
          <p>
            {empire.year}: {policy.reason || 'the published snapshot year'}.
            {skipped.length
              ? ` ${skipped.join(' and ')} is not used yet because too few countries have reported.`
              : ''}{' '}
            One year is used for every dimension; years are never mixed inside a score.
          </p>
        </Item>
        <Item title="Ranking populations">
          <p>
            The default ranks every registered economy that meets the data rule, including
            separately reported economies and territories. {SCOPE_NOTE.sovereign} form a separate
            population, as do UN regions and the G7, G20, BRICS, EU, NATO and OECD. Scores are the
            same in every population; only the rank changes. Being in or out of a population is a
            statistical classification, not a statement about recognition.
          </p>
        </Item>
        {model.pendingDims.length ? (
          <Item title={`Dimensions awaiting a source (${model.pendingDims.length})`}>
            <p>
              {model.pendingDims.map((d) => d.name).join(', ')}. These are not scored and not in the
              composite.
            </p>
          </Item>
        ) : null}
        <Item title="Known limitations">
          <ul>
            <li>
              Indicators are loaded for {counts.observed} of {counts.registered} registered
              entities. The rest are unranked because of this gap, not because of their data.
            </li>
            {model.liveDims
              .filter((d) => DIMENSION_CAUTIONS[d.id])
              .map((d) => (
                <li key={d.id}>
                  <b>{d.name}.</b> {DIMENSION_CAUTIONS[d.id]}
                </li>
              ))}
            <li>
              Most dimensions measure rates and shares, so small, rich or specialized economies can
              outrank larger ones.
            </li>
          </ul>
        </Item>
        <Item title="Data provider">
          <p>
            World Bank, World Development Indicators, CC BY 4.0. Scores and ranks are Ezana
            calculations.
          </p>
        </Item>
      </div>
    </Section>
  );
}
