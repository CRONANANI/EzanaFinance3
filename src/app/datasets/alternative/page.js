import { Suspense } from 'react';
import DatasetPreviewPage from '@/components/datasets/DatasetPreviewPage';
import { getWikiAttention } from '@/lib/whispers/store';
import { getConsumerSpending } from '@/lib/census-retail/store';
import { analyze } from '@/lib/census-retail/analysis';
import WikipediaAttentionClient from './WikipediaAttentionClient';
import ConsumerSpendingClient from './ConsumerSpendingClient';
import SpendingSkeleton from './spending/SpendingSkeleton';

/* Consumer Whispers shares this route between its datasets.
   Default view (Dec 3 2026): Wikipedia article attention from the Wikimedia Analytics
   API, ingested daily for curated, verified topics only. Until real observations exist it
   keeps the preview; it never shows invented data.
   ?dataset=spending (Dec 4 2026): Consumer Spending Trends, U.S. Census Bureau retail
   sales (MARTS file, keyless), stored by the macro-sync engine and read from Supabase. */
export const dynamic = 'force-dynamic';

const isSpending = async (searchParams) => ((await searchParams) || {}).dataset === 'spending';

export async function generateMetadata(props) {
  const searchParams = await props.searchParams;
  if (await isSpending(searchParams)) {
    return {
      title: 'Consumer Spending Trends | Ezana Finance',
      description:
        'U.S. retail and food services sales by category from the Census Bureau, with month-over-month, year-over-year and three-month momentum.',
    };
  }
  return {
    title: 'Consumer Attention | Ezana Finance',
    description:
      'Observed Wikipedia article views for curated companies and consumer topics. Data from Wikimedia Analytics.',
  };
}

async function SpendingView() {
  try {
    const data = await getConsumerSpending();
    /* Every derived figure, computed once here (Dec 5 2026 redesign). */
    const model = analyze({ series: data.series, cpi: data.cpi });
    return <ConsumerSpendingClient data={data} model={model} />;
  } catch (error) {
    console.error('[census-retail]', error?.message || error);
    return <ConsumerSpendingClient data={null} error />;
  }
}

export default async function AlternativeDatasetPage(props) {
  const searchParams = await props.searchParams;
  if (await isSpending(searchParams)) {
    return (
      <Suspense fallback={<SpendingSkeleton />}>
        <SpendingView />
      </Suspense>
    );
  }
  let data;
  try {
    data = await getWikiAttention();
  } catch (error) {
    console.error('[whispers/wikipedia]', error?.message || error);
    return <WikipediaAttentionClient data={{ topics: [], through: null }} error />;
  }
  if (!data?.topics?.length) return <DatasetPreviewPage slug="alternative" />;
  return <WikipediaAttentionClient data={data} />;
}
