import { getCurrentUser } from '@/lib/supabase';
import { readPage } from '@/lib/professional/server';
import { ProfessionalView } from '@/components/professional/ProfessionalView';
import { PrivateLinkPage } from '@/components/professional/PrivateLinkPage';
import s from '@/components/professional/professional.module.css';

export const dynamic = 'force-dynamic';

/* The same words for every address, open or not, so a preview never says whose page it is. */
export const metadata = {
  title: 'Professional profile | Ezana',
  description: 'A professional investment profile on Ezana.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * /p/<address>: a professional profile, for whoever may see it. Closed, unknown and blocked read
 * alike. A private link carries its key after the #, which only the browser sees (PrivateLinkPage).
 */
export default async function ProfessionalPage({ params }) {
  let page = null;
  try {
    const viewer = await getCurrentUser();
    page = await readPage({ handle: params.handle, viewerId: viewer?.id || null });
  } catch (e) {
    if (e?.digest) throw e;
  }
  return (
    <div className={s.page}>
      <PrivateLinkPage handle={params.handle}>
        {page ? <ProfessionalView page={page} /> : null}
      </PrivateLinkPage>
    </div>
  );
}
