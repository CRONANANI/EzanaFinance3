/**
 * SonarSection: the Sonar landing band.
 *
 * Makes the Sonar mechanic legible in three seconds: a ping goes out, eight
 * datasets light up, a cited briefing comes back. The animation is the argument,
 * which is why this is a choreographed loop rather than a screenshot.
 *
 * Structure: an eyebrow row and headline block over three columns. The ping
 * bar and live synthesis panel sit on the left, the original orbital radar
 * (SonarOrbital, wrapping PersonalizationRadar unchanged) in the centre, and
 * the sourced-matches dossier on the right, poking in from the page edge.
 *
 * Motion is one 15s CSS master timeline in sonar-band.css. Every sequenced
 * element shares var(--snr-cycle) and is keyed by percentage of it, so the radar
 * and the text cannot drift apart over time. Nothing is pseudo-random, so SSR and
 * client markup are identical. Every element's base style is the composed END
 * frame, which means prefers-reduced-motion resolves the whole band to the
 * finished composition just by killing animation, with no second stylesheet and nothing
 * left blank. The loop ticks only while the band is in view, via the same
 * IntersectionObserver pattern as the other landing sections, toggling
 * animation-play-state rather than unmounting.
 *
 * The ping bar is a real form that routes to /sonar. The typed query and the
 * pointer are decorative narration layered over it. The synthesis panel is NOT
 * decorative any more: it holds real prose with real interactive links, so it
 * is exposed to assistive tech and only the status pills stay aria-hidden. The
 * dossier column remains narration.
 *
 * The synthesis links do not navigate. The tools they name live behind login,
 * so clicking one opens an auth gate offering log in or sign up rather than
 * dropping a signed-out visitor onto a gated route.
 *
 * The synthesis panel is a four-state surface. Pristine (no ping this visit)
 * runs the demo narration. From the first real submit onward the demo is frozen
 * out for the rest of the visit and the panel shows, in turn, a sweep skeleton
 * while the request is in flight, the real cited answer, or the failure at full
 * size. A backend failure must never leave the Lockheed demo copy on screen
 * pretending to be the answer to what was actually asked.
 *
 * On desktop the band is a full-viewport takeover. Scrolling down into it
 * snaps the page to the band and locks it: the body and navbar take the
 * band's ground colour and downward scroll is blocked, by wheel, touch,
 * keyboard and scrollbar drag alike. The bouncing chevron is the only way
 * down, and using it releases the lock for the rest of the visit. Upward
 * intent always releases immediately, so the lock is never a trap. Below
 * 1024px none of this runs: the stacked band is taller than a phone
 * viewport, and locking it would push content off screen with no way back.
 * The edge fades are gone; the page matching the band replaces them.
 *
 * The dossier renders deterministic bracketed placeholders on the server and
 * swaps in real public-record rows from /api/landing/sonar-fixture after
 * hydration. SSR and first client render are therefore byte identical, and a
 * failed fetch simply leaves the placeholders in place. No figure is ever
 * invented to fill a bracket.
 */

'use client';

import SonarComputedRequired from '@/components/sonar/SonarComputedRequired';
import { SonarAnswerFrame } from '@/components/sonar/SonarAnswerFrame';
import { workspaceTools } from '@/components/sonar/SonarToolsRow';
import { contractNextSteps as computedStepsOf } from '@/lib/sonar/answer-contract';
import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
} from 'react';
import * as Sentry from '@sentry/nextjs';
import { SonarOrbital } from './SonarOrbital';
import { SonarLoader } from '@/components/sonar/SonarLoader';
import { geometryFor } from './sonar-geometry';
import { animateWindowScroll, humanPointer } from './sonar-motion';
import './sonar-band.css';
import SonarPriceChart, { useLiveQuote } from './SonarPriceChart';
import SonarResearchDeck, { NewsAround, SanctionsRail, hasNewsColumns } from './SonarResearchDeck';
import { GoDeeperBar } from '@/components/sonar/GoDeeperBar';
import SonarSectorStack from './SonarSectorStack';
import SonarCongressSentiment from './SonarCongressSentiment';
import SonarGovExposure from './SonarGovExposure';
import SonarFlowsStack, { FlowsDetailCards } from './SonarFlowsStack';
import {
  CountryStack,
  CountryOecdRow,
  CountryEmpireRow,
  CountryMacroRow,
  hasCountryIntel,
} from './SonarCountryStack';
import { SonarCountryBoard } from './SonarCountryBoard';
import { SonarPingBoard } from './SonarPingBoard';
import { Face } from '@/components/sonar/SonarFace';
import { answerCharts } from '@/lib/sonar/answer-charts';
import { SonarAnswerQueryBar, composerExtra } from '@/components/sonar/SonarAnswerQueryBar';
import { controlsNeedResearch, readControls } from '@/components/sonar/research-controls-store';
import { addSessionEntry } from '@/components/sonar/session-thread';
import { SonarMessageActions } from '@/components/sonar/message-actions/SonarMessageActions';
import { pingText } from '@/lib/sonar/message-actions';
import { deepNoteFrom } from '@/components/sonar/workspace-rail-helpers';
import { SonarCongressActivityStack } from './SonarCongressActivityStack';
import { SonarInsiderBuyingStack } from './SonarInsiderBuyingStack';
import { SonarCompanyEventsStack } from './SonarCompanyEventsStack';
import { usdTight } from '@/lib/sec/insider-buys';
import { useSonarPlan } from '@/components/sonar/useSonarPlan';
import { sectionAccess } from '@/lib/sonar/answer-sections';
import { SonarSourceBelt } from './SonarSourceBelt';
import { SonarUnderstoodNotice } from './SonarUnderstoodNotice';
import { IndustryStack } from './SonarIndustryStack';
import { IndustryLayout } from '@/components/sonar/industry/IndustryLayout';
import { CountryRankPanel } from '@/components/sonar/macro/CountryRankPanel';
import { useAuth } from '@/components/auth-context';
import { readSonarStream } from '@/lib/sonar/stream-client';
import { SonarCommodityChart } from './SonarCommodityChart';
import { commoditySegments, windowStart } from '@/lib/sonar/commodity-stats';

/**
 * An element's resting rect, with the mount entrance taken off it first.
 *
 * The dossier mounts with the `snrDossierIn` keyframe, which animates
 * `transform`. Two things follow from that, and both break a FLIP:
 *
 *  - a running animation is folded into getBoundingClientRect, so measuring
 *    through one reads a position the card is only passing through;
 *  - the keyframe is declared `both`, so even once it has FINISHED it keeps
 *    applying its `to` state — and an animation's fill beats an inline style.
 *    The FLIP's `transform: translate(dx, dy)` would be silently ignored.
 *
 * So it is cancelled, not finished. Cancelling drops the fill and lets the
 * element fall back to its base style, which for the dossier is its resting
 * position — the same place `finish()` would have left it, but without the
 * animation still holding the property afterwards.
 */
/** The nearest element between `target` and `stop` that scrolls vertically on its own. */
function innerScroller(target, stop) {
  let el = target instanceof Element ? target : null;
  while (el && el !== stop) {
    const oy = window.getComputedStyle(el).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
    el = el.parentElement;
  }
  return null;
}

/** The on-screen box of the first text node in `root` that reads `text`, or null. */
function wordRect(root, text) {
  if (typeof document === 'undefined' || !root) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const i = n.nodeValue.indexOf(text);
    if (i < 0) continue;
    const host = n.parentElement;
    /* Skip the hidden "Pinging" / inactive label: only a visible word counts. */
    if (host && host.closest('.snr-btn-text') && !host.closest('.snr-btn-text.is-active')) continue;
    const range = document.createRange();
    range.setStart(n, i);
    range.setEnd(n, i + text.length);
    const r = range.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return null;
}

function readSettledRect(el) {
  if (!el) return null;
  try {
    for (const a of el.getAnimations?.() || []) {
      if (a.animationName === 'snrDossierIn') a.cancel();
    }
  } catch {
    /* getAnimations is unsupported, or the animation is already gone. The
       rect below is still the best available reading. */
  }
  return el.getBoundingClientRect();
}

/* Three short Lockheed Martin paragraphs. Link segments render as buttons
   styled as links: clicking one opens the auth gate instead of navigating.
   Figure-light on purpose, so nothing here can go stale or be a number nobody
   sourced. The snr-anim-syn1/3/5 classes are the existing timeline keys,
   reused rather than renumbered. */
const SYNTHESIS = [
  {
    cls: 'snr-anim-syn1',
    lead: true,
    segments: [
      {
        t: 'Lockheed Martin (LMT) is the largest U.S. defense prime, anchored by the F-35 program across Aeronautics, with Missiles and Fire Control, Rotary and Mission Systems, and Space rounding out the book. See the ',
      },
      { t: 'company screener', link: true },
      { t: ' and ' },
      { t: 'segment revenue chart', link: true },
      { t: '.' },
    ],
    cite: '[S1]',
  },
  {
    cls: 'snr-anim-syn3',
    segments: [
      {
        t: 'The vast majority of its revenue comes from U.S. government contracts, so award flow is the leading signal. Track it in the ',
      },
      { t: 'contract award tracker', link: true },
      { t: ' and the ' },
      { t: 'USAspending awards feed', link: true },
      { t: '.' },
    ],
    cite: '[S3]',
  },
  {
    cls: 'snr-anim-syn5',
    segments: [
      {
        t: 'Cross-signals: congressional trading disclosures periodically report LMT positions, SEC filings land on EDGAR, and defense budget questions trade on prediction markets. Open the ',
      },
      { t: 'congressional trades chart', link: true },
      { t: ', ' },
      { t: 'EDGAR filing stream', link: true },
      { t: ', or ' },
      { t: 'Echo coverage', link: true },
      { t: '.' },
    ],
    cite: '[S2] [S7]',
  },
];
/* Deterministic SSR fallback for the dossier. Replaced after hydration when
   /api/landing/sonar-fixture returns enough real rows. */
/* The seven datasets a ping sweeps, in the order the band claims them.
   All seven are always listed: the headline says seven datasets are joined,
   so showing seven is the proof, and a searched-but-dry one at reduced
   strength is a finding rather than an absence.

   `chip` is the short form, and it is short on purpose. The chips used to be
   derived with `label.toUpperCase().slice(0, 12)`, which rendered
   "CONGRESSIONAL TRADING" as "CONGRESSIONA" and "GOVERNMENT CONTRACTS" as
   "GOVERNMENT C". A chip that clips a letter names nothing.

   Keyed by the ids in SONAR_DATASETS so a live response merges onto it. */
const SWEPT = [
  { id: 'echo', chip: 'EZANA ECHO', name: 'Ezana Echo archive' },
  { id: 'congress', chip: 'CONGRESS', name: 'Congressional trading' },
  { id: 'gov-contracts', chip: 'GOV CONTRACTS', name: 'Government contracts' },
  { id: 'sec-filings', chip: 'SEC', name: 'SEC filings' },
  { id: 'prediction-markets', chip: 'MARKETS', name: 'Prediction markets' },
  { id: '13f', chip: '13F', name: '13F institutional holdings' },
  { id: 'lobbying', chip: 'LOBBYING', name: 'Lobbying disclosures' },
  { id: 'sanctions', chip: 'US SANCTIONS', name: 'US Sanctions' },
  /* Nov 2026: official macro and commodity statistics (the macro catalogue). */
  { id: 'macro', chip: 'MACRO DATA', name: 'Macro and commodity indicators' },
];

/* A country ping leads with the two macro datasets; the company legs follow,
   dry, so the visitor still sees everything Sonar swept. */
const SWEPT_COUNTRY = [
  { id: 'oecd-macro', chip: 'OECD', name: 'OECD Economic Outlook' },
  { id: 'empire', chip: 'EMPIRE RANKINGS', name: 'Global Empire Rankings' },
  ...SWEPT,
];

/* Nov 4: a member of Congress leads with their own datasets: the past
   year's purchases by position, the latest disclosed trades, and trades in
   sectors their committees oversee. */
const SWEPT_POLITICIAN = [
  { id: 'pol-buys', chip: 'BUYING 12M', name: 'Disclosed purchases, last 12 months' },
  { id: 'pol-oversight', chip: 'OVERSIGHT', name: 'Trades in committee-overseen sectors' },
  ...SWEPT,
];
const POLITICIAN_ORDER = ['pol-buys', 'congress', 'pol-oversight', 'echo'];

/* Nov 4: a sector screen leads with who in Congress trades the sector, the
   latest trades, and the sector's largest contract recipients. */
const SWEPT_SECTOR = [
  { id: 'sector-members', chip: 'TOP TRADERS', name: 'Most active members of Congress' },
  { id: 'sector-contracts', chip: 'GOV CONTRACTS', name: 'Largest contract recipients' },
  ...SWEPT.filter((d) => d.id !== 'gov-contracts'),
];
const SECTOR_ORDER = ['sector-members', 'congress', 'sector-contracts'];

/* Nov 4: a 13F flows ping ("What are hedge funds selling right now?") leads
   with the quarter's largest flows and full exits from Ezana's 13F data. */
const SWEPT_FLOWS = [
  { id: 'flow-sells', chip: '13F FLOWS', name: 'Largest 13F flows, latest filed quarter' },
  { id: 'flow-exits', chip: 'FULL EXITS', name: 'Largest complete 13F exits' },
  ...SWEPT.filter((d) => d.id !== '13f'),
];
const FLOWS_ORDER = ['flow-sells', 'flow-exits'];

/* Nov 7: a congressional activity ping leads with Ezana's own disclosure
   counts by 12-month window and chamber. */
const SWEPT_ACTIVITY = [
  {
    id: 'congress-activity',
    chip: 'CONGRESS',
    name: 'Disclosed congressional trades by 12-month window',
  },
  ...SWEPT.filter((d) => d.id !== 'congress'),
];
const ACTIVITY_ORDER = ['congress-activity'];

/* Nov 2026: an insider-buying ping leads with Ezana's own Form 4 open-market
   purchases. */
const SWEPT_INSIDER = [
  { id: 'insider-buys', chip: 'SEC', name: 'Form 4 open-market insider purchases' },
  ...SWEPT.filter((d) => d.id !== 'sec-filings'),
];
const INSIDER_ORDER = ['insider-buys'];

const ROWS = [
  { cls: 'snr-anim-row0', tag: 'ECHO', source: 'Echo editorial', line: '[MATCH TITLE]' },
  {
    cls: 'snr-anim-row1',
    tag: 'CONGRESS',
    source: 'House disclosure',
    line: '[MEMBER], [TRADE TYPE], [DATE]',
  },
  {
    cls: 'snr-anim-row2',
    tag: 'CONTRACTS',
    source: 'usaspending.gov',
    line: '[AWARDING AGENCY], [AWARD VALUE]',
  },
  {
    cls: 'snr-anim-row3',
    tag: 'MARKETS',
    source: 'polymarket',
    line: '[MARKET QUESTION], [XX]% YES',
  },
  { cls: 'snr-anim-row4', tag: 'SEC', source: 'EDGAR', line: '[FORM TYPE] filed [DATE]' },
];

/** Compact money, for a card that has room for four numbers and no more. */
/* Formatters for the rich Sourced matches rows. Every figure they render
   comes from dossier.matches; nothing here estimates, rounds up to a nicer
   number, or fills a gap. */
