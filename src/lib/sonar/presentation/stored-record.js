/**
 * Reading a stored dashboard (presentation/stored-dashboard.js writes it). Kept apart so the
 * history and widget code that only reopens an answer loads none of the code that builds one.
 */
import { COMPONENT_TYPES } from './answer-dashboard.js';

export const STORED_SCHEMA = 1;

const known = (c) => c && typeof c === 'object' && c.id && COMPONENT_TYPES.includes(c.type);
/** A stored record as the renderer can use it, or null. An unknown component costs only itself. */
export function readStoredDashboard(raw) {
  if (!raw || typeof raw !== 'object' || raw.schema !== STORED_SCHEMA) return null;
  const d = raw.dashboard;
  if (!d || typeof d !== 'object') return null;
  return {
    ...raw,
    dashboard: {
      ...d,
      primary: known(d.primary) ? d.primary : null,
      kpis: known(d.kpis) && Array.isArray(d.kpis.items) && d.kpis.items.length ? d.kpis : null,
      secondary: (Array.isArray(d.secondary) ? d.secondary : []).filter(known),
      library: Array.isArray(d.library) ? d.library : [],
      beside: Array.isArray(d.beside) ? d.beside : [],
      notDrawn: Array.isArray(d.notDrawn) ? d.notDrawn : [],
    },
    catalysts: raw.catalysts?.status === 'ok' ? raw.catalysts : null,
  };
}
