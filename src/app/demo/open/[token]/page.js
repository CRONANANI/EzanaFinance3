import { OpenDemo } from '@/components/demo/OpenDemo';

/* The address is a key: it is not sent on to other sites and is not indexed. */
export const metadata = {
  title: 'Your Ezana demo | Ezana',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function OpenDemoPage({ params }) {
  const { token } = await params;
  return (
    <main id="main-content" className="dmo-page">
      <OpenDemo token={String(token || '')} />
    </main>
  );
}
