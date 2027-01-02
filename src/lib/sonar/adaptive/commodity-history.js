/**
 * The history of a market around past events, as sections of an adaptive report (Jan 2 2027).
 *
 * For a reader whose page runs the adaptive path. The studies are the ones research uses (commodity/studies.js),
 * so a figure here and a figure there are the same figure. No model is called and no event is confirmed.
 *
 * withoutEvent() is for a question about one event whose effects could not be confirmed in time. What was read
 * is shown with what it is, and only the effect itself is said to be missing. Pure.
 */
import { sourceBook } from './kit';
import { shockStudies } from '../commodity/studies.js';
import { COMMODITY_SOURCE } from '../commodity/universe.js';
import { checkStudy } from '../scenario/figures.js';

const list = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);

/** @returns {{ built, sources, thread }|null} null when no price answered */
export function historyReport({ ask, read, now, question, related = [] }) {
  const studies = shockStudies({ ask, ...read, now }).filter(
    (s) => s.status !== 'none' && !checkStudy(s).length,
  );
  const of = (id) => studies.find((s) => s.id === id) || null;
  const lines = of('shock_lines');
  const markets = of('shock_commodities');
  const together = of('shock_correlation');
  const table = of('shock_history') || of('shock_older');
  const main = [lines, markets, together, table].find((s) => s?.says) || table;
  if (!main) return null;
  const figures = of('shock_figures');
  const book = sourceBook();
  const prices = book.add({
    key: 'ezana:commodity-prices',
    title: COMMODITY_SOURCE,
    publisher: 'World Bank',
    kind: 'dataset',
  });
  const cites = [prices];
  const built = {
    lead: {
      headline: lines?.says || main.says || main.title,
      text:
        [markets, together]
          .map((s) => s?.says)
          .filter(Boolean)
          .join(' ') || main.method,
      kicker: 'Prices around past events',
      computed: true,
      cites,
    },
    kpi_strip: {
      items: list(figures?.facts).map((f) => ({
        label: f.label,
        value: f.text,
        kind: 'Observed',
        note: f.sub,
        cites,
      })),
    },
  };
  if (lines)
    built.market_comparison = {
      title: lines.title,
      chart: {
        kind: 'line',
        categories: lines.lines.lines[0].points.map((p) => p.x),
        series: lines.lines.lines.map((l) => ({
          name: l.label,
          values: l.points.map((p) => p.y),
        })),
        cites,
        note: `${lines.lines.unit}. ${lines.limits[1]}`,
      },
      comparison: null,
    };
  if (table)
    built.data_table = {
      title: table.title,
      note: table.table.unit,
      cites,
      columns: [
        { key: 'case', label: table.table.corner },
        ...table.table.columns.map((c) => ({ key: c.id, label: c.label, num: true })),
      ],
      rows: table.table.rows.map((r) => ({
        cells: Object.fromEntries([
          ['case', r.label],
          ...table.table.columns.map((c, i) => [c.id, r.cells[i].text]),
        ]),
      })),
    };
  built.limitations = {
    items: [...new Set([lines, markets, together, table].flatMap((s) => list(s?.limits)))].slice(
      0,
      8,
    ),
  };
  built.followups = { placeholder: 'Ask a follow-up…', related };
  built._order = ['kpi_strip', 'market_comparison', 'data_table'];
  return {
    built,
    sources: book.list,
    thread: { question, headline: built.lead.headline, summary: built.lead.text },
  };
}

/**
 * @param {{ aligned: object|null, year: string, related: string[] }} q  `aligned`: Brent and WTI daily closes on
 *   the same days, which were read whatever the search found
 */
export function withoutEvent({ aligned, year, related }) {
  const book = sourceBook();
  const src = book.add({
    key: 'ezana:oil-daily',
    title: 'Brent and WTI daily closes',
    publisher: 'Market data feed',
    date: aligned.to,
    kind: 'dataset',
  });
  const moved = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
  return {
    built: {
      lead: {
        headline: `Brent is ${moved(aligned.changeA)} and US crude ${moved(aligned.changeB)} since the start of ${year}`,
        text: 'These are market prices. No dated official figure for what this event did to the economy was found in time, so its effect is not stated here. Prices also moved for other reasons.',
        computed: true,
        cites: [src],
      },
      market_comparison: {
        title: 'Oil prices this year',
        chart: {
          kind: 'line',
          format: 'dollars',
          categories: aligned.rows.map((r) => r.d),
          series: [
            { name: 'Brent', values: aligned.rows.map((r) => r.a) },
            { name: 'WTI', values: aligned.rows.map((r) => r.b) },
          ],
          cites: [src],
          note: `Daily closes from ${aligned.from} to ${aligned.to}, on the days both traded.`,
        },
        comparison: null,
      },
      limitations: {
        items: [
          'The search for official figures on this event found nothing that could be dated and linked. The prices above do not depend on it.',
        ],
      },
      followups: { placeholder: 'Ask a follow-up…', related },
      _order: ['market_comparison'],
    },
    sources: book.list,
  };
}
