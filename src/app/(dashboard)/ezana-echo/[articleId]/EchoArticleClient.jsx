'use client';

/**
 * The Ezana Echo article page: header, Contents, body, globe rail, footer. Every article is
 * drawn by this one file. It lays the page out; what goes on it is in components/echo/article
 * (prose, callouts, related), components/echo/figures (charts, through the registry) and
 * components/echo/footer. Rules: docs/EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md.
 */
import Link from 'next/link';
import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/components/AuthProvider';
import { useIsAdmin } from '@/lib/admin-helpers-client';
import { useSonarPageFacts } from '@/components/sonar/companion/SonarCompanionContext';
import { EchoSaveButton } from '@/components/echo/EchoSaveButton';
import { EchoArticleHero } from '@/components/echo/EchoArticleHero';
import { articleEyebrow, articleHeaderImage, articleSnapshot } from '@/lib/echo/article-header';
import { EchoArticleFooter } from '@/components/echo/footer/EchoArticleFooter';
import { EchoGlobeRail } from '@/components/echo/EchoGlobeRail';
import { EchoKeywordProvider } from '@/components/echo/EchoKeywordContext';
import { EchoKeywordPopup } from '@/components/echo/EchoKeywordPopup';
import { EchoArticleBlock } from '@/components/echo/article/EchoArticleBlock';
import { EchoContentsNavigation } from '@/components/echo/article/EchoContentsNavigation';
import { EchoParagraph } from '@/components/echo/article/EchoParagraph';
import { EchoRelatedArticles } from '@/components/echo/article/EchoRelatedArticles';
import { enrichFigures, varyFigures } from '@/lib/echo/figure-variety';
import { headingId } from '@/lib/echo/heading-id';
import { formatPublishedDate } from '@/lib/echo-format';
import { createArticleTracker } from '@/lib/echo-article-tracker';
import { useAnonymousEchoTracker } from '@/hooks/useAnonymousEchoTracker';
import { getTag } from '@/lib/echo-tag-taxonomy';
import { markChecklistView } from '@/lib/onboarding/markView';
import { echoInk } from '@/lib/echo/ink';

import '../../../../../app-legacy/assets/css/theme.css';
import '../../../../../app-legacy/assets/css/unified-component-cards.css';
import '../../../../../app-legacy/assets/css/pages-common.css';
import '../../../../../app-legacy/assets/css/light-mode-fixes.css';
import '../../../../../app-legacy/pages/home-dashboard.css';
import '../ezana-echo.css';
import '@/components/echo/echo-source-ref.css';
import '@/components/echo/echo-article-layout.css';
import '@/components/echo/figures/echo-figures.css';
import '@/components/echo/echo-article-white.css';
import '@/components/echo/echo-editorial.css';

