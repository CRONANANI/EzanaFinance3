import { unstable_cache } from 'next/cache';
import { timed } from '@/lib/perf/timed';
import { getEmpireMatrixData, getEmpireScoreHistory } from '@/lib/empire-public-store';
import {
  getCountryRisk,
  getDatasetConnection,
  getLatestDesignations,
  getMacroMovers,
} from '@/lib/empire/page-data';
import { METRIC_REGISTRY } from '@/lib/empire/sources/world-bank';
import { DATASET_TAXONOMY } from '@/lib/datasets/taxonomy';
import { HUB_EXAMPLE_PROMPTS } from '@/lib/datasets/hub-config';
import { dimensionHasQueryableData } from '@/lib/ezanaql/catalog';
import { HUB_SEEDS } from '@/lib/ezanaql/seeds';
import { HubQueryProvider } from '@/components/datasets/hub/HubClient';
import EmpireRankingsClient from './EmpireRankingsClient';
import { PAGE_PATH } from './empire-rankings-model';
import '../[hub]/hub.css';
import './lighthouse.css';

/**
 * Global Empire Lighthouse: Ezana's composite of sourced power dimensions with
 * the research that supports it. The scores come only from the published
 * snapshot; the macro movers, geopolitical risk and sanctions sections read the
 * stores their own dataset pages use. All data is loaded here, once per
 * revalidation, so opening the page makes no data requests from the browser.
 */
export const revalidate = 3600;

export const metadata = {
  title: 'Global Empire Lighthouse: Global Power Rankings | Ezana',
  description:
    'Countries ranked and compared across sourced power dimensions (economic output, growth, debt, trade, education, technology and more), with raw indicators, coverage and method.',
};

const LIGHTHOUSE = DATASET_TAXONOMY.find((d) => d.id === 'lighthouse');
const ITEMS = (LIGHTHOUSE?.items || []).filter((it) => it.href !== PAGE_PATH);

/* The layout reads request headers, so this page renders on every request; the
   snapshot and its history (about 20 paged reads) are therefore cached here.
   A failed read throws, so a gap is never what gets cached. */
const cachedEmpire = unstable_cache(
  async () => {
    const empire = await getEmpireMatrixData();
    if (!empire) throw new Error('no published snapshot');
    const history = await getEmpireScoreHistory(empire);
    const seriesIds = Object.fromEntries(
      Object.keys(empire.metrics || {}).map((id) => [id, METRIC_REGISTRY[id]?.seriesId ?? null]),
    );
    return { empire: { ...empire, seriesIds }, history };
  },
  ['empire-page-snapshot-v1'],
  { revalidate: 3600, tags: ['hubs'] },
);
const loadEmpire = () =>
  cachedEmpire().catch((e) => {
    console.warn('[empire-page] snapshot:', e?.message || e);
    return { empire: null, history: null };
  });

export default async function GlobalEmpireLighthousePage() {
  const [{ empire, history }, movers, risk, sanctions, datasets] = await timed(
    PAGE_PATH,
    () =>
      Promise.all([
        loadEmpire(),
        getMacroMovers(),
        getCountryRisk(),
        getLatestDesignations(),
        Promise.all(ITEMS.map(getDatasetConnection)),
      ]),
    'loadLighthouse',
  )();
  return (
    <HubQueryProvider>
      <EmpireRankingsClient
        empire={empire}
        history={history}
        movers={movers}
        risk={risk}
        sanctions={sanctions}
        datasets={datasets}
        ezanaql={
          dimensionHasQueryableData('lighthouse')
            ? { seed: HUB_SEEDS.lighthouse || '', prompts: HUB_EXAMPLE_PROMPTS.lighthouse || [] }
            : null
        }
      />
    </HubQueryProvider>
  );
}
