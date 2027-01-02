import { SkeletonRegion } from '@/components/ds';
import { OrgPageTopSkeleton } from '@/components/org/shared/OrgPageTop';
import { Skel } from '@/components/org/command-center/parts';
import '@/components/org/command-center/command-center.css';
import '@/styles/home-canvas.css';
import '@/components/org/pitches/pitch-archive.css';

export default function PitchArchiveLoading() {
  return (
    <SkeletonRegion
      label="Loading the pitch archive"
      className="dashboard-page-inset ez-canvas tcc-page"
    >
      <OrgPageTopSkeleton page="pitch-archive" count={5} />
      <div className="opa-body opa-skel">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skel key={i} h={14} />
        ))}
      </div>
    </SkeletonRegion>
  );
}
