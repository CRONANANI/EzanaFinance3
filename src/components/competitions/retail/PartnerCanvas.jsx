import '@/styles/hosted-competitions.css';
import '@/styles/home-canvas.css';

/** Flat canvas wrapper for the partner hosting pages (gold accent). */
export function PartnerCanvas({ children }) {
  return <div className="ez-canvas hc-page hc-partner">{children}</div>;
}
