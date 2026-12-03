import DatasetPreviewPage from '@/components/datasets/DatasetPreviewPage';
import { getWikiAttention } from '@/lib/whispers/store';
import WikipediaAttentionClient from './WikipediaAttentionClient';

/* Consumer Whispers (Dec 3 2026). Wikipedia article attention from the
   Wikimedia Analytics API, ingested daily by /api/cron/whispers-wikipedia for
   curated, verified topics only. Until real observations exist the page keeps
   the preview (labelled samples for admin and demo accounts, an honest empty
   state for everyone else); it never shows invented data. */
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Consumer Attention | Ezana Finance',
  description:
    'Observed Wikipedia article views for curated companies and consumer topics. Data from Wikimedia Analytics.',
};

export default async function AlternativeDatasetPage() {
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