function usdShort(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const a = Math.abs(n);
  if (a >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

function countShort(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  return n.toLocaleString('en-US');
}

function fyLabel(fy) {
  return `FY'${String(fy).slice(-2)}`;
}

/** Award value over time. Inline SVG, no chart library, built from `series`. */
/* A chart drawn in PIXEL space.

   Both of these used viewBox="0 0 100 30" with preserveAspectRatio="none",
   which stretches the 100x30 box to roughly 350x80. That is fine for a path,
   and vectorEffect="non-scaling-stroke" kept its stroke honest, but it does
   nothing for filled shapes: every <circle> stretched with the box into a wide
   ellipse, and the last point at r 2.2 became a blob. Measuring the container
   and using its pixel size AS the viewBox means one unit is one pixel, so a
   circle is a circle and every dot is the same size.

   A callback ref rather than an effect with [] deps: the node only exists once
   the guard below passes, and a callback ref attaches whenever that happens
   rather than only on the first mount. */
function usePixelBox() {
  const [box, setBox] = useState(null);
  const roRef = useRef(null);
  const setNode = useCallback((node) => {
    if (roRef.current) {
      roRef.current.disconnect();
      roRef.current = null;
    }
    if (!node || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setBox({ w: width, h: height });
    });
    ro.observe(node);
    roRef.current = ro;
  }, []);
  useEffect(() => () => roRef.current?.disconnect(), []);
  return [box, setNode];
}

const CHART_INSET = 6;

/* How long the answer types on its own before the dossier starts to move.
   Oct 16: 900ms, up from 320. The brief's first lines are reading before the
   Sourced matches card moves, so the sequence is brief, then matches, then
   the chart card, then news, one beat at a time rather than all at once. */
const STAGE_LEAD_MS = 900;
/* Each Sourced matches row pops this long after the previous one, starting
   just after the dossier begins its glide, so the rows fill in as the card
   lands rather than while it is still parked at the edge. */
const ROW_STAGGER_S = 0.08;
const ROW_LEAD_S = (STAGE_LEAD_MS + 120) / 1000;

function AwardChart({ series }) {
  const [box, setNode] = usePixelBox();
  if (!Array.isArray(series) || series.length < 2) return null;

  /* Until the box is measured the SVG draws on the old nominal grid, uniformly
     scaled. The dots are withheld until then, so the server render and the
     first client paint agree and there is no hydration mismatch. */
  const W = box?.w ?? 100;
  const H = box?.h ?? 30;
  const values = series.map((d) => d.value);
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const x = (i) => CHART_INSET + (i / (series.length - 1)) * (W - 2 * CHART_INSET);
  const y = (v) => H - CHART_INSET - ((v - min) / span) * (H - 2 * CHART_INSET);
  const line = series.map((d, i) => `${x(i).toFixed(2)},${y(d.value).toFixed(2)}`).join(' ');
  const area = `${CHART_INSET},${H} ${line} ${(W - CHART_INSET).toFixed(2)},${H}`;
  const last = series[series.length - 1];
  const ticks = [0, Math.floor((series.length - 1) / 2), series.length - 1];
  return (
    <div className="snr-award-chart">
      {/* The end value is a caption in the corner, not a label on the plot: it
          used to sit on top of the line's last segment. */}
      <span className="snr-award-last">
        {fyLabel(last.fy)} {usdShort(last.value)}
      </span>
      <div className="snr-award-plot" ref={setNode}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <polygon points={area} fill="rgba(16,185,129,.16)" />
          <polyline
            points={line}
            fill="none"
            stroke="var(--snr-mint)"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
          {box
            ? series.map((d, i) => {
                const isLast = i === series.length - 1;
                /* The last point is RINGED rather than drawn bigger, so every
                   filled dot in the series is the same size. */
                return isLast ? (
                  <circle
                    key={d.fy}
                    cx={x(i)}
                    cy={y(d.value)}
                    r={3.5}
                    fill="none"
                    stroke="var(--snr-mint)"
                    strokeOpacity={0.55}
                    strokeWidth={1}
                  />
                ) : (
                  <circle
                    key={d.fy}
                    cx={x(i)}
                    cy={y(d.value)}
                    r={2}
                    strokeWidth={0}
                    fill="var(--snr-mint)"
                  />
                );
              })
            : null}
        </svg>
      </div>
      <div className="snr-award-axis" aria-hidden="true">
        {ticks.map((i) => (
          <span key={series[i].fy}>{fyLabel(series[i].fy)}</span>
        ))}
      </div>
    </div>
  );
}

function AgencyBar({ agencies }) {
  if (!Array.isArray(agencies) || !agencies.length) return null;
  /* Mint for the lead agency, graded neutrals behind it, so the ranking reads
     without needing a colour key. */
  const tone = (i) =>
    ['var(--snr-mint)', 'rgba(110,231,183,.55)', 'rgba(110,231,183,.32)', 'rgba(255,255,255,.18)'][
      Math.min(i, 3)
    ];
  return (
    <div className="snr-agency">
      <div className="snr-agency-bar" aria-hidden="true">
        {agencies.map((a, i) => (
          <span
            key={a.name}
            style={{ width: `${(a.share * 100).toFixed(2)}%`, background: tone(i) }}
          />
        ))}
      </div>
      {/* One agency per line. As inline spans they wrapped unevenly and the
          numbers never lined up; as a 4-column grid the shares and the amounts
          form columns down the list. */}
      <div className="snr-agency-legend">
        {agencies.map((a, i) => (
          <span key={a.name} className="snr-agency-item">
            <i style={{ background: tone(i) }} aria-hidden="true" />
            <span className="snr-agency-name">{a.name}</span>
            <span className="snr-agency-share">{Math.round(a.share * 100)}%</span>
            <span className="snr-agency-value">{usdShort(a.value)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function compactUsd(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const abs = Math.abs(n);
  const [div, suffix] =
    abs >= 1e12 ? [1e12, 'T'] : abs >= 1e9 ? [1e9, 'B'] : abs >= 1e6 ? [1e6, 'M'] : [1, ''];
  return `$${(n / div).toFixed(abs >= 1e6 ? 2 : 2)}${suffix}`;
}

function statValue(stat) {
  if (!stat || typeof stat.value !== 'number') return null;
  return stat.kind === 'percent' ? `${(stat.value * 100).toFixed(2)}%` : stat.value.toFixed(2);
}

function relativeDay(iso) {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (!Number.isFinite(days)) return null;
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

/**
 * Sparkline from the dossier's closes. A polyline over a normalized viewBox,
 * drawn straight from the data with no chart library: deterministic, so the
 * server and the client agree, and weightless on a landing page.
 */
function Sparkline({ points }) {
  const [box, setNode] = usePixelBox();
  if (!Array.isArray(points) || points.length < 2) return null;
  const W = box?.w ?? 100;
  const H = box?.h ?? 30;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const d = points
    .map((v, i) => {
      const px = CHART_INSET + (i / (points.length - 1)) * (W - 2 * CHART_INSET);
      const py = H - CHART_INSET - ((v - min) / span) * (H - 2 * CHART_INSET);
      return `${px.toFixed(2)},${py.toFixed(2)}`;
    })
    .join(' ');
  return (
    <div className="snr-spark" ref={setNode}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <polyline
          points={d}
          fill="none"
          stroke="var(--snr-mint)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

/**
 * Nov 21: the company fundamentals card, with the live price leg. The brief
 * behind it may be hours old (the landing demo is cached), so the chart, its
 * end point and the price-driven stats are refreshed from
 * /api/landing/live-quote, as a ping run now would see them. P/E and a
 * dividend yield move with the price on unchanged trailing figures, so they
 * are rescaled by the price ratio; EV/EBITDA is left as the brief had it.
 */
function CompanyFundCard({ dossier }) {
  const quote = useLiveQuote(dossier?.kind === 'company' ? dossier.ticker : null);
  const f = dossier.fundamentals;
  const base = typeof f.price === 'number' && f.price > 0 ? f.price : null;
  const ratio = quote && base ? quote.price / base : 1;
  const useLive = Boolean(quote?.series?.length >= 2);
  const points = useLive ? quote.series.map((p) => p.c) : dossier.spark;
  const dates = useLive ? quote.series.map((p) => p.d) : dossier.sparkDates || null;
  const pe = typeof f.peTtm === 'number' ? f.peTtm * ratio : null;
  const marketCap =
    quote?.marketCap ?? (typeof f.marketCap === 'number' ? f.marketCap * ratio : null);
  const fourth = f.fourth
    ? /yield/i.test(f.fourth.label || '') && typeof f.fourth.value === 'number'
      ? { ...f.fourth, value: f.fourth.value / ratio }
      : f.fourth
    : null;
  const price = quote?.price ?? f.price;
  const changePct = quote ? quote.changePct : f.changePct;
  return (
    <div className="snr-fund snr-fund--wide">
      <div className="snr-fund-head">
        <span className="snr-fund-ticker">{dossier.ticker}</span>
        {dossier.sparkLabel ? <span className="snr-range-chip">{dossier.sparkLabel}</span> : null}
        {quote ? (
          <span className={`snr-live-tag${quote.open ? ' is-open' : ''}`}>
            <span className="snr-live-dot" aria-hidden="true" />
            {quote.open ? 'Live' : 'At close'}
            {typeof changePct === 'number' ? (
              <span className="snr-live-chg">
                {changePct >= 0 ? '+' : '\u2212'}
                {Math.abs(changePct).toFixed(2)}%
              </span>
            ) : null}
          </span>
        ) : null}
        <span className="snr-rule-soft" />
        <span className="snr-fund-name">{dossier.name}</span>
      </div>
      <div className="snr-fund-body">
        <SonarPriceChart points={points} dates={dates} label={`${dossier.ticker} price`} />
        <div className="snr-fund-grid">
          <div className="snr-stat">
            <span className="snr-stat-label">P/E TTM</span>
            <span className="snr-stat-value">{pe != null ? pe.toFixed(2) : 'n/a'}</span>
          </div>
          <div className="snr-stat">
            <span className="snr-stat-label">EV/EBITDA TTM</span>
            <span className="snr-stat-value">
              {typeof f.evToEbitdaTtm === 'number' ? f.evToEbitdaTtm.toFixed(2) : 'n/a'}
            </span>
          </div>
          <div className="snr-stat">
            <span className="snr-stat-label">Market cap</span>
            <span className="snr-stat-value">{compactUsd(marketCap) || 'n/a'}</span>
          </div>
          <div className="snr-stat">
            <span className="snr-stat-label">{fourth?.label || 'Price'}</span>
            <span className="snr-stat-value">
              {statValue(fourth) || (typeof price === 'number' ? `$${price.toFixed(2)}` : 'n/a')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const seatOf = (p) => [p.party, p.state].filter(Boolean).join(' · ');

/**
 * The right-hand stack for a politician ping: estimated portfolio value over
 * time, then the members whose traded tickers overlap most. Every figure is an
 * estimate from disclosed ranges, and the card says so.
 */
/* Nov 4: "12.5%" for a holding's share of the estimated book. */
const sharePct = (v) =>
  typeof v === 'number' && v > 0 ? `${(v * 100).toFixed(v >= 0.1 ? 0 : 1)}%` : null;

/* Nov 4 (full, the /sonar page): open positions and committee seats join
   the chart and similar portfolios, and the member's news sits below. The
   landing band keeps its two cards and its geometry. */
function PoliticianStack({ dossier, onGate, topSlot = null, newsSlot = null, full = false }) {
  const s = dossier.stats || {};
  const holdings = Array.isArray(dossier.holdings) ? dossier.holdings : [];
  const topShare = Math.max(0, ...holdings.map((h) => Number(h.share) || 0));
  const committees = Array.isArray(dossier.committees) ? dossier.committees : null;
  return (
    <div className="snr-stack">
      {topSlot}
      <div className="snr-fund snr-fund--wide snr-fund--pol">
        <div className="snr-fund-head">
          <Face
            name={dossier.name}
            src={dossier.headshot}
            srcs={dossier.headshots}
            party={dossier.party}
            size="md"
          />
          <span className="snr-fund-who">
            <span className="snr-fund-who-name">{dossier.name}</span>
            <span className="snr-fund-ticker">{seatOf(dossier)}</span>
          </span>
          {dossier.seriesLabel ? (
            <span className="snr-range-chip">{dossier.seriesLabel}</span>
          ) : null}
          <span className="snr-rule-soft" />
          <span className="snr-fund-name">Est. portfolio value</span>
        </div>
        <div className="snr-fund-body">
          {dossier.series ? (
            <Sparkline points={dossier.series} />
          ) : (
            <p className="snr-pol-empty">No disclosed trades to chart yet.</p>
          )}
          <div className="snr-fund-grid">
            <div className="snr-stat">
              <span className="snr-stat-label">Est. open value</span>
              <span className="snr-stat-value">
                {typeof s.estValue === 'number' ? compactUsd(s.estValue) : 'n/a'}
              </span>
            </div>
            <div className="snr-stat">
              <span className="snr-stat-label">Open positions</span>
              <span className="snr-stat-value">
                {typeof s.openPositions === 'number' ? s.openPositions : 'n/a'}
              </span>
            </div>
            <div className="snr-stat">
              <span className="snr-stat-label">Trades, 12M</span>
              <span className="snr-stat-value">{s.trades12m ?? 'n/a'}</span>
            </div>
            <div className="snr-stat">
              <span className="snr-stat-label">Top holdings</span>
              <span className="snr-stat-value">
                {dossier.topHoldings?.length ? dossier.topHoldings.join(' ') : 'n/a'}
              </span>
            </div>
          </div>
        </div>
        <p className="snr-pol-note">
          Estimated from disclosed STOCK Act ranges at their midpoints. No market prices applied.
        </p>
      </div>

      {full && holdings.length ? (
        <div className="snr-news snr-news--positions">
          <div className="snr-card-head">
            <span className="snr-panel-title">Open Positions</span>
            <span className="snr-rule-soft" aria-hidden="true" />
            {typeof s.openPositions === 'number' ? (
              <span className="snr-news-meta">{s.openPositions} open</span>
            ) : null}
          </div>
          <div className="snr-pos-list">
            {holdings.map((h) => (
              <button
                key={h.ticker || h.tag}
                type="button"
                className="snr-news-item snr-pos"
                onClick={onGate}
              >
                <span className="snr-pos-ticker">{h.ticker || h.tag}</span>
                <span className="snr-pos-name">{h.company || h.sector || ''}</span>
                <span className="snr-pos-bar" aria-hidden="true">
                  <span
                    className="snr-pos-fill"
                    style={{
                      width: `${topShare ? Math.max(4, ((Number(h.share) || 0) / topShare) * 100) : 0}%`,
                    }}
                  />
                </span>
                <span className="snr-pos-share">{sharePct(h.share) || ''}</span>
              </button>
            ))}
          </div>
          <p className="snr-pol-note">Share of the estimated open book, by disclosed ranges.</p>
        </div>
      ) : null}

      {full && committees ? (
        <div className="snr-news snr-news--committees">
          <div className="snr-card-head">
            <span className="snr-panel-title">Committee Seats</span>
            <span className="snr-rule-soft" aria-hidden="true" />
          </div>
          {committees.length ? (
            <div className="snr-news-list">
              {committees.map((c) => (
                <button
                  key={c.thomasId}
                  type="button"
                  className="snr-news-item snr-cmte"
                  onClick={onGate}
                >
                  <span className="snr-news-title">{c.shortName || c.name}</span>
                  <span className="snr-news-meta">
                    {[
                      c.title,
                      c.chamber
                        ? `${String(c.chamber)[0].toUpperCase()}${String(c.chamber).slice(1)}`
                        : null,
                      c.sectors?.length ? `oversees ${c.sectors.slice(0, 2).join(', ')}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="snr-pol-empty">No current committee seats on record.</p>
          )}
          {dossier.overseen?.matched ? (
            <p className="snr-pol-note">
              {dossier.overseen.matched} of {dossier.overseen.total} trades in 24 months fall in
              sectors these committees oversee.
            </p>
          ) : null}
        </div>
      ) : null}

      {dossier.similar?.length ? (
        <div className="snr-news snr-news--people">
          <div className="snr-card-head">
            <span className="snr-panel-title">Similar Portfolios</span>
            <span className="snr-rule-soft" aria-hidden="true" />
          </div>
          <div className="snr-news-list">
            {dossier.similar.map((p) => (
              <button
                key={p.bioguideId}
                type="button"
                className="snr-news-item snr-person"
                onClick={onGate}
              >
                <Face name={p.name} src={p.headshot} srcs={p.headshots} party={p.party} />
                <span className="snr-person-text">
                  <span className="snr-news-title">{p.name}</span>
                  <span className="snr-news-meta">
                    {[seatOf(p), p.chamber].filter(Boolean).join(' · ')}
                    {p.shared?.length ? ` · shares ${p.shared.slice(0, 3).join(', ')}` : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="snr-news-more" onClick={onGate}>
            Compare portfolios in Capitol Watch
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {newsSlot}
    </div>
  );
}

/* Oct 26: the results stack's own error boundary. A card that throws on an
   unexpected payload used to climb to app/datasets/error.js and replace the
   whole page with "This dataset could not be loaded", brief and all (prod:
   "brazilian economy" returned news columns but dossier: null, and the stack
   read live.dossier.fundamentals). Now only the stack's cards drop out; the
   brief, the matches and the search stay. Keyed by the query so the next
   ping renders fresh. Reported to Sentry so the bug is still seen. */
class SonarStackBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('[SonarStackBoundary]', error);
    try {
      Sentry.captureException(error, { extra: { componentStack: info?.componentStack } });
    } catch {
      /* reporting is best-effort */
    }
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function SonarSection({
  variant = 'band',
  query = null,
  onPing = null,
  stackTop = null,
  controlRef = null,
  /* Nov 4: called with (query, deep) when Sonar recognises a research
     assignment and offers deep research; the host asks the visitor. */
  onDeepOffer = null,
  /* Nov 2026, research modes: called with (query, { classification,
     goDeeper }) when the classifier rates a ping 'standard'; the host runs
     the research engine at standard depth. A host without it never gets a
     standard result (the band does not ask for one). */
  onStandardResearch = null,
  /* Nov 22: a Research Composer composition that qualifies for Deep research (host offer). */
  onComposerDeep = null,
  /* Nov 16: the host can draw an exemplary brief (a hand-reviewed answer served for the
     exact question it answers). Called with (query, brief); the band shows nothing for it. */
  onExemplary = null,
  /* Nov 16: the host can draw an adaptive research report (src/lib/sonar/adaptive): a
     question-specific ordered list of sections. Called with (query, report). */
  onAdaptive = null,
  /* Nov 17: progress of a streamed adaptive ping: (query, event) for each event. */
  onAdaptiveProgress = null,
  /* Nov 13 (research workspace): shows a research answer from the session thread again (the
     host owns research runs); a quick ping's entry is shown here. */
  onRestoreResearch = null,
  /* Kept mounted but out of view while deep research shows (so its quick
     answer can still be asked for). */
  hidden = false,
  /* Nov 2026, estimates: called with (query, estimate) when POST
     /api/sonar/estimate answers (fired on submit, just before the ping and
     never awaited by it); estimate is null when it failed. */
  onEstimate = null,
  /* What the host shows under a landed brief: the deep research card,
     which replaces the Go deeper bar. Without one the bar still shows. */
  afterAnswer = null,
  /* Nov 6: the host's inline deep research action (DeepResearchCard placement="inline")
     for the country answer board's executive answer card. */
  deepAction = null,
} = {}) {
  /* 'page': the same band embedded on the Datasets search page. No takeover,
     no demo, no header (the page has its own), and it pings `query` as soon
     as it mounts or the query changes. */
  const isPage = variant === 'page';
  /* Nov 4: a signed-in visitor sees the same results as a guest, never the
     guest's sign-up gate or "free pings left". */
  const { isAuthenticated: signedIn } = useAuth();
  /* Nov 6: who is reading, for the answer's side navigation (locked deep sections). */
  const sonarPlan = useSonarPlan();
  /* Nov 13: the latest estimate this band fetched, for the workspace's deep research note. */
  const [bandEstimate, setBandEstimate] = useState(null);
  /* Oct 25 (/datasets only): stackTop is the matching dataset cards, set at
     the top of the right-hand stack. Null on the landing band, which is
     untouched. (The guest account card is no longer a rail in the band; it
     is a popup owned by SonarExperience.) */
  const bandRef = useRef(null);
  const inputRef = useRef(null);
  const formRef = useRef(null);
  const headlineRef = useRef(null);
  const eyebrowRef = useRef(null);
  const gateRef = useRef(null);
  /* Where focus was when the gate opened, so closing it puts a keyboard
     visitor back rather than dropping them at the top of the document. */
  const gateReturnRef = useRef(null);
  const innerRef = useRef(null);
  const colsRef = useRef(null);
  const radarRef = useRef(null);
  const dossierRef = useRef(null);
  /* The dossier's rect as it stood BEFORE stage 2 applied — the "First" of the
     FLIP. Read in the stage-2 effect, one frame before the class lands, and
     consumed by the layout effect below. */
  const flipFirstRef = useRef(null);
  const pingBtnRef = useRef(null);
  /* Set the moment the visitor touches the field. The demo stands down: it is
     a demonstration, not a fight over the input. */
  const userTookOverRef = useRef(false);
  const [inView, setInView] = useState(true);
  const [gateOpen, setGateOpen] = useState(false);
  /* Live guest Sonar. null until the first real ping answers; after that the
     band is a live surface for the rest of the visit and the demo timeline
     stays paused. */
  const [live, setLive] = useState(null);
  /* Nov 13: this answer's entry in the session thread. */
  const [sessionId, setSessionId] = useState(null);
  const [pinging, setPinging] = useState(false);
  const [pingError, setPingError] = useState(null);
  /* P0: the contract of a computed question asked as a Quick ping (answer-contract.js). */
  const [computed, setComputed] = useState(null);
  /* Nov 2: the ping in flight (aborted by the loading screen's Cancel) and
     the last query sent (re-sent by its Try again). */
  const pingAbortRef = useRef(null);
  const lastPingRef = useRef(null);
  /* The gate serves two paths with different copy: an exhausted quota, and a
     visitor clicking a tool link. Default is the tool-link wording. */
  const [gateCopy, setGateCopy] = useState(null);
  /* Starts as the deterministic fallback so the server render and the first
     client render agree; real rows arrive after hydration. */
  const [rows, setRows] = useState(ROWS);
  /* Bumped on an empty-query Ping press. Keying the row container by it
     remounts the list, which is what restarts the CSS pop animation without
     juggling classes. 0 means untouched, so the first paint and the 15s
     master loop are exactly as before. */
  const [pingPulse, setPingPulse] = useState(0);
  /* The ping field is controlled now, because the demo types into the REAL
     input rather than an overlay: a visitor watching sees the field fill. */
  const [queryValue, setQueryValue] = useState('');
  /* True while the demo pointer is being driven by humanPointer(). Its
     position is written straight to cursorRef by rAF, never through state, so
     the travel costs no React renders. */
  const [cursorLive, setCursorLive] = useState(false);
  const cursorRef = useRef(null);
  /* The visitor took the field: the pointer fades where it stands rather than
     snapping back to the pristine loop's keyframe position. */
  const hideDemoCursor = useCallback(() => {
    const el = cursorRef.current;
    if (el && el.style.opacity !== '') {
      el.style.transition = 'opacity 180ms ease';
      el.style.opacity = '0';
    }
  }, []);
  const [btnPressed, setBtnPressed] = useState(false);
  /* True from the first real ping of the visit onward, never reset. It is what
     freezes the demo choreography and takes the panel out of its pristine
     state: mid-request and after a failure alike, the demo copy is gone. */
  const [hasPinged, setHasPinged] = useState(false);
  const [lastQuery, setLastQuery] = useState('');
  /* Takeover lock. lockedIn drives the arrow; the refs are what the scroll
     listeners read, since they fire far too often to chase React state. */
  const [lockedIn, setLockedIn] = useState(false);
  /* The arrow is withheld until the choreography has finished, so the eye is
     not pulled to the exit while the answer is still arriving. Withholding it
     is also the one thing that can trap someone, which is why every path that
     ends the choreography, including failure and a hard deadline, sets it. */
  /* The arrow is derived, never set imperatively. Every path that can end
     the choreography feeds one of these three, so "demo broke, no way down"
     is not a reachable state: stage 2 settling is the happy path, pingError
     covers a user ping, demoFailed covers the demo, and the deadline below
     covers anything that hangs without reporting either. */
  /* 07 C.3: a landscape phone, or anything under 560 tall below 1024 wide,
     cannot hold a legible locked composition. The section then renders as an
     ordinary scrolling block with the arrows hidden. A deliberate degradation,
     not a failure to fit. */
  const [unlocked, setUnlocked] = useState(false);
  const [stage2, setStage2] = useState(false);
  /* The orbital is the LAST thing to arrive. It does not exist at all in the
     pristine composition or while the demo types and loads — unmounted, not
     hidden, so its drift loop is not running behind a display:none. */
  const [orbitalUp, setOrbitalUp] = useState(false);
  const [stage2Settled, setStage2Settled] = useState(false);
  const [demoFailed, setDemoFailed] = useState(false);
  const [deadlinePassed, setDeadlinePassed] = useState(false);
  /* Characters of the answer revealed so far; -1 means "no typewriter, show
     all of it" (reduced motion, or a result restored after one ran). */
  const [typed, setTyped] = useState(-1);
  /* Nov 1: the commodity figure in the brief whose chart is open at the top
     of the right-hand stack ({ id, figure, key }), or null. A new answer
     closes it. */
  const [commodityStat, setCommodityStat] = useState(null);
  useEffect(() => {
    setCommodityStat(null);
  }, [live?.answer]);
  const demoStartedRef = useRef(false);
  const demoDoneRef = useRef(false);
  const hasPingedRef = useRef(false);
  /* scrollY captured at freeze time; null means the body is not frozen. */
  const frozenAtRef = useRef(null);
  const lastYRef = useRef(0);
  /* Set immediately before any scroll WE cause. The scroll handler consumes
     it instead of arming, so the lock can never be triggered by its own
     entry scroll, by the restore on release, or by the arrow's handoff. This
     replaced a timing grace window, which the restore outlived: the restore
     landed ~750ms late, read as a large downward scroll, and pulled the
     visitor straight back into the lock they had just left. */
  const programmaticRef = useRef(false);
  const dismissedRef = useRef(false);
  /* Nov 12: true while the current lock was engaged by the visitor scrolling
     UP into the band from the sections below. That lock exists only to play
     the demo in the composed takeover; once the demo ends it stands itself
     down (see the effect under arrowReady) and the page scrolls freely. */
  const fromBelowRef = useRef(false);
  const lockedRef = useRef(false);
  const settlingRef = useRef(false);

  /* Viewport gating. Pausing rather than unmounting: unmounting restarts the
     loop mid-sequence on scroll back, which reads as broken. */
  useEffect(() => {
    const el = bandRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* Oct 18: the demo has one trigger condition, "the visitor is looking at
     the band", however they got there. It used to start only when the lock
     engaged, which needs a downward scroll across the band's upper third. A
     visitor who landed with the band already on screen (a reload, a restored
     scroll position, a short screen with the lock off) or who scrolled UP
     into it never got the demo: they got the old CSS loop instead, a
     different animation. restingView is true while the band fills most of
     the viewport with no lock or entry glide under way; it is measured on
     mount and whenever scrolling stops. */
  const [restingView, setRestingView] = useState(false);
  useEffect(() => {
    const band = bandRef.current;
    if (!band || isPage) return undefined;
    let timer = null;
    const measure = () => {
      if (lockedRef.current || settlingRef.current) return;
      const r = band.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      setRestingView(visible >= Math.min(r.height, vh) * 0.6);
    };
    const onScroll = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(measure, 180);
    };
    /* After layout settles, so a restored scroll position has been applied. */
    const first = setTimeout(measure, 250);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      clearTimeout(first);
      if (timer) clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isPage]);
  const demoArmed = lockedIn || (restingView && inView);

  /* Real dossier rows, fetched after hydration so SSR markup stays byte
     identical. A failure leaves the bracketed placeholders alone. The
     threshold of 3 keeps the card from rendering a half-populated state. */
  useEffect(() => {
    let alive = true;
    fetch('/api/landing/sonar-fixture')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && Array.isArray(data?.rows) && data.rows.length >= 3) {
          setRows(data.rows.map((r, i) => ({ ...r, cls: `snr-anim-row${i}` })));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  /* Escape closes the gate, as a dialog should. The listener is on the
     document, so it is unaffected by the gate moving up a level in the tree. */
  useEffect(() => {
    if (!gateOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setGateOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [gateOpen]);

  /* Focus follows the dialog. The container takes it rather than the first
     control, because the first control is the close button and landing on it
     invites dismissing the thing the visitor was meant to read. Restoring on
     close is safe even though the opener sits inside the inert region: this
     is a passive effect, so its cleanup runs after the commit that removed
     inert. */
  useEffect(() => {
    if (!gateOpen) return undefined;
    const previous = document.activeElement;
    gateReturnRef.current = previous instanceof HTMLElement ? previous : null;
    gateRef.current?.focus();
    return () => {
      gateReturnRef.current?.focus();
      gateReturnRef.current = null;
    };
  }, [gateOpen]);

  /* The hold is a physical freeze, not a clamp. Re-pinning scrollY from a
     scroll listener always loses a few pixels to momentum between events, and
     in those pixels the next section shows through: it paints its own white
     background, and the page's takeover green sits behind sections rather
     than over them. Taking the body out of flow removes the scroll entirely,
     so there is nothing to lose pixels to.
     The offset is what keeps the view still: the body moves up by exactly the
     scroll position it had, so every element lands where it already was. */
  const freezeBody = useCallback((exactY) => {
    if (frozenAtRef.current !== null) return;
    /* Freeze at the band's true offset, not wherever the entry scroll
       happened to stop. The settle tolerance is a few pixels, and with the
       band sized to exactly one viewport those pixels come off its bottom
       edge and show the next section through the gap. */
    const y = typeof exactY === 'number' ? Math.round(exactY) : window.scrollY;
    frozenAtRef.current = y;
    /* The page scrollbar goes away with the scroll. Pad by its width so the
       content does not jump sideways at the moment of the freeze; the fixed
       navbar reads the same value through --snr-sbw, since a fixed element
       ignores the body's padding. */
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.setProperty('--snr-sbw', `${Math.max(0, sbw)}px`);
    const b = document.body.style;
    b.position = 'fixed';
    b.top = `-${y}px`;
    b.left = '0';
    b.right = '0';
    b.width = '100%';
    if (sbw > 0) b.paddingRight = `${sbw}px`;
  }, []);

  const unfreezeBody = useCallback(() => {
    if (frozenAtRef.current === null) return;
    const y = frozenAtRef.current;
    frozenAtRef.current = null;
    const b = document.body.style;
    b.position = '';
    b.top = '';
    b.left = '';
    b.right = '';
    b.width = '';
    b.paddingRight = '';
    document.documentElement.style.removeProperty('--snr-sbw');
    /* Restoring the scroll is the fiddliest part of the whole freeze. While
       the body is fixed the document's scroll extent collapses to about one
       viewport, and clearing position:fixed does not settle it synchronously,
       so a scrollTo issued straight afterwards gets clamped to single digits
       and the real jump lands a frame or more later. That late jump then
       reads as a large downward scroll and pulls the visitor back into the
       lock they just left. Reading scrollHeight forces the extent to settle;
       the retry covers the engines where one read is not enough. */
    const root = document.documentElement;
    const restore = () => {
      programmaticRef.current = true;
      lastYRef.current = y;
      /* globals.css sets scroll-behavior: smooth on the root, which turned
         this restore into a ~600ms animation. Every frame of it looked like
         the visitor scrolling down toward the band, so the lock re-armed
         before the restore had even finished. It has to be one jump. */
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo({ top: y, behavior: 'instant' });
      root.style.scrollBehavior = previous;
    };
    void root.scrollHeight;
    restore();
    if (Math.abs(window.scrollY - y) > 2) requestAnimationFrame(restore);
  }, []);

  /* Takeover lock manager. One effect owns every listener and its cleanup;
     passive:false only where preventDefault is actually needed. The body
     class drives the page and navbar recolour over in sonar-band.css. */
  useEffect(() => {
    const band = bandRef.current;
    if (!band || isPage) return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    const bandTop = () => band.getBoundingClientRect().top + window.scrollY;

    let settleTimer = null;
    /* Cancels the entry glide (animateWindowScroll). Replaced on each engage. */
    let cancelGlide = () => {};
    /* Lets the page ground cross-fade into and out of the takeover green
       instead of switching on one frame. A separate class from snr-takeover,
       because the transition has to be present BEFORE the colour changes in
       both directions; on snr-takeover itself it would exist only on entry. */
    document.documentElement.classList.add('snr-takeover-fade');
    document.body.classList.add('snr-takeover-fade');
    /* Both elements: body carries the class the stylesheet scopes off, and
       html is what paints the canvas behind rubber-band overscroll. */
    const setLock = (on) => {
      lockedRef.current = on;
      setLockedIn(on);
      /* html and body are outside React's tree, so they are set here. The
         band's own snr-frozen / snr-composed classes are NOT: React owns that
         element's className and would wipe an imperative toggle on the next
         render, which is exactly what happened the first time this was
         written. They ride lockedIn and composed in the JSX instead. */
      document.body.classList.toggle('snr-takeover', on);
      document.documentElement.classList.toggle('snr-takeover', on);
      if (!on) band.scrollTop = 0;
    };

    const endSettle = () => {
      settlingRef.current = false;
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
    };

    const release = () => {
      /* Unfreeze first: it restores the real scroll position, and doing it
         after the class removal would paint one frame of the page at scroll 0. */
      cancelGlide();
      unfreezeBody();
      endSettle();
      /* A lock left by hand is no longer the upward-arrival lock. */
      fromBelowRef.current = false;
      setLock(false);
    };

    /* Nov 12, upward arrival. upHold swallows the tail of the gesture that
       carried the visitor up into the band: without it, the trackpad inertia
       (or a held key, or the finger still on the glass) reads as "upward
       intent at the band's top" the moment the lock lands and releases it
       again before the demo can start. It clears on the next fresh gesture.
       anchorJump marks a scroll the browser is running for an in-page link,
       which must pass over the band without arming it. */
    let upHold = false;
    let lastWheelAt = 0;
    let anchorJump = false;
    let anchorTimer = null;
    const markAnchorJump = () => {
      anchorJump = true;
      if (anchorTimer) clearTimeout(anchorTimer);
      anchorTimer = setTimeout(() => {
        anchorJump = false;
      }, 1200);
    };

    const engage = (fromBelow = false) => {
      if (lockedRef.current || dismissedRef.current) return;
      fromBelowRef.current = fromBelow;
      upHold = fromBelow;
      setLock(true);
      settlingRef.current = true;
      const target = bandTop();
      programmaticRef.current = true;
      if (reduced.matches) {
        /* An instant jump emits no settling scroll event to catch. */
        window.scrollTo({ top: target, behavior: 'instant' });
        endSettle();
        freezeBody(target);
        return;
      }
      /* The glide. Native smooth scroll has no fixed duration and no end
         event, so the old lock froze the body on a 900ms deadline that could
         land mid-glide: the visible jump at the moment of lock. This runs an
         ease-out to an exact last frame and freezes there, continuing the
         visitor's own downward momentum instead of stalling it. */
      const distance = Math.abs(target - window.scrollY);
      const duration = Math.max(420, Math.min(820, 380 + distance * 0.45));
      cancelGlide();
      cancelGlide = animateWindowScroll(target, {
        duration,
        onDone: () => {
          endSettle();
          if (lockedRef.current) freezeBody(target);
        },
      });
      /* Backstop only: a glide cut short (tab hidden, rAF throttled) must
         still end locked rather than green and scrollable. */
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        cancelGlide();
        endSettle();
        if (lockedRef.current) freezeBody(bandTop());
      }, duration + 400);
    };

    lastYRef.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const goingDown = y > lastYRef.current;
      const goingUp = y < lastYRef.current;
      lastYRef.current = y;
      /* An anchor jump is still running: keep the flag up until the scroll
         has been quiet for a beat. */
      if (anchorJump) {
        if (anchorTimer) clearTimeout(anchorTimer);
        anchorTimer = setTimeout(() => {
          anchorJump = false;
        }, 220);
      }
      /* A scroll we caused ourselves is not the visitor asking for anything. */
      if (programmaticRef.current && !lockedRef.current) {
        programmaticRef.current = false;
        return;
      }
      if (lockedRef.current) {
        /* The entry scroll is the only scrolling that happens while locked.
           The moment it lands on the band, the body is frozen and no further
           scroll events arrive at all, so there is no clamp branch: there is
           nothing left to clamp. */
        const target = bandTop();
        if (settlingRef.current && Math.abs(y - target) < 4) {
          /* Within a frame of the end: stop the glide so it cannot issue a
             scrollTo against the frozen body. */
          cancelGlide();
          programmaticRef.current = false;
          endSettle();
          freezeBody(target);
        }
        return;
      }
      /* Arm when the band's top crosses the upper third on the way down. */
      const rect = band.getBoundingClientRect();
      if (goingDown && rect.top <= window.innerHeight * 0.33) {
        engage();
        return;
      }
      /* Nov 12: arm on the way UP too, while the demo has not played yet. A
         visitor who jumped past the band (the nav's Quant link, the arrow)
         and scrolls back up used to meet it unlocked and uncomposed, with
         the demo playing in the wrong geometry. Now the band locks in as it
         does from above, plays the Lockheed Martin ping once, and lets go.
         The line is the band's bottom crossing mid-screen: earlier than the
         60% the resting-view demo waits for, so the lock always wins.
         Skipped on the unlocked tier, during an anchor jump, and once the
         demo or a real ping has run. */
      if (
        goingUp &&
        !anchorJump &&
        !demoDoneRef.current &&
        !hasPingedRef.current &&
        band.dataset.tier !== 'unlocked' &&
        rect.top < -4 &&
        rect.bottom >= window.innerHeight * 0.5
      ) {
        dismissedRef.current = false;
        engage(true);
      }
    };

    /* While locked the wheel drives the BAND, never the page. Leaving the
       default action to the browser made the band scroll only when the
       pointer happened to be over it, and scroll the page underneath (then
       get yanked back by the clamp) when it was not. Taking the delta and
       applying it ourselves makes it deterministic and jitter-free. */
    /* With the body frozen the page cannot move, so this is no longer about
       blocking it. It drives the band's own scroll and reads exit intent. */
    const onWheel = (e) => {
      const now = performance.now();
      const sinceLast = now - lastWheelAt;
      lastWheelAt = now;
      if (!lockedRef.current) return;
      if (upHold) {
        /* A pause in the wheel stream after the glide has landed is a new
           gesture: from here upward intent releases as usual. */
        if (!settlingRef.current && sinceLast > 220) {
          upHold = false;
        } else {
          if (e.cancelable) e.preventDefault();
          return;
        }
      }
      /* Oct 15: a wheel over a panel that scrolls on its own (the research
         brief, the sourced matches) belongs to that panel. While it can
         still move in the wheel's direction the browser scrolls it natively;
         at its edge the event is swallowed, so the band never moves and the
         lock is never released from inside a panel. */
      const inner = innerScroller(e.target, band);
      if (inner) {
        const canMove =
          e.deltaY < 0
            ? inner.scrollTop > 0
            : inner.scrollTop + inner.clientHeight < inner.scrollHeight - 1;
        if (!canMove) e.preventDefault();
        return;
      }
      /* Mid-glide, a wheel tick would fight the animation frame by frame and
         read as judder. The glide is under a second; hold input until it
         lands. */
      if (settlingRef.current) {
        e.preventDefault();
        return;
      }
      const max = band.scrollHeight - band.clientHeight;
      if (e.deltaY > 0) {
        if (max > 0) {
          e.preventDefault();
          band.scrollTop = Math.min(max, band.scrollTop + e.deltaY);
        }
      } else if (e.deltaY < 0) {
        if (band.scrollTop > 0) {
          e.preventDefault();
          band.scrollTop = Math.max(0, band.scrollTop + e.deltaY);
        } else if (e.deltaY < -8) {
          /* At the band's own top, upward intent is a request to leave. */
          release();
        }
      }
    };

    let touchY = null;
    let touchX = null;
    /* Whether the gesture began inside the deck. Captured on touchstart, not
       recomputed per move: once a swipe is under way the target can change. */
    let inDeck = false;
    const onTouchStart = (e) => {
      touchY = e.touches?.[0]?.clientY ?? null;
      touchX = e.touches?.[0]?.clientX ?? null;
      /* A new touch after the glide has landed ends the upward-arrival hold. */
      if (upHold && !settlingRef.current) upHold = false;
      const deck = colsRef.current;
      inDeck = Boolean(deck && e.target instanceof Node && deck.contains(e.target));
    };
    const onTouchMove = (e) => {
      if (lockedRef.current && settlingRef.current && e.cancelable) {
        /* Same as the wheel: a finger dragging against the glide judders. */
        e.preventDefault();
        return;
      }
      if (!lockedRef.current || settlingRef.current || touchY === null) return;
      if (upHold) {
        /* Still the drag that carried the visitor in. */
        if (e.cancelable) e.preventDefault();
        return;
      }
      const dy = (e.touches?.[0]?.clientY ?? touchY) - touchY;
      const dx = (e.touches?.[0]?.clientX ?? touchX ?? 0) - (touchX ?? 0);
      const insideBand = band.contains(e.target);

      /* Inside the deck, the default is the feature. The deck's horizontal
         snap scrolling and each slide's vertical scrolling both need it, and
         the body is frozen anyway, so nothing here can move the page. */
      if (inDeck) {
        /* A release still has to be possible from a slide's top, but only for
           a gesture that is clearly vertical: a swipe between slides is not a
           request to leave the band. */
        const verticalIntent = Math.abs(dy) > 1.5 * Math.abs(dx);
        if (verticalIntent && dy > 24) {
          const slide = e.target instanceof Element ? e.target.closest('.snr-cols > *') : null;
          if (!slide || slide.scrollTop <= 0) release();
        }
        return;
      }

      /* The frozen body cannot scroll, but a touch that overscrolls the band
         still triggers the browser's rubber band. Blocking at the band's
         bottom is what keeps that from showing anything underneath. A
         horizontal swipe never counts as either gesture. */
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      if (horizontal) return;
      const atBottom = band.scrollTop + band.clientHeight >= band.scrollHeight - 2;
      if (dy < 0) {
        if (!insideBand || atBottom) e.preventDefault();
      } else if (dy > 24) {
        /* Upward swipe releases only from the band's own top, so a visitor
           reading the middle of a tall band is not thrown out of it. */
        if (!insideBand || band.scrollTop <= 2) release();
      }
    };

    const DOWN_KEYS = new Set(['ArrowDown', 'PageDown', 'End', ' ']);
    const UP_KEYS = new Set(['ArrowUp', 'PageUp', 'Home']);
    const onKeyDown = (e) => {
      if (!lockedRef.current) return;
      const t = e.target;
      const typing =
        t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (typing) return; /* the ping bar stays typeable, space included */
      if (upHold) {
        /* A held Up or PageUp that scrolled the visitor in is still
           repeating. A fresh press (not a repeat) is a new gesture. */
        if (e.repeat || settlingRef.current) {
          if (UP_KEYS.has(e.key) || DOWN_KEYS.has(e.key)) e.preventDefault();
          return;
        }
        upHold = false;
      }
      const max = band.scrollHeight - band.clientHeight;
      const step = e.key === 'PageDown' || e.key === 'PageUp' ? band.clientHeight * 0.9 : 120;
      if (DOWN_KEYS.has(e.key)) {
        e.preventDefault();
        if (max > 0)
          band.scrollTop = Math.min(max, band.scrollTop + (e.key === 'End' ? max : step));
      } else if (UP_KEYS.has(e.key)) {
        if (band.scrollTop > 0) {
          e.preventDefault();
          band.scrollTop = e.key === 'Home' ? 0 : Math.max(0, band.scrollTop - step);
        } else {
          release();
        }
      }
    };

    /* An in-page anchor would fight the clamp and lose, stranding the
       visitor on the band with the wrong target under them. */
    /* #sonar is the one anchor that asks to arrive ON the band, not past it
       (the top nav's Sonar link). It re-arms the lock and runs the same entry
       glide a scroll onto the band does, so the visitor lands in the takeover
       exactly as if they had scrolled here. */
    const arriveOnBand = () => {
      if (lockedRef.current) return;
      dismissedRef.current = false;
      engage();
    };

    const onHashChange = () => {
      if (window.location.hash === '#sonar') {
        arriveOnBand();
        return;
      }
      dismissedRef.current = true;
      markAnchorJump();
      release();
    };

    /* A click on an in-page anchor (the nav's FAQ link, say) is a request to
       go past the band. Release and stand the lock down BEFORE the browser
       starts scrolling, in the capture phase: waiting for hashchange was too
       late (the glide had already engaged the lock on the way down), and a
       link to a hash the URL already has fires no hashchange at all. */
    const onAnchorClick = (e) => {
      const a = e.target instanceof Element ? e.target.closest('a[href*="#"]') : null;
      if (!a) return;
      let url;
      try {
        url = new URL(a.getAttribute('href'), window.location.href);
      } catch {
        return;
      }
      if (url.pathname !== window.location.pathname || !url.hash || url.hash === '#') return;
      if (url.hash === '#sonar') {
        /* Take the jump away from the browser: its native smooth scroll would
           race the entry glide. The URL still gets the hash, without firing a
           hashchange. */
        e.preventDefault();
        if (window.location.hash !== '#sonar') window.history.pushState(null, '', '#sonar');
        requestAnimationFrame(arriveOnBand);
        return;
      }
      dismissedRef.current = true;
      markAnchorJump();
      release();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('click', onAnchorClick, true);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', onHashChange);

    /* Arriving from another page on /#sonar: the browser has already jumped
       to the band, so no downward scroll will ever cross the arming line. */
    let arriveFrame = 0;
    if (window.location.hash === '#sonar') arriveFrame = requestAnimationFrame(arriveOnBand);

    return () => {
      if (arriveFrame) cancelAnimationFrame(arriveFrame);
      if (settleTimer) clearTimeout(settleTimer);
      if (anchorTimer) clearTimeout(anchorTimer);
      cancelGlide();
      document.documentElement.classList.remove('snr-takeover-fade');
      document.body.classList.remove('snr-takeover-fade');
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('click', onAnchorClick, true);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hashchange', onHashChange);
      document.body.classList.remove('snr-takeover');
      document.documentElement.classList.remove('snr-takeover');
      /* Unconditional: a route change that unmounts this section must never
         leave a fixed body behind, which would look like a dead page. */
      unfreezeBody();
    };
  }, [freezeBody, unfreezeBody, isPage]);

  /* Reveal an answer one character at a time. Sequential across the three
     paragraphs falls out of revealing the joined string: each paragraph slices
     what is left after the ones before it. */
  const startTypewriter = useCallback((text) => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !text) {
      setTyped(-1);
      return () => {};
    }
    setTyped(0);
    const total = text.length;
    /* Time-based, word-snapped reveal.
       The old version stepped 12 characters every 16ms on a setInterval: a
       dropped timer tick stalled the text, a catch-up tick jumped it, and a
       word was routinely cut in half mid-frame ("Lockh"). Now progress is a
       function of elapsed time on requestAnimationFrame, so a slow frame
       costs nothing but that frame, and the visible text always ends on a
       whole word.
       The duration scales with length inside a band (about 620 chars/s) so a
       short answer is not slow and a long one finishes while the stage 2
       cards are still landing. A sine ease at both ends: the text eases in
       as the loader fades out, and eases into place as the orbital arrives. */
    const duration = Math.max(1400, Math.min(2600, (total / 620) * 1000));
    const bounds = [];
    for (let i = 0; i < total; i += 1) {
      if (/\s/.test(text[i]) && !/\s/.test(text[i - 1] || ' ')) bounds.push(i);
    }
    bounds.push(total);
    /* Phones repaint every other frame: the same curve, half the commits. */
    const phone =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(max-width: 1023px)').matches;
    let raf = 0;
    let start = 0;
    let frame = 0;
    let shown = 0;
    let b = 0;
    const step = (now) => {
      if (!start) start = now;
      frame += 1;
      const t = Math.min(1, (now - start) / duration);
      if (t >= 1) {
        setTyped(-1);
        return;
      }
      if (!phone || frame % 2 === 0) {
        const eased = 0.5 - Math.cos(Math.PI * t) / 2;
        const target = eased * total;
        while (b < bounds.length - 1 && bounds[b + 1] <= target) b += 1;
        const next = bounds[b] <= target ? bounds[b] : shown;
        if (next !== shown) {
          shown = next;
          setTyped(next);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* The auto-demo. It runs once per visit, the first time the lock engages on
     a visitor who has not typed their own ping, and it costs nothing: the
     endpoint is cached for a day, so the Haiku call behind it is paid about
     once daily across every visitor rather than once each.
     The result lands in the same `live` state a real ping uses, so relevance,
     the dossier stage and the arrow all flow through one path. */
  useEffect(() => {
    /* hasPinged is read through a ref, never a dep. The demo SETS it, so
       listing it here made the effect tear itself down mid-fetch: alive went
       false, the result was discarded, and the panel sat on the sweep
       skeleton forever. */
    if (!demoArmed || demoStartedRef.current || hasPingedRef.current) return undefined;
    demoStartedRef.current = true;
    let alive = true;
    let stopType = () => {};

    const DEMO_QUERY = 'Lockheed Martin';
    const PRESS_MS = 150;
    /* Oct 18: the same beat on every entry path. The demo waits for the entry
       glide to land (when there is one, polled rather than guessed), then a
       fixed 320ms, so a visitor who scrolled in and one who loaded in place
       see the typing start the same way. Capped at 1.5s of waiting. */
    const BEAT_MS = 320;
    const whenSettled = () =>
      new Promise((resolve) => {
        const t0 = Date.now();
        const poll = () => {
          if (!settlingRef.current || Date.now() - t0 > 1500) resolve();
          else timers.push(setTimeout(poll, 50));
        };
        poll();
      });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timers = [];
    let pointer = null;
    const wait = (ms) =>
      new Promise((resolve) => {
        timers.push(setTimeout(resolve, reduce ? 0 : ms));
      });

    /* Typing cadence. A fixed 70ms per key reads as a machine; a person types
       in bursts, slows at word boundaries and on capitals. Seeded (never
       Math.random) so every visitor sees the same take. */
    const keyDelay = (i) => {
      const x = Math.sin((i + 1) * 12.9898 + 78.233) * 43758.5453;
      const jitter = x - Math.floor(x);
      const ch = DEMO_QUERY[i] || '';
      const next = DEMO_QUERY[i + 1] || '';
      let ms = 52 + jitter * 46;
      if (ch === ' ') ms += 70;
      if (/[A-Z]/.test(next)) ms += 35;
      return ms;
    };

    /* Beat 1: the query types into the real field, one character at a time. */
    const typeQuery = async () => {
      if (reduce) {
        setQueryValue(DEMO_QUERY);
        return;
      }
      for (let i = 1; i <= DEMO_QUERY.length; i += 1) {
        if (!alive || userTookOverRef.current) return;
        setQueryValue(DEMO_QUERY.slice(0, i));
        await wait(keyDelay(i - 1));
      }
    };

    /* Beat 2: the pointer appears where the eye already is (just past the
       typed text) and travels to the Ping button like a hand would: reaction
       pause, a shallow arc, minimum-jerk speed straight onto the word "Ping",
       a dwell, then the press. Oct 18: no overshoot and correction; it read
       as the pointer missing the button and doubling back. Positions are measured off the
       form, which is the cursor's positioning context, so it lands on the
       button at any width. Driven by rAF on the element, not React state. */
    const movePointer = async () => {
      const btn = pingBtnRef.current;
      const form = formRef.current;
      const input = inputRef.current;
      const el = cursorRef.current;
      if (!btn || !form || !el) return;
      const b = btn.getBoundingClientRect();
      const f = form.getBoundingClientRect();
      /* Aim at the word "Ping" itself (the glyphs, measured with a Range).
         Oct 18 (second pass): the arrow's TIP used to land on the word's
         centre, which left the arrow's body (it hangs about 10px right and
         14px down of the tip) over "ng" and past the word's right edge, so
         the pointer read as having overshot the button. The tip now lands
         40% of the way into the word and 2px above its middle: the body
         then sits over the word's centre and no part of the arrow extends
         past the "g". The SVG is positioned by its top-left corner; its tip
         is at (5, 3) of a 24-unit box, read off the rendered size (CSS
         width/height, not the rect, so a leftover press scale cannot skew
         it). Falls back to the button's centre if the label cannot be
         measured. */
      const word = wordRect(btn, 'Ping') || b;
      const cs0 = window.getComputedStyle(el);
      const size = parseFloat(cs0.width) || 18;
      const tipX = size * (5 / 24);
      const tipY = (parseFloat(cs0.height) || size) * (3 / 24);
      const AIM_X = 0.4;
      const to = {
        x: word.left + word.width * AIM_X - f.left - tipX,
        y: word.top + word.height / 2 - 2 - f.top - tipY,
      };
      /* Re-read every frame by humanPointer: the word's offset inside the
         button is fixed at the start (the label swaps to "Pinging" on the
         press, so it is not re-measured), and the button's own position is
         live, so a layout shift mid-travel cannot make the pointer miss. */
      /* Layout offsets, not getBoundingClientRect: the press scales the
         button to 0.95, which would move its rect (and so the target) ~3px
         under the pointer mid-press. The form is the button's offset
         parent; the rect path is only a fallback. */
      const btnBox = () =>
        btn.offsetParent === form
          ? { x: btn.offsetLeft, y: btn.offsetTop }
          : (() => {
              const bb = btn.getBoundingClientRect();
              const ff = form.getBoundingClientRect();
              return { x: bb.left - ff.left, y: bb.top - ff.top };
            })();
      const box0 = btnBox();
      const offX = to.x - box0.x;
      const offY = to.y - box0.y;
      const liveTo = () => {
        const bx = btnBox();
        return { x: bx.x + offX, y: bx.y + offY };
      };
      if (reduce) {
        setCursorLive(true);
        el.style.transform = `translate3d(${to.x}px, ${to.y}px, 0)`;
        el.style.opacity = '0.95';
        setBtnPressed(true);
        timers.push(setTimeout(() => setBtnPressed(false), PRESS_MS));
        return;
      }
      /* Start just past the end of the typed text: a canvas measure of the
         input's own font, so the start point follows the copy at any width. */
      let textEnd = 0;
      if (input) {
        const cs = window.getComputedStyle(input);
        const ctx = document.createElement('canvas').getContext('2d');
        if (ctx) {
          ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          textEnd = ctx.measureText(DEMO_QUERY).width;
        }
        const ir = input.getBoundingClientRect();
        textEnd = Math.min(
          ir.right - f.left - 24,
          ir.left - f.left + parseFloat(cs.paddingLeft || '0') + textEnd + 18,
        );
      }
      const from = {
        x: Math.max(12, textEnd || to.x - 220),
        y: b.top - f.top + b.height * 0.78,
      };
      setCursorLive(true);
      pointer = humanPointer(el, from, liveTo, {
        isCancelled: () => !alive || userTookOverRef.current,
        onPress: () => {
          setBtnPressed(true);
          timers.push(setTimeout(() => setBtnPressed(false), PRESS_MS));
        },
      });
      await pointer.done;
      /* A hand lets go of the mouse once the click lands; the pointer fades
         rather than parking on the button for the rest of the visit. */
      timers.push(setTimeout(hideDemoCursor, 700));
    };

    /* Oct 16: the answer is fetched WHILE the query types, not after the
       click. Fetching after the click put the stacked-block loader on screen
       between the press and the answer on every visit, which read as the
       brief flashing away and a cube bouncing before the text came back. The
       endpoint is cached for a day, so by the time the pointer has pressed
       Ping the answer is almost always already here. The loader now shows
       only if it is not, and only after a short grace, so a fast answer never
       flashes it for a frame. Settles to { res, data } or null, never throws. */
    /* The version is the cache-buster. /api/landing/demo-ping caches for a
       day, so a response produced before a pipeline fix keeps serving for up
       to 24h after the deploy that fixed it. Bumping this asks for a
       different URL, which is a different cache entry. */
    let answerPromise = null;
    const prefetch = () => {
      if (!answerPromise) {
        answerPromise = fetch('/api/landing/demo-ping?v=10')
          .then(async (res) => ({ res, data: await res.json().catch(() => null) }))
          .catch(() => null);
      }
      return answerPromise;
    };
    const LOADER_GRACE_MS = 260;

    const timer = setTimeout(
      async () => {
        if (!alive || userTookOverRef.current) return;
        prefetch();
        await whenSettled();
        await wait(BEAT_MS);
        if (!alive || userTookOverRef.current) return;
        await typeQuery();
        if (!alive || userTookOverRef.current) return;
        await movePointer();
        if (!alive || userTookOverRef.current) return;

        hasPingedRef.current = true;
        setLastQuery(DEMO_QUERY);
        /* hasPinged and the answer land in the same commit when the answer is
           already here. Set alone, hasPinged with no answer and no request in
           flight reads as a failed ping and would flash the error layer. If
           the answer is still on its way after the grace, the loader takes
           over until it lands. */
        const early = await Promise.race([
          prefetch().then((out) => ({ out })),
          new Promise((resolve) => {
            timers.push(setTimeout(() => resolve(null), LOADER_GRACE_MS));
          }),
        ]);
        if (!alive) return;
        setHasPinged(true);
        if (!early) setPinging(true);
        try {
          const out = early ? early.out : await prefetch();
          if (!alive) return;
          if (!out) throw new Error('demo fetch failed');
          const { res, data } = out;
          if (res.ok && data?.answer) {
            setLive({
              answer: data.answer,
              sources: data.sources || [],
              relevance: data.relevance || null,
              dossier: data.dossier || null,
              grounded: data.grounded !== false,
              webUsed: Boolean(data.webUsed),
              webSources: data.webSources || [],
              remaining: null,
            });
            /* Same bump the user path makes. Without it the dossier rows keep
             their master-timeline classes, which live mode freezes, and the
             card renders its header over three invisible rows. */
            setPingPulse((n) => n + 1);
            stopType = startTypewriter(data.answer);
          } else {
            setPingError('The demo could not load. Run a ping of your own on the Datasets page.');
            setDemoFailed(true);
          }
          demoDoneRef.current = true;
        } catch {
          if (alive) {
            setPingError('The demo could not load. Run a ping of your own on the Datasets page.');
            setDemoFailed(true);
            demoDoneRef.current = true;
          }
        } finally {
          if (alive) setPinging(false);
        }
      },
      /* Starts as the entry glide lands, not under it (whenSettled above).
         Two motions at once (the page gliding and the field typing) read as
         a stutter; one after the other reads as a single gesture. */
      0,
    );

    return () => {
      alive = false;
      clearTimeout(timer);
      timers.forEach(clearTimeout);
      pointer?.cancel();
      stopType();
      /* A demo cancelled mid-flight by a release never reported anything, so
         it must not count as having run. Leaving demoStartedRef set meant the
         next lock skipped the demo, nothing ever resolved, and the arrow
         never appeared: the visitor was locked in with no way down. */
      if (!demoDoneRef.current) demoStartedRef.current = false;
    };
  }, [demoArmed, startTypewriter, hideDemoCursor]);

  /* The deadline that guarantees a way down, in its own effect so it re-arms
     on every lock. It used to live inside the demo effect, where a release
     cleared it and the early return on the next lock never set it again. */
  useEffect(() => {
    if (!lockedIn || deadlinePassed) return undefined;
    const t = setTimeout(() => setDeadlinePassed(true), 14000);
    return () => clearTimeout(t);
  }, [lockedIn, deadlinePassed]);

  /* Stage 2 follows the type-out, and the arrow follows stage 2. A ping that
     failed still opens the way down, just without the stage. */
  /* Stage 2 engages the moment an answer lands, not when the type-out
     finishes: the orbital shrink, the dossier slide and the cards' entrance
     all run WHILE the paragraphs are still typing. */
  useEffect(() => {
    if (!live) return undefined;
    /* Gated on an answer, not on a resolved company. Requiring the dossier
       meant a failed name resolution silently did nothing at all: the band
       kept the demo composition and the whole stage looked broken rather
       than partial. With sources alone the dossier still centres and the
       orbital still shrinks; the cards below render only where there is
       data for them. */
    const staging = Boolean(live.dossier || live.sources?.length);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    /* One choreography, in order, so the eye has one thing to follow:
         0ms       the loader fades and the first words of the answer appear
         STAGE_LEAD the dossier glides in from the edge (FLIP, 900ms)
         +120ms   its rows populate top to bottom, 80ms apart
         +160ms   the chart card lands, +320ms the news card
         last     the orbital fades in, then the arrow
       The lead is what was missing: everything used to start on the same
       frame as the first character, so the text, the card glide and the row
       pops competed for attention and read as one jolt. */
    const lead = staging && !reduced ? STAGE_LEAD_MS : 0;
    const go = setTimeout(() => {
      /* FLIP, step 1 ("First"): the dossier's position as it stands NOW,
         while it is still poking in at the edge, read before React applies
         .snr-stage2. The layout effect below reads the "Last" rect after the
         class lands and plays the difference back as a transform. */
      if (staging) flipFirstRef.current = readSettledRect(dossierRef.current);
      setStage2(staging);
    }, lead);
    /* Settle after the last card is down rather than after the whole
       sequence: the arrow's job is to say the answer has arrived, and waiting
       on the orbital's fade would hold it back after everything readable is
       in place. */
    /* lead, then the news card's delay (1200ms) and its 900ms entrance. */
    const t = setTimeout(() => setStage2Settled(true), staging ? lead + 2200 : 0);
    return () => {
      clearTimeout(go);
      clearTimeout(t);
    };
  }, [live]);

  /* The orbital arrives last, after the news card has landed.
     -------------------------------------------------------------------------
     Ordering by listening rather than by a second hardcoded delay: the news
     card's own transitionend is the real "the sequence is done" signal, and
     it stays correct if the stagger is ever retuned in the stylesheet.

     The timer is a floor, not a duplicate. transitionend does not fire when
     the stack never mounts (a dossier with no fundamentals, news or Echo
     entries), when the tab is backgrounded across the whole transition, or
     under reduced motion where there is no transition at all — and in every
     one of those cases the orbital still has to appear. */
  useEffect(() => {
    if (!stage2) {
      setOrbitalUp(false);
      return undefined;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setOrbitalUp(true);
      return undefined;
    }

    let done = false;
    const raise = () => {
      if (done) return;
      done = true;
      setOrbitalUp(true);
    };

    /* The news card's 1200ms delay + 900ms duration, plus a frame's grace. */
    const t = window.setTimeout(raise, 2160);
    /* The news card when there is one, the chart card when the dossier had no
       news or Echo entries to show. Whichever is last to land is the signal.
       `animationend`, not `transitionend`: the cards mount with .snr-stage2
       already on them, so their entrance is a keyframe. */
    const stack = colsRef.current?.querySelector('.snr-stack');
    const lastCard = stack?.querySelector('.snr-news') || stack?.querySelector('.snr-fund');
    const onEnd = (e) => {
      if (e.animationName !== 'snrCardIn') return;
      raise();
    };
    lastCard?.addEventListener('animationend', onEnd);

    return () => {
      done = true;
      window.clearTimeout(t);
      lastCard?.removeEventListener('animationend', onEnd);
    };
  }, [stage2]);

  /* FLIP, step 2 and 3 ("Last" and "Invert").
     -------------------------------------------------------------------------
     The stage-2 move used to be a transition on max-width, margin-right,
     border-radius, top, right and width. Every one of those is a layout
     property, so the browser re-laid out the whole band on every frame of a
     450ms transition, and the chart and news cards — which were already
     animating on transform — were shoved around by the columns reflowing
     underneath them. That is the ragged motion.

     Now the layout change lands in ONE frame, and the movement is played back
     on the compositor: read where the dossier was, let it jump to where it
     belongs, immediately offset it back to where it was with a transform, and
     release that transform on the next frame. Nothing between those two
     frames is ever painted, so the jump is invisible and only `transform`
     animates.

     The card's final width applies at the instant of the swap rather than
     being scaled into place: scaling text costs a blurry frame on every step
     of the ease, and the rows are laid out at the final width before the
     move starts, so nothing re-flows during it. */
  useLayoutEffect(() => {
    if (!stage2) return undefined;
    const el = dossierRef.current;
    const first = flipFirstRef.current;
    flipFirstRef.current = null;
    if (!el || !first) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    /* Measured after the mount keyframe is settled: a running CSS animation
       both overrides an inline transform and skews getBoundingClientRect, so
       a FLIP against it would animate from the wrong place to the wrong
       place. */
    const last = readSettledRect(el);
    if (!last) return undefined;
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    /* Sub-pixel drift is not a move; animating it only costs a layer. */
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return undefined;

    el.style.willChange = 'transform';
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    /* Flush the inverted position so the release below is a change the
       browser can transition from, rather than being coalesced into one
       no-op style recalculation. */
    void el.offsetWidth;

    const raf = requestAnimationFrame(() => {
      /* Cleared, not re-stated: the stylesheet's own
         `transform var(--snr-flip-dur) var(--snr-flip-ease)` takes over, so
         the duration and easing have a single declaration site. */
      el.style.transition = '';
      el.style.transform = '';
    });

    const done = (e) => {
      if (e.propertyName !== 'transform') return;
      /* will-change holds a compositor layer for as long as it is set; it is
         a promise about the near future, not a decoration. */
      el.style.willChange = '';
    };
    el.addEventListener('transitionend', done);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('transitionend', done);
      el.style.willChange = '';
      el.style.transition = '';
      el.style.transform = '';
    };
  }, [stage2]);

  /* The measured spec, published as custom properties.
     -------------------------------------------------------------------------
     04-SPEC.md section 1 is a vertical budget whose every column sums exactly
     to its viewport height, and the lock only holds while that stays true. The
     arithmetic lives in sonar-geometry.js and is proven by
     `npm run check:sonar-budget`; this effect is only the wiring.

     Custom properties set on the node, not React inline styles, for the same
     reason as the orbital measurement below: the server cannot know the
     viewport, so anything the geometry touches would be a hydration mismatch
     if it arrived through the rendered markup. The stylesheet carries the 1440
     column as its defaults, so the first paint is already close and this only
     corrects it.

     The nav height is measured, never assumed. 07 C.1 is explicit about it,
     and the real bar is 64 on desktop and 56 on phones. */
  useEffect(() => {
    const band = bandRef.current;
    if (!band) return undefined;

    const apply = () => {
      const nav = document.querySelector('.navbar, nav');
      const navPx = nav ? Math.round(nav.getBoundingClientRect().height) : undefined;
      /* The composition is budgeted against the REAL viewport, and deliberately
         not shrunk for the cookie banner.

         It used to subtract --cookie-banner-height so the cards would clear the
         continue bar, which rides above the banner. That made the layout depend
         on a variable another component publishes, and the banner publishes a
         nonsense value whenever its element has no layout yet: it measures
         viewportH - rect.top, and an unlaid-out element has rect.top === 0, so
         the reserve came out as the whole viewport plus 80px. At 903px tall
         that is 983, and geometryFor(w, 903 - 983, 64) returns work: 0 and
         sub: 24 — a header-only card stack with a one-line subhead sitting in
         the top third of the band, which is exactly what shipped.

         The banner is a dismissible overlay and the bar lifts above it in CSS,
         so the composition should not resize for it at all. Not subtracting it
         also means nothing moves when the banner is dismissed. The cost is that
         while the banner is open the bar's translucent wash overlaps the bottom
         of the cards, which is the same overlay behaviour the round arrow it
         replaced always had, and it ends with the banner.

         The clamp stays even though bannerPx is 0, as the guard for whatever
         reaches this effect next: at most a quarter of the viewport, and never
         a budget below MIN_BUDGET_PX. A bad publish can no longer collapse the
         layout, whatever its source. */
      const MIN_BUDGET_PX = 640;
      const rawBanner =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--cookie-banner-height'),
        ) || 0;
      const clampedBanner = Math.min(Math.max(0, rawBanner), window.innerHeight * 0.25);
      const bannerPx = 0; /* see above; clampedBanner is the documented alternative */
      const budgetH = Math.max(MIN_BUDGET_PX, window.innerHeight - bannerPx);
      /* Nov 4: inside the app the results span exactly from the nav's Ezana
         logo to its logout icon, so the research brief's left edge and the
         far-right card's right edge line up with them. Measured from the
         rendered glyphs (the logo image and the logout <i>, not their tap
         boxes, which pad the icon by about 7px), relative to the band's own
         box. Off when either is missing (the landing and /datasets navs) or
         hidden (the phone nav puts logout in the drawer). */
      /* Nov 8: the landing nav frames the band too. There the left anchor is
         the Ezana logo's painted mark and the right anchor is the end of the
         "Become a Partner" text, so the Sonar eyebrow, headline, subhead,
         ping bar and research brief start under the logo, and the stock
         chart card ends under the last letter of "Become a Partner".
         The logo is drawn with object-fit: contain inside a fixed box, so
         its painted box (not the <img> box) is the left edge. The link is
         measured by its text (a Range), not its padded tap box. */
      const paintedBox = (img) => {
        const r = img.getBoundingClientRect();
        const nw = img.naturalWidth;
        const nh = img.naturalHeight;
        if (!nw || !nh || !r.width || !r.height) return r;
        const s = Math.min(r.width / nw, r.height / nh);
        const w = nw * s;
        const left = r.left + (r.width - w) / 2;
        return { left, right: left + w, width: w };
      };
      const textBox = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        range.detach?.();
        return r;
      };
      const anchorsFor = () => {
        const appLogo = document.querySelector(
          '#mainNav .nav-brand .nav-logo-img, #mainNav .nav-brand img',
        );
        /* Dec 6: the account icon now ends the nav row (the log out icon moved into it). */
        const logout = document.querySelector(
          '#mainNav .nav-account-btn i, #mainNav .nav-logout-btn i',
        );
        if (appLogo && logout) {
          return { l: appLogo.getBoundingClientRect(), r: logout.getBoundingClientRect() };
        }
        const landingLogo = document.querySelector(
          '.navbar .nav-container-centered .nav-brand img',
        );
        const partner = document.querySelector(
          '.navbar .nav-container-centered .nav-sign-in-wrap a[href="/auth/partner/apply"]',
        );
        if (landingLogo && partner) {
          return { l: paintedBox(landingLogo), r: textBox(partner) };
        }
        return null;
      };
      const frameFor = () => {
        const a = anchorsFor();
        if (!a) return { vw: window.innerWidth, frame: null };
        const b = band.getBoundingClientRect();
        /* Hidden anchors (the phone nav moves sign-in into the drawer) report
           zero width: fall back to the default box. */
        if (!a.l.width || !a.r.width) return { vw: window.innerWidth, frame: null };
        return { vw: b.width, frame: { left: a.l.left - b.left, right: b.right - a.r.right } };
      };
      const { vw, frame } = frameFor();
      const base = geometryFor(vw, budgetH, navPx, frame);
      /* On the Datasets page the band has no header or exit arrow, so their
         tracks collapse and the cards start at the top. */
      const g = isPage
        ? { ...base, nav: 0, eyebrow: 0, g1: 0, head: 0, g2: 0, sub: 0, g3: 0, arrow: 0, padTop: 8 }
        : base;

      if (process.env.NODE_ENV !== 'production' && g.work < 120) {
        console.warn('[sonar] budget collapsed', {
          innerHeight: window.innerHeight,
          rawBanner,
          clampedBanner,
          budgetH,
          work: g.work,
          sub: g.sub,
        });
      }

      const px = (k, v) => band.style.setProperty(k, `${Math.round(v * 100) / 100}px`);
      px('--snr-nav', g.nav);
      px('--snr-pad-top', g.padTop);
      px('--snr-eyebrow', g.eyebrow);
      px('--snr-g1', g.g1);
      px('--snr-head-h', g.head);
      px('--snr-head-fs', g.headFs);
      px('--snr-g2', g.g2);
      px('--snr-sub-h', g.sub);
      px('--snr-sub-fs', g.subFs);
      px('--snr-g3', g.g3);
      px('--snr-work', g.work);
      px('--snr-g4', g.g4);
      px('--snr-arrow', g.arrow);
      px('--snr-pad-bot', g.padBot);
      px('--snr-gutter', g.gutter);
      px('--snr-gutter-r', g.gutterR);
      band.dataset.navFramed = g.framed ? 'on' : 'off';
      px('--snr-content', g.content);
      px('--snr-head-max', g.headMax);
      px('--snr-col-l', g.colL);
      px('--snr-col-c', g.colC);
      px('--snr-col-r', g.colR);
      px('--snr-gap-col', g.gap);
      px('--snr-ping-h', g.pingH);
      px('--snr-syn-h', g.synH);
      px('--snr-chart-h', g.chartH);
      px('--snr-news-h', g.newsH);
      px('--snr-row-h', g.rowH);
      px('--snr-row-gap', g.rowGap);
      px('--snr-orb-rest', g.orbRest);
      px('--snr-orb-mini', g.orbMini);
      px('--snr-orb-icon', g.orbIcon);
      px('--snr-orb-icon-mini', g.orbIconMini);
      px('--snr-orb-hub', g.orbHub);
      px('--snr-orb-hub-mini', g.orbHubMini);
      px('--snr-orb-hub-label', g.orbHubLabel);
      px('--snr-orb-hub-label-mini', g.orbHubLabelMini);
      px('--snr-rest-region', g.restRegion);
      /* Resting placement of the sliced dossier, both derived from the live
         left column so the poke tracks the grid at every width. */
      px('--snr-poke-left', g.gutter + g.content - g.colL + 40);
      px('--snr-poke-w', g.colL + 60);

      /* Flags the stylesheet switches on, so a tier change is one attribute
         rather than a media query per rule. */
      band.dataset.tier = g.tier;
      /* /datasets lays the results out at natural height (see the Oct 19
         block in app/datasets/sonar/sonar.css), so rows keep their detail
         line and never scroll there. */
      band.dataset.rowDetail = isPage || g.rowDetail ? 'on' : 'off';
      band.dataset.rowsScroll = !isPage && g.rowsScroll ? 'on' : 'off';
      setUnlocked(g.tier === 'unlocked');
    };

    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    /* <html>'s inline style is where --cookie-banner-height is published and
       removed, with no resize event either way. The budget no longer reads it,
       but the observer stays: it is also how the band recovers from anything
       else that writes a custom property up there, and it costs one coalesced
       frame. Coalesced to one rAF so a burst of style writes is one re-apply. */
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        apply();
      });
    };
    const bannerWatch = new MutationObserver(schedule);
    bannerWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    /* The nav frame moves without a window resize when the nav's own box
       changes (the logo image or a webfont loading, a scrollbar appearing),
       so the nav is watched too. */
    const navNode = document.querySelector(
      '#mainNav .nav-container, .navbar .nav-container-centered',
    );
    const navWatch =
      navNode && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (navWatch) navWatch.observe(navNode);
    /* The "Become a Partner" text changes width when the webfont swaps in,
       which resizes nothing the observer sees, so re-measure once fonts land. */
    let alive = true;
    document.fonts?.ready
      ?.then(() => {
        if (alive) schedule();
      })
      .catch(() => {});
    return () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      if (raf) window.cancelAnimationFrame(raf);
      bannerWatch.disconnect();
      if (navWatch) navWatch.disconnect();
      alive = false;
    };
  }, [isPage]);

  /* Oct 25 (/datasets): the nav logo sits on the same left line as the ping
     bar's text. The x is published on <body> (never <html>, whose style
     attribute the geometry effect observes), and the Datasets sheet reads
     it for the nav container. Removed on unmount so no other page sees it. */
  useEffect(() => {
    if (!isPage) return undefined;
    const band = bandRef.current;
    if (!band) return undefined;
    const body = document.body;
    let raf = 0;
    const publish = () => {
      raf = 0;
      /* Nov 13: read the field on every pass. On an answer board the band's own bar gives way
         to the workspace's query bar (centre column), so there is no band field to line up
         with: the nav keeps the page padding, which the answered page matches. */
      const input = inputRef.current;
      /* Nov 21: an answer board (the universal shell) owns the canvas: the nav's account
         control ends on the shell's right edge, and the centred logo needs no x. */
      const shell = band.querySelector('.san .san-body');
      if (shell && shell.isConnected && shell.getBoundingClientRect().width > 0) {
        const right = shell.getBoundingClientRect().right;
        body.style.removeProperty('--snrp-logo-x');
        body.style.setProperty(
          '--snrp-nav-right',
          `${Math.max(0, Math.round(document.documentElement.clientWidth - right))}px`,
        );
        return;
      }
      /* Hidden behind deep research: nothing to line up with, and a zero
         rect would pull the nav logo to the edge. */
      if (
        !input ||
        !input.isConnected ||
        (!band.offsetParent && getComputedStyle(band).position !== 'fixed')
      ) {
        body.style.removeProperty('--snrp-logo-x');
        body.style.removeProperty('--snrp-nav-right');
        return;
      }
      const r = input.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(input).paddingLeft) || 0;
      const inner = band.querySelector('.snr-inner');
      const right = inner ? inner.getBoundingClientRect().right : window.innerWidth;
      body.style.setProperty('--snrp-logo-x', `${Math.max(0, Math.round(r.left + pad))}px`);
      body.style.setProperty(
        '--snrp-nav-right',
        `${Math.max(0, Math.round(document.documentElement.clientWidth - right))}px`,
      );
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(publish);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(band);
    window.addEventListener('resize', schedule);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', schedule);
      body.style.removeProperty('--snrp-logo-x');
      body.style.removeProperty('--snrp-nav-right');
    };
  }, [isPage]);

  /* Re-line the nav when the band comes back from behind deep research. */
  useEffect(() => {
    if (isPage && typeof window !== 'undefined') window.dispatchEvent(new Event('resize'));
  }, [hidden, isPage]);

  /* Stage 2 pins the orbital top-right with its top edge on the headline, and
     drops the stack below it by exactly the orbital's reach.

     Both numbers are measured, not guessed. The offsets depend on how the
     headline copy wraps, which depends on the width; the orbital's height
     depends on its own aspect at the stage-2 width. Two details matter:

     - The offset is taken against .snr-inner, not .snr-band. .snr-inner is
       position: relative, so IT is the containing block for the absolutely
       positioned radar column. Measuring from the band put the orbital the
       band's own top padding (96px) too low.
     - The stack's top clearance used to be a 300px constant. That was taller
       than the orbital actually reaches, and since the stack sits in a grid
       row the surplus inflated the whole band past the viewport. Deriving it
       from the same measurement is what lets the composition fit 768px. */
  useEffect(() => {
    if (!stage2) return undefined;
    /* Captured for the cleanup: by the time it runs the ref may already point
       somewhere else, and the two custom properties have to come off the node
       they were set on. */
    const bandNode = bandRef.current;
    const apply = () => {
      const eyebrow = eyebrowRef.current;
      const inner = innerRef.current;
      const band = bandRef.current;
      if (!eyebrow || !inner || !band) return;
      const innerTop = inner.getBoundingClientRect().top;
      /* The eyebrow row, not the headline. Aligning to the headline left the
         map only the space below it, which after the headline shrank was 134
         to 168px depending on the tier, and a map that small is specks. From
         the eyebrow row the header zone gives it 180. */
      const top = Math.round(eyebrow.getBoundingClientRect().top - innerTop);
      band.style.setProperty('--snr-orb-top', `${top}px`);

      const cols = colsRef.current;
      if (!cols) return;
      const colsTop = cols.getBoundingClientRect().top - innerTop;
      /* The orbital is sized to the room the header zone actually has: from
         its own top edge down to the work area, less a gap. Capped at 200 so
         it does not balloon on a tall screen.

         This replaced --snr-stack-pad, which measured how far the orbital
         overhung the work area and padded the right stack down by that much.
         That was right while the orbital docked above the stack inside the
         work area. It lives in the header zone now, so the overhang became a
         pad that pushed the stack past the work-area baseline and under the
         arrow row, which is what put the bottom-right arrow on top of the
         news card. Sizing the orbital to fit removes the overhang instead of
         compensating for it. */
      /* clamp(240, room, 280). The geometry puts `room` at 260 across the
         desktop anchors and between them, so the clamp is a guard rather than
         the thing doing the work.

         Never ABOVE the room actually measured, though. The short tier gives
         its header slack up first (g3 down to 16, subhead to one line), which
         leaves about 110px there — and a floor of 240 against 110 would paint
         the map straight over the top of the work area. The old floor of 180
         had the same flaw and the same overlap; taking the smaller of the two
         is what makes the floor safe to raise.

         Rounded to a whole pixel: the SVG's strokes, axis icons and dots are
         sized in screen pixels, and a fractional box lands them on half
         pixels where they render soft. */
      const room = Math.round(colsTop - top - 8);
      const size = Math.min(Math.max(240, Math.min(280, room)), room);
      band.style.setProperty('--snr-orb-size', `${Math.round(size)}px`);
    };
    apply();
    window.addEventListener('resize', apply);
    /* No ResizeObserver on the radar any more. It existed to re-measure the
       orbital's own box for the pad; the size above is derived from the header
       zone instead, so watching the element it sizes would only be a loop
       waiting to happen. */
    return () => {
      window.removeEventListener('resize', apply);
      bandNode?.style.removeProperty('--snr-orb-top');
      bandNode?.style.removeProperty('--snr-orb-size');
    };
  }, [stage2]);

  /* Dev-only alignment guard.
     -------------------------------------------------------------------------
     The three columns sharing a top and a bottom edge is the whole point of
     the stage-2 composition, and it is the kind of thing a single new rule
     can break silently months later. This measures it once the stage has
     settled and says so in the console if it drifts.

     Stripped from production builds by the NODE_ENV check, so it costs a
     dead branch and nothing else. */
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return undefined;
    if (!stage2) return undefined;
    const t = window.setTimeout(() => {
      const q = (sel) => document.querySelector(sel)?.getBoundingClientRect();
      const dossier = q('.snr-col-dossier');
      const fund = q('.snr-fund');
      const news = q('.snr-news');
      if (!dossier || !fund || !news) return;
      const deltas = {
        chartTopVsDossierTop: +(fund.top - dossier.top).toFixed(1),
        newsBottomVsDossierBottom: +(news.bottom - dossier.bottom).toFixed(1),
      };
      if (
        Math.abs(deltas.chartTopVsDossierTop) > 1 ||
        Math.abs(deltas.newsBottomVsDossierBottom) > 1
      ) {
        console.warn('[sonar] stage 2 misaligned', deltas);
      }
    }, 700);
    return () => window.clearTimeout(t);
  }, [stage2]);

  /* Part 3.5: ONE owner for the takeover classes and the freeze, mirroring
     lockedIn. The classes used to be toggled from three places, and a path
     that set them without freezing produced the state in the screenshot: a
     transparent nav over a page that still scrolled, so the bar overlapped
     the cards. Class and freeze cannot diverge if the same effect asserts
     both, including after a resize. */
  useEffect(() => {
    const band = bandRef.current;
    if (!lockedIn) {
      unfreezeBody();
      document.body.classList.remove('snr-takeover');
      document.documentElement.classList.remove('snr-takeover');
      return undefined;
    }
    const assert = () => {
      document.body.classList.add('snr-takeover');
      document.documentElement.classList.add('snr-takeover');
      if (document.body.style.position !== 'fixed' && band) {
        freezeBody(band.getBoundingClientRect().top + window.scrollY);
      }
    };
    assert();
    window.addEventListener('resize', assert);
    return () => window.removeEventListener('resize', assert);
  }, [lockedIn, freezeBody, unfreezeBody]);

  /* The arrow: dismiss the lock for the rest of the visit, then hand the
     page back to the visitor at the section below. */
  function onContinue() {
    unfreezeBody();
    dismissedRef.current = true;
    lockedRef.current = false;
    settlingRef.current = false;
    setLockedIn(false);
    document.body.classList.remove('snr-takeover');
    document.documentElement.classList.remove('snr-takeover');
    const band = bandRef.current;
    if (band) {
      const nextTop = band.getBoundingClientRect().bottom + window.scrollY;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      programmaticRef.current = true;
      lastYRef.current = nextTop;
      window.scrollTo({ top: nextTop, behavior: reduced ? 'auto' : 'smooth' });
    }
  }

  /* The rest of the result (the industry layout, the country ranking, the
     research deck) sits below the band: scroll the visitor to it. */
  function scrollToMore() {
    const el = typeof document !== 'undefined' ? document.getElementById('sonar-more') : null;
    if (!el) return false;
    if (lockedIn) onContinue();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = el.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
    return true;
  }

  function openGate(copy) {
    /* A member is already inside Ezana: the gate's destination opens
       directly, and a link with no destination leads to the rest of the
       result on this page. */
    if (signedIn) {
      if (copy?.next) window.location.assign(copy.next);
      else if (!scrollToMore() && !isPage)
        window.location.assign(`/sonar?q=${encodeURIComponent(lastPingRef.current || '')}`);
      return;
    }
    setGateCopy(copy || null);
    setGateOpen(true);
  }

  /* Guest Sonar runs inline now. The form keeps action="/sonar" so a no-JS
     visitor still reaches the app, but with JS on every submit is intercepted:
     an empty press replays the demo pop, a real query pings for real. */
  /* Landing band submit: hand the query to /datasets, which renders the
     results band and auto-pings it. A full navigation rather than a client
     push on purpose: the landing band may hold the body scroll lock, and a
     fresh document releases it with no cleanup race. */
  function onLandingSubmit(e) {
    e.preventDefault();
    const q = (queryValue || e.currentTarget.elements?.q?.value || '').trim().slice(0, 600);
    if (!q) {
      setPingPulse((n) => n + 1);
      inputRef.current?.focus();
      return;
    }
    userTookOverRef.current = true;
    hideDemoCursor();
    window.location.assign(`/datasets?q=${encodeURIComponent(q)}`);
  }

  async function onPingSubmit(e) {
    e.preventDefault();
    const q = (queryValue || e.currentTarget.elements?.q?.value || '').trim();
    if (!q) {
      setPingPulse((n) => n + 1);
      return;
    }
    await runPing(q);
  }

  async function runPing(q, opts = {}) {
    if (pinging) return;
    /* Nov 13: Research Controls shape a research run, and a quick ping cannot honour them. With
       non-default controls the question runs as standard research (one ping, as today); with
       the defaults nothing about routing changes. A re-ping (search instead, force) and a
       declined deep offer stay quick. */
    if (
      isPage &&
      !opts.noCorrect &&
      !opts.force &&
      opts.mode !== 'quick' &&
      typeof onStandardResearch === 'function' &&
      controlsNeedResearch() &&
      /* Nov 17: with an adaptive host the question is pinged with its controls. An adaptive
         pipeline honours them in its plan; otherwise the server hands the question back as
         standard research (one request, one charge either way). */
      typeof onAdaptive !== 'function'
    ) {
      setQueryValue(q);
      onStandardResearch(q, {});
      return;
    }
    /* Nov 2: the ping loader's Cancel aborts the request (controlRef). */
    const controller = new AbortController();
    pingAbortRef.current = controller;
    /* What the band showed before this ping, so a cancelled ping can put it
       back instead of leaving an error in its place. */
    const hadPinged = hasPingedRef.current;
    let settle = { settled: true, ok: false };
    hasPingedRef.current = true;
    setHasPinged(true);
    setLastQuery(q);
    lastPingRef.current = q;
    /* Oct 18: lets the /datasets host follow follow-up pings (CTA copy, ?q=). */
    if (typeof onPing === 'function') onPing(q);
    setBandEstimate(null);
    setPinging(true);
    setPingError(null);
    setComputed(null);
    /* Nov 2026: the estimate first (fast, nothing spent), then the ping at
       once; the ping never waits on it. Cancel aborts both. */
    if (typeof onEstimate === 'function') {
      fetch('/api/sonar/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query: q }),
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((est) => {
          const value = est && est.answer ? est : null;
          setBandEstimate(value);
          onEstimate(q, value);
        })
        .catch((e) => {
          if (e?.name !== 'AbortError') onEstimate(q, null);
        });
    }
    try {
      const res = await fetch('/api/sonar/landing-query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          ...(opts.noCorrect ? { noCorrect: true } : {}),
          ...(opts.force ? { force: opts.force } : {}),
          /* The host offers deep research itself; without one, never stop
             at the offer. A host that runs standard research says so. */
          ...(opts.mode === 'quick' || typeof onDeepOffer !== 'function' ? { mode: 'quick' } : {}),
          ...(opts.mode !== 'quick' && typeof onStandardResearch === 'function'
            ? { research: ['standard', 'deep'] }
            : {}),
          ...(typeof onExemplary === 'function' || typeof onAdaptive === 'function'
            ? {
                formats: [
                  ...(typeof onExemplary === 'function' ? ['exemplary'] : []),
                  ...(typeof onAdaptive === 'function' ? ['adaptive'] : []),
                ],
              }
            : {}),
          /* A follow-up carries what it was asked under, so "him" and "that company" can be
             resolved. Context only; the research verifies it afresh. */
          ...(opts.thread ? { thread: opts.thread } : {}),
          ...(typeof onAdaptive === 'function' && controlsNeedResearch()
            ? { controls: readControls() }
            : {}),
          /* Nov 17: an adaptive host takes the answer as a stream (signed-in readers; the
             server answers a guest with plain JSON, handled the same way below). */
          ...(typeof onAdaptive === 'function' && typeof ReadableStream !== 'undefined'
            ? { stream: true }
            : {}),
        }),
        signal: controller.signal,
      });
      /* A streamed answer ends with the same body the JSON answer carries; its status is the
         one inside the stream, not the stream's own 200. */
      let streamed = null;
      if ((res.headers.get('content-type') || '').includes('text/event-stream') && res.body) {
        streamed = await readSonarStream(res.body, (ev) => {
          if (typeof onAdaptiveProgress === 'function') onAdaptiveProgress(q, ev);
        });
      }
      const resOk = streamed ? streamed.status >= 200 && streamed.status < 300 : res.ok;
      const resStatus = streamed ? streamed.status : res.status;
      const data = streamed ? streamed.body : await res.json().catch(() => null);
      /* Answered, gated or "no coverage" all end the loading screen; only a
         failed request turns it into its error state. */
      settle = { settled: true, ok: Boolean(resOk || data?.gate) };
      /* Nov 28 2026: a failed ping carries its reason to the loading screen, which used to
         show only "Sonar couldn't finish this ping" (a used-up daily quota looked like a
         crash). The server's own message, never a guess. */
      if (!settle.ok) {
        settle.status = resStatus;
        settle.reason = data?.reason || null;
        settle.message =
          data?.error ||
          (resStatus === 503
            ? 'Sonar is busy right now. Nothing was spent; try again in a minute.'
            : resStatus === 429
              ? 'Too many pings too fast. Wait a minute and try again.'
              : 'That ping did not land. Try again.');
      }
      if (data?.exemplary && typeof onExemplary === 'function') {
        /* A hand-reviewed brief for this exact question. Nothing was spent; the host draws
           it, and the band keeps what it showed before. */
        settle = { settled: true, ok: true, deep: true };
        if (!hadPinged) {
          hasPingedRef.current = false;
          setHasPinged(false);
        }
        setQueryValue(q);
        onExemplary(q, data.exemplary);
      } else if (data?.adaptive && typeof onAdaptive === 'function') {
        /* An adaptive research report for this question; the host draws it. */
        settle = { settled: true, ok: true, deep: true };
        if (!hadPinged) {
          hasPingedRef.current = false;
          setHasPinged(false);
        }
        setQueryValue(q);
        onAdaptive(q, data.adaptive);
      } else if (data?.deepSuggested) {
        /* Nothing was spent. The band keeps what it showed before; the host
           asks whether to run deep research. */
        settle = { settled: true, ok: true, deep: true };
        if (!hadPinged) {
          hasPingedRef.current = false;
          setHasPinged(false);
        }
        setQueryValue(q);
        if (typeof onDeepOffer === 'function') onDeepOffer(q, data.deep || null);
      } else if (data?.researchMode === 'standard' && typeof onStandardResearch === 'function') {
        /* Nothing was spent here: the host runs standard research. */
        settle = { settled: true, ok: true, deep: true };
        if (!hadPinged) {
          hasPingedRef.current = false;
          setHasPinged(false);
        }
        setQueryValue(q);
        /* A follow-up comes back written out in full ("him" named), and keeps the context it
           was sent with. */
        onStandardResearch(data.followUp && data.query ? data.query : q, {
          classification: data.classification || null,
          goDeeper: data.goDeeper || null,
          ...(opts.extra ? { extra: opts.extra } : {}),
        });
      } else if (resOk && data?.computedRequired) {
        /* P0 (Nov 30 2026): a screen or other calculation asked as a Quick ping. Nothing was
           written from retrieved passages and nothing was spent; the band shows the
           contract and the run that computes it (SonarComputedRequired). */
        setComputed({
          query: q,
          contract: data.contract ? { ...data.contract, nextSteps: data.nextSteps || null } : null,
        });
        setPingError(
          'This question is a calculation over filed figures, so a Quick answer cannot evaluate it.',
        );
      } else if (data?.gate) {
        openGate({
          title: 'You\u2019ve used your 5 free pings.',
          sub: 'Create a free account to keep pinging across every Ezana dataset.',
        });
        setLive((l) => (l ? { ...l, remaining: 0 } : l));
      } else if (resOk && data?.answer) {
        const nextLive = {
          answer: data.answer,
          sources: data.sources || [],
          relevance: data.relevance || null,
          dossier: data.dossier || null,
          grounded: data.grounded !== false,
          webUsed: Boolean(data.webUsed),
          webSources: data.webSources || [],
          newsColumns: data.newsColumns || null,
          sanctions: data.sanctions || null,
          intent: data.intent || null,
          /* The understood DISPLAY title, never the raw text: "give me a
             lyout of ..." is shown as "Semiconductor industry in the United
             States". The raw words stay in rawQuery for the re-ping links. */
          query: data.understood?.display || q,
          rawQuery: q,
          understood: data.understood || null,
          evidence: Array.isArray(data.evidence) ? data.evidence : [],
          remaining: data.remaining,
          /* Borderline quick answer: Go deeper to standard or deep. */
          goDeeper: data.goDeeper || null,
          /* Nov 13 (research workspace): the Desk Summary's own fields, written with the
             answer (empty on an older cached answer, which keeps the board's reading). */
          headline: data.headline || null,
          summary: data.summary || null,
          takeaways: Array.isArray(data.takeaways) ? data.takeaways : [],
          related: Array.isArray(data.related) ? data.related : [],
          answeredAt: data.answeredAt || null,
        };
        setLive(nextLive);
        /* Nov 13: this answer joins the session thread (memory only). */
        const entryId = `ping:${data.answeredAt || Date.now()}:${q}`;
        setSessionId(entryId);
        addSessionEntry({
          id: entryId,
          kind: 'ping',
          question: nextLive.query,
          headline: nextLive.headline,
          mode: 'quick',
          live: nextLive,
        });
        if (typeof onPing === 'function' && data.understood?.display) {
          onPing(q, { display: data.understood.display });
        }
        startTypewriter(data.answer);
        setPingPulse((n) => n + 1);
      } else if (resOk) {
        /* The ping worked; the datasets just had nothing on this subject. That
           is a finding, not a failure, and telling the visitor to try again
           would be telling them to retry something a retry cannot fix. The
           quota was still spent, so the remaining count is carried through. */
        setPingError(
          typeof data?.remaining === 'number'
            ? `No dataset coverage for that ping yet. ${data.remaining} free pings left.`
            : 'No dataset coverage for that ping yet.',
        );
      } else if (resStatus === 429) {
        /* A 429 is either the strict per-IP limiter or a used-up daily quota (the server
           says which in its message). Naming it stops a visitor retrying into the same wall. */
        setPingError(data?.error || 'Too many pings too fast. Wait a minute and try again.');
      } else if (resStatus === 503) {
        /* Our side is overloaded (the database or a limiter could not answer
           in time). Nothing was spent; say so in Sonar's voice rather than
           echoing the guard's generic line. */
        setPingError('Sonar is busy right now. Nothing was spent; try again in a minute.');
      } else {
        setPingError(data?.error || 'That ping did not land. Try again.');
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        /* Cancelled from the loading screen: no error, and the band goes
           back to what it showed before, with the query left in the field. */
        settle = { settled: true, ok: false, cancelled: true };
        if (!hadPinged) {
          hasPingedRef.current = false;
          setHasPinged(false);
        }
        setQueryValue(q);
      } else {
        setPingError('That ping did not land. Try again.');
        settle = {
          settled: true,
          ok: false,
          message: 'The connection to Sonar dropped. Try again.',
        };
      }
    } finally {
      if (pingAbortRef.current === controller) pingAbortRef.current = null;
      setPinging(false);
      /* Oct 27: answered or not, the ping is over: the /datasets host lifts
         its hand-off loading screen on this. Nov 2: it also says how
         (ok, or cancelled), so the screen can show its error state. */
      if (typeof onPing === 'function') onPing(q, settle);
    }
  }

  /* Nov 2: the host's handle on the ping in flight: Cancel aborts it, Try
     again re-sends the last ping. runPingRef keeps the latest closure. */
  const runPingRef = useRef(runPing);
  runPingRef.current = runPing;
  useEffect(() => {
    if (!controlRef) return undefined;
    controlRef.current = {
      cancel: () => pingAbortRef.current?.abort(),
      retry: () => {
        if (lastPingRef.current) runPingRef.current(lastPingRef.current);
      },
      /* The visitor declined deep research: answer the quick way. */
      quick: (q) => runPingRef.current(q || lastPingRef.current, { mode: 'quick' }),
      /* Nov 7: a new question asked from a research answer's ping bar. The band pings it
         like one typed in its own bar (the host's loading screen follows onPing). */
      ping: (q, opts = {}) => {
        const words = String(q || '').trim();
        if (!words) return false;
        setQueryValue(words);
        runPingRef.current(words, opts);
        return true;
      },
      /* Nov 13: show a quick ping from the session thread again, from memory. */
      show: (entry) => {
        if (!entry?.live) return false;
        hasPingedRef.current = true;
        setHasPinged(true);
        setLive(entry.live);
        setSessionId(entry.id);
        setQueryValue(entry.live.rawQuery || entry.live.query || '');
        return true;
      },
    };
    return () => {
      controlRef.current = null;
    };
  }, [controlRef]);

  /* Both conditions, not either: now that the stage and the type-out run
     concurrently, the stage settling no longer implies the answer has
     finished arriving. */
  /* Resolved once: the dialog's accessible name has to be the same string the
     title renders, and both gate paths reach the same component. */
  /* Whether the page carries more of this result below the band. */
  const hasMoreBelow = Boolean(
    live &&
    (live.dossier?.kind === 'industry' ||
      live.dossier?.rank ||
      live.sanctions ||
      (live.webSources || []).length ||
      hasNewsColumns(live)),
  );
  const gateTitle = gateCopy?.title || 'This tool lives inside Ezana.';
  const gateSub =
    gateCopy?.sub || 'Log in or create a free account to open charts, filings, and trackers.';
  /* Where the gate's Log in and Sign up land afterwards (Nov 3: the sector
     report button sends visitors to the report itself). */
  const gateNext = encodeURIComponent(gateCopy?.next || '/sonar');

  /* The composition is latched, and separate from the freeze. The two used to
     be one class: releasing the lock on an upward scroll removed snr-locked,
     which took the locked-tier geometry with it, so the grid and every card
     resized mid-scroll and the whole band visibly jumped. snr-composed carries
     the geometry and stays on for the rest of the visit once the band has
     composed; snr-frozen carries only the body freeze and comes off on release.
     Scrolling up now moves the page and nothing else. */
  const [composed, setComposed] = useState(isPage);
  useEffect(() => {
    if (lockedIn) setComposed(true);
  }, [lockedIn]);

  /* Page variant: ping the query handed in by the page. Keyed on the query
     so a StrictMode double effect, or a re-render, never pings twice. */
  const autoPingedRef = useRef(null);
  useEffect(() => {
    if (!isPage || !query || autoPingedRef.current === query) return;
    autoPingedRef.current = query;
    userTookOverRef.current = true;
    setQueryValue(query);
    runPing(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPage, query]);

  /* A3: the deck's two one-shot tugs. Phone only, each fires once, and any
     scroll on the deck cancels a pending one: if the visitor has already found
     the swipe, hinting at it is noise. The class is removed on animationend so
     will-change does not linger. */
  const [tug, setTug] = useState(false);
  const tuggedRef = useRef({ one: false, two: false });
  useEffect(() => {
    const deck = colsRef.current;
    if (!deck || typeof window === 'undefined' || !window.matchMedia) return undefined;
    if (!window.matchMedia('(max-width: 1023px)').matches) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    let timer = 0;
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      timer = 0;
      setTug(false);
    };
    /* Passive, and it does nothing but cancel: a scroll handler that touches
       layout is the classic way to drop frames mid-swipe. */
    deck.addEventListener('scroll', cancel, { passive: true });

    /* Tug 1: the answer landed and the dossier slide mounted. The delay lets
       the slide mount and its type-out start, so the hint is about the NEXT
       card rather than a card still arriving. */
    if (hasPinged && !tuggedRef.current.one && deck.querySelector('.snr-col-dossier')) {
      tuggedRef.current.one = true;
      timer = window.setTimeout(() => {
        if (!cancelled) setTug(true);
      }, 250);
    }

    /* Tug 2: the visitor swiped to the dossier and a third slide exists. */
    let io;
    const dossier = deck.querySelector('.snr-col-dossier');
    if (dossier && deck.querySelector('.snr-stack') && !tuggedRef.current.two) {
      io = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting || tuggedRef.current.two) return;
          tuggedRef.current.two = true;
          setTug(true);
        },
        { root: deck, threshold: 0.6 },
      );
      io.observe(dossier);
    }

    return () => {
      deck.removeEventListener('scroll', cancel);
      if (timer) window.clearTimeout(timer);
      if (io) io.disconnect();
    };
  }, [hasPinged, stage2]);

  /* 2c's derived state. answerReady and answerFailed split what used to be a
     single `live ? ... : ...` tail, so the two layers can be active
     independently of which one is mounted. */
  const answerReady = hasPinged && !pinging && Boolean(live);
  /* Nov 6: a country question with a Country & Currency Intelligence card is answered on
     /datasets as one full-width board (SonarCountryBoard) instead of the three columns:
     the ping bar stays, the brief, the matches column and the right-hand stack give way. */
  const board =
    isPage &&
    stage2 &&
    answerReady &&
    live?.dossier?.kind === 'country' &&
    hasCountryIntel(live.dossier);
  /* Nov 6: every other answer on /datasets uses the same board layout (SonarPingBoard):
     executive answer and top matches, a KPI strip, evidence and coverage, the ping's own
     cards as charts and data, then sources, with the same side navigation. */
  const pingBoard = isPage && answerReady && !board && Boolean(live);
  const anyBoard = board || pingBoard;
  /* A quick ping never opens the seven deep sections; the navigation lists them, locked,
     with the call to action for this reader. */
  const answerAccess = sectionAccess({
    depth: 'quick',
    planTier: sonarPlan.planTier,
    isGuest: sonarPlan.isGuest,
    version: sonarPlan.version,
  });
  /* Nov 13: a workspace Next step sends its question through the normal ping path (auth,
     quota and loader unchanged) and brings the band's top back into view. */
  const runWorkspacePing = (q) => {
    if (!q) return;
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    bandRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    setQueryValue(q);
    runPing(q);
  };

  /* Nov 13: the query bar at the top of an answer board's centre column. The band's own
     submit path (runPing: auth, quota and the loading screen) is unchanged. */
  /* Nov 21: the composer. A question with added context (photos, charts, models, saved
     EzanaQL queries) runs as standard research with that context attached, the path that
     can carry it; a plain question is a quick ping as before. */
  const canCarryContext = typeof onStandardResearch === 'function';
  const answerBar = anyBoard ? (
    <SonarAnswerQueryBar
      value={queryValue}
      onChange={(v) => {
        userTookOverRef.current = true;
        setQueryValue(v);
      }}
      onSubmit={(q, ctx, meta) => {
        const extra = composerExtra(ctx, meta);
        if (meta?.deep && typeof onComposerDeep === 'function') {
          setQueryValue(q);
          onComposerDeep(q, extra);
          return;
        }
        if (canCarryContext && extra) {
          setQueryValue(q);
          onStandardResearch(q, { extra: composerExtra(ctx, meta, 'Context added in Sonar') });
          return;
        }
        runPing(q);
      }}
      pending={pinging}
      contextEnabled={canCarryContext}
      charts={answerCharts(live)}
    />
  ) : null;

  /* Nov 13: a follow-up is a standard research run carrying this answer's context (the host
     runs it); "In this session" shows an earlier answer again without a request. */
  const followUp =
    typeof onStandardResearch === 'function'
      ? (q, extra) => {
          setQueryValue(q);
          onStandardResearch(q, { extra });
        }
      : null;
  const restoreEntry = (entry) => {
    if (!entry) return;
    if (entry.kind === 'ping' && entry.live) {
      setLive(entry.live);
      setSessionId(entry.id);
      setQueryValue(entry.live.rawQuery || entry.live.query || '');
      bandRef.current?.scrollIntoView({ block: 'start' });
    } else if (typeof onRestoreResearch === 'function') onRestoreResearch(entry);
  };

  /* Dec 6: the message actions bar under a finished quick ping or country answer (Copy,
     Regenerate with the session's versions, Read aloud). Not while the answer is still typing
     or a new ping is running; a quick ping has no stored run, so it is not rated. */
  const pingQuestion = live?.rawQuery || live?.query || '';
  const pingActions =
    answerReady && typed < 0 && pingQuestion ? (
      <SonarMessageActions
        key={sessionId || pingQuestion}
        question={live?.query || pingQuestion}
        entryId={sessionId}
        text={pingText(live)}
        onRegenerate={() => runPing(pingQuestion)}
        regenerating={pinging}
        onShow={restoreEntry}
      />
    ) : null;

  const runDeep = () => {
    const q = live?.rawQuery || live?.query;
    if (q && typeof onDeepOffer === 'function') onDeepOffer(q, live?.goDeeper?.deep || null);
  };
  /* Oct 19: on /datasets the "news around it" columns move into the right-hand
     stack in place of the Relevant News card (company and country stacks; a
     politician keeps its own stack). Wrapped in the .snr-news shell so the
     card entrance and the orbital's "last card landed" signal still fire.
     When placed, the deck below drops its news block so nothing repeats. */
  /* Nov 4: a member of Congress gets the rail too, below their stack, led
     by their own headlines. */
  const railPlaced = isPage && hasNewsColumns(live);
  const railNews = railPlaced ? (
    <div className="snr-news snr-news--around">
      <NewsAround live={live} rail />
    </div>
  ) : null;
  const answerFailed = hasPinged && !pinging && !live;
  /* Nov 3: the company a ping resolved to, for the sector report button
     under the brief: the dossier's ticker, else the understood ticker. */
  const reportTicker =
    (live?.dossier?.kind === 'company' && live.dossier.ticker) ||
    live?.understood?.entities?.find((e) => e.kind === 'ticker')?.id ||
    null;
  const reportName = (live?.dossier?.kind === 'company' && live.dossier.name) || reportTicker || '';
  const reportIndustry =
    live?.dossier?.kind === 'company' ? live.dossier.industry?.label || null : null;
  /* The open commodity chart, measured from the brief's own start date
     ("since the Iran war began on February 28, 2026"). It leads the
     right-hand stack, above the country's power profile. */
  const commodityFrom = useMemo(() => windowStart(live?.answer), [live?.answer]);
  const commodityChart =
    answerReady && commodityStat ? (
      <SonarCommodityChart
        key={commodityStat.key}
        stat={commodityStat}
        from={commodityFrom}
        onClose={() => setCommodityStat(null)}
      />
    ) : null;
  /* Nov 3: a sanctions ping's map leads the right-hand stack, so it is in
     view with the brief instead of below the band. */
  const sanctionsRail =
    answerReady && live?.sanctions ? <SanctionsRail data={live.sanctions} /> : null;
  const leadTop =
    sanctionsRail || commodityChart || stackTop ? (
      <>
        {sanctionsRail}
        {commodityChart}
        {stackTop}
      </>
    ) : null;
  /* What leads a country stack: the same, above its key chart. */
  const countryLead =
    sanctionsRail || commodityChart ? (
      <>
        {sanctionsRail}
        {commodityChart}
      </>
    ) : null;

  /* The loader outlives its own active state by one fast duration, so it fades
     out across the answer's first characters rather than unmounting into a
     blank frame. */
  const [loaderMounted, setLoaderMounted] = useState(false);
  useEffect(() => {
    if (pinging) {
      setLoaderMounted(true);
      return undefined;
    }
    if (!loaderMounted) return undefined;
    const t = window.setTimeout(() => setLoaderMounted(false), 180);
    return () => window.clearTimeout(t);
  }, [pinging, loaderMounted]);

  const arrowReady =
    (stage2Settled && typed === -1) || Boolean(pingError) || demoFailed || deadlinePassed;

  /* Nov 12: a lock taken on the way UP into the band is for the demo only.
     The moment the demo has ended (the same condition that shows the arrow,
     so a failure or the deadline ends it too) the lock stands down for the
     rest of the visit and the visitor scrolls either way. The composition
     stays latched (snr-composed), so nothing resizes when the freeze lifts;
     the takeover effect above unfreezes the body and restores the scroll. */
  useEffect(() => {
    if (!lockedIn || !arrowReady || !fromBelowRef.current) return;
    fromBelowRef.current = false;
    dismissedRef.current = true;
    lockedRef.current = false;
    settlingRef.current = false;
    setLockedIn(false);
  }, [lockedIn, arrowReady]);

  /* Stage 2's right-hand stack (Nov 6: a const, so the ping board can place the same cards in
     its charts and data row). */
  const stackBlock = (
    <SonarStackBoundary key={live?.rawQuery || live?.query || 'none'}>
      {stage2 && live?.dossier?.kind === 'politician' ? (
        <PoliticianStack
          dossier={live.dossier}
          onGate={() => openGate()}
          topSlot={leadTop}
          newsSlot={railNews}
          full={isPage}
        />
      ) : null}

      {/* Nov 4: a sector screen (Congress trading, best performers,
              contracts), with the sector's news below on the page. */}
      {stage2 && live?.dossier?.kind === 'sector' ? (
        <SonarSectorStack
          dossier={live.dossier}
          onGate={() => openGate()}
          topSlot={leadTop}
          newsSlot={railNews}
          full={isPage}
        />
      ) : null}

      {/* Nov 4: a 13F flows ping: the quarter's largest sales or purchases,
              sector flows and who sold, with the flows news below on the page. */}
      {stage2 && live?.dossier?.kind === 'flows' ? (
        <SonarFlowsStack
          dossier={live.dossier}
          onGate={() => openGate()}
          topSlot={leadTop}
          newsSlot={railNews}
          full={isPage}
          split={isPage}
        />
      ) : null}

      {/* Nov 7: a congressional activity ping: the monthly chart, the window
              table, purchases vs sales, House vs Senate and the reporting limits. */}
      {stage2 && live?.dossier?.kind === 'congress_activity' ? (
        <SonarCongressActivityStack
          dossier={live.dossier}
          onGate={() => openGate()}
          topSlot={leadTop}
          newsSlot={railNews}
          full={isPage}
        />
      ) : null}

      {/* Nov 2026: an insider-buying ping: the bar race (full width on the board),
              then every buy, who bought and the reporting limits. */}
      {stage2 && live?.dossier?.kind === 'insider_buying' ? (
        <SonarInsiderBuyingStack
          dossier={live.dossier}
          onGate={() => openGate()}
          topSlot={leadTop}
          newsSlot={railNews}
          full={isPage}
        />
      ) : null}

      {/* Dec 29 2026: a question for a list of company filings: the list, what it may miss and
              the filings that could not be read with certainty. */}
      {stage2 && live?.dossier?.kind === 'company_events' ? (
        <SonarCompanyEventsStack dossier={live.dossier} topSlot={leadTop} newsSlot={railNews} />
      ) : null}

      {/* A country: the key chart (the series furthest from its own
              20-year norm, switchable) in the price chart's slot, and the
              country's news in the news slot. Same shells again. */}
      {stage2 && live?.dossier?.kind === 'country' && !board ? (
        <CountryStack
          dossier={live.dossier}
          onGate={() => openGate()}
          newsSlot={railNews}
          topSlot={stackTop}
          leadSlot={countryLead}
          detached={isPage}
        />
      ) : null}

      {/* An industry: the value-chain preview in the price chart's slot.
              The full Industry Layout renders below the deck on the page. */}
      {stage2 && live?.dossier?.kind === 'industry' ? (
        <IndustryStack dossier={live.dossier} newsSlot={railNews} topSlot={leadTop} />
      ) : null}

      {stage2 &&
      live?.dossier?.kind !== 'politician' &&
      live?.dossier?.kind !== 'sector' &&
      live?.dossier?.kind !== 'flows' &&
      live?.dossier?.kind !== 'congress_activity' &&
      live?.dossier?.kind !== 'insider_buying' &&
      live?.dossier?.kind !== 'country' &&
      live?.dossier?.kind !== 'industry' &&
      (live?.dossier?.fundamentals ||
        live?.dossier?.news?.length ||
        live?.dossier?.echo?.length ||
        railNews ||
        leadTop) ? (
        <div className="snr-stack">
          {leadTop}
          {/* live.dossier can be null here: an open-question ping
                  ("brazilian economy") returns news columns (railNews) but no
                  dossier, and railNews alone opens this block. */}
          {live?.dossier?.fundamentals ? <CompanyFundCard dossier={live.dossier} /> : null}

          {/* Nov 4: a government-exposure ping (revenue by customer,
                    federal obligations, largest awards), above the news. */}
          {isPage && live?.dossier?.govFocus ? <SonarGovExposure dossier={live.dossier} /> : null}

          {railNews ? (
            railNews
          ) : live?.dossier?.news?.length || live?.dossier?.echo?.length ? (
            <div className="snr-news">
              <div className="snr-card-head">
                {/* Named for the company's industry ("Defense Industry
                        Relevant News"): the list carries industry stories
                        that need not mention the company at all. */}
                <span className="snr-panel-title">{live.dossier.newsTitle || 'Relevant News'}</span>
                <span className="snr-rule-soft" aria-hidden="true" />
              </div>
              <div className="snr-news-list">
                {(live.dossier.news || []).map((n) => (
                  <a
                    key={n.url}
                    className="snr-news-item"
                    href={n.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="snr-news-title">{n.title}</span>
                    <span className="snr-news-meta">
                      {n.source}
                      {relativeDay(n.publishedAt) ? ` · ${relativeDay(n.publishedAt)}` : ''}
                    </span>
                  </a>
                ))}
                {(live.dossier.echo || []).map((e) => (
                  <a key={e.slug} className="snr-news-item" href={`/echo/${e.slug}`}>
                    <span className="snr-news-title">
                      <span className="snr-echo-chip">
                        <i className="bi bi-broadcast-pin" aria-hidden="true" />
                        ECHO
                      </span>
                      {e.title}
                    </span>
                    <span className="snr-news-meta">
                      Ezana Echo
                      {relativeDay(e.publishedAt) ? ` · ${relativeDay(e.publishedAt)}` : ''}
                    </span>
                  </a>
                ))}
              </div>
              {/* Pinned to the card bottom. It anchors the bottom edge
                      visually when only two items come back, which is what
                      left 123px of the card empty before. Gated like the other
                      dossier links: this one opens the app, it does not
                      navigate a signed-out visitor into a wall. */}
              <button type="button" className="snr-news-more" onClick={() => openGate()}>
                More coverage in Sonar
                <i className="bi bi-arrow-right" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </SonarStackBoundary>
  );

  /* Nov 6: the brief's paragraphs for the ping board's executive answer, fully shown, the
     commodity figures still buttons that open their chart. */
  const boardAnswer =
    pingBoard && live?.answer ? (
      <div className="snr-pb-answer">
        {live.answer
          .split(/\n\s*\n/)
          .slice(0, 4)
          .map((para, i) => (
            <p key={`b-${i}`} className={`snr-para${i === 0 ? ' snr-line-lead' : ''}`}>
              {commoditySegments(para).map((seg, j) => {
                if (!seg.stat) return <span key={j}>{seg.text}</span>;
                const statKey = `${i}-${j}`;
                const on = commodityStat?.key === statKey;
                return (
                  <button
                    key={j}
                    type="button"
                    className="snr-stat-link"
                    aria-pressed={on}
                    title="Show the price chart"
                    onClick={() => setCommodityStat(on ? null : { ...seg.stat, key: statKey })}
                  >
                    {seg.text}
                    <i className="bi bi-graph-up" aria-hidden="true" />
                  </button>
                );
              })}
            </p>
          ))}
      </div>
    ) : null;

  return (
    <div className="snr-host" style={{ display: hidden ? 'none' : 'contents' }}>
      <section
        ref={bandRef}
        id={isPage ? undefined : 'sonar'}
        className={`snr-band${isPage ? ' snr-band--page sonar-theme' : ''}${inView ? '' : ' snr-paused'}${composed ? ' snr-composed' : ''}${
          isPage && anyBoard ? ' snr-boarded' : ''
        }${
          lockedIn ? ' snr-frozen' : ''
        }${hasPinged ? ' snr-live' : ' snr-hold'}${stage2 ? ' snr-stage2' : ''}${
          live?.dossier?.fundamentals ? ' snr-has-fund' : ''
        }`}
      >
        <div className="snr-grid-layer" aria-hidden="true" />

        <div ref={innerRef} className="snr-inner">
          <div className="snr-head">
            <div ref={eyebrowRef} className="snr-eyebrow-row">
              <span className="snr-eyebrow">Sonar</span>
            </div>
            <h2 ref={headlineRef} className="snr-headline">
              Ask about any company, person, country or policy.
            </h2>
            <p className="snr-subhead">
              Sonar sweeps every Ezana dataset and the open web in one pass, then hands back a cited
              briefing.
            </p>
          </div>

          {/* Nov 6: the resources belt. Every source this ping used, as soon as the
            answer lands, above the result (below the ping bar on the board). */}
          {isPage && answerReady && !anyBoard ? <SonarSourceBelt live={live} /> : null}

          <div
            ref={colsRef}
            className={`snr-cols${tug ? ' snr-anim-tug' : ''}${anyBoard ? ' snr-cols--board' : ''}`}
            onAnimationEnd={() => setTug(false)}
          >
            <div className="snr-col-left">
              {/* Both shaded regions go inert while the gate is up, so the
                content the visitor cannot read is also content they cannot
                tab into or hear read out. React 18 does not know `inert` as a
                boolean prop, so it is passed as the empty string, which is
                the attribute's own HTML form. */}
              {/* Oct 18: the landing pill is a real field again. The demo still
                types into it until the visitor clicks or types, which hands the
                field over (userTookOverRef stops the loop). Submitting on the
                landing band does not ping here: it opens /datasets?q=..., where
                the results band auto-pings that query. The form's action and
                method mirror that, so it works before hydration too. The
                /datasets results band (isPage) keeps its in-place ping. */}
              {/* Nov 13: on an answer board the bar is the workspace's query bar at the top of the
                centre column (answerBar below), same submit path. */}
              {anyBoard ? null : (
                <form
                  ref={formRef}
                  className="snr-pingbar"
                  action={isPage ? '/sonar' : '/datasets'}
                  method="get"
                  role="search"
                  onSubmit={isPage ? onPingSubmit : onLandingSubmit}
                  inert={gateOpen ? '' : undefined}
                >
                  <i className="bi bi-search snr-pingbar-icon" aria-hidden="true" />
                  <label className="snr-label-sr" htmlFor="snr-ping-input">
                    Ping a company, ticker, politician or bill
                  </label>
                  <input
                    ref={inputRef}
                    id="snr-ping-input"
                    className="snr-input"
                    type="search"
                    name="q"
                    placeholder=" "
                    autoComplete="off"
                    value={queryValue}
                    onChange={(e) => {
                      userTookOverRef.current = true;
                      hideDemoCursor();
                      setQueryValue(e.target.value);
                    }}
                    onFocus={(e) => {
                      /* First touch on the landing band: select whatever the
                       demo typed, so the visitor's first keystroke replaces
                       it and Ping alone still searches the demo query. */
                      if (!isPage && !userTookOverRef.current) e.currentTarget.select();
                      userTookOverRef.current = true;
                      hideDemoCursor();
                    }}
                  />
                  {/* Decorative demo narration for the pristine loop only. Once
                  the real field has content, whether the demo typed it or the
                  visitor did, the overlay would double it. */}
                  {/* Oct 18: the caret only. The overlay used to type its own
                  "Lockheed Martin" on the CSS loop before the real demo typed
                  it again into the field, so the query appeared twice. */}
                  {queryValue ? null : (
                    <span className="snr-demo" aria-hidden="true">
                      <span className="snr-caret snr-anim-caret" />
                    </span>
                  )}
                  <button
                    ref={pingBtnRef}
                    type="submit"
                    className={`snr-ping-btn${btnPressed ? ' snr-ping-btn--pressed' : ''}`}
                    disabled={pinging}
                  >
                    <span className="snr-btn-label">
                      <span className={`snr-btn-text${pinging ? ' is-active' : ''}`}>
                        <span className="snr-beacon-sm snr-ping-dot" aria-hidden="true" />
                        Pinging
                      </span>
                      <span className={`snr-btn-text${pinging ? '' : ' is-active'}`}>Ping</span>
                    </span>
                  </button>
                  {/* Position and opacity are written by humanPointer() while
                  cursorLive; React only owns the class. Oct 18: there is no
                  CSS keyframe pointer any more. Its path was fixed pixels
                  (it landed ~116px right of Ping at 1440 wide) and it flew
                  while the real demo typed, so the visitor saw it sail past
                  the button before the real pointer started over from the
                  text. Hidden until humanPointer() drives it. */}
                  <svg
                    ref={cursorRef}
                    className={`snr-cursor${cursorLive ? ' snr-cursor--demo' : ''}`}
                    viewBox="0 0 24 24"
                    fill="#ffffff"
                    stroke="#04261c"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 3l14 8.5-6.2 1.4L9.7 19z" />
                  </svg>
                </form>
              )}

              <div className="snr-synth" inert={gateOpen ? '' : undefined}>
                {/* Title only. The beacon dot, the hairline rule and the
                  SWEEPING / READY status are gone: the loader layer below
                  already says a sweep is running, so the header no longer
                  narrates state. */}
                <div className="snr-panel-head">
                  <span className="snr-panel-title">Research brief</span>
                </div>
                {live?.understood && !pinging ? (
                  <SonarUnderstoodNotice
                    understood={live.understood}
                    rawQuery={live.rawQuery}
                    onSearchInstead={() => runPing(live.rawQuery, { noCorrect: true })}
                    onForce={(force) => runPing(live.rawQuery, { force })}
                  />
                ) : null}

                {/* 2c: the four states are stacked layers that crossfade. The card
                  height is set by its flex parent, so swapping the ACTIVE layer
                  never changes a box: this is transform and opacity only, and
                  no FLIP is needed. Only the active layer scrolls and only it
                  is in the accessibility tree. */}
                <div className="snr-synth-body">
                  <p className="snr-empty snr-anim-idle" aria-hidden="true">
                    Awaiting ping. Nothing is synthesized until you ask.
                  </p>

                  <div
                    className={`snr-synth-layer snr-synth-layer--base${
                      !hasPinged ? ' is-active' : ''
                    }`}
                    inert={hasPinged ? '' : undefined}
                  >
                    {SYNTHESIS.map((p) => (
                      <p
                        key={p.cls}
                        className={`snr-para${p.lead ? ' snr-line-lead' : ''} ${p.cls}`}
                      >
                        {p.segments.map((seg, i) =>
                          seg.link ? (
                            <button
                              key={`${p.cls}-${i}`}
                              type="button"
                              className="snr-link"
                              onClick={() => openGate()}
                            >
                              {seg.t}
                            </button>
                          ) : (
                            <span key={`${p.cls}-${i}`}>{seg.t}</span>
                          ),
                        )}
                        {p.cite ? <span className="snr-cite"> {p.cite}</span> : null}
                      </p>
                    ))}
                  </div>

                  {/* Mounted while pinging and for one fast duration after, so it
                    fades out OVER the answer's first characters instead of
                    leaving a blank frame between them. */}
                  {loaderMounted ? (
                    <div
                      className={`snr-synth-layer${pinging ? ' is-active' : ''}`}
                      inert={pinging ? undefined : ''}
                    >
                      <SonarLoader caption="Sweeping 8 datasets..." />
                    </div>
                  ) : null}

                  <div
                    className={`snr-synth-layer${answerReady ? ' is-active' : ''}`}
                    inert={answerReady ? undefined : ''}
                  >
                    {live ? (
                      <>
                        {live.grounded === false ? (
                          /* Two different honesties: with the tool on the answer
                         is current web research; with it off it is the
                         model's own background. The chip has to say which. */
                          <span className="snr-chip-general">
                            {live.webUsed ? 'Web briefing' : 'General briefing'}
                          </span>
                        ) : null}
                        {(() => {
                          /* One reveal counter across the joined answer, so the
                         paragraphs type in sequence without any per-paragraph
                         bookkeeping. typed === -1 means show all of it. */
                          /* Nov 6: a Country & Currency Intelligence answer keeps
                             its answer and assessment line here; the drivers,
                             scenarios and what to monitor are in the card. */
                          const paras = live.answer
                            .split(/\n\s*\n/)
                            .slice(0, live.dossier?.intel?.brief ? 2 : 4);
                          let consumed = 0;
                          return paras.map((para, i) => {
                            const start = consumed;
                            consumed += para.length + 2;
                            const shown =
                              typed < 0 ? para : para.slice(0, Math.max(0, typed - start));
                            if (typed >= 0 && !shown) return null;
                            /* Once the paragraph has fully typed, each commodity
                               figure ("tungsten up 557%") is a button that opens
                               its price chart in the right-hand stack. */
                            const segs = typed < 0 ? commoditySegments(para) : [{ text: shown }];
                            return (
                              <p
                                key={`live-${i}`}
                                className={`snr-para${i === 0 ? ' snr-line-lead' : ''}`}
                              >
                                {segs.map((seg, j) => {
                                  if (!seg.stat) return <span key={j}>{seg.text}</span>;
                                  const statKey = `${i}-${j}`;
                                  const on = commodityStat?.key === statKey;
                                  return (
                                    <button
                                      key={j}
                                      type="button"
                                      className="snr-stat-link"
                                      aria-pressed={on}
                                      title="Show the price chart"
                                      onClick={() =>
                                        setCommodityStat(on ? null : { ...seg.stat, key: statKey })
                                      }
                                    >
                                      {seg.text}
                                      <i className="bi bi-graph-up" aria-hidden="true" />
                                    </button>
                                  );
                                })}
                              </p>
                            );
                          });
                        })()}
                        {typed < 0 && reportTicker ? (
                          /* Nov 3: a company ping offers the sector analysis
                             report with comparables. It lives in the app
                             (US Equities, Peers), so the button opens
                             the sign-in / sign-up gate, which then lands the
                             visitor on that report. */
                          <button
                            type="button"
                            className="snr-report-cta"
                            onClick={() =>
                              openGate({
                                title: `Open the ${reportName} sector report`,
                                sub: `Log in or create a free account to compare ${reportName} with its peers${
                                  reportIndustry ? ` in ${reportIndustry}` : ''
                                }: valuation, growth, margins and returns side by side.`,
                                next: `/company-research?ticker=${encodeURIComponent(
                                  reportTicker,
                                )}&section=peers`,
                              })
                            }
                          >
                            <span className="snr-report-icon" aria-hidden="true">
                              <i className="bi bi-diagram-3" />
                            </span>
                            <span className="snr-report-text">
                              <span className="snr-report-title">
                                Open the sector analysis report
                              </span>
                              <span className="snr-report-sub">
                                {reportName} against its comparables
                                {reportIndustry ? ` in ${reportIndustry}` : ''}: valuation, growth,
                                margins and returns.
                              </span>
                            </span>
                            <i className="bi bi-arrow-right snr-report-arrow" aria-hidden="true" />
                          </button>
                        ) : null}
                        {typed < 0 ? (
                          <p className="snr-para">
                            {/* On the page the full result is right below:
                              everyone scrolls to it, guest or member. On the
                              landing band it is the app, behind the gate. */}
                            <button
                              type="button"
                              className="snr-link"
                              onClick={() => (isPage && hasMoreBelow ? scrollToMore() : openGate())}
                            >
                              {isPage && hasMoreBelow
                                ? live?.dossier?.kind === 'industry'
                                  ? 'See the full industry layout'
                                  : 'See the full dossier'
                                : 'Open the full dossier in Sonar'}
                            </button>
                            {typeof live.remaining === 'number' ? (
                              <span className="snr-cite"> {live.remaining} free pings left</span>
                            ) : null}
                          </p>
                        ) : null}
                        {typed < 0 && isPage && afterAnswer && !anyBoard ? afterAnswer : null}
                        {typed < 0 && isPage && !afterAnswer && live.goDeeper ? (
                          <GoDeeperBar
                            query={live.rawQuery || live.query}
                            goDeeper={live.goDeeper}
                            onClick={() => {
                              const q = live.rawQuery || live.query;
                              if (live.goDeeper.to === 'deep' && typeof onDeepOffer === 'function')
                                onDeepOffer(q, live.goDeeper.deep || null);
                              else if (typeof onStandardResearch === 'function')
                                onStandardResearch(q, { classification: null, goDeeper: null });
                            }}
                          />
                        ) : null}
                      </>
                    ) : null}
                  </div>

                  <div
                    className={`snr-synth-layer${answerFailed ? ' is-active' : ''}`}
                    inert={answerFailed ? undefined : ''}
                  >
                    {computed?.contract ? (
                      <ComputedInShell
                        computed={computed}
                        onStandardResearch={onStandardResearch}
                        onRephrase={(nq) => {
                          setQueryValue(nq);
                          inputRef.current?.focus();
                        }}
                      />
                    ) : null}
                    {computed?.contract ? null : (
                      <p className="snr-para snr-line-lead">
                        {pingError || 'That ping did not land.'}
                      </p>
                    )}
                    <p className="snr-para">
                      {isPage ? (
                        <button
                          type="button"
                          className="snr-link"
                          onClick={() => {
                            setPingPulse((n) => n + 1);
                            inputRef.current?.focus();
                          }}
                        >
                          Try another ping
                        </button>
                      ) : (
                        <a className="snr-link" href="/datasets">
                          Run a ping on the Datasets page
                        </a>
                      )}
                    </p>
                  </div>
                </div>

                <div className="snr-divider-line" aria-hidden="true" />

                <div className="snr-foot">
                  <p className="snr-footnote">
                    Findings only, never financial advice. Every claim carries its source.
                  </p>
                  {/* The landing band invites a first ping; on the page the
                    visitor has just run one. */}
                  {isPage ? null : (
                    <a className="snr-cta" href="/datasets">
                      Run your first ping
                      <i className="bi bi-arrow-right" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {/* The gate is a sibling of the panel rather than a child of it,
                which is the whole point: inset 0 on the column covers the ping
                bar and the synthesis card together. Pinned to the bottom of
                the panel it left the input readable and usable underneath. */}
              {gateOpen ? (
                <div
                  ref={gateRef}
                  tabIndex={-1}
                  className="snr-gate snr-gate--cover"
                  role="dialog"
                  /* role="dialog" without aria-modal on purpose. aria-modal
                   tells assistive tech that everything outside the dialog is
                   inert, and here it is not: the gate covers one column, and
                   the dossier, the orbital and the news list stay visible and
                   tabbable, which a tab-order trace confirms. Claiming modal
                   would hide the rest of the band from screen reader users
                   alone, for a dismissible upsell. What the gate does cover is
                   genuinely unreachable, via inert on the two regions. */
                  aria-label={gateTitle}
                >
                  <button
                    type="button"
                    className="snr-gate-close"
                    aria-label="Close"
                    onClick={() => setGateOpen(false)}
                  >
                    <i className="bi bi-x-lg" aria-hidden="true" />
                  </button>
                  <div className="snr-gate-inner">
                    <p className="snr-gate-title">{gateTitle}</p>
                    <p className="snr-gate-sub">{gateSub}</p>
                    <div className="snr-gate-actions">
                      <a
                        className="snr-gate-btn snr-gate-btn-ghost"
                        href={`/auth/continue?next=${gateNext}`}
                      >
                        Log in
                      </a>
                      <a
                        className="snr-gate-btn snr-gate-btn-solid"
                        href={`/auth/continue?intent=signup&next=${gateNext}`}
                      >
                        Sign up free
                      </a>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* The orbital exists only once the whole stage-2 sequence has
              landed. Pre-ping there is no map at all: the composition is the
              left column with the ping bar and the synthesis, and the centre
              is theirs. Unmounted rather than hidden so the drift loop is not
              running against a map nobody can see.

              It is always `compact` now, because the only state it is ever
              rendered in is the mini pin. */}
            {orbitalUp ? (
              <div ref={radarRef} className="snr-col-radar snr-col-radar--in">
                <SonarOrbital
                  relevance={live?.relevance ?? null}
                  hubLabel={live ? live.query || lastQuery : null}
                  hubTicker={live?.dossier?.ticker ?? null}
                  compact
                />
              </div>
            ) : null}

            {/* The dossier mounts only once an answer has landed: not before a
              ping, and not while the demo or a visitor's ping is still typing
              or loading. It used to render as an empty "Sourced matches" card
              poking in from the right with two dim rows, which promised a
              result the visitor had not been given yet. Until then the
              composition is the left column and Live Synthesis. */}
            {hasPinged && live && !anyBoard ? (
              <div ref={dossierRef} className="snr-col-dossier">
                <div className="snr-dossier-head">
                  <span className="snr-dossier-title">Sourced matches</span>
                  <span className="snr-rule" />
                  {/* Oct 26: the pinged term no longer repeats here; the brief
                    and the search field already show it. */}
                </div>

                <div className="snr-dossier-body">
                  <div className="snr-rows" key={pingPulse}>
                    {(() => {
                      const m = live?.dossier?.matches || null;
                      const isCountry = live?.dossier?.kind === 'country';
                      const isPolitician = live?.dossier?.kind === 'politician';
                      const isSector = live?.dossier?.kind === 'sector';
                      const isFlows = live?.dossier?.kind === 'flows';
                      const isActivity = live?.dossier?.kind === 'congress_activity';
                      const isInsider = live?.dossier?.kind === 'insider_buying';
                      const swept = isCountry
                        ? SWEPT_COUNTRY
                        : isPolitician
                          ? SWEPT_POLITICIAN
                          : isSector
                            ? SWEPT_SECTOR
                            : isFlows
                              ? SWEPT_FLOWS
                              : isActivity
                                ? SWEPT_ACTIVITY
                                : isInsider
                                  ? SWEPT_INSIDER
                                  : SWEPT;
                      /* A dataset is matched only when its leg actually returned
                     something. The honesty rule: no rich row is rendered from
                     an empty leg, and a null leg falls through to the dry row
                     rather than drawing an empty frame. */
                      const rich = {
                        'gov-contracts': m?.contracts || null,
                        echo: m?.echo?.length ? m.echo : null,
                        congress: m?.congress?.length ? m.congress : null,
                        'sec-filings': m?.sec?.length ? m.sec : null,
                        '13f': m?.thirteenF?.length ? m.thirteenF : null,
                        lobbying: m?.lobbying || null,
                        'prediction-markets': m?.markets?.length ? m.markets : null,
                        'oecd-macro': m?.oecd?.headline?.length ? m.oecd : null,
                        empire: m?.empire || null,
                        macro: m?.macro?.publishers?.length ? m.macro : null,
                        'pol-buys': m?.buys?.length ? m.buys : null,
                        'pol-oversight': m?.overseen?.trades?.length ? m.overseen : null,
                        'sector-members': m?.sectorMembers?.length ? m.sectorMembers : null,
                        'sector-contracts': m?.sectorContracts?.rows?.length
                          ? m.sectorContracts
                          : null,
                        'flow-sells': m?.flowSells?.length ? m.flowSells : null,
                        'flow-exits': m?.flowExits?.length ? m.flowExits : null,
                        'congress-activity': m?.congressActivity?.length
                          ? m.congressActivity
                          : null,
                        'insider-buys': m?.insiderBuys?.length ? m.insiderBuys : null,
                      };
                      /* Matched rich rows first, in the brief's order, then
                     everything else dimmed. */
                      const baseOrder = [
                        'sanctions',
                        'oecd-macro',
                        'empire',
                        'macro',
                        'gov-contracts',
                        'echo',
                        'congress',
                        'sec-filings',
                        '13f',
                        'lobbying',
                        'prediction-markets',
                      ];
                      const lead = isPolitician
                        ? POLITICIAN_ORDER
                        : isSector
                          ? SECTOR_ORDER
                          : isFlows
                            ? FLOWS_ORDER
                            : isActivity
                              ? ACTIVITY_ORDER
                              : isInsider
                                ? INSIDER_ORDER
                                : [];
                      const order = [...lead, ...baseOrder.filter((id) => !lead.includes(id))];
                      /* Oct 26: only datasets that found something are listed.
                     A matched dataset with no dossier preview (an open
                     question's contracts or Echo hits) shows the items it
                     contributed, from live.evidence. */
                      const evidenceFor = (id) =>
                        (live?.evidence || []).filter((ev) => ev.dataset === id).slice(0, 3);
                      /* US Sanctions has no dossier preview, only evidence rows;
                     when a sanctioned jurisdiction brought it findings it
                     leads the list instead of sinking below the previews. */
                      const rankOf = (id) => {
                        if (rich[id]) return order.indexOf(id);
                        if (id === 'sanctions' && evidenceFor(id).length) return order.indexOf(id);
                        return 99;
                      };
                      const sorted = [...swept].sort((a, b) => {
                        const ra = rankOf(a.id);
                        const rb = rankOf(b.id);
                        if (ra !== rb) return ra - rb;
                        return swept.indexOf(a) - swept.indexOf(b);
                      });
                      const shown = sorted.filter((d) => {
                        const hit = live?.sources?.find((sc) => sc.id === d.id);
                        return Boolean(rich[d.id]) || (hit?.used && evidenceFor(d.id).length > 0);
                      });
                      if (!shown.length) {
                        return (
                          <span className="snr-row-line snr-row-none">
                            No Ezana dataset matched this ping.
                          </span>
                        );
                      }
                      return shown.map((d, i) => {
                        const data = live ? rich[d.id] : null;
                        const evidence = data ? [] : evidenceFor(d.id);
                        const cls = `snr-row${data ? ' snr-row--rich' : ''} ${
                          hasPinged || pingPulse > 0 ? 'snr-anim-rowpop' : `snr-anim-row${i}`
                        }`;
                        /* After a ping the rows fill in as the dossier lands
                         (ROW_LEAD_S), top to bottom. The empty-query replay
                         keeps its immediate stagger. */
                        const style =
                          hasPinged || pingPulse > 0
                            ? {
                                animationDelay: `${(hasPinged ? ROW_LEAD_S : 0) + i * ROW_STAGGER_S}s`,
                              }
                            : undefined;

                        return (
                          <div key={d.id} className={cls} style={style}>
                            <div className="snr-row-top">
                              <span className="snr-tag">{d.chip}</span>
                              <span className="snr-rule" />
                              <span className="snr-src">matched</span>
                            </div>

                            {d.id === 'oecd-macro' && data ? (
                              <CountryOecdRow data={data} name={live?.dossier?.name} />
                            ) : null}

                            {d.id === 'empire' && data ? (
                              <CountryEmpireRow data={data} name={live?.dossier?.name} />
                            ) : null}

                            {d.id === 'macro' && data ? (
                              <CountryMacroRow data={data} name={live?.dossier?.name} />
                            ) : null}

                            {d.id === 'gov-contracts' && data ? (
                              <div className="snr-rich">
                                <span className="snr-rich-name">{data.recipient}</span>
                                <div className="snr-stat-strip">
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">TOTAL AWARDED</span>
                                    <span className="snr-stat-value">{usdShort(data.total)}</span>
                                    <span className="snr-stat-cap">
                                      {fyLabel(data.coverage.fromFy)} to{' '}
                                      {fyLabel(data.coverage.toFy)}
                                    </span>
                                  </div>
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">AWARDS</span>
                                    <span className="snr-stat-value">
                                      {countShort(data.awards)}
                                    </span>
                                    <span className="snr-stat-cap">contracts</span>
                                  </div>
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">AVG CONTRACT</span>
                                    <span className="snr-stat-value">{usdShort(data.avg)}</span>
                                    <span className="snr-stat-cap">per award</span>
                                  </div>
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">YOY</span>
                                    {data.yoy ? (
                                      <>
                                        <span
                                          className={`snr-stat-value ${
                                            data.yoy.value >= 0 ? 'snr-up' : 'snr-down'
                                          }`}
                                        >
                                          {data.yoy.value >= 0 ? '+' : ''}
                                          {(data.yoy.value * 100).toFixed(1)}%
                                        </span>
                                        {/* The fiscal years are named because the
                                        figure is meaningless without them, and
                                        because they are complete years: a
                                        partial current year compared against a
                                        whole one is how a quick view reports a
                                        collapse that never happened. */}
                                        <span className="snr-stat-cap">
                                          {fyLabel(data.yoy.from)} to {fyLabel(data.yoy.to)}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <span className="snr-stat-value">n/a</span>
                                        <span className="snr-stat-cap">needs two full years</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <AwardChart series={data.series} />
                                <AgencyBar agencies={data.agencies} />
                                <button
                                  type="button"
                                  className="snr-rich-link"
                                  onClick={() => openGate()}
                                >
                                  Full dossier
                                  <i className="bi bi-arrow-up-right" aria-hidden="true" />
                                </button>
                              </div>
                            ) : null}

                            {d.id === 'echo' && data ? (
                              <div className="snr-rich snr-rich--echo">
                                {data.map((a) => (
                                  <a key={a.slug} className="snr-echo-row" href={`/echo/${a.slug}`}>
                                    <span className="snr-echo-title">{a.title}</span>
                                    {a.excerpt ? (
                                      <span className="snr-echo-excerpt">{a.excerpt}</span>
                                    ) : null}
                                    <span className="snr-echo-date">
                                      {relativeDay(a.publishedAt)}
                                    </span>
                                  </a>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'congress' && data ? (
                              <div className="snr-rich">
                                {data.map((t, k) => (
                                  <span key={`${t.member}-${k}`} className="snr-trade">
                                    <span className="snr-trade-member">{t.member}</span>
                                    <span
                                      className={`snr-trade-type ${
                                        /sale|sell/i.test(t.type) ? 'snr-down' : 'snr-up'
                                      }`}
                                    >
                                      {t.type}
                                    </span>
                                    {t.range ? (
                                      <span className="snr-trade-range">{t.range}</span>
                                    ) : null}
                                    <span className="snr-trade-date">{relativeDay(t.date)}</span>
                                  </span>
                                ))}
                                {/* Nov 4: the interactive sentiment chart for the
                                  stock, on the page (the landing band keeps its
                                  fixed row height). */}
                                {isPage && live?.dossier?.matches?.congressSeries ? (
                                  <SonarCongressSentiment
                                    series={live.dossier.matches.congressSeries}
                                    ticker={live.dossier.ticker || ''}
                                    onGate={() => openGate()}
                                  />
                                ) : null}
                              </div>
                            ) : null}

                            {d.id === 'sector-members' && data ? (
                              <div className="snr-rich">
                                {data.map((mb) => (
                                  <span key={mb.bioguideId} className="snr-trade">
                                    <span className="snr-trade-member">{mb.name}</span>
                                    <span className="snr-trade-type">
                                      {[mb.party, mb.state].filter(Boolean).join('-')}
                                    </span>
                                    <span className="snr-trade-range">
                                      {mb.tickers.slice(0, 3).join(' ')}
                                    </span>
                                    <span className="snr-trade-date">{mb.trades} trades</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'flow-sells' && data ? (
                              <div className="snr-rich">
                                {data.map((r) => {
                                  const buying = live.dossier.side === 'buy';
                                  return (
                                    <span key={r.cusip || r.label} className="snr-trade">
                                      <span className="snr-trade-member">{r.label}</span>
                                      <span
                                        className={`snr-trade-type ${buying ? 'snr-up' : 'snr-down'}`}
                                      >
                                        {buying ? `${r.buyers} buyers` : `${r.sellers} sellers`}
                                      </span>
                                      <span className="snr-trade-date">
                                        {usdShort(buying ? r.boughtUsd : r.soldUsd)} ·{' '}
                                        {live.dossier.quarterLabel}
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            ) : null}

                            {d.id === 'congress-activity' && data ? (
                              <div className="snr-rich">
                                {data.map((w) => (
                                  <span key={w.key} className="snr-trade">
                                    <span className="snr-trade-member">{w.label}</span>
                                    <span className="snr-trade-type">
                                      House{' '}
                                      {w.house == null ? 'n/a' : w.house.toLocaleString('en-US')}
                                    </span>
                                    <span className="snr-trade-date">
                                      Senate{' '}
                                      {w.senate == null ? 'n/a' : w.senate.toLocaleString('en-US')}
                                      {w.senateOk ? '' : ' (coverage-limited)'}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'insider-buys' && data ? (
                              <div className="snr-rich">
                                {data.slice(0, 5).map((b) => (
                                  <span
                                    key={`${b.ticker}-${b.reporter}-${b.date}`}
                                    className="snr-trade"
                                  >
                                    <span className="snr-trade-member">{b.ticker}</span>
                                    <span className="snr-trade-type">{usdTight(b.value)}</span>
                                    <span className="snr-trade-date">{b.role}</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'flow-exits' && data ? (
                              <div className="snr-rich">
                                {data.map((e) => (
                                  <span key={`${e.cik}-${e.label}`} className="snr-trade">
                                    <span className="snr-trade-member">{e.filer}</span>
                                    <span className="snr-trade-type snr-down">exited</span>
                                    <span className="snr-trade-range">{e.label}</span>
                                    <span className="snr-trade-date">{usdShort(e.valuePrior)}</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'sector-contracts' && data ? (
                              <div className="snr-rich">
                                {data.rows.map((r) => (
                                  <span key={r.ticker} className="snr-trade">
                                    <span className="snr-trade-member">{r.name || r.ticker}</span>
                                    <span className="snr-trade-type">{r.ticker}</span>
                                    <span className="snr-trade-date">
                                      {usdShort(data.rankBy === 'latest' ? r.latest : r.prior)} · FY
                                      {data.rankBy === 'latest' ? data.latestFy : data.priorFy}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'pol-buys' && data ? (
                              <div className="snr-rich">
                                {data.map((b, k) => (
                                  <span key={`${b.ticker}-${k}`} className="snr-trade">
                                    <span className="snr-trade-member">{b.ticker}</span>
                                    <span className="snr-trade-type snr-up">
                                      {b.count} {b.count === 1 ? 'buy' : 'buys'}
                                    </span>
                                    {b.range ? (
                                      <span className="snr-trade-range">{b.range}</span>
                                    ) : null}
                                    <span className="snr-trade-date">{relativeDay(b.last)}</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'pol-oversight' && data ? (
                              <div className="snr-rich">
                                {data.trades.map((t, k) => (
                                  <span key={`${t.ticker}-${k}`} className="snr-trade">
                                    <span className="snr-trade-member">{t.ticker}</span>
                                    <span
                                      className={`snr-trade-type ${
                                        /sale|sell/i.test(t.type) ? 'snr-down' : 'snr-up'
                                      }`}
                                    >
                                      {t.type}
                                    </span>
                                    {t.committee ? (
                                      <span className="snr-trade-range">{t.committee}</span>
                                    ) : null}
                                    <span className="snr-trade-date">{relativeDay(t.date)}</span>
                                  </span>
                                ))}
                                <span className="snr-row-line">
                                  {data.matched} of {data.total} trades in 24 months
                                </span>
                              </div>
                            ) : null}

                            {d.id === 'sec-filings' && data ? (
                              <div className="snr-rich">
                                {data.map((f, k) => (
                                  <span key={`${f.form}-${k}`} className="snr-trade">
                                    <span className="snr-trade-type">{f.form}</span>
                                    <span className="snr-trade-member">{f.filer}</span>
                                    <span className="snr-trade-date">{relativeDay(f.filedAt)}</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === '13f' && data ? (
                              <div className="snr-rich">
                                {data.map((h, k) => (
                                  <span key={`${h.filer}-${k}`} className="snr-trade">
                                    <span className="snr-trade-member">{h.filer}</span>
                                    {h.changeType ? (
                                      <span
                                        className={`snr-trade-type ${
                                          /trim|exit/i.test(h.changeType) ? 'snr-down' : 'snr-up'
                                        }`}
                                      >
                                        {h.changeType}
                                      </span>
                                    ) : null}
                                    <span className="snr-trade-date">
                                      {[usdShort(h.valueUsd), h.quarter]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'lobbying' && data ? (
                              <div className="snr-rich">
                                <span className="snr-rich-name">{data.client}</span>
                                <div className="snr-stat-strip snr-stat-strip--3">
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">FILINGS</span>
                                    <span className="snr-stat-value">
                                      {countShort(data.filings)}
                                    </span>
                                    <span className="snr-stat-cap">
                                      {data.fromYear} to {data.toYear}
                                    </span>
                                  </div>
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">FIRMS</span>
                                    <span className="snr-stat-value">
                                      {countShort(data.registrantCount)}
                                    </span>
                                    <span className="snr-stat-cap">registrants</span>
                                  </div>
                                  <div className="snr-stat">
                                    <span className="snr-stat-label">IN-HOUSE</span>
                                    <span className="snr-stat-value">
                                      {data.inHouse ? usdShort(data.inHouse.spend) : 'n/a'}
                                    </span>
                                    <span className="snr-stat-cap">
                                      {data.inHouse
                                        ? `${data.inHouse.year} self-reported`
                                        : 'no self-filing'}
                                    </span>
                                  </div>
                                </div>
                                {data.registrants.map((r) => (
                                  <span key={r} className="snr-trade">
                                    <span className="snr-trade-member">{r}</span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {d.id === 'prediction-markets' && data ? (
                              <div className="snr-rich">
                                {data.map((mk, k) => (
                                  <span key={`${mk.question}-${k}`} className="snr-trade">
                                    <span className="snr-trade-member">{mk.question}</span>
                                    {typeof mk.probability === 'number' ? (
                                      <span className="snr-trade-type snr-up">
                                        {Math.round(mk.probability * 100)}% YES
                                      </span>
                                    ) : null}
                                    <span className="snr-trade-date">
                                      {mk.related ? 'related' : mk.platform}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {!data && evidence.length ? (
                              <ul className="snr-row-ev">
                                {evidence.map((ev, k) => (
                                  <li key={`${d.id}-${k}`}>
                                    {ev.url ? (
                                      <a
                                        href={ev.url}
                                        {...(/^https?:/.test(ev.url)
                                          ? { target: '_blank', rel: 'noopener noreferrer' }
                                          : {})}
                                      >
                                        {ev.title || d.name}
                                      </a>
                                    ) : (
                                      <span>{ev.title || d.name}</span>
                                    )}
                                    {ev.date ? (
                                      <span className="snr-row-ev-date">
                                        {String(ev.date).slice(0, 10)}
                                      </span>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                {/* Nov 4 (v2): a flows ping puts Sector flows and Who sold the
                  most here, under the matches, instead of below the fold in
                  the right-hand stack. Page only; below 1024px the stack's
                  own copy shows instead (sonar-flows.css). */}
                {stage2 && isPage && live?.dossier?.kind === 'flows' ? (
                  <FlowsDetailCards dossier={live.dossier} onGate={() => openGate()} />
                ) : null}

                {/* The "13F, LOBBYING, WEB / 3 MORE" footer is gone. It existed
                to admit that three of the eight datasets were not on screen,
                which stopped being true once all eight render. */}
              </div>
            ) : null}

            {/* Stage 2's right-hand stack. In the DOM only once a ping has
              actually returned a dossier, so nothing empty is ever laid out.
              The orbital stays in .snr-col-radar and is repositioned by grid
              rather than moved into this wrapper: reparenting it would remount
              the map and restart its drift mid-glide. */}
            {/* A member of Congress: portfolio chart and similar portfolios in
              place of the price chart and the news list. Same .snr-fund /
              .snr-news shells, so the geometry budget, the card entrance and
              the orbital's "last card landed" signal all hold unchanged. */}
            {/* Nov 6: on a board the stack's cards move into the board's charts and data. */}
            {anyBoard ? null : stackBlock}
          </div>

          {/* Nov 6 (/datasets): the country answer board. Under the ping bar, the
            resources belt, then the whole answer across the full width (executive
            answer, country intelligence, breakdown, coverage, evidence, news,
            charts, transmission map, key chart and indicators, scenarios, data
            not available), packed so no row leaves a gap. Inside the band so the
            --snr-* tokens and card shells hold. */}
          {/* Nov 13: the resources belt gives way to the Desk Summary's Evidence and sources. */}
          {board ? (
            <>
              <SonarStackBoundary key={`board-${live?.rawQuery || live?.query || 'none'}`}>
                <SonarCountryBoard
                  live={live}
                  access={answerAccess}
                  onDeep={runDeep}
                  onRun={runWorkspacePing}
                  deepNote={deepNoteFrom(bandEstimate)}
                  queryBar={answerBar}
                  onFollowUp={followUp}
                  onRestore={restoreEntry}
                  sessionId={sessionId}
                  messageActions={pingActions}
                  deepAction={deepAction || afterAnswer}
                  news={railNews}
                  extra={stackTop}
                  notice={
                    live?.understood && !pinging ? (
                      <SonarUnderstoodNotice
                        understood={live.understood}
                        rawQuery={live.rawQuery}
                        onSearchInstead={() => runPing(live.rawQuery, { noCorrect: true })}
                        onForce={(force) => runPing(live.rawQuery, { force })}
                      />
                    ) : null
                  }
                />
              </SonarStackBoundary>
            </>
          ) : null}

          {/* Nov 6 (/datasets): every other answer, on the same board. */}
          {pingBoard ? (
            <>
              <SonarStackBoundary key={`pboard-${live?.rawQuery || live?.query || 'none'}`}>
                <SonarPingBoard
                  live={live}
                  answer={boardAnswer}
                  visual={stage2 ? stackBlock : leadTop}
                  access={answerAccess}
                  onDeep={runDeep}
                  onRun={runWorkspacePing}
                  deepNote={deepNoteFrom(bandEstimate)}
                  queryBar={answerBar}
                  onFollowUp={followUp}
                  onRestore={restoreEntry}
                  sessionId={sessionId}
                  messageActions={pingActions}
                  deepAction={deepAction || afterAnswer}
                  notice={
                    live?.understood && !pinging ? (
                      <SonarUnderstoodNotice
                        understood={live.understood}
                        rawQuery={live.rawQuery}
                        onSearchInstead={() => runPing(live.rawQuery, { noCorrect: true })}
                        onForce={(force) => runPing(live.rawQuery, { force })}
                      />
                    ) : null
                  }
                />
              </SonarStackBoundary>
            </>
          ) : null}

          {/* A ping that lands without a dossier has no right-hand stack, so
            the matching dataset cards fall back to a row under the columns. */}
          {leadTop && answerReady && !stage2 && !pingBoard ? (
            <div className="snr-stack-fallback">{leadTop}</div>
          ) : null}
        </div>

        {/* One continue control: a translucent white bar flush with the band's
          bottom edge, fading up into the green. It replaces the two bouncing
          arrows that used to sit at the content box's edges. The bar leaves the
          flow, so the 56px it occupies is reserved by .snr-inner's bottom
          padding rather than by a flex row; the vertical budget still carries
          the zone (sonar-geometry.js `arrow`). */}
        {lockedIn && arrowReady ? (
          <button
            type="button"
            className="snr-continue-bar"
            aria-label="Continue to the rest of the page"
            onClick={onContinue}
          >
            <i className="bi bi-chevron-down" aria-hidden="true" />
          </button>
        ) : null}
      </section>
      {/* Below the band, once a real ping has answered: the sanctions panel when
        the ping was about sanctions, three columns of news, and the web
        sources. Outside the band so the locked one-screen
        composition above keeps its geometry. */}
      {/* Below the band, the result's own panels come first (the industry
        layout, the country ranking), then the research deck (sanctions, news
        columns). Nov 4: the panels used to sit
        under the deck, a full screen further down. */}
      {answerReady ? <div id="sonar-more" className="snr-more-anchor" aria-hidden="true" /> : null}
      {answerReady && live?.dossier?.kind === 'industry' ? (
        <IndustryLayout dossier={live.dossier} />
      ) : null}
      {answerReady && live?.dossier?.rank ? (
        <CountryRankPanel
          dossier={live.dossier}
          onFollowup={(q) => {
            setQueryValue(q);
            runPing(q);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      ) : null}
      {answerReady ? (
        <SonarResearchDeck
          live={live}
          hideNews={railPlaced}
          hideSanctions={Boolean(sanctionsRail)}
        />
      ) : null}
    </div>
  );
}

export default SonarSection;

/* Sonar 6.7 stabilization (Nov 30 2026): the computed-question state inside the universal
   shell, so a Quick ping that is really a screen still shows Research controls, Evidence and
   sources and Next steps beside the card. Next steps are the contract's own actions. */
const computedSteps = (c) => computedStepsOf({ ...c, computed: true });

function ComputedInShell({ computed, onStandardResearch, onRephrase }) {
  const contract = computed.contract;
  const run =
    typeof onStandardResearch === 'function'
      ? () => onStandardResearch(computed.query, { classification: null, goDeeper: null })
      : null;
  const steps = (contract.nextSteps || computedSteps(contract))
    .filter((st) => (st.action === 'standard' ? Boolean(run) : st.action === 'rephrase'))
    .map((st) => ({
      key: st.id,
      icon: st.action === 'standard' ? 'bi-play-fill' : 'bi-pencil',
      title: st.label,
      line:
        st.action === 'standard'
          ? 'Runs the calculation over filed figures; nothing was spent on this ping.'
          : 'Puts the normalized wording in the search pill.',
      action: st,
    }));
  const tools = workspaceTools({
    steps,
    onStep: (st) => (st.action.action === 'standard' ? run?.() : onRephrase(st.action.query)),
  });
  return (
    <SonarAnswerFrame present={['summary']} tools={tools}>
      <SonarComputedRequired contract={contract} onRun={run} onRephrase={onRephrase} />
    </SonarAnswerFrame>
  );
}
