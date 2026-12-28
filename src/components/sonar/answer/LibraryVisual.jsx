'use client';

/** A research library card (heatmap, table, candles) inside the widget. Its own chunk. */
import { planPresentation } from '@/lib/sonar/presentation/planner';
import { SonarAdaptiveVisual } from '@/components/sonar/layout/SonarAdaptiveVisual';

export default function LibraryVisual({ c }) {
  const plan = planPresentation(c.visuals || [], { depth: 'standard' });
  return (plan?.items || [])
    .filter((i) => i.componentId)
    .map((item) => <SonarAdaptiveVisual key={item.id} item={item} />);
}
