'use client';

/**
 * ValuationPartCard (Sonar 6.7 refinement, Nov 29 2026): one part of the 6.6 valuation
 * workbench as its own dashboard card. Every part reads the same WorkbenchProvider state (the
 * board wraps the grid in it), so all valuation cards show one model: an assumption edit in
 * the assumptions card moves the summary, forecast, scenarios, sensitivity and drivers cards
 * together, with no request and no model call. The context card holds the v2 cards that have
 * no 6.6 equivalent (conclusion, own-multiples history, ratio peers, P/E range).
 */
import { VALUATION_PARTS } from '@/lib/sonar/dashboard/valuation-parts';
import {
  CapexCashFlow,
  CashFlowTrend,
  EquityBridge,
  ScenarioTiles,
  TerminalValue,
  ValuationEditor,
  ValuationKpis,
  WorkbenchChange,
  WorkbenchNotes,
  WorkbenchPart,
} from '@/components/sonar/valuation/ModellingWorkbench';
import { ValuationContextCard } from '@/components/sonar/valuation/ValuationSection';
import '@/components/sonar/valuation/valuation.css';

export function ValuationPartCard({ type, model, drivers = false }) {
  const def = VALUATION_PARTS[type];
  if (!def) return null;
  /* Nov 29 2026: the approved layout's primitives, all on the shared live state. */
  const PRIMITIVE = {
    valuation_cashflow: <CashFlowTrend cashFlow={model?.history?.cashFlowHistory || []} />,
    valuation_editor: <ValuationEditor cashFlow={model?.history?.cashFlowHistory || []} />,
    valuation_scenario_tiles: <ScenarioTiles />,
    valuation_bridge: <EquityBridge />,
    valuation_terminal: <TerminalValue />,
  };
  if (PRIMITIVE[type])
    return (
      <div className="vsn-section vsn-dash-cell" data-part={type}>
        {PRIMITIVE[type]}
        {type === 'valuation_editor' && !drivers ? <WorkbenchChange /> : null}
      </div>
    );
  if (type === 'valuation_kpis')
    return (
      <div className="vsn-section vsn-dash-cell" data-part={type}>
        <ValuationKpis />
      </div>
    );
  if (type === 'valuation_capex')
    return (
      <div className="vsn-section vsn-dash-cell" data-part={type}>
        <CapexCashFlow
          history={model?.history?.capexHistory || []}
          cashFlow={model?.history?.cashFlowHistory || []}
        />
      </div>
    );
  if (type === 'valuation_context')
    return (
      <div className="vsn-section vsn-dash-cell" data-part={type}>
        <ValuationContextCard model={model} omitConclusion />
      </div>
    );
  return (
    <div className="vsn-section vsn-dash-cell" data-part={type}>
      {type === 'valuation_summary' ? <WorkbenchNotes /> : null}
      {def.parts.map((p) => (
        <WorkbenchPart key={p} part={p} />
      ))}
      {type === 'valuation_assumptions' && !drivers ? <WorkbenchChange /> : null}
    </div>
  );
}

export default ValuationPartCard;
