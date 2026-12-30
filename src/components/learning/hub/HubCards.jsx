'use client';

/**
 * Learning Center sections (Dec 28 2026), on the dashboard kit
 * (docs/EZANA_BRANDING_GUIDE.md section 28).
 * Presentational: the page derives every number from src/lib/learning/hub-model.js and passes it
 * in with a status ('loading' | 'ready' | 'error') per data source, so each section draws its own
 * skeleton, empty line and inline error with Retry.
 */
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ActionButton } from '@/components/ds';
import { Card, InfoTip, SearchCombo, Segmented, Skeleton, cx, k } from '@/components/dashboard/kit';
import { EndTag, endTagWidth } from '@/components/home/PortfolioComparisonChart';
import { DateSelector } from '@/components/ui/DateSelector';
import { CHART } from '@/lib/chart-theme';
import {
  LEVELS,
  RANGES,
  fmtCountdown,
  fmtHours,
  fmtInt,
  fmtRatio,
  fmtSigned,
  fmtSignedPct,
  levelLabel,
  levelName,
  questEarned,
  searchCatalogue,
  tierName,
  tierRows,
  trackName,
  trackStyle,
  utcWeekday,
  yTicks,
} from '@/lib/learning/hub-model';

const courseHref = (id) => `/learning-center/course/${id}`;
const NA = 'N/A';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/* ------------------------------------------------------------------ */
/* Atoms                                                               */
/* ------------------------------------------------------------------ */

function Bar({ value, max, label }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <span
      className="lh-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <span className="lh-bar__fill" style={{ width: `${pct}%` }} />
    </span>
  );
}

/** A small marker in the tier's colour. Always sits beside the tier's name. */
function TierMark({ tierKey }) {
  return <span className={`lh-gem lh-gem--${tierKey}`} aria-hidden="true" />;
}

function Skel({ w = '100%', h = 12 }) {
  return <span className="lh-skel" style={{ width: w, height: h }} aria-hidden="true" />;
}

/** Inline error: one line and Retry. The rest of the page keeps working. */
function SectionError({ children, onRetry }) {
  return (
    <p className="lh-error" role="alert">
      <i className="bi bi-exclamation-triangle" aria-hidden="true" />
      <span>{children}</span>
      <button type="button" className="lh-textact" onClick={onRetry}>
        Retry
      </button>
    </p>
  );
}

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

const days = (n) => `${fmtInt(n)} day${n === 1 ? '' : 's'}`;
const courseMeta = (c) =>
  `${trackName(c.track)} · ${levelName(c.level)} · ${c.duration_minutes} min`;

