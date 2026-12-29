/** One number that carries a section: white, with a thin emerald line along the top. */
export function EchoEditorialCallout({ label, value, context }) {
  return (
    <aside className="echo-callout">
      {label && <p className="echo-callout-label">{label}</p>}
      {value && <p className="echo-callout-value">{value}</p>}
      {context && <p className="echo-callout-context">{context}</p>}
    </aside>
  );
}
