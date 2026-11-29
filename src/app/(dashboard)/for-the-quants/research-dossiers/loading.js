import { SkeletonTable } from '@/components/ds';

/** Shown while the research dossiers load: the shape of the page, no spinner. */
export default function Loading() {
  return (
    <div className="qlx-skeleton" aria-busy="true" aria-label="Loading">
      <SkeletonTable rows={5} />
    </div>
  );
}
