'use client';

/**
 * One entity's dossier: name, ticker, value, role, then its records. Used by every figure
 * that opens a dossier, so they all look and close the same way. Where it goes is the
 * figure's decision: under the whole chart for bars, under its own row in a table.
 */
export function EchoDossierPanel({
  id,
  row,
  metric,
  riskLabel = 'Key risk',
  summary = true,
  onClose,
}) {
  if (!row) return null;
  const records = [
    ...(summary && row.keyRisk ? [{ label: riskLabel, text: row.keyRisk }] : []),
    ...(row.dossier || []),
  ];
  return (
    <section className="echo-dossier" id={id} aria-label={`Dossier: ${row.name}`}>
      {summary ? (
        <header className="echo-dossier__head">
          <div>
            <p className="echo-dossier__name">
              {row.name}
              {row.tag ? <span className="echo-dossier__tag">{row.tag}</span> : null}
            </p>
            {row.role ? <p className="echo-dossier__role">{row.role}</p> : null}
          </div>
          <p className="echo-dossier__value">
            <span>{metric}</span>
            {row.anchor}
          </p>
        </header>
      ) : null}
      {records.length ? (
        <dl className="echo-dossier__records">
          {records.map((d) => (
            <div key={d.label}>
              <dt>{d.label}</dt>
              <dd>{d.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {onClose ? (
        <button
          type="button"
          data-native-button
          className="echo-dossier__close"
          onClick={onClose}
          aria-label={`Close the ${row.name} dossier`}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      ) : null}
    </section>
  );
}