/** One course in a side list: play icon, title, where it sits, then an action. */
function CourseLink({ course, action }) {
  return (
    <Link href={courseHref(course.id)} className="lh-pick">
      <i className="bi bi-play-fill" aria-hidden="true" />
      <span className="lh-pick__txt">
        <span className="lh-row-title">{course.title}</span>
        <span className="lh-row-meta">{courseMeta(course)}</span>
      </span>
      {action}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Page controls: search, saved courses, resume                        */
/* ------------------------------------------------------------------ */

/** Search over the whole catalogue: a track opens its path, a course opens the course. */
export function LearningSearch({ onTrack }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const hits = useMemo(() => searchCatalogue(q), [q]);
  return (
    <SearchCombo
      className="lh-search"
      label="Search courses, topics or tracks"
      placeholder="Search courses, topics or tracks"
      query={q}
      onQuery={setQ}
      groups={[
        {
          title: 'Tracks',
          items: hits.tracks.map((id) => ({
            key: id,
            lead: <i className={`bi ${trackStyle(id).icon}`} aria-hidden="true" />,
            label: trackName(id),
            onSelect: () => {
              setQ('');
              onTrack(id);
            },
          })),
        },
        {
          title:
            hits.total > hits.courses.length
              ? `Courses (first ${hits.courses.length} of ${hits.total})`
              : 'Courses',
          items: hits.courses.map((c) => ({
            key: c.id,
            lead: <i className="bi bi-journal-text" aria-hidden="true" />,
            label: c.title,
            meta: courseMeta(c),
            onSelect: () => router.push(courseHref(c.id)),
          })),
        },
      ]}
    />
  );
}

export function PageActions({ status, resume, savedCount, onSaved }) {
  return (
    <div className="lh-actions">
      <ActionButton icon="bi-bookmark" onClick={onSaved}>
        Saved courses{savedCount != null ? ` (${fmtInt(savedCount)})` : ''}
      </ActionButton>
      {status === 'loading' ? (
        <Skel h={40} />
      ) : resume?.course ? (
        <ActionButton variant="primary" icon="bi-play-fill" href={courseHref(resume.course.id)}>
          {resume.isNew ? 'Start learning' : 'Resume learning'}
        </ActionButton>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Metrics strip                                                       */
/* ------------------------------------------------------------------ */

function Kpi({ icon, label, info, status, context, words, children }) {
  return (
    <SummaryMetric
      icon={icon}
      label={label}
      info={info}
      loading={status === 'loading'}
      na={status === 'error'}
      context={status === 'error' ? null : context}
      words={words}
    >
      {status === 'error' ? NA : children}
    </SummaryMetric>
  );
}

function Delta({ change }) {
  if (!change) return null;
  const tone = change.delta > 0 ? 'up' : change.delta < 0 ? 'down' : 'flat';
  return (
    <span className={`lh-delta is-${tone}`}>
      {change.delta === 0 ? '0' : fmtSigned(change.delta)}
      {change.delta !== 0 && change.pct != null ? ` (${fmtSignedPct(change.pct)})` : ''} in 7D
      <span className="lh-sr"> (rating change over the last 7 days)</span>
    </span>
  );
}

export function KpiStrip({
  ratingStatus,
  rating,
  change,
  tier,
  streakStatus,
  streak,
  coursesStatus,
  badges,
  activeTracks,
  totalTracks,
  sampleAvailable,
  sampleOn,
  onSample,
}) {
  return (
    <section className="lh-strip" aria-label="Learning summary">
      <SummaryMetrics plain label="Learning figures">
        <Kpi
          icon="bi-lightning-charge"
          label="LearningELO"
          status={ratingStatus}
          info={
            <InfoTip
              label="LearningELO"
              text="Rating earned from passed courses and daily quest rewards, across all tracks."
            />
          }
          context={<Delta change={change} />}
        >
          {fmtInt(rating)}
        </Kpi>
        <Kpi icon="bi-award" label="Current tier" status={ratingStatus} words>
          {tier ? (
            <span className="lh-kpi__words">
              <TierMark tierKey={tier.key} />
              {tierName(tier)}
            </span>
          ) : (
            NA
          )}
        </Kpi>
        <Kpi icon="bi-fire" label="Current streak" status={streakStatus}>
          {streak ? days(streak.current) : NA}
        </Kpi>
        <Kpi icon="bi-patch-check" label="Badges earned" status={coursesStatus}>
          <Link href="/learning-center/badges" className="lh-kpi__link">
            {fmtInt(badges)}
            <span className="lh-sr"> badges earned, open the badges page</span>
          </Link>
        </Kpi>
        <Kpi icon="bi-layers" label="Active tracks" status={coursesStatus}>
          {fmtRatio(activeTracks, totalTracks)}
        </Kpi>
      </SummaryMetrics>
      {sampleAvailable ? (
        <p className="lh-sample">
          {sampleOn ? (
            <span
              className="lh-tag"
              title="Only admin and demo accounts see this. Nothing done to it is saved."
            >
              Sample content
            </span>
          ) : null}
          <button
            type="button"
            className="lh-textact"
            aria-label={sampleOn ? 'Hide sample content and show my data' : undefined}
            onClick={() => onSample(!sampleOn)}
          >
            {sampleOn ? 'Hide' : 'Show sample content'}
          </button>
        </p>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Your tracks                                                         */
/* ------------------------------------------------------------------ */

export function TracksCard({ status, tracks, selected, onSelect, onRetry }) {
  return (
    <Card
      className="lh-tracks"
      title="Your tracks"
      titleExtra={<span className={k.count}>({tracks.length})</span>}
    >
      {status === 'error' ? (
        <SectionError onRetry={onRetry}>Your track progress could not load.</SectionError>
      ) : null}
      <ul className="lh-tracks__list">
        {tracks.map((t) => {
          const on = t.id === selected;
          return (
            <li key={t.id}>
              <button
                type="button"
                className="lh-track"
                aria-pressed={on}
                onClick={() => onSelect(t.id)}
              >
                <i className={`bi ${trackStyle(t.id).icon}`} aria-hidden="true" />
                <span className="lh-track__body">
                  <span className="lh-track__name">{trackName(t.id)}</span>
                  {status === 'loading' ? (
                    <Skel h={6} />
                  ) : status === 'ready' ? (
                    <Bar value={t.done} max={t.total} label={`${trackName(t.id)} progress`} />
                  ) : null}
                  <span className="lh-track__count">
                    {status === 'ready' ? fmtRatio(t.done, t.total) : `${NA} / ${fmtInt(t.total)}`}{' '}
                    completed
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Rating history, with the tier and the network position              */
/* ------------------------------------------------------------------ */

const DAY_MS = 86400000;

/**
 * X-axis ticks and their label format, chosen by the span on screen so no
 * label repeats: up to about three months shows days ("Sep 04"); longer
 * spans show the first of each month ("Sep", or "Sep 2026" past a year).
 */
function timeAxis(data) {
  if (data.length < 2) return { ticks: [], fmt: () => '' };
  const lo = data[0].t;
  const hi = data[data.length - 1].t;
  const spanDays = (hi - lo) / DAY_MS;
  const label = (opts) => (t) =>
    new Date(t).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
  if (spanDays <= 100) {
    const n = Math.min(6, Math.max(1, Math.floor(spanDays)));
    const ticks = Array.from(
      { length: n + 1 },
      (_, i) => lo + Math.round(((hi - lo) * i) / n / DAY_MS) * DAY_MS,
    );
    return { ticks: [...new Set(ticks)], fmt: label({ month: 'short', day: '2-digit' }) };
  }
  const months = [];
  const d = new Date(lo);
  let m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (d.getUTCDate() === 1 ? 0 : 1), 1);
  while (m <= hi) {
    months.push(m);
    const x = new Date(m);
    m = Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1);
  }
  const step = Math.ceil(months.length / 7);
  return {
    ticks: months.filter((_, i) => i % step === 0),
    fmt: label(spanDays > 366 ? { month: 'short', year: 'numeric' } : { month: 'short' }),
  };
}

function HistoryTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="bs-chart-tooltip">
      <div className="bs-chart-tooltip-date">
        {new Date(p.t).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        })}
      </div>
      <div className="bs-chart-tooltip-val">
        {fmtInt(p.rating)}
        {p.delta ? (
          <span className="bs-chart-tooltip-detail"> {fmtSigned(p.delta)} that day</span>
        ) : null}
      </div>
      {(p.reasons || []).map((r) => (
        <div key={r} className="lh-tip__why">
          {r}
        </div>
      ))}
    </div>
  );
}

/** Tier, points to the next one and network position; the whole ladder opens under it. */
function TierSummary({ rating, tier, next, network }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lh-tier">
      <div className="lh-tier__line">
        <p>
          <TierMark tierKey={tier.key} />
          <strong>{tierName(tier)}</strong>
          <span>
            {next ? (
              <>
                <span className="lh-num">{fmtInt(next.needed)}</span> ELO to {tierName(next.tier)}
              </>
            ) : (
              'Top tier reached'
            )}
          </span>
          <span>
            {network?.topPct != null ? (
              <>
                Top <span className="lh-num">{network.topPct}%</span> in your network
              </>
            ) : (
              'Follow other learners to see where you rank'
            )}
          </span>
        </p>
        <button
          type="button"
          className="lh-textact"
          aria-expanded={open}
          aria-controls="lh-tier-list"
          onClick={() => setOpen((v) => !v)}
        >
          Rating tiers <i className={`bi bi-chevron-${open ? 'up' : 'down'}`} aria-hidden="true" />
        </button>
      </div>
      {next ? (
        <Bar
          value={Math.round(rating) - tier.min}
          max={next.tier.min - tier.min}
          label={`Progress from the ${tierName(tier)} to the ${tierName(next.tier)}`}
        />
      ) : null}
      {open ? (
        <div id="lh-tier-list">
          <ol className="lh-tier__list">
            {tierRows()
              .reverse()
              .map((t) => (
                <li key={t.key} aria-current={t.key === tier.key ? 'true' : undefined}>
                  <span>
                    <TierMark tierKey={t.key} />
                    {tierName(t)}
                    {t.key === tier.key ? ' (you)' : ''}
                  </span>
                  <span className="lh-num">{t.range}</span>
                </li>
              ))}
          </ol>
          <p className={k.note}>
            Tiers follow your overall LearningELO. They are not course levels.
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function RatingHistory({
  status,
  points,
  range,
  onRange,
  rating,
  tier,
  next,
  network,
  onRetry,
}) {
  const ticks = useMemo(() => yTicks(points), [points]);
  /* A true time axis: days are spaced by date, not by how many had activity. */
  const data = useMemo(
    () => points.map((p) => ({ ...p, t: Date.parse(`${p.date}T00:00:00Z`) })),
    [points],
  );
  const axis = useMemo(() => timeAxis(data), [data]);
  const last = data[data.length - 1];
  const tag = last ? fmtInt(last.rating) : '';

  return (
    <Card
      className={k.chartHost}
      title="Rating history"
      titleExtra={<span className={k.count}>(LearningELO)</span>}
      tools={
        <DateSelector
          className="bs-cmp-ranges"
          ranges={RANGES}
          value={range}
          onChange={onRange}
          showCustomDateButton={false}
          size="xs"
        />
      }
    >
      {status === 'loading' ? (
        <div
          className={k.skel}
          style={{ height: 248 }}
          aria-busy="true"
          aria-label="Loading chart"
        />
      ) : status === 'error' ? (
        <SectionError onRetry={onRetry}>Your rating history could not load.</SectionError>
      ) : points.length < 2 ? (
        <div className={k.state}>
          <i className="bi bi-graph-up" aria-hidden="true" />
          <span>Pass a course quiz to start your rating history.</span>
          <a href="#lh-path" className={k.link}>
            Go to your active path
          </a>
        </div>
      ) : (
        <div
          className="bs-cmp-body"
          style={{ height: 248 }}
          role="img"
          aria-label={`LearningELO over ${range}: from ${fmtInt(data[0].rating)} to ${tag}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 12, right: Math.ceil(endTagWidth(tag)) + 10, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="lhEloFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={CHART.primaryStroke}
                    stopOpacity={CHART.gradientFromOpacity}
                  />
                  <stop
                    offset="100%"
                    stopColor={CHART.primaryStroke}
                    stopOpacity={CHART.gradientToOpacity}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray={CHART.gridDash}
                stroke={CHART.gridStroke}
                vertical={false}
              />
              <XAxis
                tickMargin={CHART.xTickMargin}
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tick={CHART.tick}
                axisLine={false}
                tickLine={false}
                ticks={axis.ticks}
                interval="preserveStartEnd"
                minTickGap={24}
                tickFormatter={axis.fmt}
              />
              <YAxis
                tickMargin={CHART.yTickMargin}
                tick={CHART.tick}
                axisLine={false}
                tickLine={false}
                width={48}
                ticks={ticks}
                domain={[ticks[0], ticks[4]]}
                tickFormatter={fmtInt}
              />
              <ChartTooltip
                content={<HistoryTip />}
                cursor={{ stroke: 'var(--border-primary)', strokeWidth: 1 }}
              />
              <ReferenceLine
                y={last.rating}
                stroke="transparent"
                label={<EndTag text={tag} color={CHART.primaryStroke} />}
              />
              {/* The rating only moves when something is passed, so the line steps. */}
              <Area
                type="stepAfter"
                dataKey="rating"
                stroke={CHART.primaryStroke}
                strokeWidth={1.75}
                fill="url(#lhEloFill)"
                dot={false}
                activeDot={{ r: 3, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      {status === 'ready' && tier ? (
        <TierSummary rating={rating} tier={tier} next={next} network={network} />
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Active path: the track, its levels and its courses                  */
/* ------------------------------------------------------------------ */

function StatusMark({ r }) {
  const icon =
    r.state === 'completed'
      ? 'bi-check-circle-fill'
      : r.state === 'next' || r.inProgress
        ? 'bi-play-circle'
        : 'bi-circle';
  return <i className={`bi ${icon} lh-course__mark`} aria-hidden="true" />;
}

function CourseStatus({ r }) {
  if (r.state === 'completed')
    return (
      <span className="lh-tag is-done">
        <i className="bi bi-check-lg" aria-hidden="true" /> Completed
      </span>
    );
  if (r.inProgress || r.resume)
    return <span className="ds-act ds-act--primary ds-act--sm">Resume</span>;
  if (r.state === 'next') return <span className="ds-act ds-act--secondary ds-act--sm">Start</span>;
  return <span className="lh-course__idle">Not started</span>;
}

function CourseRow({ r, showTrack, showLevel, onBookmark }) {
  const where = [showTrack && trackName(r.track), showLevel && levelName(r.level)]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className={`lh-course is-${r.state}`}>
      <Link href={courseHref(r.id)} className="lh-course__link">
        <StatusMark r={r} />
        <span className="lh-course__code">{r.code}</span>
        <span className="lh-course__txt">
          <span className="lh-row-title">{r.title}</span>
          <span className="lh-row-meta">{r.description}</span>
          {where ? <span className="lh-row-meta">{where}</span> : null}
        </span>
        <span className="lh-course__mins">{r.minutes} min</span>
        <span className="lh-course__elo">{r.reward != null ? `+${r.reward} ELO` : NA}</span>
        <span className="lh-course__status">
          <CourseStatus r={r} />
        </span>
      </Link>
      <button
        type="button"
        className="lh-save"
        aria-pressed={r.bookmarked}
        aria-label={r.bookmarked ? `Remove ${r.title} from saved` : `Save ${r.title}`}
        onClick={() => onBookmark(r.id, !r.bookmarked)}
      >
        <i
          className={`bi ${r.bookmarked ? 'bi-bookmark-fill' : 'bi-bookmark'}`}
          aria-hidden="true"
        />
      </button>
    </li>
  );
}

export function ActivePath({
  status,
  trackId,
  level,
  current,
  counts,
  rows,
  browsing,
  query,
  onQuery,
  savedOnly,
  onSavedOnly,
  savedCount,
  trackDone,
  trackTotal,
  onLevel,
  onBookmark,
  onRetry,
}) {
  const ready = status === 'ready';
  const notStarted = trackDone === 0 && !rows.some((r) => r.inProgress);
  const sub = !ready
    ? `${fmtInt(trackTotal)} courses across ${LEVELS.length} levels.`
    : notStarted
      ? `${fmtInt(trackTotal)} courses across ${LEVELS.length} levels. Start with the ${levelName(LEVELS[0].key)}.`
      : trackDone >= trackTotal
        ? 'Every course in this track is complete.'
        : `You are working in the ${levelName(current)}. Every course is open.`;
  const c = counts[level];
  const heading = savedOnly ? 'Saved courses' : browsing ? trackName(trackId) : levelName(level);
  const tally = !browsing
    ? `${fmtInt(c.done)} of ${fmtInt(c.total)} complete`
    : `${fmtInt(rows.length)} ${rows.length === 1 ? 'course' : 'courses'}${savedOnly ? ' across all tracks' : ''}`;

  return (
    <section
      id="lh-path"
      className="lh-path"
      aria-labelledby="lh-path-h"
      data-task-target="learning-module-card"
      tabIndex={-1}
    >
      <div className="lh-hero">
        <div className="lh-hero__txt">
          <p className="lh-hero__label">Active path</p>
          <h2 id="lh-path-h" className="lh-hero__title">
            {trackName(trackId)}
          </h2>
          <p className="lh-hero__sub">{sub}</p>
          {ready ? (
            <p className="lh-hero__done">
              <Bar value={trackDone} max={trackTotal} label={`${trackName(trackId)} completion`} />
              <span>
                <span className="lh-num">{fmtRatio(trackDone, trackTotal)}</span> courses complete (
                <span className="lh-num">{Math.round((trackDone / trackTotal) * 100)}%</span>)
              </span>
            </p>
          ) : null}
        </div>
        <i className={`bi ${trackStyle(trackId).icon} lh-hero__icon`} aria-hidden="true" />
      </div>

      <div className="lh-levels">
        <Segmented
          words
          large
          label="Course level"
          value={browsing ? null : level}
          onChange={onLevel}
          options={LEVELS.map((l) => ({
            value: l.key,
            label: (
              <>
                {levelName(l.key)}
                {ready ? (
                  <span className="lh-levels__n">
                    ({fmtRatio(counts[l.key].done, counts[l.key].total)})
                  </span>
                ) : null}
              </>
            ),
          }))}
        />
      </div>

      <Card
        className="lh-list"
        title={heading}
        titleExtra={
          ready ? (
            <span className="lh-list__tally" role={browsing ? 'status' : undefined}>
              {tally}
            </span>
          ) : null
        }
        tools={
          <>
            <label className="lh-find">
              <i className="bi bi-search" aria-hidden="true" />
              <span className="lh-sr">Filter this track by title or description</span>
              <input
                type="search"
                placeholder="Filter courses by title or description"
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                autoComplete="off"
              />
            </label>
            <ActionButton
              size="sm"
              icon={savedOnly ? 'bi-bookmark-fill' : 'bi-bookmark'}
              aria-pressed={savedOnly}
              onClick={() => onSavedOnly(!savedOnly)}
            >
              Saved{savedCount != null ? ` (${fmtInt(savedCount)})` : ''}
            </ActionButton>
          </>
        }
      >
        {status === 'loading' ? (
          <Skeleton rows={6} height={40} gap={16} />
        ) : status === 'error' ? (
          <SectionError onRetry={onRetry}>Your courses could not load.</SectionError>
        ) : rows.length === 0 ? (
          <p className="lh-empty">
            {savedOnly && !query.trim()
              ? 'No saved courses yet. Save a course with its bookmark.'
              : savedOnly
                ? 'No saved courses match this filter.'
                : `No courses in ${trackName(trackId)} match this filter.`}{' '}
            <button
              type="button"
              className="lh-textact"
              onClick={() => {
                onQuery('');
                onSavedOnly(false);
              }}
            >
              Show the active path
            </button>
          </p>
        ) : (
          <ul className="lh-courses">
            {rows.map((r) => (
              <CourseRow
                key={r.id}
                r={r}
                showTrack={savedOnly}
                showLevel={browsing}
                onBookmark={onBookmark}
              />
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Daily quest                                                         */
/* ------------------------------------------------------------------ */

export function DailyQuest({
  status,
  coursesStatus,
  featured,
  featuredResume,
  tasks,
  resetsAt,
  onRetry,
  onBeginnerPath,
}) {
  const now = useNow();
  const done = tasks.length > 0 && tasks.every((t) => t.done);
  return (
    <Card
      className="lh-quest"
      title="Daily quest"
      tools={
        status === 'ready' && resetsAt ? (
          <span className={k.note}>
            Resets in <span className="lh-num lh-strong">{fmtCountdown(resetsAt, now)}</span>
          </span>
        ) : null
      }
    >
      {coursesStatus === 'loading' ? (
        <Skeleton rows={1} height={40} />
      ) : coursesStatus === 'error' ? null : featured ? (
        <CourseLink
          course={featured}
          action={<span className="lh-go">{featuredResume ? 'Resume' : 'Start'}</span>}
        />
      ) : (
        <p className="lh-empty">Every course in this track is complete.</p>
      )}

      {status === 'loading' ? (
        <Skeleton rows={3} height={20} />
      ) : status === 'error' ? (
        <SectionError onRetry={onRetry}>Quest tasks could not load.</SectionError>
      ) : done ? (
        <p className="lh-quest__done" role="status">
          <i className="bi bi-patch-check-fill" aria-hidden="true" />
          <span>
            <strong>Quest complete.</strong> You earned{' '}
            <span className="lh-reward">+{questEarned(tasks)} ELO</span> today. Next quest in{' '}
            <span className="lh-num">{fmtCountdown(resetsAt, now)}</span>.
          </span>
        </p>
      ) : tasks.length === 0 ? (
        <p className="lh-empty">No quest tasks today. A new quest starts at midnight UTC.</p>
      ) : (
        <ul
          className="lh-tasks"
          aria-label="Quest tasks. They are ticked for you when you finish them."
        >
          {tasks.map((t) => (
            <li key={t.id} className={t.done ? 'is-done' : undefined}>
              <i className={`bi ${t.done ? 'bi-check-circle-fill' : 'bi-circle'}`} aria-hidden />
              <span>
                {t.label}
                {t.target > 1 && !t.done ? (
                  <span className="lh-num lh-muted"> ({fmtRatio(t.progress, t.target)})</span>
                ) : null}
                <span className="lh-sr">{t.done ? ', done' : ', not done yet'}</span>
              </span>
              <span className="lh-reward">+{t.reward_elo} ELO</span>
            </li>
          ))}
        </ul>
      )}

      {onBeginnerPath ? (
        <button type="button" className="lh-textact lh-textact--wrap" onClick={onBeginnerPath}>
          <i className="bi bi-mortarboard" aria-hidden="true" />
          <span>New to investing? Start with the Bronze level of {trackName('stocks')}</span>
        </button>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Your progress (the selected track) and the week                     */
/* ------------------------------------------------------------------ */

function Stat({ icon, label, info, loading, children }) {
  return (
    <div>
      <dt>
        <i className={`bi ${icon}`} aria-hidden="true" />
        {label}
        {info}
      </dt>
      <dd>{loading ? <Skel w={56} h={20} /> : children}</dd>
    </div>
  );
}

function Week({ status, streak, onRetry }) {
  const week = Array.isArray(streak?.week) && streak.week.length === 7 ? streak.week : null;
  const today = utcWeekday(useNow());
  return (
    <div className="lh-week">
      <div className="lh-week__head">
        <h3 className="lh-subtitle">Active days this week</h3>
        {status === 'ready' && streak ? (
          <span className={k.note}>
            Best streak <span className="lh-num lh-strong">{days(streak.best)}</span>
          </span>
        ) : null}
      </div>
      {status === 'loading' ? (
        <Skel h={40} />
      ) : status === 'error' ? (
        <SectionError onRetry={onRetry}>Your streak could not load.</SectionError>
      ) : week ? (
        <ol className="lh-week__days">
          {week.map((on, i) => {
            const state = on ? 'on' : i > today ? 'future' : i === today ? 'today' : 'off';
            const said = { on: 'active', future: 'still to come', today: 'not active yet' }[state];
            return (
              <li key={WEEKDAYS[i]} className={`is-${state}`}>
                <span aria-hidden="true">{WEEKDAYS[i]}</span>
                <i
                  className={`bi ${on ? 'bi-check-circle-fill' : state === 'off' ? 'bi-dash-circle' : 'bi-circle'}`}
                  aria-hidden="true"
                />
                <span className="lh-sr">
                  {WEEKDAY_NAMES[i]}: {said || 'no activity'}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="lh-empty">{NA}</p>
      )}
    </div>
  );
}

export function ProgressCard({
  status,
  trackId,
  stats,
  trackRating,
  ratingStatus,
  streakStatus,
  streak,
  onRetryCourses,
  onRetryStreak,
}) {
  const loading = status === 'loading';
  return (
    <Card
      className="lh-progress"
      title="Your progress"
      tools={<span className={k.note}>{trackName(trackId)}</span>}
    >
      {status === 'error' ? (
        <SectionError onRetry={onRetryCourses}>Your progress could not load.</SectionError>
      ) : (
        <>
          <dl className="lh-grid2">
            <Stat icon="bi-patch-question" label="Quizzes passed" loading={loading}>
              {fmtRatio(stats.quizzesPassed, stats.total)}
            </Stat>
            <Stat icon="bi-bullseye" label="Quiz accuracy" loading={loading}>
              {stats.accuracy != null ? `${stats.accuracy}%` : NA}
            </Stat>
            <Stat
              icon="bi-clock"
              label="Estimated hours"
              loading={loading}
              info={
                <InfoTip
                  label="estimated hours"
                  text="This month, from the listed length of the courses you passed. Not measured time."
                />
              }
            >
              {fmtHours(stats.minutesThisMonth)}
            </Stat>
            <Stat
              icon="bi-lightning-charge"
              label="Track rating"
              loading={ratingStatus === 'loading'}
            >
              {ratingStatus === 'error' ? NA : trackRating > 0 ? fmtSigned(trackRating) : '0'}
            </Stat>
          </dl>
          <p className="lh-progress__foot">
            <span>
              {loading ? (
                <Skel w={150} />
              ) : stats.nextBadge.left > 0 ? (
                <>
                  <span className="lh-num">{stats.nextBadge.left}</span>{' '}
                  {stats.nextBadge.left === 1 ? 'course' : 'courses'} to the{' '}
                  {levelLabel(stats.nextBadge.level)} level badge
                </>
              ) : (
                'Track complete'
              )}
            </span>
            <Link href="/learning-center/badges" className={k.link}>
              View badges <i className="bi bi-arrow-right" aria-hidden="true" />
            </Link>
          </p>
        </>
      )}
      <Week status={streakStatus} streak={streak} onRetry={onRetryStreak} />
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Recommended for you                                                 */
/* ------------------------------------------------------------------ */

export function RecommendedCard({ status, courses, onRetry }) {
  return (
    <Card
      title="Recommended for you"
      titleExtra={
        <InfoTip
          label="recommendations"
          text="The next courses in curriculum order: one in this track, then other tracks."
        />
      }
    >
      {status === 'loading' ? (
        <Skeleton rows={3} height={40} />
      ) : status === 'error' ? (
        <SectionError onRetry={onRetry}>Recommended courses could not load.</SectionError>
      ) : courses.length === 0 ? (
        <p className="lh-empty">
          You have completed every course.{' '}
          <Link href="/learning-center/badges" className="lh-link">
            View badges
          </Link>
        </p>
      ) : (
        <ul className="lh-picks">
          {courses.map((c) => (
            <li key={c.id}>
              <CourseLink
                course={c}
                action={<i className="bi bi-chevron-right" aria-hidden="true" />}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Saved courses dialog body                                           */
/* ------------------------------------------------------------------ */

export function SavedList({ status, courses, onRemove, onBrowse, onRetry }) {
  if (status === 'loading') return <Skeleton rows={3} height={40} />;
  if (status === 'error')
    return <SectionError onRetry={onRetry}>Your saved courses could not load.</SectionError>;
  if (!courses.length)
    return (
      <p className="lh-empty">
        No saved courses yet. Save a course with its bookmark and it will show up here.{' '}
        <button type="button" className="lh-textact" onClick={onBrowse}>
          Go to your active path
        </button>
      </p>
    );
  return (
    <ul className={cx('lh-picks', 'lh-saved')}>
      {courses.map((c) => (
        <li key={c.id}>
          <CourseLink course={c} />
          <button
            type="button"
            className="lh-save"
            aria-pressed="true"
            aria-label={`Remove ${c.title} from saved`}
            onClick={() => onRemove(c.id)}
          >
            <i className="bi bi-bookmark-fill" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
