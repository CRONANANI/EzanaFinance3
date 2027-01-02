import Link from 'next/link';
import { VisuallyHidden } from '@/components/ds';
import { ArchiveCompare } from '@/components/org/pitches/ArchiveCompare';
import { idsFrom } from '@/lib/org-pitch-archive';

export default function ArchiveComparePage({ searchParams }) {
  const ids = idsFrom(
    Array.isArray(searchParams?.ids) ? searchParams.ids.join(',') : searchParams?.ids,
  );
  return (
    <div className="dashboard-page-inset ez-canvas tcc-page">
      <VisuallyHidden as="h1">Compare pitches</VisuallyHidden>
      <div className="otop__bar">
        <Link href="/org-team-hub/pitch-archive" className="tcc-textbtn opp-action">
          <i className="bi bi-arrow-left" aria-hidden="true" /> Pitch archive
        </Link>
      </div>
      <ArchiveCompare ids={ids} />
    </div>
  );
}
