'use client';

/**
 * DossierBrowser: discovery for Research Dossiers.
 *
 * A text-only view switch, a borderless search pill and a few filters, then
 * a small row of featured dossiers drawn as STATIC folder thumbnails (no
 * animation loop), then a compact table of everything else. The interactive
 * folder is mounted only in the workspace of the one dossier that is opened.
 *
 * Shared by the Research Library (mode="org") and Quant Lab (mode="quant");
 * the views and filters differ, the data contract does not. Every row came
 * through the server's read check; relevance only orders them.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ASSET_CLASSES,
  DOSSIER_TYPES,
  LIBRARY_VIEWS,
  QUANT_CATEGORIES,
  STATUSES,
  dossierTypeOf,
  fmtShortDate,
  quantCategoryOf,
} from '@/lib/org-dossiers-model';
import { DossierCoverThumb } from '@/components/ui/research-dossier-cover';
import { Completeness, DossierStatus, RelevanceLine, coverFor } from './DossierParts';
import './dossiers.css';
import '@/components/ui/research-dossier-folder.css';

const QUANT_VIEWS = [
  { key: 'relevant', label: 'For You', params: { view: 'relevant' } },
  { key: 'mine', label: 'My Dossiers', params: { view: 'mine' } },
  {
    key: 'strategy',
    label: 'Strategy Research',
    params: { view: 'all', category: 'strategy_research' },
  },
  {
    key: 'backtest',
    label: 'Backtest Reports',
    params: { view: 'all', category: 'backtest_report' },
  },
  { key: 'factor', label: 'Factor Research', params: { view: 'all', category: 'factor_research' } },
  { key: 'risk', label: 'Risk Studies', params: { view: 'all', category: 'risk_study' } },
  { key: 'shared', label: 'Shared With Me', params: { view: 'shared' }, org: true },
  { key: 'org', label: 'Organization Research', params: { view: 'all', scope: 'org' }, org: true },
  { key: 'archived', label: 'Archived', params: { view: 'archived' } },
];

const ORG_VIEWS = LIBRARY_VIEWS.map((v) => ({ ...v, params: { view: v.key } }));

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function DossierBrowser({
  api,
  mode = 'org',
  hasOrg = true,
  onOpen,
  onCreate,
  canCreate = true,
  reloadKey = 0,
  initialView,
}) {
  const views = useMemo(
    () => (mode === 'quant' ? QUANT_VIEWS.filter((v) => !v.org || hasOrg) : ORG_VIEWS),
    [mode, hasOrg],
  );
  const [view, setView] = useState(
    views.some((v) => v.key === initialView) ? initialView : views[0].key,
  );
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim());
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [asset, setAsset] = useState('');
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  const params = useMemo(() => {
    const v = views.find((x) => x.key === view) || views[0];
    const p = { ...v.params, limit: '200' };
    if (dq) p.q = dq;
    if (type) p[mode === 'quant' ? 'category' : 'type'] = type;
    if (status) p.status = status;
    if (asset && mode === 'quant') p.asset = asset;
    return p;
  }, [views, view, dq, type, status, asset, mode]);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    api.list(params).then((res) => {
      if (!alive) return;
      if (res.ok) setState({ status: 'ready', data: res.data, error: null });
      else
        setState({
          status: res.status === 403 ? 'forbidden' : 'error',
          data: null,
          error: res.error,
        });
    });
    return () => {
      alive = false;
    };
  }, [api, params, reloadKey, attempt]);

  const rows = useMemo(() => state.data?.dossiers || [], [state.data]);
  const featured = rows.slice(0, 3);
  const rest = rows.slice(3);
  const fallback = Boolean(state.data?.fallback) && view === 'relevant';
  const filtered = Boolean(dq || type || status || asset);
  const clear = useCallback(() => {
    setQ('');
    setType('');
    setStatus('');
    setAsset('');
  }, []);

  const typeOptions =
    mode === 'quant'
      ? QUANT_CATEGORIES.map((c) => [c.key, c.label])
      : DOSSIER_TYPES.map((t) => [t.key, t.label]);

  return (
    <section className="dsr-browser" aria-labelledby="dsr-browser-title">
      <h2 id="dsr-browser-title" className="dsr-sr">
        {mode === 'quant' ? 'Quant research dossiers' : 'Research dossiers'}
      </h2>

      <div className="dsr-toolbar">
        <div className="dsr-tabs" role="tablist" aria-label="Dossier views">
          {views.map((v) => (
            <button
              key={v.key}
              type="button"
              role="tab"
              aria-selected={view === v.key}
              className={`dsr-tab${view === v.key ? ' is-on' : ''}`}
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          ))}
        </div>
        {canCreate && onCreate ? (
          <button type="button" className="dsr-btn dsr-btn--primary" onClick={onCreate}>
            <i className="bi bi-folder-plus" aria-hidden="true" />
            New dossier
          </button>
        ) : null}
      </div>

      <div className="dsr-filters">
        <label className="dsr-search">
          <i className="bi bi-search" aria-hidden="true" />
          <span className="dsr-sr">Search dossiers</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              mode === 'quant'
                ? 'Search strategies, methods, tickers, deliverables'
                : 'Search titles, companies, tickers, deliverables'
            }
          />
        </label>
        <label className="dsr-filter">
          <span className="dsr-sr">{mode === 'quant' ? 'Research category' : 'Dossier type'}</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{mode === 'quant' ? 'All categories' : 'All types'}</option>
            {typeOptions.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="dsr-filter">
          <span className="dsr-sr">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        {mode === 'quant' ? (
          <label className="dsr-filter">
            <span className="dsr-sr">Asset class</span>
            <select value={asset} onChange={(e) => setAsset(e.target.value)}>
              <option value="">All asset classes</option>
              {ASSET_CLASSES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {filtered ? (
          <button type="button" className="dsr-btn" onClick={clear}>
            Clear
          </button>
        ) : null}
      </div>

      {state.status === 'loading' && !state.data ? (
        <div className="dsr-featured" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="dsr-skel dsr-skel--thumb" />
          ))}
        </div>
      ) : state.status === 'forbidden' ? (
        <p className="dsr-state" role="status">
          {state.error || 'You do not have access to these dossiers.'}
        </p>
      ) : state.status === 'error' ? (
        <p className="dsr-state dsr-state--error" role="alert">
          <i className="bi bi-exclamation-circle" aria-hidden="true" />
          <span>Dossiers could not be loaded.</span>
          <button
            type="button"
            className="dsr-btn dsr-btn--accent"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry
          </button>
        </p>
      ) : rows.length === 0 ? (
        <p className="dsr-state" role="status">
          <span>
            {filtered
              ? 'No dossier matches this search.'
              : mode === 'quant'
                ? 'No quant research dossiers yet. Start one from a strategy or a finished backtest.'
                : 'No dossiers in this view yet.'}
          </span>
          {filtered ? (
            <button type="button" className="dsr-btn dsr-btn--accent" onClick={clear}>
              Clear search
            </button>
          ) : canCreate && onCreate ? (
            <button type="button" className="dsr-btn dsr-btn--accent" onClick={onCreate}>
              Create a dossier
            </button>
          ) : null}
        </p>
      ) : (
        <>
          {fallback ? (
            <p className="dsr-note">
              Nothing is tied to your desk, coverage or assignments yet, so these are the most
              recently updated dossiers you can open.
            </p>
          ) : null}
          <ul className="dsr-featured" aria-label="Featured dossiers">
            {featured.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className="dsr-feature"
                  onClick={() => onOpen(d.id)}
                  aria-label={`Open dossier ${d.title}`}
                >
                  <DossierCoverThumb cover={coverFor(d, d.deliverables, d.restrictedCount, 300)} />
                </button>
                <div className="dsr-feature__meta">
                  <RelevanceLine relevance={d.relevance} fallback={fallback} />
                  <span className="dsr-feature__sub">
                    {d.scope === 'personal'
                      ? 'Personal'
                      : d.desk || dossierTypeOf(d.dossier_type).label}
                    {' · '}
                    {fmtShortDate(d.updated_at)}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {rest.length > 0 ? (
            <div className="dsr-tablewrap">
              <table className="dsr-table">
                <caption className="dsr-sr">More dossiers</caption>
                <thead>
                  <tr>
                    <th scope="col">Dossier</th>
                    <th scope="col">{mode === 'quant' ? 'Category' : 'Desk'}</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="dsr-num">
                      Items
                    </th>
                    <th scope="col">Required</th>
                    <th scope="col">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {rest.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <button type="button" className="dsr-rowlink" onClick={() => onOpen(d.id)}>
                          {d.title}
                        </button>
                        <RelevanceLine relevance={d.relevance} max={1} />
                      </td>
                      <td className="dsr-dim">
                        {mode === 'quant'
                          ? `${quantCategoryOf(d.quant_category)?.label || 'Uncategorized'}${d.scope === 'personal' ? ' · Personal' : ''}`
                          : d.desk || 'No desk'}
                      </td>
                      <td>
                        <DossierStatus status={d.status} />
                      </td>
                      <td className="dsr-num dsr-mono">{d.completeness?.deliverableCount ?? 0}</td>
                      <td>
                        <Completeness completeness={d.completeness} compact />
                      </td>
                      <td className="dsr-dim dsr-mono">{fmtShortDate(d.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {state.data?.total > rows.length ? (
            <p className="dsr-note">
              Showing {rows.length} of {state.data.total}. Narrow the search to see the rest.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

export default DossierBrowser;
