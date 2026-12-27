'use client';

/**
 * Government Agency Rulings & Decisions: Federal Register documents from the
 * tracked financial, health, technology, energy and transportation regulators.
 * KPI strip, the developments table (search, sector, agency, type and date
 * filters, sorting), the selected document's source details, publication
 * activity by day, sector exposure, and coverage notes. Every figure is
 * counted from the loaded documents; nothing is estimated or invented.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useSonarPageFacts } from '@/components/sonar/companion/SonarCompanionContext';
import { ruleFacts } from '@/lib/sonar/companion/page-findings';
import { ruleActivity } from '@/lib/sonar/engine/native-datasets';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import { CHART } from '@/lib/chart-theme';
import { SECTORS, TYPE_LABEL } from '@/lib/federal-register/normalize';
import './agency-rulings.css';

const DASH = 'N/A';
const SECTOR_LABEL = Object.fromEntries(SECTORS.map((s) => [s.id, s.label]));
const SECTOR_COLOR = {
  finance: 'var(--emerald)',
  healthcare: 'var(--pink)',
  technology: 'var(--cyan)',
  energy: 'var(--amber)',
  industrials: 'var(--indigo)',
};
const TYPES = ['RULE', 'PRORULE', 'NOTICE'];
const TYPE_COLOR = { RULE: 'var(--amber)', PRORULE: 'var(--cyan)', NOTICE: 'var(--purple)' };
const PAGE = 50;

const fmtNum = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US') : DASH);
function fmtDate(d) {
  if (!d) return null;
  const t = Date.parse(`${d}T00:00:00Z`);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
const fmtShort = (d) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
function fmtFetched(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return null;
  return new Date(t).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  });
}

const COLS = [
  { key: 'title', label: 'Document' },
  { key: 'primaryAgency', label: 'Agency' },
  { key: 'documentType', label: 'Type' },
  { key: 'sectors', label: 'Sectors', sortable: false },
  { key: 'publicationDate', label: 'Published' },
  { key: 'effectiveDate', label: 'Effective' },
  { key: 'officialUrl', label: 'Source', sortable: false },
];

function compare(a, b, key) {
  const av = a[key];
  const bv = b[key];
  if (av == null && bv == null) return 0;
  if (av == null) return 1; // missing values sort last either way
  if (bv == null) return -1;
  return String(av).localeCompare(String(bv));
}

function TypeBadge({ type }) {
  return <span className={`far-type far-type--${type.toLowerCase()}`}>{TYPE_LABEL[type]}</span>;
}

function SourceLink({ url, title }) {
  if (!url) return <span className="far-muted">{DASH}</span>;
  return (
    <a className="far-src" href={url} target="_blank" rel="noopener noreferrer">
      <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
      <span className="sr-only">Open {title} on the Federal Register (new tab)</span>
    </a>
  );
}

function Detail({ doc, onClose }) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    fetch(`/api/datasets/agency-rulings/${encodeURIComponent(doc.id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => alive && setState({ status: 'ok', data: j }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [doc.id]);
  const reasons = state.data?.relevanceReason || doc.relevanceReason || [];
  return (
    <section className="far-card far-detail" aria-labelledby="far-detail-h" aria-live="polite">
      <div className="far-detail-top">
        <TypeBadge type={doc.documentType} />
        <button type="button" className="far-close" onClick={onClose} data-native-button>
          <i className="bi bi-x-lg" aria-hidden="true" />
          <span className="sr-only">Close details</span>
        </button>
      </div>
      <h2 id="far-detail-h" className="far-detail-title">
        {doc.title}
      </h2>
      {doc.action ? <p className="far-detail-action">{doc.action}</p> : null}
      <dl className="far-facts">
        <div>
          <dt>Agency</dt>
          <dd>{doc.agencyNames.join(' · ') || DASH}</dd>
        </div>
        <div>
          <dt>Published</dt>
          <dd className="far-mono">{fmtDate(doc.publicationDate)}</dd>
        </div>
        {doc.documentType === 'RULE' ? (
          <div>
            <dt>Effective</dt>
            <dd className="far-mono">{fmtDate(doc.effectiveDate) || 'Not stated'}</dd>
          </div>
        ) : null}
        {doc.commentsCloseOn ? (
          <div>
            <dt>Comments close</dt>
            <dd className="far-mono">{fmtDate(doc.commentsCloseOn)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Document number</dt>
          <dd className="far-mono">{doc.id}</dd>
        </div>
        <div>
          <dt>Docket</dt>
          <dd className="far-wrap">
            {doc.docketIds.length ? doc.docketIds.join('; ') : 'Not stated'}
          </dd>
        </div>
        {doc.significant === true ? (
          <div>
            <dt>Significance</dt>
            <dd>Marked significant under Executive Order 12866</dd>
          </div>
        ) : null}
      </dl>
      {doc.documentType === 'PRORULE' ? (
        <p className="far-flag">
          <i className="bi bi-info-circle" aria-hidden="true" /> A proposal: it is not in force and
          may change or be withdrawn.
        </p>
      ) : null}
      <h3 className="far-detail-sub">Abstract (from the source)</h3>
      {state.status === 'loading' ? (
        <div aria-busy="true">
          <div className="far-skel" />
          <div className="far-skel" />
        </div>
      ) : state.status === 'error' ? (
        <p className="far-muted">The abstract could not be loaded. The official record has it.</p>
      ) : state.data?.abstract ? (
        <p className="far-abstract">{state.data.abstract}</p>
      ) : (
        <p className="far-muted">The Federal Register supplies no abstract for this document.</p>
      )}
      <h3 className="far-detail-sub">Why it is in this dataset</h3>
      <ul className="far-reasons">
        {reasons.map((r) => (
          <li key={`${r.sector}-${r.basis}`}>
            <span
              className="far-dot"
              style={{ background: SECTOR_COLOR[r.sector] }}
              aria-hidden="true"
            />
            <strong>{SECTOR_LABEL[r.sector]}</strong>: {r.detail}
          </li>
        ))}
      </ul>
      {doc.officialUrl ? (
        <a
          className="far-official"
          href={doc.officialUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Read the official Federal Register record
          <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
        </a>
      ) : null}
    </section>
  );
}

export default function AgencyRulingsClient({ data, error = false }) {
  const docs = useMemo(() => data?.documents || [], [data]);
  useSonarPageFacts(useMemo(() => ruleFacts(ruleActivity(data)), [data]));
  const [q, setQ] = useState('');
  const [sector, setSector] = useState('all');
  const [agency, setAgency] = useState('all');
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState({ key: 'publicationDate', desc: true });
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState(null);
  const [groupBy, setGroupBy] = useState('type');

  const agencies = useMemo(
    () => [...new Set(docs.map((d) => d.primaryAgency).filter(Boolean))].sort(),
    [docs],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return docs.filter(
      (d) =>
        (sector === 'all' || d.sectors.includes(sector)) &&
        (agency === 'all' || d.primaryAgency === agency) &&
        (type === 'all' || d.documentType === type) &&
        (!from || d.publicationDate >= from) &&
        (!to || d.publicationDate <= to) &&
        (!needle ||
          `${d.title} ${d.agencyNames.join(' ')} ${d.docketIds.join(' ')} ${d.id}`
            .toLowerCase()
            .includes(needle)),
    );
  }, [docs, q, sector, agency, type, from, to]);

  const rows = useMemo(() => {
    const out = [...filtered].sort((a, b) => {
      const c = compare(a, b, sort.key);
      if (a[sort.key] == null || b[sort.key] == null) return c; // missing stays last
      return sort.desc ? -c : c;
    });
    return out;
  }, [filtered, sort]);

  useEffect(() => setLimit(PAGE), [q, sector, agency, type, from, to, sort]);

  const counts = useMemo(() => {
    const c = { RULE: 0, PRORULE: 0, NOTICE: 0 };
    for (const d of docs) c[d.documentType] += 1;
    return c;
  }, [docs]);

  const activity = useMemo(() => {
    const byDay = new Map();
    for (const d of filtered) {
      const row = byDay.get(d.publicationDate) || { date: d.publicationDate };
      const keys = groupBy === 'type' ? [d.documentType] : d.sectors;
      for (const k of keys) row[k] = (row[k] || 0) + 1;
      byDay.set(d.publicationDate, row);
    }
    return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [filtered, groupBy]);

  const exposure = useMemo(() => {
    const tags = Object.fromEntries(SECTORS.map((s) => [s.id, 0]));
    let multi = 0;
    for (const d of filtered) {
      for (const s of d.sectors) tags[s] += 1;
      if (d.sectors.length > 1) multi += 1;
    }
    const totalTags = Object.values(tags).reduce((a, b) => a + b, 0);
    return { tags, multi, totalTags, max: Math.max(1, ...Object.values(tags)) };
  }, [filtered]);

  const open = openId ? docs.find((d) => d.id === openId) : null;
  const anyFilter = q || sector !== 'all' || agency !== 'all' || type !== 'all' || from || to;
  const reset = () => {
    setQ('');
    setSector('all');
    setAgency('all');
    setType('all');
    setFrom('');
    setTo('');
  };
  const series = groupBy === 'type' ? TYPES : SECTORS.map((s) => s.id);
  const seriesLabel = (k) => (groupBy === 'type' ? TYPE_LABEL[k] : SECTOR_LABEL[k]);
  const fetched = fmtFetched(data?.fetchedAt);
  const excludedAdmin = data?.excluded?.administrative || 0;

  return (
    <div className="far-page">
      <header className="far-header">
        <h1 className="sr-only">Government Agency Rulings and Decisions</h1>
        {data?.lastPublished ? (
          <p className="far-through">
            Federal Register documents published <strong>{fmtDate(data.firstPublished)}</strong> to{' '}
            <strong>{fmtDate(data.lastPublished)}</strong>
          </p>
        ) : null}
        <dl className="far-stats">
          <div className="far-stat">
            <dt>Documents loaded</dt>
            <dd>{data ? fmtNum(docs.length) : DASH}</dd>
          </div>
          <div className="far-stat">
            <dt>Rules</dt>
            <dd>{data ? fmtNum(counts.RULE) : DASH}</dd>
          </div>
          <div className="far-stat">
            <dt>Proposed rules</dt>
            <dd>{data ? fmtNum(counts.PRORULE) : DASH}</dd>
          </div>
          <div className="far-stat">
            <dt>Notices</dt>
            <dd>{data ? fmtNum(counts.NOTICE) : DASH}</dd>
          </div>
        </dl>
        {data ? (
          <p className="far-scope">
            Counts are for the {data.complete ? 'loaded' : 'partially loaded'} 60-day window from
            the tracked regulators, not totals for the whole Federal Register.
          </p>
        ) : null}
      </header>

      <HubQueryLink dimension="regulatory" />

      {error ? (
        <p className="far-empty" role="alert">
          The Federal Register could not be reached and no earlier copy is available. Please try
          again shortly; nothing on this page is shown without source data.
        </p>
      ) : !docs.length ? (
        <p className="far-empty">
          No documents from the tracked regulators were published in the loaded window.
        </p>
      ) : (
        <>
          {data && !data.complete ? (
            <p className="far-warn" role="status">
              <i className="bi bi-exclamation-triangle" aria-hidden="true" /> The source reported
              more documents than this page loads in one refresh, so the window is incomplete.
            </p>
          ) : null}

          <section className="far-section" aria-labelledby="far-table-h">
            <div className="far-section-head">
              <h2 id="far-table-h" className="far-section-title">
                Regulatory developments
              </h2>
              <span className="far-count far-mono">
                {fmtNum(filtered.length)} of {fmtNum(docs.length)}
              </span>
            </div>
            <div className="far-controls" role="search">
              <input
                className="far-input far-grow ds-search-input"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search title, agency, docket or document number"
                aria-label="Search documents"
              />
              <select
                className="far-select"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                aria-label="Sector"
              >
                <option value="all">All sectors</option>
                {SECTORS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <select
                className="far-select"
                value={agency}
                onChange={(e) => setAgency(e.target.value)}
                aria-label="Agency"
              >
                <option value="all">All agencies</option>
                {agencies.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <select
                className="far-select"
                value={type}
                onChange={(e) => setType(e.target.value)}
                aria-label="Document type"
              >
                <option value="all">All types</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
              <label className="far-date">
                <span>From</span>
                <input
                  className="far-input"
                  type="date"
                  value={from}
                  min={data.firstPublished || undefined}
                  max={to || data.lastPublished || undefined}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="far-date">
                <span>To</span>
                <input
                  className="far-input"
                  type="date"
                  value={to}
                  min={from || data.firstPublished || undefined}
                  max={data.lastPublished || undefined}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
              {anyFilter ? (
                <button type="button" className="far-reset" onClick={reset} data-native-button>
                  Clear filters
                </button>
              ) : null}
            </div>

            <div className={`far-main${open ? ' has-detail' : ''}`}>
              {open ? <Detail doc={open} onClose={() => setOpenId(null)} /> : null}
              <div className="far-table-col">
                {!rows.length ? (
                  <p className="far-empty">No document matches these filters.</p>
                ) : (
                  <div className="far-table-wrap">
                    <table className="far-table">
                      <thead>
                        <tr>
                          {COLS.map((c) => (
                            <th
                              key={c.key}
                              scope="col"
                              aria-sort={
                                c.sortable === false
                                  ? undefined
                                  : sort.key === c.key
                                    ? sort.desc
                                      ? 'descending'
                                      : 'ascending'
                                    : 'none'
                              }
                            >
                              {c.sortable === false ? (
                                c.label
                              ) : (
                                <button
                                  type="button"
                                  className="far-sort"
                                  data-native-button
                                  onClick={() =>
                                    setSort((s) => ({
                                      key: c.key,
                                      desc: s.key === c.key ? !s.desc : c.key.endsWith('Date'),
                                    }))
                                  }
                                >
                                  {c.label}
                                  {sort.key === c.key ? (sort.desc ? ' ▾' : ' ▴') : ''}
                                </button>
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(0, limit).map((d) => (
                          <tr key={d.id} className={openId === d.id ? 'is-selected' : undefined}>
                            <td className="far-doc">
                              <button
                                type="button"
                                className="far-doc-btn"
                                data-native-button
                                onClick={() => setOpenId(d.id)}
                                aria-label={`Show details: ${d.title}`}
                              >
                                {d.title}
                              </button>
                              {d.action ? <span className="far-doc-action">{d.action}</span> : null}
                            </td>
                            <td className="far-agency">{d.primaryAgency || DASH}</td>
                            <td>
                              <TypeBadge type={d.documentType} />
                            </td>
                            <td>
                              <span className="far-sectors">
                                {d.sectors.map((s) => (
                                  <span key={s} className="far-sector">
                                    <span
                                      className="far-dot"
                                      style={{ background: SECTOR_COLOR[s] }}
                                      aria-hidden="true"
                                    />
                                    {SECTOR_LABEL[s]}
                                  </span>
                                ))}
                              </span>
                            </td>
                            <td className="far-mono far-nowrap">{fmtDate(d.publicationDate)}</td>
                            <td className="far-mono far-nowrap">
                              {d.effectiveDate ? (
                                fmtDate(d.effectiveDate)
                              ) : (
                                <span className="far-muted">{DASH}</span>
                              )}
                            </td>
                            <td className="far-center">
                              <SourceLink url={d.officialUrl} title={d.title} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {rows.length > limit ? (
                  <button
                    type="button"
                    className="far-more"
                    data-native-button
                    onClick={() => setLimit((n) => n + PAGE)}
                  >
                    Show {Math.min(PAGE, rows.length - limit)} more of {fmtNum(rows.length - limit)}{' '}
                    remaining
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          <div className="far-grid far-section">
            <section className="far-card" aria-labelledby="far-act-h">
              <div className="far-section-head">
                <h2 id="far-act-h" className="far-card-title">
                  Regulatory activity over time
                </h2>
                <div className="far-toggle" role="group" aria-label="Group activity by">
                  {[
                    ['type', 'Type'],
                    ['sector', 'Sector'],
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      data-native-button
                      aria-pressed={groupBy === k}
                      className={groupBy === k ? 'is-active' : undefined}
                      onClick={() => setGroupBy(k)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {activity.length ? (
                <div className="far-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activity} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                      <CartesianGrid
                        strokeDasharray={CHART.gridDash}
                        stroke={CHART.gridStroke}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        tick={CHART.tick}
                        tickMargin={CHART.xTickMargin}
                        axisLine={CHART.xAxisLine}
                        tickLine={false}
                        tickFormatter={fmtShort}
                        minTickGap={24}
                      />
                      <YAxis
                        tick={CHART.tick}
                        tickMargin={CHART.yTickMargin}
                        axisLine={false}
                        tickLine={false}
                        width={32}
                        allowDecimals={false}
                      />
                      <Tooltip
                        labelFormatter={(d) => fmtDate(d)}
                        formatter={(v, k) => [fmtNum(v), seriesLabel(k)]}
                        cursor={{ fill: 'var(--border-secondary)' }}
                        contentStyle={{
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 'var(--radius-md)',
                          fontSize: 12,
                        }}
                      />
                      <Legend
                        formatter={(k) => seriesLabel(k)}
                        iconType="square"
                        iconSize={8}
                        wrapperStyle={{ fontSize: 11, paddingTop: 6 }}
                      />
                      {series.map((k) => (
                        <Bar
                          key={k}
                          dataKey={k}
                          stackId="a"
                          fill={groupBy === 'type' ? TYPE_COLOR[k] : SECTOR_COLOR[k]}
                          isAnimationActive={false}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="far-empty">No documents in the current filters.</p>
              )}
              <p className="far-note">
                One bar per Federal Register publication day in the current filters; days with no
                issue (weekends, federal holidays) are not drawn.
                {groupBy === 'sector'
                  ? ' Sector bars count sector tags, so a document in two sectors appears twice.'
                  : ''}
              </p>
            </section>

            <section className="far-card" aria-labelledby="far-exp-h">
              <h2 id="far-exp-h" className="far-card-title">
                Sector exposure
              </h2>
              <p className="far-note" style={{ marginTop: 0 }}>
                <span className="far-mono">{fmtNum(filtered.length)}</span> unique documents carry{' '}
                <span className="far-mono">{fmtNum(exposure.totalTags)}</span> sector tags;{' '}
                <span className="far-mono">{fmtNum(exposure.multi)}</span> belong to more than one
                sector.
              </p>
              <ul className="far-bars">
                {SECTORS.map((s) => (
                  <li key={s.id} className="far-bar-row">
                    <button
                      type="button"
                      className={`far-bar-label${sector === s.id ? ' is-active' : ''}`}
                      data-native-button
                      onClick={() => setSector((cur) => (cur === s.id ? 'all' : s.id))}
                      aria-pressed={sector === s.id}
                    >
                      {s.label}
                    </button>
                    <span className="far-bar-track" aria-hidden="true">
                      <span
                        className="far-bar-fill"
                        style={{
                          width: `${(100 * exposure.tags[s.id]) / exposure.max}%`,
                          background: SECTOR_COLOR[s.id],
                        }}
                      />
                    </span>
                    <span className="far-mono">{fmtNum(exposure.tags[s.id])}</span>
                  </li>
                ))}
              </ul>
              <p className="far-note">
                Each figure counts documents tagged with that sector. Select a sector to filter the
                table.
              </p>
            </section>
          </div>
        </>
      )}

      <section className="far-section far-method" aria-labelledby="far-method-h">
        <h2 id="far-method-h" className="far-section-title">
          Coverage and methodology
        </h2>
        <div className="far-method-grid">
          <p>
            <strong>Source.</strong> The Federal Register, the US government&apos;s daily journal of
            agency rules, proposed rules and notices, through its official public API (no key).
          </p>
          <p>
            <strong>Document types.</strong> Rules (the Rules and Regulations section: final,
            interim final and direct final rules, and corrections; the action line says which),
            proposed rules, and notices. Proposed rules are not in force.
          </p>
          <p>
            <strong>Window.</strong>{' '}
            {data?.since
              ? `Publications from ${fmtDate(data.since)} onward, the last 60 days.`
              : 'The last 60 days of publications.'}{' '}
            {fetched
              ? `Last successful refresh ${fetched}; refreshed at most every 30 minutes.`
              : ''}{' '}
            {data
              ? data.complete
                ? 'Every document the source reported for the tracked agencies in the window is loaded.'
                : 'The source reported more documents than one refresh loads; the window is capped.'
              : ''}
          </p>
          <p>
            <strong>Relevance.</strong> Documents come from a fixed list of financial, health,
            technology, energy and transportation regulators; each agency maps to a sector. A few
            specific phrases in the title or abstract can add a sector. The reason is shown with
            every document. For the SEC, FERC, the Department of Energy, the NRC, the FAA, FMCSA and
            FRA only rules and proposed rules are loaded, as their notices are mostly routine
            filings.
            {excludedAdmin
              ? ` ${fmtNum(excludedAdmin)} administrative notices (paperwork collections, meetings, privacy and advisory committee notices) were left out.`
              : ''}
          </p>
          <p>
            <strong>Limits.</strong> A sector tag says which part of the market a document concerns,
            not that it affects any particular company; no tickers are assigned. This is not a
            complete record of enforcement actions or of individual product approvals, many of which
            are never published in the Federal Register. Summaries are the source&apos;s own
            abstracts.
          </p>
        </div>
      </section>

      <footer className="far-foot">
        <p>
          Source:{' '}
          <a href="https://www.federalregister.gov/" target="_blank" rel="noopener noreferrer">
            Federal Register
          </a>{' '}
          (Office of the Federal Register, National Archives). Each row links to its official
          record.
        </p>
      </footer>
    </div>
  );
}
