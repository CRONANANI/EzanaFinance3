/**
 * Server-only seed source for the curated Echo editorial catalog.
 *
 * The curated articles ship as plain, JSON-serializable modules. This module
 * imports them ONCE to populate the database; the reader never imports them —
 * it reads exclusively from public.echo_articles. Seeding is idempotent
 * (upsert on article_slug) and guarded so it runs at most once per process.
 *
 * Server-only: depends on the service-role admin client.
 */
import { africaBillionCompaniesArticle } from '@/lib/ezana-echo-article-africa-billion-companies.js';
import { nvidiaSecondMostValuableArticle } from '@/lib/ezana-echo-article-nvidia-most-valuable.js';
import { iranWarCommoditiesArticle2026 } from '@/lib/ezana-echo-article-iran-commodities-2026.js';
import { sectorDominanceArticle } from '@/lib/ezana-echo-article-sector-dominance.js';
import { fiberOpticArticle } from '@/lib/ezana-echo-article-fiber-optic.js';
import { hantavirusArticle } from '@/lib/ezana-echo-article-hantavirus.js';
import { semiconductorArticle } from '@/lib/ezana-echo-article-semiconductors.js';
import { trumpPortfolio2026 } from '@/lib/ezana-echo-article-trump-portfolio-2026.js';
import { peterThiel2026 } from '@/lib/ezana-echo-article-peter-thiel-2026.js';
import { privateCreditMaturityWallArticle2026 } from '@/lib/ezana-echo-article-private-credit-maturity-wall-2026.js';
import { criticalMineralsArticle2026 } from '@/lib/ezana-echo-article-critical-minerals-2026.js';
import { ballroomDonorsContracts2026 } from '@/lib/ezana-echo-article-ballroom-donors-contracts-2026.js';
import { fdaPeptidesBpc157Article2026 } from '@/lib/ezana-echo-article-fda-peptides-bpc157-2026.js';
import { africaRefiningArticle2026 } from '@/lib/ezana-echo-article-africa-refining-2026.js';
import { dataConsolidationArticle2026 } from '@/lib/ezana-echo-article-data-consolidation-2026.js';
import { johnnyMnemonicConsolidation2026 } from '@/lib/ezana-echo-article-johnny-mnemonic-consolidation-2026.js';
import { tokenizationCollateral2026 } from '@/lib/ezana-echo-article-tokenization-collateral-2026.js';
import { empireRankings2026 } from '@/lib/ezana-echo-article-empire-rankings-2026.js';
// Draft catalog (status: 'draft'): seeded invisibly, published by flipping the
// module status and reseeding once the FACT CHECK MANIFEST is cleared.
import { bitcoinInstitutionalHolders2026 } from '@/lib/ezana-echo-article-bitcoin-institutional-holders-13f-2026.js';
import { stablecoinSettlementLayer2026 } from '@/lib/ezana-echo-article-stablecoin-settlement-layer-2026.js';
import { postQuantumPortfolios2026 } from '@/lib/ezana-echo-article-post-quantum-portfolios-2026.js';
import { cryptoLegislationPredictionMarkets2026 } from '@/lib/ezana-echo-article-crypto-legislation-prediction-markets-2026.js';
import { gulfSovereignFundsUsEquities2026 } from '@/lib/ezana-echo-article-gulf-sovereign-funds-us-equities-2026.js';
import { yenCarryTradeUnwind2026 } from '@/lib/ezana-echo-article-yen-carry-trade-unwind-2026.js';
import { latamCapitalMarketsAfterTheCows2026 } from '@/lib/ezana-echo-article-latam-capital-markets-after-the-cows-2026.js';
import { midtermTrade2026 } from '@/lib/ezana-echo-article-midterm-trade-2026.js';
import { tariffWinnersContractLosers2026 } from '@/lib/ezana-echo-article-tariff-winners-contract-losers-2026.js';
import { centralBankGoldCycle2026 } from '@/lib/ezana-echo-article-central-bank-gold-cycle-2026.js';
import { datacenterPowerCrunch2026 } from '@/lib/ezana-echo-article-datacenter-power-crunch-2026.js';
import { sovereignWealthLeagueTable2026 } from '@/lib/ezana-echo-article-sovereign-wealth-league-table-2026.js';
import { modernaCancerTrialTrump2026 } from '@/lib/ezana-echo-article-moderna-cancer-trial-trump-2026.js';
import { aiStackUpsideDown2026 } from '@/lib/ezana-echo-article-ai-stack-upside-down-2026.js';
import { mcmasterDficPortfolioScorecard2026 } from '@/lib/ezana-echo-article-mcmaster-dfic-portfolio-scorecard-2026.js';
import { industryNetMargins2026 } from '@/lib/ezana-echo-article-industry-net-margins-2026.js';
import { ossoff2028Money2026 } from '@/lib/ezana-echo-article-ossoff-2028-money-2026.js';
import { tokenizedMoneyOutageTheory2026 } from '@/lib/ezana-echo-article-tokenized-money-outage-theory-2026.js';
import { biggestMaDeals2026 } from '@/lib/ezana-echo-article-biggest-ma-deals-2026.js';
import { nvidiaHuangReinstated2026 } from '@/lib/ezana-echo-article-nvidia-huang-reinstated-2026.js';
import { wallStreetTokenizationTenWeeks2026 } from '@/lib/ezana-echo-article-wall-street-tokenization-ten-weeks-2026.js';
import { metaMoneyMachineChecked2026 } from '@/lib/ezana-echo-article-meta-money-machine-checked-2026.js';
import { canadaOilConsolidation2026 } from '@/lib/ezana-echo-article-canada-oil-consolidation-2026.js';
import { banksOnchainRails2026 } from '@/lib/ezana-echo-article-banks-onchain-rails-2026.js';
import { bestSp500Stocks26Years2026 } from '@/lib/ezana-echo-article-best-sp500-stocks-26-years-2026.js';
import { usStrikesCubaNickelCobaltColtan2026 } from '@/lib/ezana-echo-article-us-strikes-cuba-nickel-cobalt-coltan-2026.js';
import { chinaReactorBuildout2026 } from '@/lib/ezana-echo-article-china-reactor-buildout-2026.js';

