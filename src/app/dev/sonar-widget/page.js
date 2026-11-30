import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import WidgetClient from './WidgetClient';

/**
 * Sonar side-widget QA page (development only, Nov 30 2026). Renders the catalyst answer from a
 * SYNTHETIC fixture built by the real analysis (lib/sonar/catalysts/analysis.js) inside the
 * Companion's own window styles, at the widget widths, with no network or model calls.
 * 404 in production unless SONAR_DEV_FIXTURES=1.
 */
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sonar widget (development)', robots: { index: false } };

export default function SonarWidgetDevPage() {
  if (process.env.NODE_ENV === 'production' && process.env.SONAR_DEV_FIXTURES !== '1') notFound();
  return (
    <Suspense fallback={null}>
      <WidgetClient />
    </Suspense>
  );
}
