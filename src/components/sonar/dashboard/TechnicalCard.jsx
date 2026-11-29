'use client';

/**
 * Sonar 6.7: the adaptive report's technical chart (price, averages, volume, RSI) as a
 * dashboard card. Loaded on demand (next/dynamic in the board), so an answer without daily
 * bars never downloads it. It draws only real bars and server-computed indicators.
 */
import SonarTechnicalChart from '@/components/sonar/adaptive/SonarTechnicalChart';
import '@/components/sonar/exemplary/sonar-exemplary-brief.css';
import '@/components/sonar/adaptive/sonar-adaptive.css';

export default function TechnicalCard({ section }) {
  if (!section?.series?.length) return null;
  return (
    <div className="srb-card srb-chart sxb sar">
      <SonarTechnicalChart section={section} />
    </div>
  );
}
