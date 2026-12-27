'use client';

/**
 * SonarCompanionLauncher (Nov 28 2026; the Walia ibex since Dec 27 2026): the ibex face that
 * opens Sonar Companion. The mark itself is the button, with no disc or outline behind it.
 * Tiny and always mounted; the window itself is a separate lazy chunk. It sits above the
 * mobile tab bar and the safe area, on the side the reader chose, and shows a quiet dot while
 * a research run continues in the background. Opening it never sends a request.
 */
import { useSonarCompanion } from './SonarCompanionContext';
import { SonarMark } from './SonarMark';
import { trackSonar } from './track';

export function SonarCompanionLauncher() {
  const c = useSonarCompanion();
  if (!c) return null;
  const { ui, prefs, streaming } = c;
  if (ui.open) return null;
  return (
    <button
      type="button"
      id="scc-launcher"
      data-native-button=""
      className={`scc-launcher${prefs.side === 'left' ? ' is-left' : ''}`}
      aria-label={streaming ? 'Open Ezana Sonar, research in progress' : 'Open Ezana Sonar'}
      aria-keyshortcuts="Alt+S"
      aria-haspopup="dialog"
      aria-expanded="false"
      onClick={() => {
        trackSonar('sonar_launcher_click', { page: c.ctx?.pageType || 'other' });
        c.open(prefs.openMode);
      }}
    >
      <SonarMark className="scc-launcher-mark" />
      {streaming ? <span className="scc-launcher-dot" aria-hidden="true" /> : null}
    </button>
  );
}

export default SonarCompanionLauncher;
