'use client';

import { useEffect, useRef, useState, useCallback, useMemo, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { StockHeatmap } from '@/components/company-research/StockHeatmap';
import { ActionButton } from '@/components/ds';
import { SearchCombo } from '@/components/dashboard/kit';
import { searchSectors } from '@/lib/research/sector-search';
import { matchHoldings } from '@/lib/portfolio-research/model';
import { CompanyNews } from '@/components/research';
import { ViewToggle } from '@/components/research/dossier/ViewToggle';
import { ResearchFilterMenu } from '@/components/research/ResearchFilterMenu';
import {
  chooseFilter,
  defaultFilters,
  filterSuggestions,
  resetFilters,
  sanitizeFilters,
} from '@/lib/research/research-filters';
import { SectionTabs } from '@/components/research/dossier/SectionTabs';
import { SectionStack } from '@/components/research/dossier/SectionStack';
import { useSectionStack } from '@/components/research/dossier/useSectionStack';
import { PinnableCard } from '@/components/ui/PinnableCard';
import { useCompanySearchFinnhub } from '@/hooks/useFinnhub';
import { resolveTool, sectionForTool, sectionHasTools } from '@/lib/research/company-research';
import { LEGACY_SECTION_TOOL } from '@/lib/research/sectionStack';
import { useCompanyResearch } from '@/hooks/useCompanyResearch';
import { CompanyHero } from '@/components/research/company/CompanyHero';
import { CompanyProfileBand } from '@/components/research/company/CompanyProfileBand';
import { OverviewBriefing } from '@/components/research/company/OverviewBriefing';
import { ValuationModelsWorkspace } from '@/components/research/company/ValuationModelsWorkspace';
import {
  FilingsTab,
  FinancialsTab,
  OwnershipTab,
  SonarResearchTab,
} from '@/components/research/company/ResearchTabs';
import { AnalystCard, NewsCard, PinsCard } from '@/components/research/company/ResearchRail';
import { AnalystTrackRecordCard } from '@/components/research/company/AnalystTrackRecord';
import {
  IndustryResearchCard,
  PortfolioToolsCard,
} from '@/components/research/company/ResearchExtras';
import { useChecklist } from '@/hooks/useChecklist';
import { useBeginnerLevelOptional } from '@/contexts/BeginnerLevelContext';
import { BeginnerSpotlight } from '@/components/beginner/BeginnerSpotlight';
import { EducationTip } from '@/components/beginner/EducationTip';
import '@/components/beginner/beginner.css';
import { CoursePreviewSection } from '@/components/learning/CoursePreviewSection';
import { getCoursesByTrack } from '@/lib/learning-curriculum';
import { useWatchlists } from '@/hooks/useWatchlists';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/contexts/ToastContext';
import { getTickerMeta } from '@/lib/tickerSearchData';
import { MarketPortfolioView } from '@/components/research/market/MarketPortfolioView';
import { useOrg } from '@/contexts/OrgContext';
import { useCouncilResearch } from '@/components/research/council/useCouncilResearch';
import {
  useSonarPageContext,
  useSonarPageFacts,
} from '@/components/sonar/companion/SonarCompanionContext';
import { companyFacts } from '@/lib/sonar/companion/page-findings';
const OrgSendToTeamModal = dynamic(
  () =>
    import('@/components/org/OrgSendToTeamModal').then((m) => ({ default: m.OrgSendToTeamModal })),
  { ssr: false, loading: () => null },
);
/* Council sections (council members only): loaded on demand, so the retail
   page's bundle does not carry them. */
const councilPart = (name) =>
  dynamic(
    () =>
      import('@/components/research/council/CouncilSections').then((m) => ({
        default: m[name],
      })),
    { ssr: false, loading: () => null },
  );
const CouncilBand = councilPart('CouncilBand');
const CouncilOnThisName = councilPart('CouncilOnThisName');
const CouncilNameSections = councilPart('CouncilNameSections');
const CouncilGaps = councilPart('CouncilGaps');
const CouncilSleeves = councilPart('CouncilSleeves');

import '../../../../app-legacy/assets/css/theme.css';
import '../../../../app-legacy/assets/css/unified-component-cards.css';
import '../../../../app-legacy/assets/css/pages-common.css';
import '../../../../app-legacy/assets/css/light-mode-fixes.css';
import '../../../../app-legacy/components/learning/learning-opportunities.css';
import '../../../../app-legacy/pages/company-research.css';
import '../../../../app-legacy/components/grpv/snappy-slider.css';
import '@/components/research/ai-analysis-panel.css';
import '@/components/research/model-card-shell.css';
import '@/components/research/market/market-portfolio.css';
import './company-research-theme.css';
import './dossier.css';
import './research-density.css';
import '../org-trading/org-trading.css';
import '@/components/research/company/research-company.css';
import '@/components/research/company/us-equities.css';
import '@/styles/home-canvas.css';
import { markChecklistView } from '@/lib/onboarding/markView';

const FILTERS_STORAGE_KEY = 'ezana.research.filters';

function CompanyResearchPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { isOrgUser, hasPermission, isLoading: orgLoading, orgRole } = useOrg();
  /* Council sections draw only once membership is known: nothing council
     specific renders (or is fetched) while the org status is resolving, so
     the page never flashes the council version for a retail member. */
  const councilReady = isOrgUser && !orgLoading;
  const [sendChartTicker, setSendChartTicker] = useState(null);
  const rawView = searchParams.get('view');
  const view =
    rawView === 'sector' || rawView === 'industry' || rawView === 'market'
      ? 'industry'
      : rawView === 'portfolio'
        ? 'portfolio'
        : 'company';
  const setView = useCallback(
    (next) => {
      const sp = new URLSearchParams(searchParams.toString());
      if (next === 'company') {
        sp.delete('view');
      } else {
        /* Dec 6 2026: the Sector view reads ?view=sector (old ?view=industry links still work). */
        sp.set('view', next === 'industry' ? 'sector' : next);
      }
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );
  const { completeTask } = useChecklist();
  const beginner = useBeginnerLevelOptional();
  const [selectedStock, setSelectedStock] = useState(null);
  /* Declared after selectedStock: reading it earlier threw for beginners
     with no analyses yet (temporal dead zone). */
  const showBeginnerAnalysis =
    beginner?.band === 'beginner' &&
    beginner.analysesRun === 0 &&
    !selectedStock &&
    view === 'company';
  const [viewMode, setViewMode] = useState('heatmap');
  /* The model open inside Valuation Models, mirrored to ?tool= so pins, deep
     links and the back button land on it. Old links still work: ?tool=valuation
     opens the model guide, ?section=earnings / ?section=peers open the
     Earnings Analyzer / Comparable Company Analysis. */
  const [tools, setTools] = useState(() => {
    const t = searchParams.get('tool') || LEGACY_SECTION_TOOL[searchParams.get('section')] || null;
    return { models: resolveTool('models', t) };
  });
  const [modelGuide] = useState(() => searchParams.get('tool') === 'valuation');
  /* One snapshot for every card: the same price, peers and metrics everywhere. */
  const research = useCompanyResearch(selectedStock);
  /* Nov 30 2026: tell the Sonar Companion which security and which chart window the reader is
     looking at (range, first close, displayed return). The window is dropped the moment the
     ticker changes, so one company's window never travels with another company's question. */
  const [chartWindow, setChartWindow] = useState(null);
  const onWindowChange = useCallback((w) => setChartWindow(w), []);
  const pageView =
    chartWindow && selectedStock && chartWindow.symbol === String(selectedStock).toUpperCase()
      ? {
          timeframe: chartWindow.timeframe,
          from: chartWindow.from,
          displayedReturn: chartWindow.displayedReturn,
        }
      : null;
  /* The Portfolio view's selection (Dec 27 2026). It belongs to that view only: a company
     picked earlier must not travel with a portfolio question, or the reverse. */
  const [portfolioSelection, setPortfolioSelection] = useState(null);
  useSonarPageContext(
    view === 'portfolio'
      ? { pageType: 'portfolio', portfolio: portfolioSelection }
      : selectedStock
        ? {
            pageType: 'company',
            entity: {
              type: 'security',
              id: String(selectedStock).toUpperCase(),
              symbol: String(selectedStock).toUpperCase(),
              name: research.profile?.name || null,
            },
            view: pageView,
          }
        : null,
  );
  /* The figures on this view, so Sonar can suggest questions about what stands out. The
     Portfolio view registers its own. */
  useSonarPageFacts(view !== 'portfolio' && selectedStock ? companyFacts(research) : null);
  const council = useCouncilResearch(viewMode === 'stock' ? selectedStock : null, councilReady);
  const [wlModalOpen, setWlModalOpen] = useState(false);
  const [wlAddedMap, setWlAddedMap] = useState({});
  const [wlBusyId, setWlBusyId] = useState(null);
  const [newListLabel, setNewListLabel] = useState('');
  const [creatingList, setCreatingList] = useState(false);
  const { isAuthenticated } = useAuth();
  const { toast } = useToast();
  const {
    watchlists: userWatchlists,
    loading: watchlistsLoading,
    addItem,
    createList,
  } = useWatchlists();
  const searchRef = useRef(null);
  /* Dec 28 2026: the search follows the view. The Sector and Portfolio searches read what the
     page already holds, and each starts empty when its view opens. */
  const [sectorQuery, setSectorQuery] = useState('');
  const [holdingQuery, setHoldingQuery] = useState('');
  const [holdings, setHoldings] = useState([]);
  useEffect(() => {
    setSectorQuery('');
    setHoldingQuery('');
  }, [view]);
  /* Section tabs (Overview, Valuation Models, Financials, Ownership & Flows,
     News & Sentiment, Filings & Events, Sonar Research): in-place panels with
     pinning. The tool choice and each card's data live
     above the stack, so a pinned section moves instead of remounting. */
  const {
    state: sectionState,
    order: sectionOrder,
    open: openSection,
    pin: pinSection,
    announcement: sectionAnnouncement,
  } = useSectionStack();

  const researchCourses = useMemo(() => {
    const stocks = getCoursesByTrack('stocks');
    const relevant = stocks.filter(
      (c) =>
        c.title.includes('Fundamental Analysis') ||
        c.title.includes('Financial Statements') ||
        c.title.includes('Sector Analysis') ||
        c.title.includes('Earnings Season'),
    );
    if (relevant.length < 4) {
      const fill = stocks.filter(
        (c) => c.level === 'basic' && !relevant.find((r) => r.id === c.id),
      );
      return [...relevant, ...fill].slice(0, 4);
    }
    return relevant.slice(0, 4);
  }, []);

  const {
    query,
    setQuery,
    suggestions: allSuggestions,
    loading: searchLoading,
    clearSuggestions,
  } = useCompanySearchFinnhub();

  /* Filter menu in the search pill. Its options follow the selected view;
     the choices are remembered on this device. Storage can be unavailable,
     in which case the filters simply start at their defaults. */
  const [filters, setFilters] = useState(defaultFilters);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(FILTERS_STORAGE_KEY);
      if (stored) setFilters(sanitizeFilters(JSON.parse(stored)));
    } catch {
      /* defaults stand */
    }
  }, []);
  const updateFilters = useCallback((next) => {
    setFilters(next);
    try {
      window.localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* not remembered */
    }
  }, []);
  const handleChooseFilter = useCallback(
    (forView, groupId, optionId) =>
      updateFilters(chooseFilter(filters, forView, groupId, optionId)),
    [filters, updateFilters],
  );
  const handleResetFilters = useCallback(
    (forView) => updateFilters(resetFilters(filters, forView)),
    [filters, updateFilters],
  );

  const suggestions = useMemo(
    () => filterSuggestions(allSuggestions, filters.company.results),
    [allSuggestions, filters.company.results],
  );
  /* A ticker that arrives from another page (?ticker=) shows in the pill as
     already chosen: no suggestion dropdown until the reader edits it. */
  const [settledQuery, setSettledQuery] = useState('');
  const settled = Boolean(settledQuery) && query.trim().toUpperCase() === settledQuery;

  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('ticker') || searchParams.get('symbol');
    if (q && q.trim()) {
      const sym = q.trim().toUpperCase();
      setSelectedStock(sym);
      setSettledQuery(sym);
      setQuery(sym);
      clearSuggestions();
      setViewMode('stock');
    }
    /* Legacy ?model= links open the tab that holds that tool. */
    const m = searchParams.get('model');
    const legacySection = m ? sectionForTool(m) : null;
    if (legacySection) setTools((prev) => ({ ...prev, [legacySection]: m }));
  }, [searchParams]);

  const quoteReady = research?.quote.status === 'ready';
  useEffect(() => {
    if (selectedStock && quoteReady) {
      completeTask('research_2');
      markChecklistView('explore.company_profile');
    }
  }, [selectedStock, quoteReady, completeTask]);

  const handleSelectStock = useCallback(
    (item, opts) => {
      const sym = (typeof item === 'string' ? item : item?.symbol)?.toUpperCase?.() ?? item?.symbol;
      /* The search pill shows on every view; a ticker always opens Company. */
      if (view !== 'company') setView('company');
      setSelectedStock(sym);
      setViewMode('stock');
      setQuery('');
      clearSuggestions();
      completeTask('research_1');
      if (opts?.fromPeer) {
        completeTask('research_3');
        markChecklistView('watchlist.compare_two');
      }
    },
    [view, setView, setQuery, clearSuggestions, completeTask],
  );

  const handleSelectSuggestion = useCallback(
    (item) => {
      clearSuggestions();
      setQuery('');
      handleSelectStock(item.symbol);
    },
    [handleSelectStock, setQuery, clearSuggestions],
  );

  /* Pick a tool inside the active tab (or the tab that offers it). */
  const selectTool = useCallback(
    (section, toolId) => {
      setTools((prev) => ({ ...prev, [section]: resolveTool(section, toolId) }));
      if (sectionState.active !== section) openSection(section);
    },
    [openSection, sectionState.active],
  );

  /* ValuationMethodSelector can recommend another model. */
  const handleOpenModel = useCallback(
    (toolId) => {
      const here = sectionState.active;
      const target =
        sectionHasTools(here) && resolveTool(here, toolId) === toolId
          ? here
          : sectionForTool(toolId);
      if (target) selectTool(target, toolId);
    },
    [sectionState.active, selectTool],
  );

  /* Mirror the active tab's tool into ?tool= (dropped on tabs without tools). */
  useEffect(() => {
    const active = sectionState.active;
    const want = sectionHasTools(active) ? tools[active] : null;
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete('model');
    if (want) sp.set('tool', want);
    else sp.delete('tool');
    const next = sp.toString();
    if (next !== searchParams.toString()) {
      router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
    }
  }, [sectionState.active, tools]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) clearSuggestions();
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [clearSuggestions]);

  const backToHeatmap = useCallback(() => {
    setViewMode('heatmap');
    setSelectedStock(null);
    try {
      window.marketChartWidget?.showHeatmap?.();
    } catch (_) {}
  }, []);

  /* QA RET-5: adds go to the user's saved lists (/api/watchlists), not demo
     state, so the ticker is still there after a reload of /watchlist. */
  const handleAddToWatchlist = useCallback(
    async (watchlistId) => {
      if (!selectedStock || wlBusyId) return;
      setWlBusyId(watchlistId);
      const meta = getTickerMeta(selectedStock);
      const res = await addItem(watchlistId, {
        ticker: selectedStock,
        type: 'stock',
        name: meta?.name || selectedStock,
        sector: meta?.sector || '',
      });
      setWlBusyId(null);
      if (res?.ok) {
        setWlAddedMap((prev) => ({ ...prev, [watchlistId]: true }));
      } else {
        toast.error(res?.reason || `Couldn't add ${selectedStock}. Please try again.`);
      }
    },
    [selectedStock, wlBusyId, addItem, toast],
  );

  const handleCreateListAndAdd = useCallback(
    async (e) => {
      e?.preventDefault?.();
      const label = newListLabel.trim();
      if (!label || creatingList) return;
      setCreatingList(true);
      const res = await createList(label);
      setCreatingList(false);
      if (!res?.ok) {
        toast.error(res?.reason || "Couldn't create the list. Please try again.");
        return;
      }
      setNewListLabel('');
      await handleAddToWatchlist(res.listId);
    },
    [newListLabel, creatingList, createList, toast, handleAddToWatchlist],
  );

  useEffect(() => {
    if (!wlModalOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setWlModalOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [wlModalOpen]);

  const openWatchlistModal = useCallback(() => {
    if (!isAuthenticated) {
      router.push(`/auth/signin?redirect=${encodeURIComponent(pathname || '/company-research')}`);
      return;
    }
    setWlAddedMap({});
    setWlModalOpen(true);
  }, [isAuthenticated, router, pathname]);

  const handleStartAppleAnalysis = useCallback(() => {
    handleSelectStock('AAPL');
    setViewMode('stock');
    selectTool('models', 'grpv');
  }, [handleSelectStock, selectTool]);

  const openTool = useCallback((toolId) => selectTool('models', toolId), [selectTool]);

  /* One body per section tab (Nov 19th, 2026 redesign). */
  const renderSection = (id) => {
    switch (id) {
      case 'overview':
        return (
          <OverviewBriefing
            symbol={selectedStock}
            research={research}
            onOpenTool={openTool}
            onOpenSection={openSection}
          />
        );
      case 'models':
        return (
          <ValuationModelsWorkspace
            symbol={selectedStock}
            research={research}
            tool={resolveTool('models', tools.models)}
            onSelectTool={openTool}
            onOpenModel={handleOpenModel}
            showTips={beginner?.showTips}
            guide={modelGuide}
          />
        );
      case 'financials':
        return <FinancialsTab symbol={selectedStock} />;
      case 'ownership':
        return <OwnershipTab symbol={selectedStock} research={research} />;
      case 'news':
        return <CompanyNews symbol={selectedStock} />;
      case 'filings':
        return <FilingsTab symbol={selectedStock} />;
      case 'sonar':
        return <SonarResearchTab symbol={selectedStock} research={research} />;
      default:
        return null;
    }
  };

  /* A sector opens through ?sector=, the same way a heatmap tile and a shared link do. */
  const openSector = useCallback(
    (sector) => {
      const sp = new URLSearchParams(searchParams.toString());
      sp.set('view', 'sector');
      sp.set('sector', sector);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
      setSectorQuery('');
    },
    [pathname, router, searchParams],
  );
  const showHolding = useCallback((text) => {
    setHoldingQuery(text);
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById('portfolio-holdings')
      ?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  /* One search field for the three views; what it searches follows the view. */
  const search = {
    company: {
      label: 'Search company or ticker',
      placeholder: 'Search company or ticker',
      query,
      onQuery: setQuery,
      busy: searchLoading,
      onSubmit: (q) => handleSelectStock(q.toUpperCase()),
      groups: [
        {
          title: 'Companies',
          items: (settled ? [] : suggestions).map((c) => ({
            key: c.symbol,
            label: c.name || c.symbol,
            meta: c.symbol,
            onSelect: () => handleSelectSuggestion(c),
          })),
        },
      ],
    },
    industry: {
      label: 'Search sectors or sector ETFs',
      placeholder: 'Search sectors or sector ETFs',
      query: sectorQuery,
      onQuery: setSectorQuery,
      emptyText: 'No sector matches. Try a sector name or an ETF such as XLE.',
      onSubmit: (q) => {
        const best = searchSectors(q)[0];
        if (best) openSector(best.sector);
      },
      groups: [
        {
          title: 'Sectors',
          items: searchSectors(sectorQuery).map((x) => ({
            key: x.etf,
            label: x.name,
            meta: x.etf,
            onSelect: () => openSector(x.sector),
          })),
        },
      ],
    },
    portfolio: {
      label: 'Search portfolio holdings',
      placeholder: 'Search portfolio holdings',
      query: holdingQuery,
      onQuery: setHoldingQuery,
      emptyText: 'No holding in this portfolio matches.',
      onSubmit: showHolding,
      groups: [
        {
          title: 'Holdings',
          items: matchHoldings(holdings, holdingQuery)
            .slice(0, 8)
            .map((h) => ({
              key: h.ticker || h.name,
              label: h.name || h.ticker,
              meta: h.ticker,
              onSelect: () => showHolding(h.ticker || h.name),
            })),
        },
      ],
    },
  }[view];

  /* The field starts on the left margin and the view switch ends on the right one. The h1 stays
     for screen readers only. */
  const searchPill = (
    <>
      <h1 className="crx-visually-hidden">US Equities</h1>
      <div className="crx-topbar">
        <div className="crx-topbar__find" ref={searchRef} data-task-target="research-search-bar">
          <SearchCombo key={view} className="crx-topbar__search" {...search} />
          <ResearchFilterMenu
            view={view}
            filters={filters}
            onChoose={handleChooseFilter}
            onReset={handleResetFilters}
          />
        </div>
        <ViewToggle view={view} setView={setView} />
      </div>
    </>
  );

  if (view === 'industry' || view === 'portfolio') {
    return (
      <div className="dashboard-page-inset cr-page ez-canvas">
        <div className="crx-canvas">
          {searchPill}
          {councilReady && <CouncilBand council={council} />}
          <MarketPortfolioView
            section={view}
            filters={filters}
            onOpenCompany={handleSelectStock}
            onPortfolioSelection={setPortfolioSelection}
            holdingQuery={holdingQuery}
            onHoldingQuery={setHoldingQuery}
            onHoldings={setHoldings}
          />
          {councilReady && <CouncilSleeves council={council} />}
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-page-inset cr-page ez-canvas">
      <div className="crx-canvas">
        {showBeginnerAnalysis && (
          <div className="beginner-first-analysis">
            <p>
              New here? Let&apos;s analyze Apple together. We&apos;ll walk you through the models
              and key metrics.
            </p>
            <ActionButton variant="primary" onClick={handleStartAppleAnalysis}>
              Analyze AAPL together
            </ActionButton>
          </div>
        )}

        {searchPill}
        {councilReady && <CouncilBand council={council} />}

        <section className="cr-market-chart-root" id="marketChartSection">
          <div
            id="heatmapView"
            className="cr-heatmap-layout cr-heatmap-layout--full"
            style={{ display: viewMode === 'heatmap' ? undefined : 'none' }}
          >
            <div className="cr-heatmap-main">
              <PinnableCard cardId="stock-heatmap" section="research">
                <div className="cr-db-card cr-pinnable-inner">
                  <div
                    className="heatmap-container"
                    id="heatmapContainer"
                    data-task-target="research-company-card"
                  >
                    <StockHeatmap
                      onSelectStock={handleSelectStock}
                      sectors={filters.company.sectors}
                      movers={filters.company.movers}
                      header={
                        <header className="rhm-head">
                          <div className="rhm-head-id">
                            <span className="rhm-icon" aria-hidden="true">
                              <i className="bi bi-grid-3x3-gap" />
                            </span>
                            <div className="rhm-head-text">
                              <h2 className="rhm-title">Stock Market Heatmap</h2>
                              <span className="rhm-desc">
                                S&amp;P 500 leaders · Performance over the selected period · Tile
                                size by return magnitude
                              </span>
                            </div>
                          </div>
                        </header>
                      }
                    />
                  </div>
                </div>
              </PinnableCard>
            </div>
          </div>
        </section>

        {councilReady && viewMode === 'heatmap' && <CouncilGaps council={council} />}

        {/* Company view: hero and tabs on the left, the rail on the right,
            then industry and portfolio tools. Built on one snapshot
            (useCompanyResearch) so every card quotes the same numbers. */}
        {selectedStock && viewMode === 'stock' && research && (
          <div className="rc-page">
            <div className="rc-main">
              <div className="rc-left">
                <CompanyHero
                  data={research}
                  onHeatmap={backToHeatmap}
                  onWatchlist={openWatchlistModal}
                  onWindowChange={onWindowChange}
                  onSendChart={
                    isOrgUser && hasPermission('send_to_team')
                      ? () => setSendChartTicker(selectedStock)
                      : null
                  }
                />
                {/* Company Profile: under the chart, above the tabs, on every tab. */}
                <CompanyProfileBand key={selectedStock} profile={research.profile} />
                {view === 'company' && <EducationTip topic="diversification" />}
                <SectionTabs state={sectionState} onOpen={openSection} />
                <SectionStack
                  state={sectionState}
                  order={sectionOrder}
                  onPin={pinSection}
                  renderSection={renderSection}
                  titles={{
                    models: `Valuation Models · ${selectedStock}`,
                  }}
                />
                <p className="crx-visually-hidden" aria-live="polite">
                  {sectionAnnouncement}
                </p>
                {councilReady && (
                  <CouncilNameSections
                    council={council}
                    ticker={selectedStock}
                    research={research}
                    role={orgRole}
                  />
                )}
              </div>

              <aside className="rc-right" aria-label={`${selectedStock} at a glance`}>
                {councilReady && (
                  <CouncilOnThisName council={council} ticker={selectedStock} research={research} />
                )}
                <AnalystCard analyst={research.analyst} price={research.quote.price} />
                {/* Advanced plan: who has actually been right on this stock. */}
                <AnalystTrackRecordCard ticker={selectedStock} />
                {/* Overview and News carry their own news lists; the rail
                    shows headlines on the other tabs. Key metrics moved into
                    the Overview briefing. */}
                {sectionState.active !== 'overview' && sectionState.active !== 'news' ? (
                  <NewsCard
                    news={research.news}
                    onViewAll={() => openSection('news', 'News & Sentiment')}
                  />
                ) : null}
                <PinsCard pinned={sectionState.pinned} onOpen={openSection} />
              </aside>
            </div>

            <div className="rc-bottom">
              <IndustryResearchCard profile={research.profile} peers={research.peers} />
              <PortfolioToolsCard />
            </div>
          </div>
        )}

        <CoursePreviewSection
          variant="compact"
          title="Fundamental Analysis Mastery"
          subtitle="Build core financial analysis skills with expert-led courses."
          courses={researchCourses}
          viewAllHref="/learning-center?track=stocks"
          viewAllLabel="View all courses"
        />
      </div>

      {wlModalOpen && selectedStock && (
        <>
          <div
            className="crx-wl-backdrop"
            onClick={() => setWlModalOpen(false)}
            aria-hidden="true"
          />
          <div
            className="crx-wl-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="crx-wl-title"
          >
            <div className="crx-wl-head">
              <div>
                <h3 id="crx-wl-title" className="crx-wl-title">
                  Add to Watchlist
                </h3>
                <p className="crx-wl-sub">
                  Adding <strong>{selectedStock}</strong>: select a watchlist
                </p>
              </div>
              <button
                type="button"
                className="crx-icon-btn"
                onClick={() => setWlModalOpen(false)}
                aria-label="Close"
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <div className="crx-wl-list">
              {watchlistsLoading && userWatchlists.length === 0 && (
                <p role="status" className="crx-wl-note">
                  Loading your watchlists...
                </p>
              )}
              {!watchlistsLoading && userWatchlists.length === 0 && (
                <p className="crx-wl-note">
                  You don&apos;t have a watchlist yet. Create one below.
                </p>
              )}
              {userWatchlists.map((wl) => {
                const alreadyIn = (wl.stocks || []).some(
                  (s) => s.ticker === selectedStock && (s.type || 'stock') === 'stock',
                );
                const done = alreadyIn || wlAddedMap[wl.id];
                const busy = wlBusyId === wl.id;
                return (
                  <button
                    key={wl.id}
                    type="button"
                    disabled={done || busy}
                    aria-busy={busy || undefined}
                    onClick={() => !done && handleAddToWatchlist(wl.id)}
                    className={`crx-wl-item${done ? ' is-done' : ''}`}
                  >
                    <span className="crx-wl-item-text">
                      <span className="crx-wl-item-name">{wl.label}</span>
                      <span className="crx-wl-item-count">{(wl.stocks || []).length} stocks</span>
                    </span>
                    {done ? (
                      <span className="crx-wl-item-done">
                        <i className="bi bi-check-circle-fill" aria-hidden="true" /> Added
                      </span>
                    ) : (
                      <span className="crx-wl-item-add" aria-hidden="true">
                        <i className="bi bi-plus-lg" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleCreateListAndAdd} className="crx-wl-new">
              <input
                aria-label="New watchlist name"
                type="text"
                value={newListLabel}
                onChange={(e) => setNewListLabel(e.target.value)}
                placeholder="New list name"
                maxLength={60}
                className="crx-wl-input"
              />
              <button
                type="submit"
                disabled={!newListLabel.trim() || creatingList}
                className="crx-btn crx-btn--accent"
              >
                <i className="bi bi-plus-lg" aria-hidden="true" />{' '}
                {creatingList ? 'Creating...' : 'Create list'}
              </button>
            </form>

            <p className="crx-wl-foot">
              Your watchlists are saved to your account. Visit the Watchlist page to manage them.
            </p>
          </div>
        </>
      )}

      {sendChartTicker && (
        <OrgSendToTeamModal
          onClose={() => setSendChartTicker(null)}
          attachment={{
            kind: 'chart',
            ref: JSON.stringify({ ticker: sendChartTicker, range: '1Y' }),
            label: `${sendChartTicker} Price Chart`,
            meta: { page: 'company-research' },
          }}
        />
      )}

      <BeginnerSpotlight
        pageKey="company-research"
        steps={[
          {
            targetSelector: '[data-task-target="research-search-bar"]',
            message: 'Search any ticker here. Try AAPL or your favorite company.',
            position: 'bottom',
          },
          {
            targetSelector: '[data-task-target="research-company-card"]',
            message: 'Or click any tile in the heatmap to open a full company profile.',
            position: 'right',
          },
        ]}
      />
    </div>
  );
}

export default function CompanyResearchPage() {
  return (
    <Suspense
      fallback={
        <div
          className="dashboard-page-inset"
          style={{
            minHeight: '40vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-muted)',
          }}
        >
          Loading…
        </div>
      }
    >
      <CompanyResearchPageInner />
    </Suspense>
  );
}
