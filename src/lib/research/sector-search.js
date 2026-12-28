/**
 * Sector search for the US Equities Sector view (Dec 28 2026). It searches the eleven sectors
 * already on the heatmap: display name, data-source name, Select Sector SPDR ETF and common
 * other names. No request is made.
 */
import { HEATMAP_SECTOR_ETFS } from './heatmap-universe.js';
import { CANONICAL_TO_DISPLAY } from '../fmp/sector-performance.js';

const ALIASES = {
  Technology: ['information technology', 'tech', 'it', 'software', 'semiconductors'],
  'Financial Services': ['financials', 'finance', 'banks', 'banking', 'insurance'],
  Healthcare: ['health care', 'health', 'pharma', 'pharmaceuticals', 'biotech'],
  'Consumer Cyclical': ['consumer discretionary', 'discretionary', 'retail', 'autos'],
  'Consumer Defensive': ['consumer staples', 'staples', 'food and beverage'],
  'Communication Services': ['communications', 'comms', 'telecom', 'media'],
  Industrials: ['industrial', 'aerospace', 'defense', 'transportation'],
  Energy: ['oil', 'gas', 'oil and gas'],
  Utilities: ['utility', 'power', 'electric'],
  'Real Estate': ['reit', 'reits', 'property'],
  'Basic Materials': ['materials', 'mining', 'metals', 'chemicals'],
};

export const SECTORS = Object.entries(HEATMAP_SECTOR_ETFS).map(([sector, etf]) => ({
  sector,
  etf,
  name: CANONICAL_TO_DISPLAY[sector] || sector,
  terms: [...new Set([sector.toLowerCase(), ...(ALIASES[sector] || [])])],
}));

/** Best matches first: exact name or ETF, then a start, then a part of the name or an alias. */
export function searchSectors(query) {
  const q = String(query || '')
    .trim()
    .toLowerCase();
  if (!q) return [];
  const score = (s) => {
    const name = s.name.toLowerCase();
    const etf = s.etf.toLowerCase();
    if (name === q || etf === q) return 0;
    if (s.terms.includes(q)) return 1;
    if (name.startsWith(q) || etf.startsWith(q)) return 2;
    /* A two-letter query is too short to look inside other names. */
    if (q.length < 3) return null;
    if (s.terms.some((t) => t.startsWith(q))) return 3;
    return name.includes(q) || s.terms.some((t) => t.includes(q)) ? 4 : null;
  };
  return SECTORS.map((s) => ({ s, n: score(s) }))
    .filter((x) => x.n != null)
    .sort((a, b) => a.n - b.n || a.s.name.localeCompare(b.s.name))
    .map((x) => x.s);
}
