import { Directory } from '@/components/councils/Directory';
import { readDirectory } from '@/lib/councils/server';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Council Directory | Ezana',
  description: 'Student investment councils and funds, and which of them Ezana has verified.',
};

export default async function CouncilsPage() {
  const list = await readDirectory().then(
    (listings) => ({ listings, failed: false }),
    (e) => ({ listings: [], failed: e?.status !== 503 }),
  );
  return <Directory {...list} />;
}