export default function EchoArticleClient({
  article,
  relatedArticles = [],
  moreArticles = [],
  isArchived: initialArchived = false,
}) {
  const { user, isAuthenticated } = useAuth();
  const { isAdmin } = useIsAdmin(user);
  const [isArchived, setIsArchived] = useState(initialArchived);
  const [busy, setBusy] = useState(false);
  const articleBodyRef = useRef(null);
  const [articleTracker, setArticleTracker] = useState(null);

  // Globe rail placement: 3rd sticky column ≥1280px, inline in the body below.
  // Default true so SSR + first client render agree (desktop-first), then correct.
  const [grailWide, setGrailWide] = useState(true);
  /* Getting Started checklist: 30 seconds on an article counts as a read. */
  useEffect(() => {
    const t = setTimeout(() => markChecklistView('explore.read_echo'), 30000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 1280px)');
    const sync = () => setGrailWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const hasGrail = Boolean(article.globeRail);

  const articleTags = useMemo(
    () => (article.tags?.length ? article.tags : [article.category || 'markets']),
    [article.tags, article.category],
  );

  useEffect(() => {
    if (!user?.id || !article?.id) {
      setArticleTracker(null);
      return undefined;
    }
    const tracker = createArticleTracker({
      articleId: article.id,
      articleTitle: article.title,
      tags: articleTags,
      category: article.category,
      enabled: true,
    });
    setArticleTracker(tracker);
    return () => setArticleTracker(null);
  }, [article?.id, article.title, article.category, articleTags, user?.id]);

  useEffect(() => {
    if (!articleTracker || !articleBodyRef.current) return undefined;
    return articleTracker.attach(articleBodyRef.current);
  }, [articleTracker, article?.id]);

  useAnonymousEchoTracker({
    articleId: article?.id,
    articleTitle: article?.title,
    tags: articleTags,
    category: article.category,
    enabled: !isAuthenticated && !!article?.id,
    articleBodyRef,
  });

  /* The reading nav's right-hand slot (see Navbar), found after mount. */
  const [navActionsEl, setNavActionsEl] = useState(null);
  useEffect(() => {
    setNavActionsEl(document.getElementById('echo-nav-actions'));
  }, []);

  async function handleArchive() {
    if (!confirm('Archive this article? It will be hidden from non-admin users.')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/echo/admin/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ articleId: article.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setIsArchived(true);
    } catch (err) {
      alert(`Failed to archive: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRepublish() {
    if (!confirm('Republish this article? It will reappear in the public Echo feed.')) return;
    setBusy(true);
    try {
      const res = await fetch('/api/echo/admin/archive', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ articleId: article.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setIsArchived(false);
    } catch (err) {
      alert(`Failed to republish: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  const related = (relatedArticles || []).slice(0, 3);
  const fallback =
    related.length < 3
      ? (moreArticles || [])
          .filter((a) => a.id !== article.id && !related.some((r) => r.id === a.id))
          .slice(0, 3 - related.length)
      : [];
  const relatedCards = [...related, ...fallback].slice(0, 3);
  const tickers = article.tickers ?? [];
  /* Sonar's suggested questions can ask about the first company the article is filed under. */
  const lead = typeof tickers[0] === 'string' ? tickers[0].toUpperCase() : null;
  useSonarPageFacts(
    lead && /^[A-Z]{1,5}$/.test(lead)
      ? { subject: { type: 'security', id: lead, symbol: lead } }
      : null,
  );
  /* A figure is redrawn only when the data fits another registered chart better
     (lib/echo/figure-variety.js). */
  const blocks = useMemo(
    () => enrichFigures(varyFigures(article.contentBlocks, article.slug || article.id), article),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [article.contentBlocks, article.slug, article.id, article.globeRail],
  );
  const paragraphs = article.contentParagraphs ?? [];

  /* Nov 19th, 2026 header: every article gets the two-column hero and the
     Story Snapshot, except the frozen SEO-canonical Thiel page, which keeps
     its original title band byte-for-byte. The snapshot IS the article's own
     stat grid, so the body skips that one block: one authoritative grid. */
  const legacyHeader = (article.slug || article.id) === 'peter-thiel-worldview-2026';
  const headerImage = useMemo(
    () => (legacyHeader ? null : articleHeaderImage(article)),
    [legacyHeader, article],
  );
  const eyebrow = useMemo(() => articleEyebrow(article), [article]);
  const snapshot = useMemo(
    () => (legacyHeader ? { index: -1, stats: [] } : articleSnapshot(blocks)),
    [legacyHeader, blocks],
  );
  const bodyBlocks = useMemo(
    () =>
      Array.isArray(blocks) && snapshot.index >= 0
        ? blocks.filter((_, i) => i !== snapshot.index)
        : blocks,
    [blocks, snapshot.index],
  );

  // Scroll-sync sections for the globe rail: one entry per h2/h3 heading (the
  // ids match the anchors ArticleBlock renders), carrying the JSON of every
  // block in that section (heading included) so EchoGlobeRail can word-boundary
  // match each city card's name against everything the section renders. Pure
  // function of article content, so server and client build the identical map.
  const grailSections = useMemo(() => {
    if (!article.globeRail || !Array.isArray(blocks)) return [];
    const out = [];
    for (const block of blocks) {
      if (block.type === 'heading') {
        out.push({ id: headingId(block.text), text: JSON.stringify(block) });
      } else if (out.length > 0) {
        out[out.length - 1].text += ` ${JSON.stringify(block)}`;
      }
    }
    return out;
  }, [article.globeRail, blocks]);

  return (
    <EchoKeywordProvider articleTracker={articleTracker}>
      <div className="echo-article-page">
        {/* Nov 25, 2026: super-admin Archive / Republish now sits at the right
            end of the reading nav, on the logo's row (portalled into the nav's
            #echo-nav-actions slot); the gold admin band is gone. */}
        {isAdmin && navActionsEl
          ? createPortal(
              <>
                {isArchived && (
                  <span className="echo-article-archived-badge" title="Only admins can see this">
                    <i className="bi bi-archive-fill" aria-hidden /> Archived
                  </span>
                )}
                {isArchived ? (
                  <button
                    type="button"
                    className="echo-article-republish-btn"
                    onClick={handleRepublish}
                    disabled={busy}
                  >
                    <i className="bi bi-arrow-counterclockwise" aria-hidden />
                    {busy ? 'Republishing…' : 'Republish'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="echo-article-archive-btn"
                    onClick={handleArchive}
                    disabled={busy}
                  >
                    <i className="bi bi-archive" aria-hidden />
                    {busy ? 'Archiving…' : 'Archive Article'}
                  </button>
                )}
              </>,
              navActionsEl,
            )
          : null}

        {legacyHeader ? (
          <>
            {/* Zone A — title band, tight measure, directly under the nav.
                Title, subheading, and byline stack full-width from the band's
                left content edge (same x as the contents rail below), running to
                the band's right edge — the globe rail's right edge on grail
                articles. The metadata card lives in the body grid's left column
                (above the contents rail), not in the header. */}
            <header className={`echo-title-band${hasGrail ? ' echo-title-band--grail' : ''}`}>
              <div className="echo-article-head-main">
                <h1 className="echo-title">{article.title}</h1>
                {article.excerpt && <p className="echo-subheading">{article.excerpt}</p>}
                <div className="echo-byline">
                  By <strong>{article.author}</strong>
                  {article.coAuthors?.length > 0 && (
                    <>
                      {' & '}
                      {article.coAuthors.map((c, i) => (
                        <span key={c.id}>
                          {i > 0 && ', '}
                          {c.username ? (
                            <Link href={`/profile/${c.username}`}>
                              <strong>{c.name}</strong>
                            </Link>
                          ) : (
                            <strong>{c.name}</strong>
                          )}
                        </span>
                      ))}
                    </>
                  )}
                  {' · '}
                  {article.listMeta || formatPublishedDate(article.publishedAt)}
                  {' · '}
                  <span className="echo-readtime">{article.readTime} min read</span>
                </div>
              </div>
              {/* Bottom of the title band, directly above the divider: back link
                  far-left, save button far-right (space-between). */}
              <div className="echo-title-actions">
                <Link href="/ezana-echo" className="echo-back">
                  <i className="bi bi-arrow-left" aria-hidden /> Back to Ezana Echo
                </Link>
                <div className="echo-title-save">
                  <EchoSaveButton
                    articleId={article.id}
                    articleTags={articleTags}
                    placement="top"
                    articleTracker={articleTracker}
                  />
                </div>
              </div>
            </header>

            <div className={`echo-title-divider${hasGrail ? ' echo-title-divider--grail' : ''}`} />
          </>
        ) : (
          <EchoArticleHero
            article={article}
            image={headerImage}
            eyebrow={eyebrow}
            snapshot={snapshot.stats}
            articleTags={articleTags}
            articleTracker={articleTracker}
            wide={hasGrail}
          />
        )}

        {/* Zones B + C — metadata sidebar | article body */}
        <div className={`echo-article-grid${hasGrail && grailWide ? ' echo-has-grail' : ''}`}>
          {/* Left column: the sticky contents rail. The metadata card that
              used to sit above it (tickers, sectors, geos, themes) is not
              shown to readers any more; the dimensions still drive search,
              related articles and the tag taxonomy behind the scenes. */}
          <div className="echo-side-stack">
            <div className="echo-side-col">
              <EchoContentsNavigation blocks={blocks} />
              {/* The explanation of a highlighted term opens here (EchoKeywordPopup). */}
              <div id="echo-explanation-slot" />
            </div>
          </div>

          <div className="echo-body-col">
            {/* Globe rail: inline (top of the body, after the hero) below 1280px;
                as the sticky third column ≥1280px (rendered after this body col).
                Rendered in exactly one place at a time. */}
            {hasGrail && !grailWide && (
              <EchoGlobeRail rail={article.globeRail} sections={grailSections} />
            )}

            {/* Invisible ticker scroll-targets (fallback: top of the body). */}
            {tickers.length > 0 && (
              <div className="echo-ticker-anchors" aria-hidden>
                {tickers.map((t) => (
                  <span key={t} id={`echo-anchor-ticker-${t}`} />
                ))}
              </div>
            )}

            {article.tags && article.tags.length > 0 && (
              <div className="echo-detail-tags echo-detail-tags-compact">
                {article.tags.map((tagId) => {
                  const t = getTag(tagId);
                  return (
                    <Link
                      key={tagId}
                      href={`/ezana-echo?tag=${tagId}`}
                      className="echo-article-tag-chip echo-article-tag-chip-compact"
                      style={{
                        background: t.color.bg,
                        /* Dec 15: Echo is white for every reader; the tag's own hue,
                           darkened until it reads at 4.5:1 on its pale chip. */
                        color: echoInk(t.color.fg, 60),
                        border: `1px solid ${t.color.border}`,
                      }}
                    >
                      {t.label}
                    </Link>
                  );
                })}
              </div>
            )}

            {article.series && (
              <nav className="echo-series" aria-label={`Series: ${article.series.title}`}>
                <p className="echo-series__title">Part of a series · {article.series.title}</p>
                {article.series.parts?.length > 0 && (
                  <ol>
                    {article.series.parts.map((p) => (
                      <li key={p.id} aria-current={p.current ? 'page' : undefined}>
                        {p.current ? (
                          <strong>{p.title}</strong>
                        ) : (
                          <Link href={`/ezana-echo/${p.slug}`}>{p.title}</Link>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </nav>
            )}

            <article className="echo-article-body" ref={articleBodyRef}>
              {Array.isArray(bodyBlocks) && bodyBlocks.length > 0
                ? bodyBlocks.map((block, i) => <EchoArticleBlock key={i} block={block} />)
                : paragraphs.map((p, i) => <EchoParagraph key={i} text={p} />)}
            </article>

            <EchoArticleFooter
              articleId={article.id}
              articleTitle={article.title}
              articleAuthor={article.author}
              articlePublishedAt={article.publishedAt}
              articleTracker={articleTracker}
            />

            <EchoRelatedArticles articles={relatedCards} />
          </div>

          {/* Sticky third column ≥1280px (single instance — inline copy above is
              suppressed when grailWide is true). */}
          {hasGrail && grailWide && (
            <EchoGlobeRail rail={article.globeRail} sections={grailSections} />
          )}
        </div>
        <EchoKeywordPopup />
      </div>
    </EchoKeywordProvider>
  );
}
