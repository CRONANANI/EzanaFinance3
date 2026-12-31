'use client';

import Link from 'next/link';
import '@/app/(dashboard)/home-dashboard/home-dashboard.css';
import '@/app/(dashboard)/learning-center/learning-center.css';
import { LearningCommunityBadgesPanel } from '@/components/community/LearningCommunityBadgesPanel';
import { VisuallyHidden } from '@/components/ds';

export default function LearningBadgesPage() {
  return (
    <div
      className="dashboard-page-inset db-page lc3-page"
      style={{ paddingTop: 0, paddingBottom: '2rem' }}
    >
      <div style={{ marginBottom: '1rem' }}>
        <Link
          href="/learning-center"
          className="lc3-back"
          style={{ fontSize: '0.8125rem', color: '#10b981', textDecoration: 'none' }}
        >
          ← Back to Learning Center
        </Link>
      </div>
      <VisuallyHidden>
        <h1>Learning badges</h1>
      </VisuallyHidden>
      <LearningCommunityBadgesPanel />
    </div>
  );
}
