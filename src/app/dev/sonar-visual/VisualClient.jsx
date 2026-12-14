'use client';

import { useMemo } from 'react';
import GlobeBackground from '@/app/datasets/sonar/GlobeBackground';
import SonarAdaptiveReport from '@/components/sonar/adaptive/SonarAdaptiveReport';
import ResearchBoard from '@/components/sonar/research/ResearchBoard';
import CompositionReport from '@/components/sonar/research/CompositionReport';
import SonarLoadingState from '@/components/sonar/loading/SonarLoadingState';
import { DASHBOARD_FIXTURES, fixtureByKey } from '@/lib/sonar/dashboard/fixtures';
import '@/app/datasets/sonar/sonar.css';
import '@/app/datasets/sonar/orbital-map.css';
import '@/components/sonar/deep-research.css';
import '@/components/sonar/research/research-report.css';

const noop = () => {};

export default function VisualClient({ view, report, caseKey }) {
  const fixture = view === 'board' ? fixtureByKey(caseKey) || DASHBOARD_FIXTURES[0] : null;
  const state = useMemo(
    () => (fixture && !fixture.needsValuation ? fixture.build(null) : null),
    [fixture],
  );
  return (
    <div className="dso-ground">
      <div className="dso-ground-bg">
        <GlobeBackground />
      </div>
      <div className="dso-page dso-page--search">
        <div className="sonar-root sonar-root--datasets sonar-root--band">
          {report ? (
            <div className="sdr-run sonar-theme" data-ui-message="">
              <SonarAdaptiveReport
                report={report}
                streaming={false}
                onPing={noop}
                onFollowUp={noop}
                onResearch={noop}
                onComposerDeep={noop}
                onDeep={noop}
              />
            </div>
          ) : null}
          {view === 'loading' ? <SonarLoadingState estimate={{ seconds: 40 }} /> : null}
          {state ? (
            <div className="sdr-run sonar-theme">
              <div className="sdr-report">
                <ResearchBoard
                  state={state}
                  composition={
                    state.composition ? <CompositionReport composition={state.composition} /> : null
                  }
                  team={null}
                  onRun={noop}
                  limitations={[]}
                  access={{ unlocked: true }}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
