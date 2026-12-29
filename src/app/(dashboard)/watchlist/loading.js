import { SkeletonRegion, Skeleton, SkeletonChart, SkeletonTable } from '@/components/ds';

/**
 * Route-segment loading UI for the Watchlist (Dec 27 2026): the header, the list strip, four
 * overview tiles, then the asset beside its monitoring cards, so nothing jumps when the page
 * arrives. No context reads, no fetch.
 */
const row = { display: 'flex', flexWrap: 'wrap', gap: 12 };

export default function WatchlistLoading() {
  return (
    <SkeletonRegion
      label="Loading watchlist…"
      style={{ display: 'grid', gap: 32, padding: '8px 0 48px' }}
    >
      <div style={{ ...row, justifyContent: 'space-between', alignItems: 'end' }}>
        <Skeleton width={280} height={72} />
        <div style={row}>
          <Skeleton width={168} height={40} />
          <Skeleton width={124} height={40} />
        </div>
      </div>
      <div style={row}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={150} height={40} />
        ))}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 24,
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} width="100%" height={110} />
        ))}
      </div>
      <div style={{ ...row, gap: 24, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 24, flex: '2 1 320px', minWidth: 0 }}>
          <SkeletonChart h={380} />
          <SkeletonTable rows={6} cols={4} />
        </div>
        <div style={{ display: 'grid', gap: 24, flex: '1 1 260px', minWidth: 0 }}>
          <Skeleton width="100%" height={220} />
          <Skeleton width="100%" height={220} />
        </div>
      </div>
    </SkeletonRegion>
  );
}