const SOURCE = [
  industryNetMargins2026,
  aiStackUpsideDown2026,
  johnnyMnemonicConsolidation2026,
  tokenizationCollateral2026,
  empireRankings2026,
  dataConsolidationArticle2026,
  africaRefiningArticle2026,
  fdaPeptidesBpc157Article2026,
  ballroomDonorsContracts2026,
  criticalMineralsArticle2026,
  peterThiel2026,
  trumpPortfolio2026,
  nvidiaSecondMostValuableArticle,
  sectorDominanceArticle,
  iranWarCommoditiesArticle2026,
  africaBillionCompaniesArticle,
  fiberOpticArticle,
  hantavirusArticle,
  semiconductorArticle,
  privateCreditMaturityWallArticle2026,
  sovereignWealthLeagueTable2026,
  modernaCancerTrialTrump2026,
  // Drafts (invisible until status flips to published + reseed):
  mcmasterDficPortfolioScorecard2026,
  bitcoinInstitutionalHolders2026,
  stablecoinSettlementLayer2026,
  postQuantumPortfolios2026,
  cryptoLegislationPredictionMarkets2026,
  gulfSovereignFundsUsEquities2026,
  yenCarryTradeUnwind2026,
  latamCapitalMarketsAfterTheCows2026,
  midtermTrade2026,
  tariffWinnersContractLosers2026,
  centralBankGoldCycle2026,
  datacenterPowerCrunch2026,
  ossoff2028Money2026,
  tokenizedMoneyOutageTheory2026,
  biggestMaDeals2026,
  nvidiaHuangReinstated2026,
  wallStreetTokenizationTenWeeks2026,
  metaMoneyMachineChecked2026,
  canadaOilConsolidation2026,
  banksOnchainRails2026,
  bestSp500Stocks26Years2026,
  usStrikesCubaNickelCobaltColtan2026,
  chinaReactorBuildout2026,
];

/**
 * Slug → globeRail for the curated catalog. Server-only fallback used by the
 * reader when the DB row's globe_rail is null (e.g. migration not yet applied
 * or reconcile not yet fired on this deploy). Curated rails therefore render
 * deterministically regardless of DB state; DB-authored articles are
 * unaffected and read globe_rail from their row as usual.
 */
export const CURATED_GLOBE_RAILS = Object.fromEntries(
  SOURCE.filter((a) => a.globeRail).map((a) => [a.id, a.globeRail]),
);

// Seeded read counts for the curated set (so the trending widget has signal).
const SEED_READS = {
  'peter-thiel-worldview-2026': 11200,
  'trump-portfolio-q1-2026': 9800,
  'nvidia-worlds-second-most-valuable-asset-2026': 15200,
  'dominating-us-stock-market-sectors-through-the-times': 12400,
  'fiber-optic-cable-ai-boom-benny-fazio': 5840,
  'best-performing-commodities-iran-war-2026': 8900,
  'africa-billion-dollar-companies-2026': 4200,
};

