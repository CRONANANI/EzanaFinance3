'use client';

import dynamic from 'next/dynamic';
import { resolveFigure } from '@/lib/echo/figures/validate';
import { EchoFigureShell } from './EchoFigureShell';

/**
 * Draws a figure from the registry (lib/echo/figures/registry.js). The figure is validated
 * first; one that fails is drawn as its fallback, or says plainly that it is unavailable.
 * Each chart is its own chunk, rendered on the server and downloaded only by articles that
 * use it. A type with no renderer here is not drawn: scripts/check-echo-editorial.mjs keeps
 * this list and the registry the same.
 */
const chart = (load, name) => dynamic(() => load().then((m) => m[name]));

const RENDERERS = {
  'dossier-bars': chart(() => import('./EchoDossierBars'), 'EchoDossierBars'),
  'dossier-table': chart(() => import('./EchoDossierTable'), 'EchoDossierTable'),
  'glow-line': chart(() => import('./EchoGlowLine'), 'EchoGlowLine'),
  trajectory: chart(() => import('./EchoTrajectory'), 'EchoTrajectory'),
  'multi-axis': chart(() => import('./EchoMultiAxis'), 'EchoMultiAxis'),
  'radial-stack': chart(() => import('./EchoRadialStack'), 'EchoRadialStack'),
  donut: chart(() => import('./EchoDonut'), 'EchoDonut'),
  'variable-pie': chart(() => import('./EchoVariablePie'), 'EchoVariablePie'),
  'sentiment-bar': chart(() => import('./EchoSentiment'), 'EchoSentiment'),
  'market-treemap': chart(() => import('./EchoMarketTreemap'), 'EchoMarketTreemap'),
  'tile-grid': chart(() => import('./EchoTileGrid'), 'EchoTileGrid'),
  'clearing-sankey': chart(() => import('./EchoClearingSankey'), 'EchoClearingSankey'),
  'wall-timeline': chart(() => import('./EchoWallTimeline'), 'EchoWallTimeline'),
  lifelines: chart(() => import('./EchoLifelines'), 'EchoLifelines'),
  'bubble-field': chart(() => import('./EchoBubbleField'), 'EchoBubbleField'),
  'revision-ledger': chart(() => import('./EchoRevisionLedger'), 'EchoRevisionLedger'),
  'adjudication-matrix': chart(() => import('./EchoAdjudicationMatrix'), 'EchoAdjudicationMatrix'),
  radar: chart(() => import('./EchoRadar'), 'EchoRadar'),
  ridgeline: chart(() => import('./EchoRidgeline'), 'EchoRidgeline'),
  'stage-boards': chart(() => import('./EchoStageBoards'), 'EchoStageBoards'),
  'mechanism-wave': chart(() => import('./EchoMechanismWave'), 'EchoMechanismWave'),
  'scenario-chain': chart(() => import('./EchoScenarioChain'), 'EchoScenarioChain'),
  'scrolly-spotlight': chart(() => import('./EchoScrollySpotlight'), 'EchoScrollySpotlight'),
  'network-pie': dynamic(() => import('../ThielNetworkPie')),
  'africa-map': chart(() => import('./EchoLegacyCharts'), 'AfricaInteractiveMap'),
  chart: chart(() => import('./EchoLegacyCharts'), 'ArticleChart'),
};

export function EchoFigureRenderer({ block }) {
  const figure = resolveFigure(block);
  const Chart = figure && RENDERERS[figure.type];
  if (!Chart) {
    return (
      <EchoFigureShell figureLabel={block.figureLabel} source={block.source}>
        <p className="echo-fig-empty">This figure is not available right now.</p>
      </EchoFigureShell>
    );
  }
  return <Chart {...figure} />;
}
