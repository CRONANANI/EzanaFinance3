'use client';

/**
 * The page a stored answer opens on (Jan 2 2027): a past run or a saved answer, with the ground, the margins and
 * the identity of a live one. The layout's full-bleed route rule lists both paths (app/(dashboard)/layout.js); the
 * width and the gutters come from the one shell, components/sonar/sonar-shell.css.
 */
import GlobeBackground from '@/app/datasets/sonar/GlobeBackground';
import '@/app/datasets/sonar/sonar.css';
import '@/app/datasets/sonar/orbital-map.css';
import '../sonar-white.css';
import '../sonar-shell.css';
import './research-workspace.css';

export function StoredAnswerPage({ children }) {
  return (
    <div className="ds-shell ds-shell--search ds-shell--in-app" data-nav-theme="datasets">
      <div className="dso-ground">
        <div className="dso-ground-bg" aria-hidden="true">
          <GlobeBackground />
        </div>
        <div className="sdr-run sonar-theme srw-saved">{children}</div>
      </div>
    </div>
  );
}

export default StoredAnswerPage;