// Strip inline entity markup ([[kw:…]]…[[/kw]] and [[person:…]]…[[/person]]) so
// the plaintext body carries no raw tags — used for the search-indexed body.
// Numbered source notes ([[src:N]]note[[/src]]) are dropped whole: the note is
// a citation, not body text.
function stripKw(s) {
  return String(s || '')
    .replace(/\[\[src:[^\]]+\]\][\s\S]*?\[\[\/src\]\]/g, '')
    .replace(/\[\[(?:kw|person):[^\]]+\]\]/g, '')
    .replace(/\[\[\/(?:kw|person)\]\]/g, '');
}

// Plaintext body from blocks/paragraphs — satisfies NOT NULL + powers search.
function plainBody(a) {
  const parts = [];
  if (Array.isArray(a.contentBlocks)) {
    for (const b of a.contentBlocks) {
      if (b?.type === 'paragraph' || b?.type === 'heading' || b?.type === 'quote') {
        if (b.text) parts.push(stripKw(b.text));
      }
    }
  }
  if (Array.isArray(a.contentParagraphs)) parts.push(...a.contentParagraphs.map(stripKw));
  return parts.join('\n\n').trim() || stripKw(a.excerpt) || a.title;
}

export const CURATED_SLUGS = SOURCE.map((a) => a.id);

// Published-only registry for surfaces that must never leak drafts when the
// DB is unavailable (the sitemap's build-time fallback). CURATED_SLUGS stays
// complete because the seeder's row-count check needs every module counted.
export const PUBLISHED_CURATED_SLUGS = SOURCE.filter((a) => a.status !== 'draft').map((a) => a.id);

// Non-fatal completeness check — surfaces taxonomy gaps in Vercel logs on every
// seed pass without ever blocking readers. The seven core dimensions must be
// non-empty on every article; an empty one is a publishing defect to fix in the
// article module (see docs/ECHO_ARTICLE_AUTHORING.md), not here.
const CORE_META_DIMS = ['sectors', 'industries', 'institutions', 'geos', 'assetClasses', 'themes'];
function warnIfIncompleteMeta(a) {
  const missing = CORE_META_DIMS.filter((d) => !a.meta?.[d]?.length);
  if (!a.tickers?.length) missing.unshift('tickers');
  if (missing.length) {
    console.warn(
      `[echo] curated seed: "${a.id}" has empty core metadata dims: ${missing.join(', ')}`,
    );
  }
}

function toRow(a) {
  warnIfIncompleteMeta(a);
  return {
    article_slug: a.id,
    article_title: a.title,
    article_excerpt: a.excerpt,
    article_body: plainBody(a),
    article_category: a.category || 'markets',
    content_blocks: a.contentBlocks || null,
    content_paragraphs: a.contentParagraphs || null,
    globe_rail: a.globeRail || null,
    hero_image: a.heroImage || null,
    tags: a.tags || null,
    tickers: a.tickers || null,
    // Partner byline (optional): rides inside article_meta so no schema
    // change is needed. The metadata card reads only its fixed dimension
    // keys, so this is inert there; the hub card mapper surfaces it.
    article_meta: a.partner ? { ...(a.meta || {}), partner: a.partner } : a.meta || {},
    author_name: a.author || 'Ezana Finance Editorial',
    author_id: null,
    is_featured: !!a.featured,
    // Draft lifecycle: a module may declare status: 'draft' to seed invisibly
    // (every public surface filters to 'published'). Flipping the module to
    // 'published' plus a reseed takes it live.
    article_status: a.status === 'draft' ? 'draft' : 'published',
    read_time_minutes: Number.isFinite(a.readTime) ? a.readTime : 1,
    view_count: SEED_READS[a.id] || 0,
    like_count: 0,
    published_at: a.publishedAt || new Date().toISOString(),
  };
}

/**
 * Editorial content for a curated row, WITHOUT engagement metrics or lifecycle
 * fields. Used to reconcile edits to already-seeded articles (e.g. new inline
 * keywords or copy fixes) on a fresh process. Partial upserts only touch the
 * columns present here, so accumulated view_count/like_count and any admin
 * archive state (article_status) are preserved.
 */
