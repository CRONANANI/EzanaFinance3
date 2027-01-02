'use client';

import { useMemo } from 'react';
import GlobeBackground from '@/app/datasets/sonar/GlobeBackground';
import SonarAdaptiveReport from '@/components/sonar/adaptive/SonarAdaptiveReport';
import ResearchBoard from '@/components/sonar/research/ResearchBoard';
import CompositionReport from '@/components/sonar/research/CompositionReport';
import SonarLoadingState from '@/components/sonar/loading/SonarLoadingState';
import { CongressProfileReport } from '@/components/sonar/congress/CongressProfileReport';
import { exemplaryLayoutFor } from '@/lib/sonar/exemplary/layouts';
import { CONGRESS_LIVE, CONGRESS_PARAGRAPHS } from '@/lib/sonar/dev/congress-visual-fixture';
import { COMPANY_LIVE, COUNTRY_LIVE } from '@/lib/sonar/dev/ping-visual-fixtures';
import { SonarPingBoard } from '@/components/landing/SonarPingBoard';
import '@/components/landing/sonar-band.css';
import '@/components/landing/sonar-ping-board.css';
import '@/components/landing/country-intel.css';
import '@/components/landing/sonar-country-board.css';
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
          {['ping-company', 'ping-country', 'ping-congress'].includes(view) ? (
            <section className="snr-band snr-band--page sonar-theme snr-live snr-stage2 snr-composed snr-boarded">
              <div className="snr-inner">
                <div className="snr-cols snr-cols--board">
                  <SonarPingBoard
                    live={
                      view === 'ping-company'
                        ? COMPANY_LIVE
                        : view === 'ping-country'
                          ? COUNTRY_LIVE
                          : { ...CONGRESS_LIVE, answer: CONGRESS_PARAGRAPHS.join('\n\n') }
                    }
                    onRun={noop}
                    onFollowUp={noop}
                    onDeep={noop}
                  />
                </div>
              </div>
            </section>
          ) : null}
          {view === 'congress' ? (
            <section className="snr-band snr-band--page sonar-theme snr-live snr-stage2 snr-composed snr-boarded">
              <div className="snr-inner">
                <div className="snr-cols snr-cols--board">
                  <div className="snr-cii snr-pb snr-pb--congress">
                    <CongressProfileReport
                      live={CONGRESS_LIVE}
                      rows={exemplaryLayoutFor(CONGRESS_LIVE)?.rows || []}
                      headline={CONGRESS_LIVE.headline}
                      paragraphs={CONGRESS_PARAGRAPHS}
                      findings={CONGRESS_LIVE.takeaways}
                      notice={null}
                      actions={null}
                      onTicker={noop}
                    />
                  </div>
                </div>
              </div>
            </section>
          ) : null}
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
