import { notFound } from 'next/navigation';
import { fashionReport } from '@/lib/sonar/dev/fashion-visual-fixture';
import VisualClient from './VisualClient';
import '@/app/datasets/ds-canvas.css';
import '@/app/datasets/ds-align.css';
import '@/app/datasets/ds-cards.css';
import '@/app/(dashboard)/layout.css';

/**
 * Sonar visual harness (development only). Renders Sonar research views inside the same
 * shell as the signed-in /sonar page (fullscreen dashboard main, ds-shell--search, the
 * dso-ground and its dotted backdrop), from deterministic fixtures, so the theme, margins
 * and component heights can be measured and screenshotted without a live research run.
 *   ?view=fashion            the fashion supply-chain report (fixture research)
 *   ?view=fashion-inputs     the same question with research down: the three dataset
 *                            metrics (policy uncertainty, Cotton A Index, Brent crude)
 *   ?view=board&case=<key>   a standard or deep research board (lib/sonar/dashboard/fixtures)
 *   ?view=loading            the research loading state
 * 404 in production unless SONAR_DEV_FIXTURES=1.
 */
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sonar visual harness (development)', robots: { index: false } };

export default async function SonarVisualPage(props) {
  const searchParams = await props.searchParams;
  if (process.env.NODE_ENV === 'production' && process.env.SONAR_DEV_FIXTURES !== '1') notFound();
  const view = typeof searchParams?.view === 'string' ? searchParams.view : 'fashion';
  const report =
    view === 'fashion' || view === 'fashion-inputs'
      ? await fashionReport({ research: view === 'fashion' })
      : null;
  return (
    <main className="dashboard-main dashboard-main-content dashboard-main-content--fullscreen">
      <div className="dashboard-container">
        <div className="ds-shell ds-shell--search ds-shell--in-app" data-nav-theme="datasets">
          <VisualClient view={view} report={report} caseKey={searchParams?.case || null} />
        </div>
      </div>
    </main>
  );
}