function toContentRow(a) {
  const row = {
    article_slug: a.id,
    article_title: a.title,
    article_excerpt: a.excerpt,
    article_body: plainBody(a),
    article_category: a.category || 'markets',
    content_blocks: a.contentBlocks || null,
    content_paragraphs: a.contentParagraphs || null,
    globe_rail: a.globeRail || null,
    hero_image: a.heroImage || null,
    tags: a.tags || null,
    tickers: a.tickers || null,
    // Partner byline (optional): rides inside article_meta so no schema
    // change is needed. The metadata card reads only its fixed dimension
    // keys, so this is inert there; the hub card mapper surfaces it.
    article_meta: a.partner ? { ...(a.meta || {}), partner: a.partner } : a.meta || {},
    author_name: a.author || 'Ezana Finance Editorial',
    is_featured: !!a.featured,
    read_time_minutes: Number.isFinite(a.readTime) ? a.readTime : 1,
    published_at: a.publishedAt || new Date().toISOString(),
  };
  // Draft lifecycle rides the content reconcile ONLY for modules that declare
  // an explicit status, so flipping draft -> published in the module (plus a
  // reseed) publishes it. Modules without a status omit the column entirely,
  // preserving admin archive state on their rows (the reason article_status
  // is normally absent from this partial upsert).
  if (a.status) row.article_status = a.status === 'draft' ? 'draft' : 'published';
  return row;
}

// Bump when a metadata (or other content) change must force a re-sync even on
// warm infra — the value is logged after each reconcile so the fired pass is
// visible in Vercel logs post-deploy.
/**
 * Development only (Dec 15 2026): the curated articles as database rows, so the Echo pages
 * can be rendered and audited without a database (ECHO_DEV_FIXTURES=1, never in
 * production; lib/echo-data.js checks both). Every curated article, with a stable id.
 */
export function devFixtureRows() {
  return SOURCE.filter((a) => a.status !== 'draft').map((a, i) => ({
    id: `dev-${i}`,
    created_at: a.publishedAt || null,
    ...toRow(a),
  }));
}

const SEED_VERSION = '2026-08-globe-rail-v2';

let seedPromise = null;

/**
 * Ensure the curated catalog exists in the DB. Idempotent and cached per
 * process. Never throws — a failed seed must not break the reader.
 */
export function ensureCuratedSeeded(admin) {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const { data: existingRows } = await admin
        .from('echo_articles')
        .select('article_slug')
        .in('article_slug', CURATED_SLUGS);
      const existing = new Set((existingRows || []).map((r) => r.article_slug));

      // Phase 1 — seed ONLY the missing curated articles in full (with seeded
      // reads). Seeding just the missing rows means adding a new module can
      // never reset accumulated view/like counts or admin archive state on
      // rows that already exist (the old count-based check bulk-upserted the
      // whole catalog whenever any single row was missing).
      const missing = SOURCE.filter((a) => !existing.has(a.id));
      if (missing.length) {
        const { error } = await admin
          .from('echo_articles')
          .upsert(missing.map(toRow), { onConflict: 'article_slug' });
        if (error) console.error('[echo] curated seed upsert failed:', error.message);
      }

      // Phase 2 — reconcile editorial content for already-seeded rows so copy
      // edits (e.g. new inline keywords) AND metadata backfills (article_meta)
      // reach the reader. This reconcile is THE meta-refresh mechanism: it runs
      // on every cold process (the missing-rows check above only guards the
      // expensive Phase-1 full seed), re-writing article_meta from the JS
      // modules. Metric-safe: this payload omits view_count/like_count and
      // article_status, so a partial upsert leaves engagement counts and admin
      // archive state untouched.
      // Bulk upserts need uniform columns, so rows that carry an explicit
      // article_status (draft-lifecycle modules) reconcile separately from
      // rows that omit it (whose admin archive state must stay untouched).
      const contentRows = SOURCE.map(toContentRow);
      const statusRows = contentRows.filter((r) => 'article_status' in r);
      const plainRows = contentRows.filter((r) => !('article_status' in r));
      let reconcileError = null;
      for (const batch of [plainRows, statusRows]) {
        if (!batch.length) continue;
        const { error } = await admin
          .from('echo_articles')
          .upsert(batch, { onConflict: 'article_slug' });
        if (error) reconcileError = error;
      }
      if (reconcileError) {
        console.error(
          '[echo] curated content reconcile failed:',
          reconcileError.message,
          'if this mentions "globe_rail", apply supabase/migrations/20260807_echo_globe_rail.sql in the SQL Editor',
        );
      } else {
        console.log('[echo] curated seed reconcile', SEED_VERSION, contentRows.length);
      }
    } catch (e) {
      console.error('[echo] curated seed error:', e?.message || e);
      // allow a retry on a later request
      seedPromise = null;
    }
  })();
  return seedPromise;
}

/**
 * Force a fresh reconcile on the NEXT ensureCuratedSeeded call by clearing the
 * per-process cache. Admin-triggered (see /api/echo/admin/reseed) to push
 * content/metadata/globe_rail backfills to the DB without waiting for a cold
 * serverless boot. Returns nothing; callers await ensureCuratedSeeded after.
 */
export function resetCuratedSeedCache() {
  seedPromise = null;
}
