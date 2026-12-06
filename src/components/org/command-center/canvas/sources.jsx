'use client';

/**
 * Data sources for the Command Center canvas.
 *
 * Every Team Hub page already owns a data hook (useCommandCenterData,
 * useFundAnalyticsData, useAssignmentsData, useOrgChartData). The canvas runs
 * a page's hook only while at least one card from that page is placed, so an
 * empty Command Center makes no requests and a member who only placed Fund
 * Analytics cards only loads Fund Analytics data.
 *
 * Each hook keeps its own permission handling: the server scopes every
 * response to the member's role, and a forbidden resource arrives as
 * { status: 'forbidden' } for the card to explain.
 */
import { createContext, useContext, useEffect, useMemo } from 'react';
import { useCommandCenterData } from '../useCommandCenterData';
import { useFundAnalyticsData } from '@/components/org/fund-analytics/useFundAnalyticsData';
import { useAssignmentsData } from '@/components/org/assignments/useAssignmentsData';
import { useOrgChartData } from '@/components/org/org-chart/useOrgChartData';

const SourcesContext = createContext({});

/** The active sources (those a placed card needs), keyed by name. */
export function useSources() {
  const all = useContext(SourcesContext);
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v?.active));
}

/** One source's data, or null when no placed card needs it. */
export function useSource(name) {
  const src = useContext(SourcesContext)[name];
  return src?.active ? src : null;
}

function Provide({ name, value, children }) {
  const parent = useContext(SourcesContext);
  const merged = useMemo(() => ({ ...parent, [name]: value }), [parent, name, value]);
  return <SourcesContext.Provider value={merged}>{children}</SourcesContext.Provider>;
}

/* The canvas has one Sample content switch for every mounted source. */
function useSyncSample(data, showSample) {
  const set = data.setShowSample;
  useEffect(() => {
    set?.(showSample);
  }, [set, showSample]);
}

function CommandCenterSource({ enabled, wantHealth, showSample, children }) {
  const data = useCommandCenterData({ enabled, wantHealth });
  useSyncSample(data, showSample);
  return (
    <Provide name="cc" value={{ ...data, active: enabled }}>
      {children}
    </Provide>
  );
}

function FundSource({ enabled, wantHealth, sampleViewer, showSample, children }) {
  const data = useFundAnalyticsData({ enabled, initialData: null, sampleViewer, wantHealth });
  useSyncSample(data, showSample);
  return (
    <Provide name="fund" value={{ ...data, active: enabled }}>
      {children}
    </Provide>
  );
}

function AssignmentsSource({ enabled, sampleViewer, showSample, children }) {
  const data = useAssignmentsData({ enabled, initialData: null, sampleViewer });
  useSyncSample(data, showSample);
  return (
    <Provide name="assignments" value={{ ...data, active: enabled }}>
      {children}
    </Provide>
  );
}

function ChartSource({ enabled, sampleViewer, showSample, children }) {
  const data = useOrgChartData({ enabled, initialData: null, sampleViewer });
  useSyncSample(data, showSample);
  return (
    <Provide name="chart" value={{ ...data, active: enabled }}>
      {children}
    </Provide>
  );
}

/**
 * All four sources are always mounted, in a fixed order, so the tree never
 * changes shape when a card is added. A source whose page has no placed card
 * is disabled, and a disabled hook makes no request.
 */
export function CanvasSources({ needed, enabled, wantHealth, sampleViewer, showSample, children }) {
  const on = (k) => Boolean(enabled && needed.has(k));
  return (
    <CommandCenterSource enabled={on('cc')} wantHealth={wantHealth} showSample={showSample}>
      <FundSource
        enabled={on('fund')}
        wantHealth={wantHealth}
        sampleViewer={sampleViewer}
        showSample={showSample}
      >
        <AssignmentsSource
          enabled={on('assignments')}
          sampleViewer={sampleViewer}
          showSample={showSample}
        >
          <ChartSource enabled={on('chart')} sampleViewer={sampleViewer} showSample={showSample}>
            {children}
          </ChartSource>
        </AssignmentsSource>
      </FundSource>
    </CommandCenterSource>
  );
}
