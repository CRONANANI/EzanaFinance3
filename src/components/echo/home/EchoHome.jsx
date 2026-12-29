'use client';

/**
 * Ezana Echo home: editorial front page. Presentational: the route
 * (src/app/(dashboard)/ezana-echo/page.js and EchoHomeClient) owns data, URL
 * filters, paging, the Article of the Month pick, the hero teasers, Editors'
 * Picks and admin actions, and passes them in. Grid tiles come only from
 * packTiles().
 *
 * Order (Option 2 redesign, Nov 18 2026):
 *   1. Article of the Month: full-bleed photo, dark left scrim, white type,
 *      with two real teaser stories anchored along its bottom edge
 *   2. Editors' Picks: horizontal rail (src/lib/echo/editors-picks.js)
 *   3. Council band (council members only)
 *   4. The ONE category filter row (sections, region, range, search). The
 *      masthead carries no category links.
 *   5. Two columns: the story river (lead, 2x2, packTiles bento, Load more)
 *      and the discovery rail (Most read, Chart of the Week, The Evening Brief)
 *   6. Footer
 * The masthead stays in the route.
 *
 * Image rule: no photo renders wider than 640px. Every image box has a fixed
 * aspect ratio, a max-width cap in echo-home.css and a `sizes` string that
 * matches the cap, so next/image never fetches or upscales past it. The ONE
 * exception is the full-bleed Article of the Month (HeroBleed): `fill`,
 * `sizes="100vw"`, `priority`. An inset hero (`imageInset`) or a hero without
 * a photo keeps the capped split/text-only Hero.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { HOME_IMAGES_ENABLED } from '@/lib/echo/home-card-images';
import { packTiles, TOP_STORIES } from '@/lib/echo/bento-layout';
import { SECTIONS, REGIONS, RANGES, DEFAULT_FILTERS, emptyMessage } from '@/lib/echo/home-feed';
import { NEWSLETTER_CONSENT_TEXT } from '@/lib/newsletter/config';
import './echo-home.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SECTION_SHORT = Object.fromEntries(SECTIONS.map((s) => [s.id, s.short]));
/* The Our names tab's value: never a section id. */
const OUR_NAMES = '__ours';

/* `sizes` per image box; keep in step with the max-width caps in the CSS. */
const SIZES = {
  aotm: '(max-width: 640px) calc(100vw - 32px), (max-width: 1023px) 640px, 560px',
  lead: '(max-width: 640px) calc(100vw - 32px), (max-width: 1023px) 320px, 384px',
  standard: '(max-width: 640px) 96px, (max-width: 1023px) 240px, 300px',
  river: '(max-width: 640px) calc(100vw - 32px), 360px',
  teaser: '(max-width: 640px) 96px, 168px',
  pick: '(max-width: 640px) 88px, 112px',
  quad: '(max-width: 640px) 96px, 132px',
  /* the single full-bleed exception */
  bleed: '100vw',
};

/**
 * @param {object}   props
 * @param {object}   [props.hero]          { id, title, dek, kicker, section, date, mins, image, imageAlt, href }
 * @param {Array}    [props.aotmOptions]   earlier Articles of the Month: [{ month, story }]
 * @param {string}   [props.aotmMonth]     the past month on show, null = current
 * @param {Function} [props.onAotmChange]  (month | null) => void
 * @param {Array}    [props.teasers]       two stories anchored under the hero
 * @param {Array}    [props.editorsPicks]  Editors' Picks stories, in order
 * @param {Array}    props.mostRead        stories, up to 5, with `views`
 * @param {Array}    props.stories         the visible (filtered, paged) stories, in order
 * @param {object}   [props.chart]         Chart of the Week (rail)
 * @param {object}   props.filters         { section, region, range, q }
 * @param {Function} props.onFiltersChange (patch) => void
 * @param {boolean}  props.hasMore
 * @param {Function} props.onLoadMore
 * @param {'loading'|'ready'|'error'} props.status
 * @param {Function} props.onRetry
 * @param {Function} props.onSubscribe     async (email, consentText) => void, throws on failure
 * @param {boolean}  props.searchOpen
 * @param {Function} props.onSearchOpenChange
 * @param {boolean}  [props.isAdmin]
 * @param {Function} [props.onArchive]     (articleId) => void
 * @param {string}   [props.archivingId]
 * @param {React.ReactNode} [props.council] the council band (council members only)
 * @param {boolean}  [props.ourNames]      council members: offer the Our names tab
 * @param {'loading'|'ready'|'error'} [props.gridStatus] grid-only status (the Our
 *                         names tab waits for the council's tickers); defaults to status
 */
