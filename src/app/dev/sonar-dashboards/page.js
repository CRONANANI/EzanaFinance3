import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import DashboardsClient from './DashboardsClient';

/**
 * Sonar 6.7 dashboard QA page (development only). Renders the eight acceptance fixtures
 * (lib/sonar/dashboard/fixtures.js) through the real ResearchBoard, with no network calls and
 * no model calls, so the composed dashboards can be inspected and screenshotted.
 * 404 in production unless SONAR_DEV_FIXTURES=1.
 */
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sonar 6.7 dashboards (development)', robots: { index: false } };

export default function SonarDashboardsDevPage() {
  if (process.env.NODE_ENV === 'production' && process.env.SONAR_DEV_FIXTURES !== '1') notFound();
  return (
    <Suspense fallback={null}>
      <DashboardsClient />
    </Suspense>
  );
}
