'use client';

/**
 * DossierDocumentViewer: opens one deliverable without closing the folder.
 *
 * Previews only what the browser can render honestly from the short-lived
 * signed URL: PDFs (native viewer), images, and CSV (first rows as text).
 * Office files and notebooks get their metadata and a download, with a plain
 * "preview unavailable" line, because nothing in this app converts them.
 * Linked notes and Sonar reports open their own pages. Linked Quant Lab runs
 * show the facts frozen when they were attached, with missing fields listed.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Modal } from '@/components/ds';
import {
  PROVENANCE_FIELDS,
  deliverableTypeOf,
  fmtBytes,
  fmtProvenanceValue,
  fmtShortDate,
  missingProvenance,
} from '@/lib/org-dossiers-model';

function parseCsv(text, maxRows = 40) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(0, maxRows + 1);
  return lines.map((line) => {
    const out = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else quoted = !quoted;
      } else if (ch === ',' && !quoted) {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out.slice(0, 20);
  });
}

function CsvPreview({ url }) {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('fetch'))))
      .then((t) => alive && setRows(parseCsv(t.slice(0, 200000))))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [url]);
  if (failed)
    return (
      <p className="dsr-state">The table preview could not be loaded. Download the file instead.</p>
    );
  if (!rows) return <p className="dsr-state">Loading the first rows</p>;
  if (!rows.length) return <p className="dsr-state">The file has no rows.</p>;
  const [head, ...body] = rows;
  return (
    <div className="dsr-csv">
      <table className="dsr-table dsr-table--csv">
        <caption className="dsr-sr">First rows of the file</caption>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="dsr-mono">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="dsr-note">First {body.length} rows, as stored. Nothing is calculated here.</p>
    </div>
  );
}

export function ProvenancePanel({ provenance, latestVersion }) {
  const p = provenance || {};
  const missing = missingProvenance(p);
  const stale =
    p.strategy_version != null && latestVersion != null && latestVersion > p.strategy_version;
  const metrics = p.metrics && typeof p.metrics === 'object' ? Object.entries(p.metrics) : [];
  return (
    <div className="dsr-prov">
      {stale ? (
        <p className="dsr-flag" role="status">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />
          The strategy is now at version {latestVersion}. This result was frozen from version{' '}
          {p.strategy_version}; it was not updated.
        </p>
      ) : null}
      <dl className="dsr-pairs">
        {PROVENANCE_FIELDS.map(([k, label]) => {
          if (k === 'run_id' && p.kind === 'strategy_version') return null;
          const v = fmtProvenanceValue(p[k]);
          return (
            <div key={k} className="dsr-pair">
              <dt>{label}</dt>
              <dd className={v ? 'dsr-mono' : 'dsr-na'}>{v || 'Not recorded'}</dd>
            </div>
          );
        })}
      </dl>
      {metrics.length ? (
        <>
          <p className="dsr-h3">Stored run metrics</p>
          <dl className="dsr-pairs">
            {metrics.slice(0, 16).map(([k, v]) => (
              <div key={k} className="dsr-pair">
                <dt>{k.replace(/_/g, ' ')}</dt>
                <dd className="dsr-mono">{fmtProvenanceValue(v) ?? 'Not recorded'}</dd>
              </div>
            ))}
          </dl>
          <p className="dsr-note">
            Copied exactly from the saved run when it was attached. A backtest is in-sample evidence
            unless the run itself says otherwise; a dossier does not validate a strategy.
          </p>
        </>
      ) : null}
      {missing.length ? (
        <p className="dsr-note">Not recorded by the run: {missing.join(', ')}.</p>
      ) : null}
      {p.captured_at ? <p className="dsr-note">Frozen {fmtShortDate(p.captured_at)}.</p> : null}
    </div>
  );
}

export function DossierDocumentViewer({
  open,
  onClose,
  deliverable,
  loadFile,
  latestStrategyVersion,
}) {
  const [state, setState] = useState({ status: 'idle' });

  useEffect(() => {
    if (!open || !deliverable) return undefined;
    let alive = true;
    setState({ status: 'loading' });
    loadFile(deliverable.id).then((res) => {
      if (!alive) return;
      setState(
        res.ok ? { status: 'ready', data: res.data } : { status: 'error', error: res.error },
      );
    });
    return () => {
      alive = false;
    };
  }, [open, deliverable, loadFile]);

  if (!open || !deliverable) return null;
  const type = deliverableTypeOf(deliverable.deliverable_type);
  const d = state.data;
  const preview = d?.format?.preview;

  const footer =
    d?.kind === 'file' ? (
      <a
        className="dsr-btn dsr-btn--primary"
        href={d.downloadUrl}
        rel="noopener noreferrer"
        download={d.sample ? d.filename : undefined}
      >
        <i className="bi bi-download" aria-hidden="true" />
        Download
      </a>
    ) : d?.href ? (
      <Link className="dsr-btn dsr-btn--primary" href={d.href}>
        <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
        {d.kind === 'quant' ? 'Open in Quant Lab' : 'Open'}
      </Link>
    ) : null;

  return (
    <Modal open={open} onClose={onClose} title={deliverable.title} size="lg" footer={footer}>
      <div className="dsr-viewer">
        <p className="dsr-viewer__meta">
          <span>{type.label}</span>
          <span className="dsr-mono">{deliverable.format?.label}</span>
          {deliverable.version ? (
            <span className="dsr-mono">v{d?.version || deliverable.version}</span>
          ) : null}
          {fmtBytes(deliverable.file_size) ? <span>{fmtBytes(deliverable.file_size)}</span> : null}
          <span>Updated {fmtShortDate(deliverable.updated_at)}</span>
          {deliverable.contributorName ? <span>{deliverable.contributorName}</span> : null}
        </p>
        {deliverable.description ? (
          <p className="dsr-viewer__desc">{deliverable.description}</p>
        ) : null}

        {state.status === 'loading' ? (
          <p className="dsr-state" role="status">
            Opening the document
          </p>
        ) : state.status === 'error' ? (
          <p className="dsr-state dsr-state--error" role="alert">
            <i className="bi bi-exclamation-circle" aria-hidden="true" />
            <span>{state.error || 'The document could not be opened.'}</span>
          </p>
        ) : d?.kind === 'quant' ? (
          <ProvenancePanel provenance={d.provenance} latestVersion={latestStrategyVersion} />
        ) : d?.kind === 'note' || d?.kind === 'sonar' ? (
          <p className="dsr-state">
            This deliverable is a {d.kind === 'note' ? 'Research Library document' : 'Sonar report'}
            . It opens on its own page with its versions and comments.
          </p>
        ) : preview === 'pdf' ? (
          <iframe
            className="dsr-frame"
            title={`Preview of ${deliverable.title}`}
            src={`${d.url}#view=FitH`}
          />
        ) : preview === 'image' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="dsr-img" src={d.url} alt={deliverable.title} />
        ) : preview === 'csv' ? (
          <CsvPreview url={d.url} />
        ) : (
          <p className="dsr-state">
            A preview is not available for {d?.format?.label || 'this'} files here. Download it to
            open it in its own application.
          </p>
        )}
        {d?.kind === 'file' ? (
          <p className="dsr-note">
            The download link expires in {Math.round((d.expiresIn || 300) / 60)} minutes.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export default DossierDocumentViewer;