export default function EchoHome({
  hero,
  aotmOptions = [],
  aotmMonth = null,
  onAotmChange,
  teasers = [],
  editorsPicks = [],
  mostRead = [],
  stories = [],
  chart = null,
  filters = DEFAULT_FILTERS,
  onFiltersChange,
  hasMore = false,
  onLoadMore,
  status = 'ready',
  onRetry,
  onSubscribe,
  searchOpen = false,
  onSearchOpenChange,
  isAdmin = false,
  onArchive,
  archivingId = null,
  council = null,
  ourNames = false,
  gridStatus: gridStatusProp,
}) {
  const gridStatus = status === 'ready' && gridStatusProp ? gridStatusProp : status;
  const admin = isAdmin && onArchive ? { onArchive, archivingId } : null;
  // Stories 1-5: lead + 2x2. The bento only gets the rest (no chart: the
  // Chart of the Week lives in the rail).
  const lead = stories[0] || null;
  const quad = stories.slice(1, TOP_STORIES);
  const rest = useMemo(() => stories.slice(TOP_STORIES), [stories]);
  const tiles = useMemo(() => packTiles(rest, { chart: null }), [rest]);

  // Load more: focus moves to the first new card's primary link.
  const gridRef = useRef(null);
  const prevCount = useRef(0);
  const pendingFocus = useRef(false);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    if (pendingFocus.current && tiles.length > prevCount.current && gridRef.current) {
      const links = gridRef.current.querySelectorAll('.ech-tile__link');
      links[prevCount.current]?.focus();
    }
    pendingFocus.current = false;
    prevCount.current = tiles.length;
    setLoadingMore(false);
  }, [tiles.length]);

  const loadMore = () => {
    pendingFocus.current = true;
    setLoadingMore(true);
    onLoadMore?.();
  };

  const searchRef = useRef(null);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  const showSearch = searchOpen || Boolean(filters.q);
  const closeSearch = () => {
    onFiltersChange?.({ q: '' });
    onSearchOpenChange?.(false);
  };

  const bleed = Boolean(hero && hero.image && !hero.imageInset);

  return (
    <main className="ech-page">
      {hero ? (
        bleed ? (
          <HeroBleed hero={hero} options={aotmOptions} month={aotmMonth} onChange={onAotmChange} />
        ) : (
          <>
            <Hero hero={hero} options={aotmOptions} month={aotmMonth} onChange={onAotmChange} />
            <Teasers stories={teasers} admin={admin} />
          </>
        )
      ) : status === 'loading' ? (
        <HeroSkeleton />
      ) : null}

      <EditorsPicks stories={editorsPicks} admin={admin} />

      {council}

      {/* The single category filter row on the page. #latest is the scroll
          target for the masthead search and the council band. */}
      <section className="ech-latest" id="latest" aria-labelledby="ech-latest-h">
        <h2 id="ech-latest-h" className="ech-sr">
          Latest stories
        </h2>
        <div className="ech-filterbar">
          <Segmented
            className="ech-tabs"
            label="Section"
            options={[
              { value: '', label: 'All' },
              ...(ourNames ? [{ value: OUR_NAMES, label: 'Our names' }] : []),
              ...SECTIONS.map((s) => ({ value: s.id, label: s.label })),
            ]}
            value={ourNames && filters.ours ? OUR_NAMES : filters.section}
            onChange={(v) =>
              onFiltersChange?.(
                v === OUR_NAMES ? { section: '', ours: true } : { section: v, ours: false },
              )
            }
          />
          <div className="ech-controls__left">
            <RegionMenu
              value={filters.region}
              onChange={(region) => onFiltersChange?.({ region })}
            />
            <Segmented
              label="Time range"
              mono
              options={RANGES.map((r) => ({ value: r.id, label: r.label }))}
              value={filters.range}
              onChange={(range) => onFiltersChange?.({ range })}
            />
          </div>
        </div>
        {showSearch && (
          <div className="ech-controls">
            <div className="ech-controls__right">
              <div className="ech-search">
                <label htmlFor="ech-search" className="ech-sr">
                  Search Echo
                </label>
                <i className="bi bi-search" aria-hidden="true" />
                <input
                  ref={searchRef}
                  id="ech-search"
                  type="search"
                  className="ds-search-input"
                  placeholder="Search stories, tickers, topics"
                  value={filters.q}
                  maxLength={80}
                  onChange={(e) => onFiltersChange?.({ q: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') closeSearch();
                  }}
                />
              </div>
              <button
                type="button"
                className="ech-iconbtn"
                aria-label="Close search"
                onClick={closeSearch}
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="ech-columns">
        <div className="ech-river">
          {gridStatus === 'loading' && <RiverSkeleton />}
          {status === 'error' && (
            <div className="ech-state ech-state--error" role="alert">
              <span className="ech-state__icon" aria-hidden="true">
                <i className="bi bi-exclamation-circle" />
              </span>
              <p className="ech-state__title">We couldn&rsquo;t load the latest stories</p>
              <p className="ech-state__body">Check your connection and try again.</p>
              <button type="button" className="ech-btn ech-btn--primary" onClick={onRetry}>
                <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Retry
              </button>
            </div>
          )}
          {gridStatus === 'ready' && stories.length === 0 && (
            <div className="ech-state" role="status">
              <span className="ech-state__icon" aria-hidden="true">
                <i className="bi bi-globe2" />
              </span>
              <p className="ech-state__title">{emptyMessage(filters)}</p>
              <button
                type="button"
                className="ech-btn ech-btn--outline"
                onClick={() => onFiltersChange?.({ ...DEFAULT_FILTERS })}
              >
                Reset filters
              </button>
            </div>
          )}
          {gridStatus === 'ready' && lead && (
            <>
              <LeadStory story={lead} admin={admin} />
              <StoryQuad stories={quad} admin={admin} />
              {tiles.length > 0 && (
                <section className="ech-more-stories" aria-labelledby="ech-more-h">
                  <div className="ech-sechead">
                    <h2 id="ech-more-h" className="ech-sechead__title">
                      More stories
                    </h2>
                  </div>
                  <div className="ech-grid" ref={gridRef}>
                    {tiles.map((t) => (
                      <Card
                        key={t.key}
                        tile={t}
                        isAdmin={isAdmin}
                        onArchive={onArchive}
                        archiving={Boolean(t.story && archivingId === t.story.id)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          {gridStatus === 'ready' && hasMore && (
            <div className="ech-more">
              <button
                type="button"
                className="ech-btn ech-btn--outline ech-btn--more"
                onClick={loadMore}
                disabled={loadingMore}
                aria-busy={loadingMore}
              >
                {loadingMore ? (
                  <>
                    <span className="ech-spinner" aria-hidden="true" /> Loading more stories
                  </>
                ) : (
                  <>
                    Load more stories <i className="bi bi-chevron-down" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <aside className="ech-rail" aria-label="Discover">
          {status === 'loading' ? <RailMostReadSkeleton /> : <RailMostRead items={mostRead} />}
          <RailChart chart={chart} />
          <EveningBrief onSubscribe={onSubscribe} />
        </aside>
      </div>

      <footer className="ech-footer">
        <div className="ech-footer__top">
          <span className="ech-footer__mark">
            Ezana <span>Echo</span>
          </span>
          <nav aria-label="Ezana Echo" className="ech-footer__nav">
            <Link
              href="/ezana-echo#latest"
              onClick={() => onFiltersChange?.({ ...DEFAULT_FILTERS })}
            >
              All stories
            </Link>
            <a href="/auth/partner/apply">Write for Echo</a>
          </nav>
        </div>
        {/* About the publication (Nov 23, 2026): what Echo is, in the page's own HTML. */}
        <p className="ech-footer__about">
          Ezana Echo is the financial research and editorial publication of{' '}
          <Link href="/about">Ezana Finance</Link>, exploring global markets, economic trends,
          corporate strategy, emerging technologies, and the institutions shaping the future of
          finance. Through investigative analysis and evidence-driven commentary, Echo connects
          financial developments with the economic, political, and technological forces behind them.
        </p>
        <p className="ech-mono ech-footer__legal">
          Ezana Echo is published by Ezana Finance. Nothing here is investment advice.
        </p>
      </footer>
    </main>
  );
}

/* ---------- Article of the Month: photo card ----------
   Nov 19, 2026: a contained card with rounded corners (no longer a viewport
   breakout). The kicker and Past picks sit in the top right corner; the
   headline, dek and an emerald byline sit bottom left over a dark scrim,
   with a soft text shadow so white type reads over any photo. The two hero
   teasers now lead the Editors' Picks rail.
   Nov 20, 2026: `imageLayout: 'stack'` (set per article in home-card-images)
   shows the whole picture with the headline beneath it, for art where type
   over the photo would cover a face. The kicker and Past picks sit on dark
   glass chips of one height so both read over any image. */
function HeroBleed({ hero, options, month, onChange }) {
  const short = (SECTION_SHORT[hero.section] || '').toUpperCase();
  return (
    <section
      className={`ech-hero ech-hero--photo${hero.imageLayout === 'stack' ? ' ech-hero--stack' : ''}`}
      aria-labelledby="ech-aotm-title"
    >
      {/* The full-size photo is converted on its first request, which can take seconds. A small
          copy sits under it, so the hero is never an empty panel in the meantime. */}
      <div
        className="ech-hero__media"
        aria-hidden="true"
        style={
          hero.image.startsWith('/')
            ? {
                backgroundImage: `url("/_next/image?url=${encodeURIComponent(hero.image)}&w=640&q=75")`,
                backgroundSize: 'cover',
                backgroundPosition: hero.imagePosition || 'center',
              }
            : undefined
        }
      >
        <Image
          src={hero.image}
          alt=""
          fill
          priority
          sizes={SIZES.bleed}
          quality={90}
          style={{ objectFit: 'cover', objectPosition: hero.imagePosition || 'center' }}
          unoptimized={/^https?:/.test(hero.image)}
        />
        <span className="ech-hero__scrim" />
      </div>
      {/* Kicker and Past picks: the hero's top right corner. */}
      <div className="ech-hero__top">
        <span className="ech-kicker ech-hero__kicker">
          {[hero.kicker, short].filter(Boolean).join(' · ')}
        </span>
        {options.length >= 1 && onChange ? (
          <PastPicks options={options} month={month} onChange={onChange} />
        ) : null}
      </div>
      <div className="ech-hero__inner">
        <div className="ech-hero__text">
          <h1 id="ech-aotm-title" className="ech-hero__title">
            <Link href={hero.href}>{hero.title}</Link>
          </h1>
          {hero.dek ? <p className="ech-hero__dek">{hero.dek}</p> : null}
          <div className="ech-hero__meta">
            <Byline story={hero} icon={false} />
            <Link href={hero.href} className="ech-hero__cta">
              Read full story <i className="bi bi-arrow-right" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- Hero teasers: two real stories along the hero's bottom edge ---------- */
function Teasers({ stories, admin, onPhoto = false }) {
  if (!stories?.length) return null;
  return (
    <ul className={`ech-teasers${onPhoto ? ' is-on-photo' : ''}`} aria-label="Also in Echo">
      {stories.slice(0, 2).map((s) => (
        <li key={s.id} className="ech-teaser">
          <Link href={s.href} className="ech-tile__link ech-teaser__link">
            {s.image ? (
              <Picture
                src={s.image}
                className="ech-teaser__img"
                alt={s.imageAlt || ''}
                position={s.imagePosition}
                sizes={SIZES.teaser}
              />
            ) : null}
            <span className="ech-teaser__body">
              {tagOf(s) ? <span className="ech-label">{tagOf(s)}</span> : null}
              <h2 className="ech-teaser__title">{s.title}</h2>
              {s.dek ? <span className="ech-teaser__dek">{s.dek}</span> : null}
            </span>
            <span className="ech-teaser__go" aria-hidden="true">
              <i className="bi bi-arrow-right" />
            </span>
          </Link>
          {admin ? (
            <ArchiveButton
              story={s}
              onArchive={admin.onArchive}
              archiving={admin.archivingId === s.id}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/* ---------- Editors' Picks: a horizontal rail ----------
   Native horizontal scroll with snap (touch, trackpad, keyboard focus all
   work); the arrow buttons appear only when the rail overflows and scroll it
   by one view. Selection rules: src/lib/echo/editors-picks.js. */
function EditorsPicks({ stories, admin }) {
  const listRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 2,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
    });
  }, []);
  useEffect(() => {
    measure();
    const el = listRef.current;
    if (!el) return undefined;
    el.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      el.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [measure, stories.length]);
  if (!stories.length) return null;
  const page = (dir) => {
    const el = listRef.current;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
  };
  const overflow = !(edges.start && edges.end);
  return (
    <section className="ech-picks-rail" aria-labelledby="ech-picks-h">
      <div className="ech-picks-rail__head">
        <h2 id="ech-picks-h" className="ech-picks-rail__title">
          Editors&rsquo; picks
        </h2>
        <p className="ech-picks-rail__note">The stories our editors think matter most right now.</p>
      </div>
      <ul className="ech-picks-rail__list" ref={listRef}>
        {stories.map((s) => (
          <li key={s.id} className="ech-pick">
            <Link href={s.href} className="ech-tile__link ech-pick__link">
              {s.image ? (
                <Picture
                  src={s.image}
                  className="ech-pick__img"
                  alt={s.imageAlt || ''}
                  position={s.imagePosition}
                  sizes={SIZES.pick}
                />
              ) : null}
              <span className="ech-pick__body">
                <h3 className="ech-pick__title">{s.title}</h3>
                <span className="ech-mono ech-pick__meta">
                  {[tagOf(s), `${s.mins} MIN READ`].filter(Boolean).join(' · ')}
                </span>
              </span>
            </Link>
            {admin ? (
              <ArchiveButton
                story={s}
                onArchive={admin.onArchive}
                archiving={admin.archivingId === s.id}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {overflow ? (
        <div className="ech-picks-rail__nav">
          <button
            type="button"
            className="ech-iconbtn"
            aria-label="Previous editors' picks"
            disabled={edges.start}
            onClick={() => page(-1)}
          >
            <i className="bi bi-arrow-left" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="ech-iconbtn ech-iconbtn--solid"
            aria-label="More editors' picks"
            disabled={edges.end}
            onClick={() => page(1)}
          >
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </section>
  );
}

/* ---------- River: lead story (image left, text right) ---------- */
function LeadStory({ story, admin }) {
  return (
    <article className={`ech-lead${story.image ? '' : ' is-noimg'}`}>
      <Link href={story.href} className="ech-tile__link ech-lead__link">
        {story.image ? (
          <Picture
            src={story.image}
            className="ech-lead__img"
            alt={story.imageAlt || ''}
            position={story.imagePosition}
            sizes={SIZES.river}
          />
        ) : null}
        <span className="ech-lead__body">
          {tagOf(story) ? <span className="ech-label">{tagOf(story)}</span> : null}
          <h3 className="ech-lead__title">{story.title}</h3>
          {story.dek ? <span className="ech-lead__dek">{story.dek}</span> : null}
          <Byline story={story} size="sm" />
        </span>
      </Link>
      {admin ? (
        <ArchiveButton
          story={story}
          onArchive={admin.onArchive}
          archiving={admin.archivingId === story.id}
        />
      ) : null}
    </article>
  );
}

/* ---------- River: 2x2 of compact thumbnail cards (stories 2-5) ---------- */
function StoryQuad({ stories, admin }) {
  if (!stories.length) return null;
  return (
    <ul className="ech-quad">
      {stories.map((s) => (
        <li key={s.id} className={`ech-quad__item${s.image ? '' : ' is-noimg'}`}>
          <Link href={s.href} className="ech-tile__link ech-quad__link">
            {s.image ? (
              <Picture
                src={s.image}
                className="ech-quad__img"
                alt={s.imageAlt || ''}
                position={s.imagePosition}
                sizes={SIZES.quad}
              />
            ) : null}
            <span className="ech-quad__body">
              {tagOf(s) ? <span className="ech-label">{tagOf(s)}</span> : null}
              <h3 className="ech-quad__title">{s.title}</h3>
              {s.dek ? <span className="ech-quad__dek">{s.dek}</span> : null}
              <span className="ech-mono ech-quad__meta">
                {[s.date, `${s.mins} MIN READ`].filter(Boolean).join(' · ')}
              </span>
            </span>
          </Link>
          {admin ? (
            <ArchiveButton
              story={s}
              onArchive={admin.onArchive}
              archiving={admin.archivingId === s.id}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function RiverSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="ech-lead">
        <span className="ech-lead__link">
          {HOME_IMAGES_ENABLED ? <span className="ech-lead__img ech-skel" /> : null}
          <span className="ech-lead__body">
            <span className="ech-skel ech-skel--line" style={{ width: 90 }} />
            <span className="ech-skel ech-skel--head" />
            <span className="ech-skel ech-skel--line" style={{ width: '85%' }} />
            <span className="ech-skel ech-skel--line" style={{ width: 200 }} />
          </span>
        </span>
      </div>
      <div className="ech-quad">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ech-quad__item">
            <span className="ech-quad__link">
              {HOME_IMAGES_ENABLED ? <span className="ech-quad__img ech-skel" /> : null}
              <span className="ech-quad__body">
                <span className="ech-skel ech-skel--line" style={{ width: 80 }} />
                <span className="ech-skel ech-skel--line" />
                <span className="ech-skel ech-skel--line" style={{ width: '60%' }} />
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Rail: Most read (ranked by views with editorial pins; counts
   stay hidden until views are de-duplicated per reader and bots excluded) ---------- */
function RailMostRead({ items }) {
  if (!items.length) return null;
  return (
    <section className="ech-rail__mod" aria-labelledby="ech-most-h">
      <h2 id="ech-most-h" className="ech-rail__title">
        Most read
      </h2>
      <ol className="ech-mostlist">
        {items.slice(0, 5).map((m, i) => (
          <li key={m.id} className="ech-mostlist__row">
            <Link
              href={m.href}
              className="ech-mostlist__link"
              aria-label={`${i + 1}. ${m.title}, ${m.mins} minute read`}
            >
              <span className="ech-mostlist__rank" aria-hidden="true">
                {i + 1}
              </span>
              <span className="ech-mostlist__text" aria-hidden="true">
                <span className="ech-mostlist__title">{m.title}</span>
                <span className="ech-mono ech-mostlist__reads">{m.mins} MIN READ</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function RailMostReadSkeleton() {
  return (
    <div className="ech-rail__mod" aria-hidden="true">
      <span className="ech-skel ech-skel--line" style={{ width: 120 }} />
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="ech-skel ech-skel--line" style={{ marginTop: 14 }} />
      ))}
    </div>
  );
}

/* ---------- Rail: Chart of the Week ----------
   The editorial chart from getChartOfTheWeek(): a figure lifted from a
   published article, its takeaway and its source article. Nothing renders
   when there is no valid chart. */
function RailChart({ chart }) {
  if (!chart || !Array.isArray(chart.series) || !chart.series.length) return null;
  return (
    <section className="ech-rail__mod ech-chart" aria-labelledby="ech-cotw-h">
      <span className="ech-kicker">CHART OF THE WEEK</span>
      <h2 id="ech-cotw-h" className="ech-rail__title ech-rail__title--sm">
        <Link className="ech-tile__link ech-chart__takeaway" href={chart.href}>
          {chart.takeaway}
        </Link>
      </h2>
      <ChartSvg series={chart.series} independent={chart.independent} label={chart.takeaway} />
      <ChartLegend series={chart.series} />
      <Link className="ech-mono ech-chart__src" href={chart.href}>
        FROM: {String(chart.sourceTitle || '').toUpperCase()}
      </Link>
    </section>
  );
}

/* ---------- Article of the Month: split / text-only (inset or no photo) ---------- */
function Hero({ hero, options, month, onChange }) {
  const short = (SECTION_SHORT[hero.section] || '').toUpperCase();
  const image = Boolean(hero.image);
  return (
    <section className={`ech-aotm${image ? '' : ' is-noimg'}`} aria-labelledby="ech-aotm-title">
      <div className="ech-aotm__text">
        <div className="ech-aotm__top">
          <span className="ech-kicker">{hero.kicker}</span>
          {options.length >= 1 && onChange ? (
            <PastPicks options={options} month={month} onChange={onChange} />
          ) : null}
        </div>
        <h1 id="ech-aotm-title" className="ech-aotm__title">
          <Link href={hero.href}>{hero.title}</Link>
        </h1>
        {hero.dek ? <p className="ech-aotm__dek">{hero.dek}</p> : null}
        <div className="ech-aotm__meta">
          <span className="ech-mono">
            {[short, hero.date, `${hero.mins} MIN READ`].filter(Boolean).join(' · ')}
          </span>
          <Link
            href={hero.href}
            className="ech-aotm__go"
            aria-label="Read the Article of the Month"
          >
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        </div>
      </div>
      {image ? (
        <Picture
          src={hero.image}
          className="ech-aotm__img"
          alt={hero.imageAlt || ''}
          position={hero.imagePosition}
          sizes={SIZES.aotm}
          eager
        />
      ) : null}
    </section>
  );
}

function HeroSkeleton() {
  if (HOME_IMAGES_ENABLED) {
    return (
      <div className="ech-hero ech-hero--skel" aria-hidden="true">
        <div className="ech-hero__inner">
          <div className="ech-hero__text">
            <span className="ech-skel ech-skel--line" style={{ width: 160 }} />
            <span className="ech-skel ech-skel--line" style={{ width: 110 }} />
            <span className="ech-skel ech-skel--head" />
            <span className="ech-skel ech-skel--head" style={{ width: '72%' }} />
            <span className="ech-skel ech-skel--line" style={{ width: '90%' }} />
            <span className="ech-skel ech-skel--line" style={{ width: '80%' }} />
            <span className="ech-skel ech-skel--line" style={{ width: 260 }} />
            <span className="ech-skel ech-skel--dot" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="ech-aotm ech-aotm--skel is-noimg" aria-hidden="true">
      <div className="ech-aotm__text">
        <span className="ech-skel ech-skel--line" style={{ width: '42%' }} />
        <span className="ech-skel ech-skel--head" />
        <span className="ech-skel ech-skel--head" style={{ width: '72%' }} />
        <span className="ech-skel ech-skel--line" style={{ width: '90%' }} />
        <span className="ech-skel ech-skel--line" style={{ width: '80%' }} />
        <div className="ech-aotm__meta">
          <span className="ech-skel ech-skel--line" style={{ width: 180 }} />
          <span className="ech-skel ech-skel--dot" />
        </div>
      </div>
    </div>
  );
}

/* Earlier months' picks. Listed newest first; picking one swaps the card.
   While a past month is on show, "Back to current" leads the list. */
function PastPicks({ options, month, onChange }) {
  const items = [
    ...(month ? [{ key: '__current', value: null, label: 'Back to current' }] : []),
    ...options
      .filter((o) => o.month !== month)
      .map((o) => ({
        key: o.month,
        value: o.month,
        label: `${o.month}: ${o.story.title}`,
        content: (
          <>
            <span className="ech-mono ech-picks__month">{o.month.toUpperCase()}</span>
            <span className="ech-picks__title">{o.story.title}</span>
          </>
        ),
      })),
  ];
  return (
    <ListMenu
      className="ech-picks"
      listLabel="Past Articles of the Month"
      buttonLabel="Past picks"
      button={
        <>
          <i className="bi bi-clock-history" aria-hidden="true" /> Past picks{' '}
          <i className="bi bi-chevron-down" aria-hidden="true" />
        </>
      }
      items={items}
      selected={month || '__current'}
      onChoose={(v) => onChange(v)}
      align="right"
    />
  );
}

/* ---------- Byline ---------- */
function Byline({ story, size = 'md', icon = true }) {
  return (
    <span className={`ech-byline ech-byline--${size}`}>
      {size === 'md' && icon ? (
        <i className="bi bi-person-circle ech-byline__icon" aria-hidden="true" />
      ) : null}
      <span>
        By <strong>{story.author || 'Ezana Editorial'}</strong>
      </span>
      {story.date ? (
        <>
          <span className="ech-byline__sep" aria-hidden="true">
            |
          </span>
          <span className="ech-mono">{story.date}</span>
        </>
      ) : null}
      <span className="ech-byline__sep" aria-hidden="true">
        &bull;
      </span>
      <span className="ech-mono">{story.mins} min read</span>
    </span>
  );
}

/* ---------- Controls ---------- */
function Segmented({ options, value, onChange, label, mono = false, className = '' }) {
  const refs = useRef([]);
  const onKey = (e, i) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    let n = i;
    if (e.key === 'ArrowRight') n = (i + 1) % options.length;
    if (e.key === 'ArrowLeft') n = (i - 1 + options.length) % options.length;
    if (e.key === 'Home') n = 0;
    if (e.key === 'End') n = options.length - 1;
    onChange(options[n].value);
    refs.current[n]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`ech-seg${mono ? ' ech-seg--mono' : ''}${className ? ` ${className}` : ''}`}
    >
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={o.value || 'all'}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={`ech-seg__opt${on ? ' is-on' : ''}`}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/*
 * Menu button + listbox shared by the region filter and Past picks:
 * aria-haspopup, arrow keys, Home/End, Enter/Space to choose, Esc and outside
 * click close, focus returns to the button.
 * items: [{ key, value, label, content? }]; `selected` matches an item's key
 * or value.
 */
function ListMenu({
  className = '',
  listLabel,
  buttonLabel,
  button,
  items,
  selected,
  onChoose,
  align = 'left',
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef(null);
  const btn = useRef(null);
  const opts = useRef([]);

  const isSel = useCallback(
    (it) => it.key === selected || (it.value != null && it.value === selected),
    [selected],
  );
  const openMenu = () => {
    setActive(Math.max(0, items.findIndex(isSel)));
    setOpen(true);
  };
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  }, []);
  const choose = (it) => {
    onChoose(it.value);
    close();
  };

  useEffect(() => {
    if (open) opts.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrap.current && !wrap.current.contains(e.target)) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);

  const onListKey = (e) => {
    const n = items.length;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % n);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a - 1 + n) % n);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(n - 1);
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  return (
    <div className={`ech-menu ${className}`} ref={wrap}>
      <button
        ref={btn}
        type="button"
        className="ech-menu__btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={buttonLabel}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openMenu();
          }
        }}
      >
        {button}
      </button>
      {open && (
        <ul
          className={`ech-menu__list${align === 'right' ? ' is-right' : ''}`}
          role="listbox"
          aria-label={listLabel}
          onKeyDown={onListKey}
        >
          {items.map((it, i) => (
            <li
              key={it.key}
              ref={(el) => {
                opts.current[i] = el;
              }}
              role="option"
              tabIndex={i === active ? 0 : -1}
              aria-selected={isSel(it)}
              aria-label={it.content ? it.label : undefined}
              className="ech-menu__opt"
              onClick={() => choose(it)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  choose(it);
                }
              }}
            >
              {it.content || it.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RegionMenu({ value, onChange }) {
  const current = REGIONS.find((r) => r.slug === value) || REGIONS[0];
  return (
    <ListMenu
      listLabel="Region"
      buttonLabel={`Region: ${current.label}`}
      button={
        <>
          {current.label} <i className="bi bi-chevron-down" aria-hidden="true" />
        </>
      }
      items={REGIONS.map((r) => ({ key: r.slug || 'all', value: r.slug, label: r.label }))}
      selected={value}
      onChoose={onChange}
    />
  );
}

/* ---------- Story grid ---------- */
function tagOf(story) {
  return (story.tag || SECTION_SHORT[story.section] || '').toUpperCase();
}

function Meta({ story }) {
  const short = (SECTION_SHORT[story.section] || '').toUpperCase();
  return (
    <span className="ech-mono ech-meta">
      {/* Each part stays on one line, so a narrow card breaks the meta at a
          separator ("11 MIN READ" never splits across two lines). */}
      {[short, story.date, `${story.mins} MIN READ`].filter(Boolean).map((part, i) => (
        <Fragment key={i}>
          {i ? ' · ' : ''}
          <span className="ech-meta__part">{part}</span>
        </Fragment>
      ))}
    </span>
  );
}

function ArchiveButton({ story, onArchive, archiving }) {
  return (
    <button
      type="button"
      className="ech-card__archive"
      onClick={(e) => onArchive(story.id, e)}
      disabled={archiving}
      aria-label={`Archive ${story.title}`}
      title="Archive"
    >
      <i className={`bi ${archiving ? 'bi-hourglass-split' : 'bi-archive'}`} aria-hidden="true" />
    </button>
  );
}

function Card({ tile, isAdmin, onArchive, archiving }) {
  const admin = isAdmin && onArchive;
  if (tile.kind === 'chart') {
    const c = tile.chart;
    return (
      <article className="ech-card ech-card--chart">
        <div className="ech-chart">
          <span className="ech-kicker">CHART OF THE WEEK</span>
          <Link className="ech-tile__link ech-chart__takeaway" href={c.href}>
            {c.takeaway}
          </Link>
          <ChartSvg series={c.series} independent={c.independent} label={c.takeaway} />
          <ChartLegend series={c.series} />
          <Link className="ech-mono ech-chart__src" href={c.href}>
            FROM: {String(c.sourceTitle || '').toUpperCase()}
          </Link>
        </div>
      </article>
    );
  }

  const s = tile.story;
  const kind = tile.kind;
  const pictured = !tile.noImage && Boolean(s.image) && (kind === 'lead' || kind === 'standard');
  const cls = [
    'ech-card',
    `ech-card--${kind}`,
    tile.wide ? 'is-wide' : '',
    pictured ? 'has-img' : 'is-noimg',
    tile.tone ? `ech-card--${tile.tone}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article className={cls}>
      <Link className="ech-tile__link ech-card__link" href={s.href}>
        {pictured ? (
          <Picture
            src={s.image}
            className="ech-card__img"
            alt={s.imageAlt || ''}
            position={s.imagePosition}
            sizes={kind === 'lead' ? SIZES.lead : SIZES.standard}
          />
        ) : null}
        <span className="ech-card__body">
          {tagOf(s) ? <span className="ech-card__tag">{tagOf(s)}</span> : null}
          <h3 className="ech-card__title">{s.title}</h3>
          {s.dek && (kind !== 'standard' || !pictured) ? (
            <span className="ech-card__dek">{s.dek}</span>
          ) : null}
          {kind === 'text' || kind === 'dark' ? (
            <span className="ech-card__read">
              Read <i className="bi bi-arrow-right" aria-hidden="true" />
            </span>
          ) : (
            <Meta story={s} />
          )}
        </span>
      </Link>
      {admin ? <ArchiveButton story={s} onArchive={onArchive} archiving={archiving} /> : null}
    </article>
  );
}

/* Chart of the Week: main series emerald and solid; compare series differ in
   lightness and dash (not hue alone). `independent` scales each series on
   its own range, so the value axis is only labelled for a shared scale. */
function seriesClass(series, s) {
  if (s.kind === 'main') return 'ech-chart__main';
  const cmpIndex = series.filter((x) => x.kind !== 'main').indexOf(s);
  return cmpIndex <= 0 ? 'ech-chart__cmp1' : 'ech-chart__cmp2';
}

function ChartSvg({ series = [], independent = false, label }) {
  const W = 340;
  const H = 150;
  const padL = independent ? 6 : 30;
  const padR = 6;
  const padT = 8;
  const padB = 8;
  const all = series.flatMap((s) => s.points);
  if (!all.length) return null;
  const range = (pts) => {
    const max = Math.max(...pts);
    const min = Math.min(0, ...pts);
    return [min, max - min || 1];
  };
  const shared = range(all);
  const path = (pts) => {
    const [min, span] = independent ? range(pts) : shared;
    return pts
      .map((v, i) => {
        const x = padL + (i * (W - padL - padR)) / Math.max(1, pts.length - 1);
        const y = H - padB - ((v - min) / span) * (H - padT - padB);
        return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };
  const [gMin, gSpan] = shared;
  const ticks = [0, 1, 2, 3].map((k) => ({
    v: gMin + (gSpan * k) / 3,
    y: H - padB - (k / 3) * (H - padT - padB),
  }));
  const fmt = (v) => {
    if (Math.abs(v) >= 1000) return `${Math.round(v / 100) / 10}k`;
    if (Math.abs(v) >= 10) return String(Math.round(v));
    return String(Math.round(v * 10) / 10);
  };
  return (
    <svg className="ech-chart__svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {ticks.map((t) => (
        <g key={t.y}>
          <path d={`M${padL} ${t.y.toFixed(1)}H${W - padR}`} className="ech-chart__grid" />
          {independent ? null : (
            <text x={padL - 6} y={t.y + 3} className="ech-chart__axis" textAnchor="end">
              {fmt(t.v)}
            </text>
          )}
        </g>
      ))}
      {series.map((s) => (
        <path key={`${s.kind}-${s.label}`} d={path(s.points)} className={seriesClass(series, s)} />
      ))}
    </svg>
  );
}

function ChartLegend({ series = [] }) {
  const named = series.filter((s) => s.label);
  if (named.length < 2) return null;
  return (
    <ul className="ech-chart__legend">
      {named.map((s) => (
        <li key={`${s.kind}-${s.label}`}>
          <svg width="22" height="8" aria-hidden="true">
            <path d="M1 4H21" className={seriesClass(series, s)} />
          </svg>
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/* Article images go through next/image, so the optimiser serves AVIF/WebP at
   the rendered size. The wrapper span carries the box (aspect ratio and
   max-width cap); the image fills it, object-fit cover. Remote images skip
   the optimiser so an unlisted host cannot break the page. */
function Picture({ src, className, alt, eager = false, sizes, position = null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed)
    return <span className={`${className} ech-img-fallback`} aria-hidden="true" />;
  return (
    <span className={`${className} ech-img-box`}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={eager}
        quality={85}
        style={position ? { objectPosition: position } : undefined}
        unoptimized={/^https?:/.test(src)}
        onError={() => setFailed(true)}
      />
    </span>
  );
}

/* ---------- The Evening Brief ---------- */
function EveningBrief({ onSubscribe }) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  // idle | submitting | success | error | invalid | consent
  const [state, setState] = useState('idle');
  const submit = async (e) => {
    e.preventDefault();
    const v = email.trim();
    if (!EMAIL_RE.test(v)) {
      setState('invalid');
      return;
    }
    // Express consent: an unticked box the reader ticks, never implied.
    if (!consent) {
      setState('consent');
      return;
    }
    setState('submitting');
    try {
      await onSubscribe(v, NEWSLETTER_CONSENT_TEXT);
      setState('success');
    } catch {
      setState('error');
    }
  };
  const errored = state === 'invalid' || state === 'error' || state === 'consent';
  return (
    <section className="ech-brief" id="brief" aria-labelledby="ech-brief-h">
      <div className="ech-brief__copy">
        <span className="ech-kicker ech-brief__kicker">NEWSLETTER · WEEKDAYS, 6 PM ET</span>
        <h2 id="ech-brief-h" className="ech-brief__title">
          The Evening Brief
        </h2>
        <p className="ech-brief__body">
          The stories that moved markets, policy and capital today, and what to watch before
          tomorrow&rsquo;s open. One email, five minutes.
        </p>
      </div>
      {state === 'success' ? (
        <p className="ech-brief__done" role="status">
          <i className="bi bi-check-circle" aria-hidden="true" />
          <span>
            <strong>Almost there.</strong> Check your inbox and confirm your address to start the
            Evening Brief.
          </span>
        </p>
      ) : (
        <form className="ech-brief__form" onSubmit={submit} noValidate>
          <label htmlFor="ech-brief-email" className="ech-brief__label ech-sr">
            Email address
          </label>
          <div className="ech-brief__row">
            <input
              id="ech-brief-email"
              type="email"
              autoComplete="email"
              placeholder="you@firm.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errored) setState('idle');
              }}
              aria-invalid={state === 'invalid'}
              aria-describedby="ech-brief-note"
            />
            <button
              type="submit"
              className="ech-btn ech-btn--primary ech-brief__submit"
              disabled={state === 'submitting'}
              aria-busy={state === 'submitting'}
            >
              {state === 'submitting' ? <span className="ech-spinner" aria-hidden="true" /> : null}
              Subscribe
            </button>
          </div>
          <label className="ech-brief__consent" htmlFor="ech-brief-consent">
            <input
              id="ech-brief-consent"
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (state === 'consent') setState('idle');
              }}
            />
            <span>{NEWSLETTER_CONSENT_TEXT}</span>
          </label>
          <span
            id="ech-brief-note"
            className={`ech-brief__note${errored ? ' is-error' : ''}`}
            role={errored ? 'alert' : undefined}
          >
            {state === 'invalid'
              ? 'Enter a valid email address.'
              : state === 'consent'
                ? 'Tick the box above to subscribe.'
                : state === 'error'
                  ? 'That didn’t go through. Check the address and try again.'
                  : 'Free. We send a confirmation email first.'}
          </span>
        </form>
      )}
    </section>
  );
}
