'use client';

/** Macroeconomic movers, country geopolitical risk and OFAC designations. */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { RowActions } from '@/components/datasets/hub/HubClient';
import ShareButton from '@/components/native/ShareButton';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { monthLabel } from '@/lib/lighthouse/gpr-model';
import { Spark } from './charts';
import { Empty, Flag, Pager, Section, Tabs, signed, usePage } from './parts';

const FAIL = 'This could not be loaded just now. Reload the page in a minute to try again.';
const val = (v) =>
  v == null
    ? 'N/A'
    : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const unitWord = (u) => (u === 'pp' ? 'pp' : u);
const day = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'N/A';

export function MacroCard({ movers, model }) {
  const [source, setSource] = useState('worldbank');
  const [pick, setPick] = useState({});
  const [mode, setMode] = useState('comparable');
  if (movers.status !== 'ok')
    return (
      <Section id="macro" title="Macroeconomic Intelligence">
        <Empty>
          {movers.status === 'empty' ? 'Appears once two consecutive years are loaded.' : FAIL}
        </Empty>
      </Section>
    );
  const sets = movers[source]?.length
    ? movers[source]
    : movers.worldbank.length
      ? movers.worldbank
      : movers.oecd;
  const set = sets.find((s) => s.id === pick[source]) || sets[0];
  const useMode = mode === 'extremes' && !set.extremes ? 'comparable' : mode;
  const rows = set[useMode] || [];
  const sub = {
    comparable: `Largest changes, ${set.year - 1} to ${set.year} · ${set.countries.comparable} countries reporting both years`,
    available: `Each country's own latest pair of years, which can be old · ${set.countries.available} countries`,
    extremes: 'Largest one-year changes on record since 2000 · historical, not recent',
  }[useMode];
  const isoFlag = (iso) => model?.metaByCode.get(iso)?.iso2;
  return (
    <Section
      id="macro"
      title="Macroeconomic Intelligence"
      info="Changes are ranked inside one indicator, never across indicators, because their units differ. A change between two percentages is in percentage points (pp)."
      sub={`${set.label} · ${sub}`}
      actions={
        <Tabs
          label="Source"
          options={[
            { value: 'worldbank', label: 'World Bank', disabled: !movers.worldbank.length },
            { value: 'oecd', label: 'OECD', disabled: !movers.oecd.length },
          ]}
          value={source}
          onChange={setSource}
        />
      }
    >
      <div className="gel-filters">
        <EzDropdown
          size="sm"
          label="Indicator"
          options={sets.map((s) => ({ value: s.id, label: s.label }))}
          value={set.id}
          onChange={(v) => setPick((p) => ({ ...p, [source]: v }))}
        />
        <Tabs
          label="Period"
          options={[
            { value: 'comparable', label: 'Latest comparable year' },
            { value: 'available', label: 'Latest available' },
            {
              value: 'extremes',
              label: 'Historical extremes',
              disabled: !set.extremes,
              title: set.extremes ? undefined : 'World Bank series only',
            },
          ]}
          value={useMode}
          onChange={setMode}
        />
      </div>
      {rows.length ? (
        <div className="gel-scroll">
          <table className="gel-table gel-macro">
            <thead>
              <tr>
                <th scope="col">Country</th>
                <th scope="col">Period</th>
                <th scope="col" className="num">
                  Previous
                </th>
                <th scope="col" className="num">
                  Latest
                </th>
                <th scope="col" className="num">
                  Change
                </th>
                <th scope="col">Unit</th>
                <th scope="col">Source</th>
                <th scope="col" className="num">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.iso}-${r.y1}`}>
                  <th scope="row">
                    <span className="gel-cname">
                      <Flag iso2={isoFlag(r.iso)} />
                      <span>{r.name}</span>
                    </span>
                  </th>
                  <td className="gel-mono">
                    {r.y0} to {r.y1}
                    {source === 'oecd' && r.y1 >= movers.projectionFrom ? ' (proj.)' : ''}
                  </td>
                  <td className="num">{val(r.v0)}</td>
                  <td className="num">{val(r.v1)}</td>
                  <td className="num gel-strong">
                    {signed(r.change, 2)} {set.changeUnit === 'pp' ? unitWord('pp') : ''}
                  </td>
                  <td>{set.unit}</td>
                  <td>{source === 'oecd' ? 'OECD Economic Outlook' : 'World Bank WDI'}</td>
                  <td className="num">
                    <RowActions
                      query={r.query || null}
                      label={`${r.name}: ${set.label}`}
                      dimension="lighthouse"
                      shareUrl={
                        source === 'oecd'
                          ? `/datasets/oecd-macro?ind=${encodeURIComponent(set.id)}`
                          : '/datasets/world-bank'
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No consecutive years are loaded for this indicator.</Empty>
      )}
      <p className="gel-links">
        <Link href="/datasets/world-bank">World Bank Economic Indicators</Link>
        <Link href="/datasets/oecd-macro">OECD Macro Data</Link>
      </p>
    </Section>
  );
}

const RISK_SORT = {
  own: { label: 'Above own average', of: (c) => c.vsOwn },
  rise: { label: 'Largest rises', of: (c) => c.change },
  high: { label: 'Highest reading', of: (c) => c.latest },
};

export function RiskCard({ risk, model }) {
  const [by, setBy] = useState('own');
  const rows = useMemo(
    () =>
      [...(risk.countries || [])]
        .filter((c) => RISK_SORT[by].of(c) != null)
        .sort((a, b) => RISK_SORT[by].of(b) - RISK_SORT[by].of(a))
        .slice(0, 8),
    [risk, by],
  );
  const month = risk.countries?.find((c) => c.month)?.month;
  return (
    <Section
      id="risk"
      title="Geopolitical Risk by Country"
      info="The share of newspaper articles that discuss geopolitical tension and name the country. It is not a probability of conflict. Country series are on a different scale from the global index, and are best read against a country's own history."
      sub={month ? `${monthLabel(month)} · ${risk.countries.length} countries` : undefined}
      actions={
        <Tabs
          label="Order"
          options={Object.entries(RISK_SORT).map(([value, s]) => ({ value, label: s.label }))}
          value={by}
          onChange={setBy}
        />
      }
    >
      {rows.length ? (
        <div className="gel-scroll">
          <table className="gel-table">
            <thead>
              <tr>
                <th scope="col">Country</th>
                <th scope="col" className="num">
                  Index
                </th>
                <th scope="col" className="num">
                  Previous
                </th>
                <th scope="col" className="num">
                  Change
                </th>
                <th scope="col" className="num">
                  Own average
                </th>
                <th scope="col">24 months</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.iso}>
                  <th scope="row">
                    <Link
                      className="gel-cname"
                      href={`/datasets/geopolitical-risk?country=${encodeURIComponent(c.iso)}`}
                    >
                      <Flag iso2={model?.metaByCode.get(c.iso)?.iso2} />
                      <span>{c.name}</span>
                    </Link>
                  </th>
                  <td className="num gel-strong">{val(c.latest)}</td>
                  <td className="num">{val(c.prior)}</td>
                  <td className="num">{signed(c.change, 2)}</td>
                  <td className="num">{c.vsOwn != null ? `${c.vsOwn.toFixed(2)}x` : 'N/A'}</td>
                  <td>
                    <Spark values={c.recent} label={`${c.name}, last 24 months`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{risk.status === 'error' ? FAIL : 'No country has a reading for this order.'}</Empty>
      )}
      <p className="gel-links">
        <Link href="/datasets/geopolitical-risk">Open Geopolitical Risk Indices</Link>
      </p>
    </Section>
  );
}

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : 'N/A');

export function SanctionsCard({ sanctions }) {
  const [type, setType] = useState('all');
  const [program, setProgram] = useState('all');
  const all = useMemo(() => sanctions.rows || [], [sanctions]);
  const types = useMemo(() => [...new Set(all.map((r) => r.type).filter(Boolean))].sort(), [all]);
  const programs = useMemo(() => [...new Set(all.flatMap((r) => r.programs))].sort(), [all]);
  const list = useMemo(
    () =>
      all.filter(
        (r) =>
          (type === 'all' || r.type === type) &&
          (program === 'all' || r.programs.includes(program)),
      ),
    [all, type, program],
  );
  const { page, pages, rows, setPage } = usePage(list, 8, `${type}|${program}`);
  return (
    <Section
      id="sanctions"
      title="Latest US Sanctions Designations"
      info="Ordered by the date OFAC published the listing, not the date Ezana loaded it. The two can differ by a day or more, and both are shown."
      sub={
        all.length
          ? `Latest ${all.length} current entries by OFAC publication date · newest ${day(all[0].listedOn)}`
          : undefined
      }
    >
      {all.length ? (
        <>
          <div className="gel-filters">
            <EzDropdown
              size="sm"
              label="Entity type"
              options={[
                { value: 'all', label: 'All types' },
                ...types.map((t) => ({ value: t, label: cap(t) })),
              ]}
              value={type}
              onChange={setType}
            />
            <EzDropdown
              size="sm"
              label="Sanctions program"
              options={[
                { value: 'all', label: 'All programs' },
                ...programs.map((t) => ({ value: t, label: t })),
              ]}
              value={program}
              onChange={setProgram}
            />
          </div>
          <div className="gel-scroll">
            <table className="gel-table gel-sdn">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Country</th>
                  <th scope="col">Program</th>
                  <th scope="col" className="num">
                    OFAC listed
                  </th>
                  <th scope="col" className="num">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <span className="gel-ename" title={r.name}>
                        {r.name}
                      </span>
                    </th>
                    <td>{cap(r.type)}</td>
                    <td>
                      {r.countries.slice(0, 2).join(', ') || <span className="gel-faint">N/A</span>}
                    </td>
                    <td className="gel-mono">{r.programs.join(', ') || 'N/A'}</td>
                    <td className="num">
                      {day(r.listedOn)}
                      <small>Loaded {day(r.firstSeen)}</small>
                    </td>
                    <td className="num">
                      <span className="gel-row-acts">
                        <a
                          className="gel-icon"
                          href="https://sanctionssearch.ofac.treas.gov/"
                          target="_blank"
                          rel="noopener noreferrer"
                          title="OFAC search"
                          aria-label={`Look up ${r.name} in OFAC search (opens a new tab)`}
                        >
                          <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                        </a>
                        <ShareButton
                          className="gel-icon gel-share"
                          title={r.name}
                          url="/datasets/sanctions"
                        />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length ? <Empty>No recent entry matches both filters.</Empty> : null}
          <Pager
            page={page}
            pages={pages}
            total={list.length}
            size={8}
            noun="entries"
            onPage={setPage}
          />
        </>
      ) : (
        <Empty>{sanctions.status === 'error' ? FAIL : 'No dated listings are loaded yet.'}</Empty>
      )}
      <p className="gel-links">
        <Link href="/datasets/sanctions">Open Sanctions and Trade Policy</Link>
      </p>
    </Section>
  );
}
