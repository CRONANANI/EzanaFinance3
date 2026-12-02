/**
 * Platform chart theme. Every recharts chart reads its presentation props
 * from here so charts cannot drift. Colors are CSS custom property strings
 * (recharts passes them through to SVG, where var() resolves), so light and
 * dark mode keep working.
 */
export const CHART = {
  tick: { fill: 'var(--text-muted)', fontSize: 11 },
  /* Dec 2 2026: space between the axes and their labels, so the first date and the lowest
     value never crowd each other where the axes meet. Every Recharts axis passes these. */
  xTickMargin: 8,
  yTickMargin: 4,
  gridDash: '3 3',
  gridStroke: 'var(--border-secondary)',
  xAxisLine: { stroke: 'var(--border-primary)' },
  primaryStroke: 'var(--emerald)',
  primaryStrokeWidth: 2,
  secondaryStrokeWidth: 1.5,
  gradientFromOpacity: 0.25,
  gradientToOpacity: 0,
  animationDuration: 400,
  negativeStroke: 'var(--negative)',
  goldStroke: 'var(--gold-champagne)',
  /* A comparison series (an index benchmark): neutral and dotted, so it is
     told apart by dash pattern as well as colour. */
  benchmarkStroke: 'var(--text-secondary)',
  benchmarkDash: '2 4',
};
